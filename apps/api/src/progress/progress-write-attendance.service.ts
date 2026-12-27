import { Injectable } from '@nestjs/common';
import type {
  AttendanceMarkPayload,
  MaterialLogPayload,
  MemorizationLogPayload,
  MemorizationTestPayload,
} from '@ribat/shared';
import type { OrgTx } from '../prisma/prisma.service';
import {
  ProgressWriteSupport,
  once,
  type Applied,
  type Write,
} from './progress-write-support.service';

import { toAttendanceResponse } from './progress.mapper';
import { emit } from '../events/emit';
import { incomingAttendanceWins } from './policy';
@Injectable()
export class ProgressWriteAttendanceService {
  constructor(private readonly support: ProgressWriteSupport) {}

  async prepare(
    w: Write,
    p: AttendanceMarkPayload,
    at: Date,
    skewed: boolean,
    key: string,
  ): Promise<(tx: OrgTx) => Promise<Applied>> {
    const marker = this.support.teacherMemberId(w.org);
    const { session, scope } = await this.support.writableSession(
      w,
      p.sessionId,
      at,
    );
    const enrollment = await this.support.student(w, scope, p.enrollmentId);
    // Decision 8.3: an absence already covered by an accepted excuse is recorded as excused.
    const status =
      p.status === 'ABSENT' &&
      (await this.excused(w, enrollment.memberId, session))
        ? 'EXCUSED'
        : p.status;

    return async (tx) => {
      const existing = await tx.attendance.findFirst({
        where: { sessionId: p.sessionId, enrollmentId: p.enrollmentId },
      });
      const incoming = {
        status,
        markedByMemberId: marker,
        markedAt: at,
      };

      if (existing && !incomingAttendanceWins(existing.markedAt, at)) {
        // The losing value is kept in the audit log, never silently dropped (SYNC-13).
        await this.support.audit.record(
          w.audit,
          {
            action: 'attendance.superseded',
            entityType: 'attendance',
            entityId: existing.id,
            before: {
              ...incoming,
              idempotencyKey: key,
              clockSkew: skewed || undefined,
            },
            after: toAttendanceResponse(existing),
          },
          tx,
        );
        return {
          status: 'superseded',
          entityId: existing.id,
          server: toAttendanceResponse(existing),
        };
      }

      const data = { ...incoming, source: w.source, idempotencyKey: key };
      const row = existing
        ? await tx.attendance
            .updateManyAndReturn({
              where: { id: existing.id },
              data: { ...data, supersededCount: { increment: 1 } },
            })
            .then((rows) => rows[0])
        : await tx.attendance.create({
            data: {
              organizationId: w.org.organizationId,
              sessionId: p.sessionId,
              enrollmentId: p.enrollmentId,
              ...data,
            },
          });
      await this.support.markHeld(tx, session);

      await this.support.audit.record(
        w.audit,
        {
          action: existing ? 'attendance.corrected' : 'attendance.marked',
          entityType: 'attendance',
          entityId: row.id,
          before: existing ? toAttendanceResponse(existing) : undefined,
          after: {
            ...toAttendanceResponse(row),
            source: w.source,
            clockSkew: skewed || undefined,
          },
        },
        tx,
      );
      await emit(tx, w.audit, {
        type: 'attendance.marked',
        aggregateType: 'attendance',
        aggregateId: row.id,
        payload: {
          sessionId: row.sessionId,
          enrollmentId: row.enrollmentId,
          status: row.status,
          markedByMemberId: marker,
          supersededMemberId: existing?.markedByMemberId ?? null,
        },
      });
      const enrollment = await tx.enrollment.findFirstOrThrow({
        where: { id: row.enrollmentId },
      });
      await this.support.points.awardAttendanceInTx(
        tx,
        w.org.organizationId,
        enrollment.memberId,
        row.status,
        row.id,
        existing?.status,
      );
      return { status: 'applied', entityId: row.id };
    };
  }

  private excused(
    w: Write,
    memberId: string,
    session: { courseId: string; date: Date },
  ): Promise<boolean> {
    const key = `excuse:${memberId}:${session.courseId}:${session.date.toISOString()}`;
    return once(w, key, async () => {
      const excuse = await this.support.prisma
        .forOrganization(w.org.organizationId)
        .excuseRequest.findFirst({
          where: {
            memberId,
            status: 'ACCEPTED',
            fromDate: { lte: session.date },
            toDate: { gte: session.date },
            OR: [{ courseId: null }, { courseId: session.courseId }],
          },
        });
      return excuse !== null;
    });
  }
}
