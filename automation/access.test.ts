import {settingsFor} from '../src/lib/automationSettings.ts';
import test, {after} from 'node:test';
import assert from 'node:assert/strict';
import express from 'express';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import type {AddressInfo} from 'node:net';
import {createSeedDatabase} from '../src/data/seedDatabase.ts';
import {setup} from './api.ts';

const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'pm-test-'));
const servers: {close: () => void; closeAllConnections: () => void}[] = [];
after(() => servers.forEach((s) => (s.closeAllConnections(), s.close())));

const key = (name: string) => name.padEnd(40, 'x');
async function start(managed: boolean) {
  for (const name of Object.keys(process.env)) if (/^(PM_|STRIPE|RESEND)/.test(name)) delete process.env[name];
  if (managed) {
    const seed = path.join(dir, 'seed.json');
    fs.writeFileSync(seed, JSON.stringify(createSeedDatabase()));
    Object.assign(process.env, {
      PM_MODE: 'managed',
      PM_DATABASE: path.join(dir, 'pm.sqlite'),
      PM_IMPORT_FILE: seed,
      PM_OWNER_KEY: key('owner'),
      PM_TENANT_KEYS: JSON.stringify({'LSE-101': key('maya'), 'LSE-102': key('marcus')}),
    });
  }
  const app = express();
  setup(app, async () => undefined, async () => undefined);
  app.post('/api/ai/triage', (_req, res) => void res.json({reached: true}));
  const server = app.listen(0, '127.0.0.1');
  servers.push(server);
  await new Promise((resolve) => server.once('listening', resolve));
  const base = `http://localhost:${(server.address() as AddressInfo).port}/api/`;
  const call = async (token: string, where: string, body?: object) => {
    const r = await fetch(base + where, {
      method: body ? 'POST' : 'GET',
      headers: {'Content-Type': 'application/json', ...(token && {Authorization: token})},
      body: body && JSON.stringify(body),
    });
    return {status: r.status, data: await r.json().catch(() => null)};
  };
  let n = 0;
  const act = (token: string, body: object) => call(token, 'action', {id: `test-action-${++n}`, ...body});
  return {call, act};
}

for (const managed of [false, true])
  test(`${managed ? 'managed' : 'demo'}: a tenant reaches only their own account`, async () => {
    const {call, act} = await start(managed);
    const owner = managed ? (await call('', 'login', {key: key('owner')})).data.token : '';
    const enter = async (lease: string, name: string) =>
      managed
        ? (await call('', 'login', {key: key(name)})).data.token
        : (await call('', 'demo-session', {lease})).data.token;
    const maya = await enter('LSE-101', 'maya');
    const marcus = await enter('LSE-102', 'marcus');

    const mine = await call(marcus, 'portfolio');
    assert.equal(mine.data.role, 'LSE-102');
    assert.equal(mine.data.db.leases.length, 1);
    assert.doesNotMatch(
      JSON.stringify(mine.data),
      /Maya|Elena|Devon|LSE-101|LSE-201|LSE-202|UNIT-101|UNIT-203|lateFees|audit|River City/,
    );

    const sent = await act(maya, {type: 'report', text: 'My sink drips', photos: []});
    assert.equal(sent.status, 200);
    const ticket = sent.data.ticket;
    const again = {type: 'report', id: 'same-report-id', ref: 'same-report-ref', text: 'My window sticks', photos: []};
    const first = await act(maya, again);
    assert.equal((await act(maya, again)).data.ticket, first.data.ticket);
    assert.doesNotMatch(JSON.stringify((await call(marcus, 'portfolio')).data), /My sink drips/);
    assert.equal((await act(marcus, {type: 'reply', ticket, text: 'Let me in'})).status, 400);
    assert.equal((await act(marcus, {type: 'report', text: 'Hi', lease: 'LSE-101'})).status, 403);
    assert.equal((await call(marcus, 'demo-session', {lease: 'LSE-101'})).status, managed ? 404 : 403);

    const entry = {type: 'Payment', amount: 5, payment_method: 'Cash', date: '2026-12-01', notes: '', receipt_url: ''};
    for (const body of [
      {type: 'entry', lease: 'LSE-102', data: entry},
      {type: 'entry', data: entry},
      {type: 'repair', ticket, status: 'Resolved'},
      {type: 'ack', ticket},
      {type: 'lateFee', key: 'x'},
    ])
      assert.ok((await act(marcus, body)).status >= 400, JSON.stringify(body));
    assert.equal((await call('made-up-token', 'portfolio')).status, 401);
    if (managed) {
      assert.equal((await call('', 'portfolio')).status, 401);
      assert.equal((await act(marcus, {type: 'demoPay', cents: 192500})).status, 403);
    }

    // Hidden features are refused for everyone, the landlord included.
    for (const type of [
      'chat', 'decision', 'inspection', 'vacate', 'application', 'notice', 'settings', 'lead', 'mail',
      'preview', 'reset', 'vendor', 'block',
    ])
      for (const who of [owner, marcus]) assert.equal((await act(who, {type})).status, 403, type);
    assert.equal((await call(owner, 'gas/proxy', {})).status, 403);
    for (const where of ['ai/triage', 'ai/triage/', 'AI/Triage'])
      for (const who of [owner, marcus]) assert.equal((await call(who, where, {message: 'hi'})).status, 403, where);
    for (const data of [{...entry, type: 'Late Fee'}, {...entry, type: 'Charge'}, {...entry, payment_method: 'Online'}])
      assert.equal((await act(owner, {type: 'entry', lease: 'LSE-102', data})).status, 400);

    // Cash, check and Zelle reach the tenant's balance and alerts at once.
    const owed = (d: any) =>
      d.db.rent_ledger.reduce(
        (sum: number, e: any) => sum + (['Payment', 'Credit'].includes(e.type) ? -e.amount : e.amount),
        0,
      );
    assert.equal(owed(mine.data), 1925);
    let left = 1925;
    for (const [method, amount] of [['Cash', 100], ['Check', 200], ['Zelle', 1625]] as const) {
      const saved = await act(owner, {
        type: 'entry',
        lease: 'LSE-102',
        data: {...entry, payment_method: method, amount},
      });
      assert.equal(saved.status, 200);
      const now = (await call(marcus, 'portfolio')).data;
      assert.equal(owed(now), (left -= amount));
      assert.match(now.alerts[0].text, new RegExp(method, 'i'));
      assert.equal(now.alerts[0].kind, 'Receipt');
    }
  });

test('demo: the late fee question is waiting, and the demo payment clears it', async () => {
  const {call, act} = await start(false);
  const before = (await call('', 'portfolio')).data;
  assert.deepEqual(before.lateFees.map((q: any) => q.lease), ['LSE-202']);
  assert.equal(before.db.rent_ledger.filter((e: any) => e.type === 'Late Fee').length, 1);
  const devon = (await call('', 'demo-session', {lease: 'LSE-202'})).data.token;
  assert.equal((await act(devon, {type: 'demoPay', cents: 1})).status, 400);
  const once = {type: 'demoPay', cents: 70000, id: 'same-payment-id'};
  const paid = await act(devon, once);
  // A retry after a lost answer gets the same receipt and is not charged twice.
  assert.equal((await act(devon, once)).data.entry, paid.data.entry);
  assert.equal(paid.status, 200);
  assert.ok(paid.data.db.rent_ledger.some((e: any) => e.entry_id === paid.data.entry && e.amount === 700));
  assert.equal(paid.data.alerts[0].kind, 'Receipt');
  assert.equal((await act(devon, {type: 'demoPay', cents: 70000})).status, 400);
  assert.equal((await call('', 'portfolio')).data.lateFees.length, 0);
});

test('owner can replace a tenant without transferring records or portal access', async () => {
  const {call, act} = await start(false);
  const before = (await call('', 'portfolio')).data;
  const old = before.db.leases[0];
  const remove = {type: 'deleteTenant', lease: old.lease_id};
  const tenant = (await call('', 'demo-session', {lease: old.lease_id})).data.token;
  const data = {...old, tenant_name: 'Next Resident', start_date: before.today, end_date: '2099-01-01'};
  const add = {type: 'addTenant', data};
  assert.equal((await act(tenant, remove)).status, 403);
  assert.equal((await act(tenant, add)).status, 403);
  assert.equal((await act('', add)).status, 400);
  const removed = await act('', remove);
  assert.equal(removed.status, 200);
  assert.equal(removed.data.db.properties_units[0].status, 'Vacant');
  assert.deepEqual(removed.data.db.rent_ledger, before.db.rent_ledger);
  assert.deepEqual(removed.data.db.maintenance_tickets, before.db.maintenance_tickets);
  assert.equal((await call(tenant, 'portfolio')).status, 401);
  assert.equal((await call('', 'demo-session', {lease: old.lease_id})).status, 403);
  for (const invalid of [{start_date: '2026-02-31'}, {rent_amount: -1}, {tenant_name: '  '}, {due_day: 32}])
    assert.equal((await act('', {...add, data: {...data, ...invalid}})).status, 400);
  const added = await act('', add);
  assert.equal(added.status, 200);
  assert.equal(added.data.db.properties_units[0].status, 'Occupied');
  const next = added.data.db.leases.at(-1);
  assert.notEqual(next.lease_id, old.lease_id);
  assert.equal(next.tenant_name, data.tenant_name);
  assert.equal((await act('', remove)).status, 400);
  const session = (await call('', 'demo-session', {lease: next.lease_id})).data.token;
  const portal = (await call(session, 'portfolio')).data;
  assert.deepEqual(portal.db.rent_ledger, []);
  assert.deepEqual(portal.issues, []);
});

test('only the owner can preview, save and approve routine email rules', async () => {
  const {call, act} = await start(false);
  const tenant = (await call('', 'demo-session', {lease: 'LSE-101'})).data.token;
  const initial = (await call('', 'portfolio')).data;
  const settings = settingsFor(initial);
  settings.rules.Ticket = 'Approval';
  for (const type of ['automations', 'forecast', 'reviewEmail'])
    assert.equal((await act(tenant, {type, settings})).status, 403);
  assert.equal((await act('', {type: 'forecast', settings})).status, 200);
  for (const invalid of [{repeat: 0}, {lead: 29}, {digestHour: -1}, {rules: {...settings.rules, Alert: 'Disabled'}},
      {rules: {...settings.rules, Ticket: 'unknown'}}, {feeMode: 'Automatic'}])
    assert.equal((await act('', {type: 'automations', settings: {...settings, ...invalid}})).status, 400);
  assert.deepEqual((await call('', 'portfolio')).data, initial);
  const save = await act('', {type: 'automations', settings});
  assert.equal(save.status, 200);
  assert.equal(save.data.revision, 1);
  assert.equal((await act('', {type: 'automations', settings})).status, 400);
  const report = await act(tenant, {type: 'report', text: 'Window sticks.', photos: []});
  assert.equal(report.status, 200);
  assert.equal(report.data.rules, undefined);
  const owner = (await call('', 'portfolio')).data;
  const draft = owner.mail.find((m: any) => m.status === 'Approval' && m.kind === 'Ticket');
  assert.ok(draft);
  const choice = {type: 'reviewEmail', message: draft.id, approve: true};
  assert.equal((await act(tenant, choice)).status, 403);
  assert.equal((await act('', choice)).status, 200);
  assert.equal((await act('', choice)).status, 400);
  const after = (await call('', 'portfolio')).data;
  assert.equal(after.mail.find((m: any) => m.id === draft.id).status, 'Preview');
});
