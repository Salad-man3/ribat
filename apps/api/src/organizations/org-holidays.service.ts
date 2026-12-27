import { Injectable, NotFoundException } from '@nestjs/common';
import type { CreateOrgHolidayInput } from '@ribat/shared';
import type { OrgContext } from '../auth/org-context.guard';
import { fromDateString } from '../common/zoned-time';
import { PrismaService } from '../prisma/prisma.service';
import { toOrgHolidayResponse } from './org-holiday.mapper';

@Injectable()
export class OrgHolidaysService {
  constructor(private readonly prisma: PrismaService) {}

  list(org: OrgContext) {
    const db = this.prisma.forOrganization(org.organizationId);
    return db.orgHoliday
      .findMany({ orderBy: { fromDate: 'desc' } })
      .then((rows) => rows.map(toOrgHolidayResponse));
  }

  async create(org: OrgContext, input: CreateOrgHolidayInput) {
    const db = this.prisma.forOrganization(org.organizationId);
    const row = await db.orgHoliday.create({
      data: {
        organizationId: org.organizationId,
        label: input.label,
        fromDate: fromDateString(input.from),
        toDate: fromDateString(input.to),
        scope: input.scope,
        courseIds: input.courseIds,
      },
    });
    return toOrgHolidayResponse(row);
  }

  async delete(org: OrgContext, id: string) {
    const db = this.prisma.forOrganization(org.organizationId);
    const { count } = await db.orgHoliday.deleteMany({ where: { id } });
    if (count === 0) throw new NotFoundException();
  }
}
