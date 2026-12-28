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
    const themeColor = darkMode ? '#0A0F1D' : '#F8FAFC';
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
    showToast(`Logged ${entry.type} of $${entry.amount.toLocaleString()} to Rent_Ledger.`);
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
    showToast(`${notice.notice_type} PDF logged to Notices_Log.`);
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
        ? `Ticket ${ticketId} approved & dispatched to vendor.`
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
    showToast(`Added ${vendor.name} (${vendor.trade}) to Vendors.`);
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
    showToast('Notice to Vacate logged for management review.');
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

  return (
    <div className="min-h-screen bg-[#F8FAFC] dark:bg-[#0A0F1D] text-[#0F172A] dark:text-[#E2E8F0]">
      {/* App Shell Wrapper */}
      <div className="min-h-screen flex flex-col lg:flex-row">
        {/* Desktop Sidebar Navigation (256px) */}
        <aside className="hidden lg:flex lg:flex-col lg:w-64 lg:fixed lg:inset-y-0 border-r border-slate-200 dark:border-[#2B3952] bg-white dark:bg-[#121A2C] px-4 py-5 z-30 no-print">
          <div className="flex items-center gap-2.5 px-2">
            <div className="w-9 h-9 rounded-[10px] bg-[#0F766E] dark:bg-[#14B8A6] text-white dark:text-slate-950 flex items-center justify-center shrink-0">
              <KeyRound className="w-5 h-5" />
            </div>
            <span className="text-lg font-bold tracking-tight text-slate-900 dark:text-slate-50 whitespace-nowrap">
              Keystone PM
            </span>
          </div>

          {/* Portal Switcher (Owner vs Passwordless Tenant View) */}
          <div className="mt-6 p-1 rounded-[10px] bg-slate-100 dark:bg-[#1E293B] grid grid-cols-2 gap-1">
            <button
              type="button"
              onClick={handleSwitchToOwner}
              className={`min-h-[40px] rounded-[8px] text-xs font-semibold whitespace-nowrap spring-transition ${
                portalMode === 'owner'
                  ? 'bg-white dark:bg-[#0F172A] text-slate-900 dark:text-slate-50 shadow-xs'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
              }`}
            >
              Owner View
            </button>
            <button
              type="button"
              onClick={() => handleOpenTenantPortal(activeTenantLease?.tenant_token ?? 'MAYA-101K')}
              className={`min-h-[40px] rounded-[8px] text-xs font-semibold whitespace-nowrap spring-transition ${
                portalMode === 'tenant'
                  ? 'bg-white dark:bg-[#0F172A] text-slate-900 dark:text-slate-50 shadow-xs'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
              }`}
            >
              Tenant Portal
            </button>
          </div>

          {portalMode === 'tenant' && (
            <div className="mt-3 px-1">
              <label
                htmlFor="desktop-tenant-switcher"
                className="block text-[11px] font-medium text-slate-500 dark:text-slate-400 mb-1"
              >
                Active Magic Link
              </label>
              <select
                id="desktop-tenant-switcher"
                value={activeTenantLease?.tenant_token ?? ''}
                onChange={(e) => handleOpenTenantPortal(e.target.value)}
                className="w-full min-h-[40px] rounded-[10px] border border-slate-200 dark:border-[#2B3952] bg-slate-50 dark:bg-[#1E293B] px-2.5 text-xs text-slate-900 dark:text-slate-100"
              >
                {db.leases.map((l) => {
                  const u = db.properties_units.find((item) => item.unit_id === l.unit_id);
                  return (
                    <option key={l.lease_id} value={l.tenant_token}>
                      Unit {u?.unit_number} — {l.tenant_name}
                    </option>
                  );
                })}
              </select>
            </div>
          )}

          {/* Primary Navigation Links */}
          <nav aria-label="Primary navigation" className="mt-6 flex-1 space-y-1">
            {portalMode === 'owner'
              ? ownerNavItems.map(({key, label, icon: Icon, badge}) => {
                  const active = ownerTab === key;
                  return (
                    <button
                      key={key}
                      type="button"
                      onClick={() => setOwnerTab(key)}
                      className={`w-full min-h-[44px] px-3 rounded-[10px] text-sm font-medium flex items-center justify-between spring-transition ${
                        active
                          ? 'bg-teal-50 dark:bg-teal-500/15 text-[#0F766E] dark:text-[#2DD4BF] font-semibold'
                          : 'text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800/70 hover:text-slate-900 dark:hover:text-slate-100'
                      }`}
                    >
                      <span className="inline-flex items-center gap-3">
                        <Icon className="w-4 h-4 shrink-0" />
                        <span>{label}</span>
                      </span>
                      {badge !== undefined && (
                        <span className="font-mono-num text-xs font-semibold">{badge}</span>
                      )}
                    </button>
                  );
                })
              : tenantNavItems.map(({key, label, icon: Icon}) => {
                  const active = tenantTab === key;
                  return (
                    <button
                      key={key}
                      type="button"
                      onClick={() => setTenantTab(key)}
                      className={`w-full min-h-[44px] px-3 rounded-[10px] text-sm font-medium flex items-center gap-3 spring-transition ${
                        active
                          ? 'bg-teal-50 dark:bg-teal-500/15 text-[#0F766E] dark:text-[#2DD4BF] font-semibold'
                          : 'text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800/70 hover:text-slate-900 dark:hover:text-slate-100'
                      }`}
                    >
                      <Icon className="w-4 h-4 shrink-0" />
                      <span>{label}</span>
                    </button>
                  );
                })}
          </nav>

          {/* Sidebar Bottom Controls */}
          <div className="pt-4 border-t border-slate-200 dark:border-[#2B3952] space-y-2.5">
            <PWAInstallButton fullWidth />
            <button
              type="button"
              onClick={() => setDarkMode((d) => !d)}
              className="w-full min-h-[44px] px-3 rounded-[10px] border border-slate-200 dark:border-[#2B3952] text-xs font-medium text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800 flex items-center justify-between spring-transition"
            >
              <span>{darkMode ? 'Light Appearance' : 'Dark Appearance'}</span>
              {darkMode ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
            </button>
          </div>
        </aside>

        {/* Mobile Compact Sticky Top Bar with iOS notch safe-area & direct install trigger */}
        <header className="lg:hidden sticky top-0 z-30 pt-safe bg-white/95 dark:bg-[#121A2C]/95 backdrop-blur-md border-b border-slate-200 dark:border-[#2B3952] no-print">
          <div className="h-[52px] px-4 flex items-center justify-between gap-2">
            <div className="flex items-center gap-2 min-w-0">
              <div className="w-7 h-7 rounded-[8px] bg-[#0F766E] dark:bg-[#14B8A6] text-white dark:text-slate-950 flex items-center justify-center shrink-0">
                <KeyRound className="w-4 h-4" />
              </div>
              <span className="text-base font-bold tracking-tight text-slate-900 dark:text-slate-50 truncate">
                Keystone PM
              </span>
            </div>

            <div className="flex items-center gap-1 shrink-0">
              <PWAInstallButton iconOnly />
              <button
                type="button"
                onClick={() =>
                  portalMode === 'owner'
                    ? handleOpenTenantPortal(activeTenantLease?.tenant_token ?? 'MAYA-101K')
                    : handleSwitchToOwner()
                }
                className="min-h-[40px] px-3 rounded-[10px] border border-slate-200 dark:border-[#2B3952] text-xs font-semibold text-slate-800 dark:text-slate-100 whitespace-nowrap active:scale-[0.97] spring-transition"
              >
                {portalMode === 'owner' ? 'Tenant View' : 'Owner View'}
              </button>
              <button
                type="button"
                onClick={() => setDarkMode((d) => !d)}
                aria-label={darkMode ? 'Switch to light mode' : 'Switch to dark mode'}
                className="min-w-[44px] min-h-[44px] rounded-[10px] flex items-center justify-center text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 spring-transition"
              >
                {darkMode ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
              </button>
            </div>
          </div>
        </header>

        {/* Main Content Viewport */}
        <main
          className={`flex-1 lg:pl-64 pb-24 lg:pb-12 origin-top ${
            hasOpenSheet ? 'parallax-backdrop-active' : 'parallax-backdrop-idle'
          }`}
        >
          <div
            key={`${portalMode}-${portalMode === 'owner' ? ownerTab : tenantTab}`}
            className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 py-6 lg:py-8 animate-view-enter"
          >
            {portalMode === 'tenant' && activeTenantLease && activeTenantUnit && (
              <div className="lg:hidden mb-4 flex items-center justify-between gap-2 text-xs text-slate-500 dark:text-slate-400">
                <span>Resident Portal</span>
                <select
                  aria-label="Switch demo tenant portal"
                  value={activeTenantLease.tenant_token}
                  onChange={(e) => handleOpenTenantPortal(e.target.value)}
                  className="min-h-[38px] rounded-[8px] border border-slate-200 dark:border-[#2B3952] bg-white dark:bg-[#1E293B] px-2.5 text-xs font-medium text-slate-800 dark:text-slate-100"
                >
                  {db.leases.map((l) => {
                    const u = db.properties_units.find((item) => item.unit_id === l.unit_id);
                    return (
                      <option key={l.lease_id} value={l.tenant_token}>
                        Unit {u?.unit_number} — {l.tenant_name}
                      </option>
                    );
                  })}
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
                      showToast('Demo PM_Database restored to initial 5-unit portfolio.');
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

        {/* Mobile Fixed Bottom Thumb Zone Navigation (60px — aggregate sticky <= 14% of 844px viewport) */}
        <nav
          aria-label="Mobile bottom navigation"
          className="lg:hidden fixed bottom-0 inset-x-0 z-40 bg-white/95 dark:bg-[#121A2C]/95 backdrop-blur-md border-t border-slate-200 dark:border-[#2B3952] pb-safe no-print"
        >
          <div
            className={`grid ${
              portalMode === 'owner' ? 'grid-cols-4' : 'grid-cols-3'
            } h-[60px] items-center`}
          >
            {portalMode === 'owner'
              ? ownerNavItems.map(({key, label, icon: Icon, badge}) => {
                  const active = ownerTab === key;
                  return (
                    <button
                      key={key}
                      type="button"
                      onClick={() => setOwnerTab(key)}
                      className={`min-h-[48px] flex flex-col items-center justify-center gap-0.5 relative spring-transition ${
                        active
                          ? 'text-[#0F766E] dark:text-[#2DD4BF]'
                          : 'text-slate-500 dark:text-slate-400'
                      }`}
                    >
                      <Icon className="w-5 h-5" strokeWidth={active ? 2.4 : 1.8} />
                      <span className="text-[11px] font-medium leading-none">{label}</span>
                      {badge !== undefined && (
                        <span className="sr-only">({badge} open)</span>
                      )}
                    </button>
                  );
                })
              : tenantNavItems.map(({key, label, icon: Icon}) => {
                  const active = tenantTab === key;
                  return (
                    <button
                      key={key}
                      type="button"
                      onClick={() => setTenantTab(key)}
                      className={`min-h-[48px] flex flex-col items-center justify-center gap-0.5 spring-transition ${
                        active
                          ? 'text-[#0F766E] dark:text-[#2DD4BF]'
                          : 'text-slate-500 dark:text-slate-400'
                      }`}
                    >
                      <Icon className="w-5 h-5" strokeWidth={active ? 2.4 : 1.8} />
                      <span className="text-[11px] font-medium leading-none">{label}</span>
                    </button>
                  );
                })}
          </div>
        </nav>
      </div>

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
          className="fixed bottom-20 lg:bottom-6 right-4 z-50 max-w-sm rounded-[10px] bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-950 px-4 py-3 text-sm font-medium shadow-lg animate-stagger-in no-print"
        >
          {toast}
        </div>
      )}

      <PWAUpdatePrompt />
      <OfflineIndicator />
    </div>
  );
}
