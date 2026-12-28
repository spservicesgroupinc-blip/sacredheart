import type {ChatMessage} from '../../../types/pm';
import type {Outgoing} from '../../../hooks/useOutbox';

export const PHOTO_ONLY = 'Photo of a problem in my unit.';
const GAP = 15 * 60000;

export interface Entry {
  key: string;
  message: ChatMessage;
  /** Set while the message is not yet saved. */
  outgoing?: Outgoing;
  /** Date line shown above, after a pause in the conversation. */
  heading?: string;
  /** First or last of a run from the same person. */
  first: boolean;
  last: boolean;
}

export function timeLabel(iso: string, now = new Date()) {
  const at = new Date(iso);
  if (Number.isNaN(at.getTime())) return '';
  const time = at.toLocaleTimeString('en-US', {hour: 'numeric', minute: '2-digit'});
  const midnight = (d: Date) => new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime();
  const days = Math.round((midnight(now) - midnight(at)) / 86400000);
  if (days === 0) return `Today ${time}`;
  if (days === 1) return `Yesterday ${time}`;
  if (days > 1 && days < 7) return `${at.toLocaleDateString('en-US', {weekday: 'long'})} ${time}`;
  const year = at.getFullYear() === now.getFullYear() ? undefined : 'numeric';
  return `${at.toLocaleDateString('en-US', {month: 'short', day: 'numeric', year})}, ${time}`;
}

/** Joins saved and unsaved messages into one list. A message keeps its key as it is saved. */
export function buildThread(messages: ChatMessage[], outbox: Outgoing[], now = new Date()) {
  const current = outbox.find((o) => o.status === 'sending');
  // Hold a very fast reply back until the typing bubble has had its moment.
  const arrived = current ? messages.findIndex((m) => m.ref === current.ref) : -1;
  const saved = arrived < 0 ? messages : messages.slice(0, arrived + 1);
  const refs = new Set(saved.map((m) => m.ref));
  const rows: Pick<Entry, 'key' | 'message' | 'outgoing'>[] = [
    ...saved.map((message) => ({key: message.ref ?? message.id, message})),
    ...outbox
      .filter((o) => !refs.has(o.ref))
      .map((outgoing) => ({
        key: outgoing.ref,
        outgoing,
        message: {
          id: outgoing.ref,
          role: 'tenant' as const,
          text: outgoing.text,
          photoDataUrl: outgoing.photo,
          photos: outgoing.photos,
          timestamp: outgoing.timestamp,
        },
      })),
  ];
  const at = (i: number) => Date.parse(rows[i].message.timestamp);
  const breaks = (i: number) => i === 0 || at(i) - at(i - 1) > GAP;
  const entries = rows.map<Entry>((row, i) => ({
    ...row,
    heading: breaks(i) ? timeLabel(row.message.timestamp, now) : undefined,
    first: breaks(i) || rows[i - 1].message.role !== row.message.role,
    last: i === rows.length - 1 || breaks(i + 1) || rows[i + 1].message.role !== row.message.role,
  }));
  return {entries, replying: !!current};
}
