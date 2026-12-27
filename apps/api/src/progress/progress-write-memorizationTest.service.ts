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
import { badRequest, notFound } from '../common/errors';
@Injectable()
export class ProgressWriteMemorizationTestService {
  constructor(private readonly support: ProgressWriteSupport) {}

  async prepare(
    w: Write,
    p: MemorizationTestPayload,
    at: Date,
    key: string,
  ): Promise<(tx: OrgTx) => Promise<Applied>> {
    const examiner = this.support.teacherMemberId(w.org);
    const db = this.support.prisma.forOrganization(w.org.organizationId);
    const existing = await db.memorizationTest.findFirst({
      where: { idempotencyKey: key },
    });
    if (existing) {
      return async () => ({ status: 'duplicate', entityId: existing.id });
    }

    const material = await this.support.material(w, p.materialId);
    if (material.kind !== 'QURAN')
      throw badRequest('materialId', 'Juz tests apply to the Quran material');

    const scope = await this.support.courseScope(w, p.courseId);
    await this.support.assertCourseMaterial(w, p.courseId, p.materialId);
    const enrollment = await this.support.row(
      w,
      `enrollment:${p.courseId}:${p.memberId}`,
      () =>
        db.enrollment.findFirst({
          where: {
            courseId: p.courseId,
            memberId: p.memberId,
            status: 'ACTIVE',
          },
        }),
      'Enrollment',
    );
    await this.support.student(w, scope, enrollment.id, p.materialId);
    const passMark = scope.course.testPassMark;
    const scopeKey = {
      memberId: p.memberId,
      materialId: p.materialId,
      scopeType: p.scopeType,
      juz: p.juz,
      surahStart: null,
      ayahStart: null,
      surahEnd: null,
      ayahEnd: null,
      pageFrom: null,
      pageTo: null,
    };

    return async (tx) => {
      const attemptNo =
        (await tx.memorizationTest.count({ where: scopeKey })) + 1;
      const created = await tx.memorizationTest.create({
        data: {
          organizationId: w.org.organizationId,
          ...scopeKey,
          courseId: p.courseId,
          score: p.score,
          passMark,
          passed: p.score >= passMark,
          attemptNo,
          examinerMemberId: examiner,
          takenAt: at,
          notes: p.notes ?? null,
          idempotencyKey: key,
        },
      });
      await this.support.audit.record(
        w.audit,
        {
          action: 'test.recorded',
          entityType: 'memorization_test',
          entityId: created.id,
          after: {
            memberId: created.memberId,
            score: created.score,
            passed: created.passed,
            attemptNo,
            source: w.source,
          },
        },
        tx,
      );
      await emit(tx, w.audit, {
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
      return { status: 'applied', entityId: created.id };
    };
  }

  // -------------------------------------------------------------------------
  // memorization.log — append-only, ranges → pages (ADR-0005)
  // -------------------------------------------------------------------------

}
