import {
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import type {
  AssignableRole,
  CreateMembershipInput,
  ListMembershipsQuery,
  MembershipResponse,
  UpdateMembershipInput,
} from '@ribat/shared';
import type { AuditContext } from '../audit/audit-context';
import { AuditService } from '../audit/audit.service';
import type { OrgContext } from '../auth/org-context.guard';
import { IdentitiesService } from '../auth/identities.service';
import { SessionsService } from '../auth/sessions.service';
import { PrismaService } from '../prisma/prisma.service';
import { TagsService } from '../tags/tags.service';
import { membershipInclude, toMembershipResponse } from './membership.mapper';

function notFound(): NotFoundException {
  return new NotFoundException({
    error: { code: 'NOT_FOUND', message: 'Membership not found' },
  });
}

function forbidden(message = 'Forbidden'): ForbiddenException {
  return new ForbiddenException({
    error: { code: 'FORBIDDEN', message },
  });
}

@Injectable()
export class MembershipsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly identities: IdentitiesService,
    private readonly sessions: SessionsService,
    private readonly audit: AuditService,
    private readonly tags: TagsService,
  ) {}

  async list(
    organizationId: string,
    query: ListMembershipsQuery,
  ): Promise<MembershipResponse[]> {
    const rows = await this.prisma
      .forOrganization(organizationId)
      .membership.findMany({
        where: {
          role: query.role,
          status: query.status,
        },
        include: membershipInclude,
        orderBy: { createdAt: 'desc' },
        take: query.limit,
        ...(query.cursor ? { cursor: { id: query.cursor }, skip: 1 } : {}),
      });
    const memberIds = rows
      .map((row) => row.memberId)
      .filter((id): id is string => id !== null);
    const tagsEnabled = await this.tags.tagsEnabled(organizationId);
    const tagMap = tagsEnabled
      ? await this.tags.tagIdsByMember(organizationId, memberIds)
      : null;
    return rows.map((row) => {
      const memberTagIds =
        tagMap && row.memberId ? (tagMap.get(row.memberId) ?? []) : undefined;
      return toMembershipResponse(row, undefined, memberTagIds);
    });
  }

  async create(
    organizationId: string,
    actor: OrgContext,
    input: CreateMembershipInput,
    auditCtx: AuditContext,
  ): Promise<MembershipResponse> {
    this.assertCanAssign(actor, input.role);

    const member = await this.prisma
      .forOrganization(organizationId)
      .member.findFirst({
        where: { id: input.memberId, status: 'ACTIVE' },
      });
    if (!member?.phone) throw notFound();

    const identity = await this.identities.ensureIdentity(member.phone);
    const db = this.prisma.forOrganization(organizationId);
    const existing = await db.membership.findFirst({
      where: { identityId: identity.id },
    });
    if (existing) {
      throw new ConflictException({
        error: {
          code: 'CONFLICT',
          message: 'Membership already exists for this member',
        },
      });
    }

    const row = await db.membership.create({
      data: {
        organizationId,
        identityId: identity.id,
        memberId: member.id,
        role: input.role,
        status: 'ACTIVE',
      },
      include: membershipInclude,
    });

    await this.audit.record(auditCtx, {
      action: 'membership.created',
      entityType: 'membership',
      entityId: row.id,
      after: { role: row.role, status: row.status, memberId: row.memberId },
    });

    return toMembershipResponse(row);
  }

  async update(
    organizationId: string,
    id: string,
    actor: OrgContext,
    input: UpdateMembershipInput,
    auditCtx: AuditContext,
  ): Promise<MembershipResponse> {
    const before = await this.prisma
      .forOrganization(organizationId)
      .membership.findFirst({
        where: { id },
      });
    if (!before) throw notFound();

    if (before.role === 'SHEIKH') {
      throw forbidden('The sheikh membership cannot be changed');
    }

    if (input.role !== undefined) {
      this.assertCanAssign(actor, input.role);
    }
    if (
      (before.role === 'ORG_ADMIN' || input.role === 'ORG_ADMIN') &&
      actor.role !== 'SHEIKH'
    ) {
      throw forbidden();
    }

    const row = await this.prisma
      .forOrganization(organizationId)
      .membership.updateMany({
        where: { id },
        data: {
          role: input.role,
          status: input.status,
        },
      });
    if (row.count === 0) throw notFound();

    const after = await this.prisma
      .forOrganization(organizationId)
      .membership.findFirst({
        where: { id },
        include: membershipInclude,
      });
    if (!after) throw notFound();

    if (input.status === 'SUSPENDED' && before.status === 'ACTIVE') {
      await this.sessions.revokeAllForIdentity(after.identityId);
    }

    await this.audit.record(auditCtx, {
      action: 'membership.updated',
      entityType: 'membership',
      entityId: after.id,
      before: { role: before.role, status: before.status },
      after: { role: after.role, status: after.status },
    });

    return toMembershipResponse(after);
  }

  async grantMemberAccess(
    organizationId: string,
    memberId: string,
    actor: OrgContext,
    role: AssignableRole,
    auditCtx: AuditContext,
  ) {
    this.assertCanAssign(actor, role);

    const member = await this.prisma
      .forOrganization(organizationId)
      .member.findFirst({
        where: { id: memberId, status: 'ACTIVE' },
      });
    if (!member) throw notFound();

    const db = this.prisma.forOrganization(organizationId);
    const seat = await db.membership.findFirst({
      where: { memberId, status: 'ACTIVE' },
    });
    if (seat?.role === 'SHEIKH') {
      throw forbidden('The sheikh membership cannot be changed');
    }
    if (!member.phone) throw notFound();

    const ensured = await this.identities.ensureIdentity(member.phone);

    const existing = await db.membership.findFirst({
      where: { identityId: ensured.id },
    });
    if (existing?.role === 'SHEIKH') {
      throw forbidden('The sheikh membership cannot be changed');
    }
    if (existing) {
      await db.membership.updateMany({
        where: { id: existing.id },
        data: { memberId: member.id, role, status: 'ACTIVE' },
      });
    } else {
      await db.membership.create({
        data: {
          organizationId,
          identityId: ensured.id,
          memberId: member.id,
          role,
          status: 'ACTIVE',
        },
      });
    }
    const membership = await db.membership.findFirst({
      where: { identityId: ensured.id },
    });
    if (!membership) throw notFound();

    const issued = await this.identities.issueSetupCode(
      ensured.id,
      actor.membershipId,
    );

    await this.audit.record(auditCtx, {
      action: 'membership.access_granted',
      entityType: 'membership',
      entityId: membership.id,
      after: { role: membership.role, memberId: membership.memberId },
    });

    return {
      membershipId: membership.id,
      identityId: ensured.id,
      setupCode: issued.setupCode,
      expiresAt: issued.expiresAt,
    };
  }

  async resetMemberSetupCode(
    organizationId: string,
    memberId: string,
    actor: OrgContext,
    auditCtx: AuditContext,
  ) {
    const membership = await this.prisma
      .forOrganization(organizationId)
      .membership.findFirst({
        where: { memberId, status: 'ACTIVE' },
      });
    if (!membership) throw notFound();
    if (membership.role === 'SHEIKH') {
      throw forbidden('The sheikh membership cannot be changed');
    }

    const issued = await this.identities.issueSetupCode(
      membership.identityId,
      actor.membershipId,
    );

    await this.audit.record(auditCtx, {
      action: 'membership.setup_code_reset',
      entityType: 'membership',
      entityId: membership.id,
    });

    return {
      membershipId: membership.id,
      identityId: membership.identityId,
      setupCode: issued.setupCode,
      expiresAt: issued.expiresAt,
    };
  }

  private assertCanAssign(actor: OrgContext, role: AssignableRole): void {
    if (role === 'ORG_ADMIN' && actor.role !== 'SHEIKH') {
      throw forbidden();
    }
  }
}
