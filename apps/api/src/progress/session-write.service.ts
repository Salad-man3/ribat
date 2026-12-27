import { Injectable } from '@nestjs/common';
import type {
  CreateSessionInput,
  SessionResponse,
  UpdateSessionInput,
} from '@ribat/shared';
import type { AuditContext } from '../audit/audit-context';
import { AuditService } from '../audit/audit.service';
import type { OrgContext } from '../auth/org-context.guard';
import { conflict, isUniqueViolation, notFound } from '../common/errors';
import { fromDateString, toDateString, zonedToUtc } from '../common/zoned-time';
import { emit } from '../events/emit';
import { PrismaService } from '../prisma/prisma.service';
import { ClassScopeService } from './class-scope.service';

function toSession(row: {
  id: string;
  courseId: string;
  date: Date;
  startsAt: Date;
  endsAt: Date;
  status: SessionResponse['status'];
  topic: string | null;
}): SessionResponse {
  return {
    id: row.id,
    courseId: row.courseId,
    date: toDateString(row.date),
    startsAt: row.startsAt.toISOString(),
    endsAt: row.endsAt.toISOString(),
    status: row.status,
    topic: row.topic,
  };
}

@Injectable()
export class SessionWriteService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
    private readonly scope: ClassScopeService,
  ) {}

  private async timezone(organizationId: string): Promise<string> {
    const org = await this.prisma.platform.organization.findUniqueOrThrow({
      where: { id: organizationId },
      select: { timezone: true },
    });
    return org.timezone;
  }

  private async session(org: OrgContext, sessionId: string) {
    const row = await this.prisma
      .forOrganization(org.organizationId)
      .courseSession.findFirst({ where: { id: sessionId } });
    if (!row) throw notFound('Session');
    return row;
  }

  async addSession(
    org: OrgContext,
    audit: AuditContext,
    courseId: string,
    input: CreateSessionInput,
  ): Promise<SessionResponse> {
    await this.scope.forCourse(org, courseId, 'write');
    const tz = await this.timezone(org.organizationId);
    try {
      const row = await this.prisma
        .forOrganization(org.organizationId)
        .courseSession.create({
          data: {
            organizationId: org.organizationId,
            courseId,
            date: fromDateString(input.date),
            startsAt: zonedToUtc(input.date, input.startTime, tz),
            endsAt: zonedToUtc(input.date, input.endTime, tz),
            topic: input.topic ?? null,
            isException: true,
          },
        });
      await this.audit.record(audit, {
        action: 'session.created',
        entityType: 'course_session',
        entityId: row.id,
        after: toSession(row),
      });
      return toSession(row);
    } catch (error) {
      if (isUniqueViolation(error))
        throw conflict('A session already starts at that time');
      throw error;
    }
  }

  /** Cancel, restore, or change the topic. A session with attendance cannot be cancelled. */
  async updateSession(
    org: OrgContext,
    audit: AuditContext,
    sessionId: string,
    input: UpdateSessionInput,
  ): Promise<SessionResponse> {
    const session = await this.session(org, sessionId);
    await this.scope.forCourse(org, session.courseId, 'write');
    const db = this.prisma.forOrganization(org.organizationId);
    if (
      input.status === 'CANCELLED' &&
      (await db.attendance.count({ where: { sessionId } })) > 0
    )
      throw conflict('This session already has attendance');

    const status =
      input.status === 'SCHEDULED' && session.status === 'CANCELLED'
        ? (await db.attendance.count({ where: { sessionId } })) > 0
          ? 'HELD'
          : 'SCHEDULED'
        : (input.status ?? session.status);
    const row = await db.$transaction(async (tx) => {
      const [updated] = await tx.courseSession.updateManyAndReturn({
        where: { id: sessionId },
        data: {
          status,
          ...(input.topic !== undefined ? { topic: input.topic } : {}),
        },
      });
      if (status === 'CANCELLED' && session.status !== 'CANCELLED')
        await emit(tx, audit, {
          type: 'session.cancelled',
          aggregateType: 'course_session',
          aggregateId: sessionId,
          payload: { sessionId, courseId: session.courseId },
        });
      return updated;
    });
    await this.audit.record(audit, {
      action: status === 'CANCELLED' ? 'session.cancelled' : 'session.updated',
      entityType: 'course_session',
      entityId: sessionId,
      before: toSession(session),
      after: toSession(row),
    });
    return toSession(row);
  }

  // -------------------------------------------------------------------------
}
