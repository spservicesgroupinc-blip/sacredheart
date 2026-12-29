import {features} from './features';

export type OwnerTab = 'rent' | 'repairs' | 'units' | 'automations' | 'ledger' | 'contractors' | 'records';
export type TenantTab = 'home' | 'report' | 'alerts' | 'chat' | 'forms';

export const ownerTabs: {key: OwnerTab; label: string; on: boolean}[] = [
  {key: 'rent', label: 'Rent', on: true},
  {key: 'repairs', label: 'Repairs', on: true},
  {key: 'units', label: 'Units', on: true},
  {key: 'automations', label: 'Automations', on: true},
  {key: 'ledger', label: 'Ledger', on: features.history || features.notices || features.verification},
  {key: 'contractors', label: 'Contractors', on: features.contractors},
  {
    key: 'records',
    label: 'Records',
    on: features.sheets || features.applications || features.inspections || features.vacate || features.history,
  },
];
export const tenantTabs: {key: TenantTab; label: string; on: boolean}[] = [
  {key: 'home', label: 'Home', on: true},
  {key: 'report', label: 'Report an issue', on: true},
  {key: 'alerts', label: 'Alerts', on: true},
  {key: 'chat', label: 'Messages', on: features.questions},
  {key: 'forms', label: 'Forms', on: features.applications || features.inspections || features.vacate},
];

/** Links in older emails and on home screens still open the nearest screen. */
const moved: Record<string, OwnerTab & string> = {overview: 'units', maintenance: 'repairs', sheets: 'records'};
const movedForTenants: Record<string, TenantTab & string> = {chat: 'report'};

export interface LaunchIntent {
  ownerTab: OwnerTab;
  tenantTab: TenantTab;
  recordPayment: boolean;
  ticket: string;
}

/** Reads `/?tab=repairs`, `/?tab=report&ticket=TKT-1` and `/?action=record-payment`. The signed-in role picks which applies. */
export function parseLaunchIntent(search: string): LaunchIntent {
  const params = new URLSearchParams(search);
  const tab = (params.get('tab') || '').trim().toLowerCase();
  const pick = <T extends string>(
    tabs: {key: T; on: boolean}[],
    renamed: Record<string, T>,
    fallback: T,
  ) => tabs.find((t) => t.on && t.key === tab)?.key ?? tabs.find((t) => t.on && t.key === renamed[tab])?.key ?? fallback;
  return {
    ownerTab: pick(ownerTabs, moved, 'rent'),
    tenantTab: pick(tenantTabs, movedForTenants, 'home'),
    recordPayment: ['record-payment', 'log-payment'].includes((params.get('action') || '').toLowerCase()),
    ticket: params.get('ticket') || '',
  };
}
