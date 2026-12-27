import { Injectable } from '@nestjs/common';
import type { StaffDecisionItem, StaffSearchResult } from '@ribat/shared';
import { attendanceRateFromCounters } from '@ribat/shared';
import type { OrgContext } from '../auth/org-context.guard';
import { addDays, dateIn, fromDateString, toDateString } from '../common/zoned-time';
import { memberName } from '../courses/course.mapper';
import { PrismaService } from '../prisma/prisma.service';
import { StatsService } from '../stats/stats.service';

@Injectable()
export class StaffService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly stats: StatsService,
  ) {}

  async staffHomeDashboard(org: OrgContext, days: 7 | 30 = 7) {
    const current = await this.stats.dashboard(org, { days, belowRate: 70 });
    const priorDays = days * 2;
    const prior = await this.stats.dashboard(org, {
      days: priorDays,
      belowRate: 70,
    });
    const decisions = await this.staffDecisions(org);
    const m = current.mosque;
    const pm = prior.mosque;

    const db = this.prisma.forOrganization(org.organizationId);
    const tzRow = await this.prisma.platform.organization.findUniqueOrThrow({
      where: { id: org.organizationId },
      select: { timezone: true },
    });
    const today = dateIn(new Date(), tzRow.timezone);
    const trendFrom = addDays(today, -(days - 1));
    const priorFrom = addDays(trendFrom, -days);
    const periodSessions = await db.courseSession.findMany({
      where: {
        date: { gte: fromDateString(priorFrom), lte: fromDateString(today) },
      },
      select: { id: true, date: true },
    });
    const dateOfSession = new Map(
      periodSessions.map((row) => [row.id, toDateString(row.date)]),
    );
    const marks = await db.attendance.groupBy({
      by: ['sessionId', 'status'],
      where: { sessionId: { in: [...dateOfSession.keys()] } },
      _count: { _all: true },
    });
    const rateBetween = (from: string, to: string) => {
      const total = { PRESENT: 0, LATE: 0, ABSENT: 0, EXCUSED: 0 };
      for (const row of marks) {
        const date = dateOfSession.get(row.sessionId)!;
        if (date >= from && date <= to) total[row.status] += row._count._all;
      }
      return attendanceRateFromCounters({
        attendancePresent: total.PRESENT,
        attendanceLate: total.LATE,
        attendanceAbsent: total.ABSENT,
      });
    };
    const rate = rateBetween(trendFrom, today);
    const priorRate = rateBetween(priorFrom, addDays(trendFrom, -1));
    const attendanceTrend = Array.from({ length: days }, (_, i) => {
      const date = addDays(trendFrom, i);
      return { date, rate: rateBetween(date, date) };
    });

    const todaySessions = await db.courseSession.findMany({
      where: {
        date: fromDateString(today),
        status: { not: 'CANCELLED' },
      },
      include: { course: true },
      orderBy: { startsAt: 'asc' },
    });
    const sessionIds = todaySessions.map((s) => s.id);
    const courseIds = [...new Set(todaySessions.map((s) => s.courseId))];
    const [rosterByCourse, markedBySession] = await Promise.all([
      courseIds.length
        ? db.enrollment.groupBy({
            by: ['courseId'],
            where: { courseId: { in: courseIds }, status: 'ACTIVE' },
            _count: { _all: true },
          })
        : Promise.resolve([]),
      sessionIds.length
        ? db.attendance.groupBy({
            by: ['sessionId'],
            where: { sessionId: { in: sessionIds } },
            _count: { _all: true },
          })
        : Promise.resolve([]),
    ]);
    const rosterMap = new Map(
      rosterByCourse.map((r) => [r.courseId, r._count._all]),
    );
    const markedMap = new Map(
      markedBySession.map((r) => [r.sessionId, r._count._all]),
    );
    const todayHalaqat = todaySessions.map((row) => {
      const rosterCount = rosterMap.get(row.courseId) ?? 0;
      const attendanceCount = markedMap.get(row.id) ?? 0;
      return {
        sessionId: row.id,
        courseId: row.courseId,
        courseName: row.course.name,
        startsAt: row.startsAt.toISOString(),
        endsAt: row.endsAt.toISOString(),
        rosterCount,
        attendanceCount,
        recordingComplete:
          rosterCount > 0 && attendanceCount >= rosterCount,
      };
    });

    const [activeMembers, activeCourses, teachers, pendingJoins] =
      await Promise.all([
        db.member.count({ where: { status: 'ACTIVE' } }),
        db.course.count({ where: { status: 'ACTIVE' } }),
        db.teachingAssignment.count({ where: { endedAt: null } }),
        db.joinApplication.count({ where: { status: 'PENDING' } }),
      ]);
    const setupChecklist = [
      { id: 'courses', href: '/staff/courses', done: activeCourses > 0 },
      { id: 'teachers', href: '/staff/team', done: teachers > 0 },
      { id: 'members', href: '/staff/members', done: activeMembers > 0 },
      {
        id: 'join',
        href: '/staff/members/accounts',
        done: pendingJoins === 0,
      },
    ];

    return {
      activeMembers,
      activeCourses,
      attendanceRate: rate,
      pagesMemorized: m.pagesMemorized,
      decisionsCount: decisions.length,
      priorAttendanceRate: priorRate,
      priorPagesMemorized: pm.pagesMemorized - m.pagesMemorized,
      setupChecklist,
      attendanceTrend,
      fallingBehind: current.fallingBehind.slice(0, 8),
      topMembers: current.topMembers,
      todayHalaqat,
    };
  }

  async staffDecisions(org: OrgContext): Promise<StaffDecisionItem[]> {
    const db = this.prisma.forOrganization(org.organizationId);
    const [joins, excuses, store] = await Promise.all([
      db.joinApplication.findMany({
        where: { status: 'PENDING' },
        orderBy: { createdAt: 'desc' },
        take: 20,
      }),
      db.excuseRequest.findMany({
        where: { status: 'PENDING' },
        orderBy: { createdAt: 'desc' },
        take: 20,
      }),
      db.storeRedemption.findMany({
        where: { status: 'REQUESTED' },
        include: { member: true, item: true },
        orderBy: { createdAt: 'desc' },
        take: 20,
      }),
    ]);
    const excuseMemberIds = [...new Set(excuses.map((e) => e.memberId))];
    const excuseMembers = excuseMemberIds.length
      ? await db.member.findMany({ where: { id: { in: excuseMemberIds } } })
      : [];
    const excuseName = (id: string) => {
      const m = excuseMembers.find((x) => x.id === id);
      return m ? memberName(m) : '—';
    };
    const items: StaffDecisionItem[] = [];
    for (const j of joins) {
      items.push({
        kind: 'JOIN',
        id: j.id,
        title: `${j.firstName} ${j.familyName}`,
        createdAt: j.createdAt.toISOString(),
      });
    }
    for (const e of excuses) {
      items.push({
        kind: 'EXCUSE',
        id: e.id,
        title: `${excuseName(e.memberId)} — ${e.reason.slice(0, 60)}`,
        createdAt: e.createdAt.toISOString(),
      });
    }
    for (const s of store) {
      items.push({
        kind: 'STORE',
        id: s.id,
        title: `${memberName(s.member)} — ${s.item.name} (${s.costPoints})`,
        createdAt: s.createdAt.toISOString(),
      });
    }
    items.sort((a, b) => b.createdAt.localeCompare(a.createdAt));
    return items;
  }

  async staffSearch(org: OrgContext, q: string): Promise<StaffSearchResult> {
    const term = q.trim();
    if (term.length < 2) return { members: [], courses: [] };
    const db = this.prisma.forOrganization(org.organizationId);
    const [members, courses] = await Promise.all([
      db.member.findMany({
        where: {
          status: 'ACTIVE',
          OR: [
            { firstName: { contains: term, mode: 'insensitive' } },
            { familyName: { contains: term, mode: 'insensitive' } },
            { fatherName: { contains: term, mode: 'insensitive' } },
          ],
        },
        take: 8,
      }),
      db.course.findMany({
        where: {
          status: { in: ['ACTIVE', 'DRAFT'] },
          name: { contains: term, mode: 'insensitive' },
        },
        take: 8,
      }),
    ]);
    return {
      members: members.map((m) => ({
        id: m.id,
        name: memberName(m),
        href: `/staff/members/${m.id}`,
      })),
      courses: courses.map((c) => ({
        id: c.id,
        name: c.name,
        href: `/staff/courses/${c.id}`,
      })),
    };
  }
}