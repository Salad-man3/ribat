import { Injectable } from '@nestjs/common';
import type { Member } from '@prisma/client';
import type {
  ClassKit,
  CreateSessionInput,
  ListProgressQuery,
  ListSessionsQuery,
  MaterialLogResponse,
  MemorizationLogResponse,
  MemorizationTestResponse,
  CourseHalaqaWall,
  SessionAttendanceResponse,
  SessionResponse,
  StaffSessionsResponse,
  StaffTodayOverview,
  UpdateSessionInput,
} from '@ribat/shared';
import { hifzMapFromData } from './hifz-map';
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
import {
  addDays,
  dateIn,
  fromDateString,
  toDateString,
  zonedToUtc,
} from '../common/zoned-time';
import { memberName } from '../courses/course.mapper';
import { emit } from '../events/emit';
import { PrismaService } from '../prisma/prisma.service';
import {
  ClassScopeService,
  isStaffContext,
  type ClassScope,
} from './class-scope.service';
import {
  toAttendanceResponse,
  toLogResponse,
  toMaterialLogResponse,
  toSummaryResponse,
  toTestResponse,
} from './progress.mapper';

function toSession(row: {
  id: string;
  courseId: string;
  date: Date;
  startsAt: Date;
  endsAt: Date;
  status: SessionResponse['status'];
  topic: string | null;
}): SessionResponse {
  return {
    id: row.id,
    courseId: row.courseId,
    date: toDateString(row.date),
    startsAt: row.startsAt.toISOString(),
    endsAt: row.endsAt.toISOString(),
    status: row.status,
    topic: row.topic,
  };
}

const byName = (a: { member: Member }, b: { member: Member }) =>
  memberName(a.member).localeCompare(memberName(b.member));

@Injectable()
export class ProgressReaderService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
    private readonly scope: ClassScopeService,
  ) {}

  private async timezone(organizationId: string): Promise<string> {
    const org = await this.prisma.platform.organization.findUniqueOrThrow({
      where: { id: organizationId },
      select: { timezone: true },
    });
    return org.timezone;
  }

  private async session(org: OrgContext, sessionId: string) {
    const row = await this.prisma
      .forOrganization(org.organizationId)
      .courseSession.findFirst({ where: { id: sessionId } });
    if (!row) throw notFound('Session');
    return row;
  }

  /** Staff lobby: org-wide sessions in a date range with course and lead teacher. */
  async listStaffSessions(
    org: OrgContext,
    query: ListSessionsQuery,
  ): Promise<StaffSessionsResponse> {
    if (!org.permissions.includes('courses.manage')) throw forbidden();
    const timezone = await this.timezone(org.organizationId);
    const today = dateIn(new Date(), timezone);
    const from = query.from ?? today;
    const to = query.to ?? addDays(from, 6);
    if (to > addDays(from, 92)) {
      throw badRequest('to', 'Ask for at most 92 days at a time');
    }
    const db = this.prisma.forOrganization(org.organizationId);
    const [rows, activeTeachers] = await Promise.all([
      db.courseSession.findMany({
        where: {
          date: { gte: fromDateString(from), lte: fromDateString(to) },
          status: { not: 'CANCELLED' },
        },
        include: { course: true },
        orderBy: [{ date: 'asc' }, { startsAt: 'asc' }],
      }),
      db.teachingAssignment.groupBy({
        by: ['teacherMemberId'],
        where: { endedAt: null },
      }),
    ]);
    const courseIds = [...new Set(rows.map((r) => r.courseId))];
    const assignments = courseIds.length
      ? await db.teachingAssignment.findMany({
          where: { courseId: { in: courseIds }, endedAt: null },
          include: { teacher: true },
          orderBy: [{ role: 'asc' }, { createdAt: 'asc' }],
        })
      : [];
    const leadByCourse = new Map<string, string>();
    for (const row of assignments) {
      const name = memberName(row.teacher);
      const prev = leadByCourse.get(row.courseId);
      if (!prev || row.role === 'LEAD') leadByCourse.set(row.courseId, name);
    }
    return {
      activeTeacherCount: activeTeachers.length,
      sessions: rows.map((row) => ({
        id: row.id,
        courseId: row.courseId,
        courseName: row.course.name,
        date: toDateString(row.date),
        startsAt: row.startsAt.toISOString(),
        endsAt: row.endsAt.toISOString(),
        status: row.status,
        topic: row.topic,
        leadTeacherName: leadByCourse.get(row.courseId) ?? null,
      })),
    };
  }

  /** Live same-day attendance and memorization for the staff lobby (SC-DOD-2). */
  async staffTodayOverview(org: OrgContext): Promise<StaffTodayOverview> {
    if (!org.permissions.includes('courses.manage')) throw forbidden();
    const timezone = await this.timezone(org.organizationId);
    const date = dateIn(new Date(), timezone);
    const dayStart = zonedToUtc(date, '00:00', timezone);
    const dayEnd = zonedToUtc(addDays(date, 1), '00:00', timezone);
    const db = this.prisma.forOrganization(org.organizationId);

    const sessions = await db.courseSession.findMany({
      where: {
        date: fromDateString(date),
        status: { not: 'CANCELLED' },
      },
      include: { course: true },
    });
    const sessionIds = sessions.map((s) => s.id);
    const courseNameById = new Map(
      sessions.map((s) => [s.courseId, s.course.name]),
    );

    const logWhere = {
      loggedAt: { gte: dayStart, lt: dayEnd },
      voidedAt: null,
      countsProgress: true,
    } as const;
    const [absenceRows, logRows, memorizationLogCount] = await Promise.all([
      sessionIds.length
        ? db.attendance.findMany({
            where: { sessionId: { in: sessionIds }, status: 'ABSENT' },
            include: {
              enrollment: { include: { member: true } },
              session: { include: { course: true } },
            },
            orderBy: [{ markedAt: 'desc' }],
            take: 30,
          })
        : Promise.resolve([]),
      db.memorizationLog.findMany({
        where: logWhere,
        include: { member: true, course: true },
        orderBy: { loggedAt: 'desc' },
        take: 20,
      }),
      db.memorizationLog.count({ where: logWhere }),
    ]);

    return {
      date,
      absenceCount: absenceRows.length,
      absences: absenceRows.map((row) => ({
        memberId: row.enrollment.memberId,
        memberName: memberName(row.enrollment.member),
        courseName: row.session.course.name,
      })),
      memorizationLogCount,
      memorizationLogs: logRows.map((row) => ({
        memberId: row.memberId,
        memberName: memberName(row.member),
        courseName:
          row.course?.name ?? courseNameById.get(row.courseId ?? '') ?? '',
        pageFrom: row.pageFrom,
        pageTo: row.pageTo,
      })),
    };
  }

  // -------------------------------------------------------------------------
  // Sessions
  // -------------------------------------------------------------------------

  /** Roster with current marks; a teacher sees their own group only (PERM-11). */
  async roster(
    org: OrgContext,
    sessionId: string,
  ): Promise<SessionAttendanceResponse> {
    const db = this.prisma.forOrganization(org.organizationId);
    const session = await db.courseSession.findFirst({
      where: { id: sessionId },
      include: { course: true },
    });
    if (!session) throw notFound('Session');
    const scope = await this.scope.forCourse(org, session.courseId, 'read');
    const [enrollments, marks] = await Promise.all([
      db.enrollment.findMany({
        where: this.scope.enrollmentFilter(scope),
        include: { member: true },
      }),
      db.attendance.findMany({ where: { sessionId } }),
    ]);
    const markOf = new Map(marks.map((m) => [m.enrollmentId, m]));
    return {
      session: {
        ...toSession(session),
        courseName: session.course.name,
        courseType: session.course.type,
        testPassMark: session.course.testPassMark,
      },
      roster: enrollments.sort(byName).map((e) => {
        const mark = markOf.get(e.id);
        return {
          enrollmentId: e.id,
          memberId: e.memberId,
          name: memberName(e.member),
          attendance: mark ? toAttendanceResponse(mark) : null,
        };
      }),
    };
  }

  // Progress lists
  // -------------------------------------------------------------------------

  /**
   * Staff read everything; a teacher must name a course and sees only the students
   * they teach there. Member and guardian reads go through /members/:id/progress.
   */
  private async listScope(org: OrgContext, query: ListProgressQuery) {
    if (!query.courseId) {
      if (!isStaffContext(org)) throw badRequest('courseId', 'Choose a course');
      return { courseId: undefined, memberIds: undefined };
    }
    const scope = await this.scope.forCourse(org, query.courseId, 'read');
    if (!scope.groupIds)
      return { courseId: query.courseId, memberIds: undefined };
    return {
      courseId: query.courseId,
      memberIds: await this.memberIdsIn(org, scope),
    };
  }

  private async memberIdsIn(
    org: OrgContext,
    scope: ClassScope,
  ): Promise<string[]> {
    const rows = await this.prisma
      .forOrganization(org.organizationId)
      .enrollment.findMany({
        where: this.scope.enrollmentFilter(scope),
        select: { memberId: true },
      });
    return rows.map((r) => r.memberId);
  }

  private async range(org: OrgContext, query: ListProgressQuery) {
    if (!query.from && !query.to) return undefined;
    const tz = await this.timezone(org.organizationId);
    return {
      ...(query.from ? { gte: zonedToUtc(query.from, '00:00', tz) } : {}),
      ...(query.to
        ? { lt: zonedToUtc(addDays(query.to, 1), '00:00', tz) }
        : {}),
    };
  }

  async listLogs(
    org: OrgContext,
    query: ListProgressQuery,
  ): Promise<MemorizationLogResponse[]> {
    const { courseId, memberIds } = await this.listScope(org, query);
    const loggedAt = await this.range(org, query);
    const rows = await this.prisma
      .forOrganization(org.organizationId)
      .memorizationLog.findMany({
        where: {
          ...(courseId ? { courseId } : {}),
          ...(query.materialId ? { materialId: query.materialId } : {}),
          memberId: memberIds
            ? {
                in: query.memberId
                  ? memberIds.filter((m) => m === query.memberId)
                  : memberIds,
              }
            : query.memberId,
          ...(loggedAt ? { loggedAt } : {}),
        },
        orderBy: { loggedAt: 'desc' },
        take: query.limit,
      });
    return rows.map(toLogResponse);
  }

  async listTests(
    org: OrgContext,
    query: ListProgressQuery,
  ): Promise<MemorizationTestResponse[]> {
    const { courseId, memberIds } = await this.listScope(org, query);
    const takenAt = await this.range(org, query);
    const rows = await this.prisma
      .forOrganization(org.organizationId)
      .memorizationTest.findMany({
        where: {
          ...(courseId ? { courseId } : {}),
          ...(query.materialId ? { materialId: query.materialId } : {}),
          memberId: memberIds
            ? {
                in: query.memberId
                  ? memberIds.filter((m) => m === query.memberId)
                  : memberIds,
              }
            : query.memberId,
          ...(takenAt ? { takenAt } : {}),
        },
        orderBy: { takenAt: 'desc' },
        take: query.limit,
      });
    return rows.map(toTestResponse);
  }

  async listMaterialLogs(
    org: OrgContext,
    query: ListProgressQuery,
  ): Promise<MaterialLogResponse[]> {
    let courseId = query.courseId;
    if (query.sessionId)
      courseId = (await this.session(org, query.sessionId)).courseId;
    if (!courseId) throw badRequest('courseId', 'Choose a course or a session');
    const scope = await this.scope.forCourse(org, courseId, 'read');
    const rows = await this.prisma
      .forOrganization(org.organizationId)
      .materialLog.findMany({
        where: {
          session: { courseId },
          ...(query.sessionId ? { sessionId: query.sessionId } : {}),
          ...(query.materialId ? { materialId: query.materialId } : {}),
          ...(scope.groupIds
            ? { OR: [{ groupId: null }, { groupId: { in: scope.groupIds } }] }
            : {}),
        },
        orderBy: { loggedAt: 'desc' },
        take: query.limit,
      });
    return rows.map(toMaterialLogResponse);
  }

  // -------------------------------------------------------------------------
  private async recitationKindsFor(
    db: ReturnType<PrismaService['forOrganization']>,
  ) {
    const kinds = await db.recitationKind.findMany({
      where: { active: true, archivedAt: null },
      orderBy: { name: 'asc' },
    });
    return kinds.map((k) => ({ id: k.id, name: k.name, active: k.active }));
  }
}
