/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, {lazy, Suspense, useEffect, useMemo, useRef, useState} from 'react';
import {LogPaymentSheet} from './components/modals/LogPaymentSheet';
import {UnitDetailSheet} from './components/modals/UnitDetailSheet';
import {TenantSheet} from './components/modals/TenantSheet';
import {OfflineIndicator} from './components/OfflineIndicator';
import {OwnerRent} from './components/owner/OwnerRent';
import {isWaiting, OwnerRepairs} from './components/owner/OwnerRepairs';
import {OwnerUnits} from './components/owner/OwnerUnits';
import {PWAInstallButton} from './components/PWAInstallButton';
import {PWAUpdatePrompt} from './components/PWAUpdatePrompt';
import {buttonClass} from './components/ui/controls';
import {DemoPayment} from './components/tenant/DemoPayment';
import {IssueThread} from './components/tenant/issues/IssueThread';
import {clearReportDraft, ReportIssue} from './components/tenant/issues/ReportIssue';
import {TenantAlerts} from './components/tenant/TenantAlerts';
import {TenantHome} from './components/tenant/TenantHome';
import {type Outgoing, useOutbox} from './hooks/useOutbox';
import {calculateLeaseBalance} from './lib/pmEngine';
import {tenantMessage} from './lib/automationSettings';
import {leaseFor} from './lib/rent';
import {type OwnerTab, ownerTabs, parseLaunchIntent, type TenantTab, tenantTabs} from './lib/pwaNavigation';
import {logout, type Portfolio, type Send} from './Portfolio';
import type {PMDatabase} from './types/pm';

const AutomationPanel = lazy(() => import('./components/owner/AutomationPanel'));
const HiddenOwnerScreen = lazy(() =>
  import('./hidden/HiddenScreens').then((m) => ({default: m.HiddenOwnerScreen})),
);
const HiddenTenantScreen = lazy(() =>
  import('./hidden/HiddenScreens').then((m) => ({default: m.HiddenTenantScreen})),
);
const THEME_STORAGE_KEY = 'keystone_pm_theme_v1';
/** The rail navy for the browser and phone chrome. */
const NAVY = '#102746';

/** Small stroke icons for the rail only: chrome, never a replacement for a label. */
const RAIL_ICONS: Record<string, React.ReactNode> = {
  automations: <><path d="M3 7h4m4 0h10M3 17h10m4 0h4"/><circle cx="9" cy="7" r="2"/><circle cx="15" cy="17" r="2"/></>,
  rent: <path d="M3 10.5 12 4l9 6.5V20a1 1 0 0 1-1 1h-5v-6h-6v6H4a1 1 0 0 1-1-1Z" />,
  home: <path d="M3 10.5 12 4l9 6.5V20a1 1 0 0 1-1 1h-5v-6h-6v6H4a1 1 0 0 1-1-1Z" />,
  ledger: (
    <>
      <path d="M4 5h16v14H4z" />
      <path d="M4 10h16M9 10v9" />
    </>
  ),
  repairs: <path d="M14.5 6.5a4 4 0 0 0-5.4 5L4 16.6 7.4 20l5.1-5.1a4 4 0 0 0 5-5.4l-2.6 2.6-2.4-2.4Z" />,
  contractors: (
    <>
      <circle cx="12" cy="8" r="4" />
      <path d="M4 21c1.5-4 5-5 8-5s6.5 1 8 5" />
    </>
  ),
  units: (
    <>
      <path d="M4 21V8l8-4 8 4v13" />
      <path d="M9 21v-5h6v5M9 11h.01M15 11h.01" />
    </>
  ),
  records: (
    <>
      <path d="M6 3h9l4 4v14H6z" />
      <path d="M9 12h6M9 16h6" />
    </>
  ),
  report: (
    <>
      <circle cx="12" cy="12" r="8.5" />
      <path d="M12 8v5M12 16h.01" />
    </>
  ),
  alerts: <path d="M18 9a6 6 0 1 0-12 0c0 6-2 7-2 7h16s-2-1-2-7M10 20a2 2 0 0 0 4 0" />,
  chat: (
    <>
      <path d="M4 6a2 2 0 0 1 2-2h12a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H9l-5 4V6Z" />
      <path d="M8.5 8.5h7M8.5 11.5h4" />
    </>
  ),
  forms: (
    <>
      <path d="M6 3h9l4 4v14H6z" />
      <path d="M9 12h6M9 16h6" />
    </>
  ),
};

/** The landlord's menu, grouped the way the work is grouped. */
const RAIL_GROUPS: {name: string; keys: string[]}[] = [
  {name: 'Money', keys: ['rent', 'ledger']},
  {name: 'Work', keys: ['repairs', 'contractors']},
  {name: 'Properties', keys: ['units', 'records']},
  {name: 'Control panel', keys: ['automations']},
];

interface SearchResult {
  id: string;
  kind: 'Unit' | 'Ticket';
  title: string;
  where: string;
  unit: string;
}

/** The desktop top-bar search: units and tenants first, then ticket titles. */
function TopSearch({
  db,
  onUnit,
  onTicket,
}: {
  db: PMDatabase;
  onUnit: (unit: string) => void;
  onTicket: (ticket: string) => void;
}) {
  const [text, setText] = useState('');
  const [showing, setShowing] = useState(false);
  const box = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!showing) return;
    const away = (e: PointerEvent) => {
      if (!box.current?.contains(e.target as Node)) setShowing(false);
    };
    document.addEventListener('pointerdown', away);
    return () => document.removeEventListener('pointerdown', away);
  }, [showing]);
  const needle = text.trim().toLowerCase();
  const results = useMemo(() => {
    if (needle.length < 2) return [] as SearchResult[];
    const tenantOf = new Map(db.leases.map((l) => [l.unit_id, l.tenant_name]));
    const found: SearchResult[] = [];
    for (const u of db.properties_units) {
      const tenant = tenantOf.get(u.unit_id);
      if (u.unit_number.toLowerCase().includes(needle) || (tenant ?? '').toLowerCase().includes(needle))
        found.push({
          id: u.unit_id,
          kind: 'Unit',
          title: tenant || `Unit ${u.unit_number}`,
          where: `Unit ${u.unit_number}, ${u.property_name}`,
          unit: u.unit_id,
        });
    }
    for (const t of db.maintenance_tickets) {
      if (!t.issue_summary.toLowerCase().includes(needle)) continue;
      const u = db.properties_units.find((x) => x.unit_id === t.unit_id);
      found.push({
        id: t.ticket_id,
        kind: 'Ticket',
        title: t.issue_summary,
        where: u ? `Unit ${u.unit_number}, ${u.property_name}` : '',
        unit: '',
      });
    }
    return found.slice(0, 6);
  }, [needle, db]);
  const choose = (r: SearchResult) => {
    setShowing(false);
    setText('');
    if (r.kind === 'Unit') onUnit(r.unit);
    else onTicket(r.id);
  };
  return (
    <div
      className="top-search relative w-full max-w-sm"
      onKeyDown={(e) => e.key === 'Escape' && setShowing(false)}
    >
      <label className="flex h-8 items-center gap-2 rounded-control border border-transparent bg-neutral px-2.5 text-subtext focus-within:border-edge focus-within:bg-surface">
        <svg
          width="15"
          height="15"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.8"
          aria-hidden="true"
          className="shrink-0"
        >
          <circle cx="11" cy="11" r="7" />
          <path d="m20 20-3.5-3.5" />
        </svg>
        <input
          type="search"
          value={text}
          onChange={(e) => {
            setText(e.target.value);
            setShowing(true);
          }}
          onFocus={() => setShowing(true)}
          aria-label="Search tenants, units and tickets"
          placeholder="Search tenants, units and tickets"
          className="min-w-0 flex-1 border-0 bg-transparent text-meta text-heading outline-none placeholder:text-subtext"
        />
      </label>
      {showing && needle.length >= 2 && (
        <div className="absolute inset-x-0 top-full z-30 mt-1.5 rounded-card border border-hairline bg-surface p-1 shadow-float">
          {results.length === 0 ? (
            <p className="px-2 py-2 text-meta text-subtext">No matches.</p>
          ) : (
            results.map((r) => (
              <button
                key={`${r.kind}-${r.id}`}
                type="button"
                onClick={() => choose(r)}
                className="flex w-full items-center gap-2 rounded-control px-2 py-1.5 text-left hover:bg-neutral"
              >
                <span className="chip">{r.kind}</span>
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-label font-medium text-heading">{r.title}</span>
                  <span className="block truncate text-meta text-subtext">{r.where}</span>
                </span>
              </button>
            ))
          )}
        </div>
      )}
    </div>
  );
}

/** The notifications bell: what is waiting on the owner, nothing else. */
function Bell({items}: {items: {id: string; text: string; go: () => void}[]}) {
  const [showing, setShowing] = useState(false);
  const box = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!showing) return;
    const away = (e: PointerEvent) => {
      if (!box.current?.contains(e.target as Node)) setShowing(false);
    };
    document.addEventListener('pointerdown', away);
    return () => document.removeEventListener('pointerdown', away);
  }, [showing]);
  return (
    <div className="relative" onKeyDown={(e) => e.key === 'Escape' && setShowing(false)} ref={box}>
      <button
        type="button"
        aria-label={items.length ? `Notifications, ${items.length} waiting` : 'Notifications'}
        aria-expanded={showing}
        onClick={() => setShowing((o) => !o)}
        className="relative grid h-11 w-11 place-items-center rounded-control text-body hover:bg-neutral hover:text-heading"
      >
        <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden="true">
          <path d="M18 9a6 6 0 1 0-12 0c0 6-2 7-2 7h16s-2-1-2-7M10 20a2 2 0 0 0 4 0" />
        </svg>
        {items.length > 0 && (
          <span aria-hidden="true" className="bell-count">
            {items.length}
          </span>
        )}
      </button>
      {showing && (
        <div className="absolute right-0 top-full z-30 mt-1 w-72 rounded-card border border-hairline bg-surface p-1 shadow-float">
          {items.length === 0 ? (
            <p className="px-3 py-2 text-meta text-subtext">Nothing needs you right now.</p>
          ) : (
            items.map((n) => (
              <button
                key={n.id}
                type="button"
                onClick={() => {
                  setShowing(false);
                  n.go();
                }}
                className="block w-full rounded-control px-3 py-2 text-left text-meta text-body hover:bg-neutral"
              >
                {n.text}
              </button>
            ))
          )}
        </div>
      )}
    </div>
  );
}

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
  // The ticket the top-bar search jumped to, until the owner moves on.
  const [focusTicket, setFocusTicket] = useState('');
  useEffect(() => {
    if (ownerTab !== 'repairs') setFocusTicket('');
  }, [ownerTab]);
  const [darkMode, setDarkMode] = useState(() => {
    try {
      const stored = window.localStorage.getItem(THEME_STORAGE_KEY);
      // A choice the owner made wins; otherwise the app follows the system.
      if (stored === 'dark') return true;
      if (stored === 'light') return false;
      return window.matchMedia('(prefers-color-scheme: dark)').matches;
    } catch {
      return window.matchMedia?.('(prefers-color-scheme: dark)').matches ?? false;
    }
  });

  // Landlord
  const [open, setOpen] = useState<{unit: string; lease?: string} | null>(null);
  const [manageTenant, setManageTenant] = useState<{unit?: string; lease?: string} | null>(null);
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
    meta.setAttribute('content', NAVY); // the top bar is navy in both appearances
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

  /** Unanswered emergencies, the same ones OwnerRent counts. */
  const waitingRepairs = tenant ? [] : db.maintenance_tickets.filter((t) => isWaiting(t, p.cases));
  const emergencies = waitingRepairs.length;
  const questions = p.lateFees?.filter((q) => !q.added) ?? [];
  const openRepairs = db.maintenance_tickets.filter((t) => t.status !== 'Resolved').length;
  const pendingEmails = tenant ? [] : p.mail.filter(m => m.status === 'Approval' && tenantMessage(m.kind));
  const badges: Partial<Record<OwnerTab, number>> = {rent: questions.length, repairs: openRepairs, automations: pendingEmails.length};
  const nav: {key: string; label: string; on: boolean; go: () => void; badge?: number}[] = tenant
    ? tenantTabs.map((t) => ({...t, go: () => goTenant(t.key)}))
    : ownerTabs.map((t) => ({...t, go: () => setOwnerTab(t.key), badge: badges[t.key] || undefined}));
  const current = tenant ? tenantTab : ownerTab;
  const items = nav.filter((t) => t.on);
  const railGroups = RAIL_GROUPS.map((g) => ({name: g.name, links: items.filter((i) => g.keys.includes(i.key))}))
    .filter((g) => g.links.length > 0);
  const railLink = ({key, label, go, badge}: (typeof items)[number]) => (
    <li key={key}>
      <button
        type="button"
        aria-current={current === key ? 'page' : undefined}
        onClick={go}
        className={'rail-link' + (current === key ? ' current' : '')}
      >
        <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden="true">
          {RAIL_ICONS[key]}
        </svg>
        {label}
        {badge && (
          <span className="rail-count money">
            {badge}
            <span className="sr-only"> waiting</span>
          </span>
        )}
      </button>
    </li>
  );
  const wordmark = (
    <>
      <span className="mark" aria-hidden="true">
        SH
      </span>
      <span className="wordmark-text">
        <span className="wordmark-name">Sacred Heart</span>
        <span className="wordmark-sub">Apartments</span>
      </span>
    </>
  );
  const bellItems = tenant
    ? []
    : [
        ...questions.map((q) => ({
          id: q.key,
          text: `Did ${db.leases.find((l) => l.lease_id === q.lease)?.tenant_name || 'a tenant'} pay another way?`,
          go: () => setOwnerTab('rent'),
        })),
        ...waitingRepairs.map((t) => ({
          id: t.ticket_id,
          text: `Emergency: ${t.issue_summary}`,
          go: () => setOwnerTab('repairs'),
        })),
        ...(pendingEmails.length ? [{
          id: 'review-emails',
          text: pendingEmails.length === 1 ? '1 email needs approval' : `${pendingEmails.length} emails need approval`,
          go: () => setOwnerTab('automations'),
        }] : []),
      ];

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

  return (
    <div className={`flex min-h-dvh flex-col bg-canvas text-body ${inThread ? 'chat-shell' : ''}`}>
      <header className="top-bar on-ink no-print sticky top-0 z-30 bg-ink pt-safe text-on-ink md:hidden">
        <div className="flex min-h-16 flex-wrap items-center justify-between gap-2 px-4 py-2">
          <p className="wordmark min-w-0 truncate">{wordmark}</p>
          <div className="flex min-w-0 flex-wrap items-center justify-end gap-1">
            {!tenant && (
              <button
                type="button"
                onClick={() => setRecording({})}
                className="min-h-11 rounded-control bg-nav-highlight px-3 text-meta font-semibold text-ink transition-[background-color,transform] duration-150 ease-settle hover:bg-nav-highlight/90 active:scale-[0.97]"
              >
                Record
              </button>
            )}
            <button
              type="button"
              onClick={() => setDarkMode((d) => !d)}
              aria-label={darkMode ? 'Switch to light mode' : 'Switch to dark mode'}
              className="min-h-11 min-w-11 px-1 text-meta text-on-ink-muted"
            >
              {darkMode ? 'Light' : 'Dark'}
            </button>
            <button type="button" onClick={changeView} className="min-h-11 px-1 text-meta font-semibold whitespace-nowrap">
              {viewLabel}
            </button>
          </div>
        </div>
      </header>

      <aside className="on-ink no-print rail fixed inset-y-0 left-0 z-20 hidden w-(--rail) flex-col overflow-y-auto bg-ink text-on-ink md:flex">
        <p className="wordmark px-3 pt-2 pb-4">{wordmark}</p>
        {tenant ? (
          <nav aria-label="Main menu" className="mt-2 flex-1">
            <ul>{items.map(railLink)}</ul>
          </nav>
        ) : (
          <nav aria-label="Main menu" className="flex-1">
            {railGroups.map((g) => (
              <div key={g.name}>
                <p className="rail-group">{g.name}</p>
                <ul>{g.links.map(railLink)}</ul>
              </div>
            ))}
          </nav>
        )}
        <div className="rail-foot">
          <button type="button" onClick={changeView} className="rail-link">
            {viewLabel}
          </button>
          <button type="button" onClick={() => setDarkMode((d) => !d)} className="rail-link">
            {darkMode ? 'Light mode' : 'Dark mode'}
          </button>
          <PWAInstallButton fullWidth />
          {!p.live && <p className="demo-info">{p.scheduled
            ? 'Demo with sample tenants. No real email or payments.'
            : 'Shared demo. Use sample data only. Changes can reset at any time.'}</p>}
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
        {!tenant && (
          <header className="no-print sticky top-0 z-20 hidden min-h-13 flex-wrap items-center gap-4 border-b border-hairline bg-surface px-6 py-1.5 md:flex">
            <TopSearch
              db={db}
              onUnit={(id) => setOpen({unit: id})}
              onTicket={(id) => {
                setOwnerTab('repairs');
                setFocusTicket(id);
              }}
            />
            <div className="flex-1" />
            <Bell items={bellItems} />
            <button type="button" onClick={() => setRecording({})} className={buttonClass('primary')}>
              Record a payment
            </button>
          </header>
        )}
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
              focusTicket={focusTicket}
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
            <OwnerUnits db={db} today={p.today} onAdd={() => setManageTenant({})} onSelectUnit={(u) => setOpen({unit: u.unit_id})} />
          )}
          {!tenant && ownerTab === 'automations' && (
            <Suspense fallback={<p role="status">Opening automations…</p>}>
              <AutomationPanel p={p} send={send} drafts={pendingEmails} notify={setToast}
                openRent={() => setOwnerTab('rent')} openRepairs={() => setOwnerTab('repairs')} />
            </Suspense>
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
              <span className="tab-count money">
                {badge}
                <span className="sr-only"> waiting</span>
              </span>
            )}
          </button>
        ))}
      </nav>

      {!tenant && manageTenant && (
        <TenantSheet p={p} send={send} initial={manageTenant}
          onClose={() => setManageTenant(null)}
          onSaved={(message) => {
            setManageTenant(null);
            setOpen(null);
            setToast(message);
          }}
        />
      )}
      {!tenant && selected && !manageTenant && (
        <UnitDetailSheet
          onManageTenant={() => setManageTenant({unit: selected.unit_id, lease: selectedLease?.lease_id})}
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
          className="no-print fixed right-4 bottom-24 left-4 z-40 animate-stagger-in rounded-card border border-hairline bg-ink-raised px-4 py-3 text-label font-medium text-on-ink sm:left-auto sm:max-w-sm md:right-auto md:bottom-6 md:left-[calc(var(--rail)+1.5rem)]"
        >
          {toast}
        </div>
      )}
      <OfflineIndicator />
    </div>
  );
}
