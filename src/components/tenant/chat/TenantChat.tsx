import React, {useRef, useState} from 'react';
import type {Case} from '../../../../automation/engine';
import {useChatViewport} from '../../../hooks/useChatViewport';
import type {Outgoing} from '../../../hooks/useOutbox';
import {useStickToBottom} from '../../../hooks/useStickToBottom';
import type {ChatMessage, Lease, PropertyUnit} from '../../../types/pm';
import {buttonClass} from '../../ui/controls';
import {Sheet} from '../../ui/Sheet';
import {Composer} from './Composer';
import {MessageRow, TypingRow} from './MessageRow';
import {buildThread, PHOTO_ONLY, timeLabel} from './thread';

// Questions go straight out. Reports open a request, so they fill the box to be finished first.
const QUESTIONS = ['How much do I owe?', 'Can I have a dog?', 'When is trash pickup?'];
const REPORTS = [
  {label: 'Report a repair', start: 'I need a repair: '},
  {label: 'Tell us you paid', start: 'I paid $'},
];

interface TenantChatProps {
  unit: PropertyUnit;
  lease: Lease;
  messages: ChatMessage[];
  requests: Case[];
  outbox: Outgoing[];
  target: string;
  readOnly: boolean;
  onTarget: (id: string) => void;
  onSend: (text: string, photo?: string) => void;
  onRetry: (item: Outgoing) => void;
  onDiscard: (ref: string) => void;
}

export const TenantChat: React.FC<TenantChatProps> = ({
  unit,
  lease,
  messages,
  requests,
  outbox,
  target,
  readOnly,
  onTarget,
  onSend,
  onRetry,
  onDiscard,
}) => {
  useChatViewport();
  const {scroller, content, away, toBottom} = useStickToBottom();
  const fill = useRef<((text: string) => void) | null>(null);
  const [listOpen, setListOpen] = useState(false);
  const {entries, replying} = buildThread(messages, outbox);
  // Only what arrives while you watch slides in.
  const [old] = useState(() => new Set(entries.map((e) => e.key)));

  const lastMine = entries.findLast((e) => e.message.role === 'tenant');
  const latestAbout = new Map(entries.map((e) => [e.message.createdTicketId, e.key]));
  const openCount = requests.filter((r) => !r.closed).length;
  const send = (text: string, photo?: string) => {
    onSend(text || PHOTO_ONLY, photo);
    toBottom();
  };
  const replyTo = (id: string) => {
    onTarget(id);
    fill.current?.('');
  };

  return (
    <section aria-label="Messages" className="flex min-h-0 flex-1 flex-col">
      <header className="shrink-0 border-b border-hairline px-4 py-2 md:py-4">
        <div className="mx-auto flex max-w-3xl items-center justify-between gap-4">
          <div className="min-w-0">
            <h1 className="text-section">Assistant</h1>
            <p className="text-meta text-subtext">Unit {unit.unit_number}. Automated replies.</p>
          </div>
          {requests.length > 0 && (
            <button type="button" className={buttonClass('secondary')} onClick={() => setListOpen(true)}>
              Requests{openCount > 0 && ` (${openCount})`}
            </button>
          )}
        </div>
      </header>

      <div className="relative min-h-0 flex-1">
        <div
          ref={scroller}
          tabIndex={0}
          aria-label="Conversation"
          role="region"
          className="h-full overflow-y-auto overscroll-contain px-4 -outline-offset-4"
        >
          <div ref={content} className="mx-auto max-w-3xl pb-4">
            <p className="pt-4 text-center text-meta text-subtext">
              Check anything important with management.
            </p>
            {entries.length === 0 && (
              <h2 className="py-6 text-title">
                Hi {lease.tenant_name.split(' ')[0]}. What do you need?
              </h2>
            )}
            <ol role="log" aria-label="Messages">
              {entries.map((entry) => {
                const id = entry.message.createdTicketId;
                return (
                  <MessageRow
                    key={entry.key}
                    entry={entry}
                    isNew={!old.has(entry.key)}
                    delivered={entry === lastMine && !entry.outgoing}
                    request={
                      id && latestAbout.get(id) === entry.key
                        ? requests.find((r) => r.id === id)
                        : undefined
                    }
                    onReplyTo={readOnly ? undefined : replyTo}
                    onRetry={() => entry.outgoing && onRetry(entry.outgoing)}
                    onDiscard={() => entry.outgoing && onDiscard(entry.outgoing.ref)}
                  />
                );
              })}
              {replying && <TypingRow />}
            </ol>
            {entries.length === 0 && !readOnly && (
              <div role="group" aria-label="Suggestions" className="flex flex-wrap gap-2">
                {QUESTIONS.map((q) => (
                  <button key={q} type="button" className="suggestion" onClick={() => send(q)}>
                    {q}
                  </button>
                ))}
                {REPORTS.map(({label, start}) => (
                  <button
                    key={label}
                    type="button"
                    className="suggestion"
                    onClick={() => fill.current?.(start)}
                  >
                    {label}
                  </button>
                ))}
              </div>
            )}
          </div>
        </div>
        {away && (
          <button
            type="button"
            onClick={() => toBottom()}
            className={buttonClass(
              'secondary',
              'absolute bottom-3 left-1/2 -translate-x-1/2 !rounded-full border border-control',
            )}
          >
            Latest messages
          </button>
        )}
      </div>

      {readOnly ? (
        <p className="shrink-0 border-t border-hairline px-4 py-4 text-center text-label text-subtext">
          Preview only. The renter sends messages from their own account.
        </p>
      ) : (
        <Composer
          lease={lease.lease_id}
          about={requests.find((r) => r.id === target && !r.closed)?.subject}
          onClearAbout={() => onTarget('')}
          onSend={send}
          fill={fill}
        />
      )}

      {listOpen && (
        <Sheet title="Your requests" onClose={() => setListOpen(false)}>
          {(close) => (
            <ul>
              {requests.map((r) => (
                <li key={r.id} className="border-t border-hairline py-3">
                  <p className="font-medium break-words text-heading">{r.subject}</p>
                  <p className="text-meta text-subtext">
                    {r.category}, {r.status.toLowerCase()}. {timeLabel(new Date(r.created).toISOString())}
                  </p>
                  {!r.closed && !readOnly && (
                    <button
                      type="button"
                      className="min-h-11 text-label font-semibold text-heading underline underline-offset-4"
                      onClick={() => {
                        onTarget(r.id);
                        close();
                      }}
                    >
                      Add details
                    </button>
                  )}
                </li>
              ))}
            </ul>
          )}
        </Sheet>
      )}
    </section>
  );
};
