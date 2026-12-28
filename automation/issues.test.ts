import test from 'node:test';
import assert from 'node:assert/strict';
import {createSeedDatabase} from '../src/data/seedDatabase.ts';
import {isDanger, isPressing} from '../src/lib/danger.ts';
import {parseSort} from '../src/lib/issueSort.ts';
import {leaseFor, rentStatus, unpaid, unpaidRent} from '../src/lib/rent.ts';
import type {Lease, RentLedgerEntry} from '../src/types/pm.ts';
import {init, run} from './engine.ts';
import {
  acknowledge,
  applySort,
  followUp,
  issuesFor,
  reply,
  report,
  safeQuestion,
  setRepair,
} from './issues.ts';

const start = Date.parse('2026-12-28T16:00:00Z');
const minute = 60000;
function example() {
  const s = init(createSeedDatabase(), start);
  return {s, l: s.db.leases[0]};
}
const said = (s: ReturnType<typeof init>, id: string) =>
  s.cases.find((c) => c.id === id)!.messages!.filter((m) => m.role === 'assistant').map((m) => m.text);

test('danger is caught in plain words and ordinary repairs are not', () => {
  for (const text of [
    'There is a fire in the kitchen', 'I smell gas', 'gas is leaking from the stove', 'There is gas leaking',
    'The outlet is sparking', 'sparks came out of the switch', 'Water is flooding the bathroom',
    'The basement flooded', 'a pipe burst', 'Smoke is coming from the vent', 'The smoke alarm is going off',
    'the wall smells like burning', 'I smell something burning', 'Something is burning in the wall',
    'My outlet is burning', 'there is a burnt smell from the panel', 'The outlet shocked me',
    'I got an electric shock from the light switch', 'The CO alarm is going off',
    'My carbon monoxide alarm is beeping', 'CO alarm beeping and I feel dizzy', 'my co detector is chirping',
    'The fire alarm is going off, battery is new', 'The smoke detector is beeping', 'Water is pouring from the ceiling',
    'My apartment is filling with water', 'There are wires exposed in the bathroom', 'gas is coming out of the stove',
    'It smells like rotten eggs by the stove', 'The outlet is melting', 'There’s smoke, no fire yet',
    'The outlet is smoking in the kitchen', 'Carbon monoxide detector reads 120 ppm',
    'The carbon monoxide detector was triggered', 'CO alarm is ringing', 'CO alarm keeps alarming',
    'Our carbon monoxide alarm is on and says evacuate', 'I checked the wires behind the stove and they are smoking',
    'Both outlets are hot and they keep smoking', 'There is a pot smoking on the stove and nobody is home',
    'Every smoke alarm in the building is beeping', 'Smoke detector beeping, I changed the battery and it won’t quit',
    'the light switch zapped me', 'The faucet shocks me', 'My son was shocked touching the outlet',
    'water is leaking into the breaker box', 'water leaking into the outlet', 'power strip melted', 'The outlet burned up',
    'I smell burned plastic', 'the stove exploded', 'smells like propane', 'the gas line broke', 'gas alarm going off',
    'downed power line', 'The ceiling came down on my bed', 'the floor caved in', 'Water is coming through the light fixture',
    'This is an emergency', 'the ceiling is falling down',
  ])
    assert.ok(isDanger(text), text);
  for (const text of [
    'My gas stove will not light', 'The smoke detector keeps chirping', 'smoke alarm needs a battery',
    'smoke alarm beeps every minute, battery is low', 'The fireplace is dirty', 'The flood light is out',
    'My sink drips', 'The fire door squeaks', 'Not an emergency, but the faucet drips',
    'My neighbor is smoking on the balcony', 'Smoke detector is missing in the hallway',
    'The stove burner won’t spark', 'The emergency exit light is out', 'No gas smell, the stove just won’t light',
    'The bulb is burning out', 'The water is burning hot', 'CO detector is missing',
    'There are fire ants in the yard', 'My fire stick won’t connect to the wifi', 'I was shocked by how high my rent went',
    'My tub is not filling with water', 'The fire inspector came by', 'The ceiling paint is falling off',
    'Is smoking allowed on the balcony?', 'It doesn’t smell like gas', 'My smoke alarm needs a new battery, it beeps',
  ])
    assert.ok(!isDanger(text), text);
  for (const text of ['There’s no water coming out now', 'No water on the floor', 'There is no water damage'])
    assert.ok(!isPressing(text), text);
  assert.ok(isPressing('We have no water'));
  assert.ok(isPressing('We have no heat'));
  assert.ok(isPressing('Water is coming through the ceiling'));
});
test('danger: safety words come first, then the landlord, then the backup after 15 minutes', () => {
  for (const text of ['Fire in the hall', 'I smell gas', 'The kitchen is flooding', 'The outlet is sparking']) {
    const {s, l} = example();
    const c = report(s, l, text, [], start);
    assert.match(said(s, c.id)[0], /^Get to safety first, then call 911/);
    const alert = s.mail.find((m) => m.kind === 'Alert' && m.ticket === c.id)!;
    assert.match(alert.text, /Emergency at Maple Court Duplex, Unit 101/);
    assert.ok(alert.text.includes(text));
    assert.equal(s.db.maintenance_tickets[0].urgency, 'Emergency');
    followUp(s, c.id, 'Which room is it in?', start);
    assert.equal(said(s, c.id).length, 1);
    run(s, start + 14 * minute);
    assert.ok(!s.mail.some((m) => m.kind === 'Backup'));
    run(s, start + 15 * minute);
    const [backup, ...more] = s.mail.filter((m) => m.kind === 'Backup');
    assert.equal(more.length, 0);
    // The backup may not have an account, so everything needed is in the message.
    for (const part of ['Maple Court Duplex', 'Unit 101', '412 Maple Court', 'Maya Lin', l.tenant_phone, text])
      assert.ok(backup.text.includes(part), part);
  }
});
test('the backup is not contacted once the landlord answers', () => {
  const {s, l} = example();
  const c = report(s, l, 'I smell gas', [], start);
  acknowledge(s, c.id, start + minute);
  run(s, start + 20 * minute);
  assert.ok(!s.mail.some((m) => m.kind === 'Backup'));
});
test('a second danger in the same report alerts everyone again', () => {
  const {s, l} = example();
  const c = report(s, l, 'I smell gas', [], start);
  acknowledge(s, c.id, start + minute);
  reply(s, l.lease_id, c.id, 'There is a fire in the kitchen now', start + 20 * minute);
  assert.equal(said(s, c.id).filter((t) => t.startsWith('Get to safety')).length, 2);
  const alerts = s.mail.filter((m) => m.kind === 'Alert' && m.ticket === c.id);
  assert.equal(alerts.length, 2);
  assert.match(alerts[1].text, /fire in the kitchen/);
  run(s, start + 36 * minute);
  assert.equal(s.mail.filter((m) => m.kind === 'Backup').length, 1);
});
test('gas never points to the water valve, and good news does not restart the alarm', () => {
  const {s, l} = example();
  const c = report(s, l, 'Gas is leaking from the stove', [], start);
  assert.doesNotMatch(said(s, c.id)[0], /water shutoff/);
  acknowledge(s, c.id, start + minute);
  reply(s, l.lease_id, c.id, 'The gas company fixed the leak, thank you', start + 60 * minute);
  run(s, start + 90 * minute);
  assert.equal(s.mail.filter((m) => m.kind === 'Alert').length, 1);
  assert.ok(!s.mail.some((m) => m.kind === 'Backup'));
  reply(s, l.lease_id, c.id, 'It smells like gas again', start + 91 * minute);
  assert.equal(s.mail.filter((m) => m.kind === 'Alert').length, 2);
});
test('an urgent report that turns dangerous calls the backup a second time', () => {
  const {s, l} = example();
  const c = report(s, l, 'We have no heat', [], start);
  assert.doesNotMatch(said(s, c.id)[0], /911/);
  run(s, start + 15 * minute);
  reply(s, l.lease_id, c.id, 'Now I smell gas', start + 30 * minute);
  run(s, start + 45 * minute);
  const backups = s.mail.filter((m) => m.kind === 'Backup');
  assert.equal(backups.length, 2);
  assert.match(backups[1].text, /Now I smell gas/);
});
test('an urgent answer to a question marks the repair urgent', () => {
  const {s, l} = example();
  const c = report(s, l, 'Heater trouble in bedroom', [], start);
  followUp(s, c.id, '', start);
  reply(s, l.lease_id, c.id, 'No heat at all, it is 20 degrees', start);
  assert.equal(s.db.maintenance_tickets[0].urgency, 'Emergency');
  assert.equal(s.mail.filter((m) => m.kind === 'Alert').length, 1);
});
test('a slow AI answer does not undo the landlord’s', () => {
  const {s, l} = example();
  const c = report(s, l, 'Funny noise in the wall', [], start);
  setRepair(s, c.id, 'Dispatched', start + 5000);
  applySort(s, c.id, {urgency: 'Emergency'}, start + 20000, start);
  run(s, start + 20 * minute);
  assert.equal(s.mail.filter((m) => m.kind === 'Alert').length, 1);
  assert.ok(!s.mail.some((m) => m.kind === 'Backup'));
});
test('says only what is true when email is off or the repair is already scheduled', () => {
  const {s, l} = example();
  const c = report(s, l, 'I smell gas', [], start, undefined, false);
  assert.doesNotMatch(said(s, c.id)[0], /being alerted/);
  const d = report(s, l, 'My door squeaks', [], start);
  setRepair(s, d.id, 'Dispatched', start);
  reply(s, l.lease_id, d.id, 'The front one', start);
  followUp(s, d.id, 'Which door?', start);
  assert.match(said(s, d.id).at(-1)!, /already scheduled/);
});
test('an old scheduled emergency does not alarm the backup when the tenant says thanks', () => {
  const {s, l} = example();
  const t = s.db.maintenance_tickets.find((t) => t.lease_id === l.lease_id)!;
  t.urgency = 'Emergency';
  t.status = 'Dispatched';
  reply(s, l.lease_id, t.ticket_id, 'Thanks, see you then', start);
  run(s, start + 60 * minute);
  assert.ok(!s.mail.some((m) => m.kind === 'Backup'));
});
test('at most two questions, then a thank you, then quiet', () => {
  const {s, l} = example();
  const c = report(s, l, 'My sink drips', [], start);
  followUp(s, c.id, undefined, start);
  reply(s, l.lease_id, c.id, 'Kitchen', start);
  followUp(s, c.id, 'How fast does it drip?', start);
  reply(s, l.lease_id, c.id, 'Slowly', start);
  followUp(s, c.id, 'Any other sinks?', start);
  reply(s, l.lease_id, c.id, 'Also squeaks', start);
  followUp(s, c.id, 'Another one?', start);
  const texts = said(s, c.id);
  assert.equal(texts.filter((t) => t.endsWith('?')).length, 2);
  assert.equal(texts.length, 3);
  assert.match(texts[2], /^Thanks/);
});
test('AI may ask but never advise, and may raise an emergency once', () => {
  assert.equal(safeQuestion('How long has it been leaking?'), 'How long has it been leaking?');
  for (const bad of ['Turn off the breaker. Did it help?', 'Can you open the panel?', 'Call a plumber', '', 5])
    assert.equal(safeQuestion(bad), '');
  assert.deepEqual(parseSort('Sure! {"urgency":"Low","question":"Which wall?"}'), {
    urgency: 'Low',
    question: 'Which wall?',
  });
  assert.equal(parseSort('no idea'), undefined);
  assert.equal(parseSort('{"urgency":"Huge"}'), undefined);
  const {s, l} = example();
  const c = report(s, l, 'Funny noise in the wall', [], start);
  applySort(s, c.id, {urgency: 'Emergency'}, start);
  applySort(s, c.id, {urgency: 'Emergency'}, start);
  applySort(s, c.id, {urgency: 'Low'}, start);
  assert.equal(s.db.maintenance_tickets[0].urgency, 'Emergency');
  assert.equal(s.mail.filter((m) => m.kind === 'Alert').length, 1);
});
test('status moves Received, Scheduled, Fixed and tells the tenant once each', () => {
  const {s, l} = example();
  const c = report(s, l, 'My sink drips', [], start);
  const status = () => issuesFor(s, l.lease_id).find((i) => i.id === c.id)!.status;
  assert.equal(status(), 'Received');
  setRepair(s, c.id, 'Dispatched', start);
  setRepair(s, c.id, 'Dispatched', start);
  assert.equal(status(), 'Scheduled');
  setRepair(s, c.id, 'Resolved', start);
  assert.equal(status(), 'Fixed');
  assert.equal(s.mail.filter((m) => m.kind === 'Update').length, 2);
  assert.throws(() => reply(s, l.lease_id, c.id, 'again', start));
});
test('repairs from before keep working and hide the landlord’s notes', () => {
  const {s, l} = example();
  const old = issuesFor(s, l.lease_id);
  assert.equal(old.length, 1);
  assert.doesNotMatch(JSON.stringify(old), /River City|slip-joint|165/);
  reply(s, l.lease_id, old[0].id, 'Still dripping', start);
  assert.equal(issuesFor(s, l.lease_id)[0].messages.length, 2);
  assert.throws(() => reply(s, 'LSE-102', old[0].id, 'mine now', start));
});
const row = (type: string, date: string, amount: number, entry_id = type + date) =>
  ({entry_id, lease_id: 'x', date, type, amount, payment_method: 'System', notes: '', receipt_url: ''}) as RentLedgerEntry;
test('where a tenant stands, from the oldest unpaid charge', () => {
  const l = {due_day: 1, end_date: '2027-12-31'};
  const jan = row('Charge', '2027-01-01', 1000);
  const apr = row('Charge', '2027-04-01', 1000);
  assert.deepEqual(rentStatus(l, [], '2026-12-28'), {state: 'paid', date: '2027-01-01', extrasOnly: false});
  assert.equal(rentStatus(l, [jan], '2027-01-01').state, 'today');
  assert.deepEqual(rentStatus(l, [jan, apr], '2027-04-01'), {state: 'overdue', date: '2027-01-01', extrasOnly: false});
  assert.equal(rentStatus(l, [jan, apr, row('Payment', '2027-02-01', 1000)], '2027-04-10').date, '2027-04-01');
  assert.equal(rentStatus({due_day: 31, end_date: '2028-01-01'}, [], '2027-02-10').date, '2027-02-28');
  assert.equal(rentStatus({due_day: 1, end_date: '2027-01-15'}, [], '2027-01-10').date, '');
});
test('money covers rent before old fees and refunds', () => {
  const rows = [
    row('Charge', '2027-01-01', 1000), row('Late Fee', '2027-01-06', 75), row('Payment', '2027-01-08', 1000),
    row('Charge', '2027-02-01', 1000), row('Payment', '2027-02-01', 1000, 'b'),
    row('Charge', '2027-02-03', 100, 'refund:1'),
  ];
  assert.equal(unpaidRent(rows, '2027-02-01'), 0);
  assert.equal(rentStatus({due_day: 1, end_date: '2028-01-01'}, rows, '2027-02-10').extrasOnly, true);
  assert.equal(unpaid(rows).reduce((n, u) => n + u.amount, 0), 175);
});
test('a unit shows its current lease, not a former one', () => {
  const lease = (lease_id: string, start_date: string, end_date: string) => ({lease_id, unit_id: 'u', start_date, end_date}) as Lease;
  const all = [lease('old', '2025-01-01', '2025-12-31'), lease('now', '2026-01-01', '2026-12-31'), lease('next', '2027-01-01', '2027-12-31')];
  assert.equal(leaseFor(all, 'u', '2026-06-01')!.lease_id, 'now');
  assert.equal(leaseFor(all.slice(0, 1), 'u', '2026-06-01')!.lease_id, 'old');
});
