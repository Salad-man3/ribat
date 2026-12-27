import { HttpException, Injectable } from '@nestjs/common';
import { Prisma } from '../generated/prisma/client.js';
import type { MaterialKind, WriteSource } from '@prisma/client';
import { ayahsInRange, pagesForRange, validateRange } from '@ribat/quran-data';
import type {
  AttendanceMarkPayload,
  AyahRangeInput,
  MaterialLogPayload,
  MemorizationLogPayload,
  MemorizationTestPayload,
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
  notFound,
} from '../common/errors';
import { addDays, dateIn } from '../common/zoned-time';
import { PrismaService, type OrgTx } from '../prisma/prisma.service';
import {
  ClassScopeService,
  isStaffContext,
  type ClassScope,
} from './class-scope.service';
import { PointsLedgerService } from '../points/points-ledger.service';
import {
  incomingAttendanceWins,
  teacherMayEditSession,
  teacherMayWriteSession,
  TEACHER_PAST_SESSION_EDIT_DAYS,
} from './policy';
import { toAttendanceResponse } from './progress.mapper';
import { emit } from '../events/emit';
import { writeSummary } from './memorization-summary';

export type Write = {
  org: OrgContext;
  audit: AuditContext;
  source: WriteSource;
  now: Date;
  memo: Map<string, Promise<unknown>>;
};
export type Applied = Omit<SyncResult, 'idempotencyKey'>;

export function once<T>(w: Write, key: string, load: () => Promise<T>): Promise<T> {
  let hit = w.memo.get(key) as Promise<T> | undefined;
  if (!hit) {
    hit = load();
    hit.catch(() => undefined);
    w.memo.set(key, hit);
  }
  return hit;
}

function toAyahRange(r: AyahRangeInput) {
  return {
    start: { surah: r.surahStart, ayah: r.ayahStart },
    end: { surah: r.surahEnd, ayah: r.ayahEnd },
  };
}

export function resolveSpan(
  kind: MaterialKind,
  totalPages: number | null,
  p: MemorizationLogPayload,
) {
  if (kind === 'QURAN') {
    if (!p.range) throw badRequest('range', 'A Quran log needs an ayah range');
    const range = toAyahRange(p.range);
    if (!validateRange(range))
      throw badRequest('range', 'Not a valid ayah range');
    const pages = pagesForRange(range);
    return {
      ...p.range,
      pageFrom: pages.from,
      pageTo: pages.to,
      ayahCount: ayahsInRange(range),
    };
  }
  if (p.range || p.pageFrom === undefined || p.pageTo === undefined)
    throw badRequest('pageFrom', 'A text log needs a page range');
  if (totalPages && p.pageTo > totalPages)
    throw badRequest('pageTo', `This material has ${totalPages} pages`);
  return { pageFrom: p.pageFrom, pageTo: p.pageTo, ayahCount: null };
}

@Injectable()
export class ProgressWriteSupport {
  constructor(
    readonly prisma: PrismaService,
    readonly audit: AuditService,
    private readonly scope: ClassScopeService,
    readonly points: PointsLedgerService,
  ) {}

  timezone(w: Pick<Write, 'org' | 'memo'>): Promise<string> {
    return once(w as Write, 'tz', () =>
      this.prisma.platform.organization
        .findUniqueOrThrow({
          where: { id: w.org.organizationId },
          select: { timezone: true },
        })
        .then((o) => o.timezone),
    );
  }

  courseScope(w: Write, courseId: string): Promise<ClassScope> {
    return once(w, `scope:${courseId}`, () =>
      this.scope.forCourse(w.org, courseId, 'write'),
    );
  }

  student(
    w: Write,
    scope: ClassScope,
    enrollmentId: string,
    materialId?: string,
  ) {
    return once(
      w,
      `student:${scope.course.id}:${enrollmentId}:${materialId ?? ''}`,
      () => this.scope.assertStudent(w.org, scope, enrollmentId, materialId),
    );
  }

  row<T>(
    w: Write,
    key: string,
    load: () => Promise<T | null>,
    what: string,
  ): Promise<T> {
    return once(w, key, async () => {
      const found = await load();
      if (!found) throw notFound(what);
      return found;
    });
  }

  /** `at` is the clamped class time, so a sync the morning after still counts as the class day. */
  async writableSession(w: Write, sessionId: string, at: Date) {
    const db = this.prisma.forOrganization(w.org.organizationId);
    const session = await this.row(
      w,
      `session:${sessionId}`,
      () => db.courseSession.findFirst({ where: { id: sessionId } }),
      'Session',
    );
    if (session.status === 'CANCELLED')
      throw conflict('This session was cancelled');
    const scope = await this.courseScope(w, session.courseId);
    const tz = await this.timezone(w);
    if (
      !scope.staff &&
      !teacherMayWriteSession(at, session, tz) &&
      !teacherMayEditSession(w.now, session, tz)
    )
      throw forbidden(
        `Teachers can change a class on its day or within ${TEACHER_PAST_SESSION_EDIT_DAYS} days after`,
      );
    return { session, scope };
  }

  /** The first record on a session marks it held; the cached row is updated so the batch does it once. */
  async markHeld(tx: OrgTx, session: { id: string; status: string }) {
    if (session.status !== 'SCHEDULED') return;
    await tx.courseSession.updateMany({
      where: { id: session.id, status: 'SCHEDULED' },
      data: { status: 'HELD' },
    });
    session.status = 'HELD';
  }

  teacherMemberId(org: OrgContext): string {
    if (!org.memberId) throw forbidden('Your account has no member profile');
    return org.memberId;
  }

  material(w: Write, materialId: string) {
    const db = this.prisma.forOrganization(w.org.organizationId);
    return this.row(
      w,
      `material:${materialId}`,
      () => db.material.findFirst({ where: { id: materialId } }),
      'Material',
    );
  }

  assertCourseMaterial(w: Write, courseId: string, materialId: string) {
    return once(w, `link:${courseId}:${materialId}`, async () => {
      const link = await this.prisma
        .forOrganization(w.org.organizationId)
        .courseMaterial.findFirst({ where: { courseId, materialId } });
      if (!link) throw conflict('This material is not part of the course');
    });
  }
}
