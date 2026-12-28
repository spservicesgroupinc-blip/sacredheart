/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, {useEffect, useMemo, useState} from 'react';
import {
  MoveInspection,
  NoticeLogEntry,
  PropertyUnit,
  RentalApplication,
  RentEngineRunReport,
  RentLedgerEntry,
  TicketStatus,
  VacateNotice,
  Vendor,
} from './types/pm';
import {todayIso} from './lib/dates';
import {calculatePortfolioKPIs} from './lib/pmEngine';
import {OwnerTab, parseLaunchIntent, PortalMode, TenantTab} from './lib/pwaNavigation';
import {inputClass} from './components/ui/controls';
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

import {Automation, logout, type Portfolio, type Send} from './Portfolio';
const THEME_STORAGE_KEY = 'keystone_pm_theme_v1';

export default function App({p, send}: {p: Portfolio; send: Send}) {
  const db = p.db,
    chatByLease = p.chats;
  const renter = p.role !== 'owner';
  const [target, setTarget] = useState(new URLSearchParams(location.search).get('ticket') || '');
  const [darkMode, setDarkMode] = useState<boolean>(() => {
    try {
      return window.localStorage.getItem(THEME_STORAGE_KEY) === 'dark';
    } catch {
      return false;
    }
  });

  // Shortcuts choose a view only. The server session determines access.
  const [launchIntent] = useState(() => parseLaunchIntent(window.location.search));
  const [portalMode, setPortalMode] = useState<PortalMode>(renter ? 'tenant' : 'owner');
  const [activeTenantToken, setActiveTenantToken] = useState<string>(
    renter ? 'current' : db.leases[0]?.tenant_token || '',
  );
  const [ownerTab, setOwnerTab] = useState<OwnerTab>(launchIntent.ownerTab);
  const [tenantTab, setTenantTab] = useState<TenantTab>(
    renter && new URLSearchParams(location.search).get('tab') === 'chat'
      ? 'chat'
      : launchIntent.tenantTab,
  );

  // Modals / Bottom Sheets (drive background parallax scale when open)
  const [selectedUnitId, setSelectedUnitId] = useState<string | null>(null);
  const [logPaymentLeaseId, setLogPaymentLeaseId] = useState<string | null | undefined>(
    !renter && launchIntent.openLogPayment ? null : undefined,
  );
  const [noticeModalState, setNoticeModalState] = useState<{
    leaseId?: string;
    readOnlyNotice?: NoticeLogEntry | null;
  } | null>(null);

  const [lastEngineReport, setLastEngineReport] = useState<RentEngineRunReport | null>(null);
  const [toast, setToast] = useState<string | null>(null);
  const showToast = (msg: string) => {
    setToast(msg);
    window.setTimeout(() => {
      setToast((current) => (current === msg ? null : current));
    }, 3200);
  };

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
    const themeColor = '#141312'; // the top bar is ink in both appearances
    let dynamicMeta = document.querySelector('meta[name="theme-color"]:not([media])');
    if (!dynamicMeta) {
      dynamicMeta = document.createElement('meta');
      dynamicMeta.setAttribute('name', 'theme-color');
      document.head.appendChild(dynamicMeta);
    }
    dynamicMeta.setAttribute('content', themeColor);
  }, [darkMode]);

  const thisMonth = p.today.slice(0, 7);
  const kpis = useMemo(() => calculatePortfolioKPIs(db, thisMonth), [db, thisMonth]);

  const activeTenantLease = useMemo(() => {
    return db.leases.find((l) => l.tenant_token && l.tenant_token === activeTenantToken);
  }, [db.leases, activeTenantToken]);

  const activeTenantUnit = useMemo(() => {
    return db.properties_units.find((u) => u.unit_id === activeTenantLease?.unit_id);
  }, [db.properties_units, activeTenantLease]);

  const selectedUnit = useMemo(
    () => db.properties_units.find((u) => u.unit_id === selectedUnitId) ?? null,
    [db.properties_units, selectedUnitId],
  );

  const selectedUnitLease = useMemo(
    () => (selectedUnit ? (db.leases.find((l) => l.unit_id === selectedUnit.unit_id) ?? null) : null),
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
    window.scrollTo({top: 0, behavior: 'instant'});
  }, [portalMode, ownerTab, tenantTab]);

  // State mutations
  const action = async (type: string, fields: Record<string, unknown>, message = 'Saved') => {
    const ok = !!(await send(type, fields));
    if (ok) showToast(message);
    return ok;
  };
  const handleLogLedgerEntry = (data: Omit<RentLedgerEntry, 'entry_id'>) =>
    action('entry', {data, lease: data.lease_id}, 'Ledger updated');
  const handleToggleBlockPayments = (lease: string, blocked: boolean) =>
    action('block', {lease, blocked});
  const handleLogNotice = (data: Omit<NoticeLogEntry, 'notice_id'>) =>
    action('notice', {data, lease: data.lease_id}, 'Logged only. No email sent.');
  const handleRunRentEngine = async (date: string) => {
    const result = await send('preview', {date});
    if (result) setLastEngineReport(result.report);
  };
  const handleUpdateTicketStatus = (ticket: string, status: TicketStatus, vendor?: string) =>
    action('repair', {ticket, status, vendor}, 'Status recorded. No contractor contacted.');
  const handleAddVendor = (data: Omit<Vendor, 'vendor_id'>) => action('vendor', {data});
  const handleSubmitInspection = (data: Omit<MoveInspection, 'inspection_id' | 'submitted_at'>) =>
    action('inspection', {data, lease: activeTenantLease?.lease_id});
  const handleSubmitVacate = (data: Omit<VacateNotice, 'vacate_id' | 'submitted_at' | 'acknowledged'>) =>
    action('vacate', {data, lease: activeTenantLease?.lease_id});
  const handleSubmitApplication = (
    data: Omit<RentalApplication, 'application_id' | 'submitted_at' | 'status'>,
  ) => action('application', {data, lease: activeTenantLease?.lease_id});

  const handleOpenTenantPortal = (token: string) => {
    if (renter) return;
    setTarget('');
    setActiveTenantToken(token);
    setPortalMode('tenant');
    setTenantTab('home');
    const url = new URL(window.location.href);
    url.searchParams.delete('token');
    window.history.replaceState({}, '', url.toString());
  };

  const handleSwitchToOwner = () => {
    if (renter) {
      logout();
      return;
    }
    setPortalMode('owner');
    const url = new URL(window.location.href);
    url.searchParams.delete('token');
    window.history.replaceState({}, '', url.toString());
  };

  const ownerNavItems: {key: OwnerTab; label: string; badge?: number}[] = [
    {key: 'overview', label: 'Units'},
    {
      key: 'ledger',
      label: 'Ledger',
      badge: p.cases.filter((t) => !t.closed && t.category !== 'Repair').length || undefined,
    },
    {
      key: 'maintenance',
      label: 'Repairs',
      badge: kpis.openTicketsCount > 0 ? kpis.openTicketsCount : undefined,
    },
    {key: 'sheets', label: 'Records'},
  ];

  const tenantNavItems: {key: TenantTab; label: string}[] = [
    {key: 'home', label: 'Home'},
    {key: 'chat', label: 'Ask'},
    {key: 'forms', label: 'Forms'},
  ];

  const sideLink = (active: boolean) => 'rail-link' + (active ? ' current' : '');
  const tabLink = (active: boolean) => 'mobile-link' + (active ? ' current' : '');
  const quietLink = 'min-h-11 w-full text-left text-meta text-on-ink-muted hover:text-on-ink';
  const tenantOptions = db.leases.map((l) => {
    const u = db.properties_units.find((item) => item.unit_id === l.unit_id);
    return (
      <option key={l.lease_id} value={l.tenant_token}>
        {u?.unit_number} {l.tenant_name}
      </option>
    );
  });

  return (
    <div className="flex min-h-dvh flex-col bg-canvas text-body">
      <header className="on-ink no-print sticky top-0 z-30 bg-ink pt-safe text-on-ink md:hidden">
        <div className="flex min-h-16 flex-wrap items-center justify-between gap-2 px-4 py-2">
          <span className="wordmark">
            Sacred Heart <span>Apartments</span>
          </span>
          <div className="flex shrink-0 items-center gap-3">
            <button
              type="button"
              onClick={() => setDarkMode((d) => !d)}
              aria-label={darkMode ? 'Switch to light mode' : 'Switch to dark mode'}
              className="min-h-11 text-meta text-on-ink-muted"
            >
              {darkMode ? 'Light' : 'Dark'}
            </button>
            <button
              type="button"
              onClick={() =>
                portalMode === 'owner'
                  ? handleOpenTenantPortal(activeTenantLease?.tenant_token ?? 'MAYA-101K')
                  : handleSwitchToOwner()
              }
              className="min-h-11 text-meta font-semibold whitespace-nowrap"
            >
              {portalMode === 'owner' ? 'Tenant view' : renter ? 'Sign out' : 'Owner view'}
            </button>
          </div>
        </div>
      </header>

      <aside className="on-ink no-print rail fixed inset-y-0 left-0 z-20 hidden w-56 flex-col overflow-y-auto bg-ink py-6 text-on-ink md:flex">
        <p className="wordmark px-6">
          Sacred Heart <span>Apartments</span>
        </p>

        {portalMode === 'tenant' && !renter && (
          <div className="mt-6 px-6">
            <label htmlFor="desktop-tenant-switcher" className="mb-1 block text-label text-on-ink-muted">
              Viewing as
            </label>
            <select
              id="desktop-tenant-switcher"
              value={activeTenantLease?.tenant_token ?? ''}
              onChange={(e) => handleOpenTenantPortal(e.target.value)}
              className="min-h-12 w-full rounded-control border border-on-ink-muted bg-ink-raised px-2 text-label text-on-ink"
            >
              {tenantOptions}
            </select>
          </div>
        )}

        <nav aria-label="Primary navigation" className="mt-10 flex-1">
          <ul>
            {portalMode === 'owner'
              ? ownerNavItems.map(({key, label, badge}) => (
                  <li key={key}>
                    <button
                      type="button"
                      aria-current={ownerTab === key ? 'page' : undefined}
                      onClick={() => setOwnerTab(key)}
                      className={sideLink(ownerTab === key)}
                    >
                      {label}
                      {badge !== undefined && (
                        <span className="money">
                          {badge}
                          <span className="sr-only"> open</span>
                        </span>
                      )}
                    </button>
                  </li>
                ))
              : tenantNavItems.map(({key, label}) => (
                  <li key={key}>
                    <button
                      type="button"
                      aria-current={tenantTab === key ? 'page' : undefined}
                      onClick={() => setTenantTab(key)}
                      className={sideLink(tenantTab === key)}
                    >
                      {label}
                    </button>
                  </li>
                ))}
          </ul>
        </nav>

        <div className="rail-foot mt-8 px-6">
          {portalMode === 'owner' ? (
            <button
              type="button"
              onClick={() => handleOpenTenantPortal(activeTenantLease?.tenant_token ?? 'MAYA-101K')}
              className={quietLink}
            >
              Tenant view
            </button>
          ) : (
            <button type="button" onClick={handleSwitchToOwner} className={quietLink}>
              {renter ? 'Sign out' : 'Owner view'}
            </button>
          )}
          <button type="button" onClick={() => setDarkMode((d) => !d)} className={quietLink}>
            {darkMode ? 'Light appearance' : 'Dark appearance'}
          </button>
          <PWAInstallButton fullWidth />
          {p.live && !renter && (
            <button className={quietLink} onClick={logout}>
              Sign out
            </button>
          )}
          {!p.live && (
            <p className="demo-info">
              Local demo
              <br />
              Data resets on restart. Email and payments are off.
            </p>
          )}
        </div>
      </aside>

      <main
        className={`flex min-w-0 flex-1 origin-top flex-col pb-(--nav-h) md:pb-0 md:pl-[var(--rail)] ${
          hasOpenSheet ? 'parallax-backdrop-active' : 'parallax-backdrop-idle'
        }`}
      >
        <div
          key={`${portalMode}-${portalMode === 'owner' ? ownerTab : tenantTab}`}
          className="mx-auto flex w-full max-w-7xl flex-1 animate-view-enter flex-col page-space px-4 pt-6 md:pb-12"
        >
          {!p.live && (
            <p className="mb-3 text-meta text-subtext md:hidden">
              Local demo. Email and payments are off.
            </p>
          )}
          {p.live && !renter && (
            <div className="mb-3 flex items-center justify-between text-meta text-subtext md:hidden">
              <span>{portalMode === 'tenant' ? 'Read-only tenant preview' : 'Owner account'}</span>
              <button onClick={logout} className="underline">
                Sign out
              </button>
            </div>
          )}
          {p.live && !renter && portalMode === 'tenant' && (
            <p className="mb-4 hidden text-meta text-subtext md:block">Read-only tenant preview</p>
          )}
          {portalMode === 'tenant' && !renter && activeTenantLease && activeTenantUnit && (
            <div className="mb-6 flex items-center justify-between gap-4 md:hidden">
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
                  today={p.today}
                  onOpenRepairs={() => setOwnerTab('maintenance')}
                  db={db}
                  kpis={kpis}
                  onSelectUnit={(unit: PropertyUnit) => setSelectedUnitId(unit.unit_id)}
                  onOpenLogPayment={(leaseId) => setLogPaymentLeaseId(leaseId ?? null)}
                  onOpenGenerateNotice={(leaseId) => setNoticeModalState({leaseId})}
                  onQuickRunEngine={() => {
                    setOwnerTab('ledger');
                    handleRunRentEngine(todayIso());
                  }}
                />
              )}
              {ownerTab === 'ledger' && (
                <OwnerLedgerView
                  automation={<Automation p={p} send={send} />}
                  lead={p.lead}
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
                  gasUrl={p.sheetUrl || ''}
                  live={p.live}
                  db={db}
                  darkMode={darkMode}
                  onToggleDarkMode={() => setDarkMode((d) => !d)}
                  onUpdateApplicationStatus={(ref, status) => action('applicationStatus', {ref, status})}
                  onAcknowledgeVacate={(ref) => action('ackVacate', {ref})}
                  onResetDatabase={
                    p.live
                      ? undefined
                      : () => {
                          void action('reset', {});
                        }
                  }
                  onSyncFromGas={() => showToast('Read-only connection verified.')}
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
                  online={p.online && renter}
                  onSubmitOnlinePayment={async () => {
                    const data = await send('checkout', {});
                    if (data?.url) location.assign(data.url);
                  }}
                  onGoToAIChat={() => setTenantTab('chat')}
                  onGoToForms={() => setTenantTab('forms')}
                />
              )}
              {tenantTab === 'chat' && (
                <div>
                  {p.cases.some((c) => c.lease === activeTenantLease.lease_id) && (
                    <label className="mb-4 block max-w-lg">
                      Request
                      <select
                        className={inputClass()}
                        value={target}
                        onChange={(e) => setTarget(e.target.value)}
                      >
                        <option value="">New question or request</option>
                        {p.cases
                          .filter((c) => c.lease === activeTenantLease.lease_id)
                          .map((c) => (
                            <option key={c.id} value={c.id}>
                              {c.status} — {c.subject.slice(0, 45)}
                            </option>
                          ))}
                      </select>
                    </label>
                  )}
                  <TenantAIChatView
                    key={activeTenantLease.lease_id}
                    unit={activeTenantUnit}
                    lease={activeTenantLease}
                    messages={chatByLease[activeTenantLease.lease_id] ?? []}
                    onSend={async (text, photo) =>
                      !!(await send('chat', {
                        text,
                        photo,
                        lease: activeTenantLease.lease_id,
                        ticket: target,
                      }))
                    }
                  />
                </div>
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
        className="no-print fixed inset-x-0 bottom-0 z-30 on-ink flex h-(--nav-h) items-start bg-ink *:flex-1 md:hidden"
      >
        {portalMode === 'owner'
          ? ownerNavItems.map(({key, label, badge}) => (
              <button
                key={key}
                type="button"
                aria-current={ownerTab === key ? 'page' : undefined}
                onClick={() => setOwnerTab(key)}
                className={tabLink(ownerTab === key)}
              >
                <span>{label}</span>
                {badge !== undefined && <span className="sr-only">({badge} open)</span>}
              </button>
            ))
          : tenantNavItems.map(({key, label}) => (
              <button
                key={key}
                type="button"
                aria-current={tenantTab === key ? 'page' : undefined}
                onClick={() => setTenantTab(key)}
                className={tabLink(tenantTab === key)}
              >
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
          className="no-print fixed right-4 bottom-36 left-4 z-40 animate-stagger-in rounded-control border border-ink-raised bg-ink px-4 py-3 text-label font-medium text-on-ink sm:left-auto sm:max-w-sm md:right-auto md:bottom-6 md:left-60"
        >
          {toast}
        </div>
      )}

      <PWAUpdatePrompt />
      <OfflineIndicator />
    </div>
  );
}
