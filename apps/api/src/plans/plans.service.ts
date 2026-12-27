import { Injectable } from '@nestjs/common';
import type { CreateMemorizationPlanInput } from '@ribat/shared';
import type { OrgContext } from '../auth/org-context.guard';
import { fromDateString } from '../common/zoned-time';
import { MemberAccessService } from '../families/member-access.service';
import { PrismaService } from '../prisma/prisma.service';
import { toMemorizationPlanResponse } from './plan.mapper';

@Injectable()
export class PlansService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly memberAccess: MemberAccessService,
  ) {}

  listPlans(org: OrgContext) {
    const db = this.prisma.forOrganization(org.organizationId);
    return db.memorizationPlan.findMany({
      where: { status: 'ACTIVE' },
      orderBy: { updatedAt: 'desc' },
    });
  }

  async createPlan(org: OrgContext, input: CreateMemorizationPlanInput) {
    const db = this.prisma.forOrganization(org.organizationId);
    const row = await db.memorizationPlan.create({
      data: {
        organizationId: org.organizationId,
        courseId: input.courseId,
        memberId: input.memberId,
        materialId: input.materialId,
        pagesPerSession: input.pagesPerSession,
        startDate: fromDateString(input.startDate),
      },
    });
    return toMemorizationPlanResponse(row);
  }

  async memberPlanTarget(org: OrgContext, memberId: string) {
    await this.memberAccess.assertCanReadPlan(org, memberId);
    const db = this.prisma.forOrganization(org.organizationId);
    const plan = await db.memorizationPlan.findFirst({
      where: { memberId, status: 'ACTIVE' },
      orderBy: { updatedAt: 'desc' },
    });
    if (!plan) return null;
    const logs = await db.memorizationLog.count({
      where: {
        memberId,
        materialId: plan.materialId,
        loggedAt: { gte: plan.startDate },
        voidedAt: null,
      },
    });
    const sessionsDone = logs;
    const targetPage = sessionsDone * plan.pagesPerSession + 1;
    return {
      planId: plan.id,
      materialId: plan.materialId,
      pagesPerSession: plan.pagesPerSession,
      nextTargetPage: targetPage,
      onTrack: true,
    };
  }
}
