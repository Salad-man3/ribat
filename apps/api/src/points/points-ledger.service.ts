import { createHash } from 'node:crypto';
import { Injectable } from '@nestjs/common';
import type { Grade } from '@prisma/client';
import { PrismaService, type OrgTx } from '../prisma/prisma.service';
import { readOrganizationSettings } from '../organizations/organization.mapper';

export function idempotencyUuid(seed: string): string {
  const h = createHash('sha256').update(seed).digest('hex');
  return `${h.slice(0, 8)}-${h.slice(8, 12)}-4${h.slice(13, 16)}-8${h.slice(17, 20)}-${h.slice(20, 32)}`;
}

@Injectable()
export class PointsLedgerService {
  constructor(private readonly prisma: PrismaService) {}

  private async pointsOn(orgId: string): Promise<boolean> {
    const org = await this.prisma.platform.organization.findUniqueOrThrow({
      where: { id: orgId },
    });
    return readOrganizationSettings(org.settings).pointsEnabled === true;
  }

  private gradeActivityKey(grade: Grade | null | undefined): string | null {
    if (grade === 'EXCELLENT') return 'hifz.excellent';
    if (grade === 'VERY_GOOD' || grade === 'GOOD') return 'hifz.good';
    return null;
  }

  private async activityPoints(
    tx: OrgTx,
    organizationId: string,
    key: string,
  ): Promise<{ points: number; activityId: string | null }> {
    const row = await tx.pointActivity.findFirst({
      where: { organizationId, key },
    });
    if (row) return { points: row.points, activityId: row.id };
    const fallback =
      key === 'attendance.present'
        ? 5
        : key === 'hifz.excellent'
          ? 15
          : key === 'hifz.good'
            ? 10
            : 0;
    return { points: fallback, activityId: null };
  }

  async voidBySeed(
    tx: OrgTx,
    organizationId: string,
    seed: string,
  ): Promise<void> {
    const key = idempotencyUuid(seed);
    await tx.pointEntry.updateMany({
      where: { organizationId, idempotencyKey: key, voidedAt: null },
      data: { voidedAt: new Date() },
    });
  }

  async awardAttendanceInTx(
    tx: OrgTx,
    organizationId: string,
    memberId: string,
    status: string,
    attendanceId: string,
    previousStatus?: string,
  ) {
    const seed = `attendance:${attendanceId}`;
    if (previousStatus === 'PRESENT' && status !== 'PRESENT') {
      await this.voidBySeed(tx, organizationId, seed);
    }
    if (status !== 'PRESENT') return;
    if (!(await this.pointsOn(organizationId))) return;
    const key = idempotencyUuid(seed);
    const existing = await tx.pointEntry.findFirst({
      where: { organizationId, idempotencyKey: key },
    });
    if (existing && !existing.voidedAt) return;
    if (existing?.voidedAt) {
      await tx.pointEntry.updateMany({
        where: { id: existing.id },
        data: { voidedAt: null },
      });
      return;
    }
    const { points, activityId } = await this.activityPoints(
      tx,
      organizationId,
      'attendance.present',
    );
    if (points < 1) return;
    await tx.pointEntry.create({
      data: {
        organizationId,
        memberId,
        kind: 'EARN',
        earnedDelta: points,
        idempotencyKey: key,
        activityId,
        note: 'attendance.present',
      },
    });
  }

  async awardRecitationInTx(
    tx: OrgTx,
    organizationId: string,
    memberId: string,
    grade: Grade | null | undefined,
    logId: string,
  ) {
    if (!(await this.pointsOn(organizationId))) return;
    const activityKey = this.gradeActivityKey(grade);
    if (!activityKey) return;
    const seed = `hifz:${logId}`;
    const key = idempotencyUuid(seed);
    const dup = await tx.pointEntry.findFirst({
      where: { organizationId, idempotencyKey: key, voidedAt: null },
    });
    if (dup) return;
    const { points, activityId } = await this.activityPoints(
      tx,
      organizationId,
      activityKey,
    );
    if (points < 1) return;
    await tx.pointEntry.create({
      data: {
        organizationId,
        memberId,
        kind: 'EARN',
        earnedDelta: points,
        idempotencyKey: key,
        activityId,
        note: activityKey,
      },
    });
  }
}
