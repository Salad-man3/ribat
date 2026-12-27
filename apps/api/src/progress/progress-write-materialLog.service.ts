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

import { badRequest, forbidden, notFound } from '../common/errors';
@Injectable()
export class ProgressWriteMaterialLogService {
  constructor(private readonly support: ProgressWriteSupport) {}

  async prepare(
    w: Write,
    p: MaterialLogPayload,
    at: Date,
    skewed: boolean,
    key: string,
  ): Promise<(tx: OrgTx) => Promise<Applied>> {
    const loggedBy = this.support.teacherMemberId(w.org);
    const { session, scope } = await this.support.writableSession(
      w,
      p.sessionId,
      at,
    );
    await this.support.assertCourseMaterial(w, session.courseId, p.materialId);
    const db = this.support.prisma.forOrganization(w.org.organizationId);
    const material = await this.support.material(w, p.materialId);
    if (material.totalPages && p.pageTo > material.totalPages)
      throw badRequest(
        'pageTo',
        `This material has ${material.totalPages} pages`,
      );

    const groupId = p.groupId ?? null;
    if (groupId) {
      const group = await db.courseGroup.findFirst({
        where: { id: groupId, courseId: session.courseId },
      });
      if (!group) throw notFound('Group');
      if (scope.groupIds && !scope.groupIds.includes(groupId))
        throw forbidden('This is not your group');
    } else if (scope.groupIds) {
      throw badRequest('groupId', 'Choose the group this class was for');
    }

    return async (tx) => {
      const row = await tx.materialLog.create({
        data: {
          organizationId: w.org.organizationId,
          sessionId: p.sessionId,
          materialId: p.materialId,
          groupId,
          pageFrom: p.pageFrom,
          pageTo: p.pageTo,
          note: p.note ?? null,
          loggedByMemberId: loggedBy,
          loggedAt: at,
          source: w.source,
          idempotencyKey: key,
        },
      });
      await this.support.markHeld(tx, session);
      await this.support.audit.record(
        w.audit,
        {
          action: 'material_log.created',
          entityType: 'material_log',
          entityId: row.id,
          after: {
            sessionId: row.sessionId,
            materialId: row.materialId,
            groupId,
            pageFrom: row.pageFrom,
            pageTo: row.pageTo,
            clockSkew: skewed || undefined,
          },
        },
        tx,
      );
      return { status: 'applied', entityId: row.id };
    };
  }

  // -------------------------------------------------------------------------
}
