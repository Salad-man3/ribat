import { Injectable } from '@nestjs/common';
import type { Member } from '@prisma/client';
import type { CourseHalaqaWall } from '@ribat/shared';
import { hifzMapFromData } from './hifz-map';
import type { OrgContext } from '../auth/org-context.guard';
import { addDays, dateIn, fromDateString } from '../common/zoned-time';
import { memberName } from '../courses/course.mapper';
import { PrismaService } from '../prisma/prisma.service';
import { ClassScopeService } from './class-scope.service';
import { toSummaryResponse } from './progress.mapper';

const byName = (a: { member: Member }, b: { member: Member }) =>
  memberName(a.member).localeCompare(memberName(b.member));

@Injectable()
export class CourseHalaqaWallService {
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

  async courseHalaqaWall(
    org: OrgContext,
    courseId: string,
    now = new Date(),
  ): Promise<CourseHalaqaWall> {
    const scope = await this.scope.forCourse(org, courseId, 'read');
    const db = this.prisma.forOrganization(org.organizationId);
    const [timezone, enrollments, links] = await Promise.all([
      this.timezone(org.organizationId),
      db.enrollment.findMany({
        where: this.scope.enrollmentFilter(scope),
        include: { member: true },
      }),
      db.courseMaterial.findMany({
        where: { courseId },
        include: { material: true },
        orderBy: { order: 'asc' },
      }),
    ]);
    const date = dateIn(now, timezone);
    const dayStart = fromDateString(date);
    const dayEnd = fromDateString(addDays(date, 1));
    const memberIds = enrollments.map((e) => e.memberId);
    const memorizationIds = links
      .filter((l) => l.track === 'MEMORIZATION')
      .map((l) => l.materialId);
    const quranLink = links.find(
      (l) => l.track === 'MEMORIZATION' && l.material.kind === 'QURAN',
    );

    const explanationLinks = links.filter((l) => l.track === 'EXPLANATION');
    const [summaries, todayLogs, lifetimeLogs, juzTests, sessionRows] =
      await Promise.all([
        db.memorizationSummary.findMany({
          where: {
            memberId: { in: memberIds },
            materialId: { in: memorizationIds },
          },
        }),
        db.memorizationLog.findMany({
          where: {
            courseId,
            memberId: { in: memberIds },
            materialId: { in: memorizationIds },
            voidedAt: null,
            loggedAt: { gte: dayStart, lt: dayEnd },
          },
        }),
        db.memorizationLog.findMany({
          where: {
            memberId: { in: memberIds },
            materialId: { in: quranLink ? [quranLink.materialId] : [] },
            voidedAt: null,
          },
          select: {
            memberId: true,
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
          where: quranLink
            ? {
                memberId: { in: memberIds },
                materialId: quranLink.materialId,
                scopeType: 'JUZ',
              }
            : { id: { in: [] } },
          select: {
            memberId: true,
            scopeType: true,
            juz: true,
            passed: true,
            score: true,
            attemptNo: true,
            takenAt: true,
          },
        }),
        explanationLinks.length
          ? db.courseSession.findMany({
              where: { courseId, status: { not: 'CANCELLED' } },
              select: { id: true },
            })
          : db.courseSession.findMany({
              where: { id: { in: [] } },
              select: { id: true },
            }),
      ]);
    const summaryOf = (memberId: string) => {
      const materialId = quranLink?.materialId ?? memorizationIds[0];
      if (!materialId) return null;
      const row = summaries.find(
        (s) => s.memberId === memberId && s.materialId === materialId,
      );
      return row ? toSummaryResponse(row) : null;
    };

    const logCount = new Map<string, number>();
    for (const log of todayLogs) {
      logCount.set(log.memberId, (logCount.get(log.memberId) ?? 0) + 1);
    }

    const hifzByMember = new Map<string, ReturnType<typeof hifzMapFromData>>();
    if (memberIds.length && quranLink) {
      for (const memberId of memberIds) {
        const slice = lifetimeLogs.filter((l) => l.memberId === memberId);
        hifzByMember.set(
          memberId,
          hifzMapFromData(
            slice,
            juzTests.filter((t) => t.memberId === memberId),
          ),
        );
      }
    }

    let explanation: CourseHalaqaWall['explanation'] = null;
    if (sessionRows.length) {
      const materialLogs = await db.materialLog.findMany({
        where: {
          sessionId: { in: sessionRows.map((s) => s.id) },
          materialId: { in: explanationLinks.map((l) => l.materialId) },
        },
      });
      let best: { materialId: string; pageTo: number } | null = null;
      for (const row of materialLogs) {
        if (!best || row.pageTo > best.pageTo)
          best = { materialId: row.materialId, pageTo: row.pageTo };
      }
      if (best) {
        const link = explanationLinks.find(
          (l) => l.materialId === best!.materialId,
        )!;
        explanation = {
          materialId: link.materialId,
          title: link.material.title,
          pageTo: best.pageTo,
          totalPages: link.material.totalPages,
        };
      }
    }

    return {
      date,
      testPassMark: scope.course.testPassMark,
      explanation,
      students: enrollments.sort(byName).map((e) => ({
        memberId: e.memberId,
        name: memberName(e.member),
        position: summaryOf(e.memberId),
        loggedToday: (logCount.get(e.memberId) ?? 0) > 0,
        todayLogCount: logCount.get(e.memberId) ?? 0,
        juzMemorized: hifzByMember.get(e.memberId)?.juzMemorized,
        juzFills: hifzByMember.get(e.memberId)?.juzFills,
        lastLog: hifzByMember.get(e.memberId)?.lastLog ?? null,
      })),
    };
  }

}
