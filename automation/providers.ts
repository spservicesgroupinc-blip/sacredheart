import type {Express} from 'express';
import express from 'express';
import Stripe from 'stripe';
import {Resend} from 'resend';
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
        previous * 100 < p.cents ||
        s.cases.some((t) => t.lease === p.lease && !t.closed && t.category === 'Payment verification')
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
    } else if (!p.paid && !p.failed) p.until = now + 7 * day;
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
      if (event.type === 'email.received') {
        const email = await mail.emails.receiving.get(event.data.email_id);
        if (!email.data) return void res.sendStatus(503);
        if (s.seen.includes(id)) return void res.sendStatus(200);
        const from = (email.data.from.match(/<([^>]+)>/)?.[1] || email.data.from).trim().toLowerCase();
        const matches = s.db.leases.filter((l) => l.tenant_email.toLowerCase() === from);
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
          if (m.status === 'Failed' && m.lease)
            queue(
              s,
              'Alert',
              m.lease,
              'failure:' + m.id,
              'Email delivery failed. Check the outbox.',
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
    requireThat(stripe, 'Hosted payment is not configured. Report an external payment in chat.');
    const now = Date.now();
    const l = s.db.leases.find((l) => l.lease_id === lease);
    const cents = Math.round(balance(s, lease) * 100);
    requireThat(
      l && !l.block_online_payments && cents > 0 && !held(s, lease, now, true),
      'Payment blocked, under review, already pending or paid',
    );
    const key = uid();
    s.pending[key] = {lease, cents, until: now + 3600000};
    save();
    const session = await stripe.checkout.sessions.create(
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
    );
    s.pending[key].url = session.url || undefined;
    save();
    return session.url;
  }
  let busy = false;
  async function flush() {
    if (!mail || busy) return;
    busy = true;
    try {
      for (const m of s.mail
        .filter((m) => m.status === 'Queued' && m.next <= Date.now())
        .sort((a, b) => Number(b.kind === 'Alert') - Number(a.kind === 'Alert'))
        .slice(0, 15)) {
        if (m.status !== 'Queued') continue;
        if (!eligible(s, m, Date.now())) {
          m.status = 'Cancelled';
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
            (internal ? 'ledger' : 'chat') +
            (m.ticket ? '&ticket=' + encodeURIComponent(m.ticket) : '');
          const result = await mail.emails.send(
            {
              from: env.PM_FROM!,
              replyTo: env.PM_REPLY_TO,
              to,
              subject: 'Sacred Heart Apartments — ' + m.kind + ' ' + (m.ticket || ''),
              text: m.text + '\n\nOpen your account: ' + link,
            },
            {idempotencyKey: m.id},
          );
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
              'Email submission failed. Review the outbox.',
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
