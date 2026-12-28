/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, {lazy, Suspense, useEffect, useRef, useState} from 'react';
import {LogPaymentSheet} from './components/modals/LogPaymentSheet';
import {UnitDetailSheet} from './components/modals/UnitDetailSheet';
import {OfflineIndicator} from './components/OfflineIndicator';
import {OwnerRent} from './components/owner/OwnerRent';
import {isWaiting, OwnerRepairs} from './components/owner/OwnerRepairs';
import {OwnerUnits} from './components/owner/OwnerUnits';
import {PWAInstallButton} from './components/PWAInstallButton';
import {PWAUpdatePrompt} from './components/PWAUpdatePrompt';
import {DemoPayment} from './components/tenant/DemoPayment';
import {IssueThread} from './components/tenant/issues/IssueThread';
import {clearReportDraft, ReportIssue} from './components/tenant/issues/ReportIssue';
import {TenantAlerts} from './components/tenant/TenantAlerts';
import {TenantHome} from './components/tenant/TenantHome';
import {type Outgoing, useOutbox} from './hooks/useOutbox';
import {calculateLeaseBalance} from './lib/pmEngine';
import {leaseFor} from './lib/rent';
import {type OwnerTab, ownerTabs, parseLaunchIntent, type TenantTab, tenantTabs} from './lib/pwaNavigation';
import {logout, type Portfolio, type Send} from './Portfolio';

const HiddenOwnerScreen = lazy(() =>
  import('./hidden/HiddenScreens').then((m) => ({default: m.HiddenOwnerScreen})),
);
const HiddenTenantScreen = lazy(() =>
  import('./hidden/HiddenScreens').then((m) => ({default: m.HiddenTenantScreen})),
);
const THEME_STORAGE_KEY = 'keystone_pm_theme_v1';

interface AppProps {
  p: Portfolio;
  send: Send;
  /** Demo only: look at the app as one tenant, or go back to the landlord. */
  switchView: (lease?: string) => Promise<void>;
  key?: React.Key;
}

export default function App({p, send, switchView}: AppProps) {
  const {db} = p;
  const tenant = p.role !== 'owner';
  const [launch] = useState(() => {
    clearReportDraft();
    return parseLaunchIntent(window.location.search);
  });
  // Back from Stripe. Counts online payments, so the note leaves when the new one arrives.
  const online = db.rent_ledger.filter((e) => e.payment_method === 'Online' && e.type === 'Payment').length;
  const [returned] = useState(() =>
    new URLSearchParams(location.search).get('checkout') === 'processing' ? online : -1,
  );
  useEffect(() => {
    // Read once. A reload should not repeat it.
    if (location.search) history.replaceState({}, '', location.pathname);
  }, []);
  const [ownerTab, setOwnerTab] = useState<OwnerTab>(launch.recordPayment ? 'rent' : launch.ownerTab);
  const [tenantTab, setTenantTab] = useState<TenantTab>(launch.tenantTab);
  const [darkMode, setDarkMode] = useState(() => {
    try {
      return window.localStorage.getItem(THEME_STORAGE_KEY) === 'dark';
    } catch {
      return false;
    }
  });

  // Landlord
  const [open, setOpen] = useState<{unit: string; lease?: string} | null>(null);
  const [recording, setRecording] = useState<{lease?: string} | null>(
    !tenant && launch.recordPayment ? {} : null,
  );
  // Tenant
  const [paying, setPaying] = useState(false);
  const [issueId, setIssueId] = useState(tenant ? launch.ticket : '');
  /** Stays the same while a new report is saved, so the conversation does not reload. */
  const [threadKey, setThreadKey] = useState(launch.ticket);
  const [unsent, setUnsent] = useState<Outgoing[]>([]);
  const threadRef = useRef('');
  threadRef.current = threadKey;
  const openIssue = (id: string) => {
    setThreadKey(id);
    setIssueId(id);
  };
  const newReport = unsent.find((o) => o.ref === threadKey);
  const outbox = useOutbox(send);

  const [toast, setToast] = useState('');
  useEffect(() => {
    if (!toast) return;
    const timer = window.setTimeout(() => setToast(''), 4000);
    return () => window.clearTimeout(timer);
  }, [toast]);

  useEffect(() => {
    document.documentElement.classList.toggle('dark', darkMode);
    try {
      window.localStorage.setItem(THEME_STORAGE_KEY, darkMode ? 'dark' : 'light');
    } catch {
      // Private browsing: the choice lasts until the page closes.
    }
    let meta = document.querySelector('meta[name="theme-color"]:not([media])');
    if (!meta) {
      meta = document.createElement('meta');
      meta.setAttribute('name', 'theme-color');
      document.head.appendChild(meta);
    }
    meta.setAttribute('content', '#141312'); // the top bar is ink in both appearances
  }, [darkMode]);

  const sheetOpen = !!open || !!recording;
  useEffect(() => {
    if (!sheetOpen) return;
    const before = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.body.style.overflow = before;
    };
  }, [sheetOpen]);

  const issue = p.issues.find((i) => i.id === issueId);
  const inThread = tenant && tenantTab === 'report' && !!(issue || newReport);
  const screen = tenant
    ? `${tenantTab}${paying ? '-pay' : ''}${inThread ? '-thread' : ''}`
    : ownerTab;
  const firstScreen = useRef(true);
  useEffect(() => {
    window.scrollTo({top: 0, behavior: 'instant'});
    // The button that was pressed is gone: start keyboard and screen reader users at the new title.
    if (!firstScreen.current && document.activeElement === document.body) {
      const title = document.querySelector<HTMLElement>('main h1');
      title?.setAttribute('tabindex', '-1');
      title?.focus({preventScroll: true});
    }
    firstScreen.current = false;
  }, [screen]);

  const act = async (type: string, fields: Record<string, unknown>, message: string) => {
    const ok = !!(await send(type, fields));
    if (ok) setToast(message);
    return ok;
  };

  const lease = db.leases[0];
  const unit = db.properties_units.find((u) => u.unit_id === lease?.unit_id);
  const balance = lease ? calculateLeaseBalance(lease.lease_id, db.rent_ledger) : 0;

  const sendReport = async (item: Outgoing) => {
    const others = (all: Outgoing[]) => all.filter((o) => o.ref !== item.ref);
    setThreadKey(item.ref);
    setIssueId('');
    clearReportDraft();
    setUnsent((all) => [...others(all), {...item, status: 'sending'}]);
    const {ref, text, photos} = item;
    const saved = await send('report', {ref, text, photos, lease: lease.lease_id});
    if (!saved) {
      setUnsent((all) => [...others(all), {...item, status: 'failed'}]);
      return;
    }
    // Follow it only if the tenant is still looking at it.
    if (threadRef.current === ref) setIssueId(saved.ticket);
    setUnsent(others);
  };
  const leaveThread = () => {
    setThreadKey('');
    setIssueId('');
  };
  const goTenant = (tab: TenantTab) => {
    setPaying(false);
    leaveThread();
    setTenantTab(tab);
  };

  const emergencies = tenant ? 0 : db.maintenance_tickets.filter((t) => isWaiting(t, p.cases)).length;
  const questions = p.lateFees?.filter((q) => !q.added) ?? [];
  const openRepairs = db.maintenance_tickets.filter((t) => t.status !== 'Resolved').length;
  const badges: Partial<Record<OwnerTab, number>> = {rent: questions.length, repairs: openRepairs};
  const nav: {key: string; label: string; on: boolean; go: () => void; badge?: number}[] = tenant
    ? tenantTabs.map((t) => ({...t, go: () => goTenant(t.key)}))
    : ownerTabs.map((t) => ({...t, go: () => setOwnerTab(t.key), badge: badges[t.key] || undefined}));
  const current = tenant ? tenantTab : ownerTab;
  const items = nav.filter((t) => t.on);

  const selected = db.properties_units.find((u) => u.unit_id === open?.unit);
  const selectedLease = !selected
    ? undefined
    : open?.lease
      ? db.leases.find((l) => l.lease_id === open.lease)
      : selected.status === 'Vacant'
        ? undefined
        : leaseFor(db.leases, selected.unit_id, p.today);
  const seeAs = (id?: string) => {
    const pickLease =
      id ?? (db.leases.find((l) => calculateLeaseBalance(l.lease_id, db.rent_ledger) > 0) ?? db.leases[0])?.lease_id;
    if (pickLease) void switchView(pickLease);
  };
  const viewLabel = p.live ? 'Sign out' : tenant ? 'Landlord view' : 'Tenant view';
  const changeView = () => (p.live ? logout() : tenant ? void switchView() : seeAs());
  const quietLink = 'min-h-11 w-full text-left text-meta text-on-ink-muted hover:text-on-ink';

  return (
    <div className={`flex min-h-dvh flex-col bg-canvas text-body ${inThread ? 'chat-shell' : ''}`}>
      <header className="top-bar on-ink no-print sticky top-0 z-30 bg-ink pt-safe text-on-ink md:hidden">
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
            <button type="button" onClick={changeView} className="min-h-11 text-meta font-semibold whitespace-nowrap">
              {viewLabel}
            </button>
          </div>
        </div>
      </header>

      <aside className="on-ink no-print rail fixed inset-y-0 left-0 z-20 hidden w-56 flex-col overflow-y-auto bg-ink py-6 text-on-ink md:flex">
        <p className="wordmark px-6">
          Sacred Heart <span>Apartments</span>
        </p>
        <nav aria-label="Main menu" className="mt-10 flex-1">
          <ul>
            {items.map(({key, label, go, badge}) => (
              <li key={key}>
                <button
                  type="button"
                  aria-current={current === key ? 'page' : undefined}
                  onClick={go}
                  className={'rail-link' + (current === key ? ' current' : '')}
                >
                  {label}
                  {badge && (
                    <span className="money">
                      {badge}
                      <span className="sr-only"> waiting</span>
                    </span>
                  )}
                </button>
              </li>
            ))}
          </ul>
        </nav>
        <div className="rail-foot mt-8 px-6">
          <button type="button" onClick={changeView} className={quietLink}>
            {viewLabel}
          </button>
          <button type="button" onClick={() => setDarkMode((d) => !d)} className={quietLink}>
            {darkMode ? 'Light mode' : 'Dark mode'}
          </button>
          <PWAInstallButton fullWidth />
          {!p.live && <p className="demo-info">Demo with sample tenants. No real email or payments.</p>}
        </div>
      </aside>

      <PWAUpdatePrompt />
      {tenant && !inThread && [...unsent, ...outbox.items].some((o) => o.status === 'failed') && (
        <div role="alert" className="flex items-center justify-between gap-4 bg-emergency px-4 py-2 text-label text-on-emergency md:ml-(--rail)">
          Your report was not sent.
          <button
            type="button"
            className="min-h-11 shrink-0 font-semibold underline underline-offset-4"
            onClick={() => {
              const missed = unsent.find((o) => o.status === 'failed');
              const reply = outbox.items.find((o) => o.status === 'failed');
              setPaying(false);
              setTenantTab('report');
              if (missed) setThreadKey(missed.ref);
              else if (reply?.ticket) openIssue(reply.ticket);
            }}
          >
            Open it
          </button>
        </div>
      )}

      <main
        className={`flex min-h-0 min-w-0 flex-1 origin-top flex-col pb-(--nav-h) md:pb-0 md:pl-[var(--rail)] ${
          sheetOpen ? 'parallax-backdrop-active' : 'parallax-backdrop-idle'
        }`}
      >
        <div
          key={screen}
          className={`mx-auto flex w-full flex-1 animate-view-enter flex-col ${
            inThread ? 'min-h-0' : 'max-w-7xl page-space px-4 pt-6 md:pb-12'
          }`}
        >
          {!tenant && ownerTab === 'rent' && (
            <OwnerRent
              db={db}
              today={p.today}
              questions={questions}
              emergencies={emergencies}
              mail={p.mail}
              onRecord={(id) => setRecording({lease: id})}
              onAddLateFee={(key) => act('lateFee', {key}, 'Late fee added. The tenant has an alert.')}
              onSelect={(unit, lease) => setOpen({unit, lease})}
              onOpenRepairs={() => setOwnerTab('repairs')}
            />
          )}
          {!tenant && ownerTab === 'repairs' && (
            <OwnerRepairs
              db={db}
              cases={p.cases}
              onStatus={(ticket, status) =>
                act(
                  'repair',
                  {ticket, status},
                  `Marked ${status === 'Resolved' ? 'fixed' : 'scheduled'}. The tenant has an alert.`,
                )
              }
              onAcknowledge={(ticket) =>
                act(
                  'ack',
                  {ticket},
                  p.mail.some((m) => m.kind === 'Backup' && m.ticket === ticket && ['Accepted', 'Delivered'].includes(m.status))
                    ? 'Noted. The backup contact was already alerted.'
                    : 'Noted. You’ve answered this emergency.',
                )
              }
            />
          )}
          {!tenant && ownerTab === 'units' && (
            <OwnerUnits db={db} today={p.today} onSelectUnit={(u) => setOpen({unit: u.unit_id})} />
          )}
          {!tenant && ['ledger', 'contractors', 'records'].includes(ownerTab) && (
            <Suspense fallback={<p role="status">Opening…</p>}>
              <HiddenOwnerScreen
                tab={ownerTab}
                p={p}
                send={send}
                darkMode={darkMode}
                onToggleDarkMode={() => setDarkMode((d) => !d)}
                onRecord={(id) => setRecording({lease: id})}
              />
            </Suspense>
          )}

          {tenant && lease && unit && (
            <>
              {tenantTab === 'home' &&
                (paying ? (
                  <DemoPayment
                    unit={unit}
                    balance={balance}
                    onPay={async (cents) => {
                      const saved = await send('demoPay', {cents, lease: lease.lease_id});
                      return (
                        (saved as Portfolio | null)?.db.rent_ledger.find((e) => e.entry_id === saved.entry) ?? null
                      );
                    }}
                    onDone={() => setPaying(false)}
                  />
                ) : (
                  <TenantHome
                    unit={unit}
                    lease={lease}
                    ledger={db.rent_ledger}
                    today={p.today}
                    canPay={!p.live || p.online}
                    processing={returned >= 0 && online === returned}
                    onPay={async () => {
                      if (!p.live) {
                        setPaying(true);
                        return;
                      }
                      const checkout = await send('checkout', {});
                      if (checkout?.url) location.assign(checkout.url);
                    }}
                  />
                ))}
              {tenantTab === 'report' &&
                (inThread ? (
                  <IssueThread
                    key={threadKey}
                    issue={newReport ? undefined : issue}
                    outbox={newReport ? [newReport] : outbox.items.filter((o) => o.ticket === issueId)}
                    onSend={(text, photo) =>
                      outbox.send({lease: lease.lease_id, text, photos: photo ? [photo] : [], ticket: issueId})
                    }
                    onRetry={(item) => (newReport ? void sendReport(item) : outbox.retry(item))}
                    onDiscard={(item) => {
                      if (!newReport) return outbox.discard(item.ref);
                      setUnsent((all) => all.filter((o) => o.ref !== item.ref));
                      leaveThread();
                    }}
                    onBack={leaveThread}
                  />
                ) : (
                  <ReportIssue
                    issues={p.issues}
                    unsent={unsent}
                    onOpen={(id) => (unsent.some((o) => o.ref === id) ? setThreadKey(id) : openIssue(id))}
                    onSend={(text, photos) =>
                      void sendReport({
                        ref: crypto.randomUUID(),
                        lease: lease.lease_id,
                        text,
                        photos,
                        timestamp: new Date().toISOString(),
                        status: 'sending',
                      })
                    }
                  />
                ))}
              {tenantTab === 'alerts' && (
                <TenantAlerts
                  alerts={p.alerts}
                  onOpenIssue={(id) => {
                    openIssue(id);
                    setTenantTab('report');
                  }}
                />
              )}
              {(tenantTab === 'chat' || tenantTab === 'forms') && (
                <Suspense fallback={<p role="status">Opening…</p>}>
                  <HiddenTenantScreen tab={tenantTab} p={p} send={send} />
                </Suspense>
              )}
            </>
          )}
        </div>
      </main>

      <nav
        aria-label="Main menu"
        className="tab-bar no-print fixed inset-x-0 bottom-0 z-30 on-ink flex h-(--nav-h) items-start bg-ink *:flex-1 md:hidden"
      >
        {items.map(({key, label, go, badge}) => (
          <button
            key={key}
            type="button"
            aria-current={current === key ? 'page' : undefined}
            onClick={go}
            className={'mobile-link' + (current === key ? ' current' : '')}
          >
            {label}
            {badge && (
              <span className="money">
                {' '}
                ({badge}
                <span className="sr-only"> waiting</span>)
              </span>
            )}
          </button>
        ))}
      </nav>

      {selected && (
        <UnitDetailSheet
          unit={selected}
          lease={selectedLease ?? null}
          ledger={db.rent_ledger}
          onClose={() => setOpen(null)}
          onOpenLogPayment={(id) => {
            setOpen(null);
            setRecording({lease: id});
          }}
          onToggleBlockPayments={(id, blocked) => void act('block', {lease: id, blocked}, 'Saved')}
          onOpenTenantView={p.live ? undefined : seeAs}
        />
      )}
      {recording && (
        <LogPaymentSheet
          units={db.properties_units}
          leases={db.leases}
          ledger={db.rent_ledger}
          initialLeaseId={recording.lease}
          today={p.today}
          onClose={() => setRecording(null)}
          onSave={async (data) => {
            let wrong = 'Not saved. Try again.';
            const saved = await send('entry', {data, lease: data.lease_id}, (message) => (wrong = message));
            if (!saved) return wrong;
            setToast('Payment recorded. The receipt is in the tenant’s alerts.');
            return '';
          }}
        />
      )}
      {toast && (
        <div
          role="status"
          className="no-print fixed right-4 bottom-24 left-4 z-40 animate-stagger-in rounded-control border border-ink-raised bg-ink px-4 py-3 text-label font-medium text-on-ink sm:left-auto sm:max-w-sm md:right-auto md:bottom-6 md:left-60"
        >
          {toast}
        </div>
      )}
      <OfflineIndicator />
    </div>
  );
}
