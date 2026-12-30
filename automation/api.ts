import type {Express, Request} from 'express';
import express from 'express';
import type Stripe from 'stripe';
import fs from 'node:fs';
import path from 'node:path';
import {DatabaseSync} from 'node:sqlite';
import {createSeedDatabase} from '../src/data/seedDatabase.ts';
import {
  addEntry,
  balance,
  chat,
  emergency,
  claim,
  date,
  decide,
  defaults,
  eligible,
  init,
  queue,
  requireThat,
  run,
  uid,
  day,
  addLateFee,
  saveAutomations,
  forecast,
  settled,
  escalate,
  type State,
} from './engine.ts';
import {providers, settlement} from './providers.ts';
import {addTenant, deleteTenant} from './tenants.ts';
import {features} from '../src/lib/features.ts';
import {tenantMessage, isReminder} from '../src/lib/automationSettings.ts';
import {
  acknowledge,
  applySort,
  followUp,
  issuesFor,
  reply,
  report,
  setRepair,
  type Sorted,
} from './issues.ts';
import {sheetUrl, readSheetExport} from './sheet.ts';

const RENT = ['Upcoming', 'Due', 'Overdue', 'Fee'];
const unsent = ['Cancelled', 'Approval', 'Review only', 'Reviewed'];
const internal = ['Alert', 'Backup', 'Digest'];
export function view(s: State, role: string) {
  if (role === 'owner') return {...s, db: {...s.db, leases: s.db.leases.filter(l => !l.archived_at)}, issues: [], alerts: []};
  const own = (x: {lease_id: string}) => x.lease_id === role;
  const l = s.db.leases.find(own);
  requireThat(l && !l.archived_at, 'Unknown lease');
  const db = {
    leases: [{...l, tenant_token: 'current'}],
    properties_units: s.db.properties_units.filter(
      (u) => u.unit_id === l.unit_id || (features.applications && u.status === 'Vacant'),
    ),
    rent_ledger: s.db.rent_ledger.filter(own).map((e) => ({...e, notes: ''})),
    maintenance_tickets: [],
    notices_log: [],
    vendors: [],
    rental_applications: [],
    move_inspections: [],
    vacate_notices: [],
  };
  return {
    db,
    issues: issuesFor(s, role),
    alerts: s.mail
      .filter((m) => m.lease === role && !internal.includes(m.kind) &&
        (!unsent.includes(m.status) || (m.status === 'Approval' && ['Receipt', 'Partial', 'Fee', 'Ticket', 'Update'].includes(m.kind))))
      .map((m) => ({
        id: m.id,
        at: m.at,
        text: m.text,
        ticket: m.ticket,
        kind: RENT.includes(m.kind)
          ? 'Rent'
          : ['Receipt', 'Partial'].includes(m.kind)
            ? 'Receipt'
            : m.ticket
              ? 'Repair'
              : 'Account',
      }))
      .reverse(),
    chats: features.questions ? {[role]: s.chats[role] || []} : {},
    cases: features.questions
      ? s.cases
          .filter((c) => c.lease === role)
          .map(({id, lease, subject, category, status, created, closed}) => ({
            id,
            lease,
            subject,
            category,
            status,
            created,
            closed,
          }))
      : [],
  };
}
/** Sample data that has already lived through its last three weeks, so there is something to see. */
function demoState(now = Date.now()) {
  const from = now - 21 * day;
  const s = init(createSeedDatabase(), Date.parse(date(from).slice(0, 7) + '-01T18:00:00Z'));
  const live = (at: number) => {
    run(s, at);
    for (const m of s.mail) if (m.status === 'Queued') m.status = 'Preview';
  };
  for (let at = from; at < now; at += day) {
    // Morning for reminders, evening for the daily summary.
    for (const hour of ['15:00', '01:00']) {
      const when = Date.parse(date(at) + 'T' + hour + 'Z') + (hour === '01:00' ? day : 0);
      if (when < now) live(when);
    }
  }
  live(now);
  return s;
}
/** Each action that belongs to something hidden. The server refuses it, whatever the screen shows. */
const hidden: Record<string, keyof typeof features> = {
  chat: 'questions',
  decision: 'verification',
  inspection: 'inspections',
  vacate: 'vacate',
  ackVacate: 'vacate',
  application: 'applications',
  applicationStatus: 'applications',
  notice: 'notices',
  settings: 'history',
  lead: 'history',
  mail: 'history',
  dismissReview: 'history',
  preview: 'history',
  reset: 'history',
  vendor: 'contractors',
  block: 'pauseControl',
};
const AI_WAIT_MS = 4000;
class Refused extends Error {}
export function setup(
  app: Express,
  ask: (text: string, summary: string, photo: string) => Promise<any>,
  /** Sorts a repair report by urgency and may suggest one question. */
  sort: (conversation: string, photo: string) => Promise<Sorted | undefined>,
  hostedDemo = false,
) {
  const env = process.env;
  const live = env.PM_MODE === 'managed';
  if (hostedDemo && live) throw Error('Managed mode requires a persistent server');
  const file = env.PM_DATABASE;
  if (
    live &&
    (!file ||
      !path.isAbsolute(file) ||
      path.resolve(file).startsWith(process.cwd()) ||
      !env.PM_OWNER_KEY ||
      env.PM_OWNER_KEY.length < 32)
  )
    throw Error('Set PM_DATABASE outside the project and a private PM_OWNER_KEY (32+ characters)');
  const db = new DatabaseSync(live ? file! : ':memory:');
  db.exec('create table if not exists portfolio (id integer primary key, data text not null)');
  const row = db.prepare('select data from portfolio where id=1').get();
  const s: State = row
    ? JSON.parse(String(row.data))
    : live
      ? init(JSON.parse(fs.readFileSync(env.PM_IMPORT_FILE!, 'utf8')))
      : demoState();
  requireThat(Array.isArray(s.db.leases) && Array.isArray(s.db.rent_ledger));
  for (const table of Object.keys(createSeedDatabase()))
    requireThat(Array.isArray(s.db[table as keyof typeof s.db]), 'Missing table: ' + table);
  requireThat(
    new Set(s.db.leases.map((l) => l.lease_id)).size === s.db.leases.length,
    'Duplicate lease',
  );
  for (const l of s.db.leases) {
    requireThat(
      l.lease_id &&
        l.lease_id !== 'owner' &&
        Number.isInteger(l.due_day) &&
        l.due_day >= 1 &&
        l.due_day <= 31 &&
        Number.isInteger(l.grace_days) &&
        l.grace_days >= 0 &&
        Number.isFinite(l.rent_amount) &&
        l.rent_amount > 0 &&
        Number.isFinite(l.late_fee_amount) &&
        l.late_fee_amount >= 0,
      'Check lease terms',
    );
  }
  const keys = JSON.parse(live ? env.PM_TENANT_KEYS || '{}' : '{}') as Record<string, string>;
  const all = [env.PM_OWNER_KEY, ...Object.values(keys)];
  if (live)
    requireThat(
      Object.keys(keys).every((k) => s.db.leases.some((l) => l.lease_id === k)) &&
        all.every((k) => typeof k === 'string' && k.length >= 32) &&
        new Set(all).size === all.length &&
        !Object.hasOwn(keys, 'owner'),
      'Invalid access keys',
    );
  const write = db.prepare('insert or replace into portfolio values(1,?)');
  let delivery = false;
  const save = () => {
    if (!delivery) for (const m of s.mail) if (m.status === 'Queued') m.status = 'Preview';
    write.run(JSON.stringify(s));
  };
  for (const m of s.mail) if (m.status === 'Sending') m.status = 'Uncertain';
  const provider = providers(app, s, save, live);
  delivery = provider.delivery;
  save();
  // The demo runs on its own too. It has no email or payment provider to reach.
  const scheduled = !hostedDemo && (!live || env.PM_SCHEDULE === 'yes');
  if (live && !provider.delivery)
    for (const m of s.mail) if (m.status === 'Queued') m.status = 'Preview';
  if (live && provider.delivery)
    for (const m of s.mail)
      if (m.status === 'Queued' && !m.tries && m.at < Date.now() - 86400000) m.status = 'Review only';
  const tick = () => {
    if (scheduled) {
      run(s, Date.now());
      save();
    }
    void provider.flush().catch(() => console.error('Outbox requires review'));
  };
  if (!hostedDemo) setInterval(tick, 60000).unref();
  if (scheduled) tick();
  app.use(express.json({limit: '20mb'}));
  const sessions = new Map<string, {role: string; expires: number}>();
  const active = (id: string) => s.db.leases.some(l => l.lease_id === id && !l.archived_at);
  const attempts = new Map<string, {at: number; n: number}>();
  function role(req: Request) {
    const token = req.get('authorization') || '';
    if (!live) {
      const local =
        ['127.0.0.1', '::1', '::ffff:127.0.0.1'].includes(req.socket.remoteAddress || '') &&
        ['localhost', '127.0.0.1', '[::1]'].includes(req.hostname);
      if (!local && !hostedDemo) return '';
      if (!token) return 'owner';
    }
    const session = sessions.get(token);
    return session && session.expires > Date.now() && (session.role === 'owner' || active(session.role)) ? session.role : '';
  }
  app.use('/api', (req, res, next) => {
    res.setHeader('Cache-Control', 'no-store');
    if (req.path === '/health') return next();
    if (req.method === 'POST' && !req.is('application/json')) return void res.sendStatus(415);
    if (req.path === '/login' && live && req.method === 'POST') {
      const ip = req.ip || '';
      const now = Date.now();
      let record = attempts.get(ip);
      if (!record || record.at + 60000 < now) attempts.set(ip, (record = {at: now, n: 0}));
      if (++record.n > 12) return void res.sendStatus(429);
      const key = req.body?.key;
      const name =
        key === env.PM_OWNER_KEY ? 'owner' : Object.entries(keys).find(([, v]) => v === key)?.[0];
      if (!name || (name !== 'owner' && !active(name))) return void res.sendStatus(401);
      const token = uid();
      sessions.set(token, {role: name, expires: now + 8 * 3600000});
      return void res.json({token});
    }
    const who = role(req);
    if (!who) return void res.status(401).json({error: 'Sign in required'});
    if (req.path === '/logout') {
      sessions.delete(req.get('authorization') || '');
      return void res.json({ok: true});
    }
    if (req.path === '/demo-session' && !live && req.method === 'POST') {
      const lease = req.body?.lease;
      if (who !== 'owner' || !active(lease))
        return void res.sendStatus(403);
      const token = uid();
      sessions.set(token, {role: lease, expires: Date.now() + 8 * 3600000});
      return void res.json({token});
    }
    next();
  });
  // On the route itself, so letter case or a trailing slash cannot slip past.
  app.use('/api/ai/triage', (_req, res, next) => {
    if (live || !features.questions) return void res.status(403).json({error: 'This is turned off'});
    next();
  });
  const deployment = sheetUrl(env);
  app.post('/api/gas/proxy', async (req, res) => {
    if (!features.sheets || role(req) !== 'owner' || (req.body?.gasUrl && req.body.gasUrl !== deployment)) {
      return void res.status(403).json({error: 'Only the configured owner export is available.'});
    }
    if (!live) return void res.status(403).json({error: 'Sheet exports are off in demo mode.'});
    if (!env.PM_EXPORT_KEY || env.PM_EXPORT_KEY.length < 32) {
      return void res.status(503).json({error: 'Configure PM_EXPORT_KEY on the server and in Script Properties.'});
    }
    try {
      await readSheetExport(deployment, env.PM_EXPORT_KEY);
      res.json({ok:true});
    } catch {
      res.status(502).json({error: 'Check the Apps Script deployment and matching export key.'});
    }
  });
  const snapshot = (who: string) => ({
    ...view(s, who),
    ...(who === 'owner' ? {sheetUrl: deployment, zone: env.PM_ZONE || 'America/Chicago'} : {}),
    role: who,
    live,
    scheduled,
    fees: s.feeMode !== 'Off',
    online: provider.online,
    delivery: provider.delivery,
    today: date(Date.now()),
  });
  app.get('/api/portfolio', (req, res) => res.json(snapshot(role(req))));
  app.post('/api/action', async (req, res) => {
    const who = role(req),
      a = req.body,
      now = Date.now();
    try {
      requireThat(typeof a.id === 'string' && /^[a-z0-9-]{8,80}$/i.test(a.id));
      const key = who + ':' + a.id;
      if (s.seen.includes(key)) {
        // The first answer was lost on the way. Say again where the report or receipt is.
        const first = a.ref && s.cases.find((c) => c.lease === who && c.messages?.[0]?.ref === a.ref);
        return void res.json({
          ...snapshot(who),
          ...(a.type === 'report' && first && {ticket: first.id}),
          ...(a.type === 'demoPay' && {entry: 'stripe:' + key}),
        });
      }
      const owner = who === 'owner';
      if (!owner && ['automations', 'reviewEmail', 'forecast', 'addTenant', 'deleteTenant'].includes(a.type)) throw new Refused('Owner access required');
      if (Object.hasOwn(hidden, a.type) && !features[hidden[a.type]])
        throw new Refused('This is turned off');
      if (!owner && a.lease !== undefined && a.lease !== who)
        throw new Refused('That is not your account');
      const lease = owner ? a.lease : who;
      const l = s.db.leases.find((l) => l.lease_id === lease && !l.archived_at);
      if (owner && live && ['chat', 'inspection', 'vacate', 'application'].includes(a.type))
        throw Error('This is a read-only renter preview');
      if (a.type === 'checkout') {
        requireThat(!owner && l);
        return void res.json({url: await provider.checkout(lease)});
      }
      if (a.type === 'report' || a.type === 'reply') {
        if (owner || !l) throw new Refused('Only a tenant can do this');
        requireThat(a.ref === undefined || (typeof a.ref === 'string' && /^[a-z0-9-]{8,80}$/i.test(a.ref)));
        const c =
          a.type === 'report'
            ? report(s, l, a.text, a.photos ?? [], now, a.ref, provider.delivery)
            : reply(s, who, a.ticket, a.text, now, a.ref, a.photos ?? [], provider.delivery);
        // Saved and alerted before anything slow happens.
        s.seen.push(key);
        save();
        void provider.flush().catch(() => console.error('Email queue paused'));
        if (!c.danger) {
          const words = c.messages!.map((m) => (m.role === 'tenant' ? 'Tenant: ' : 'Asked: ') + m.text);
          const sorted = sort(words.join('\n'), c.messages![0].photos?.[0] ?? '')
            .then((result) => {
              applySort(s, c.id, result, Date.now(), now, provider.delivery);
              save();
              void provider.flush().catch(() => console.error('Email queue paused'));
              return result;
            })
            .catch(() => undefined);
          const quick = await Promise.race([
            sorted,
            new Promise<undefined>((resolve) => setTimeout(resolve, AI_WAIT_MS, undefined)),
          ]);
          followUp(s, c.id, quick?.question, Date.now());
          save();
        }
        return void res.json({...snapshot(who), ticket: c.id});
      }
      if (a.type === 'demoPay') {
        // Stands in for Stripe's own page and its signed event. The ledger code is the real one.
        if (live || owner || !l) throw new Refused('Only for the demo');
        const cents = Math.round(balance(s, who) * 100);
        requireThat(!l.block_online_payments, 'Online payments are paused. Contact your landlord.');
        requireThat(cents > 0 && cents === a.cents, 'Your balance changed. Check it and try again.');
        const ref = key;
        s.pending[ref] = {lease: who, cents, until: now + 3600000};
        settlement(
          s,
          {
            id: 'demo:' + ref,
            type: 'checkout.session.completed',
            data: {
              object: {
                object: 'checkout.session',
                metadata: {pmRef: ref},
                currency: 'usd',
                amount_total: cents,
                payment_intent: 'demo_' + ref,
                payment_status: 'paid',
              },
            },
          } as unknown as Stripe.Event,
          now,
        );
        s.seen.push(key);
        save();
        return void res.json({...snapshot(who), entry: 'stripe:' + ref});
      }
      if (a.type === 'chat') {
        requireThat(l && (!live || !owner));
        requireThat(
          typeof a.text === 'string' &&
            a.text.length <= 3000 &&
            (!a.photo || /^data:image\/(jpeg|png|webp);base64,[\w+/=]+$/.test(a.photo)) &&
            (a.ref === undefined || (typeof a.ref === 'string' && /^[a-z0-9-]{8,80}$/i.test(a.ref))),
        );
        const unit = s.db.properties_units.find((u) => u.unit_id === l.unit_id);
        const consult = () =>
          ask(
            a.text,
            JSON.stringify([l.lease_summary_text, unit?.utility_notes, unit?.appliance_notes]),
            a.photo,
          ).catch(() => undefined);
        const useAi =
          !emergency(a.text) &&
          !/paid|sent|balance|owe|zelle|payment|dispute|cash|check|extension|amount/i.test(a.text);
        const quick = settled(a.text, a.photo);
        let ai;
        if (useAi && !quick) {
          ai = await Promise.race([
            consult(),
            new Promise((resolve) => setTimeout(resolve, 6000)),
          ]);
        }
        if (s.seen.includes(key)) return void res.json(snapshot(who));
        const ticket = chat(s, l, a.text, now, a.photo, a.ticket, ai as Parameters<typeof chat>[6], a.ref);
        if (useAi && quick && ticket)
          void consult()
            .then((late) => {
              if (late?.emergencyAlertOwner && escalate(s, ticket.id, Date.now())) save();
            })
            .catch(() => console.error('Emergency check failed'));
      } else if (['inspection', 'vacate', 'application'].includes(a.type)) {
        requireThat(l && (!live || !owner));
        if (a.type === 'inspection')
          requireThat(
            Array.isArray(a.data.rooms) &&
              a.data.rooms.every(
                (r: any) =>
                  typeof r.room === 'string' &&
                  typeof r.notes === 'string' &&
                  (!r.photo_data_url || /^data:image\/(jpeg|png|webp);base64,/.test(r.photo_data_url)),
              ),
          );
        if (a.type === 'application')
          requireThat(
            s.db.properties_units.some((u) => u.status === 'Vacant' && u.unit_id === a.data.unit_id) &&
              Number.isFinite(a.data.monthly_income),
          );
        const data = {
          ...a.data,
          lease_id: lease,
          unit_id: l.unit_id,
          submitted_at: new Date(now).toISOString(),
        };
        if (a.type === 'inspection') s.db.move_inspections.unshift({...data, inspection_id: uid()});
        if (a.type === 'application')
          s.db.rental_applications.unshift({
            ...data,
            unit_id: a.data.unit_id,
            application_id: uid(),
            status: 'Pending Review',
          });
        if (a.type === 'vacate') {
          s.db.vacate_notices.unshift({...data, vacate_id: uid(), acknowledged: false});
          chat(s, l, 'Move-out notice for ' + data.planned_move_out_date, now);
        }
      } else {
        requireThat(owner, 'Owner access required');
        switch (a.type) {
          case 'addTenant':
            addTenant(s, a.data, date(now));
            break;
          case 'deleteTenant':
            requireThat(l, 'This tenant is no longer assigned to the unit.');
            deleteTenant(s, l, now);
            break;
          case 'forecast':
            return void res.json({days: forecast(s, a.settings, now)});
          case 'automations':
            saveAutomations(s, a.settings, now, a.confirmFees === true);
            break;
          case 'reviewEmail': {
            const m = s.mail.find(row => row.id === a.message && row.status === 'Approval');
            requireThat(m && tenantMessage(m.kind) &&
              typeof a.approve === 'boolean', 'This email is no longer waiting for review.');
            requireThat(!a.approve || !s.pauseTenantEmail, 'Resume tenant email before approving a draft.');
            requireThat(!a.approve || eligible(s, m, now), 'The balance or date changed. Skip this draft.');
            m.status = a.approve ? 'Queued' : isReminder(m.kind) ? 'Cancelled' : 'In app only';
            break;
          }
          case 'entry':
            requireThat(
              l &&
                (a.data.type === 'Payment' ||
                  (features.manualCharges && ['Charge', 'Credit'].includes(a.data.type))) &&
                a.data.date <= date(now),
              'Record a payment dated today or earlier.',
            );
            requireThat(
              a.data.type !== 'Payment' || ['Cash', 'Check', 'Zelle'].includes(a.data.payment_method),
              'Choose cash, check or Zelle.',
            );
            requireThat(
              !features.verification || a.data.type !== 'Payment' || !claim(s, lease),
              'Confirm or reject the open verification ticket first.',
            );
            addEntry(s, {...a.data, lease_id: lease, entry_id: key}, now);
            break;
          case 'lateFee':
            addLateFee(s, a.key, now);
            break;
          case 'ack':
            acknowledge(s, a.ticket, now);
            break;
          case 'block':
            requireThat(l);
            l.block_online_payments = !!a.blocked;
            break;
          case 'decision':
            decide(s, a.ticket, a.action, now, a.amount, a.method, a.reply);
            break;
          case 'settings':
            requireThat(
              Object.hasOwn(defaults, a.kind) && ['Automatic', 'Approval', 'Disabled'].includes(a.mode),
            );
            requireThat(
              !['Pay or Quit', 'Eviction', 'Entry Notice'].includes(a.kind) || a.mode !== 'Automatic',
              'Formal notices require approval.',
            );
            s.rules[a.kind] = a.mode;
            for (const m of s.mail)
              if (m.kind === a.kind && ['Queued', 'Approval'].includes(m.status)) {
                if (a.mode === 'Disabled') m.status = 'Cancelled';
                else if (a.mode === 'Approval') m.status = 'Approval';
              }
            break;
          case 'lead':
            requireThat(Number.isInteger(a.days) && a.days >= 1 && a.days <= 28);
            s.lead = a.days;
            break;
          case 'mail': {
            const m = s.mail.find((m) => m.id === a.message && m.status === 'Approval');
            requireThat(m);
            requireThat(!a.approve || eligible(s, m, now), 'Stale message. Recheck the balance.');
            m.status = a.approve ? 'Queued' : 'Cancelled';
            break;
          }
          case 'preview': {
            const copy = structuredClone(s);
            requireThat(/^\d{4}-\d\d-\d\d$/.test(a.date));
            run(copy, Date.parse(a.date + 'T18:00:00Z'));
            const rows = copy.db.rent_ledger.slice(s.db.rent_ledger.length);
            const messages = copy.mail.slice(s.mail.length);
            return void res.json({
              report: {
                runDate: a.date,
                chargesCreated: rows.filter((r) => r.type === 'Charge').length,
                lateFeesApplied: rows.filter((r) => r.type === 'Late Fee').length,
                remindersQueued: messages.filter((m) => ['Due', 'Upcoming', 'Overdue'].includes(m.kind))
                  .length,
                lateNoticesQueued: 0,
                details: messages.map((m) => m.kind + ' ' + m.lease + ' ' + m.text),
              },
            });
          }
          case 'notice':
            requireThat(l);
            if (['Late', 'Pay or Quit', 'Entry Notice'].includes(a.data.notice_type))
              requireThat(!claim(s, lease), 'Verify the payment before posting notices.');
            s.db.notices_log.unshift({...a.data, lease_id: lease, notice_id: key});
            break;
          case 'dismissReview': {
            const m = s.mail.find((m) => m.id === a.message && m.status === 'Review only');
            requireThat(m);
            m.status = 'Reviewed';
            break;
          }
          case 'repair':
            setRepair(s, a.ticket, a.status, now);
            if (features.contractors && a.vendor !== undefined)
              s.db.maintenance_tickets.find((t) => t.ticket_id === a.ticket)!.assigned_vendor = a.vendor;
            break;
          case 'vendor':
            s.db.vendors.push({...a.data, vendor_id: uid()});
            break;
          case 'applicationStatus':
            s.db.rental_applications.find((x) => x.application_id === a.ref)!.status = a.status;
            break;
          case 'ackVacate':
            s.db.vacate_notices.find((x) => x.vacate_id === a.ref)!.acknowledged = true;
            break;
          case 'reset':
            requireThat(!live);
            Object.assign(s, demoState());
            break;
          default:
            throw Error('Unknown action');
        }
      }
      s.seen.push(key);
      s.audit.push(
        [new Date(now).toISOString(), who, a.type, a.action, a.ticket, a.message, a.id].join(' '),
      );
      save();
      res.json(snapshot(who));
      void provider.flush().catch(() => console.error('Email queue paused'));
    } catch (e) {
      res
        .status(e instanceof Refused ? 403 : 400)
        .json({
          error:
            e instanceof Error && !(e instanceof TypeError) ? e.message : 'Could not save the request',
        });
    }
  });
  return {s, role, live, save, provider};
}
