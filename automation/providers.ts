import type {Express} from 'express';
import express from 'express';
import Stripe from 'stripe';
import {Resend} from 'resend';
import {features} from '../src/lib/features.ts';
import {tenantMessage} from '../src/lib/automationSettings.ts';
import {
  addEntry,
  balance,
  chat,
  date,
  eligible,
  held,
  queue,
  requireThat,
  uid,
  day,
  type State,
} from './engine.ts';

export function settlement(s: State, event: Stripe.Event, now: number) {
  if (s.seen.includes(event.id)) return;
  const obj = event.data.object;
  if (obj.object === 'checkout.session') {
    const key = obj.metadata?.pmRef;
    const p = key && s.pending[key];
    if (!p) return;
    requireThat(obj.currency === 'usd' && p.cents === obj.amount_total);
    if (typeof obj.payment_intent === 'string') p.intent = obj.payment_intent;
    if (obj.payment_status === 'paid' && !p.paid) {
      const previous = balance(s, p.lease);
      p.paid = true;
      addEntry(
        s,
        {
          type: 'Payment',
          amount: p.cents / 100,
          entry_id: 'stripe:' + key,
          lease_id: p.lease,
          payment_method: 'Online',
          date: date(now),
          notes: 'Hosted checkout',
          receipt_url: '',
        },
        now,
      );
      if (
        Math.round(previous * 100) < p.cents ||
        (features.verification &&
          s.cases.some(
            (t) => t.lease === p.lease && !t.closed && t.category === 'Payment verification',
          ))
      )
        queue(
          s,
          'Alert',
          p.lease,
          'check:' + key,
          'Review a possible overlapping external payment.',
          now,
        );
    } else if (
      !p.paid &&
      ['checkout.session.expired', 'checkout.session.async_payment_failed'].includes(event.type)
    ) {
      p.failed = true;
      queue(
        s,
        'Update',
        p.lease,
        'failed:' + key,
        'Checkout was not completed. Check your balance before retrying.',
        now,
      );
    } else if (!p.paid && !p.failed) {
      p.until = now + 7 * day;
      p.submitted = true;
    }
  } else if (obj.object === 'charge' && event.type === 'charge.refunded') {
    const p = Object.values(s.pending).find((p) => p.intent && p.intent === obj.payment_intent);
    requireThat(p?.paid, 'Settlement not found');
    const delta = obj.amount_refunded - (p.reversed || 0);
    if (delta > 0) {
      p.reversed = obj.amount_refunded;
      addEntry(
        s,
        {
          type: 'Charge',
          amount: delta / 100,
          entry_id: 'refund:' + obj.id + ':' + p.reversed,
          lease_id: p.lease,
          payment_method: 'Online',
          date: date(now),
          notes: 'Reversed payment',
          receipt_url: '',
        },
        now,
      );
      queue(s, 'Alert', p.lease, event.id, 'Payment refunded. Review the updated balance.', now);
    }
  } else if (obj.object === 'dispute') {
    const p = Object.values(s.pending).find((p) => p.intent && p.intent === obj.payment_intent);
    if (p)
      queue(
        s,
        'Alert',
        p.lease,
        event.id,
        'Payment dispute or return. Review in Stripe before adjusting the account.',
        now,
      );
  }
  s.seen.push(event.id);
}
const nameOf = (s: State, lease: string) =>
  s.db.leases.find((l) => l.lease_id === lease)?.tenant_name ?? 'a tenant';
export function providers(app: Express, s: State, save: () => void, live: boolean) {
  const env = process.env;
  const site = env.PM_URL;
  const ready = live && site?.startsWith('https://');
  const stripe =
    ready && env.STRIPE_SECRET_KEY && env.STRIPE_WEBHOOK_SECRET
      ? new Stripe(env.STRIPE_SECRET_KEY)
      : null;
  const mail =
    ready &&
    env.PM_EMAIL_ENABLED === 'yes' &&
    env.RESEND_API_KEY &&
    env.PM_FROM &&
    env.PM_OWNER_EMAIL &&
    env.RESEND_WEBHOOK_SECRET
      ? new Resend(env.RESEND_API_KEY)
      : null;
  app.post('/api/webhooks/stripe', express.raw({type: 'application/json'}), (req, res) => {
    if (!stripe) return void res.sendStatus(503);
    try {
      const event = stripe.webhooks.constructEvent(
        req.body,
        req.get('stripe-signature') || '',
        env.STRIPE_WEBHOOK_SECRET!,
      );
      settlement(s, event, Date.now());
      save();
      res.sendStatus(200);
    } catch {
      res.sendStatus(400);
    }
  });
  app.post('/api/webhooks/mail', express.raw({type: 'application/json'}), async (req, res) => {
    if (!mail) return void res.sendStatus(503);
    try {
      const id = req.get('svix-id') || '';
      const event = mail.webhooks.verify({
        payload: req.body.toString(),
        headers: {
          id,
          timestamp: req.get('svix-timestamp') || '',
          signature: req.get('svix-signature') || '',
        },
        webhookSecret: env.RESEND_WEBHOOK_SECRET!,
      });
      if (s.seen.includes(id)) return void res.sendStatus(200);
      const now = Date.now();
      if (event.type === 'email.received' && !features.inboundMail) {
        // Hidden for now. Seen, but nothing is read or created.
      } else if (event.type === 'email.received') {
        const email = await mail.emails.receiving.get(event.data.email_id);
        if (!email.data) return void res.sendStatus(503);
        if (s.seen.includes(id)) return void res.sendStatus(200);
        const from = (email.data.from.match(/<([^>]+)>/)?.[1] || email.data.from).trim().toLowerCase();
        const matches = s.db.leases.filter((l) => !l.archived_at && l.tenant_email.toLowerCase() === from);
        const body = (email.data.text || '')
          .split(/\nOn .*wrote:|\n>/)[0]
          .trim()
          .slice(0, 3000);
        const subject = email.data.subject || '';
        const ticket = s.cases.find(
          (t) => !t.closed && t.lease === matches[0]?.lease_id && subject.includes(t.id),
        );
        if (!/automatic reply|out of office|mailer-daemon/i.test(subject + ' ' + from)) {
          if (
            matches.length !== 1 ||
            !body ||
            ticket?.category === 'Payment verification' ||
            /paid|payment|zelle|cash|sent|check\b|\$|dropped off/i.test(body)
          ) {
            queue(
              s,
              'Alert',
              '',
              id,
              'Review an unmatched or financial email in the managed inbox. Verify identity in the portal.',
              now,
            );
            if (matches.length === 1)
              queue(
                s,
                'Update',
                matches[0].lease_id,
                'signin:' + id,
                'Please sign in and report this payment in chat for verification.',
                now,
              );
          } else {
            const t = chat(s, matches[0], body, now, '', ticket?.id);
            if (!t)
              queue(
                s,
                'Update',
                matches[0].lease_id,
                'reply:' + id,
                'Your response is available in the signed-in chat.',
                now,
              );
          }
        }
      } else if ('email_id' in event.data) {
        const mid = event.data.email_id;
        const m = s.mail.find((m) => m.provider === mid);
        if (
          m &&
          ['email.delivered', 'email.bounced', 'email.failed', 'email.complained'].includes(event.type)
        ) {
          m.status = event.type === 'email.delivered' ? 'Delivered' : 'Failed';
          if (m.status === 'Failed' && m.lease && !['Alert', 'Backup', 'Digest'].includes(m.kind))
            queue(
              s,
              'Alert',
              m.lease,
              'failure:' + m.id,
              `We could not email ${nameOf(s, m.lease)}. Call or text them instead. The message was: ${m.text}`,
              now,
            );
        }
      }
      s.seen.push(id);
      save();
      res.sendStatus(200);
    } catch {
      res.sendStatus(400);
    }
  });
  async function checkout(lease: string) {
    requireThat(stripe, 'Online payment is not set up yet. Contact your landlord.');
    const now = Date.now();
    const l = s.db.leases.find((l) => l.lease_id === lease);
    const cents = Math.round(balance(s, lease) * 100);
    requireThat(l && !l.block_online_payments, 'Online payments are paused. Contact your landlord.');
    requireThat(cents > 0, 'You’re paid up. There is nothing to pay.');
    // Backed out of Stripe's page: open the same one again instead of making them wait.
    const open = Object.values(s.pending).find(
      (p) => p.lease === lease && !p.paid && !p.failed && !p.submitted && p.until > now + 60000,
    );
    if (open?.url && open.cents === cents) return open.url;
    requireThat(
      !held(s, lease, now, true),
      'An earlier payment is still open or being confirmed. Try again in an hour.',
    );
    const key = uid();
    s.pending[key] = {lease, cents, until: now + 3600000};
    save();
    const session = await stripe.checkout.sessions
      .create(
      {
        mode: 'payment',
        metadata: {pmRef: key},
        expires_at: Math.floor((now + 3600000) / 1000),
        success_url: site + '/?checkout=processing',
        cancel_url: site + '/?checkout=cancelled',
        line_items: [
          {
            quantity: 1,
            price_data: {currency: 'usd', unit_amount: cents, product_data: {name: 'Rent payment'}},
          },
        ],
      },
      {idempotencyKey: key},
    )
      .catch((e) => {
        // No payment page was ever opened, so nothing should block the next try.
        s.pending[key].failed = true;
        save();
        console.error('Checkout could not start', e instanceof Error ? e.message : '');
        throw Error('The payment page could not open. Try again in a minute.');
      });
    s.pending[key].url = session.url || undefined;
    save();
    return session.url;
  }
  let busy = false;
  // Emergencies go first, even past emails that were already waiting.
  const rank = (m: State['mail'][number]) => (m.kind === 'Alert' || m.kind === 'Backup' ? (m.ticket ? 0 : 1) : 2);
  const nextMail = () =>
    s.mail
      .filter((m) => m.status === 'Queued' && m.next <= Date.now())
      .sort((a, b) => rank(a) - rank(b) || a.at - b.at)[0];
  async function flush() {
    if (!mail || busy) return;
    busy = true;
    try {
      // Picked one at a time, so an alarm raised during a long batch is next, not last.
      for (let m = nextMail(), sent = 0; m && sent < 50; m = nextMail(), sent++) {
        const answered =
          m.key.startsWith('ask:') && !s.lateFees?.some((q) => 'ask:' + q.key === m.key && !q.added);
        if (answered || !eligible(s, m, Date.now())) {
          m.status = 'Cancelled';
          save();
          continue;
        }
        // A failed send can become eligible for retry while the owner changes a rule.
        if (tenantMessage(m.kind) && (s.pauseTenantEmail || s.rules[m.kind] === 'In app only')) {
          m.status = 'In app only';
          save();
          continue;
        }
        const internal = ['Alert', 'Backup', 'Digest'].includes(m.kind);
        const to =
          m.kind === 'Backup'
            ? env.PM_BACKUP_EMAIL
            : internal
              ? env.PM_OWNER_EMAIL
              : s.db.leases.find((l) => l.lease_id === m.lease)?.tenant_email;
        if (!to) {
          m.status = 'Failed';
          m.reason = 'Missing email address';
          save();
          continue;
        }
        m.recipient = to;
        m.tries++;
        m.status = 'Sending';
        save();
        try {
          const link =
            site +
            '/?tab=' +
            (m.ticket ? (internal ? 'repairs' : 'report') : internal ? 'rent' : 'alerts') +
            (m.ticket ? '&ticket=' + encodeURIComponent(m.ticket) : '');
          const sending = mail.emails.send(
            {
              from: env.PM_FROM!,
              replyTo: env.PM_REPLY_TO,
              to,
              subject: 'Sacred Heart Apartments — ' + m.kind + ' ' + (m.ticket || ''),
              // The backup contact has no account to open.
              text: m.text + (m.kind === 'Backup' ? '' : '\n\nOpen your account: ' + link),
            },
            {idempotencyKey: m.id},
          );
          // The key above makes a retry safe if this one did arrive.
          const result = await Promise.race([
            sending,
            new Promise<never>((_, reject) => setTimeout(reject, 20000, Error('Timed out')).unref()),
          ]);
          if (!result.data) throw Error('Provider error');
          m.provider = result.data.id;
          m.status = 'Accepted';
        } catch {
          m.status = m.tries >= 4 ? 'Failed' : 'Queued';
          m.next = Date.now() + 60000 * 2 ** m.tries;
          if (m.status === 'Failed' && !internal)
            queue(
              s,
              'Alert',
              m.lease,
              'failure:' + m.id,
              `We could not email ${nameOf(s, m.lease)}. Call or text them instead. The message was: ${m.text}`,
              Date.now(),
            );
        }
        save();
      }
    } finally {
      busy = false;
    }
  }
  return {checkout, flush, online: !!stripe, delivery: !!mail};
}
