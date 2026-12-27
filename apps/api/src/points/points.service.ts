import { randomBytes } from 'node:crypto';
import { Injectable, NotFoundException } from '@nestjs/common';
import type { CreatePointEntryInput } from '@ribat/shared';
import type { OrgContext } from '../auth/org-context.guard';
import { readOrganizationSettings } from '../organizations/organization.mapper';
import { PrismaService } from '../prisma/prisma.service';

@Injectable()
export class PointsService {
  constructor(private readonly prisma: PrismaService) {}

  async seedPointActivities(org: OrgContext) {
    const db = this.prisma.forOrganization(org.organizationId);
    const defaults = [
      { key: 'attendance.present', label: 'Present', points: 5 },
      { key: 'hifz.excellent', label: 'Excellent recitation', points: 15 },
      { key: 'hifz.good', label: 'Good recitation', points: 10 },
    ];
    await db.pointActivity.createMany({
      data: defaults.map((d) => ({ organizationId: org.organizationId, ...d })),
      skipDuplicates: true,
    });
  }

  async listPointActivities(org: OrgContext) {
    await this.seedPointActivities(org);
    const db = this.prisma.forOrganization(org.organizationId);
    return db.pointActivity.findMany({ orderBy: { key: 'asc' } });
  }

  async manualPointEntry(org: OrgContext, input: CreatePointEntryInput) {
    const settings = readOrganizationSettings(
      (
        await this.prisma.platform.organization.findUniqueOrThrow({
          where: { id: org.organizationId },
        })
      ).settings,
    );
    if (!settings.pointsEnabled) {
      throw new NotFoundException();
    }
    const db = this.prisma.forOrganization(org.organizationId);
    const member = await db.member.findFirst({ where: { id: input.memberId } });
    if (!member) throw new NotFoundException();
    return db.pointEntry.create({
      data: {
        organizationId: org.organizationId,
        memberId: input.memberId,
        kind: 'ADJUST',
        earnedDelta: input.earnedDelta ?? 0,
        spendDelta: input.spendDelta ?? 0,
        note: input.note,
      },
    });
  }

  async memberPoints(org: OrgContext, memberId: string) {
    const db = this.prisma.forOrganization(org.organizationId);
    const rows = await db.pointEntry.findMany({
      where: { memberId, voidedAt: null },
    });
    return {
      memberId,
      earnedTotal: rows.reduce((s, r) => s + r.earnedDelta, 0),
      spendableBalance: rows.reduce(
        (s, r) => s + r.earnedDelta - r.spendDelta,
        0,
      ),
    };
  }

  async leaderboard(org: OrgContext, courseId?: string, limit = 20) {
    const db = this.prisma.forOrganization(org.organizationId);
    const memberIds = courseId
      ? (
          await db.enrollment.findMany({
            where: { courseId, status: 'ACTIVE' },
            select: { memberId: true },
          })
        ).map((e) => e.memberId)
      : undefined;
    const entries = await db.pointEntry.findMany({
      where: {
        voidedAt: null,
        ...(memberIds ? { memberId: { in: memberIds } } : {}),
      },
    });
    const byMember = new Map<string, number>();
    for (const e of entries) {
      byMember.set(
        e.memberId,
        (byMember.get(e.memberId) ?? 0) + e.earnedDelta,
      );
    }
    const sorted = [...byMember.entries()]
      .sort((a, b) => b[1] - a[1])
      .slice(0, limit);
    const members = await db.member.findMany({
      where: { id: { in: sorted.map((s) => s[0]) } },
    });
    return sorted.map(([memberId, earnedTotal], index) => {
      const m = members.find((x) => x.id === memberId);
      return {
        rank: index + 1,
        memberId,
        name: m ? m.firstName : '—',
        earnedTotal,
      };
    });
  }

  listTvDisplays(org: OrgContext) {
    const db = this.prisma.forOrganization(org.organizationId);
    return db.tvDisplay.findMany({
      where: { revokedAt: null },
      orderBy: { createdAt: 'desc' },
    });
  }

  async publicTvBoard(pairingCode: string) {
    const row = await this.prisma.platform.tvDisplay.findFirst({
      where: { pairingCode, revokedAt: null },
    });
    if (!row) throw new NotFoundException();
    await this.prisma.platform.tvDisplay.update({
      where: { id: row.id },
      data: { lastSeenAt: new Date() },
    });
    const db = this.prisma.forOrganization(row.organizationId);
    const entries = await db.pointEntry.findMany({
      where: { voidedAt: null },
      take: 500,
    });
    const byMember = new Map<string, number>();
    for (const e of entries) {
      byMember.set(
        e.memberId,
        (byMember.get(e.memberId) ?? 0) + e.earnedDelta,
      );
    }
    const top = [...byMember.entries()]
      .sort((a, b) => b[1] - a[1])
      .slice(0, 10);
    const members = await db.member.findMany({
      where: { id: { in: top.map((t) => t[0]) } },
    });
    const nameOf = (memberId: string) => {
      const m = members.find((x) => x.id === memberId);
      return m ? m.firstName : '—';
    };
    return {
      title: row.name,
      rows: top.map(([memberId, score]) => ({
        name: nameOf(memberId),
        score,
      })),
    };
  }

  async createTvDisplay(org: OrgContext, name: string) {
    const db = this.prisma.forOrganization(org.organizationId);
    const pairingCode = randomBytes(5).toString('hex').toUpperCase();
    return db.tvDisplay.create({
      data: { organizationId: org.organizationId, name, pairingCode },
    });
  }
}