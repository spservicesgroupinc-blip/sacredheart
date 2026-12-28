import React, {useEffect, useRef, useState} from 'react';
import type {Case} from '../../../automation/engine';
import type {MaintenanceTicket, PMDatabase} from '../../types/pm';
import {PHOTO_ONLY, timeLabel} from '../tenant/chat/thread';
import {buttonClass, Page} from '../ui/controls';

const RANK = {Emergency: 0, Normal: 1, Low: 2};
const WORD = {New: 'Received', 'Needs Approval': 'Received', Dispatched: 'Scheduled', Resolved: 'Fixed'} as const;

const STEPS = ['Received', 'Scheduled', 'Fixed'] as const;

/** The step labels from the mockup: the current step green, done steps ink, the rest muted. */
const Steps: React.FC<{status: (typeof STEPS)[number]}> = ({status}) => {
  const at = STEPS.indexOf(status);
  return (
    <ol aria-label="Repair status" className="ml-auto flex flex-wrap items-center justify-end text-meta">
      {STEPS.map((step, i) => (
        <li
          key={step}
          aria-current={i === at ? 'step' : undefined}
          className={`border-l-2 border-rule px-3 first:border-l-0 first:pl-0 ${
            i === at ? 'font-semibold text-accent' : i < at ? 'font-semibold text-body' : 'text-subtext'
          }`}
        >
          {step}
        </li>
      ))}
    </ol>
  );
};

/** One strip column: a label, the count, and an honest sub-line. */
const StripCell: React.FC<{label: string; count: number; note: string}> = ({label, count, note}) => (
  <div className="border-t border-rule px-4 py-3 first:border-t-0 md:border-l md:border-t-0 md:first:border-l-0">
    <dt className="text-meta text-subtext">{label}</dt>
    <dd className="mt-0.5">
      <b className="money block text-[22px] font-bold leading-tight text-heading">{count}</b>
      <span className="text-meta text-subtext">{note}</span>
    </dd>
  </div>
);

interface OwnerRepairsProps {
  db: PMDatabase;
  cases: Case[];
  onStatus: (ticket: string, status: 'Dispatched' | 'Resolved') => Promise<boolean>;
  onAcknowledge: (ticket: string) => Promise<boolean>;
  /** Set by the top-bar search: the ticket the owner jumped to. */
  focusTicket?: string;
}

/** Someone has to answer, or the backup contact is alerted. */
export const isWaiting = (t: MaintenanceTicket, cases: Case[]) => {
  const c = cases.find((c) => c.id === t.ticket_id);
  return t.urgency === 'Emergency' && t.status !== 'Resolved' && !c?.ack;
};

export const OwnerRepairs: React.FC<OwnerRepairsProps> = ({db, cases, onStatus, onAcknowledge, focusTicket}) => {
  const [busy, setBusy] = useState('');
  const listRef = useRef<HTMLUListElement>(null);
  // A search jump brings the ticket on screen and marks it, so the promise in the result is kept.
  useEffect(() => {
    if (!focusTicket || !listRef.current) return;
    const card = listRef.current.querySelector(`[data-ticket-id="${CSS.escape(focusTicket)}"]`);
    if (!card) return;
    const smooth = !window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    card.scrollIntoView({block: 'center', behavior: smooth ? 'smooth' : 'auto'});
  }, [focusTicket]);
  const open = db.maintenance_tickets
    .filter((t) => t.status !== 'Resolved')
    .sort((a, b) => RANK[a.urgency] - RANK[b.urgency] || a.created_at.localeCompare(b.created_at));
  const fixed = db.maintenance_tickets
    .filter((t) => t.status === 'Resolved')
    .sort((a, b) => b.created_at.localeCompare(a.created_at));
  const approvals = open.filter((t) => t.status === 'Needs Approval').length;
  const received = open.filter((t) => t.status === 'New' || t.status === 'Needs Approval').length;
  const scheduled = open.filter((t) => t.status === 'Dispatched').length;
  const where = (t: MaintenanceTicket) => {
    const unit = db.properties_units.find((u) => u.unit_id === t.unit_id);
    const lease = db.leases.find((l) => l.lease_id === t.lease_id);
    return {unit, lease, label: `${unit?.property_name}, Unit ${unit?.unit_number}. ${lease?.tenant_name ?? ''}`};
  };
  const act = async (id: string, run: () => Promise<boolean>) => {
    setBusy(id);
    await run();
    setBusy('');
  };

  return (
    <div className="mx-auto flex w-full max-w-4xl flex-1">
      <Page
        title="Repairs"
        subtitle={
          approvals > 0
            ? `${open.length} open, ${approvals} ${approvals === 1 ? 'needs' : 'need'} your approval`
            : open.length === 1
              ? '1 open'
              : `${open.length} open`
        }
      >
        <dl className="panel mb-4 grid grid-cols-1 md:grid-cols-3">
          <StripCell label="Received" count={received} note="waiting on you" />
          <StripCell label="Scheduled" count={scheduled} note="with a vendor" />
          <StripCell label="Fixed" count={fixed.length} note="so far" />
        </dl>
        {open.length === 0 ? (
          <div className="panel p-4">
            <p className="text-label text-subtext">Nothing to fix right now.</p>
          </div>
        ) : (
          <ul className="space-y-2" ref={listRef}>
            {open.map((t) => {
              const {unit, lease} = where(t);
              const c = cases.find((c) => c.id === t.ticket_id);
              const messages = c?.messages ?? [];
              const photos = messages.flatMap((m) => m.photos ?? []);
              if (!messages.length && t.photo_url) photos.push(t.photo_url);
              const waiting = isWaiting(t, cases);
              const talk = messages.slice(1);
              const highlighted = t.ticket_id === focusTicket;
              const chip =
                t.urgency === 'Emergency' ? (
                  <span className="chip chip-solid">Emergency</span>
                ) : t.urgency === 'Low' ? (
                  <span className="chip">Low urgency</span>
                ) : t.status === 'New' ? (
                  <span className="chip">Received</span>
                ) : t.status === 'Needs Approval' ? (
                  <span className="chip chip-part">Needs approval</span>
                ) : t.status === 'Dispatched' ? (
                  <span className="chip chip-brand">Scheduled</span>
                ) : (
                  <span className="chip chip-good">Fixed</span>
                );
              return (
                <li
                  key={t.ticket_id}
                  data-ticket-id={t.ticket_id}
                  className={
                    'panel p-4' +
                    (highlighted ? ' outline-2 -outline-offset-2 outline-accent' : '')
                  }
                >
                  <div className="flex flex-wrap items-center gap-2">
                    {chip}
                    <time dateTime={t.created_at} className="ml-auto text-meta text-subtext">
                      {timeLabel(t.created_at)}
                    </time>
                  </div>
                  <h2 className="mt-1 text-copy font-semibold break-words text-heading">
                    {messages[0]?.text ?? t.issue_summary}
                  </h2>
                  <p className="mt-1.5">
                    <span className="chip">
                      {lease?.tenant_name ? `${lease.tenant_name}, Unit ${unit?.unit_number}` : `Unit ${unit?.unit_number}`}
                    </span>
                  </p>
                  {unit?.property_name && <p className="mt-1 text-meta text-subtext">{unit.property_name}</p>}
                  {photos.length > 0 && (
                    <ul className="mt-3 flex flex-wrap gap-2">
                      {photos.map((src, i) => (
                        <li key={i}>
                          <img
                            src={src}
                            alt={`Photo ${i + 1} from ${lease?.tenant_name ?? 'tenant'}`}
                            className="max-h-48 max-w-full rounded-control"
                          />
                        </li>
                      ))}
                    </ul>
                  )}
                  {talk.length > 0 && (
                    <details className="mt-2">
                      <summary className="flex min-h-11 items-center text-label font-medium text-accent underline-offset-4 hover:underline">
                        Conversation ({talk.length})
                      </summary>
                      <ul className="space-y-2 border-l border-control pl-4">
                        {talk.map((m) => (
                          <li key={m.id} className="text-label break-words">
                            <span className="text-subtext">
                              {m.role === 'tenant' ? (lease?.tenant_name ?? 'Tenant') : 'App'}:{' '}
                            </span>
                            {m.text === PHOTO_ONLY ? 'Sent a photo' : m.text}
                          </li>
                        ))}
                      </ul>
                    </details>
                  )}
                  <div className="mt-3 flex flex-wrap items-center gap-2 border-t border-rule pt-3">
                    {waiting && (
                      <button
                        type="button"
                        disabled={busy === t.ticket_id}
                        className={buttonClass('primary')}
                        onClick={() => act(t.ticket_id, () => onAcknowledge(t.ticket_id))}
                      >
                        I’m on it
                      </button>
                    )}
                    {t.status !== 'Dispatched' && (
                      <button
                        type="button"
                        disabled={busy === t.ticket_id}
                        className={buttonClass(waiting ? 'secondary' : 'primary')}
                        onClick={() => act(t.ticket_id, () => onStatus(t.ticket_id, 'Dispatched'))}
                      >
                        Mark scheduled
                      </button>
                    )}
                    <button
                      type="button"
                      disabled={busy === t.ticket_id}
                      className={buttonClass(t.status === 'Dispatched' && !waiting ? 'primary' : 'secondary')}
                      onClick={() => act(t.ticket_id, () => onStatus(t.ticket_id, 'Resolved'))}
                    >
                      Mark fixed
                    </button>
                    {lease?.tenant_phone && (
                      <a
                        href={`tel:${lease.tenant_phone.replace(/[^\d+]/g, '')}`}
                        className="inline-flex min-h-11 items-center px-1 text-label font-semibold text-accent underline-offset-4 hover:underline"
                      >
                        Call {lease.tenant_name}
                        <span className="sr-only"> in unit {unit?.unit_number}</span>
                      </a>
                    )}
                    <Steps status={WORD[t.status]} />
                  </div>
                </li>
              );
            })}
          </ul>
        )}
        {fixed.length > 0 && (
          <details className="mt-4 pb-8">
            <summary className="flex min-h-11 items-center text-label font-semibold text-accent underline-offset-4 hover:underline">
              Fixed ({fixed.length})
            </summary>
            <ul className="mt-2 divide-y divide-rule">
              {fixed.map((t) => (
                <li key={t.ticket_id} className="py-3">
                  <p className="text-label font-medium break-words text-heading">{t.issue_summary}</p>
                  <p className="text-meta text-subtext">{where(t).label}</p>
                </li>
              ))}
            </ul>
          </details>
        )}
      </Page>
    </div>
  );
};
