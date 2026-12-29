import {sheetUrl} from './sheet.ts';
import {settingsFor} from '../src/lib/automationSettings.ts';
import test from 'node:test';
import assert from 'node:assert/strict';
import {createSeedDatabase} from '../src/data/seedDatabase.ts';
import {
  balance,
  init,
  run,
  chat,
  day,
  claim,
  decide,
  queue,
  eligible,
  held,
  addEntry,
  addLateFee,
  forecast,
  saveAutomations,
  settled,
  escalate,
} from './engine.ts';
import {view} from './api.ts';
import {settlement} from './providers.ts';
import type Stripe from 'stripe';

const start = Date.parse('2027-01-01T16:00:00Z');
function example() {
  const db = createSeedDatabase();
  db.leases = db.leases.slice(0, 1);
  const l = db.leases[0],
    id = l.lease_id;
  const s = init(db, start);
  run(s, start);
  return {s, l, id};
}
test('automatic fees require opt-in, apply only to future rent, and run once after any payment hold', () => {
  const {s, l, id} = example();
  const next = {...settingsFor(s), feeMode: 'Automatic' as const};
  assert.throws(() => saveAutomations(s, next, start, false), /Confirm/);
  assert.equal(s.automaticFrom, undefined);
  saveAutomations(s, next, start, true);
  assert.equal(s.automaticFrom, '2027-01-02');
  run(s, start + 5 * day);
  assert.equal(s.lateFees?.[0].added, undefined);
  const feb = start + 31 * day;
  run(s, feb + 4 * day);
  s.pending.test = {lease: id, cents: 500, until: feb + 6 * day};
  run(s, feb + 5 * day);
  const fees = () => s.db.rent_ledger.filter(row => row.lease_id === id && row.type === 'Late Fee');
  assert.equal(fees().length, 0);
  run(s, feb + 6 * day);
  run(s, feb + 7 * day);
  assert.equal(fees().length, 1);
  assert.equal(fees()[0].amount, l.late_fee_amount);
  assert.equal(fees()[0].entry_id, 'fee:' + id + '2027-02-01');
  assert.equal(s.mail.filter(m => m.kind === 'Fee').length, 1);
  assert.equal(s.lateFees?.filter(q => !q.added).length, 1);
});

test('off withdraws unanswered fee questions and blocks previously open controls', () => {
  const {s} = example();
  run(s, start + 5 * day);
  const key = s.lateFees![0].key;
  saveAutomations(s, {...settingsFor(s), feeMode: 'Off'}, start + 5 * day, false);
  run(s, start + 6 * day);
  assert.equal(s.lateFees!.length, 0);
  assert.throws(() => addLateFee(s, key, start + 6 * day), /off/);
});

test('a forecast models new settings without mutating the portfolio or sending messages', () => {
  const {s, l} = example();
  const before = structuredClone(s);
  const settings = settingsFor(s);
  const now = start + 26 * day;
  const days = forecast(s, {...settings, feeMode: 'Automatic'}, now);
  assert.equal(days.find(d => d.date === '2027-02-01')?.rent, l.rent_amount);
  assert.equal(days.find(d => d.date === '2027-02-06')?.fees, l.late_fee_amount);
  assert.equal(forecast(s, settings, now).find(d => d.date === '2027-02-06')?.questions, 1);
  assert.deepEqual(s, before);
});

test('custom overdue interval, summary hour and in-app receipts respect the configured rules', () => {
  const {s, id} = example();
  const plan = settingsFor(s);
  plan.rules.Overdue = 'Approval';
  plan.rules.Digest = 'In app only';
  plan.rules.Receipt = 'In app only';
  saveAutomations(s, {...plan, repeat: 3, digestHour: 12}, start, false);
  run(s, start + day);
  assert.equal(s.mail.find(m => m.kind === 'Overdue')?.status, 'Approval');
  assert.ok(!s.mail.some(m => m.kind === 'Digest'));
  run(s, start + day + 7200000);
  assert.equal(s.mail.find(m => m.kind === 'Digest')?.status, 'In app only');
  run(s, start + 3 * day);
  run(s, start + 4 * day);
  assert.equal(s.mail.filter(m => m.kind === 'Overdue').length, 2);
  queue(s, 'Receipt', id, 'demo-receipt', 'Payment received', start + 4 * day);
  assert.equal(s.mail.at(-1)?.status, 'In app only');
  assert.equal(view(s, id).alerts[0].text, 'Payment received');
});

test('tenant email pause leaves alerts in the app, keeps emergency mail active and never backfills', () => {
  const {s, id} = example();
  queue(s, 'Ticket', id, 'queued-ticket', 'Repair received', start);
  saveAutomations(s, {...settingsFor(s), pauseTenantEmail: true}, start, false);
  queue(s, 'Receipt', id, 'receipt-pause', 'Thanks', start);
  queue(s, 'Backup', id, 'emergency-test', 'Urgent repair', start);
  queue(s, 'Alert', id, 'owner-test', 'Repair', start);
  queue(s, 'Digest', '', 'digest-test', 'Summary', start);
  const status = (key: string) => s.mail.find(m => m.key === key)?.status;
  assert.equal(status('queued-ticket'), 'In app only');
  assert.equal(status('receipt-pause'), 'In app only');
  assert.equal(view(s, id).alerts[0].text, 'Thanks');
  for (const key of ['owner-test', 'emergency-test', 'digest-test']) assert.equal(status(key), 'Queued');
  saveAutomations(s, {...settingsFor(s), pauseTenantEmail: false}, start, false);
  queue(s, 'Receipt', id, 'new-receipt', 'Payment received', start);
  assert.equal(status('new-receipt'), 'Queued');
  assert.equal(status('receipt-pause'), 'In app only');
});

test('no late fee without an answer, then exactly one', () => {
  const {s, l, id} = example();
  const fees = () => s.db.rent_ledger.filter((e) => e.lease_id === id && e.type === 'Late Fee').length;
  for (let d = 0; d < 30; d++) run(s, start + d * day);
  assert.equal(fees(), 0);
  assert.equal(balance(s, id), 2150);
  assert.equal(s.lateFees!.length, 1);
  assert.equal(new Date(s.lateFees![0].asked).toISOString().slice(0, 10), '2027-01-06');
  assert.equal(s.mail.filter((m) => m.key.startsWith('ask:')).length, 1);
  addLateFee(s, s.lateFees![0].key, start + 29 * day);
  assert.throws(() => addLateFee(s, s.lateFees![0].key, start + 29 * day));
  run(s, start + 30 * day);
  assert.equal(fees(), 1);
  assert.equal(balance(s, id), 2150 + l.late_fee_amount);
});
test('a payment withdraws the late fee question, and a part payment keeps it', () => {
  const {s, id} = example();
  run(s, start + 5 * day);
  const pay = (entry_id: string, amount: number) =>
    addEntry(
      s,
      {
        entry_id,
        lease_id: id,
        type: 'Payment',
        date: '2027-01-06',
        amount,
        payment_method: 'Zelle',
        receipt_url: '',
        notes: '',
      },
      start + 5 * day,
    );
  pay('p1', 150);
  assert.equal(s.lateFees!.length, 1);
  assert.match(s.mail.find((m) => m.kind === 'Partial')!.text, /still owe \$2,000\.00/);
  const key = s.lateFees![0].key;
  pay('p2', 2000);
  assert.equal(s.lateFees!.length, 0);
  assert.throws(() => addLateFee(s, key, start + 5 * day));
  const before = s.mail.filter((m) => m.kind === 'Overdue' && m.status !== 'Cancelled').length;
  for (let d = 6; d < 25; d++) run(s, start + d * day);
  assert.equal(s.mail.filter((m) => m.kind === 'Overdue' && m.status !== 'Cancelled').length, before);
});
const stripeEvent = (id: string, type: string, object: object) => ({id, type, data: {object}}) as unknown as Stripe.Event;
const paidBy = (id: string, date: string, amount: number, entry_id = 'pay:' + date) =>
  ({entry_id, lease_id: id, type: 'Payment', date, amount, payment_method: 'Cash', receipt_url: '', notes: ''}) as const;
test('a refund neither replaces the next rent nor makes paid rent late', () => {
  const {s, l, id} = example();
  s.pending.r = {lease: id, cents: 215000, until: start + day, intent: 'pi_1', paid: true};
  addEntry(s, paidBy(id, '2027-01-01', 2150), start);
  settlement(s, stripeEvent('e1', 'charge.refunded', {object: 'charge', id: 'ch', payment_intent: 'pi_1', amount_refunded: 10000}), start + 2 * day);
  l.due_day = 15;
  for (let d = 2; d < 60; d++) run(s, start + d * day);
  const rent = s.db.rent_ledger.filter((e) => e.lease_id === id && e.type === 'Charge' && e.date.startsWith('2027-02') && e.amount === 2150);
  assert.equal(rent.length, 1);
  assert.ok(!s.lateFees?.some((q) => q.cycle.startsWith('2027-01')));
});
test('rent added by hand is not charged again, and a small extra charge does not make rent late', () => {
  const {s, l, id} = example();
  l.end_date = '2028-01-01';
  const hand = (date: string, amount: number, notes = '') => ({...paidBy(id, date, amount, 'owner:' + date), type: 'Charge', payment_method: 'System', notes}) as const;
  s.db.rent_ledger = [hand('2027-01-01', 2150), hand('2027-01-10', 60, 'Lockout'), paidBy(id, '2027-01-01', 2150)];
  for (let d = 10; d < 100; d++) {
    run(s, start + d * day);
    const today = new Date(start + d * day).toISOString().slice(0, 10);
    if (today.endsWith('-01')) addEntry(s, paidBy(id, today, 2150), start + d * day);
  }
  assert.equal(balance(s, id), 60);
  assert.equal(s.lateFees?.length ?? 0, 0);
});
test('an old unpaid fee never leads to another fee', () => {
  const {s, l, id} = example();
  l.end_date = '2028-01-01';
  run(s, start + 5 * day);
  addLateFee(s, s.lateFees![0].key, start + 5 * day);
  addEntry(s, paidBy(id, '2027-01-07', 2150), start + 6 * day);
  for (let d = 6; d < 100; d++) {
    run(s, start + d * day);
    const today = new Date(start + d * day).toISOString().slice(0, 10);
    if (today.endsWith('-01')) addEntry(s, paidBy(id, today, 2150), start + d * day);
  }
  assert.equal(s.lateFees!.length, 1);
  assert.equal(balance(s, id), 75);
  assert.ok(!s.mail.some((m) => m.kind === 'Overdue' && m.at > start + 40 * day && /rent is overdue/.test(m.text)));
});
test('a late fee question goes away once its own month is paid', () => {
  const {s, id} = example();
  for (let d = 0; d < 33; d++) run(s, start + d * day);
  assert.deepEqual(s.lateFees!.map((q) => q.cycle), ['2027-01-01']);
  addEntry(s, paidBy(id, '2027-02-03', 2150), start + 33 * day);
  assert.equal(s.lateFees!.length, 0);
  assert.equal(balance(s, id), 2150);
});
test('no late fee while an online payment is being confirmed', () => {
  const {s, id} = example();
  run(s, start + 5 * day);
  s.pending.x = {lease: id, cents: 215000, until: start + 9 * day};
  assert.throws(() => addLateFee(s, s.lateFees![0].key, start + 6 * day), /being confirmed/);
});
test('rent is charged once per month even when the server was off, and not before a lease starts', () => {
  const {s, l, id} = example();
  l.due_day = 31;
  const charges = () => s.db.rent_ledger.filter((e) => e.lease_id === id && e.date >= '2027' && e.type === 'Charge').map((e) => e.date);
  s.db.rent_ledger = [];
  run(s, start + 95 * day);
  run(s, start + 95 * day);
  assert.deepEqual(charges(), ['2027-01-31', '2027-02-28', '2027-03-31'].filter((d) => d <= l.end_date));
  const other = example();
  other.s.db.rent_ledger = [];
  other.l.start_date = '2027-01-15';
  other.l.end_date = '2028-01-14';
  run(other.s, start + 20 * day);
  assert.equal(other.s.db.rent_ledger.length, 0);
  run(other.s, start + 31 * day);
  assert.deepEqual(other.s.db.rent_ledger.map((e) => e.date), ['2027-02-01']);
});
test('credit is mentioned in the reminder, and an evening payment reaches the next summary', () => {
  const {s, id} = example();
  addEntry(s, paidBy(id, '2027-01-02', 3050), start + day);
  run(s, start + 26 * day);
  assert.match(s.mail.find((m) => m.kind === 'Upcoming')!.text, /credit of \$900\.00 will be used, so you will owe \$1,250\.00/);
  const evening = Date.parse('2027-01-28T01:00:00Z');
  run(s, evening);
  addEntry(s, paidBy(id, '2027-01-27', 20, 'late'), evening + 7200000);
  run(s, evening + day);
  assert.match(s.mail.filter((m) => m.kind === 'Digest').at(-1)!.text, /\$20\.00/);
});
test('reminders go out before, on and after the due date', () => {
  const {s} = example();
  const kinds: string[] = [];
  for (let d = 0; d < 31; d++) {
    const n = s.mail.length;
    run(s, start + d * day);
    for (const m of s.mail.slice(d ? n : 0)) if (['Upcoming', 'Due', 'Overdue'].includes(m.kind)) kinds.push(m.kind + d);
  }
  assert.deepEqual(kinds, ['Due0', 'Overdue1', 'Overdue8', 'Overdue15', 'Overdue22', 'Upcoming26', 'Overdue29']);
});
test('full payment cancels a waiting reminder and duplicates post once', () => {
  const {s, id} = example();
  run(s, start + day);
  const draft = s.mail.find((m) => m.kind === 'Overdue')!;
  assert.equal(draft.status, 'Queued');
  const row = {
    entry_id: 'a',
    lease_id: id,
    type: 'Payment',
    date: '2027-01-02',
    amount: 2150,
    payment_method: 'Cash',
    receipt_url: '',
    notes: '',
  } as const;
  addEntry(s, row, start + day);
  addEntry(s, row, start + day);
  assert.equal(balance(s, id), 0);
  assert.equal(draft.status, 'Cancelled');
  assert.equal(s.mail.filter((m) => m.kind === 'Receipt').length, 1);
  run(s, start + 6 * day);
  assert.equal(balance(s, id), 0);
});
test('hidden automations stay quiet', () => {
  const {s, l} = example();
  l.end_date = '2027-01-31';
  chat(s, l, 'I paid cash', start);
  for (let d = 0; d < 28; d++) run(s, start + d * day);
  assert.ok(!s.mail.some((m) => ['Renewal', 'Pay or Quit'].includes(m.kind)));
  assert.ok(!s.mail.some((m) => /^(stale|expired|review):/.test(m.key)));
  // A claim in an old chat no longer pauses reminders.
  assert.ok(s.mail.some((m) => m.kind === 'Overdue'));
});
test('zero fees, disabled email, leap day and short month handling', () => {
  const {s, l, id} = example();
  l.late_fee_amount = 0;
  s.rules.Overdue = 'Disabled';
  run(s, start + day);
  run(s, start + 7 * day);
  assert.equal(balance(s, id), 2150);
  assert.ok(!s.mail.some((m) => m.kind === 'Overdue'));
  l.end_date = '2029-01-01';
  run(s, Date.parse('2028-02-25T15:00Z'));
  assert.ok(s.mail.some((m) => m.kind === 'Upcoming' && m.text.includes('Mar 1, 2028')));
});
test('balance lookup, follow-up, unrelated complaint and emergency fallback', () => {
  const {s, l} = example();
  chat(s, l, 'How much do I owe?', start);
  assert.equal(s.cases.length, 0);
  const t = chat(s, l, 'My sink leaks', start)!;
  chat(s, l, 'It is still wet', start, '', t.id);
  assert.equal(t.notes.length, 2);
  chat(s, l, 'Neighbor is too loud', start);
  chat(s, l, 'I smell gas', start);
  assert.equal(s.cases.length, 3);
  assert.equal(s.cases[0].urgent, true);
  run(s, start + 16 * 60000);
  assert.ok(s.mail.some((m) => m.kind === 'Backup'));
  assert.equal(s.mail.filter((m) => m.kind === 'Alert').length, 1);
});
test('chat replies: repairs are recognised, being broke is not a repair, refs are kept', () => {
  const {s, l, id} = example();
  assert.equal(chat(s, l, 'My pipes are broke', start)!.category, 'Repair');
  assert.equal(chat(s, l, 'The place smells awful', start)!.category, 'Repair');
  assert.notEqual(chat(s, l, 'Do I have to pay rent if I am broke', start)?.category, 'Repair');
  assert.equal(chat(s, l, 'I smell gas', start)!.urgent, true);
  assert.equal(chat(s, l, 'how much?', start, '', '', undefined, 'ref-12345'), undefined);
  const [sent, reply] = s.chats[id].slice(-2);
  assert.equal(sent.ref, 'ref-12345');
  assert.match(reply.text, /^You owe \$2,150\.00/);
});
test('decided replies skip the AI wait, and a late AI emergency is raised once', () => {
  const {s, l, id} = example();
  for (const text of ['thanks', 'My sink leaks', 'It is under the sink']) assert.ok(settled(text));
  assert.ok(!settled('Can I have a dog?'));
  const t = chat(s, l, 'My heater is making a noise', start)!;
  const before = s.mail.filter((m) => m.kind === 'Alert').length;
  assert.equal(escalate(s, t.id, start), true);
  assert.equal(escalate(s, t.id, start), false);
  assert.equal(t.urgent, true);
  assert.equal(s.mail.filter((m) => m.kind === 'Alert').length, before + 1);
  assert.match(s.chats[id].at(-1)!.text, /emergency services/);
});
test('answers to the assistant join the repair it asked about', () => {
  const {s, l} = example();
  const t = chat(s, l, 'My sink leaks', start)!;
  assert.equal(chat(s, l, 'Upstairs bathroom, since Friday', start)!.id, t.id);
  assert.equal(chat(s, l, 'Photo of a problem in my unit.', start, 'data:image/png;base64,AAAA')!.id, t.id);
  assert.equal(s.cases.length, 1);
  assert.notEqual(chat(s, l, 'My toilet is broken', start)!.id, t.id);
  assert.equal(chat(s, l, 'I smell gas', start)!.urgent, true);
});
test('a pet question quotes only the pet rule', () => {
  const {s, l, id} = example();
  chat(s, l, 'Can I have a dog?', start);
  const reply = s.chats[id].at(-1)!.text;
  assert.match(reply, /1 dog or cat/);
  assert.doesNotMatch(reply, /Trash|Quiet hours/);
});
test('a repeated payment report still shows what the renter sent', () => {
  const {s, l, id} = example();
  const text = 'I sent $50 by Zelle yesterday';
  decide(s, chat(s, l, text, start)!.id, 'reject', start);
  chat(s, l, text, start + 1000);
  assert.deepEqual(s.chats[id].slice(-2).map((m) => m.role), ['tenant', 'assistant']);
});
test('settlement beats delayed failures and cumulative refunds post only once', () => {
  const {s, id} = example();
  s.pending.abc = {cents: 215000, lease: id, until: start + day};
  const paid = {
    object: 'checkout.session',
    currency: 'usd',
    amount_total: 215000,
    payment_status: 'paid',
    metadata: {pmRef: 'abc'},
    payment_intent: 'pi',
  };
  function send(type: string, key: string, obj: object) {
    settlement(s, {type, id: key, data: {object: obj}} as Stripe.Event, start);
  }
  send('checkout.session.completed', 'a', paid);
  send('checkout.session.async_payment_succeeded', 'b', paid);
  send('checkout.session.expired', 'c', {...paid, payment_status: 'unpaid'});
  assert.equal(balance(s, id), 0);
  const refund = {id: 'ch', object: 'charge', payment_intent: 'pi', amount_refunded: 10000};
  send('charge.refunded', 'd', refund);
  send('charge.refunded', 'e', refund);
  assert.equal(balance(s, id), 100);
});

test('Sheet export uses the shared deployment and only accepts Apps Script overrides', () => {
  const deployment = sheetUrl({});
  assert.ok(deployment.startsWith('https://script.google.com/macros/s/'));
  assert.ok(deployment.endsWith('/exec'));
  const override = 'https://script.google.com/macros/s/test-override/exec';
  assert.equal(sheetUrl({PM_SHEET_URL: override, GAS_WEB_APP_URL: deployment}), override);
  assert.equal(sheetUrl({PM_SHEET_URL: ' ', GAS_WEB_APP_URL: override}), override);
  assert.throws(() => sheetUrl({PM_SHEET_URL: 'https://example.org/exec'}));
});
