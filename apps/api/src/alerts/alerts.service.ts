import { Injectable, NotFoundException } from '@nestjs/common';
import type { AlertRuleKind, UpdateAlertRuleInput } from '@ribat/shared';
import { AlertRuleKind as AlertKind } from '../generated/prisma/client.js';
import type { OrgContext } from '../auth/org-context.guard';
import { addDays, fromDateString, toDateString } from '../common/zoned-time';
import { notify, identitiesOf } from '../notifications/notify';
import { PrismaService } from '../prisma/prisma.service';
import { toAlertRuleResponse } from './alert.mapper';

const DEFAULT_ALERT_THRESHOLDS: Record<AlertKind, number> = {
  CONSECUTIVE_ABSENCE: 3,
  CONSECUTIVE_LATE: 3,
  NO_RECITATION: 3,
  PAGES_MILESTONE: 20,
};

@Injectable()
export class AlertsService {
  constructor(private readonly prisma: PrismaService) {}

  async ensureDefaultAlertRules(organizationId: string) {
    const db = this.prisma.forOrganization(organizationId);
    await db.alertRule.createMany({
      data: Object.values(AlertKind).map((kind) => ({
        organizationId,
        kind,
        threshold: DEFAULT_ALERT_THRESHOLDS[kind],
      })),
      skipDuplicates: true,
    });
  }

  async listAlertRules(org: OrgContext) {
    await this.ensureDefaultAlertRules(org.organizationId);
    const db = this.prisma.forOrganization(org.organizationId);
    const rows = await db.alertRule.findMany({ orderBy: { kind: 'asc' } });
    return rows.map(toAlertRuleResponse);
  }

  async updateAlertRule(
    org: OrgContext,
    kind: AlertRuleKind,
    input: UpdateAlertRuleInput,
  ) {
    await this.ensureDefaultAlertRules(org.organizationId);
    const db = this.prisma.forOrganization(org.organizationId);
    const [row] = await db.alertRule.updateManyAndReturn({
      where: { kind },
      data: {
        enabled: input.enabled,
        threshold: input.threshold,
        notifyGuardian: input.notifyGuardian,
        notifyTeacher: input.notifyTeacher,
        notifyStaff: input.notifyStaff,
        repeatEveryDays: input.repeatEveryDays,
      },
    });
    if (!row) throw new NotFoundException();
    return toAlertRuleResponse(row);
  }

  listAlertDeliveries(org: OrgContext, limit = 50) {
    const db = this.prisma.forOrganization(org.organizationId);
    return db.alertDelivery
      .findMany({
        take: limit,
        orderBy: { createdAt: 'desc' },
      })
      .then((rows) =>
        rows.map((r) => ({
          summary: r.summary,
          createdAt: r.createdAt.toISOString(),
        })),
      );
  }

  /** Called from evening job after absence summary. */
  async evaluateAlertRules(organizationId: string, date: string) {
    const db = this.prisma.forOrganization(organizationId);
    await this.ensureDefaultAlertRules(organizationId);
    const rules = await db.alertRule.findMany({ where: { enabled: true } });
    if (!rules.length) return 0;
    let sent = 0;
    const holidays = await db.orgHoliday.findMany();
    const holidayDates = new Set<string>();
    for (const h of holidays) {
      for (
        let d = toDateString(h.fromDate);
        d <= toDateString(h.toDate);
        d = addDays(d, 1)
      ) {
        holidayDates.add(d);
      }
    }
    for (const rule of rules) {
      const members = await db.member.findMany({
        where: { status: 'ACTIVE' },
        take: 500,
      });
      for (const member of members) {
        const hit = await this.memberHitsRule(
          db,
          member.id,
          date,
          rule,
          holidayDates,
        );
        if (!hit) continue;
        const baseKey = `alert:${rule.kind}:${member.id}:${hit.sliceKey}`;
        const existing = await db.alertDelivery.findFirst({
          where: {
            OR: [
              { dedupeKey: baseKey },
              { dedupeKey: { startsWith: `${baseKey}:` } },
            ],
          },
          orderBy: { createdAt: 'desc' },
        });
        const dedupeKey = existing ? `${baseKey}:${date}` : baseKey;
        if (existing) {
          if (!rule.repeatEveryDays) continue;
          const ageDays = Math.floor(
            (fromDateString(date).getTime() - existing.createdAt.getTime()) /
              86_400_000,
          );
          if (ageDays < rule.repeatEveryDays) continue;
        }
        await db.alertDelivery.create({
          data: {
            organizationId,
            ruleId: rule.id,
            memberId: member.id,
            dedupeKey,
            summary: hit.summary,
          },
        });
        if (rule.notifyStaff) {
          const staff = await db.membership.findMany({
            where: { role: { in: ['SHEIKH', 'ORG_ADMIN'] }, status: 'ACTIVE' },
          });
          const recipients = staff.map((s) => s.identityId);
          sent += await notify(
            db,
            organizationId,
            recipients,
            {
              type: 'FOLLOW_UP_ALERT',
              params: {
                memberId: member.id,
                rule: rule.kind,
                summary: hit.summary,
              },
            },
            dedupeKey,
          );
        }
        if (rule.notifyGuardian) {
          const links = await db.guardianLink.findMany({
            where: { wardMemberId: member.id },
          });
          const recipients = await identitiesOf(
            db,
            links.map((l) => l.guardianMemberId),
          );
          sent += await notify(
            db,
            organizationId,
            recipients,
            {
              type: 'FOLLOW_UP_ALERT',
              params: {
                memberId: member.id,
                rule: rule.kind,
                summary: hit.summary,
              },
            },
            `${dedupeKey}:guardian`,
          );
        }
        if (rule.notifyTeacher) {
          const teachers = await db.teachingAssignment.findMany({
            where: {
              endedAt: null,
              course: {
                enrollments: {
                  some: { memberId: member.id, status: 'ACTIVE' },
                },
              },
            },
            select: { teacherMemberId: true },
          });
          const recipients = await identitiesOf(
            db,
            teachers.map((t) => t.teacherMemberId),
          );
          sent += await notify(
            db,
            organizationId,
            recipients,
            {
              type: 'FOLLOW_UP_ALERT',
              params: {
                memberId: member.id,
                rule: rule.kind,
                summary: hit.summary,
              },
            },
            `${dedupeKey}:teacher`,
          );
        }
      }
    }
    return sent;
  }

  private async memberHitsRule(
    db: ReturnType<PrismaService['forOrganization']>,
    memberId: string,
    date: string,
    rule: { kind: AlertKind; threshold: number },
    holidayDates: Set<string>,
  ): Promise<{ sliceKey: string; summary: string } | null> {
    const enrollments = await db.enrollment.findMany({
      where: { memberId, status: 'ACTIVE' },
    });
    if (!enrollments.length) return null;
    const marks = await db.attendance.findMany({
      where: { enrollmentId: { in: enrollments.map((e) => e.id) } },
      include: { session: true },
      orderBy: { markedAt: 'desc' },
      take: 120,
    });
    const heldMarks = marks.filter((m) => m.session.status === 'HELD');

    if (
      rule.kind === 'CONSECUTIVE_ABSENCE' ||
      rule.kind === 'CONSECUTIVE_LATE'
    ) {
      const want = rule.kind === 'CONSECUTIVE_ABSENCE' ? 'ABSENT' : 'LATE';
      let streak = 0;
      const seen = new Set<string>();
      for (const m of heldMarks) {
        const d = toDateString(m.session.date);
        if (seen.has(d) || holidayDates.has(d)) continue;
        seen.add(d);
        if (m.status === 'EXCUSED') continue;
        if (m.status === want) streak++;
        else break;
      }
      if (streak >= rule.threshold) {
        return {
          sliceKey: `${want}:${streak}`,
          summary: `${streak} consecutive ${want}`,
        };
      }
    }
    if (rule.kind === 'NO_RECITATION') {
      const last = await db.memorizationLog.findFirst({
        where: { memberId, voidedAt: null },
        orderBy: { loggedAt: 'desc' },
      });
      if (!last) return null;
      const days = Math.floor(
        (fromDateString(date).getTime() - last.loggedAt.getTime()) / 86_400_000,
      );
      if (days >= rule.threshold) {
        return {
          sliceKey: `no-hifz:${days}`,
          summary: `${days} days without recitation`,
        };
      }
    }
    if (rule.kind === 'PAGES_MILESTONE') {
      const summary = await db.memorizationSummary.findFirst({
        where: { memberId },
      });
      const pages = summary?.lastPageReached ?? 0;
      if (pages >= rule.threshold) {
        return {
          sliceKey: `pages:${pages}`,
          summary: `Reached page ${pages}`,
        };
      }
    }
    return null;
  }
}
