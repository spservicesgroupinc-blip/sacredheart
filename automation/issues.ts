import type {ChatMessage, Lease, MaintenanceTicket} from '../src/types/pm.ts';
import {isAllClear, isDanger, isPressing, isWater, SAFETY} from '../src/lib/danger.ts';
import {day, queue, requireThat, uid, type Case, type State} from './engine.ts';

export const MAX_QUESTIONS = 2;
export const MAX_PHOTOS = 4;
const image = /^data:image\/(jpeg|png|webp);base64,[\w+/=]+$/;

/** What the AI may decide: how urgent it sounds, and one short question. Never advice. */
export type Sorted = {urgency?: MaintenanceTicket['urgency']; question?: string};
export type Issue = {
  id: string;
  summary: string;
  status: 'Received' | 'Scheduled' | 'Fixed';
  urgent: boolean;
  danger: boolean;
  created: string;
  messages: ChatMessage[];
};

const words = {New: 'Received', 'Needs Approval': 'Received', Dispatched: 'Scheduled', Resolved: 'Fixed'} as const;
export const statusWord = (t: MaintenanceTicket) => words[t.status];

const ticketOf = (s: State, id: string) => s.db.maintenance_tickets.find((t) => t.ticket_id === id);
const say = (c: Case, text: string, now: number) =>
  c.messages!.push({id: uid(), role: 'assistant', text, timestamp: new Date(now).toISOString()});
const unitOf = (s: State, leaseId: string) => {
  const l = s.db.leases.find((l) => l.lease_id === leaseId);
  return s.db.properties_units.find((u) => u.unit_id === l?.unit_id);
};

function firstMessage(t: MaintenanceTicket): ChatMessage {
  return {
    id: t.ticket_id,
    role: 'tenant',
    text: t.issue_summary,
    timestamp: t.created_at,
    ...(t.photo_url && {photos: [t.photo_url]}),
  };
}
/** Repairs that were here before reports had a conversation get one the first time it is needed. */
function caseFor(s: State, t: MaintenanceTicket, now: number): Case {
  let c = s.cases.find((c) => c.id === t.ticket_id);
  if (!c) {
    const created = Date.parse(t.created_at);
    c = {
      id: t.ticket_id,
      lease: t.lease_id,
      category: 'Repair',
      subject: t.issue_summary,
      notes: [],
      created,
      status: 'Open',
      urgent: t.urgency === 'Emergency',
      deadline: created + day,
      questions: MAX_QUESTIONS,
      // Already scheduled means already answered. Otherwise the wait for an answer starts now.
      ...(t.status === 'Dispatched' ? {ack: created} : {raised: now}),
    };
    s.cases.unshift(c);
  }
  c.messages ??= [firstMessage(t)];
  return c;
}

/** Whether alerts leave the app. Without email, the landlord only sees them by opening it. */
const alerted = (emailed: boolean) =>
  emailed
    ? ' Your landlord is being alerted now.'
    : ' Your landlord can see this in the app. Call them too, in case they are not looking.';

function alarm(s: State, c: Case, label: string, words: string, now: number, keepAnswer = false) {
  const t = ticketOf(s, c.id)!;
  t.urgency = 'Emergency';
  c.urgent = true;
  c.alarm = words.slice(0, 200);
  if (!keepAnswer) {
    c.ack = undefined;
    c.raised = now;
  }
  const unit = unitOf(s, c.lease);
  queue(
    s,
    'Alert',
    c.lease,
    `alarm:${c.id}:${c.messages!.length}`,
    `${label} at ${unit?.property_name}, Unit ${unit?.unit_number}: ${c.alarm}`,
    now,
    c.id,
  );
}
const shutoff = (s: State, c: Case, text: string) => {
  const where = unitOf(s, c.lease)?.shutoff_valve_location;
  // Never send someone back inside for a water valve when the danger is something else.
  const other = /\b(gas|propane|fire|flames?|smok\w*|carbon monoxide|spark\w*|burn\w*|outlet|electric\w*|shock\w*)\b/i;
  return isWater(text) && !other.test(text) && where ? where : '';
};

/** The tenant's own words name a danger. Every such message gets the safety words and a new alert. */
function dangerNow(s: State, c: Case, words: string, now: number, emailed: boolean) {
  c.danger = true;
  const valve = shutoff(s, c, words);
  say(
    c,
    SAFETY + alerted(emailed) + (valve ? ' Only if it is safe to reach, the water shutoff is here: ' + valve : ''),
    now,
  );
  alarm(s, c, 'Emergency', words, now);
}
/** Cannot wait, though nobody has to leave. */
function urgentNow(s: State, c: Case, words: string, now: number, emailed: boolean) {
  const valve = shutoff(s, c, words);
  say(
    c,
    'This is marked urgent.' + alerted(emailed) + (valve ? ' The water shutoff is here: ' + valve : ''),
    now,
  );
  alarm(s, c, 'Urgent repair', words, now);
}
function react(s: State, c: Case, words: string, now: number, emailed: boolean) {
  if (c.danger && c.ack && isAllClear(words)) return;
  if (isDanger(words)) dangerNow(s, c, words, now, emailed);
  else if (isPressing(words) && ticketOf(s, c.id)!.urgency !== 'Emergency')
    urgentNow(s, c, words, now, emailed);
}

function checkPhotos(photos: string[]) {
  requireThat(
    Array.isArray(photos) && photos.length <= MAX_PHOTOS && photos.every((p) => image.test(p)),
    `Add up to ${MAX_PHOTOS} photos.`,
  );
}
export function report(
  s: State,
  l: Lease,
  text: string,
  photos: string[],
  now: number,
  ref?: string,
  emailed = true,
) {
  requireThat(typeof text === 'string' && text.trim(), 'Describe the problem first.');
  requireThat(text.length <= 1000, 'Keep the description under 1,000 characters.');
  checkPhotos(photos);
  const stamp = new Date(now).toISOString();
  const c: Case = {
    id: 'TKT-' + uid().slice(0, 12),
    lease: l.lease_id,
    category: 'Repair',
    subject: text.trim().slice(0, 160),
    notes: [text.trim()],
    created: now,
    status: 'Open',
    urgent: false,
    deadline: now + day,
    questions: 0,
    messages: [{id: uid(), ref, role: 'tenant', text: text.trim(), timestamp: stamp, photos}],
  };
  s.cases.unshift(c);
  s.db.maintenance_tickets.unshift({
    ticket_id: c.id,
    lease_id: l.lease_id,
    unit_id: l.unit_id,
    created_at: stamp,
    issue_summary: c.subject,
    ai_triage_notes: '',
    urgency: 'Normal',
    photo_url: photos[0] || '',
    status: 'New',
    assigned_vendor: '',
    estimated_cost: 0,
  });
  react(s, c, text.trim(), now, emailed);
  queue(s, 'Ticket', l.lease_id, 'ticket:' + c.id, `We received your report: “${c.subject}”`, now, c.id);
  return c;
}

export function reply(
  s: State,
  lease: string,
  id: string,
  text: string,
  now: number,
  ref?: string,
  photos: string[] = [],
  emailed = true,
) {
  const t = ticketOf(s, id);
  requireThat(t && t.lease_id === lease, 'Report not found');
  requireThat(t.status !== 'Resolved', 'This one is fixed. Report a new issue instead.');
  requireThat(typeof text === 'string' && text.trim() && text.length <= 1000, 'Write a short reply first.');
  checkPhotos(photos);
  const c = caseFor(s, t, now);
  c.notes.push(text.trim());
  c.messages!.push({
    id: uid(),
    ref,
    role: 'tenant',
    text: text.trim(),
    timestamp: new Date(now).toISOString(),
    photos,
  });
  react(s, c, text.trim(), now, emailed);
  return c;
}

/** Uses the AI's view of a report, whenever it arrives. `asked` is when the AI was given the words. */
export function applySort(
  s: State,
  id: string,
  sorted: Sorted | undefined,
  now: number,
  asked = now,
  emailed = true,
) {
  const t = ticketOf(s, id);
  const c = s.cases.find((c) => c.id === id);
  if (!t || !c?.messages || !sorted?.urgency || t.status === 'Resolved') return;
  if (sorted.urgency !== 'Emergency') {
    if (t.urgency !== 'Emergency') t.urgency = sorted.urgency;
    return;
  }
  if (c.danger) return;
  c.danger = true;
  say(
    c,
    'This could be dangerous. If anyone is at risk, get to safety and call 911.' + alerted(emailed),
    now,
  );
  const words = c.messages.findLast((m) => m.role === 'tenant')?.text ?? c.subject;
  // A slow answer must not undo what the landlord did in the meantime.
  alarm(s, c, 'Possible emergency', words, now, !!c.ack && c.ack >= asked);
}

/** Only a short, plain question gets through. Anything that reads like advice does not. */
export function safeQuestion(q: unknown) {
  if (typeof q !== 'string') return '';
  const text = q.trim();
  return text.length <= 140 &&
    /^[^?!.\n]+\?$/.test(text) &&
    !/\b(try|turn|shut|open|remove|unscrew|reset|flip|unplug|switch|touch|press|password|ssn|card)\b/i.test(text)
    ? text
    : '';
}
function builtIn(text: string) {
  const placed =
    /\b(kitchen|bath\w*|bed\w*|living|laundry|hall\w*|closet|garage|porch|patio|balcony|basement|attic|room|toilet|shower)\b/i.test(
      text,
    );
  if (isWater(text))
    return placed ? 'Is water still coming out?' : 'Is water still coming out, and which room is it in?';
  if (/\b(outlet|light|power|electric\w*|breaker|switch)\b/i.test(text))
    return 'Is it just one outlet or light, or several?';
  if (/\b(heat\w*|ac|a\/c|air|hvac|thermostat|furnace|cold|hot)\b/i.test(text))
    return 'Is it not working at all, or working but not well?';
  return placed ? 'When did it start?' : 'Which room is it in, and when did it start?';
}
/** The next thing said to the tenant: a question, or a thank you once there is enough. */
export function followUp(s: State, id: string, question: unknown, now: number) {
  const c = s.cases.find((c) => c.id === id);
  if (!c?.messages || c.closed || c.danger || c.finished) return;
  if (ticketOf(s, id)?.status === 'Dispatched') {
    c.finished = true;
    say(c, 'Thanks. This is added for your landlord. The repair is already scheduled.', now);
    return;
  }
  const asked = c.questions ?? 0;
  const already = new Set(c.messages.map((m) => m.text));
  const next = asked >= MAX_QUESTIONS ? '' : safeQuestion(question) || (asked === 0 ? builtIn(c.subject) : '');
  if (next && !already.has(next)) {
    c.questions = asked + 1;
    say(c, next, now);
  } else {
    c.finished = true;
    say(c, 'Thanks. Your landlord has everything. You’ll get an alert when this is scheduled.', now);
  }
}

export function acknowledge(s: State, id: string, now: number) {
  const t = ticketOf(s, id);
  requireThat(t, 'Repair not found');
  caseFor(s, t, now).ack = now;
}
export function setRepair(s: State, id: string, status: string, now: number) {
  const t = ticketOf(s, id);
  requireThat(t && (status === 'Dispatched' || status === 'Resolved'), 'Choose Scheduled or Fixed');
  if (t.status === status) return;
  requireThat(t.status !== 'Resolved', 'This repair is already fixed');
  const c = caseFor(s, t, now);
  t.status = status;
  c.status = statusWord(t);
  c.ack ??= now;
  if (status === 'Resolved') c.closed = now;
  const text = status === 'Resolved' ? 'is fixed' : 'is scheduled';
  queue(s, 'Update', t.lease_id, `repair:${id}:${status}`, `Your repair “${t.issue_summary}” ${text}.`, now, id);
}

/** What a tenant may see of their own repairs. Notes, contractors and costs stay with the landlord. */
export const issuesFor = (s: State, lease: string): Issue[] =>
  s.db.maintenance_tickets
    .filter((t) => t.lease_id === lease)
    .map((t) => ({
      id: t.ticket_id,
      summary: t.issue_summary,
      status: statusWord(t),
      urgent: t.urgency === 'Emergency',
      danger: !!s.cases.find((c) => c.id === t.ticket_id)?.danger,
      created: t.created_at,
      messages: s.cases.find((c) => c.id === t.ticket_id)?.messages ?? [firstMessage(t)],
    }));
