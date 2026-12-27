import { Injectable, NotFoundException } from '@nestjs/common';
import type { CreateStoreItemInput } from '@ribat/shared';
import type { StoreRedemptionStatus } from '@prisma/client';
import type { OrgContext } from '../auth/org-context.guard';
import { PrismaService, type OrgTx } from '../prisma/prisma.service';
import { PointsService } from '../points/points.service';

@Injectable()
export class StoreService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly points: PointsService,
  ) {}

  listStoreItems(org: OrgContext) {
    const db = this.prisma.forOrganization(org.organizationId);
    return db.storeItem.findMany({
      where: { active: true },
      orderBy: { name: 'asc' },
    });
  }

  async createStoreItem(org: OrgContext, input: CreateStoreItemInput) {
    const db = this.prisma.forOrganization(org.organizationId);
    return db.storeItem.create({
      data: {
        organizationId: org.organizationId,
        name: input.name,
        costPoints: input.costPoints,
        stock: input.stock ?? null,
      },
    });
  }

  async requestRedemption(org: OrgContext, memberId: string, itemId: string) {
    const db = this.prisma.forOrganization(org.organizationId);
    const item = await db.storeItem.findFirst({
      where: { id: itemId, active: true },
    });
    if (!item) throw new NotFoundException();
    const balance = await this.points.memberPoints(org, memberId);
    if (balance.spendableBalance < item.costPoints) {
      throw new NotFoundException('INSUFFICIENT_BALANCE');
    }
    if (item.stock !== null && item.stock < 1) {
      throw new NotFoundException('OUT_OF_STOCK');
    }
    return db.storeRedemption.create({
      data: {
        organizationId: org.organizationId,
        memberId,
        itemId,
        costPoints: item.costPoints,
        status: 'REQUESTED',
      },
    });
  }

  async updateRedemption(
    org: OrgContext,
    redemptionId: string,
    status: 'APPROVED' | 'DELIVERED' | 'REJECTED' | 'REFUNDED',
  ) {
    const db = this.prisma.forOrganization(org.organizationId);
    const row = await db.storeRedemption.findFirst({
      where: { id: redemptionId },
      include: { item: true },
    });
    if (!row) throw new NotFoundException();
    if (status === 'APPROVED' && row.status === 'REQUESTED') {
      return db.$transaction(async (tx) => {
        const fresh = await tx.storeRedemption.findFirstOrThrow({
          where: { id: redemptionId },
          include: { item: true },
        });
        if (fresh.status !== 'REQUESTED') {
          throw new NotFoundException('INVALID_TRANSITION');
        }
        const item = fresh.item;
        if (item.stock !== null) {
          const stockOk = await tx.storeItem.updateMany({
            where: { id: item.id, stock: { gte: 1 } },
            data: { stock: { decrement: 1 } },
          });
          if (stockOk.count === 0) throw new NotFoundException('OUT_OF_STOCK');
        }
        const entries = await tx.pointEntry.findMany({
          where: {
            organizationId: org.organizationId,
            memberId: fresh.memberId,
            voidedAt: null,
          },
        });
        const spendable = entries.reduce(
          (s, e) => s + e.earnedDelta - e.spendDelta,
          0,
        );
        if (spendable < fresh.costPoints) {
          throw new NotFoundException('INSUFFICIENT_BALANCE');
        }
        await tx.pointEntry.create({
          data: {
            organizationId: org.organizationId,
            memberId: fresh.memberId,
            kind: 'SPEND',
            spendDelta: fresh.costPoints,
            note: `store:${fresh.itemId}`,
          },
        });
        return this.moveRedemption(tx, redemptionId, 'REQUESTED', 'APPROVED');
      });
    }
    if (status === 'REFUNDED' && row.status === 'APPROVED') {
      return db.$transaction(async (tx) => {
        const moved = await this.moveRedemption(
          tx,
          redemptionId,
          'APPROVED',
          'REFUNDED',
        );
        await tx.pointEntry.create({
          data: {
            organizationId: org.organizationId,
            memberId: row.memberId,
            kind: 'ADJUST',
            earnedDelta: row.costPoints,
            note: `store-refund:${row.id}`,
          },
        });
        if (row.item.stock !== null) {
          await tx.storeItem.updateMany({
            where: { id: row.itemId },
            data: { stock: { increment: 1 } },
          });
        }
        return moved;
      });
    }
    if (
      (status === 'DELIVERED' && row.status === 'APPROVED') ||
      (status === 'REJECTED' && row.status === 'REQUESTED')
    ) {
      return db.$transaction((tx) =>
        this.moveRedemption(tx, redemptionId, row.status, status),
      );
    }
    throw new NotFoundException('INVALID_TRANSITION');
  }

  private async moveRedemption(
    tx: OrgTx,
    id: string,
    from: StoreRedemptionStatus,
    to: StoreRedemptionStatus,
  ) {
    const [row] = await tx.storeRedemption.updateManyAndReturn({
      where: { id, status: from },
      data: { status: to },
    });
    if (!row) throw new NotFoundException('INVALID_TRANSITION');
    return row;
  }
}
