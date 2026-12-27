import { Body, Controller, Get, Param, Patch } from '@nestjs/common';
import {
  AlertRuleKindSchema,
  UpdateAlertRuleSchema,
  type AlertRuleKind,
  type UpdateAlertRuleInput,
} from '@ribat/shared';
import {
  CurrentOrg,
  OrgRoute,
  type OrgContext,
} from '../auth/org-context.guard';
import { createZodValidationPipe } from '../common/zod-validation.pipe';
import { AlertsService } from './alerts.service';

@Controller()
export class AlertsController {
  constructor(private readonly alerts: AlertsService) {}

  @Get('alert-rules')
  @OrgRoute('organization.manage')
  listRules(@CurrentOrg() org: OrgContext) {
    return this.alerts.listAlertRules(org);
  }

  @Patch('alert-rules/:kind')
  @OrgRoute('organization.manage')
  updateRule(
    @CurrentOrg() org: OrgContext,
    @Param('kind', createZodValidationPipe(AlertRuleKindSchema))
    kind: AlertRuleKind,
    @Body(createZodValidationPipe(UpdateAlertRuleSchema))
    body: UpdateAlertRuleInput,
  ) {
    return this.alerts.updateAlertRule(org, kind, body);
  }

  @Get('alert-deliveries')
  @OrgRoute('audit.read')
  deliveries(@CurrentOrg() org: OrgContext) {
    return this.alerts.listAlertDeliveries(org);
  }
}
