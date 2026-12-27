import { Injectable } from '@nestjs/common';
import type { Member } from '@prisma/client';
import type { ClassKit } from '@ribat/shared';
import { hifzMapFromData } from './hifz-map';
import type { OrgContext } from '../auth/org-context.guard';
import {
  addDays,
  dateIn,
  fromDateString,
  toDateString,
} from '../common/zoned-time';
import { memberName } from '../courses/course.mapper';
import { PrismaService } from '../prisma/prisma.service';
import { ClassScopeService } from './class-scope.service';
import { toSummaryResponse } from './progress.mapper';

const byName = (a: { member: Member }, b: { member: Member }) =>
  memberName(a.member).localeCompare(memberName(b.member));

@Injectable()
export class ClassKitService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly scope: ClassScopeService,
  ) {}

  private async timezone(organizationId: string): Promise<string> {
    const org = await this.prisma.platform.organization.findUniqueOrThrow({
      where: { id: organizationId },
      select: { timezone: true },
    });
    return org.timezone;
  }

  async classKit(org: OrgContext, now = new Date()): Promise<ClassKit> {
    const timezone = await this.timezone(org.organizationId);
    const date = dateIn(now, timezone);
    const kit: ClassKit = {
      kitVersion: now.toISOString(),
      generatedAt: now.toISOString(),
      date,
      timezone,
      memberId: org.memberId ?? '00000000-0000-0000-0000-000000000000',
      sessions: [],
      materials: [],
      positions: [],
      todayLogs: [],
      explanationProgress: [],
      recitationKinds: [],
      memberHifzMaps: [],
      planTargets: [],
    };
    if (!org.memberId) return kit;

    const db = this.prisma.forOrganization(org.organizationId);
    const assignments = await db.teachingAssignment.findMany({
      where: {
        teacherMemberId: org.memberId,
        endedAt: null,
        course: { status: { in: ['ACTIVE', 'PAUSED'] } },
      },
      select: { courseId: true },
    });
    const courseIds = assignments.map((a) => a.courseId);
    if (courseIds.length === 0) {
      kit.recitationKinds = await this.recitationKindsFor(db);
      return kit;
    }

    const sessions = await db.courseSession.findMany({
      where: {
        courseId: { in: courseIds },
        date: fromDateString(date),
        status: { not: 'CANCELLED' },
      },
      include: { course: true, attendance: true },
      orderBy: { startsAt: 'asc' },
    });

    // The kit is a teacher's view even for staff who teach: their own students only.
    const asTeacher: OrgContext = { ...org, permissions: [] };
    const rosterMembers = new Set<string>();
    const kitCourses = new Set<string>();
    const courseIdsToday = [...new Set(sessions.map((s) => s.courseId))];
    const rosterByCourse = new Map(
      await Promise.all(
        courseIdsToday.map(async (courseId) => {
          const scope = await this.scope.forCourse(asTeacher, courseId, 'read');
          const enrollments = await db.enrollment.findMany({
            where: this.scope.enrollmentFilter(scope),
            include: { member: true },
          });
          return [courseId, { scope, enrollments }] as const;
        }),
      ),
    );
    for (const s of sessions) {
      const loaded = rosterByCourse.get(s.courseId);
      if (!loaded) continue;
      const { scope, enrollments } = loaded;
      const markOf = new Map(
        s.attendance.map((a) => [a.enrollmentId, a.status]),
      );
      kitCourses.add(s.courseId);
      kit.sessions.push({
        id: s.id,
        courseId: s.courseId,
        courseName: s.course.name,
        courseType: s.course.type,
        testPassMark: s.course.testPassMark,
        date: toDateString(s.date),
        startsAt: s.startsAt.toISOString(),
        endsAt: s.endsAt.toISOString(),
        status: s.status,
        topic: s.topic,
        groupIds: scope.groupIds ?? [],
        roster: enrollments.sort(byName).map((e) => {
          rosterMembers.add(e.memberId);
          return {
            enrollmentId: e.id,
            memberId: e.memberId,
            name: memberName(e.member),
            attendance: markOf.get(e.id) ?? null,
          };
        }),
      });
    }

    const links = await db.courseMaterial.findMany({
      where: { courseId: { in: [...kitCourses] } },
      include: { material: true },
      orderBy: { order: 'asc' },
    });
    kit.materials = links.map((l) => ({
      courseId: l.courseId,
      materialId: l.materialId,
      title: l.material.title,
      kind: l.material.kind,
      track: l.track,
      totalPages: l.material.totalPages,
    }));

    const memorizationMaterials = links
      .filter((l) => l.track === 'MEMORIZATION')
      .map((l) => l.materialId);
    if (rosterMembers.size && memorizationMaterials.length) {
      const dayStart = fromDateString(date);
      const dayEnd = fromDateString(addDays(date, 1));
      const quranMaterialIds = links
        .filter(
          (l) => l.track === 'MEMORIZATION' && l.material.kind === 'QURAN',
        )
        .map((l) => l.materialId);
      const [summaries, logs, lifetimeLogs, juzTests] = await Promise.all([
        db.memorizationSummary.findMany({
          where: {
            memberId: { in: [...rosterMembers] },
            materialId: { in: memorizationMaterials },
          },
        }),
        db.memorizationLog.findMany({
          where: {
            memberId: { in: [...rosterMembers] },
            materialId: { in: memorizationMaterials },
            voidedAt: null,
            loggedAt: { gte: dayStart, lt: dayEnd },
          },
          orderBy: { loggedAt: 'asc' },
        }),
        db.memorizationLog.findMany({
          where: {
            memberId: { in: [...rosterMembers] },
            materialId: { in: quranMaterialIds },
            voidedAt: null,
          },
          select: {
            memberId: true,
            materialId: true,
            type: true,
            voidedAt: true,
            surahStart: true,
            ayahStart: true,
            surahEnd: true,
            ayahEnd: true,
            pageFrom: true,
            pageTo: true,
            countsProgress: true,
            loggedAt: true,
          },
        }),
        db.memorizationTest.findMany({
          where: {
            memberId: { in: [...rosterMembers] },
            materialId: { in: quranMaterialIds },
            scopeType: 'JUZ',
          },
          select: {
            memberId: true,
            materialId: true,
            scopeType: true,
            juz: true,
            passed: true,
            score: true,
            attemptNo: true,
            takenAt: true,
          },
        }),
      ]);
      kit.positions = summaries.map(toSummaryResponse);
      kit.todayLogs = logs.map((l) => ({
        id: l.id,
        memberId: l.memberId,
        materialId: l.materialId,
        type: l.type,
        pageFrom: l.pageFrom,
        pageTo: l.pageTo,
        countsProgress: l.countsProgress,
        loggedAt: l.loggedAt.toISOString(),
      }));

      if (quranMaterialIds.length) {
        for (const materialId of quranMaterialIds) {
          for (const memberId of rosterMembers) {
            const slice = lifetimeLogs.filter(
              (l) => l.memberId === memberId && l.materialId === materialId,
            );
            const snap = hifzMapFromData(
              slice,
              juzTests.filter(
                (t) => t.memberId === memberId && t.materialId === materialId,
              ),
            );
            kit.memberHifzMaps.push({
              memberId,
              materialId,
              juzMemorized: snap.juzMemorized,
              juzFills: snap.juzFills,
              lastLog: snap.lastLog,
            });
          }
        }
      }
    }

    const sessionIds = kit.sessions.map((s) => s.id);
    if (sessionIds.length) {
      const materialLogs = await db.materialLog.findMany({
        where: { sessionId: { in: sessionIds } },
        orderBy: { loggedAt: 'asc' },
      });
      const furthest = new Map<
        string,
        {
          sessionId: string;
          materialId: string;
          groupId: string | null;
          pageTo: number;
        }
      >();
      for (const row of materialLogs) {
        const key = `${row.sessionId}:${row.materialId}:${row.groupId ?? ''}`;
        const prev = furthest.get(key);
        if (!prev || row.pageTo > prev.pageTo) {
          furthest.set(key, {
            sessionId: row.sessionId,
            materialId: row.materialId,
            groupId: row.groupId,
            pageTo: row.pageTo,
          });
        }
      }
      kit.explanationProgress = [...furthest.values()];
    }

    kit.recitationKinds = await this.recitationKindsFor(db);

    if (rosterMembers.size > 0) {
      const plans = await db.memorizationPlan.findMany({
        where: {
          memberId: { in: [...rosterMembers] },
          status: 'ACTIVE',
        },
      });
      for (const plan of plans) {
        if (!plan.memberId) continue;
        const sessionsDone = await db.memorizationLog.count({
          where: {
            memberId: plan.memberId,
            materialId: plan.materialId,
            loggedAt: { gte: plan.startDate },
            voidedAt: null,
          },
        });
        kit.planTargets.push({
          memberId: plan.memberId,
          nextTargetPage: sessionsDone * plan.pagesPerSession + 1,
          pagesPerSession: plan.pagesPerSession,
        });
      }
    }

    return kit;
  }

  /** Course page halaqa wall (SC-DOD-2): positions and today's logs, online only. */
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
