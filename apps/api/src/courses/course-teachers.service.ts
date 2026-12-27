import { Injectable } from '@nestjs/common';
import type {
  AddTeacherInput,
  TeachingAssignmentResponse,
  TeachingRole,
} from '@ribat/shared';
import type { AuditContext } from '../audit/audit-context';
import { AuditService } from '../audit/audit.service';
import { conflict, notFound } from '../common/errors';
import { PrismaService } from '../prisma/prisma.service';
import { CourseAccessService } from './course-access.service';
import { memberName } from './course.mapper';

@Injectable()
export class CourseTeachersService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
    private readonly access: CourseAccessService,
  ) {}

  async listTeachers(
    organizationId: string,
    courseId: string,
  ): Promise<TeachingAssignmentResponse[]> {
    const rows = await this.prisma
      .forOrganization(organizationId)
      .teachingAssignment.findMany({
        where: { courseId },
        include: { teacher: true },
        orderBy: [
          { endedAt: { sort: 'desc', nulls: 'first' } },
          { role: 'asc' },
          { createdAt: 'asc' },
        ],
      });
    return rows.map((row) => ({
      id: row.id,
      courseId: row.courseId,
      teacherMemberId: row.teacherMemberId,
      teacherName: memberName(row.teacher),
      role: row.role,
      createdAt: row.createdAt.toISOString(),
      endedAt: row.endedAt ? row.endedAt.toISOString() : null,
    }));
  }

  async addTeacher(
    organizationId: string,
    courseId: string,
    input: AddTeacherInput,
    auditCtx: AuditContext,
  ): Promise<TeachingAssignmentResponse[]> {
    const course = await this.access.writable(organizationId, courseId);
    const db = this.prisma.forOrganization(organizationId);
    const member = await db.member.findFirst({
      where: { id: input.memberId, status: 'ACTIVE' },
    });
    if (!member) throw notFound('Member');

    const active = await db.teachingAssignment.findMany({
      where: { courseId, endedAt: null },
    });
    const current = active.find((a) => a.teacherMemberId === member.id);
    if (!current && active.length >= 1 && !course.isHierarchical) {
      throw conflict(
        'Turn on "several teachers" for this course to add a second teacher',
      );
    }
    const soleTeacher =
      active.length === 0 || (active.length === 1 && current !== undefined);
    const role: TeachingRole = soleTeacher
      ? 'LEAD'
      : (input.role ?? current?.role ?? 'TEACHER');
    if (current?.role === 'LEAD' && role === 'TEACHER') {
      throw conflict('Make another teacher the lead first');
    }

    await db.$transaction(async (tx) => {
      if (role === 'LEAD') {
        await tx.teachingAssignment.updateMany({
          where: {
            courseId,
            endedAt: null,
            role: 'LEAD',
            teacherMemberId: { not: member.id },
          },
          data: { role: 'TEACHER' },
        });
      }
      const existing = await tx.teachingAssignment.findFirst({
        where: { courseId, teacherMemberId: member.id },
      });
      if (existing) {
        await tx.teachingAssignment.updateMany({
          where: { id: existing.id },
          data: { role, endedAt: null },
        });
      } else {
        await tx.teachingAssignment.create({
          data: { organizationId, courseId, teacherMemberId: member.id, role },
        });
      }
    });
    await this.audit.record(auditCtx, {
      action: 'teacher.assigned',
      entityType: 'course',
      entityId: courseId,
      after: { teacherMemberId: member.id, role },
    });
    return this.listTeachers(organizationId, courseId);
  }

  async removeTeacher(
    organizationId: string,
    courseId: string,
    memberId: string,
    auditCtx: AuditContext,
  ): Promise<TeachingAssignmentResponse[]> {
    await this.access.writable(organizationId, courseId);
    const db = this.prisma.forOrganization(organizationId);
    const assignment = await db.teachingAssignment.findFirst({
      where: { courseId, teacherMemberId: memberId, endedAt: null },
    });
    if (!assignment) throw notFound('Teacher');
    if (
      await db.courseGroup.count({
        where: { courseId, teacherMemberId: memberId },
      })
    ) {
      throw conflict(
        'This teacher leads a group; give the group to another teacher first',
      );
    }
    const others = await db.teachingAssignment.count({
      where: { courseId, endedAt: null, id: { not: assignment.id } },
    });
    if (assignment.role === 'LEAD' && others > 0) {
      throw conflict('Make another teacher the lead first');
    }
    await db.teachingAssignment.updateMany({
      where: { id: assignment.id },
      data: { endedAt: new Date() },
    });
    await this.audit.record(auditCtx, {
      action: 'teacher.removed',
      entityType: 'course',
      entityId: courseId,
      before: { teacherMemberId: memberId, role: assignment.role },
    });
    return this.listTeachers(organizationId, courseId);
  }
}
