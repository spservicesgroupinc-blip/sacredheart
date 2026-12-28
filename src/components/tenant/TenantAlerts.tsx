import React from 'react';
import type {Alert} from '../../Portfolio';
import {isDanger} from '../../lib/danger';
import {Page} from '../ui/controls';
import {timeLabel} from './chat/thread';

/** State is a chip: amber while a payment is awaited, green once it is in. */
const chipFor = (a: Alert) =>
  a.kind === 'Receipt'
    ? 'chip chip-good'
    : a.kind === 'Rent'
      ? 'chip chip-part'
      : a.kind === 'Repair'
        ? 'chip chip-brand'
        : 'chip';

export const TenantAlerts: React.FC<{alerts: Alert[]; onOpenIssue: (id: string) => void}> = ({
  alerts,
  onOpenIssue,
}) => (
  <div className="mx-auto flex w-full max-w-3xl flex-1">
    <Page title="Alerts">
      {alerts.length === 0 ? (
        <p className="text-copy">Nothing yet. Rent reminders, receipts and repair updates show up here.</p>
      ) : (
        <ul className="space-y-2">
          {alerts.map((a) => {
            const emergency = a.kind === 'Repair' && isDanger(a.text);
            return (
              <li key={a.id} className="panel p-4">
                <p className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1">
                  <span className={emergency ? 'chip chip-solid' : chipFor(a)}>
                    {emergency ? 'Emergency' : a.kind}
                  </span>
                  <span className="text-meta text-subtext">{timeLabel(new Date(a.at).toISOString())}</span>
                </p>
                <p className="mt-2 text-copy break-words">{a.text}</p>
                {a.ticket && (
                  <button
                    type="button"
                    className="min-h-11 text-label font-semibold text-heading underline underline-offset-4"
                    onClick={() => onOpenIssue(a.ticket!)}
                  >
                    See this report
                  </button>
                )}
              </li>
            );
          })}
        </ul>
      )}
    </Page>
  </div>
);
