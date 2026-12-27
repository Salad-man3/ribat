import { HttpException, Injectable } from '@nestjs/common';
import { Prisma } from '../generated/prisma/client.js';
import type { MaterialKind, WriteSource } from '@prisma/client';
import { ayahsInRange, pagesForRange, validateRange } from '@ribat/quran-data';
import type {
  AttendanceMarkPayload,
  AyahRangeInput,
  CreateTestInput,
  MaterialLogPayload,
  MemorizationLogPayload,
  MemorizationTestPayload,
  MemorizationTestResponse,
  SyncMutationInput,
  SyncResult,
} from '@ribat/shared';
import type { AuditContext } from '../audit/audit-context';
import { AuditService } from '../audit/audit.service';
import type { OrgContext } from '../auth/org-context.guard';
import {
  badRequest,
  conflict,
  forbidden,
  isUniqueViolation,
  notFound,
} from '../common/errors';
import { addDays, dateIn } from '../common/zoned-time';
import { PrismaService, type OrgTx } from '../prisma/prisma.service';
import {
  ClassScopeService,
  isStaffContext,
  type ClassScope,
} from './class-scope.service';
import { emit } from '../events/emit';
import { writeSummary } from './memorization-summary';
import { PointsLedgerService } from '../points/points-ledger.service';
import {
  clampCapturedAt,
  incomingAttendanceWins,
  teacherMayEditSession,
  teacherMayWriteSession,
  TEACHER_PAST_SESSION_EDIT_DAYS,
} from './policy';
import { toAttendanceResponse, toTestResponse } from './progress.mapper';
import {
  ProgressWriteSupport,
  type Write,
  type Applied,
} from './progress-write-support.service';
import { ProgressWriteAttendanceService } from './progress-write-attendance.service';
import { ProgressWriteMemorizationService } from './progress-write-memorization.service';
import { ProgressWriteMemorizationTestService } from './progress-write-memorizationTest.service';
import { ProgressWriteMaterialLogService } from './progress-write-materialLog.service';

/**
 * The one write path for attendance and progress. The online endpoints and the offline
 * replay (POST /sync/mutations) both come through here, so an invariant cannot hold in one
 * and not the other. Per mutation: authorise now (PERM-12), then one transaction that writes
 * the row, the SyncMutation record and the audit entry (SYNC-09).
 */
@Injectable()
export class ProgressWriterService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
    private readonly scope: ClassScopeService,
    private readonly points: PointsLedgerService,
    private readonly writeAttendance: ProgressWriteAttendanceService,
    private readonly writeMemorization: ProgressWriteMemorizationService,
    private readonly writeMemorizationTest: ProgressWriteMemorizationTestService,
    private readonly writeMaterialLog: ProgressWriteMaterialLogService,
    private readonly writeSupport: ProgressWriteSupport,
  ) {}

  /**
   * SYNC-08/09: each mutation on its own, a refusal becomes a `rejected` result and never fails
   * the batch. Order matters only within one student and entity, so mutations are split into
   * lanes by what they write; a lane runs in the order sent, and lanes run side by side.
   */
  async applyBatch(
    org: OrgContext,
    audit: AuditContext,
    mutations: SyncMutationInput[],
    source: WriteSource,
  ): Promise<SyncResult[]> {
    const known = await this.prisma
      .forOrganization(org.organizationId)
      .syncMutation.findMany({
        where: {
          idempotencyKey: { in: mutations.map((m) => m.idempotencyKey) },
        },
      });
    const stored = new Map(
      known.map((row) => [row.idempotencyKey, duplicateOf(row.result)]),
    );
    const memo = new Map<string, Promise<unknown>>();

    const lanes = new Map<string, number[]>();
    mutations.forEach((m, i) => {
      const key = laneOf(m);
      lanes.set(key, [...(lanes.get(key) ?? []), i]);
    });
    const queue = [...lanes.values()];
    const results: SyncResult[] = Array.from({ length: mutations.length });
    const worker = async () => {
      for (let lane = queue.shift(); lane; lane = queue.shift())
        for (const i of lane) {
          const m = mutations[i];
          results[i] =
            stored.get(m.idempotencyKey) ??
            (await this.applyCaught(
              { org, audit, source, now: new Date(), memo },
              m,
            ));
        }
    };
    // ponytail: 4 lanes at once fits Prisma's default pool on a 2-CPU host; raise with the pool size.
    await Promise.all(
      Array.from({ length: Math.min(4, queue.length) }, worker),
    );
    return results;
  }

  /** For the online endpoints: refusals surface as HTTP errors. */
  applyOrThrow(
    org: OrgContext,
    audit: AuditContext,
    mutation: SyncMutationInput,
    source: WriteSource,
  ) {
    return this.applyOne(
      { org, audit, source, now: new Date(), memo: new Map() },
      mutation,
    );
  }

  private async applyCaught(
    w: Write,
    mutation: SyncMutationInput,
  ): Promise<SyncResult> {
    try {
      return await this.applyOne(w, mutation);
    } catch (error) {
      if (!(error instanceof HttpException)) throw error;
      const body = error.getResponse() as {
        error?: { code?: string; message?: string };
      };
      return {
        idempotencyKey: mutation.idempotencyKey,
        status: 'rejected',
        error: {
          code: body.error?.code ?? 'ERROR',
          message: body.error?.message ?? error.message,
        },
      };
    }
  }

  private async applyOne(
    w: Write,
    mutation: SyncMutationInput,
    retried = false,
  ): Promise<SyncResult> {
    const { org } = w;
    const db = this.prisma.forOrganization(org.organizationId);
    try {
      const prepared = await this.prepare(w, mutation);
      return await db.$transaction(async (tx) => {
        const applied = await prepared(tx);
        const result: SyncResult = {
          idempotencyKey: mutation.idempotencyKey,
          ...applied,
        };
        await tx.syncMutation.create({
          data: {
            organizationId: org.organizationId,
            membershipId: org.membershipId,
            idempotencyKey: mutation.idempotencyKey,
            type: mutation.type,
            status: result.status === 'superseded' ? 'SUPERSEDED' : 'APPLIED',
            result: result as Prisma.InputJsonValue,
          },
        });
        return result;
      });
    } catch (error) {
      if (!isUniqueViolation(error) || retried) throw error;
      // The key was already applied (a resend, or the same key twice in one batch),
      // or two first marks raced on one (session, enrollment). Look again.
      const stored = await db.syncMutation.findFirst({
        where: { idempotencyKey: mutation.idempotencyKey },
      });
      if (stored) return duplicateOf(stored.result);
      return this.applyOne(w, mutation, true);
    }
  }

  /** Validation and authorisation outside the transaction; the returned function does the writes. */
  private prepare(
    w: Write,
    m: SyncMutationInput,
  ): Promise<(tx: OrgTx) => Promise<Applied>> {
    const { at, skewed } = clampCapturedAt(m.capturedAt, w.now);
    const key = m.idempotencyKey;
    switch (m.type) {
      case 'attendance.mark':
        return this.writeAttendance.prepare(w, m.payload, at, skewed, key);
      case 'memorization.log':
        return this.writeMemorization.prepare(w, m.payload, at, skewed, key);
      case 'memorization.test':
        return this.writeMemorizationTest.prepare(w, m.payload, at, key);
      case 'material.log':
        return this.writeMaterialLog.prepare(w, m.payload, at, skewed, key);
    }
  }


  // Online only: voids and tests
  // -------------------------------------------------------------------------

  /** DM-08: a void marks the row; it is never edited or deleted. Teachers: their own log, the same day. */
  async voidLog(
    org: OrgContext,
    audit: AuditContext,
    logId: string,
    reason: string,
    now = new Date(),
  ) {
    const db = this.prisma.forOrganization(org.organizationId);
    const log = await db.memorizationLog.findFirst({ where: { id: logId } });
    if (!log) throw notFound('Log');

    if (!isStaffContext(org)) {
      if (!log.courseId) throw forbidden();
      await this.scope.forCourse(org, log.courseId, 'write');
      const tz = await this.writeSupport.timezone({ org, memo: new Map() });
      if (
        log.loggedByMemberId !== org.memberId ||
        dateIn(log.loggedAt, tz) !== dateIn(now, tz)
      )
        throw forbidden(
          'Teachers can void only their own logs, on the same day',
        );
    }
    if (log.voidedAt) throw conflict('This log is already void');

    await db.$transaction(async (tx) => {
      await tx.memorizationLog.updateMany({
        where: { id: logId },
        data: {
          voidedAt: now,
          voidedByMemberId: org.memberId,
          voidReason: reason,
        },
      });
      await writeSummary(tx, org.organizationId, log.memberId, log.materialId);
      await this.audit.record(
        audit,
        {
          action: 'memorization.voided',
          entityType: 'memorization_log',
          entityId: logId,
          before: { voidedAt: null },
          after: { voidedAt: now.toISOString(), reason },
        },
        tx,
      );
    });
  }

  /** WF-07: every attempt is kept; `passed` uses the course's pass mark. */
  async recordTest(
    org: OrgContext,
    audit: AuditContext,
    input: CreateTestInput,
    now = new Date(),
  ): Promise<MemorizationTestResponse> {
    const examiner = this.writeSupport.teacherMemberId(org);
    const db = this.prisma.forOrganization(org.organizationId);
    const existing = await db.memorizationTest.findFirst({
      where: { idempotencyKey: input.idempotencyKey },
    });
    if (existing) return toTestResponse(existing);

    const [material, member] = await Promise.all([
      db.material.findFirst({ where: { id: input.materialId } }),
      db.member.findFirst({ where: { id: input.memberId } }),
    ]);
    if (!material) throw notFound('Material');
    if (!member) throw notFound('Member');

    let passMark = 60;
    if (input.courseId) {
      const scope: ClassScope = await this.scope.forCourse(
        org,
        input.courseId,
        'write',
      );
      const enrollment = await db.enrollment.findFirst({
        where: {
          courseId: input.courseId,
          memberId: input.memberId,
          status: 'ACTIVE',
        },
      });
      if (!enrollment) throw notFound('Enrollment');
      await this.scope.assertStudent(
        org,
        scope,
        enrollment.id,
        input.materialId,
      );
      passMark = scope.course.testPassMark;
    } else if (!isStaffContext(org)) {
      throw forbidden('Only staff record a test outside a course');
    }

    if (
      input.range &&
      material.kind === 'QURAN' &&
      !validateRange(toAyahRange(input.range))
    )
      throw badRequest('range', 'Not a valid ayah range');

    const scopeKey = {
      memberId: input.memberId,
      materialId: input.materialId,
      scopeType: input.scopeType,
      juz: input.juz ?? null,
      surahStart: input.range?.surahStart ?? null,
      ayahStart: input.range?.ayahStart ?? null,
      surahEnd: input.range?.surahEnd ?? null,
      ayahEnd: input.range?.ayahEnd ?? null,
      pageFrom: input.pageFrom ?? null,
      pageTo: input.pageTo ?? null,
    };
    const { at } = clampCapturedAt(input.takenAt, now);

    const row = await db.$transaction(async (tx) => {
      const attemptNo =
        (await tx.memorizationTest.count({ where: scopeKey })) + 1;
      const created = await tx.memorizationTest.create({
        data: {
          organizationId: org.organizationId,
          ...scopeKey,
          courseId: input.courseId,
          score: input.score,
          passMark,
          passed: input.score >= passMark,
          attemptNo,
          examinerMemberId: examiner,
          takenAt: at,
          notes: input.notes ?? null,
          idempotencyKey: input.idempotencyKey,
        },
      });
      await this.audit.record(
        audit,
        {
          action: 'test.recorded',
          entityType: 'memorization_test',
          entityId: created.id,
          after: {
            memberId: created.memberId,
            score: created.score,
            passed: created.passed,
            attemptNo,
          },
        },
        tx,
      );
      await emit(tx, audit, {
        type: 'test.recorded',
        aggregateType: 'member',
        aggregateId: created.memberId,
        payload: {
          testId: created.id,
          memberId: created.memberId,
          materialId: created.materialId,
          scope: created.scopeType,
          score: created.score,
          passed: created.passed,
        },
      });
      return created;
    });
    return toTestResponse(row);
  }
}

function toAyahRange(r: AyahRangeInput) {
  return {
    start: { surah: r.surahStart, ayah: r.ayahStart },
    end: { surah: r.surahEnd, ayah: r.ayahEnd },
  };
}

function duplicateOf(result: unknown): SyncResult {
  return { ...(result as SyncResult), status: 'duplicate' };
}

function laneOf(m: SyncMutationInput): string {
  switch (m.type) {
    case 'attendance.mark':
      return `attendance:${m.payload.sessionId}:${m.payload.enrollmentId}`;
    case 'memorization.log':
      return `summary:${m.payload.memberId}:${m.payload.materialId}`;
    case 'memorization.test':
      return `test:${m.payload.memberId}:${m.payload.materialId}:${m.payload.juz}`;
    case 'material.log':
      return `material:${m.idempotencyKey}`;
  }
}
