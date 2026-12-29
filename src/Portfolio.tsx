import React, {useEffect, useRef, useState} from 'react';
import App from './App';
import type {State, Case} from '../automation/engine';
import type {Issue} from '../automation/issues';
import {buttonClass, inputClass} from './components/ui/controls';

export type Alert = {id: string; at: number; text: string; ticket?: string; kind: string};
export type Portfolio = State & {
  /** A tenant's own repairs and messages. Empty for the landlord, who gets the full records. */
  issues: Issue[];
  alerts: Alert[];
  role: string;
  sheetUrl?: string;
  zone?: string;
  live: boolean;
  delivery: boolean;
  scheduled: boolean;
  online: boolean;
  fees: boolean;
  today: string;
};
export type Send = (
  type: string,
  fields?: Record<string, unknown>,
  /** Shows the problem next to what was being done, instead of across the top. */
  onProblem?: (message: string) => void,
) => Promise<any>;
let token = sessionStorage.getItem('pm.session') || '';
async function request(path: string, body?: object) {
  const r = await fetch('/api/' + path, {
    method: body ? 'POST' : 'GET',
    headers: {Authorization: token, 'Content-Type': 'application/json'},
    body: body ? JSON.stringify(body) : undefined,
  });
  if (r.status === 401) {
    sessionStorage.removeItem('pm.session');
    token = '';
    throw Error('Sign in required');
  }
  if (!r.ok) throw Error((await r.json().catch(() => null))?.error || 'Could not complete the request.');
  return r.json();
}
export function PortfolioRoot() {
  const [p, set] = useState<Portfolio>();
  const [error, fail] = useState('');
  const [login, ask] = useState(false);
  const version = useRef(0);
  const waiting = useRef(new Map<string, string>());
  const loaded = useRef(false);
  loaded.current = !!p;
  function problem(e: Error) {
    if (e.message === 'Sign in required') {
      // The app stays open behind the sign-in form, so a half-written report is not lost.
      // An old demo session ends when the server restarts. Without it the demo opens again.
      request('portfolio').then(set, () => ask(true));
      return;
    }
    fail(e.message);
  }
  /** Demo only: the server itself limits what the tenant view can load. */
  const switchView = async (lease?: string) => {
    version.current++;
    try {
      const from = token;
      token = '';
      try {
        if (lease) token = (await request('demo-session', {lease})).token;
      } catch (e) {
        token = from;
        throw e;
      }
      sessionStorage.setItem('pm.session', token);
      const next = await request('portfolio');
      version.current++;
      history.replaceState({}, '', '/');
      set(next);
    } catch (e) {
      problem(e as Error);
    }
  };
  useEffect(() => {
    const refresh = async () => {
      const v = version.current;
      if (document.hidden || login) return;
      try {
        const data = await request('portfolio');
        if (v === version.current) set(data);
      } catch (e) {
        // The offline notice already covers a lost signal.
        if (!(e instanceof TypeError && loaded.current)) problem(e as Error);
      }
    };
    refresh();
    const interval = setInterval(refresh, 20000);
    return () => clearInterval(interval);
  }, [login]);
  const send: Send = async (type, fields = {}, onProblem) => {
    const session = token;
    const signature = JSON.stringify([type, fields]);
    const id = waiting.current.get(signature) || crypto.randomUUID();
    waiting.current.set(signature, id);
    version.current++;
    try {
      const result = await request('action', {...fields, type, id});
      waiting.current.delete(signature);
      version.current++;
      // The view was switched while this was on its way: it belongs to someone else's screen.
      if (session !== token) return null;
      if (result.db) set(result);
      fail('');
      return result;
    } catch (e) {
      // A message that fails says so in the conversation, beside the message itself.
      const message =
        e instanceof TypeError ? 'No connection. Check your signal and try again.' : (e as Error).message;
      if (session !== token && token) return null;
      if (message === 'Sign in required') {
        onProblem?.('Your session ended. Close this and sign in again.');
        problem(e as Error);
      }
      else if (onProblem) onProblem(message);
      else if (!['chat', 'report', 'reply'].includes(type)) fail(message);
      return null;
    }
  };
  const gate = (
      <main className="mx-auto max-w-md space-y-5 px-5 py-16 text-body">
        <h1 className="text-title">Sacred Heart Apartments</h1>
        {login ? (
          <form
            className="space-y-4"
            onSubmit={async (e) => {
              e.preventDefault();
              try {
                token = (await request('login', {key: new FormData(e.currentTarget).get('key')})).token;
                sessionStorage.setItem('pm.session', token);
                // Load the new account before the form lifts, so nobody else's screen shows.
                const next = await request('portfolio');
                version.current++;
                set(next);
                ask(false);
                fail('');
              } catch {
                fail('Check your access key or try again later.');
              }
            }}
          >
            <label>
              Private access key
              <input className={inputClass()} name="key" type="password" required />
            </label>
            <button className={buttonClass()}>Sign in</button>
          </form>
        ) : (
          <p>Opening your account…</p>
        )}
        {error && <p role="alert">{error}</p>}
      </main>
    );
  if (!p) return gate;
  return (
    <>
      {error && !login && (
        <button
          role="alert"
          className="fixed top-2 left-1/2 z-[100] max-w-lg -translate-x-1/2 bg-danger p-4 text-surface"
          onClick={() => fail('')}
        >
          {error} <span className="underline">Dismiss</span>
        </button>
      )}
      {login && <div className="fixed inset-0 z-50 overflow-y-auto bg-canvas">{gate}</div>}
      <div inert={login}>
        <App key={p.role} p={p} send={send} switchView={switchView} />
      </div>
    </>
  );
}
export function logout() {
  void request('logout', {}).finally(() => {
    sessionStorage.removeItem('pm.session');
    location.replace('/');
  });
}
const active = new URLSearchParams(location.search).get('ticket');
function Ticket({t, send, p}: {t: Case; send: Send; p: Portfolio}) {
  const [amount, setAmount] = useState(String(t.amount || ''));
  const [method, setMethod] = useState(t.method || 'Zelle');
  const [reply, setReply] = useState('');
  const [busy, setBusy] = useState(false);
  const verify = t.category === 'Payment verification';
  const decide = async (action: string) => {
    setBusy(true);
    await send('decision', {ticket: t.id, action, amount: Number(amount), method, reply});
    setBusy(false);
  };
  return (
    <details open={active === t.id || t.urgent || undefined} className="border-b border-hairline py-3">
      <summary className="cursor-pointer break-words text-label font-semibold">
        <span>
          {t.urgent && <strong className="text-danger">Urgent </strong>}
          {p.db.leases.find((l) => l.lease_id === t.lease)?.tenant_name}
          <span className="block font-normal text-subtext">
            {t.category}, {t.status}
          </span>
        </span>
      </summary>
      <p className="my-2 text-meta">
        {t.id}, {new Date(t.created).toLocaleString()}
      </p>
      {t.notes.map((n, i) => (
        <p className="mb-2 break-words" key={i}>
          {n}
        </p>
      ))}
      {t.photo && <img src={t.photo} alt="Renter attachment" className="max-h-48" />}
      {!t.closed && (
        <fieldset disabled={busy} className="my-3 flex min-w-0 flex-wrap items-end gap-2">
          {t.urgent && !t.ack && (
            <button className={buttonClass('secondary')} onClick={() => decide('ack')}>
              Acknowledge
            </button>
          )}
          {verify ? (
            <>
              <p className="w-full text-label">
                Reminders resume {new Date(t.created + 86400000).toLocaleString()}. Penalties stay paused
                until review. Check the ledger before confirming.
              </p>
              <label>
                Received ($)
                <input
                  className={inputClass()}
                  type="number"
                  step=".01"
                  min=".01"
                  value={amount}
                  onChange={(e) => setAmount(e.target.value)}
                />
              </label>
              <label>
                Method
                <select
                  className={inputClass()}
                  value={method}
                  onChange={(e) => setMethod(e.target.value)}
                >
                  {['Zelle', 'Cash', 'Check', 'Other'].map((v) => (
                    <option key={v}>{v}</option>
                  ))}
                </select>
              </label>
              <button
                className={buttonClass()}
                disabled={!(Number(amount) > 0)}
                onClick={() => decide('confirm')}
              >
                Confirm payment
              </button>
              <button className={buttonClass('secondary')} onClick={() => decide('reject')}>
                Reject claim
              </button>
            </>
          ) : (
            <>
              <label className="grow">
                Reply to renter
                <input
                  className={inputClass()}
                  value={reply}
                  onChange={(e) => setReply(e.target.value)}
                />
              </label>
              <button
                className={buttonClass()}
                disabled={!reply.trim()}
                onClick={() => decide('resolve')}
              >
                Reply and close
              </button>
            </>
          )}
        </fieldset>
      )}
    </details>
  );
}
export function Automation({p, send}: {p: Portfolio; send: Send}) {
  const open = p.cases.filter((t) => !t.closed);
  const queue = p.mail.filter((m) => m.status === 'Approval' || m.status === 'Review only');
  const issues = p.mail.filter((m) => ['Failed', 'Uncertain'].includes(m.status));
  return (
    <details
      className="requests mb-6 border-y border-hairline"
      open={Boolean(active || open.length || queue.length || issues.length) || undefined}
    >
      <summary className="font-semibold text-label">
        <span>
          Requests and automation
          {open.length + queue.length + issues.length > 0 && (
            <span className="mt-1 block text-meta font-normal text-subtext">
              {open.length} open requests, {queue.length} drafts, {issues.length} delivery issues
            </span>
          )}
        </span>
      </summary>
      {open.map((t) => (
        <Ticket key={t.id} t={t} p={p} send={send} />
      ))}
      <details className="py-3" open={p.cases.some((c) => c.closed && c.id === active) || undefined}>
        <summary className="cursor-pointer font-semibold">Closed requests</summary>
        {!p.cases.some((c) => c.closed) && <p className="text-meta text-subtext">No closed requests.</p>}
        {p.cases
          .filter((t) => t.closed)
          .map((t) => (
            <Ticket key={t.id} t={t} p={p} send={send} />
          ))}
      </details>
      <details className="py-3" open={queue.length + issues.length > 0 || undefined}>
        <summary className="cursor-pointer font-semibold">Email and approvals</summary>
        {!p.mail.length && <p className="text-meta text-subtext">No emails or drafts yet.</p>}
        {[
          ...queue,
          ...issues,
          ...p.mail
            .filter((m) => !queue.includes(m) && !issues.includes(m))
            .reverse()
            .slice(0, 40),
        ].map((m) => (
          <div key={m.id} className="space-y-2 border-b border-hairline py-3 text-label">
            <strong>
              {m.kind}, {m.status}
            </strong>{' '}
            <span className="block text-meta text-subtext">
              {m.recipient || m.lease} {new Date(m.at).toLocaleString()}
            </span>
            <p>{m.text}</p>
            {m.status === 'Review only' && (
              <button
                className={buttonClass('secondary')}
                onClick={() => send('dismissReview', {message: m.id})}
              >
                Mark reviewed
              </button>
            )}
            {m.status === 'Approval' && (
              <div className="flex gap-3">
                {[true, false].map((approve) => (
                  <button
                    key={String(approve)}
                    className={buttonClass(approve ? 'primary' : 'secondary')}
                    onClick={() => send('mail', {message: m.id, approve})}
                  >
                    {approve ? 'Approve' : 'Cancel'}
                  </button>
                ))}
              </div>
            )}
          </div>
        ))}
      </details>
      <details className="py-3">
        <summary className="cursor-pointer font-semibold">Automation settings</summary>
        <dl className="mt-3 grid gap-3 text-meta sm:grid-cols-4">
          {Object.entries({
            Scheduler: p.scheduled,
            Email: p.delivery,
            Checkout: p.online,
            'Late fees': p.fees,
          }).map(([name, enabled]) => (
            <div key={name}>
              <dt className="text-subtext">{name}</dt>
              <dd className="font-medium">{enabled ? 'Enabled' : 'Off'}</dd>
            </div>
          ))}
        </dl>
        <label className="mt-4 block max-w-sm">
          Days before rent is due
          <select
            className={inputClass()}
            value={p.lead}
            onChange={(e) => send('lead', {days: Number(e.target.value)})}
          >
            {Array.from({length: 28}, (_, i) => (
              <option key={i}>{i + 1}</option>
            ))}
          </select>
        </label>
        <p className="mt-4 text-label">
          Formal notices require manual review and delivery. Settings apply to new messages.
        </p>
        <div className="grid gap-x-8 sm:grid-cols-2">
          {Object.entries(p.rules).map(([kind, value]) => (
            <label
              key={kind}
              className="grid grid-cols-2 items-center gap-2 border-b border-hairline py-2 text-label"
            >
              {kind}
              <select
                className={inputClass()}
                value={value}
                onChange={(e) => send('settings', {kind, mode: e.target.value})}
              >
                {!['Pay or Quit', 'Eviction', 'Entry Notice'].includes(kind) && (
                  <option>Automatic</option>
                )}
                <option>Approval</option>
                <option>Disabled</option>
              </select>
            </label>
          ))}
        </div>
      </details>
    </details>
  );
}
