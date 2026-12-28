import React, {useRef, useState} from 'react';
import type {Issue} from '../../../../automation/issues';
import type {Outgoing} from '../../../hooks/useOutbox';
import {compressImageFile} from '../../../lib/compressImage';
import {isDanger} from '../../../lib/danger';
import {buttonClass, inputClass, labelClass, Page} from '../../ui/controls';
import {timeLabel} from '../chat/thread';
import {SafetyNotice} from './SafetyNotice';

const MAX_PHOTOS = 4;
// Kept while the tenant looks at another screen.
let draft: {text: string; photos: string[]} = {text: '', photos: []};
export const clearReportDraft = () => {
  draft = {text: '', photos: []};
};

interface ReportIssueProps {
  issues: Issue[];
  /** Reports still on their way, or that did not get through. */
  unsent: Outgoing[];
  onSend: (text: string, photos: string[]) => void;
  onOpen: (id: string) => void;
}

export const ReportIssue: React.FC<ReportIssueProps> = ({issues, unsent, onSend, onOpen}) => {
  const [text, setText] = useState(draft.text);
  const [photos, setPhotos] = useState(draft.photos);
  const [problem, setProblem] = useState('');
  const [adding, setAdding] = useState(false);
  const file = useRef<HTMLInputElement>(null);
  const box = useRef<HTMLTextAreaElement>(null);
  draft = {text, photos};

  const attach = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const chosen = [...(e.target.files ?? [])].slice(0, MAX_PHOTOS - photos.length);
    e.target.value = '';
    setProblem('');
    setAdding(true);
    for (const one of chosen) {
      try {
        const {dataUrl} = await compressImageFile(one);
        setPhotos((all) => [...all, dataUrl].slice(0, MAX_PHOTOS));
      } catch (err) {
        setProblem(err instanceof Error ? err.message : 'That photo could not be added.');
      }
    }
    setAdding(false);
  };

  return (
    <div className="mx-auto flex w-full max-w-3xl flex-1">
      <Page title="Report an issue">
        <form
          className="space-y-4"
          onSubmit={(e) => {
            e.preventDefault();
            if (!text.trim()) {
              setProblem('Describe the problem first.');
              box.current?.focus();
              return;
            }
            if (adding) return;
            onSend(text.trim(), photos);
          }}
        >
          {isDanger(text) && <SafetyNotice note="Once you are safe, send this so your landlord is alerted." />}
          <div className="panel space-y-4 p-4 md:p-6">
            <div>
              <label htmlFor="issue" className={labelClass}>
                What’s wrong, and where?
              </label>
              <textarea
                ref={box}
                id="issue"
                rows={4}
                maxLength={1000}
                value={text}
                aria-invalid={problem && !text.trim() ? true : undefined}
                aria-describedby={problem ? 'issue-problem' : undefined}
                onChange={(e) => {
                  setText(e.target.value);
                  setProblem('');
                }}
                className={inputClass(Boolean(problem))}
              />
            </div>
            {photos.length > 0 && (
              <ul className="flex flex-wrap gap-3">
                {photos.map((src, i) => (
                  <li key={src.slice(-40) + i}>
                    <img src={src} alt={`Photo ${i + 1}`} className="size-24 rounded-control object-cover" />
                    <button
                      type="button"
                      aria-label={`Remove photo ${i + 1}`}
                      className="min-h-11 text-label font-medium underline underline-offset-4"
                      onClick={() => setPhotos((all) => all.filter((_, n) => n !== i))}
                    >
                      Remove
                    </button>
                  </li>
                ))}
              </ul>
            )}
            {problem && (
              <p id="issue-problem" role="alert" className="text-label text-danger">
                {problem}
              </p>
            )}
          </div>
          <input ref={file} type="file" accept="image/*" multiple hidden onChange={attach} />
          <div className="flex flex-col gap-2 sm:flex-row">
            <button
              type="button"
              disabled={adding || photos.length >= MAX_PHOTOS}
              className={buttonClass('secondary')}
              onClick={() => file.current?.click()}
            >
              {adding ? 'Adding photos…' : photos.length ? `Add another photo (${photos.length} of ${MAX_PHOTOS})` : 'Add photos'}
            </button>
            <button type="submit" disabled={adding} className={buttonClass('primary', 'sm:min-w-48')}>
              Send report
            </button>
          </div>
        </form>

        <section aria-labelledby="reports" className="mt-12 pb-8">
          <h2 id="reports" className="text-section">
            Your reports
          </h2>
          {issues.length + unsent.length === 0 ? (
            <p className="mt-2 text-label text-subtext">Nothing reported yet.</p>
          ) : (
            <ul className="panel mt-2 divide-y divide-hairline">
              {unsent.map((o) => (
                <li key={o.ref}>
                  <button
                    type="button"
                    onClick={() => onOpen(o.ref)}
                    className="flex min-h-16 w-full items-center justify-between gap-4 px-4 py-3 text-left hover:bg-neutral md:px-6"
                  >
                    <span className="min-w-0 text-label font-medium break-words text-heading">{o.text}</span>
                    <span className={`chip shrink-0 ${o.status === 'failed' ? 'chip-late' : ''}`}>
                      {o.status === 'failed' ? 'Not sent' : 'Sending…'}
                    </span>
                  </button>
                </li>
              ))}
              {issues.map((i) => (
                <li key={i.id}>
                  <button
                    type="button"
                    onClick={() => onOpen(i.id)}
                    className="flex min-h-16 w-full items-center justify-between gap-4 px-4 py-3 text-left hover:bg-neutral md:px-6"
                  >
                    <span className="min-w-0">
                      <span className="block text-label font-medium break-words text-heading">{i.summary}</span>
                      <span className="block text-meta text-subtext">{timeLabel(i.created)}</span>
                    </span>
                    <span
                      className={`chip shrink-0 ${
                        i.status === 'Fixed' ? 'chip-good' : i.status === 'Scheduled' ? 'chip-brand' : ''
                      }`}
                    >
                      {i.status}
                    </span>
                  </button>
                </li>
              ))}
            </ul>
          )}
        </section>
      </Page>
    </div>
  );
};
