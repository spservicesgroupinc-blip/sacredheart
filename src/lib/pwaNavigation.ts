export type PortalMode = 'owner' | 'tenant';
export type OwnerTab = 'overview' | 'ledger' | 'maintenance' | 'sheets';
export type TenantTab = 'home' | 'chat' | 'forms';

export interface PWALaunchIntent {
  portalMode: PortalMode;
  tenantToken: string;
  ownerTab: OwnerTab;
  tenantTab: TenantTab;
  openLogPayment: boolean;
}

const VALID_OWNER_TABS = new Set<OwnerTab>(['overview', 'ledger', 'maintenance', 'sheets']);
const VALID_TENANT_TABS = new Set<TenantTab>(['home', 'chat', 'forms']);

/**
 * Parses URL query parameters for PWA App Shortcuts and passwordless tenant deep links:
 * - `/?token=MAYA-101K` -> opens Tenant Portal for that lease
 * - `/?tab=maintenance` -> opens Owner Maintenance Tickets tab
 * - `/?tab=ledger` -> opens Owner Ledger tab
 * - `/?action=log-payment` -> opens Owner Ledger with Log Payment sheet open
 */
export function parseLaunchIntent(search: string, defaultToken = 'MAYA-101K'): PWALaunchIntent {
  const params = new URLSearchParams(search);
  const token = (params.get('token') || '').trim();
  const rawTab = (params.get('tab') || '').trim().toLowerCase();
  const rawAction = (params.get('action') || '').trim().toLowerCase();

  if (token) {
    const tenantTab: TenantTab = VALID_TENANT_TABS.has(rawTab as TenantTab)
      ? (rawTab as TenantTab)
      : 'home';
    return {
      portalMode: 'tenant',
      tenantToken: token,
      ownerTab: 'overview',
      tenantTab,
      openLogPayment: false,
    };
  }

  const openLogPayment = rawAction === 'log-payment';
  const ownerTab: OwnerTab = VALID_OWNER_TABS.has(rawTab as OwnerTab)
    ? (rawTab as OwnerTab)
    : openLogPayment
      ? 'ledger'
      : 'overview';

  return {
    portalMode: 'owner',
    tenantToken: defaultToken,
    ownerTab,
    tenantTab: 'home',
    openLogPayment,
  };
}
