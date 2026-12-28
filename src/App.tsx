/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, {useEffect, useMemo, useState} from 'react';
import {
  Building2,
  ClipboardList,
  Database,
  Home,
  KeyRound,
  MessageSquare,
  Moon,
  ReceiptText,
  Sun,
  Wrench,
} from 'lucide-react';
import {
  ChatMessage,
  MaintenanceTicket,
  MoveInspection,
  NoticeLogEntry,
  PMDatabase,
  PropertyUnit,
  RentalApplication,
  RentEngineRunReport,
  RentLedgerEntry,
  TicketStatus,
  VacateNotice,
  Vendor,
} from './types/pm';
import {createSeedDatabase} from './data/seedDatabase';
import {calculatePortfolioKPIs, runDailyRentEngine} from './lib/pmEngine';
import {
  OwnerTab,
  parseLaunchIntent,
  PortalMode,
  TenantTab,
} from './lib/pwaNavigation';
import {inputClass, labelClass} from './components/ui/controls';
import {PWAInstallButton} from './components/PWAInstallButton';
import {PWAUpdatePrompt} from './components/PWAUpdatePrompt';
import {OfflineIndicator} from './components/OfflineIndicator';
import {OwnerOverview} from './components/owner/OwnerOverview';
import {OwnerLedgerView} from './components/owner/OwnerLedgerView';
import {OwnerMaintenanceView} from './components/owner/OwnerMaintenanceView';
import {OwnerSheetsAndFormsView} from './components/owner/OwnerSheetsAndFormsView';
import {TenantHomeView} from './components/tenant/TenantHomeView';
import {TenantAIChatView} from './components/tenant/TenantAIChatView';
import {TenantFormsView} from './components/tenant/TenantFormsView';
import {LogPaymentSheet} from './components/modals/LogPaymentSheet';
import {NoticePreviewModal} from './components/modals/NoticePreviewModal';
import {UnitDetailSheet} from './components/modals/UnitDetailSheet';

const DB_STORAGE_KEY = 'keystone_pm_db_v1';
const CHAT_STORAGE_KEY = 'keystone_pm_chat_v1';
const THEME_STORAGE_KEY = 'keystone_pm_theme_v1';

function loadInitialChats(): Record<string, ChatMessage[]> {
  try {
    const raw = window.localStorage.getItem(CHAT_STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as Record<string, ChatMessage[]>;
      if (parsed && typeof parsed === 'object') {
        return parsed;
      }
    }
  } catch {
    // ignore storage errors
  }
  return {};
}

function loadInitialDb(): PMDatabase {
  try {
    const raw = window.localStorage.getItem(DB_STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as PMDatabase;
      if (Array.isArray(parsed.properties_units) && Array.isArray(parsed.leases)) {
        return parsed;
      }
    }
  } catch {
    // ignore storage errors
  }
  return createSeedDatabase();
}

export default function App() {
  const [db, setDb] = useState<PMDatabase>(() => loadInitialDb());
  const [darkMode, setDarkMode] = useState<boolean>(() => {
    try {
      return window.localStorage.getItem(THEME_STORAGE_KEY) === 'dark';
    } catch {
      return false;
    }
  });

  // Parse PWA app shortcuts (?tab=, ?action=log-payment) and passwordless Tenant Portal (?token=)
  const [launchIntent] = useState(() => parseLaunchIntent(window.location.search));
  const [portalMode, setPortalMode] = useState<PortalMode>(launchIntent.portalMode);
  const [activeTenantToken, setActiveTenantToken] = useState<string>(launchIntent.tenantToken);
  const [ownerTab, setOwnerTab] = useState<OwnerTab>(launchIntent.ownerTab);
  const [tenantTab, setTenantTab] = useState<TenantTab>(launchIntent.tenantTab);

  // Modals / Bottom Sheets (drive background parallax scale when open)
  const [selectedUnitId, setSelectedUnitId] = useState<string | null>(null);
  const [logPaymentLeaseId, setLogPaymentLeaseId] = useState<string | null | undefined>(
    launchIntent.openLogPayment ? null : undefined,
  );
  const [noticeModalState, setNoticeModalState] = useState<{
    leaseId?: string;
    readOnlyNotice?: NoticeLogEntry | null;
  } | null>(null);

  const [lastEngineReport, setLastEngineReport] = useState<RentEngineRunReport | null>(null);
  const [chatByLease, setChatByLease] = useState<Record<string, ChatMessage[]>>(() =>
    loadInitialChats(),
  );
  const [toast, setToast] = useState<string | null>(null);

  const showToast = (msg: string) => {
    setToast(msg);
    window.setTimeout(() => {
      setToast((current) => (current === msg ? null : current));
    }, 3200);
  };

  useEffect(() => {
    try {
      window.localStorage.setItem(DB_STORAGE_KEY, JSON.stringify(db));
    } catch {
      // ignore quota limits
    }
  }, [db]);

  useEffect(() => {
    try {
      window.localStorage.setItem(CHAT_STORAGE_KEY, JSON.stringify(chatByLease));
    } catch {
      // ignore quota limits
    }
  }, [chatByLease]);

  useEffect(() => {
    const root = document.documentElement;
    if (darkMode) {
      root.classList.add('dark');
      window.localStorage.setItem(THEME_STORAGE_KEY, 'dark');
    } else {
      root.classList.remove('dark');
      window.localStorage.setItem(THEME_STORAGE_KEY, 'light');
    }

    // Keep desktop PWA titlebar & smartphone status bar synced with active theme
    const themeColor = '#141414'; // the top bar is ink in both appearances
    let dynamicMeta = document.querySelector('meta[name="theme-color"]:not([media])');
    if (!dynamicMeta) {
      dynamicMeta = document.createElement('meta');
      dynamicMeta.setAttribute('name', 'theme-color');
      document.head.appendChild(dynamicMeta);
    }
    dynamicMeta.setAttribute('content', themeColor);
  }, [darkMode]);

  const kpis = useMemo(() => calculatePortfolioKPIs(db, '2026-12'), [db]);

  const activeTenantLease = useMemo(() => {
    return (
      db.leases.find((l) => l.tenant_token.toLowerCase() === activeTenantToken.toLowerCase()) ??
      db.leases[0]
    );
  }, [db.leases, activeTenantToken]);

  const activeTenantUnit = useMemo(() => {
    return (
      db.properties_units.find((u) => u.unit_id === activeTenantLease?.unit_id) ??
      db.properties_units[0]
    );
  }, [db.properties_units, activeTenantLease]);

  const selectedUnit = useMemo(
    () => db.properties_units.find((u) => u.unit_id === selectedUnitId) ?? null,
    [db.properties_units, selectedUnitId],
  );

  const selectedUnitLease = useMemo(
    () => (selectedUnit ? db.leases.find((l) => l.unit_id === selectedUnit.unit_id) ?? null : null),
    [db.leases, selectedUnit],
  );

  const hasOpenSheet = Boolean(
    selectedUnit || logPaymentLeaseId !== undefined || noticeModalState !== null,
  );

  // Lock background scroll while a modal or bottom sheet is open (smooth desktop & iOS/Android UX)
  useEffect(() => {
    if (!hasOpenSheet) return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.body.style.overflow = prevOverflow;
    };
  }, [hasOpenSheet]);

  // Smooth desktop PWA keyboard shortcuts (1-4 tabs, N to log payment, Escape to close sheets)
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && hasOpenSheet) {
        setSelectedUnitId(null);
        setLogPaymentLeaseId(undefined);
        setNoticeModalState(null);
        return;
      }

      if (e.metaKey || e.ctrlKey || e.altKey || hasOpenSheet) return;
      const target = e.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.tagName === 'SELECT' ||
          target.isContentEditable)
      ) {
        return;
      }

      if (portalMode === 'owner') {
        if (e.key === '1') setOwnerTab('overview');
        else if (e.key === '2') setOwnerTab('ledger');
        else if (e.key === '3') setOwnerTab('maintenance');
        else if (e.key === '4') setOwnerTab('sheets');
        else if (e.key.toLowerCase() === 'n') setLogPaymentLeaseId(null);
      } else {
        if (e.key === '1') setTenantTab('home');
        else if (e.key === '2') setTenantTab('chat');
        else if (e.key === '3') setTenantTab('forms');
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [portalMode, hasOpenSheet]);

  // Smoothly return viewport to top when switching views
  useEffect(() => {
    window.scrollTo({top: 0, behavior: 'smooth'});
  }, [portalMode, ownerTab, tenantTab]);

  // State mutations
  const handleLogLedgerEntry = (entry: Omit<RentLedgerEntry, 'entry_id'>) => {
    const nextEntry: RentLedgerEntry = {
      ...entry,
      entry_id: `LED-${Date.now()}`,
    };
    setDb((prev) => ({
      ...prev,
      rent_ledger: [...prev.rent_ledger, nextEntry],
    }));
    showToast(`${entry.type} of $${entry.amount.toLocaleString()} added to the ledger.`);
  };

  const handleToggleBlockPayments = (leaseId: string, blocked: boolean) => {
    setDb((prev) => ({
      ...prev,
      leases: prev.leases.map((l) =>
        l.lease_id === leaseId ? {...l, block_online_payments: blocked} : l,
      ),
    }));
    showToast(
      blocked
        ? 'Online payments blocked for this lease.'
        : 'Online payments restored for this lease.',
    );
  };

  const handleLogNotice = (notice: Omit<NoticeLogEntry, 'notice_id'>) => {
    const nextNotice: NoticeLogEntry = {
      ...notice,
      notice_id: `NTC-${Date.now()}`,
    };
    setDb((prev) => ({
      ...prev,
      notices_log: [...prev.notices_log, nextNotice],
    }));
    showToast(`${notice.notice_type} notice added to the log. Nothing was emailed.`);
  };

  const handleRunRentEngine = (dateIso: string) => {
    const {nextDb, report} = runDailyRentEngine(db, dateIso);
    setDb(nextDb);
    setLastEngineReport(report);
    const totalActions =
      report.chargesCreated + report.remindersQueued + report.lateFeesApplied;
    showToast(
      totalActions > 0
        ? `Rent Engine (${dateIso}): ${report.chargesCreated} charges, ${report.remindersQueued} reminders, ${report.lateFeesApplied} late fees.`
        : `Rent Engine (${dateIso}): All leases already up to date.`,
    );
  };

  const handleUpdateTicketStatus = (
    ticketId: string,
    status: TicketStatus,
    assignedVendor?: string,
  ) => {
    setDb((prev) => ({
      ...prev,
      maintenance_tickets: prev.maintenance_tickets.map((t) =>
        t.ticket_id === ticketId
          ? {...t, status, assigned_vendor: assignedVendor ?? t.assigned_vendor}
          : t,
      ),
    }));
    showToast(
      status === 'Dispatched'
        ? `Ticket ${ticketId} marked dispatched. Call the vendor to schedule it.`
        : `Ticket ${ticketId} marked ${status}.`,
    );
  };

  const handleCreateTicket = (
    ticket: Omit<MaintenanceTicket, 'ticket_id' | 'created_at'>,
  ): string => {
    const ticketId = `TKT-${Math.floor(410 + Math.random() * 580)}`;
    const nextTicket: MaintenanceTicket = {
      ...ticket,
      ticket_id: ticketId,
      created_at: new Date().toISOString(),
    };
    setDb((prev) => ({
      ...prev,
      maintenance_tickets: [nextTicket, ...prev.maintenance_tickets],
    }));
    return ticketId;
  };

  const handleAddVendor = (vendor: Omit<Vendor, 'vendor_id'>) => {
    setDb((prev) => ({
      ...prev,
      vendors: [...prev.vendors, {...vendor, vendor_id: `VND-${prev.vendors.length + 1}`}],
    }));
    showToast(`Added ${vendor.name} (${vendor.trade}) to vendors.`);
  };

  const handleSubmitInspection = (
    inspection: Omit<MoveInspection, 'inspection_id' | 'submitted_at'>,
  ) => {
    setDb((prev) => ({
      ...prev,
      move_inspections: [
        {
          ...inspection,
          inspection_id: `INS-${Date.now()}`,
          submitted_at: new Date().toISOString(),
        },
        ...prev.move_inspections,
      ],
    }));
    showToast(`${inspection.inspection_type} checklist saved.`);
  };

  const handleSubmitVacate = (
    notice: Omit<VacateNotice, 'vacate_id' | 'submitted_at' | 'acknowledged'>,
  ) => {
    setDb((prev) => ({
      ...prev,
      vacate_notices: [
        {
          ...notice,
          vacate_id: `VAC-${Date.now()}`,
          submitted_at: new Date().toISOString(),
          acknowledged: false,
        },
        ...prev.vacate_notices,
      ],
    }));
    showToast('Notice to Vacate saved.');
  };

  const handleSubmitApplication = (
    application: Omit<RentalApplication, 'application_id' | 'submitted_at' | 'status'>,
  ) => {
    setDb((prev) => ({
      ...prev,
      rental_applications: [
        {
          ...application,
          application_id: `APP-${Date.now()}`,
          submitted_at: new Date().toISOString(),
          status: 'Pending Review',
        },
        ...prev.rental_applications,
      ],
    }));
    showToast(`Rental application received for ${application.unit_id}.`);
  };

  const handleOpenTenantPortal = (token: string) => {
    setActiveTenantToken(token);
    setPortalMode('tenant');
    setTenantTab('home');
    const url = new URL(window.location.href);
    url.searchParams.set('token', token);
    window.history.replaceState({}, '', url.toString());
  };

  const handleSwitchToOwner = () => {
    setPortalMode('owner');
    const url = new URL(window.location.href);
    url.searchParams.delete('token');
    window.history.replaceState({}, '', url.toString());
  };

  const ownerNavItems: {key: OwnerTab; label: string; icon: typeof Building2; badge?: number}[] = [
    {key: 'overview', label: 'Units', icon: Building2},
    {key: 'ledger', label: 'Ledger', icon: ReceiptText},
    {
      key: 'maintenance',
      label: 'Tickets',
      icon: Wrench,
      badge: kpis.openTicketsCount > 0 ? kpis.openTicketsCount : undefined,
    },
    {key: 'sheets', label: 'Sheets', icon: Database},
  ];

  const tenantNavItems: {key: TenantTab; label: string; icon: typeof Home}[] = [
    {key: 'home', label: 'My Home', icon: Home},
    {key: 'chat', label: 'AI Repair', icon: MessageSquare},
    {key: 'forms', label: 'Forms', icon: ClipboardList},
  ];

  const viewButton = (active: boolean) =>
    `min-h-11 rounded-control px-3 text-label font-medium whitespace-nowrap ${
      active ? 'bg-ink-raised text-on-ink' : 'text-on-ink-muted hover:text-on-ink'
    }`;
  const sideLink = (active: boolean) =>
    `flex min-h-12 w-full items-center gap-3 rounded-control px-3 text-label font-medium ${
      active ? 'bg-brand-soft text-heading' : 'text-body hover:bg-neutral'
    }`;
  const tabLink = (active: boolean) =>
    `flex min-h-14 flex-col items-center justify-center text-meta font-medium -outline-offset-4 ${
      active ? 'text-accent' : 'text-subtext'
    }`;
  const tenantOptions = db.leases.map((l) => {
    const u = db.properties_units.find((item) => item.unit_id === l.unit_id);
    return (
      <option key={l.lease_id} value={l.tenant_token}>
        Unit {u?.unit_number}, {l.tenant_name}
      </option>
    );
  });

  return (
    <div className="flex min-h-dvh flex-col bg-canvas text-body">
      <header className="on-ink no-print sticky top-0 z-30 bg-ink pt-safe text-on-ink">
        <div className="flex h-14 items-center justify-between gap-2 px-4 lg:px-6">
          <div className="flex min-w-0 items-center gap-2">
            <KeyRound className="size-6 shrink-0 text-brand" aria-hidden="true" />
            <span className="truncate text-copy font-semibold">Keystone PM</span>
          </div>

          <div role="group" aria-label="View" className="hidden items-center gap-1 lg:flex">
            <button
              type="button"
              aria-pressed={portalMode === 'owner'}
              onClick={handleSwitchToOwner}
              className={viewButton(portalMode === 'owner')}
            >
              Owner View
            </button>
            <button
              type="button"
              aria-pressed={portalMode === 'tenant'}
              onClick={() => handleOpenTenantPortal(activeTenantLease?.tenant_token ?? 'MAYA-101K')}
              className={viewButton(portalMode === 'tenant')}
            >
              Tenant Portal
            </button>
          </div>

          <div className="flex shrink-0 items-center lg:hidden">
            <PWAInstallButton iconOnly />
            <button
              type="button"
              onClick={() => setDarkMode((d) => !d)}
              aria-label={darkMode ? 'Switch to light mode' : 'Switch to dark mode'}
              className="grid size-11 place-items-center rounded-control text-on-ink-muted"
            >
              {darkMode ? (
                <Sun className="size-5" aria-hidden="true" />
              ) : (
                <Moon className="size-5" aria-hidden="true" />
              )}
            </button>
            <button
              type="button"
              onClick={() =>
                portalMode === 'owner'
                  ? handleOpenTenantPortal(activeTenantLease?.tenant_token ?? 'MAYA-101K')
                  : handleSwitchToOwner()
              }
              className="-mr-2 min-h-11 rounded-control px-2 text-label font-medium whitespace-nowrap text-brand"
            >
              {portalMode === 'owner' ? 'Tenant View' : 'Owner View'}
            </button>
          </div>
        </div>
      </header>

      <aside className="no-print fixed inset-y-0 left-0 z-20 hidden w-56 flex-col border-r border-hairline bg-surface px-3 pt-20 pb-4 lg:flex">
        {portalMode === 'tenant' && (
          <div className="mb-4">
            <label htmlFor="desktop-tenant-switcher" className={labelClass}>
              Viewing as
            </label>
            <select
              id="desktop-tenant-switcher"
              value={activeTenantLease?.tenant_token ?? ''}
              onChange={(e) => handleOpenTenantPortal(e.target.value)}
              className={inputClass()}
            >
              {tenantOptions}
            </select>
          </div>
        )}

        <nav aria-label="Primary navigation" className="flex-1 space-y-1">
          {portalMode === 'owner'
            ? ownerNavItems.map(({key, label, icon: Icon, badge}) => (
                <button
                  key={key}
                  type="button"
                  aria-current={ownerTab === key ? 'page' : undefined}
                  onClick={() => setOwnerTab(key)}
                  className={sideLink(ownerTab === key)}
                >
                  <Icon
                    className={`size-5 shrink-0 ${ownerTab === key ? 'text-accent' : ''}`}
                    aria-hidden="true"
                  />
                  <span>{label}</span>
                  {badge !== undefined && (
                    <span className="money ml-auto">
                      {badge}
                      <span className="sr-only"> open</span>
                    </span>
                  )}
                </button>
              ))
            : tenantNavItems.map(({key, label, icon: Icon}) => (
                <button
                  key={key}
                  type="button"
                  aria-current={tenantTab === key ? 'page' : undefined}
                  onClick={() => setTenantTab(key)}
                  className={sideLink(tenantTab === key)}
                >
                  <Icon
                    className={`size-5 shrink-0 ${tenantTab === key ? 'text-accent' : ''}`}
                    aria-hidden="true"
                  />
                  <span>{label}</span>
                </button>
              ))}
        </nav>

        <div className="space-y-1 border-t border-hairline pt-3">
          <PWAInstallButton fullWidth />
          <button type="button" onClick={() => setDarkMode((d) => !d)} className={sideLink(false)}>
            {darkMode ? (
              <Sun className="size-5 shrink-0" aria-hidden="true" />
            ) : (
              <Moon className="size-5 shrink-0" aria-hidden="true" />
            )}
            <span>{darkMode ? 'Light Appearance' : 'Dark Appearance'}</span>
          </button>
        </div>
      </aside>

      <main
        className={`flex min-w-0 flex-1 origin-top flex-col pb-(--nav-h) lg:pb-0 lg:pl-56 ${
          hasOpenSheet ? 'parallax-backdrop-active' : 'parallax-backdrop-idle'
        }`}
      >
        <div
          key={`${portalMode}-${portalMode === 'owner' ? ownerTab : tenantTab}`}
          className="mx-auto flex w-full max-w-6xl flex-1 animate-view-enter flex-col px-4 pt-6 lg:px-8 lg:pt-8 lg:pb-12"
        >
          {portalMode === 'tenant' && activeTenantLease && activeTenantUnit && (
            <div className="mb-6 flex items-center justify-between gap-4 lg:hidden">
              <span className="shrink-0 text-label text-subtext">Viewing as</span>
              <select
                aria-label="Switch demo tenant portal"
                value={activeTenantLease.tenant_token}
                onChange={(e) => handleOpenTenantPortal(e.target.value)}
                className={`${inputClass()} max-w-60`}
              >
                {tenantOptions}
              </select>
            </div>
          )}

          {portalMode === 'owner' ? (
            <>
              {ownerTab === 'overview' && (
                <OwnerOverview
                  db={db}
                  kpis={kpis}
                  onSelectUnit={(unit: PropertyUnit) => setSelectedUnitId(unit.unit_id)}
                  onOpenLogPayment={(leaseId) => setLogPaymentLeaseId(leaseId ?? null)}
                  onOpenGenerateNotice={(leaseId) => setNoticeModalState({leaseId})}
                  onQuickRunEngine={() => {
                    setOwnerTab('ledger');
                    handleRunRentEngine('2027-01-01');
                  }}
                  onOpenTenantPortal={handleOpenTenantPortal}
                />
              )}
              {ownerTab === 'ledger' && (
                <OwnerLedgerView
                  db={db}
                  lastEngineReport={lastEngineReport}
                  onOpenLogPayment={(leaseId) => setLogPaymentLeaseId(leaseId ?? null)}
                  onOpenGenerateNotice={(leaseId) => setNoticeModalState({leaseId})}
                  onPreviewNotice={(notice) => setNoticeModalState({readOnlyNotice: notice})}
                  onRunRentEngine={handleRunRentEngine}
                />
              )}
              {ownerTab === 'maintenance' && (
                <OwnerMaintenanceView
                  db={db}
                  onUpdateTicketStatus={handleUpdateTicketStatus}
                  onAddVendor={handleAddVendor}
                />
              )}
              {ownerTab === 'sheets' && (
                <OwnerSheetsAndFormsView
                  db={db}
                  darkMode={darkMode}
                  onToggleDarkMode={() => setDarkMode((d) => !d)}
                  onUpdateApplicationStatus={(appId, status) => {
                    setDb((prev) => ({
                      ...prev,
                      rental_applications: prev.rental_applications.map((a) =>
                        a.application_id === appId ? {...a, status} : a,
                      ),
                    }));
                    showToast(`Application ${status}.`);
                  }}
                  onAcknowledgeVacate={(vacateId) => {
                    setDb((prev) => ({
                      ...prev,
                      vacate_notices: prev.vacate_notices.map((v) =>
                        v.vacate_id === vacateId ? {...v, acknowledged: true} : v,
                      ),
                    }));
                    showToast('Notice to Vacate acknowledged.');
                  }}
                  onResetDatabase={() => {
                    setDb(createSeedDatabase());
                    setLastEngineReport(null);
                    setChatByLease({});
                    showToast('Demo data restored to the original 5 units.');
                  }}
                  onSyncFromGas={(remote) => {
                    setDb((prev) => ({
                      ...prev,
                      properties_units: remote.properties_units?.length
                        ? remote.properties_units
                        : prev.properties_units,
                      leases: remote.leases?.length ? remote.leases : prev.leases,
                      rent_ledger: remote.rent_ledger?.length
                        ? remote.rent_ledger
                        : prev.rent_ledger,
                      maintenance_tickets: remote.maintenance_tickets?.length
                        ? remote.maintenance_tickets
                        : prev.maintenance_tickets,
                      vendors: remote.vendors?.length ? remote.vendors : prev.vendors,
                      notices_log: remote.notices_log?.length
                        ? remote.notices_log
                        : prev.notices_log,
                    }));
                    showToast('Synced live Google Sheet data.');
                  }}
                />
              )}
            </>
          ) : activeTenantLease && activeTenantUnit ? (
            <>
              {tenantTab === 'home' && (
                <TenantHomeView
                  unit={activeTenantUnit}
                  lease={activeTenantLease}
                  ledger={db.rent_ledger}
                  onSubmitOnlinePayment={(amount) =>
                    handleLogLedgerEntry({
                      lease_id: activeTenantLease.lease_id,
                      date: '2026-12-28',
                      type: 'Payment',
                      amount,
                      payment_method: 'Online',
                      notes: 'Tenant Portal ACH payment',
                      receipt_url: `#rcpt-${Date.now()}`,
                    })
                  }
                  onGoToAIChat={() => setTenantTab('chat')}
                  onGoToForms={() => setTenantTab('forms')}
                />
              )}
              {tenantTab === 'chat' && (
                <TenantAIChatView
                  unit={activeTenantUnit}
                  lease={activeTenantLease}
                  vendors={db.vendors}
                  messages={chatByLease[activeTenantLease.lease_id] ?? []}
                  onAppendMessage={(msg) =>
                    setChatByLease((prev) => ({
                      ...prev,
                      [activeTenantLease.lease_id]: [
                        ...(prev[activeTenantLease.lease_id] ?? []),
                        msg,
                      ],
                    }))
                  }
                  onCreateTicket={handleCreateTicket}
                />
              )}
              {tenantTab === 'forms' && (
                <TenantFormsView
                  unit={activeTenantUnit}
                  lease={activeTenantLease}
                  vacantUnits={db.properties_units.filter((u) => u.status === 'Vacant')}
                  onSubmitInspection={handleSubmitInspection}
                  onSubmitVacate={handleSubmitVacate}
                  onSubmitApplication={handleSubmitApplication}
                />
              )}
            </>
          ) : null}
        </div>
      </main>

      <nav
        aria-label="Mobile bottom navigation"
        className="no-print fixed inset-x-0 bottom-0 z-30 flex h-(--nav-h) items-start border-t border-hairline bg-surface *:flex-1 lg:hidden"
      >
        {portalMode === 'owner'
          ? ownerNavItems.map(({key, label, icon: Icon, badge}) => (
              <button
                key={key}
                type="button"
                aria-current={ownerTab === key ? 'page' : undefined}
                onClick={() => setOwnerTab(key)}
                className={tabLink(ownerTab === key)}
              >
                <Icon className="size-6" strokeWidth={ownerTab === key ? 2.4 : 1.8} aria-hidden="true" />
                <span>{label}</span>
                {badge !== undefined && <span className="sr-only">({badge} open)</span>}
              </button>
            ))
          : tenantNavItems.map(({key, label, icon: Icon}) => (
              <button
                key={key}
                type="button"
                aria-current={tenantTab === key ? 'page' : undefined}
                onClick={() => setTenantTab(key)}
                className={tabLink(tenantTab === key)}
              >
                <Icon className="size-6" strokeWidth={tenantTab === key ? 2.4 : 1.8} aria-hidden="true" />
                <span>{label}</span>
              </button>
            ))}
      </nav>

      {/* Modals & Bottom Sheets */}
      {selectedUnit && (
        <UnitDetailSheet
          unit={selectedUnit}
          lease={selectedUnitLease}
          ledger={db.rent_ledger}
          onClose={() => setSelectedUnitId(null)}
          onOpenLogPayment={(leaseId) => {
            setSelectedUnitId(null);
            setLogPaymentLeaseId(leaseId);
          }}
          onOpenGenerateNotice={(leaseId) => {
            setSelectedUnitId(null);
            setNoticeModalState({leaseId});
          }}
          onToggleBlockPayments={handleToggleBlockPayments}
          onOpenTenantPortal={handleOpenTenantPortal}
        />
      )}

      {logPaymentLeaseId !== undefined && (
        <LogPaymentSheet
          units={db.properties_units}
          leases={db.leases}
          ledger={db.rent_ledger}
          initialLeaseId={logPaymentLeaseId ?? undefined}
          onClose={() => setLogPaymentLeaseId(undefined)}
          onSave={handleLogLedgerEntry}
        />
      )}

      {noticeModalState !== null && (
        <NoticePreviewModal
          units={db.properties_units}
          leases={db.leases}
          ledger={db.rent_ledger}
          initialLeaseId={noticeModalState.leaseId}
          readOnlyNotice={noticeModalState.readOnlyNotice ?? null}
          onClose={() => setNoticeModalState(null)}
          onLogNotice={handleLogNotice}
        />
      )}

      {/* Action Confirmation Toast */}
      {toast && (
        <div
          role="status"
          aria-live="polite"
          className="no-print fixed right-4 bottom-36 left-4 z-40 animate-stagger-in rounded-control border border-ink-raised bg-ink px-4 py-3 text-label font-medium text-on-ink sm:left-auto sm:max-w-sm lg:right-auto lg:bottom-6 lg:left-60"
        >
          {toast}
        </div>
      )}

      <PWAUpdatePrompt />
      <OfflineIndicator />
    </div>
  );
}
