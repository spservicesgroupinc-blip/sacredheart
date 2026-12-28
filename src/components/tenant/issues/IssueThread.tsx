import React, {useState} from 'react';
import type {Issue} from '../../../../automation/issues';
import {useChatViewport} from '../../../hooks/useChatViewport';
import type {Outgoing} from '../../../hooks/useOutbox';
import {useStickToBottom} from '../../../hooks/useStickToBottom';
import {isDanger} from '../../../lib/danger';
import {buttonClass} from '../../ui/controls';
import {Composer} from '../chat/Composer';
import {MessageRow, TypingRow} from '../chat/MessageRow';
import {buildThread, PHOTO_ONLY} from '../chat/thread';
import {SafetyNotice} from './SafetyNotice';
import {StatusSteps} from './StatusSteps';

interface IssueThreadProps {
  /** Missing until a new report has been saved. */
  issue?: Issue;
  outbox: Outgoing[];
  onSend: (text: string, photo?: string) => void;
  onRetry: (item: Outgoing) => void;
  onDiscard: (item: Outgoing) => void;
  onBack: () => void;
}

export const IssueThread: React.FC<IssueThreadProps> = ({
  issue,
  outbox,
  onSend,
  onRetry,
  onDiscard,
  onBack,
}) => {
  useChatViewport();
  const {scroller, content, away, toBottom} = useStickToBottom();
  const {entries, replying} = buildThread(issue?.messages ?? [], outbox);
  const [old] = useState(() => new Set(issue ? entries.map((e) => e.key) : []));
  const lastMine = entries.findLast((e) => e.message.role === 'tenant');
  const fixed = issue?.status === 'Fixed';
  const danger =
    !fixed && (issue?.danger || entries.some((e) => e.message.role === 'tenant' && isDanger(e.message.text)));

  return (
    <section aria-label="Your report" className="flex min-h-0 flex-1 flex-col">
      <header className="shrink-0 border-b border-hairline px-4 py-2 md:py-4">
        <div className="mx-auto max-w-3xl">
          <div className="flex items-center justify-between gap-4">
            <h1 className="line-clamp-2 min-w-0 text-section">
              {issue?.summary ?? outbox[0]?.text ?? 'Your report'}
            </h1>
            <button type="button" onClick={onBack} className={buttonClass('secondary', 'shrink-0')}>
              All reports
            </button>
          </div>
          {issue && <StatusSteps status={issue.status} />}
        </div>
      </header>
      <div className="relative min-h-0 flex-1">
        <div
          ref={scroller}
          tabIndex={0}
          role="region"
          aria-label="Conversation"
          className="h-full overflow-y-auto overscroll-contain px-4 -outline-offset-4"
        >
          <div ref={content} className="mx-auto max-w-3xl pb-4">
            <ol role="log" aria-label="Messages">
              {entries.map((entry) => (
                <MessageRow
                  key={entry.key}
                  entry={entry}
                  isNew={!old.has(entry.key)}
                  delivered={entry === lastMine && !entry.outgoing}
                  onRetry={() => entry.outgoing && onRetry(entry.outgoing)}
                  onDiscard={() => entry.outgoing && onDiscard(entry.outgoing)}
                />
              ))}
              {replying && <TypingRow />}
            </ol>
            {danger && (
              <div className="mt-4">
                <SafetyNotice />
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
      {fixed ? (
        <p className="shrink-0 border-t border-hairline px-4 py-4 text-center text-label">
          This is fixed. If it comes back, report a new issue.
        </p>
      ) : (
        issue && (
          <Composer
            lease={issue.id}
            onClearAbout={() => {}}
            onSend={(text, photo) => {
              onSend(text || PHOTO_ONLY, photo);
              toBottom();
            }}
          />
        )
      )}
    </section>
  );
};
