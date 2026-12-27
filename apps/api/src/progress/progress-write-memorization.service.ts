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
  type Applied,
  type Write,
  resolveSpan,
} from './progress-write-support.service';

import { emit } from '../events/emit';
import { writeSummary } from './memorization-summary';
import { badRequest, forbidden, notFound } from '../common/errors';
import { addDays, dateIn } from '../common/zoned-time';
import { isStaffContext } from './class-scope.service';
import { TEACHER_PAST_SESSION_EDIT_DAYS } from './policy';
@Injectable()
export class ProgressWriteMemorizationService {
  constructor(private readonly support: ProgressWriteSupport) {}

  async prepare(
    w: Write,
    p: MemorizationLogPayload,
    at: Date,
    skewed: boolean,
    key: string,
  ): Promise<(tx: OrgTx) => Promise<Applied>> {
    const loggedBy = this.support.teacherMemberId(w.org);
    const db = this.support.prisma.forOrganization(w.org.organizationId);
    const material = await this.support.material(w, p.materialId);
    await this.support.row(
      w,
      `member:${p.memberId}`,
      () => db.member.findFirst({ where: { id: p.memberId } }),
      'Member',
    );

    if (p.courseId) {
      const courseId = p.courseId;
      const scope = await this.support.courseScope(w, courseId);
      if (!scope.staff) {
        const tz = await this.support.timezone(w);
        const logDay = dateIn(at, tz);
        const today = dateIn(w.now, tz);
        const oldest = addDays(today, -TEACHER_PAST_SESSION_EDIT_DAYS);
        if (logDay > today || logDay < oldest)
          throw forbidden(
            `Teachers can log for dates within the last ${TEACHER_PAST_SESSION_EDIT_DAYS} days`,
          );
      }
      await this.support.assertCourseMaterial(w, courseId, p.materialId);
      const enrollment = await this.support.row(
        w,
        `enrollment:${courseId}:${p.memberId}`,
        () =>
          db.enrollment.findFirst({
            where: { courseId, memberId: p.memberId, status: 'ACTIVE' },
          }),
        'Enrollment',
      );
      await this.support.student(w, scope, enrollment.id, p.materialId);
    } else if (!isStaffContext(w.org)) {
      throw forbidden('Only staff record a starting level');
    }

    let recitationKindId: string | null = null;
    if (p.recitationKindId) {
      const kind = await db.recitationKind.findFirst({
        where: { id: p.recitationKindId, active: true, archivedAt: null },
      });
      if (!kind) throw notFound('Recitation kind');
      recitationKindId = kind.id;
      if (p.type !== 'NEW')
        throw badRequest('type', 'Custom kinds log as new memorization');
    }

    const span = resolveSpan(material.kind, material.totalPages, p);

    return async (tx) => {
      const row = await tx.memorizationLog.create({
        data: {
          organizationId: w.org.organizationId,
          memberId: p.memberId,
          materialId: p.materialId,
          courseId: p.courseId,
          type: p.type,
          recitationKindId,
          ...span,
          grade: p.grade ?? null,
          mistakes: p.mistakes,
          countsProgress: p.countsProgress ?? true,
          note: p.note ?? null,
          loggedByMemberId: loggedBy,
          loggedAt: at,
          source: w.source,
          idempotencyKey: key,
        },
      });
      await writeSummary(tx, w.org.organizationId, p.memberId, p.materialId);
      await this.support.audit.record(
        w.audit,
        {
          action: 'memorization.logged',
          entityType: 'memorization_log',
          entityId: row.id,
          after: {
            memberId: row.memberId,
            materialId: row.materialId,
            courseId: row.courseId,
            type: row.type,
            pageFrom: row.pageFrom,
            pageTo: row.pageTo,
            source: w.source,
            clockSkew: skewed || undefined,
          },
        },
        tx,
      );
      await emit(tx, w.audit, {
        type: 'memorization.logged',
        aggregateType: 'member',
        aggregateId: row.memberId,
        payload: {
          logId: row.id,
          memberId: row.memberId,
          materialId: row.materialId,
          courseId: row.courseId,
          type: row.type,
          pages: row.pageTo - row.pageFrom + 1,
          grade: row.grade,
        },
      });
      await this.support.points.awardRecitationInTx(
        tx,
        w.org.organizationId,
        row.memberId,
        row.grade,
        row.id,
      );
      return { status: 'applied', entityId: row.id };
    };
  }

}
