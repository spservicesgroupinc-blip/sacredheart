export const messageLabels = {
  Upcoming: 'Before rent is due',
  Due: 'On the due date',
  Overdue: 'Past due',
  Receipt: 'Payment receipt',
  Partial: 'Partial payment receipt',
  Fee: 'Late fee notice',
  Ticket: 'Repair received',
  Update: 'Repair status update',
  Digest: 'Daily summary',
};
export type MessageKind = keyof typeof messageLabels;
export const messageKinds = Object.keys(messageLabels) as MessageKind[];
export const tenantMessage = (kind: string) => Object.hasOwn(messageLabels, kind) && kind !== 'Digest';
export const isReminder = (kind: string) => ['Upcoming', 'Due', 'Overdue'].includes(kind);
export const deliveryModes = (kind: MessageKind) => [
  'Automatic',
  ...(kind === 'Digest' ? [] : ['Approval']),
  'In app only',
  ...(isReminder(kind) || kind === 'Digest' ? ['Disabled'] : []),
];

export type AutomationSettings = {
  revision: number;
  pauseTenantEmail: boolean;
  feeMode: 'Ask first' | 'Automatic' | 'Off';
  lead: number;
  repeat: number;
  digestHour: number;
  rules: Record<MessageKind, string>;
};

export type ForecastDay = {
  date: string;
  rent: number;
  reminders: number;
  fees: number;
  questions: number;
};

// Older saved portfolios have only lead and rules.
export function settingsFor(
  s: Partial<Omit<AutomationSettings, 'rules'>> & {rules: Record<string, string>},
): AutomationSettings {
  return {
    revision: s.revision ?? 0,
    pauseTenantEmail: s.pauseTenantEmail ?? false,
    feeMode: s.feeMode ?? 'Ask first',
    lead: s.lead ?? 5,
    repeat: s.repeat ?? 7,
    digestHour: s.digestHour ?? 18,
    rules: Object.fromEntries(
      messageKinds.map((kind) => [kind, s.rules[kind] ?? 'Automatic']),
    ) as AutomationSettings['rules'],
  };
}
