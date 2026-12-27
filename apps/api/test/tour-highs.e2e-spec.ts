process.env.JOBS_WORKER = 'off';
import 'dotenv/config';
process.env.REDIS_URL = `${(process.env.REDIS_URL ?? '').replace(/\/\d+$/, '')}/15`;
import { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { Logger } from 'nestjs-pino';
import request from 'supertest';
import { App } from 'supertest/types';
import { AppModule } from '../src/app.module';
import { ApiExceptionFilter } from '../src/common/api-exception.filter';
import { createPrismaClient } from '../src/prisma/create-prisma-client.js';
import {
  loginAs,
  removeAuthFixtures,
  type AuthenticatedSession,
} from './fixtures/auth-session';
import {
  removeTwoOrganizations,
  twoOrganizations,
  type TwoOrganizations,
} from './fixtures/organizations';

const prisma = createPrismaClient();

describe('Critical API regressions (e2e)', () => {
  let app: INestApplication<App>;
  let orgs: TwoOrganizations;
  let sheikh: AuthenticatedSession;
  let admin: AuthenticatedSession;
  let student: AuthenticatedSession;
  let guardian: AuthenticatedSession;
  const sessions: AuthenticatedSession[] = [];

  const send = (
    s: AuthenticatedSession,
    method: 'get' | 'post' | 'patch',
    path: string,
    body?: object,
  ) => {
    const req = request(app.getHttpServer())
      [method](`/api/v1${path}`)
      .set('cookie', s.cookie)
      .set(s.csrfHeader, s.csrf);
    return body ? req.send(body) : req;
  };
  const memberIdOf = async (s: AuthenticatedSession) =>
    (
      await prisma.membership.findFirstOrThrow({
        where: { identityId: s.identityId },
      })
    ).memberId!;

  beforeAll(async () => {
    orgs = await twoOrganizations(prisma, 'e2e-tour-highs');
    const fixture = await Test.createTestingModule({
      imports: [AppModule],
    }).compile();
    app = fixture.createNestApplication({ bufferLogs: true });
    app.useLogger(app.get(Logger));
    app.setGlobalPrefix('api/v1');
    app.useGlobalFilters(new ApiExceptionFilter());
    await app.init();
    sheikh = await loginAs(prisma, app, orgs.demo.id, 'SHEIKH');
    admin = await loginAs(prisma, app, orgs.demo.id, 'ORG_ADMIN');
    student = await loginAs(prisma, app, orgs.demo.id, 'MEMBER');
    guardian = await loginAs(prisma, app, orgs.demo.id, 'GUARDIAN');
    sessions.push(sheikh, admin, student, guardian);
  });

  afterAll(async () => {
    await removeAuthFixtures(
      prisma,
      sessions.map((s) => s.identityId),
    );
    await removeTwoOrganizations(prisma, orgs);
    await app.close();
    await prisma.$disconnect();
  });

  it('rejects an impossible birth date', async () => {
    await send(sheikh, 'post', '/members', {
      firstName: 'Old',
      fatherName: 'Date',
      familyName: 'Test',
      birthDate: '0222-02-22',
      joinedAt: '2024-09-01',
    }).expect(400);
  });

  it('refuses org-admin grant and reset-code on the sheikh', async () => {
    const sheikhMemberId = await memberIdOf(sheikh);
    await prisma.member.update({
      where: { id: sheikhMemberId },
      data: { phone: '+963944880001' },
    });
    await send(admin, 'post', `/members/${sheikhMemberId}/access`, {
      role: 'MEMBER',
    }).expect(403);
    await send(
      admin,
      'post',
      `/members/${sheikhMemberId}/access/reset-code`,
    ).expect(403);
    const membership = await prisma.membership.findFirstOrThrow({
      where: { memberId: sheikhMemberId },
    });
    expect(membership.role).toBe('SHEIKH');
  });

  it('refuses attaching a privileged tag unless the caller is the sheikh', async () => {
    const demo = await prisma.organization.findFirstOrThrow({
      where: { id: orgs.demo.id },
    });
    await prisma.organization.update({
      where: { id: orgs.demo.id },
      data: {
        settings: {
          ...(demo.settings as object),
          tagsEnabled: true,
        },
      },
    });
    const tag = await send(sheikh, 'post', '/tags', {
      name: 'Directory',
      permissions: ['members.manage'],
    }).expect(201);
    const studentId = await memberIdOf(student);
    await send(admin, 'patch', `/members/${studentId}`, {
      tagIds: [tag.body.id],
    }).expect(403);
    await send(student, 'get', '/members').expect(403);
  });

  it('lets staff comment and publish a report card, then the family can list it', async () => {
    const studentId = await memberIdOf(student);
    const guardianMemberId = await memberIdOf(guardian);
    await send(sheikh, 'post', `/members/${studentId}/guardians`, {
      mode: 'existing',
      guardianMemberId,
      relation: 'FATHER',
      isPrimary: true,
    }).expect(201);
    const card = await send(sheikh, 'post', '/report-cards', {
      memberId: studentId,
      periodStart: '2026-12-01',
      periodEnd: '2026-12-27',
    }).expect(201);
    const commented = await send(
      sheikh,
      'patch',
      `/report-cards/${card.body.id}`,
      {
        teacherComment: 'Good progress',
      },
    ).expect(200);
    expect(commented.body.teacherComment).toBe('Good progress');
    await send(sheikh, 'post', `/report-cards/${card.body.id}/publish`).expect(
      201,
    );
    const listed = await send(
      guardian,
      'get',
      `/report-cards?memberId=${studentId}&status=PUBLISHED`,
    ).expect(200);
    expect(listed.body.map((row: { id: string }) => row.id)).toContain(
      card.body.id,
    );
  });

  it('archives a recitation kind and imports a member workbook', async () => {
    const kind = await send(sheikh, 'post', '/recitation-kinds', {
      name: `Tour kind ${Date.now()}`,
    }).expect(201);
    await send(
      sheikh,
      'post',
      `/recitation-kinds/${kind.body.id}/archive`,
    ).expect(200);
    const exported = await send(sheikh, 'post', '/organization/export', {
      selection: ['Member'],
    })
      .buffer(true)
      .parse((res, callback) => {
        const chunks: Buffer[] = [];
        res.on('data', (chunk: Buffer) => chunks.push(Buffer.from(chunk)));
        res.on('end', () => callback(null, Buffer.concat(chunks)));
      });
    expect(exported.status).toBeLessThan(300);
    const imported = await send(sheikh, 'post', '/organization/export/import', {
      fileBase64: Buffer.from(exported.body).toString('base64'),
    });
    expect(imported.status).toBeLessThan(300);
  });

  it('hides SHEIKH_ONLY notes from an org admin', async () => {
    const studentId = await memberIdOf(student);
    await send(sheikh, 'post', `/members/${studentId}/notes`, {
      body: 'Sheikh only note',
      visibility: 'SHEIKH_ONLY',
    }).expect(201);
    const asAdmin = await send(
      admin,
      'get',
      `/members/${studentId}/notes`,
    ).expect(200);
    expect(asAdmin.body.map((row: { body: string }) => row.body)).not.toContain(
      'Sheikh only note',
    );
    const asSheikh = await send(
      sheikh,
      'get',
      `/members/${studentId}/notes`,
    ).expect(200);
    expect(asSheikh.body.map((row: { body: string }) => row.body)).toContain(
      'Sheikh only note',
    );
  });
});
