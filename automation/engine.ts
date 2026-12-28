import {randomUUID} from 'node:crypto';
import type {PMDatabase, Lease, ChatMessage, RentLedgerEntry} from '../src/types/pm.ts';
import {calculateLeaseBalance} from '../src/lib/pmEngine.ts';
import {features} from '../src/lib/features.ts';
import {dueOn, isRent, rentStatus, shiftDays as shift, shortDate, unpaidRent} from '../src/lib/rent.ts';

export const defaults = {
  Upcoming: 'Automatic',
  Due: 'Automatic',
  Overdue: 'Automatic',
  Receipt: 'Automatic',
  Partial: 'Automatic',
  Fee: 'Automatic',
  Renewal: 'Automatic',
  Ticket: 'Automatic',
  Update: 'Automatic',
  'Pay or Quit': 'Approval',
  Eviction: 'Approval',
  'Entry Notice': 'Approval',
};
export type Kind = keyof typeof defaults | 'Alert' | 'Digest' | 'Backup';
export type Mail = {
  id: string;
  key: string;
  kind: Kind;
  lease: string;
  text: string;
  at: number;
  status: string;
  ticket?: string;
  balance?: number;
  tries: number;
  next: number;
  provider?: string;
  recipient?: string;
  reason?: string;
};
export type Case = {
  id: string;
  lease: string;
  category: string;
  subject: string;
  notes: string[];
  created: number;
  status: string;
  urgent: boolean;
  ack?: number;
  closed?: number;
  amount?: number;
  method?: string;
  photo?: string;
  deadline: number;
  /** Set on repairs reported since reports became conversations. See issues.ts. */
  messages?: ChatMessage[];
  questions?: number;
  finished?: boolean;
  danger?: boolean;
  raised?: number;
  /** The tenant's words that raised the alarm. */
  alarm?: string;
};
/** "Did they pay another way?" A late fee waits here until the landlord answers. */
export type LateFeeQuestion = {
  key: string;
  lease: string;
  cycle: string;
  amount: number;
  asked: number;
  added?: number;
};
export type State = {
  db: PMDatabase;
  chats: Record<string, ChatMessage[]>;
  cases: Case[];
  mail: Mail[];
  rules: Record<string, string>;
  lead: number;
  seen: string[];
  audit: string[];
  pending: Record<
    string,
    {
      lease: string;
      cents: number;
      until: number;
      url?: string;
      intent?: string;
      paid?: boolean;
      reversed?: number;
      failed?: boolean;
      /** Finished on Stripe's page and waiting for the bank. */
      submitted?: boolean;
    }
  >;
  start: string;
  /** Missing from databases saved before late fees needed an answer. */
  lateFees?: LateFeeQuestion[];
};
export const day = 86400000;
export const uid = () => randomUUID();
export const money = (n: number) =>
  '$' + n.toLocaleString('en-US', {minimumFractionDigits: 2, maximumFractionDigits: 2});
export function date(now: number) {
  return new Intl.DateTimeFormat('sv-SE', {timeZone: process.env.PM_ZONE || 'America/Chicago'}).format(
    now,
  );
}
export function init(db: PMDatabase, now = Date.now()): State {
  return {
    db,
    chats: {},
    cases: [],
    mail: [],
    rules: {...defaults},
    lead: 5,
    seen: [],
    audit: [],
    pending: {},
    start: date(now),
  };
}
export const balance = (s: State, id: string) => calculateLeaseBalance(id, s.db.rent_ledger);
export function requireThat(value: unknown, message = 'Invalid request'): asserts value {
  if (!value) throw new Error(message);
}
export const claim = (s: State, id: string) =>
  s.cases.find((t) => t.lease === id && t.category === 'Payment verification' && !t.closed);
export function held(s: State, id: string, now: number, penalty = false) {
  const c = features.verification ? claim(s, id) : undefined;
  return Boolean(
    (c && (penalty || now < c.created + day)) ||
    Object.values(s.pending).some((p) => p.lease === id && !p.paid && !p.failed && p.until > now),
  );
}
export function queue(
  s: State,
  kind: Kind,
  lease: string,
  key: string,
  text: string,
  now: number,
  ticket?: string,
  amount?: number,
) {
  if (s.mail.some((m) => m.key === key)) return;
  const rule = s.rules[kind] || 'Automatic';
  // Nobody can approve a draft while the approval screen is hidden.
  const mode = rule === 'Approval' && !features.history ? 'Automatic' : rule;
  if (mode === 'Disabled') return;
  const review = mode === 'Approval' || ['Pay or Quit', 'Eviction', 'Entry Notice'].includes(kind);
  s.mail.push({
    kind,
    lease,
    key,
    id: uid(),
    text,
    at: now,
    ticket,
    balance: amount,
    tries: 0,
    next: now,
    status: review ? 'Approval' : 'Queued',
  });
  if (review) queue(s, 'Alert', lease, 'review:' + key, 'Review the ' + kind + ' draft.', now, ticket);
}
export function eligible(s: State, m: Mail, now: number) {
  if (s.rules[m.kind] === 'Disabled') return false;
  if (m.kind === 'Backup' && s.cases.some((c) => c.id === m.ticket && (c.ack || c.closed))) return false;
  if (m.kind === 'Alert' && m.ticket && s.cases.some((c) => c.id === m.ticket && c.closed)) return false;
  if (['Due', 'Upcoming', 'Overdue', 'Fee', 'Pay or Quit', 'Eviction'].includes(m.kind)) {
    const penalty = !['Due', 'Upcoming', 'Overdue'].includes(m.kind);
    if (held(s, m.lease, now, penalty) || date(now) !== date(m.at)) return false;
    const due = balance(s, m.lease);
    if (m.balance !== undefined && m.balance !== due) return false;
    if (m.kind !== 'Upcoming' && due <= 0) return false;
  }
  return true;
}
export function addEntry(s: State, row: RentLedgerEntry, now: number) {
  requireThat(
    s.db.leases.some((l) => l.lease_id === row.lease_id) &&
      Number.isFinite(row.amount) &&
      row.amount > 0 &&
      row.amount <= 10000000 &&
      Number(row.amount.toFixed(2)) === row.amount &&
      /^\d{4}-\d\d-\d\d$/.test(row.date),
  );
  if (s.db.rent_ledger.some((e) => e.entry_id === row.entry_id)) return;
  s.db.rent_ledger.push(row);
  if (row.type === 'Payment') {
    const left = balance(s, row.lease_id);
    queue(
      s,
      left > 0 ? 'Partial' : 'Receipt',
      row.lease_id,
      'receipt:' + row.entry_id,
      'We received your ' +
        (row.payment_method === 'Online' ? 'online' : row.payment_method.toLowerCase()) +
        ' payment of ' +
        money(row.amount) +
        '. ' +
        (left > 0
          ? 'You still owe ' + money(left) + '.'
          : left < 0
            ? 'You have a credit of ' + money(-left) + '.'
            : 'You are paid in full.'),
      now,
    );
    for (const m of s.mail)
      if (m.lease === row.lease_id && ['Approval', 'Queued'].includes(m.status) && !eligible(s, m, now))
        m.status = 'Cancelled';
    settleQuestions(s);
  }
}
/** Nothing left to ask once the balance is paid. */
function settleQuestions(s: State) {
  s.lateFees = s.lateFees?.filter((q) => q.added || unpaidRent(ledger(s, q.lease), q.cycle) > 0);
}
const ledger = (s: State, lease: string) => s.db.rent_ledger.filter((e) => e.lease_id === lease);
/** The only way a late fee is ever added: the landlord said they did not pay another way. */
export function addLateFee(s: State, key: string, now: number) {
  const q = s.lateFees?.find((q) => q.key === key);
  requireThat(q && !q.added, 'This question was already answered');
  requireThat(
    !held(s, q.lease, now, true),
    'This tenant’s online payment is still being confirmed. Wait for it to finish.',
  );
  requireThat(unpaidRent(ledger(s, q.lease), q.cycle) > 0, 'That month’s rent is paid');
  q.added = now;
  addEntry(
    s,
    {
      entry_id: key,
      lease_id: q.lease,
      date: date(now),
      type: 'Late Fee',
      amount: q.amount,
      payment_method: 'System',
      notes: 'Late fee for ' + q.cycle,
      receipt_url: '',
    },
    now,
  );
  const owed = balance(s, q.lease);
  queue(
    s,
    'Fee',
    q.lease,
    key,
    'A late fee of ' + money(q.amount) + ' was added. You owe ' + money(owed) + '.',
    now,
    undefined,
    owed,
  );
}
export function decide(
  s: State,
  id: string,
  action: string,
  now: number,
  amount?: number,
  method?: string,
  reply?: string,
) {
  const t = s.cases.find((c) => c.id === id && !c.closed);
  requireThat(t, 'Ticket already closed or missing');
  if (action === 'ack') {
    t.ack = now;
    return;
  }
  const payment = t.category === 'Payment verification';
  requireThat(payment ? ['confirm', 'reject'].includes(action) : action === 'resolve');
  if (payment && action === 'confirm') {
    requireThat(['Cash', 'Zelle', 'Check', 'Other'].includes(method || ''), 'Choose a payment method');
    addEntry(
      s,
      {
        entry_id: 'verified:' + id,
        lease_id: t.lease,
        date: date(now),
        type: 'Payment',
        amount: amount!,
        payment_method: method as RentLedgerEntry['payment_method'],
        notes: 'Confirmed ' + id,
        receipt_url: '',
      },
      now,
    );
  }
  t.status = action === 'confirm' ? 'Confirmed' : action === 'reject' ? 'Rejected' : 'Resolved';
  t.closed = now;
  const result = payment
    ? action === 'confirm'
      ? 'Payment confirmed.'
      : 'Payment could not be verified. Please check the details and contact management.'
    : reply || 'Request resolved.';
  t.notes.push(result);
  (s.chats[t.lease] ??= []).push({
    role: 'assistant',
    text: 'About “' + t.subject + '”: ' + result,
    createdTicketId: t.id,
    id: uid(),
    timestamp: new Date(now).toISOString(),
  });
  queue(s, 'Update', t.lease, 'closed:' + id, result, now, id);
  const repair = s.db.maintenance_tickets.find((r) => r.ticket_id === id);
  if (repair) repair.status = 'Resolved';
}
export function emergency(text: string) {
  return /\b(emergency|fire|smoke|flood\w*|sparks?|gas leak|gas smell|smell gas|smell of gas|burning smell|gushing|no heat|cannot lock|can.t lock|carbon monoxide|burst pipe|actively leaking|sewage backup|immediate danger)\b/i.test(
    text,
  );
}
const topics: [RegExp, string][] = [
  [/\b(dispute|incorrect|wrong charge|overcharged|charged twice|double charge)/i, 'Billing dispute'],
  [
    /\b(extension|payment plan|extra time|pay later|another week|pay next|cannot pay|can.t pay|late payment request)/i,
    'Payment arrangement',
  ],
  [
    /\b(i |we )?(already |just )?(paid|sent (?:you |my |the )?(?:\$?\d|rent|payment)|made a payment|zelle[d]? you|dropped off (?:a |the )?check)\b|\bi (?:already )?sent \$?\d/i,
    'Payment verification',
  ],
  [/move.?out|moving out|vacat|end my lease/i, 'Move-out'],
  [/noise|noisy|complaint|too loud|harass|disturb/i, 'Complaint'],
  [
    /repair|leak|broken|(?<!\bam |\bi.m )\bbroke\b|burst|\bpipes?\b|smell|stink|plumb|toilet|outlet|stopped working|not working|won.t work|fix |clog|maintenance|mold|heater|thermostat/i,
    'Repair',
  ],
  [/renew|request|permission|change my lease|add .*lease/i, 'Lease request'],
];
const followUp = /^(it |still |also |this is |same |here is |here.s |the same |again )/i;
const greeting = /^(hello|hi|thanks|thank you)[!. ]*$/i;
/** True when the reply does not depend on the AI, so the renter should not wait for it. */
export const settled = (text: string, photo = '') =>
  !!photo || greeting.test(text) || followUp.test(text) || topics.some(([re]) => re.test(text));
/** The sentences of a lease summary about what was asked, or all of it when none stand out. */
function leasePart(summary: string, question: string) {
  const about = [/\b(pets?|dogs?|cats?)\b/i, /smok/i, /\b(lease end|vacate|renew)/i].find((re) => re.test(question));
  const found = about && summary.split(/(?<=\.)\s+/).filter((sentence) => about.test(sentence));
  return found?.length ? found.join(' ') : summary;
}
const DANGER =
  'If there is immediate danger, contact local emergency services now. Do not wait for a reply.';
/** The AI read an ordinary request as an emergency after the renter was answered. */
export function escalate(s: State, id: string, now: number) {
  const t = s.cases.find((c) => c.id === id);
  if (!t || t.urgent || t.closed) return false;
  t.urgent = true;
  const repair = s.db.maintenance_tickets.find((r) => r.ticket_id === id);
  if (repair) repair.urgency = 'Emergency';
  (s.chats[t.lease] ??= []).push({
    role: 'assistant',
    id: uid(),
    timestamp: new Date(now).toISOString(),
    text: 'This could be an emergency, so I’ve marked it urgent. ' + DANGER,
    createdTicketId: id,
  });
  queue(s, 'Alert', t.lease, 'urgent:' + id, t.category + ' may be an emergency.', now, id);
  return true;
}
export function chat(
  s: State,
  l: Lease,
  text: string,
  now: number,
  photo = '',
  reference = '',
  ai?: {reply?: string; category?: string; shouldCreateTicket?: boolean; emergencyAlertOwner?: boolean},
  ref?: string,
) {
  const id = l.lease_id;
  requireThat(
    typeof text === 'string' &&
      text.trim() &&
      text.length <= 3000 &&
      (!photo || /^data:image\/(jpeg|png|webp);base64,[\w+/=]+$/.test(photo)),
  );
  const log = (s.chats[id] ??= []);
  const stamp = new Date(now).toISOString();
  const open = s.cases.filter((c) => c.lease === id && !c.closed);
  const linked = open.find((c) => c.id === reference || text.includes(c.id));
  const last = open[0];
  const urgent = emergency(text) || !!ai?.emergencyAlertOwner;
  const status = /status|any updates?|what.s happening|where.*repair/i.test(text);
  const matched = topics.find(([re]) => re.test(text))?.[1];
  const isQuestion = /^(what|how|can |am |when |where |do |is |are |does |have |why )|\?$/i.test(text);
  // The assistant just asked where, when and for a photo, so a plain reply belongs to that repair.
  const answering =
    !urgent &&
    !matched &&
    !isQuestion &&
    last?.category === 'Repair' &&
    log.at(-1)?.createdTicketId === last.id;
  let category = urgent ? 'Emergency' : matched;
  if (
    !urgent &&
    category === 'Payment verification' &&
    /^(have i|did i|when|how much|what if)/i.test(text)
  )
    category = undefined;
  if (
    isQuestion &&
    !urgent &&
    /^(what|how|when|where|can i|am i|does)/i.test(text) &&
    /payment methods?|pay rent|pay by|pay with|rent due/i.test(text)
  )
    category = undefined;
  let answer = '',
    ticket: Case | undefined;
  const due = balance(s, id);
  if (!urgent && status) {
    const found =
      linked ||
      open.find((t) => !matched || t.category === matched) ||
      s.cases.find((t) => t.lease === id && (!matched || t.category === matched));
    answer = found
      ? 'Your request “' + found.subject + '” is marked ' + found.status.toLowerCase() + '.'
      : 'I can’t find a request like that. What is going on?';
  } else if (!category && /payment methods?|how (can|do) i pay|pay by|pay with/i.test(text)) {
    answer =
      'Home shows whether you can pay online. If you paid another way, tell me the amount, the date and how you paid, and management will check it.';
  } else if (
    !category &&
    /balance|^how much\W*$|how much.*(owe|rent|paid)|rent due|when.*rent|have i paid/i.test(text)
  ) {
    answer =
      (due > 0
        ? 'You owe ' + money(due) + '.'
        : due < 0
          ? 'You have a credit of ' + money(-due) + '.'
          : 'You don’t owe anything right now.') +
      ' Rent is ' +
      money(l.rent_amount) +
      ' a month, due on day ' +
      l.due_day +
      '.' +
      (claim(s, id) ? ' Management is still checking a payment you reported.' : '');
  } else if (
    !category &&
    !linked &&
    !photo &&
    isQuestion &&
    ai?.category === 'lease_qa' &&
    !ai.shouldCreateTicket &&
    ai.reply
  ) {
    answer = ai.reply;
  } else if (
    !category &&
    !linked &&
    !photo &&
    isQuestion &&
    /trash|recycl|utilit|garbage pickup/i.test(text) &&
    s.db.properties_units.find((u) => u.unit_id === l.unit_id)?.utility_notes
  ) {
    answer = 'Here is what I have for your unit: ' + s.db.properties_units.find((u) => u.unit_id === l.unit_id)?.utility_notes;
  } else if (
    !category &&
    !linked &&
    !photo &&
    isQuestion &&
    /pet|dog|cat|lease terms|lease end|smoking/i.test(text) &&
    l.lease_summary_text
  ) {
    answer = 'Here is what your lease summary says: ' + leasePart(l.lease_summary_text, text);
  } else if (!category && !linked && !photo && greeting.test(text)) {
    answer = /^t/i.test(text)
      ? 'You’re welcome.'
      : 'Hi. I can help with rent, your lease or a repair. What do you need?';
  } else {
    if (
      !category &&
      last &&
      (answering || followUp.test(text))
    )
      category = last.category;
    if (
      !category &&
      last?.category === 'Payment verification' &&
      /\$|zelle|cash|check|yesterday|today/i.test(text)
    )
      category = last.category;
    category ??= linked?.category || (photo || ai?.shouldCreateTicket ? 'Repair' : 'General request');
    const verify = category === 'Payment verification';
    if (
      verify &&
      !claim(s, id) &&
      s.cases.some(
        (c) =>
          c.lease === id &&
          c.category === category &&
          c.closed &&
          now < c.created + day &&
          c.subject === text.slice(0, 160),
      )
    ) {
      log.push(
        {role: 'tenant', id: uid(), ref, timestamp: stamp, text, photoDataUrl: photo},
        {
          role: 'assistant',
          id: uid(),
          timestamp: stamp,
          text: 'Management already reviewed that payment. Home shows your current balance.',
        },
      );
      return;
    }
    ticket = open.find(
      (c) =>
        c.category === category &&
        (verify ||
          c.id === linked?.id ||
          (!linked &&
            c.id === last?.id &&
            (answering || followUp.test(text))) ||
          c.subject === text.slice(0, 160)),
    );
    const added = !!ticket;
    if (!ticket) {
      const deadline = new Date(now + day);
      while ([0, 6].includes(deadline.getUTCDay())) deadline.setUTCDate(deadline.getUTCDate() + 1);
      ticket = {
        id: 'TKT-' + uid().slice(0, 12),
        lease: id,
        category,
        subject: text.slice(0, 160),
        notes: [],
        created: now,
        status: 'Open',
        urgent,
        deadline: +deadline,
      };
      s.cases.unshift(ticket);
      if (urgent || category === 'Repair')
        s.db.maintenance_tickets.unshift({
          ticket_id: ticket.id,
          lease_id: id,
          unit_id: l.unit_id,
          created_at: stamp,
          issue_summary: ticket.subject,
          ai_triage_notes: 'Reported in chat',
          urgency: urgent ? 'Emergency' : 'Normal',
          photo_url: photo,
          status: 'New',
          assigned_vendor: '',
          estimated_cost: 0,
        });
      if (
        urgent ||
        verify ||
        ['Payment arrangement', 'Billing dispute', 'Lease request', 'Move-out'].includes(category)
      )
        queue(s, 'Alert', id, 'new:' + ticket.id, category + ' needs attention.', now, ticket.id);
      queue(
        s,
        'Ticket',
        id,
        'ticket:' + ticket.id,
        'We received your request. Follow it in the renter portal.',
        now,
        ticket.id,
      );
    }
    ticket.notes.push(text);
    if (photo) ticket.photo = photo;
    if (verify) {
      const amount = text.replaceAll(',', '').match(/(?:\$|paid |sent |amount )\s*(\d+(?:\.\d\d?)?)/i);
      if (amount) ticket.amount = Number(amount[1]);
      ticket.method =
        ['Zelle', 'Cash', 'Check'].find((m) => text.toLowerCase().includes(m.toLowerCase())) ||
        ticket.method;
    }
    answer = urgent
      ? DANGER
      : verify
        ? 'Thanks. Management will check this payment, and your balance changes once they confirm it.' +
          (ticket.amount && ticket.method
            ? ''
            : ' If you left out the amount, the date or how you paid, send that too.')
        : added
          ? 'Thanks, I added that to your request.'
          : category === 'Repair'
            ? 'I’ve logged this as a repair for management to review. Where exactly is it, and when did it start? A photo helps too.'
            : 'I’ve passed this to management to review. Send anything else they should know.';
  }
  log.push(
    {role: 'tenant', id: uid(), ref, timestamp: stamp, text, photoDataUrl: photo},
    {role: 'assistant', id: uid(), timestamp: stamp, text: answer, createdTicketId: ticket?.id},
  );
  return ticket;
}
/** Whoever gets this may never have opened the app, so it has to stand on its own. */
function backupText(s: State, t: Case) {
  const l = s.db.leases.find((l) => l.lease_id === t.lease);
  const u = s.db.properties_units.find((u) => u.unit_id === l?.unit_id);
  return (
    `The landlord has not answered an emergency at ${u?.property_name}, Unit ${u?.unit_number}, ${u?.address}. ` +
    `${l?.tenant_name} wrote: “${t.alarm ?? t.subject}”. ` +
    `Call the tenant: ${l?.tenant_phone || 'no phone on file'}. If anyone is in danger, call 911.`
  );
}
export function run(s: State, now: number) {
  const today = date(now),
    month = today.slice(0, 7);
  for (const t of s.cases) {
    if (t.closed) continue;
    if (features.verification && t.category === 'Payment verification' && now >= t.created + day)
      queue(
        s,
        'Alert',
        t.lease,
        'expired:' + t.id,
        'Payment still unverified. Penalties remain on hold.',
        now,
        t.id,
      );
    else if (
      t.urgent &&
      !t.ack &&
      now >= (t.raised ?? t.created) + Number(process.env.PM_BACKUP_MINUTES || 15) * 60000
    )
      queue(
        s,
        'Backup',
        t.lease,
        // Each new alarm gets its own call for help.
        'backup:' + t.id + (t.raised ? ':' + t.raised : ''),
        backupText(s, t),
        now,
        t.id,
      );
    else if (features.history && !t.urgent && now >= t.deadline)
      queue(
        s,
        'Alert',
        t.lease,
        'stale:' + t.id,
        'Request still open after one business day.',
        now,
        t.id,
      );
  }
  for (const l of s.db.leases) {
    const id = l.lease_id;
    // Every month since the start, so a day the server was off never loses a month's rent.
    const from = l.start_date > s.start ? l.start_date : s.start;
    for (let ym = from.slice(0, 7); ym <= month; ym = shift(ym + '-28', 7).slice(0, 7)) {
      const due = dueOn(ym, l.due_day);
      if (due < from || due > today || due > l.end_date) continue;
      // Rent the landlord once added by hand counts too, whatever it was called.
      const billed = (e: RentLedgerEntry) =>
        isRent(e) || (e.type === 'Charge' && e.entry_id.startsWith('owner:') && e.amount === l.rent_amount);
      if (ledger(s, id).some((e) => billed(e) && e.date.startsWith(ym))) continue;
      addEntry(
        s,
        {
          entry_id: 'rent:' + id + due,
          lease_id: id,
          date: due,
          type: 'Charge',
          amount: l.rent_amount,
          payment_method: 'System',
          notes: 'Monthly rent',
          receipt_url: '',
        },
        now,
      );
    }
    if (today < l.start_date || today > l.end_date) continue;
    const
      due = dueOn(month, l.due_day);
    const upcoming = shift(today, s.lead);
    if (features.renewals && shift(today, 30) === l.end_date)
      queue(
        s,
        'Renewal',
        id,
        'renew:' + id + today,
        'Your lease ends on ' + l.end_date + '. Contact management about renewal.',
        now,
      );
    if (held(s, id, now)) continue;
    const amount = balance(s, id);
    const next =
      upcoming === dueOn(upcoming.slice(0, 7), l.due_day) &&
      upcoming <= l.end_date &&
      !ledger(s, id).some((e) => isRent(e) && e.date.startsWith(upcoming.slice(0, 7)));
    const cycle = today >= due ? due : dueOn(shift(month + '-01', -1).slice(0, 7), l.due_day);
    const age = (Date.parse(today) - Date.parse(cycle)) / day;
    if (cycle < l.start_date && today < due && !next) continue;
    if (
      amount > 0 &&
      cycle >= l.start_date &&
      cycle >= s.start &&
      age >= Math.max(1, l.grace_days) &&
      !held(s, id, now, true) &&
      features.notices &&
      s.rules['Pay or Quit'] !== 'Disabled'
    ) {
      const draftKey = 'formal:' + id + cycle;
      if (!s.mail.some((m) => m.key === draftKey)) {
        s.mail.push({
          id: uid(),
          key: draftKey,
          kind: 'Pay or Quit',
          status: 'Review only',
          lease: id,
          text: 'Review outstanding rent and local requirements before preparing any formal notice.',
          at: now,
          tries: 0,
          next: now,
        });
        queue(
          s,
          'Alert',
          id,
          'review:' + draftKey,
          'Formal notice review needed. Nothing has been issued.',
          now,
        );
      }
    }
    for (const e of ledger(s, id).filter(isRent)) {
      const key = 'fee:' + id + e.date;
      const late = (Date.parse(today) - Date.parse(e.date)) / day;
      if (
        l.late_fee_amount <= 0 ||
        e.date < s.start ||
        e.date < l.start_date ||
        late < Math.max(1, l.grace_days) ||
        s.lateFees?.some((q) => q.key === key) ||
        // A fee added late carries its own month in its id, so it does not count for this one.
        ledger(s, id).some(
          (f) =>
            f.type === 'Late Fee' &&
            (f.entry_id === key ||
              (!f.entry_id.startsWith('fee:') && f.date.startsWith(e.date.slice(0, 7)))),
        )
      )
        continue;
      const left = unpaidRent(ledger(s, id), e.date);
      if (left <= 0) continue;
      (s.lateFees ??= []).push({key, lease: id, cycle: e.date, amount: l.late_fee_amount, asked: now});
      queue(
        s,
        'Alert',
        id,
        'ask:' + key,
        `Did ${l.tenant_name} pay another way? ${money(left)} is unpaid for rent due ${shortDate(e.date)}. No late fee is added until you answer.`,
        now,
      );
    }
    const standing = rentStatus(l, ledger(s, id), today);
    if (next && amount + l.rent_amount > 0)
      queue(
        s,
        'Upcoming',
        id,
        'rent:' + id + today,
        'Your rent of ' +
          money(l.rent_amount) +
          ' is due ' +
          shortDate(upcoming) +
          '.' +
          (amount > 0
            ? ' You also owe ' + money(amount) + ' from before.'
            : amount < 0
              ? ' Your credit of ' + money(-amount) + ' will be used, so you will owe ' + money(amount + l.rent_amount) + '.'
              : ''),
        now,
        undefined,
        amount,
      );
    else if (
      amount > 0 &&
      !s.mail.some((m) => m.kind === 'Fee' && m.lease === id && date(m.at) === today) &&
      (age === 0 ||
        age % 7 === 1 ||
        s.cases.some(
          (t) =>
            features.verification &&
            t.lease === id &&
            !t.closed &&
            t.category === 'Payment verification' &&
            date(t.created + day) === today,
        ))
    )
      queue(
        s,
        age === 0 ? 'Due' : 'Overdue',
        id,
        'rent:' + id + today,
        standing.extrasOnly
          ? 'Your rent is paid, but you still owe ' + money(amount) + ' in other charges.'
          : standing.state === 'today'
            ? 'Your rent is due today. You owe ' + money(amount) + '.'
            : 'Your rent is overdue. You owe ' +
              money(amount) +
              '. The oldest part was due ' +
              shortDate(standing.date) +
              '.',
        now,
        undefined,
        amount,
      );
  }
  for (const m of s.mail)
    if (m.status === 'Review only' && balance(s, m.lease) <= 0) m.status = 'Cancelled';
  for (const m of s.mail)
    if (['Queued', 'Approval'].includes(m.status) && !eligible(s, m, now)) m.status = 'Cancelled';
  const hour = Number(
    new Intl.DateTimeFormat('en-GB', {
      hour: '2-digit',
      hourCycle: 'h23',
      timeZone: process.env.PM_ZONE || 'America/Chicago',
    }).format(now),
  );
  if (hour >= 18) {
    // Since the last summary, so an evening payment is in the next one.
    const last = s.mail.reduce((at, m) => (m.kind === 'Digest' && m.at > at ? m.at : at), 0) || now - day;
    const rows = s.mail
      .filter((m) => m.key.startsWith('receipt:') && m.at > last)
      .flatMap((m) => s.db.rent_ledger.filter((e) => 'receipt:' + e.entry_id === m.key));
    const owing = s.db.leases.map((l) => balance(s, l.lease_id)).filter((n) => n > 0);
    const open = s.db.maintenance_tickets.filter((t) => t.status !== 'Resolved');
    const emergencies = open.filter((t) => t.urgency === 'Emergency').length;
    const questions = s.lateFees?.filter((q) => !q.added).length ?? 0;
    const failed = s.mail.filter((m) => m.status === 'Failed' && date(m.at) === today).length;
    queue(
      s,
      'Digest',
      '',
      'digest:' + today,
      [
        'Collected since the last summary: ' + money(rows.reduce((n, e) => n + e.amount, 0)) + '.',
        'Still owed: ' + money(owing.reduce((n, x) => n + x, 0)) + ' by ' + owing.length + '.',
        'Open repairs: ' + open.length + (emergencies ? ', ' + emergencies + ' urgent' : '') + '.',
        questions && 'Late fee questions waiting: ' + questions + '.',
        failed && 'Emails that failed: ' + failed + '.',
      ]
        .filter(Boolean)
        .join(' '),
      now,
    );
  }
}
