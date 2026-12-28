import React, {useState} from 'react';
import type {Case} from '../../../automation/engine';
import type {MaintenanceTicket, PMDatabase} from '../../types/pm';
import {PHOTO_ONLY, timeLabel} from '../tenant/chat/thread';
import {StatusSteps} from '../tenant/issues/StatusSteps';
import {Badge, buttonClass, Page} from '../ui/controls';

const RANK = {Emergency: 0, Normal: 1, Low: 2};
const WORD = {New: 'Received', 'Needs Approval': 'Received', Dispatched: 'Scheduled', Resolved: 'Fixed'} as const;

interface OwnerRepairsProps {
  db: PMDatabase;
  cases: Case[];
  onStatus: (ticket: string, status: 'Dispatched' | 'Resolved') => Promise<boolean>;
  onAcknowledge: (ticket: string) => Promise<boolean>;
}

/** Someone has to answer, or the backup contact is alerted. */
export const isWaiting = (t: MaintenanceTicket, cases: Case[]) => {
  const c = cases.find((c) => c.id === t.ticket_id);
  return t.urgency === 'Emergency' && t.status !== 'Resolved' && !c?.ack;
};

export const OwnerRepairs: React.FC<OwnerRepairsProps> = ({db, cases, onStatus, onAcknowledge}) => {
  const [busy, setBusy] = useState('');
  const open = db.maintenance_tickets
    .filter((t) => t.status !== 'Resolved')
    .sort((a, b) => RANK[a.urgency] - RANK[b.urgency] || a.created_at.localeCompare(b.created_at));
  const fixed = db.maintenance_tickets
    .filter((t) => t.status === 'Resolved')
    .sort((a, b) => b.created_at.localeCompare(a.created_at));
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
      <Page title="Repairs" subtitle={open.length === 1 ? '1 open' : `${open.length} open`}>
        {open.length === 0 ? (
          <p className="text-copy">Nothing to fix right now.</p>
        ) : (
          <ul className="border-t border-hairline">
            {open.map((t) => {
              const {unit, lease, label} = where(t);
              const c = cases.find((c) => c.id === t.ticket_id);
              const messages = c?.messages ?? [];
              const photos = messages.flatMap((m) => m.photos ?? []);
              if (!messages.length && t.photo_url) photos.push(t.photo_url);
              const waiting = isWaiting(t, cases);
              const talk = messages.slice(1);
              return (
                <li key={t.ticket_id} className="border-b border-hairline py-6">
                  <div className="flex flex-wrap items-center gap-2">
                    {t.urgency === 'Emergency' && <Badge tone="danger">Emergency</Badge>}
                    {t.urgency === 'Low' && <Badge tone="neutral">Low urgency</Badge>}
                    <span className="text-meta text-subtext">{timeLabel(t.created_at)}</span>
                  </div>
                  <h2 className="mt-2 text-section break-words">{messages[0]?.text ?? t.issue_summary}</h2>
                  <p className="mt-1 text-label">{label}</p>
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
                      <summary className="flex min-h-12 items-center text-label font-medium underline underline-offset-4">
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
                  <div className="max-w-md">
                    <StatusSteps status={WORD[t.status]} />
                  </div>
                  <div className="mt-4 flex flex-wrap items-center gap-2">
                    {waiting && (
                      <button
                        type="button"
                        disabled={busy === t.ticket_id}
                        className={buttonClass('primary', 'min-h-12')}
                        onClick={() => act(t.ticket_id, () => onAcknowledge(t.ticket_id))}
                      >
                        I’m on it
                      </button>
                    )}
                    {t.status !== 'Dispatched' && (
                      <button
                        type="button"
                        disabled={busy === t.ticket_id}
                        className={buttonClass(waiting ? 'secondary' : 'primary', 'min-h-12')}
                        onClick={() => act(t.ticket_id, () => onStatus(t.ticket_id, 'Dispatched'))}
                      >
                        Mark scheduled
                      </button>
                    )}
                    <button
                      type="button"
                      disabled={busy === t.ticket_id}
                      className={buttonClass(t.status === 'Dispatched' && !waiting ? 'primary' : 'secondary', 'min-h-12')}
                      onClick={() => act(t.ticket_id, () => onStatus(t.ticket_id, 'Resolved'))}
                    >
                      Mark fixed
                    </button>
                    {lease?.tenant_phone && (
                      <a
                        href={`tel:${lease.tenant_phone.replace(/[^\d+]/g, '')}`}
                        className="inline-flex min-h-12 items-center px-2 text-label font-semibold underline underline-offset-4"
                      >
                        Call {lease.tenant_name}
                        <span className="sr-only"> in unit {unit?.unit_number}</span>
                      </a>
                    )}
                  </div>
                </li>
              );
            })}
          </ul>
        )}
        {fixed.length > 0 && (
          <details className="mt-6 pb-8">
            <summary className="flex min-h-12 items-center text-section font-semibold underline underline-offset-4">
              Fixed ({fixed.length})
            </summary>
            <ul className="divide-y divide-hairline">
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
