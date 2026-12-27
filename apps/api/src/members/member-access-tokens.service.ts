import { createHash, randomBytes } from 'node:crypto';
import { Injectable } from '@nestjs/common';
import type { OrgContext } from '../auth/org-context.guard';
import { PrismaService } from '../prisma/prisma.service';

@Injectable()
export class MemberAccessTokensService {
  constructor(private readonly prisma: PrismaService) {}

  async createMemberAccessToken(org: OrgContext, memberId: string) {
    const db = this.prisma.forOrganization(org.organizationId);
    await db.memberAccessToken.updateMany({
      where: { memberId, revokedAt: null },
      data: { revokedAt: new Date() },
    });
    const token = randomBytes(24).toString('base64url');
    const tokenHash = createHash('sha256').update(token).digest('hex');
    const row = await db.memberAccessToken.create({
      data: {
        organizationId: org.organizationId,
        memberId,
        tokenHash,
      },
    });
    return { token, id: row.id };
  }

  async revokeMemberAccessTokens(org: OrgContext, memberId: string) {
    const db = this.prisma.forOrganization(org.organizationId);
    await db.memberAccessToken.updateMany({
      where: { memberId, revokedAt: null },
      data: { revokedAt: new Date() },
    });
    return { ok: true };
  }
}
