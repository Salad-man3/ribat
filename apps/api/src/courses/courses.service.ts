import { Injectable } from '@nestjs/common';
import type { Course, Prisma } from '@prisma/client';
import type {
  AddCourseMaterialInput,
  AddTeacherInput,
  CourseResponse,
  CourseStatus,
  CreateCourseInput,
  ListCoursesQuery,
  MyCourseResponse,
  UpdateCourseInput,
} from '@ribat/shared';
import type { AuditContext } from '../audit/audit-context';
import { AuditService } from '../audit/audit.service';
import { badRequest, conflict, notFound } from '../common/errors';
import { dateIn, fromDateString } from '../common/zoned-time';
import { SessionsQueue } from '../jobs/sessions-queue';
import { MaterialsService } from '../materials/materials.service';
import { PrismaService } from '../prisma/prisma.service';
import { CustomFieldsService } from '../custom-fields/custom-fields.service';
import { assertWritable, CourseAccessService } from './course-access.service';
import { CourseMaterialsService } from './course-materials.service';
import { CourseTeachersService } from './course-teachers.service';
import { toCourseResponse } from './course.mapper';
import { canTransition } from './lifecycle';

const optionalDate = (value: string | undefined) =>
  value === undefined ? undefined : fromDateString(value);

@Injectable()
export class CoursesService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
    private readonly access: CourseAccessService,
    private readonly materials: MaterialsService,
    private readonly sessions: SessionsQueue,
    private readonly customFields: CustomFieldsService,
    private readonly courseMaterials: CourseMaterialsService,
    private readonly courseTeachers: CourseTeachersService,
  ) {}

  // -------------------------------------------------------------------------
  // Courses and lifecycle (T202)
  // -------------------------------------------------------------------------

  async list(
    organizationId: string,
    query: ListCoursesQuery,
  ): Promise<CourseResponse[]> {
    const rows = await this.prisma
      .forOrganization(organizationId)
      .course.findMany({
        where: {
          kind: 'HALAQA',
          type: query.type,
          status: query.status ?? { not: 'ARCHIVED' },
        },
        orderBy: [{ name: 'asc' }],
      });
    return rows.map(toCourseResponse);
  }

  async get(organizationId: string, id: string): Promise<CourseResponse> {
    return toCourseResponse(await this.access.find(organizationId, id));
  }

  async create(
    organizationId: string,
    input: CreateCourseInput,
    auditCtx: AuditContext,
  ): Promise<CourseResponse> {
    await this.assertProgram(organizationId, input.programId);
    const {
      programId,
      startDate,
      endDate,
      customValues: customPatch,
      ...rest
    } = input;
    const linked = programId ?? null;
    const customValues =
      customPatch === undefined
        ? {}
        : await this.customFields.sanitizeForCreate(
            organizationId,
            'COURSE',
            customPatch,
          );
    const row = await this.prisma
      .forOrganization(organizationId)
      .course.create({
        data: {
          organizationId,
          ...rest,
          customValues,
          programId: linked,
          startDate: linked ? null : optionalDate(startDate),
          endDate: linked ? null : optionalDate(endDate),
        },
      });
    await this.audit.record(auditCtx, {
      action: 'course.created',
      entityType: 'course',
      entityId: row.id,
      after: toCourseResponse(row),
    });
    return toCourseResponse(row);
  }

  async update(
    organizationId: string,
    id: string,
    input: UpdateCourseInput,
    auditCtx: AuditContext,
  ): Promise<CourseResponse> {
    const db = this.prisma.forOrganization(organizationId);
    const before = await this.access.writable(organizationId, id);
    await this.assertToggles(organizationId, before, input);
    await this.assertProgram(organizationId, input.programId);

    const {
      programId,
      startDate,
      endDate,
      customValues: customPatch,
      ...rest
    } = input;
    const linked =
      programId !== undefined ? (programId ?? null) : before.programId;
    const datePatch = linked
      ? { startDate: null, endDate: null }
      : {
          ...(startDate !== undefined
            ? { startDate: optionalDate(startDate) ?? null }
            : {}),
          ...(endDate !== undefined
            ? { endDate: optionalDate(endDate) ?? null }
            : {}),
        };
    const customValues =
      customPatch === undefined
        ? undefined
        : await this.customFields.sanitizeForUpdate(
            organizationId,
            'COURSE',
            before.customValues,
            customPatch,
          );
    await db.course.updateMany({
      where: { id },
      data: {
        ...rest,
        ...(customValues !== undefined ? { customValues } : {}),
        ...(programId !== undefined ? { programId: programId ?? null } : {}),
        ...datePatch,
      },
    });
    const after = await this.access.find(organizationId, id);
    await this.audit.record(auditCtx, {
      action: 'course.updated',
      entityType: 'course',
      entityId: id,
      before: toCourseResponse(before),
      after: toCourseResponse(after),
    });
    const datesChanged =
      programId !== undefined ||
      startDate !== undefined ||
      endDate !== undefined;
    if (datesChanged) {
      await this.sessions.generateCourse(organizationId, id);
    }
    return toCourseResponse(after);
  }

  private async assertProgram(
    organizationId: string,
    programId: string | null | undefined,
  ) {
    if (!programId) return;
    const row = await this.prisma
      .forOrganization(organizationId)
      .program.findFirst({
        where: { id: programId, archivedAt: null },
      });
    if (!row) throw notFound('Program');
  }

  /**
   * DM-07: toggle 1 (several teachers) and toggle 2 (groups) cannot be switched off while
   * something depends on them, and groups need several teachers.
   */
  private async assertToggles(
    organizationId: string,
    course: Course,
    input: UpdateCourseInput,
  ) {
    const db = this.prisma.forOrganization(organizationId);
    const hierarchical = input.isHierarchical ?? course.isHierarchical;
    const groups = input.hasGroups ?? course.hasGroups;
    if (groups && !hierarchical) {
      throw conflict(
        'COURSE_GROUPS_NEED_HIERARCHY',
        'Groups need several teachers: turn on the hierarchical option first',
      );
    }
    if (input.isHierarchical === false && course.isHierarchical) {
      const teachers = await db.teachingAssignment.count({
        where: { courseId: course.id, endedAt: null },
      });
      if (teachers > 1) {
        throw conflict(
          'COURSE_TEACHERS_BEFORE_HIERARCHY_OFF',
          'Remove the extra teachers before turning this off',
        );
      }
    }
    if (
      (input.hasGroups === false || input.isHierarchical === false) &&
      course.hasGroups
    ) {
      const count = await db.courseGroup.count({
        where: { courseId: course.id },
      });
      if (count > 0) {
        throw conflict(
          'COURSE_GROUPS_BEFORE_TOGGLE_OFF',
          'Delete the groups before turning this off',
        );
      }
    }
  }

  async changeStatus(
    organizationId: string,
    id: string,
    status: CourseStatus,
    auditCtx: AuditContext,
  ): Promise<CourseResponse> {
    const db = this.prisma.forOrganization(organizationId);
    const before = await this.access.find(organizationId, id);
    if (!canTransition(before.status, status)) {
      throw conflict(
        `A ${before.status.toLowerCase()} course cannot become ${status.toLowerCase()}`,
      );
    }

    await db.course.updateMany({ where: { id }, data: { status } });
    if (status === 'FINISHED') {
      // Finished means completed: COMPLETED_COURSE requirements read these rows.
      const settings =
        await this.prisma.platform.organization.findUniqueOrThrow({
          where: { id: organizationId },
        });
      await db.enrollment.updateMany({
        where: { courseId: id, status: 'ACTIVE' },
        data: {
          status: 'COMPLETED',
          endedAt: fromDateString(dateIn(new Date(), settings.timezone)),
        },
      });
    }
    await this.audit.record(auditCtx, {
      action: 'course.status_changed',
      entityType: 'course',
      entityId: id,
      before: { status: before.status },
      after: { status },
    });
    // ACTIVE generates sessions; PAUSED / FINISHED / ARCHIVED clear future ones.
    await this.sessions.generateCourse(organizationId, id);
    return toCourseResponse(await this.access.find(organizationId, id));
  }

  async listMaterials(organizationId: string, courseId: string) {
    return this.courseMaterials.listMaterials(organizationId, courseId);
  }

  async addMaterial(
    organizationId: string,
    course: Course,
    input: AddCourseMaterialInput,
    auditCtx: AuditContext,
  ) {
    return this.courseMaterials.addMaterial(
      organizationId,
      course,
      input,
      auditCtx,
    );
  }

  async removeMaterial(
    organizationId: string,
    course: Course,
    materialId: string,
    auditCtx: AuditContext,
  ) {
    return this.courseMaterials.removeMaterial(
      organizationId,
      course,
      materialId,
      auditCtx,
    );
  }

  async listTeachers(organizationId: string, courseId: string) {
    return this.courseTeachers.listTeachers(organizationId, courseId);
  }

  async addTeacher(
    organizationId: string,
    courseId: string,
    input: AddTeacherInput,
    auditCtx: AuditContext,
  ) {
    return this.courseTeachers.addTeacher(
      organizationId,
      courseId,
      input,
      auditCtx,
    );
  }

  async removeTeacher(
    organizationId: string,
    courseId: string,
    memberId: string,
    auditCtx: AuditContext,
  ) {
    return this.courseTeachers.removeTeacher(
      organizationId,
      courseId,
      memberId,
      auditCtx,
    );
  }

  /** PERM-03: the courses a member teaches. Archived courses drop off. */
  async myCourses(
    organizationId: string,
    memberId: string | null,
  ): Promise<MyCourseResponse[]> {
    if (!memberId) return [];
    const rows = await this.prisma
      .forOrganization(organizationId)
      .teachingAssignment.findMany({
        where: {
          teacherMemberId: memberId,
          endedAt: null,
          course: { status: { not: 'ARCHIVED' } },
        },
        include: { course: true },
        orderBy: {
          course: { name: 'asc' },
        } satisfies Prisma.TeachingAssignmentOrderByWithRelationInput,
      });
    return rows.map((row) => ({
      ...toCourseResponse(row.course),
      teachingRole: row.role,
    }));
  }

  assertWritable(course: Course): void {
    assertWritable(course);
  }
}
