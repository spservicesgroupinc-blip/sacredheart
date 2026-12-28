import React from 'react';
import type {Alert} from '../../Portfolio';
import {Page} from '../ui/controls';
import {timeLabel} from './chat/thread';

export const TenantAlerts: React.FC<{alerts: Alert[]; onOpenIssue: (id: string) => void}> = ({
  alerts,
  onOpenIssue,
}) => (
  <div className="mx-auto flex w-full max-w-3xl flex-1">
    <Page title="Alerts">
      {alerts.length === 0 ? (
        <p className="text-copy">Nothing yet. Rent reminders, receipts and repair updates show up here.</p>
      ) : (
        <ul className="divide-y divide-hairline border-y border-hairline">
          {alerts.map((a) => (
            <li key={a.id} className="py-4">
              <p className="flex flex-wrap justify-between gap-x-4 text-meta text-subtext">
                <strong className="font-semibold text-heading">{a.kind}</strong>
                {timeLabel(new Date(a.at).toISOString())}
              </p>
              <p className="mt-1 text-copy break-words">{a.text}</p>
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
          ))}
        </ul>
      )}
    </Page>
  </div>
);
