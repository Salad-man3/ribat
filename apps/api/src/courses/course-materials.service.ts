import { Injectable } from '@nestjs/common';
import type { Course } from '@prisma/client';
import type {
  AddCourseMaterialInput,
  CourseMaterialResponse,
} from '@ribat/shared';
import type { AuditContext } from '../audit/audit-context';
import { AuditService } from '../audit/audit.service';
import { badRequest, conflict, notFound } from '../common/errors';
import { toMaterialResponse } from '../materials/material.mapper';
import { MaterialsService } from '../materials/materials.service';
import { PrismaService } from '../prisma/prisma.service';

function badRequestTrack(type: Course['type']): never {
  throw badRequest(
    'track',
    type === 'MEMORIZATION'
      ? 'A memorization course only takes memorization materials'
      : 'An explanation course only takes explanation materials',
  );
}

@Injectable()
export class CourseMaterialsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
    private readonly materials: MaterialsService,
  ) {}

  async listMaterials(
    organizationId: string,
    courseId: string,
  ): Promise<CourseMaterialResponse[]> {
    const rows = await this.prisma
      .forOrganization(organizationId)
      .courseMaterial.findMany({
        where: { courseId },
        include: { material: true },
        orderBy: [{ order: 'asc' }],
      });
    return rows.map((row) => ({
      id: row.id,
      courseId: row.courseId,
      materialId: row.materialId,
      track: row.track,
      order: row.order,
      material: toMaterialResponse(row.material),
    }));
  }

  async addMaterial(
    organizationId: string,
    course: Course,
    input: AddCourseMaterialInput,
    auditCtx: AuditContext,
  ): Promise<CourseMaterialResponse[]> {
    const allowed = course.type === 'BOTH' || course.type === input.track;
    if (!allowed) badRequestTrack(course.type);

    const materialId = input.newMaterial
      ? (
          await this.materials.create(
            organizationId,
            input.newMaterial,
            auditCtx,
          )
        ).id
      : (await this.materials.findActive(organizationId, input.materialId!)).id;

    const db = this.prisma.forOrganization(organizationId);
    const existing = await db.courseMaterial.findFirst({
      where: { courseId: course.id, materialId },
    });
    if (existing) throw conflict('This material is already on the course');

    const order =
      input.order ??
      (await db.courseMaterial.count({ where: { courseId: course.id } }));
    const row = await db.courseMaterial.create({
      data: {
        organizationId,
        courseId: course.id,
        materialId,
        track: input.track,
        order,
      },
    });
    await this.audit.record(auditCtx, {
      action: 'course_material.added',
      entityType: 'course_material',
      entityId: row.id,
      after: { courseId: course.id, materialId, track: input.track },
    });
    return this.listMaterials(organizationId, course.id);
  }

  async removeMaterial(
    organizationId: string,
    course: Course,
    materialId: string,
    auditCtx: AuditContext,
  ): Promise<void> {
    const db = this.prisma.forOrganization(organizationId);
    const link = await db.courseMaterial.findFirst({
      where: { courseId: course.id, materialId },
    });
    if (!link) throw notFound('Course material');
    if (
      await db.courseGroup.count({ where: { courseId: course.id, materialId } })
    ) {
      throw conflict(
        'A group teaches this material; delete or change that group first',
      );
    }
    await db.courseMaterial.deleteMany({ where: { id: link.id } });
    await this.audit.record(auditCtx, {
      action: 'course_material.removed',
      entityType: 'course_material',
      entityId: link.id,
      before: { courseId: course.id, materialId },
    });
  }
}
