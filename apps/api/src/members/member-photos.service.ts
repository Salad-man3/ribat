import { createHash, randomBytes } from 'node:crypto';
import { mkdir, readFile, unlink, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import {
  Injectable,
  NotFoundException,
  PayloadTooLargeException,
} from '@nestjs/common';
import type { OrgContext } from '../auth/org-context.guard';
import { PrismaService } from '../prisma/prisma.service';
import { readOrganizationSettings } from '../organizations/organization.mapper';

const MAX_BYTES = 2 * 1024 * 1024;

@Injectable()
export class MemberPhotosService {
  constructor(private readonly prisma: PrismaService) {}

  private baseDir(): string {
    return (
      process.env.RIBAT_UPLOAD_DIR?.trim() || join(process.cwd(), 'uploads')
    );
  }

  private async ensurePhotosAllowed(org: OrgContext) {
    const row = await this.prisma.platform.organization.findUniqueOrThrow({
      where: { id: org.organizationId },
    });
    if (!readOrganizationSettings(row.settings).photosEnabled) {
      throw new NotFoundException();
    }
  }

  async upload(
    org: OrgContext,
    memberId: string,
    body: Buffer,
    contentType: string | undefined,
  ) {
    await this.ensurePhotosAllowed(org);
    if (body.length > MAX_BYTES) throw new PayloadTooLargeException();
    if (contentType && !contentType.startsWith('image/')) {
      throw new NotFoundException('INVALID_TYPE');
    }
    const db = this.prisma.forOrganization(org.organizationId);
    const member = await db.member.findFirst({ where: { id: memberId } });
    if (!member) throw new NotFoundException();
    const key = `${org.organizationId}/${memberId}/${randomBytes(8).toString('hex')}.bin`;
    await mkdir(join(this.baseDir(), org.organizationId, memberId), {
      recursive: true,
    });
    const path = join(this.baseDir(), key);
    await writeFile(path, body);
    if (member.photoKey) {
      try {
        await unlink(join(this.baseDir(), member.photoKey));
      } catch {
        /* old file missing */
      }
    }
    await db.member.updateMany({
      where: { id: memberId },
      data: { photoKey: key },
    });
    return { photoKey: key };
  }

  async openUrl(org: OrgContext, memberId: string) {
    await this.ensurePhotosAllowed(org);
    const db = this.prisma.forOrganization(org.organizationId);
    const member = await db.member.findFirst({ where: { id: memberId } });
    if (!member?.photoKey) throw new NotFoundException();
    const ttlSec = 300;
    const exp = Math.floor(Date.now() / 1000) + ttlSec;
    const secret = process.env.SESSION_SECRET ?? 'dev';
    const sig = createHash('sha256')
      .update(`${member.photoKey}:${exp}:${secret}`)
      .digest('hex')
      .slice(0, 24);
    return {
      url: `/api/v1/members/${memberId}/photo/file?exp=${exp}&sig=${sig}`,
      expiresAt: new Date(exp * 1000).toISOString(),
    };
  }

  async readFile(orgId: string, memberId: string, key: string) {
    const path = join(this.baseDir(), key);
    const buf = await readFile(path);
    return buf;
  }

  async photoKey(orgId: string, memberId: string): Promise<string | null> {
    const db = this.prisma.forOrganization(orgId);
    const member = await db.member.findFirst({ where: { id: memberId } });
    return member?.photoKey ?? null;
  }

  verifySig(key: string, exp: number, sig: string): boolean {
    if (exp < Math.floor(Date.now() / 1000)) return false;
    const secret = process.env.SESSION_SECRET ?? 'dev';
    const expected = createHash('sha256')
      .update(`${key}:${exp}:${secret}`)
      .digest('hex')
      .slice(0, 24);
    return expected === sig;
  }
}
