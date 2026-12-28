import React, {useState} from 'react';
import type {LateFeeQuestion, Mail} from '../../../automation/engine';
import {calculateLeaseBalance, calculateMonthCollected} from '../../lib/pmEngine';
import {rentStatus, unpaidRent} from '../../lib/rent';
import type {PMDatabase} from '../../types/pm';
import {buttonClass, Pick} from '../ui/controls';
import {timeLabel} from '../tenant/chat/thread';
import {day, dollars, money, month} from '../ui/format';

const FILTERS = {all: 'All', overdue: 'Overdue', paid: 'Paid'} as const;
type Filter = keyof typeof FILTERS;

interface OwnerRentProps {
  db: PMDatabase;
  today: string;
  questions: LateFeeQuestion[];
  emergencies: number;
  mail: Mail[];
  onRecord: (leaseId?: string) => void;
  onAddLateFee: (key: string) => Promise<boolean>;
  onSelect: (unitId: string, leaseId: string) => void;
  onOpenRepairs: () => void;
}

/** The rent roll grid, from three columns on a phone to five on a desktop. */
const ROLL_GRID =
  'grid grid-cols-[minmax(0,1fr)_minmax(0,9rem)_minmax(4.5rem,auto)] items-center gap-x-3 sm:grid-cols-[minmax(0,1fr)_minmax(0,9rem)_minmax(4.5rem,auto)_minmax(4.5rem,auto)] sm:gap-x-4 lg:grid-cols-[minmax(0,1.6fr)_minmax(6rem,1fr)_minmax(4.5rem,auto)_minmax(4.5rem,auto)_minmax(4rem,auto)]';

const initialsOf = (name: string) =>
  name
    .split(' ')
    .filter(Boolean)
    .map((word) => word[0])
    .join('')
    .slice(0, 2)
    .toUpperCase();

export const OwnerRent: React.FC<OwnerRentProps> = ({
  db,
  today,
  questions,
  emergencies,
  mail,
  onRecord,
  onAddLateFee,
  onSelect,
  onOpenRepairs,
}) => {
  const [filter, setFilter] = useState<Filter>('all');
  const rows = db.leases.flatMap((lease) => {
    const unit = db.properties_units.find((u) => u.unit_id === lease.unit_id);
    if (!unit) return [];
    const ledger = db.rent_ledger.filter((e) => e.lease_id === lease.lease_id);
    const balance = calculateLeaseBalance(lease.lease_id, ledger);
    // Former tenants stay on the list only while money is still owed either way.
    if (lease.end_date < today && balance === 0) return [];
    return [{lease, unit, ledger, balance, status: rentStatus(lease, ledger, today)}];
  });
  const overdue = rows.filter((r) => r.status.state === 'overdue');
  const paid = rows.filter((r) => r.status.state === 'paid');
  const visible = {all: rows, overdue, paid}[filter];
  const owed = overdue.reduce((sum, r) => sum + r.balance, 0);
  const period = today.slice(0, 7);
  const summary = mail.findLast((m) => m.kind === 'Digest');
  // A week of money and email problems. Repairs and late fee questions have their own place.
  const weekAgo = Date.parse(today) - 7 * 86400000;
  const notes = mail
    .filter(
      (m) =>
        m.at > weekAgo &&
        ((m.kind === 'Alert' && !m.ticket && !m.key.startsWith('ask:') && m.status !== 'Cancelled') ||
          (['Alert', 'Backup'].includes(m.kind) && m.status === 'Failed')),
    )
    .reverse();
  // This month's roll: the rent the tenants on the book owe for the current cycle.
  const due = rows
    .filter((r) => r.lease.start_date <= today && r.lease.end_date >= today)
    .reduce((sum, r) => sum + r.lease.rent_amount, 0);
  const collected = calculateMonthCollected(db.rent_ledger, period);
  const collectedPct = due > 0 ? Math.min(100, Math.round((collected / due) * 100)) : 0;

  return (
    <div className="pb-8">
      <header className="mb-8">
        <h1 className="text-display">Rent</h1>
        <p className="mt-2 text-copy text-subtext">{month(period + '-01')}</p>
      </header>

      <dl className="panel mb-4 grid grid-cols-1 divide-y divide-rule sm:grid-cols-3 sm:divide-x sm:divide-y-0">
        <div className="px-4 py-4 sm:py-5">
          <dt className="text-meta text-subtext">Collected</dt>
          <dd className="mt-1">
            <span className="money block text-display font-bold tracking-[-0.02em] text-heading">
              {dollars(collected)}
            </span>
            <span className="block text-meta text-subtext">
              of {dollars(due)} due, {collectedPct}%
            </span>
            <div
              className="mt-2 h-1.5 overflow-hidden rounded-full bg-neutral"
              role="img"
              aria-label={`${collectedPct} percent collected`}
            >
              <div className="h-full rounded-full bg-primary" style={{width: `${collectedPct}%`}} />
            </div>
          </dd>
        </div>
        <div className="px-4 py-4 sm:py-5 sm:pl-6">
          <dt className="text-meta text-subtext">Overdue</dt>
          <dd className="mt-1">
            <span
              className={`money block text-display font-bold tracking-[-0.02em] ${
                owed ? 'text-danger' : 'text-heading'
              }`}
            >
              {dollars(owed)}
            </span>
            <span className="block text-meta text-subtext">
              {overdue.length === 1 ? '1 tenant' : `${overdue.length} tenants`}
            </span>
          </dd>
        </div>
        <div className="px-4 py-4 sm:py-5 sm:pl-6">
          <dt className="text-meta text-subtext">Paid in full</dt>
          <dd className="mt-1">
            <span className="money block text-display font-bold tracking-[-0.02em] text-heading">
              {paid.length} of {rows.length}
            </span>
            <span className="block text-meta text-subtext">tenants</span>
          </dd>
        </div>
      </dl>

      {emergencies > 0 && (
        <div
          role="alert"
          className="mb-4 flex flex-wrap items-center gap-x-6 gap-y-2 rounded-card border border-danger/30 bg-danger-soft px-4 py-3"
        >
          <p className="text-label font-semibold text-danger">
            {emergencies === 1 ? 'Emergency repair' : 'Emergency repairs'}
          </p>
          <p className="min-w-0 flex-1 text-label text-body">
            {emergencies === 1 ? 'An emergency needs' : `${emergencies} emergencies need`} your answer.
          </p>
          <button type="button" onClick={onOpenRepairs} className={buttonClass('danger')}>
            Open repairs
          </button>
        </div>
      )}

      {questions.map((q) => {
        const row = rows.find((r) => r.lease.lease_id === q.lease);
        return (
          row && (
            <LateFeeCard
              key={q.key}
              question={q}
              name={row.lease.tenant_name}
              unit={row.unit.unit_number}
              balance={row.balance}
              left={unpaidRent(row.ledger, q.cycle)}
              onYes={() => onRecord(q.lease)}
              onNo={() => onAddLateFee(q.key)}
            />
          )
        );
      })}

      <section aria-label="Rent roll" className="panel">
        <div className="flex flex-wrap items-center gap-x-4 gap-y-1 border-b border-rule px-4 py-2">
          <h2 className="text-meta font-bold text-heading">Rent roll</h2>
          <div role="group" aria-label="Show tenants" className="ml-auto flex flex-wrap gap-x-3">
            {(Object.keys(FILTERS) as Filter[]).map((key) => (
              <Pick key={key} active={key === filter} onClick={() => setFilter(key)}>
                {FILTERS[key]} <span className="text-meta font-normal text-subtext">{{all: rows, overdue, paid}[key].length}</span>
              </Pick>
            ))}
          </div>
        </div>
        <p role="status" className="sr-only">
          {visible.length} tenants shown
        </p>
        {visible.length === 0 ? (
          <p className="px-4 py-10 text-label text-subtext">
            {filter === 'overdue' ? 'No one is overdue.' : filter === 'paid' ? 'No one has paid yet.' : 'No tenants yet.'}
          </p>
        ) : (
          [...new Set(visible.map((r) => r.unit.property_name))].map((name) => {
            const address = visible.find((r) => r.unit.property_name === name)?.unit.address;
            return (
              <div key={name}>
                <div className="flex flex-wrap items-baseline gap-x-4 gap-y-0.5 px-4 pb-2 pt-5">
                  <h3 className="display-tight text-meta font-semibold text-heading">{name}</h3>
                  {address && <p className="text-meta text-subtext">{address}</p>}
                </div>
                <div
                  aria-hidden="true"
                  className={`${ROLL_GRID} border-b border-rule px-4 pb-2 text-meta font-medium text-subtext`}
                >
                  <span>Tenant</span>
                  <span>Status</span>
                  <span className="hidden text-right sm:block">Rent</span>
                  <span className="text-right">Balance</span>
                  <span className="hidden lg:block" />
                </div>
                <div className="divide-y divide-rule">
                  {visible
                    .filter((r) => r.unit.property_name === name)
                    .map(({lease, unit, ledger, balance, status}) => {
                      const left = unpaidRent(ledger, period);
                      const partial = left > 0 && left < lease.rent_amount;
                      const chip =
                        status.state === 'paid'
                          ? {cls: 'chip chip-good', label: 'Paid'}
                          : status.state === 'overdue'
                            ? {cls: 'chip chip-late', label: 'Overdue'}
                            : partial
                              ? {cls: 'chip chip-part', label: 'Partial'}
                              : {cls: 'chip', label: 'Due today'};
                      const note =
                        status.state === 'today'
                          ? 'Due today'
                          : status.extrasOnly
                            ? 'Rent paid, other charges owed'
                            : `Overdue since ${day(status.date)}`;
                      return (
                        <button
                          key={lease.lease_id}
                          type="button"
                          aria-haspopup="dialog"
                          onClick={() => onSelect(unit.unit_id, lease.lease_id)}
                          className={`${ROLL_GRID} group min-h-14 w-full px-4 py-3 text-left hover:bg-neutral`}
                        >
                          <span className="flex min-w-0 items-center gap-3">
                            <span
                              aria-hidden="true"
                              className="grid size-[30px] shrink-0 place-items-center rounded-full bg-brand-soft text-meta font-semibold text-accent"
                            >
                              {initialsOf(lease.tenant_name)}
                            </span>
                            <span className="min-w-0">
                              <span className="block truncate text-label font-semibold text-heading">
                                {lease.tenant_name}
                              </span>
                              <span className="block truncate text-meta text-subtext">
                                <span className="sr-only">Unit </span>
                                {unit.unit_number}
                              </span>
                            </span>
                          </span>
                          <span className="min-w-0">
                            <span className={chip.cls}>{chip.label}</span>
                            {status.state !== 'paid' && note !== chip.label && (
                              <span className="mt-0.5 block text-meta text-subtext">{note}</span>
                            )}
                            {lease.block_online_payments && (
                              <span className="mt-0.5 block text-meta text-subtext">Online payments paused</span>
                            )}
                          </span>
                          <span className="hidden text-right sm:block">
                            <span className="money block text-label text-heading">
                              <span className="sr-only">Monthly rent </span>
                              {dollars(lease.rent_amount)}
                            </span>
                            <span className="block text-meta text-subtext">monthly rent</span>
                          </span>
                          <span className="text-right">
                            {balance > 0 ? (
                              <span className="money block text-label font-semibold text-danger">
                                <span className="sr-only">Owes </span>
                                {dollars(balance)}
                              </span>
                            ) : (
                              <span className="money block text-label text-heading">
                                {balance < 0 ? dollars(-balance) : dollars(0)}
                              </span>
                            )}
                            <span className="block text-meta text-subtext">
                              {balance > 0 ? 'owed now' : balance < 0 ? 'credit' : 'paid'}
                            </span>
                          </span>
                          <span className="hidden text-right text-meta font-semibold text-accent underline-offset-4 group-hover:underline lg:block">
                            Open
                          </span>
                        </button>
                      );
                    })}
                </div>
              </div>
            );
          })
        )}
      </section>

      {notes.length > 0 && (
        <section aria-labelledby="notes" className="mt-4">
          <div className="panel">
            <div className="border-b border-rule px-4 py-3">
              <h2 id="notes" className="text-meta font-bold text-heading">
                Needs a look
              </h2>
            </div>
            <ul className="divide-y divide-rule">
              {notes.map((m) => (
                <li key={m.id} className="px-4 py-3 text-label break-words">
                  {m.status === 'Failed' && (
                    <strong className="block font-semibold">
                      {m.kind === 'Backup'
                        ? 'The backup contact could not be emailed.'
                        : 'This could not be emailed to you.'}
                    </strong>
                  )}
                  {m.text}
                  <span className="block text-meta text-subtext">{timeLabel(new Date(m.at).toISOString())}</span>
                </li>
              ))}
            </ul>
          </div>
        </section>
      )}
      {summary && (
        <section aria-labelledby="summary" className="mt-4">
          <div className="panel">
            <div className="border-b border-rule px-4 py-3">
              <h2 id="summary" className="text-meta font-bold text-heading">
                Daily summary
              </h2>
            </div>
            <div className="px-4 py-4">
              <p className="text-meta text-subtext">{timeLabel(new Date(summary.at).toISOString())}</p>
              <p className="mt-2 text-copy">{summary.text}</p>
            </div>
          </div>
        </section>
      )}
    </div>
  );
};

const LateFeeCard: React.FC<{
  key?: React.Key;
  question: LateFeeQuestion;
  name: string;
  unit: string;
  balance: number;
  /** Unpaid rent for the month the question is about. */
  left: number;
  onYes: () => void;
  onNo: () => Promise<boolean>;
}> = ({question, name, unit, balance, left, onYes, onNo}) => {
  const [sure, setSure] = useState(false);
  const [busy, setBusy] = useState(false);
  return (
    <section aria-label={`Late fee question, unit ${unit}`} className="panel mb-4 p-4 sm:p-5">
      <div className="flex items-start gap-3">
        <span
          aria-hidden="true"
          className="grid size-9 shrink-0 place-items-center rounded-full bg-brand-soft text-meta font-semibold text-accent"
        >
          {initialsOf(name)}
        </span>
        <div className="min-w-0">
          <h2 className="text-section">
            {sure ? `Add a ${dollars(question.amount)} late fee?` : `Did ${name} pay another way?`}
          </h2>
          <p className="mt-1 text-meta text-body">
            {sure
              ? `${name} will owe ${money(balance + question.amount)} and get an alert. This can’t be undone in the app.`
              : `Unit ${unit} still owes ${money(left)} for rent due ${day(question.cycle)}. No late fee is added until you answer.`}
          </p>
        </div>
      </div>
      <div className="mt-4 flex flex-wrap gap-2">
        {sure ? (
          <>
            <button
              type="button"
              disabled={busy}
              className={buttonClass('primary')}
              onClick={async () => {
                setBusy(true);
                if (!(await onNo())) setBusy(false);
              }}
            >
              Add late fee
            </button>
            <button type="button" className={buttonClass('secondary')} onClick={() => setSure(false)}>
              Go back
            </button>
          </>
        ) : (
          <>
            <button type="button" className={buttonClass('primary')} onClick={onYes}>
              Yes, record it
            </button>
            <button type="button" className={buttonClass('secondary')} onClick={() => setSure(true)}>
              No, they didn’t
            </button>
          </>
        )}
      </div>
    </section>
  );
};
