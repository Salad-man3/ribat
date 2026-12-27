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

/** Runs against the real tenant-scoped client, which rejects calls that unit-test mocks accept. */
describe('Alerts, holidays, points, store and plans (e2e)', () => {
  let app: INestApplication<App>;
  let orgs: TwoOrganizations;
  let sheikh: AuthenticatedSession;
  let otherSheikh: AuthenticatedSession;
  let teacher: AuthenticatedSession;
  let student: AuthenticatedSession;
  let studentId: string;
  const sessions: AuthenticatedSession[] = [];

  const send = (
    s: AuthenticatedSession,
    method: 'get' | 'post' | 'patch' | 'delete',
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
  const balance = async () =>
    (await send(sheikh, 'get', `/members/${studentId}/points`).expect(200)).body
      .spendableBalance;

  beforeAll(async () => {
    orgs = await twoOrganizations(prisma, 'e2e-ops');
    const fixture = await Test.createTestingModule({
      imports: [AppModule],
    }).compile();
    app = fixture.createNestApplication({ bufferLogs: true });
    app.useLogger(app.get(Logger));
    app.setGlobalPrefix('api/v1');
    app.useGlobalFilters(new ApiExceptionFilter());
    await app.init();
    sheikh = await loginAs(prisma, app, orgs.demo.id, 'SHEIKH');
    otherSheikh = await loginAs(prisma, app, orgs.other.id, 'SHEIKH');
    teacher = await loginAs(prisma, app, orgs.demo.id, 'MEMBER');
    student = await loginAs(prisma, app, orgs.demo.id, 'MEMBER');
    sessions.push(sheikh, otherSheikh, teacher, student);
    studentId = await memberIdOf(student);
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

  it('seeds alert rules once and updates one', async () => {
    const first = await send(sheikh, 'get', '/alert-rules').expect(200);
    const again = await send(sheikh, 'get', '/alert-rules').expect(200);
    expect(first.body.length).toBeGreaterThan(0);
    expect(again.body).toHaveLength(first.body.length);
    const { kind } = first.body[0];
    const updated = await send(sheikh, 'patch', `/alert-rules/${kind}`, {
      threshold: 9,
    }).expect(200);
    expect(updated.body).toMatchObject({ kind, threshold: 9 });
  });

  it('deletes a holiday, but not one from another mosque', async () => {
    const { body } = await send(sheikh, 'post', '/org-holidays', {
      label: 'Eid',
      from: '2027-03-09',
      to: '2027-03-12',
    }).expect(201);
    await send(otherSheikh, 'delete', `/org-holidays/${body.id}`).expect(404);
    await send(sheikh, 'delete', `/org-holidays/${body.id}`).expect(200);
    await send(sheikh, 'delete', `/org-holidays/${body.id}`).expect(404);
  });

  it('seeds point activities once', async () => {
    const first = await send(sheikh, 'get', '/point-activities').expect(200);
    const again = await send(sheikh, 'get', '/point-activities').expect(200);
    expect(first.body.length).toBeGreaterThan(0);
    expect(again.body).toHaveLength(first.body.length);
  });

  it('approves and refunds a redemption once, restoring points and stock', async () => {
    await prisma.organization.updateMany({
      where: { id: { in: [orgs.demo.id, orgs.other.id] } },
      data: { settings: { pointsEnabled: true, storeEnabled: true } },
    });
    await send(otherSheikh, 'post', '/point-entries', {
      memberId: studentId,
      earnedDelta: 50,
    }).expect(404);
    await send(sheikh, 'post', '/point-entries', {
      memberId: studentId,
      earnedDelta: 50,
    }).expect(201);
    const item = await send(sheikh, 'post', '/store/items', {
      name: 'Pen',
      costPoints: 20,
      stock: 1,
    }).expect(201);
    const stock = async () =>
      (
        await prisma.storeItem.findUniqueOrThrow({
          where: { id: item.body.id },
        })
      ).stock;
    const { body } = await send(sheikh, 'post', '/store/redemptions', {
      memberId: studentId,
      itemId: item.body.id,
    }).expect(201);
    const move = (status: string) =>
      send(sheikh, 'patch', `/store/redemptions/${body.id}`, { status });

    await move('APPROVED').expect(200);
    expect([await balance(), await stock()]).toEqual([30, 0]);
    const refunds = await Promise.all([move('REFUNDED'), move('REFUNDED')]);
    expect(refunds.map((r) => r.status).sort()).toEqual([200, 404]);
    expect([await balance(), await stock()]).toEqual([50, 1]);
  });

  it('opens a plan to the course teacher without opening progress', async () => {
    const material = await prisma.material.create({
      data: {
        organizationId: orgs.demo.id,
        kind: 'QURAN',
        title: 'Quran',
        totalPages: 604,
      },
    });
    const course = await send(sheikh, 'post', '/courses', {
      name: 'Fajr halaqa',
      type: 'MEMORIZATION',
    }).expect(201);
    await send(sheikh, 'post', `/courses/${course.body.id}/materials`, {
      materialId: material.id,
      track: 'MEMORIZATION',
    }).expect(201);
    const planPath = `/members/${studentId}/memorization-plan`;
    await send(teacher, 'get', planPath).expect(403);
    await send(sheikh, 'post', `/courses/${course.body.id}/teachers`, {
      memberId: await memberIdOf(teacher),
    }).expect(201);
    await send(sheikh, 'post', `/courses/${course.body.id}/status`, {
      status: 'ACTIVE',
    }).expect(201);
    await send(sheikh, 'post', `/courses/${course.body.id}/enrollments`, {
      memberId: studentId,
    }).expect(201);
    await send(teacher, 'get', planPath).expect(200);
    for (const path of ['progress', 'awqaf-exams'])
      await send(teacher, 'get', `/members/${studentId}/${path}`).expect(403);
  });

  it('counts the home dashboard live', async () => {
    const { body } = await send(sheikh, 'get', '/staff/home-dashboard').expect(
      200,
    );
    expect(JSON.stringify(body)).toContain('"activeCourses":1');
  });
});
