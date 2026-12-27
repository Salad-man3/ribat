import type { AlertRuleKind } from '@ribat/shared';

export function toAlertRuleResponse(row: {
  id: string;
  kind: AlertRuleKind;
  enabled: boolean;
  threshold: number;
  notifyGuardian: boolean;
  notifyTeacher: boolean;
  notifyStaff: boolean;
  repeatEveryDays: number | null;
}) {
  return {
    id: row.id,
    kind: row.kind,
    enabled: row.enabled,
    threshold: row.threshold,
    notifyGuardian: row.notifyGuardian,
    notifyTeacher: row.notifyTeacher,
    notifyStaff: row.notifyStaff,
    repeatEveryDays: row.repeatEveryDays,
  };
}
