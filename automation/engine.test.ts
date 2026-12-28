import {sheetUrl} from './sheet.ts';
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
  run(s, start, true);
  return {s, l, id};
}
test('24h hold cannot be extended and penalties stay suspended until a decision', () => {
  const {s, l, id} = example();
  const t = chat(s, l, 'I sent $1,200 by Zelle yesterday', start + 4.5 * day)!;
  assert.equal(t.amount, 1200);
  chat(s, l, 'I already paid', start + 5 * day);
  assert.equal(s.cases.length, 1);
  run(s, start + 5 * day, true);
  assert.equal(balance(s, id), 2150);
  assert.ok(held(s, id, start + 5.5 * day - 1));
  run(s, start + 5.5 * day, true);
  assert.ok(!held(s, id, start + 5.5 * day));
  assert.ok(s.mail.some((m) => m.kind === 'Overdue' && m.status === 'Queued'));
  assert.equal(s.mail.filter((m) => m.key.startsWith('expired:')).length, 1);
  run(s, start + 6 * day, true);
  assert.equal(balance(s, id), 2150);
  decide(s, t.id, 'confirm', start + 6 * day, 1200, 'Zelle');
  assert.equal(balance(s, id), 950);
  assert.ok(s.mail.some((m) => m.kind === 'Partial' && m.text.includes('$950.00')));
  assert.throws(() => decide(s, t.id, 'confirm', start + 6 * day, 1200, 'Zelle'));
});
test('full payment cancels stale approvals and duplicates post once', () => {
  const {s, id} = example();
  s.rules.Overdue = 'Approval';
  run(s, start + day);
  const draft = s.mail.find((m) => m.kind === 'Overdue')!;
  assert.equal(draft.status, 'Approval');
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
  run(s, start + 6 * day, true);
  assert.equal(balance(s, id), 0);
});
test('unverified claims are scoped and formal notices cannot pass an active hold', () => {
  const {s, id, l} = example();
  chat(s, l, 'I paid cash', start);
  queue(s, 'Pay or Quit', id, 'formal', 'review', start);
  assert.equal(eligible(s, s.mail.at(-2)!, start), false);
  const other = createSeedDatabase().leases[1];
  s.db.leases.push(other);
  const v = view(s, other.lease_id);
  assert.equal(v.cases.length, 0);
  assert.ok(v.db.rent_ledger.every((e) => e.lease_id === other.lease_id));
  assert.throws(() => view(s, 'bad'));
  decide(s, claim(s, id)!.id, 'reject', start + day);
  run(s, start + 5 * day, true);
  run(s, start + 5 * day, true);
  assert.equal(balance(s, id), 2150 + l.late_fee_amount);
});
test('zero fees, disabled email, leap day and short month handling', () => {
  const {s, l, id} = example();
  l.late_fee_amount = 0;
  s.rules.Overdue = 'Disabled';
  run(s, start + day, true);
  run(s, start + 7 * day, true);
  assert.equal(balance(s, id), 2150);
  assert.ok(!s.mail.some((m) => m.kind === 'Overdue'));
  l.end_date = '2029-01-01';
  run(s, Date.parse('2028-02-25T15:00Z'));
  assert.ok(s.mail.some((m) => m.kind === 'Upcoming' && m.text.includes('2028-03-01')));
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
  assert.match(reply.text, /^You owe \$2150\.00/);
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
