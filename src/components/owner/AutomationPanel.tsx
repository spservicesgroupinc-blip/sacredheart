import React, {useEffect, useRef, useState} from 'react';
import type {Portfolio, Send} from '../../Portfolio';
import type {Mail} from '../../../automation/engine';
import {
  deliveryModes,
  messageLabels,
  settingsFor,
  type MessageKind,
  type ForecastDay,
  type AutomationSettings,
} from '../../lib/automationSettings';
import {buttonClass, inputClass, labelClass} from '../ui/controls';
import {Sheet} from '../ui/Sheet';
import {day, dollars} from '../ui/format';
import {isWaiting} from './OwnerRepairs';

type Props = {
  p: Portfolio;
  send: Send;
  notify: (message: string) => void;
  drafts: Mail[];
  openRent: () => void;
  openRepairs: () => void;
};
const groups = {
  rent: {
    title: 'Rent reminders',
    fields: ['Upcoming', 'Due', 'Overdue'],
    icon: 'M4 5h16v15H4zM4 10h16M8 3v4m8-4v4M8 14h3m2 0h3',
  },
  fees: {
    title: 'Late fees',
    fields: ['Fee'],
    icon: 'M12 2v20m5-15H9a2.5 2.5 0 0 0 0 5h6a2.5 2.5 0 0 1 0 5H6',
  },
  receipts: {
    title: 'Payment receipts',
    fields: ['Receipt', 'Partial'],
    icon: 'M5 3h14v18l-4-2-3 2-3-2-4 2zM8 8h8m-8 4h5',
  },
  repairs: {
    title: 'Repair updates',
    fields: ['Ticket', 'Update'],
    icon: 'M14 6a5 5 0 0 0-5 6L3 18l3 3 6-6a5 5 0 0 0 6-6l-3 3-4-4z',
  },
  summary: {title: 'Daily summary', fields: ['Digest'], icon: 'M3 4v16h18M8 15v-4m5 4V5m5 10V8'},
} as const;
type Group = keyof typeof groups;
const modeName = (mode: string) => ({Approval: 'Review first', Disabled: 'Off'})[mode] || mode;
const time = (h: number) => (h % 12 || 12) + (h < 12 ? ' AM' : ' PM');
const count = (n: number, word: string) => n + ' ' + word + (n === 1 ? '' : 's');
const nameOf = (m: Mail) => messageLabels[m.kind as MessageKind] || m.kind;

function Forecast({
  settings,
  send,
  standalone = false,
}: {
  settings: AutomationSettings;
  send: Send;
  standalone?: boolean;
}) {
  const [days, setDays] = useState<ForecastDay[]>();
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const started = useRef(false);
  useEffect(() => {
    if (standalone && !started.current) {
      started.current = true;
      void preview();
    }
  }, [standalone]);
  async function preview() {
    setLoading(true);
    setError('');
    const result = await send('forecast', {settings}, setError);
    setDays(result?.days);
    setLoading(false);
  }
  return (
    <div className="space-y-3 py-3 text-meta">
      {!days && (
        <button
          type="button"
          className={buttonClass(standalone ? 'primary' : 'secondary', 'w-full')}
          disabled={loading}
          onClick={preview}
        >
          {loading ? 'Calculating…' : 'Preview next 30 days'}
        </button>
      )}
      {error && (
        <p role="alert" className="text-danger">
          {error}
        </p>
      )}
      {days && (
        <div aria-live="polite">
          <div className="mb-3 grid grid-cols-3 gap-2 rounded-sheet bg-canvas p-3">
            {(['rent', 'reminders', 'fees'] as const).map((key) => {
              const total = days.reduce((sum, d) => sum + d[key], 0);
              return (
                <div key={key}>
                  <div className="text-subtext">
                    {{rent: 'Rent', reminders: 'Reminders', fees: 'Late fees'}[key]}
                  </div>
                  <strong className="money text-section text-heading">
                    {key === 'reminders' ? total : dollars(total)}
                  </strong>
                </div>
              );
            })}
          </div>
          <p className="mt-1 text-subtext">
            Assumes the scheduler runs and no more payments arrive. This preview sends nothing and makes no
            charges.
          </p>
          {!days.length && <p className="mt-4">No rent activity expected.</p>}
          <ul className="mt-3 divide-y divide-rule">
            {days.map((d) => (
              <li key={d.date} className="flex justify-between gap-3 py-3">
                <span>{day(d.date)}</span>
                <div className="text-right font-medium text-heading">
                  {d.rent > 0 && <p>{dollars(d.rent)} rent posted</p>}
                  {d.reminders > 0 && <p>{count(d.reminders, 'reminder')}</p>}
                  {d.questions > 0 && <p>{count(d.questions, 'fee review')}</p>}
                  {d.fees > 0 && <p>{dollars(d.fees)} in late fees</p>}
                </div>
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}

function RuleEditor({
  group,
  p,
  send,
  notify,
  onClose,
}: Pick<Props, 'p' | 'send' | 'notify'> & {group: Group; onClose: () => void}) {
  const [initial] = useState(() => settingsFor(p));
  const [draft, set] = useState(initial);
  const [confirm, setConfirm] = useState(false);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const automatic = initial.feeMode !== 'Automatic' && draft.feeMode === 'Automatic';
  const dirty = JSON.stringify(initial) !== JSON.stringify(draft);
  const field = (kind: MessageKind) => (
    <label key={kind} className="block">
      <span className={labelClass}>{messageLabels[kind]}</span>
      <select
        className={inputClass()}
        value={draft.rules[kind]}
        onChange={(e) => set({...draft, rules: {...draft.rules, [kind]: e.target.value}})}
      >
        {deliveryModes(kind).map((mode) => (
          <option key={mode} value={mode}>
            {modeName(mode)}
          </option>
        ))}
      </select>
    </label>
  );
  return (
    <Sheet title={groups[group].title} side="right" onClose={onClose}>
      {(close) => (
        <form
          onSubmit={async (e) => {
            e.preventDefault();
            if (busy || !dirty || (automatic && !confirm)) return;
            setError('');
            setBusy(true);
            const result = await send('automations', {settings: draft, confirmFees: confirm}, setError);
            setBusy(false);
            if (result) {
              notify(p.live ? 'Automation saved' : 'Demo rule saved for this session');
              close();
            }
          }}
        >
          <fieldset disabled={busy} className="min-w-0 space-y-4 pt-4 text-meta">
            {group === 'fees' && (
              <>
                <label className="block">
                  <span className={labelClass}>After the lease grace period</span>
                  <select
                    className={inputClass()}
                    value={draft.feeMode}
                    onChange={(e) => {
                      setConfirm(false);
                      set({...draft, feeMode: e.target.value as AutomationSettings['feeMode']});
                    }}
                  >
                    <option>Ask first</option>
                    <option>Automatic</option>
                    <option>Off</option>
                  </select>
                </label>
                <p>
                  {draft.feeMode === 'Off'
                    ? 'Stops new fees and clears unanswered questions. Existing charges stay on the ledger.'
                    : draft.feeMode === 'Ask first'
                      ? 'Check for cash, checks or other payments on the Rent tab before adding a fee. No answer means no fee.'
                      : 'One fee per unpaid rent month. Pending online payments pause fees. Rent due before ' +
                        (automatic || !p.automaticFrom ? 'tomorrow' : day(p.automaticFrom)) +
                        ' still needs your approval.'}
                </p>
                <details className="rounded-card bg-canvas p-3">
                  <summary className="font-semibold text-heading">Lease amounts and grace periods</summary>
                  {p.db.leases.map((l) => (
                    <div key={l.lease_id} className="mt-2 flex justify-between gap-2">
                      <span>{l.tenant_name}</span>
                      <span>
                        {dollars(l.late_fee_amount)} · {count(l.grace_days, 'day')}
                      </span>
                    </div>
                  ))}
                </details>
                {automatic && (
                  <label className="flex items-start gap-3 rounded-card bg-warning-soft p-3 text-warning">
                    <input
                      type="checkbox"
                      className="mt-0.5 size-5 shrink-0"
                      checked={confirm}
                      onChange={(e) => setConfirm(e.target.checked)}
                    />
                    I’ve checked the leases and want fees added without my approval for rent due starting
                    tomorrow.
                  </label>
                )}
              </>
            )}
            {group === 'rent' && (
              <>
                <p>Rent posts on each lease’s due date. These rules control reminders only.</p>
                {field('Upcoming')}
                {draft.rules.Upcoming !== 'Disabled' && (
                  <label className="block">
                    <span className={labelClass}>Send ahead by</span>
                    <select
                      className={inputClass()}
                      value={draft.lead}
                      onChange={(e) => set({...draft, lead: +e.target.value})}
                    >
                      {Array.from({length: 28}, (_, i) => (
                        <option key={i} value={i + 1}>
                          {count(i + 1, 'day')}
                        </option>
                      ))}
                    </select>
                  </label>
                )}
                {field('Due')}
                {field('Overdue')}
                {draft.rules.Overdue !== 'Disabled' && (
                  <label className="block">
                    <span className={labelClass}>After the first overdue day</span>
                    <select
                      className={inputClass()}
                      value={draft.repeat}
                      onChange={(e) => set({...draft, repeat: +e.target.value})}
                    >
                      {[3, 7, 14].map((n) => (
                        <option key={n} value={n}>
                          Repeat every {n} days
                        </option>
                      ))}
                    </select>
                  </label>
                )}
              </>
            )}
            {group === 'repairs' && (
              <p>
                Tenants get updates when a repair is reported, scheduled or fixed. Emergency alerts to
                management stay separate.
              </p>
            )}
            {group === 'receipts' && (
              <p>
                When a payment is recorded, the tenant’s receipt shows the amount paid and the remaining
                balance.
              </p>
            )}
            {group === 'summary' && (
              <p>
                Get totals collected and outstanding, open repairs, late fee decisions and failed deliveries.
              </p>
            )}
            {group !== 'rent' && groups[group].fields.map(field)}
            {group === 'summary' && draft.rules.Digest !== 'Disabled' && (
              <label className="block">
                <span className={labelClass}>Daily at {p.zone && '(' + p.zone + ')'}</span>
                <select
                  className={inputClass()}
                  value={draft.digestHour}
                  onChange={(e) => set({...draft, digestHour: +e.target.value})}
                >
                  {Array.from({length: 24}, (_, i) => (
                    <option key={i} value={i}>
                      {time(i)}
                    </option>
                  ))}
                </select>
              </label>
            )}
            <p className="text-subtext">
              {group === 'fees' && 'Reviewing a notice does not delay the charge. '}
              {p.pauseTenantEmail && group !== 'summary'
                ? 'Tenant email is paused. Automatic messages stay in the app.'
                : p.delivery
                  ? 'Automatic sends email. In app only skips email.'
                  : 'Email delivery is off. Automatic email creates previews only.'}
              {!p.scheduled &&
                ['fees', 'rent', 'summary'].includes(group) &&
                ' Scheduled rules are paused on this server.'}
            </p>
            {(group === 'fees' || group === 'rent') && (
              <Forecast key={JSON.stringify(draft)} settings={draft} send={send} />
            )}
          </fieldset>
          <div className="sticky bottom-0 border-t border-rule bg-surface py-3">
            {error && (
              <p role="alert" className="mb-2 text-meta text-danger">
                {error}
              </p>
            )}
            <button
              className={buttonClass('primary', 'w-full')}
              disabled={!dirty || busy || (automatic && !confirm)}
            >
              {busy ? 'Saving…' : 'Save changes'}
            </button>
          </div>
        </form>
      )}
    </Sheet>
  );
}

export default function AutomationPanel({p, send, drafts, notify, openRent, openRepairs}: Props) {
  const [editing, edit] = useState<Group | 'forecast' | 'history' | 'review' | 'pause' | null>(null);
  const [working, setWorking] = useState(false);
  const [error, setError] = useState('');
  const rules = settingsFor(p);
  const pauseAction = rules.pauseTenantEmail ? 'Resume tenant email' : 'Pause tenant email';
  const questions = p.lateFees?.filter((q) => !q.added).length ?? 0;
  const urgent = p.db.maintenance_tickets.filter((t) => isWaiting(t, p.cases)).length;
  const history = [...p.mail].reverse();
  const failures = history.filter((m) => ['Uncertain', 'Failed'].includes(m.status));
  const tenantName = (m: Mail) => p.db.leases.find((l) => l.lease_id === m.lease)?.tenant_name;
  const recipient = (m: Mail) =>
    m.kind === 'Backup'
      ? 'Backup contact'
      : ['Alert', 'Digest'].includes(m.kind)
        ? 'Landlord'
        : tenantName(m) || m.lease;
  const schedule = [
    rules.rules.Upcoming !== 'Disabled' && count(rules.lead, 'day') + ' before',
    rules.rules.Due !== 'Disabled' && 'on the due date',
    rules.rules.Overdue !== 'Disabled' && 'day 1 overdue, then every ' + rules.repeat + ' days',
  ]
    .filter(Boolean)
    .join(', ');
  const descriptions = {
    rent: schedule || 'All reminder messages are off',
    fees: rules.feeMode === 'Off' ? 'No new charges' : 'Uses the fee and grace period in each lease',
    receipts: 'Full and partial payments',
    repairs: 'Received, scheduled and fixed',
    summary:
      rules.rules.Digest === 'Disabled'
        ? 'Daily report paused'
        : 'Every day at ' + time(rules.digestHour) + ' · ' + p.zone,
  };
  const status = (group: Group) => {
    if (group === 'fees') return rules.feeMode;
    const modes = new Set(groups[group].fields.map((kind) => rules.rules[kind]));
    return modes.size === 1 ? modeName([...modes][0]) : 'Custom';
  };
  const review = async (m: Mail, approve: boolean) => {
    setWorking(true);
    setError('');
    const result = await send('reviewEmail', {message: m.id, approve}, setError);
    setWorking(false);
    if (result)
      notify(!approve ? 'Email skipped' : p.delivery ? 'Approved for delivery' : 'Approved as a preview');
  };
  const activity = (m: Mail) => (
    <details key={m.id} className="py-3 text-meta">
      <summary className="cursor-pointer">
        <span className="font-semibold text-heading">{nameOf(m)}</span>
        <span className="ml-2 text-subtext">{m.status}</span>
        <span className="mt-1 block text-subtext">
          {recipient(m)} ·{' '}
          {new Date(m.at).toLocaleString('en-US', {
            month: 'short',
            day: 'numeric',
            hour: 'numeric',
            minute: '2-digit',
            timeZone: p.zone,
          })}
        </span>
      </summary>
      <p className="mt-2 break-words">{m.text}</p>
      {m.reason && <p className="mt-2 text-danger">{m.reason}</p>}
    </details>
  );
  return (
    <div className="pb-8">
      <header className="mb-4 flex flex-wrap items-center justify-between gap-2">
        <h1 className="text-display">Automations</h1>
        <button type="button" className={buttonClass('primary', 'px-3')} onClick={() => edit('forecast')}>
          30-day forecast
        </button>
      </header>
      <div className="mb-6 rounded-sheet bg-ink px-4 py-4 text-on-ink sm:px-6">
        <div className="flex flex-wrap items-center gap-x-6 gap-y-2 text-meta">
          <strong className="inline-flex items-center gap-2">
            <svg
              width="22"
              height="22"
              viewBox="0 0 24 24"
              className="text-nav-highlight"
              fill="none"
              stroke="currentColor"
              strokeWidth="2"
              aria-hidden="true"
            >
              <path d="M1 12h5l3-8 5 16 3-8h6" />
            </svg>
            {!p.live ? 'Demo mode' : p.scheduled ? 'Scheduler running' : 'Scheduler off'}
          </strong>
          {!p.live && <span>Scheduler {p.scheduled ? 'on' : 'off'}</span>}
          <span>
            {rules.pauseTenantEmail
              ? 'Tenant email paused'
              : p.delivery
                ? 'Email enabled'
                : 'Email previews only'}
          </span>
          <button
            className="min-h-11 rounded-control border border-on-ink-muted px-3 text-label font-semibold hover:bg-ink-raised sm:ml-auto"
            onClick={() => {
              setError('');
              edit('pause');
            }}
          >
            {pauseAction}
          </button>
        </div>
        {(!p.live || !p.scheduled || !p.delivery) && (
          <p className="mt-2 text-meta text-on-ink-muted">
            {!p.live
              ? 'Sample data only. Changes can reset. No real emails or payments.'
              : [
                  !p.scheduled && 'Scheduled charges, reminders and summaries are paused.',
                  !p.delivery && 'Emails are saved as previews.',
                ]
                  .filter(Boolean)
                  .join(' ')}
          </p>
        )}
      </div>
      <div className="grid gap-6 lg:grid-cols-[minmax(0,1.6fr)_minmax(18rem,1fr)] lg:items-start">
        <section className="lg:col-start-2 lg:row-start-1">
          <h2 className="mb-3 text-section">Needs attention</h2>
          <div className="panel divide-y divide-rule text-label">
            {urgent > 0 && (
              <button onClick={openRepairs} className="w-full p-4 text-left font-semibold text-danger">
                {urgent} urgent {urgent === 1 ? 'repair' : 'repairs'} to acknowledge →
              </button>
            )}
            {questions > 0 && (
              <button onClick={openRent} className="w-full p-4 text-left font-medium text-accent">
                {count(questions, 'late fee decision')} →
              </button>
            )}
            {drafts.length > 0 && (
              <button
                onClick={() => {
                  setError('');
                  edit('review');
                }}
                className="w-full p-4 text-left font-medium text-accent"
              >
                {count(drafts.length, 'email')} to approve →
              </button>
            )}
            {failures.length > 0 && (
              <button
                onClick={() => edit('history')}
                className="w-full p-4 text-left font-medium text-danger"
              >
                {count(failures.length, 'delivery issue')} →
              </button>
            )}
            {!urgent && !questions && !drafts.length && !failures.length && (
              <p className="p-4 text-subtext">You’re caught up.</p>
            )}
          </div>
        </section>
        <section className="lg:col-start-1 lg:row-span-2 lg:row-start-1">
          <h2 className="mb-3 text-section">Automation rules</h2>
          <div className="panel divide-y divide-rule">
            {(Object.keys(groups) as Group[]).map((key) => (
              <button
                type="button"
                key={key}
                onClick={() => edit(key)}
                className="flex w-full items-center gap-3 px-3 py-4 text-left hover:bg-neutral sm:gap-4 sm:p-5"
              >
                <span className="grid size-10 shrink-0 place-items-center rounded-card bg-brand-soft text-accent">
                  <svg
                    width="22"
                    height="22"
                    viewBox="0 0 24 24"
                    stroke="currentColor"
                    strokeWidth="1.8"
                    strokeLinejoin="round"
                    strokeLinecap="round"
                    fill="none"
                    aria-hidden="true"
                  >
                    <path d={groups[key].icon} />
                  </svg>
                </span>
                <span className="flex-1">
                  <span className="flex flex-wrap items-center justify-between gap-x-2 gap-y-1">
                    <strong className="text-label font-semibold text-heading">{groups[key].title}</strong>
                    <span className="text-meta font-semibold text-accent">{status(key)}</span>
                  </span>
                  <span className="mt-1 block text-meta text-subtext">{descriptions[key]}</span>
                </span>
                <svg
                  width="16"
                  height="16"
                  viewBox="0 0 16 16"
                  stroke="currentColor"
                  strokeWidth="1.6"
                  fill="none"
                  aria-hidden="true"
                >
                  <path d="m6 3 5 5-5 5" />
                </svg>
              </button>
            ))}
          </div>
          <p className="mt-3 text-meta text-subtext">
            Rent posts on each lease’s due date when the scheduler is running. Reminders stop when the balance
            is paid.
          </p>
        </section>
        <section className="lg:col-start-2 lg:row-start-2">
          <div className="mb-3 flex items-center justify-between">
            <h2 className="text-section">Recent activity</h2>
            <button className="text-meta font-semibold text-accent" onClick={() => edit('history')}>
              View history
            </button>
          </div>
          <div className="panel divide-y divide-rule px-4">
            {!history.length && <p className="py-4 text-meta">No messages yet.</p>}
            {history.slice(0, 4).map(activity)}
          </div>
        </section>
      </div>
      {editing === 'pause' ? (
        <Sheet title={pauseAction + '?'} onClose={() => edit(null)}>
          {(close) => (
            <div className="space-y-4 pt-4 text-label">
              <p>
                {rules.pauseTenantEmail
                  ? 'Resume your saved rules for new messages. Paused emails won’t be sent later.'
                  : 'Automatic rent reminders, receipts, fee notices and repair updates will stay in the app. Pending drafts still need review. Emails already sending may arrive.'}
              </p>
              <p>
                Rent charges, late fees, landlord summaries and emergency alerts continue under their existing
                rules.
              </p>
              {!p.delivery && (
                <p className="text-subtext">
                  Email delivery is off on this server. This changes the rule only.
                </p>
              )}
              {error && (
                <p role="alert" className="text-danger">
                  {error}
                </p>
              )}
              <button
                className={buttonClass('primary', 'w-full')}
                disabled={working}
                onClick={async () => {
                  setWorking(true);
                  const result = await send(
                    'automations',
                    {settings: {...rules, pauseTenantEmail: !rules.pauseTenantEmail}},
                    setError,
                  );
                  setWorking(false);
                  if (result) close();
                }}
              >
                {pauseAction}
              </button>
            </div>
          )}
        </Sheet>
      ) : editing === 'forecast' ? (
        <Sheet title="30-day rent forecast" onClose={() => edit(null)}>
          {() => <Forecast settings={rules} send={send} standalone />}
        </Sheet>
      ) : editing === 'review' ? (
        <Sheet title="Email approvals" onClose={() => edit(null)}>
          {() => (
            <div className="divide-y divide-rule">
              {!drafts.length && <p className="mt-4">No more emails to approve.</p>}
              {rules.pauseTenantEmail && <p className="pt-3">Resume tenant email to approve drafts.</p>}
              {error && (
                <p role="alert" className="py-3 text-danger">
                  {error}
                </p>
              )}
              {drafts.map((m) => (
                <div className="space-y-2 py-4 text-label" key={m.id}>
                  <h3>
                    {nameOf(m)} · {recipient(m)}
                  </h3>
                  <p>{m.text}</p>
                  <div className="flex flex-wrap gap-2">
                    <button
                      disabled={working || rules.pauseTenantEmail}
                      className={buttonClass()}
                      onClick={() => review(m, true)}
                    >
                      {p.delivery ? 'Approve email' : 'Approve preview'}
                    </button>
                    <button
                      disabled={working}
                      className={buttonClass('secondary')}
                      onClick={() => review(m, false)}
                    >
                      Skip email
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </Sheet>
      ) : editing === 'history' ? (
        <Sheet title="Message history" subtitle={'Times shown in ' + p.zone} onClose={() => edit(null)}>
          {() => (
            <div className="divide-y divide-rule">
              {failures.length > 0 && <h3 className="pt-4 text-danger">Delivery issues</h3>}
              {failures.map(activity)}
              <h3 className="pt-4">Latest messages</h3>
              {history
                .filter((m) => !failures.includes(m))
                .slice(0, 100)
                .map(activity)}
              {!history.length && <p className="py-3">No messages yet.</p>}
            </div>
          )}
        </Sheet>
      ) : (
        editing && <RuleEditor group={editing} p={p} send={send} notify={notify} onClose={() => edit(null)} />
      )}
    </div>
  );
}
