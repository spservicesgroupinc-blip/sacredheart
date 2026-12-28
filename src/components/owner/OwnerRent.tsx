import React, {useState} from 'react';
import type {LateFeeQuestion, Mail} from '../../../automation/engine';
import {calculateLeaseBalance, calculateMonthCollected} from '../../lib/pmEngine';
import {rentStatus, unpaidRent} from '../../lib/rent';
import type {PMDatabase} from '../../types/pm';
import {buttonClass} from '../ui/controls';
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
    const last = ledger
      .filter((e) => e.type === 'Payment')
      .reduce((latest, e) => (e.date > latest ? e.date : latest), '');
    return [{lease, unit, ledger, balance, last, status: rentStatus(lease, ledger, today)}];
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

  return (
    <div className="roll pb-8">
      <header className="roll-head">
        <div>
          <h1 className="text-display">Rent</h1>
          <p>{month(period + '-01')}</p>
        </div>
        <button type="button" onClick={() => onRecord()} className={buttonClass('primary', 'min-h-12')}>
          Record a payment
        </button>
      </header>

      {emergencies > 0 && (
        <div role="alert" className="mt-6 rounded-control bg-emergency p-4 text-on-emergency">
          <p className="text-copy font-semibold">
            {emergencies === 1 ? 'An emergency needs' : `${emergencies} emergencies need`} your answer.
          </p>
          <button
            type="button"
            onClick={onOpenRepairs}
            className="mt-2 min-h-12 rounded-control bg-on-emergency px-4 text-label font-semibold text-emergency"
          >
            Open repairs
          </button>
        </div>
      )}

      <dl className="totals money">
        <div>
          <dt>Collected</dt>
          <dd>{dollars(calculateMonthCollected(db.rent_ledger, period))}</dd>
          <dd>this month</dd>
        </div>
        <div>
          <dt>Overdue</dt>
          <dd className={owed ? 'text-accent' : ''}>{dollars(owed)}</dd>
          <dd>{overdue.length === 1 ? '1 tenant' : `${overdue.length} tenants`}</dd>
        </div>
        <div>
          <dt>Paid</dt>
          <dd>
            {paid.length} of {rows.length}
          </dd>
          <dd>tenants</dd>
        </div>
      </dl>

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

      <div className="roll-tools">
        <div role="group" aria-label="Show tenants" className="roll-tabs">
          {(Object.keys(FILTERS) as Filter[]).map((key) => (
            <button key={key} type="button" aria-pressed={key === filter} onClick={() => setFilter(key)}>
              {FILTERS[key]} <span>{{all: rows, overdue, paid}[key].length}</span>
            </button>
          ))}
        </div>
      </div>
      <p role="status" className="sr-only">
        {visible.length} tenants shown
      </p>
      {visible.length === 0 ? (
        <p className="py-8 text-copy">
          {filter === 'overdue' ? 'No one is overdue.' : filter === 'paid' ? 'No one has paid yet.' : 'No tenants yet.'}
        </p>
      ) : (
        <div className="unit-list">
          <div className="unit-columns column-labels" aria-hidden="true">
            <span>Unit</span>
            <span>Tenant</span>
            <span>Last payment</span>
            <span>Monthly rent</span>
            <span>Balance</span>
          </div>
          {[...new Set(visible.map((r) => r.unit.property_name))].map((name) => (
            <section aria-label={name} key={name}>
              <h2 className="building-name">{name}</h2>
              {visible
                .filter((r) => r.unit.property_name === name)
                .map(({lease, unit, balance, last, status}) => (
                  <button
                    key={lease.lease_id}
                    type="button"
                    className="unit-columns unit-line money"
                    aria-haspopup="dialog"
                    onClick={() => onSelect(unit.unit_id, lease.lease_id)}
                  >
                    <span className="unit-id">
                      <span className="sr-only">Unit </span>
                      {unit.unit_number}
                    </span>
                    <span className="unit-name">
                      {lease.tenant_name}
                      {status.state !== 'paid' && (
                        <small>
                          {status.state === 'today'
                            ? 'Due today'
                            : status.extrasOnly
                              ? 'Rent paid, other charges owed'
                              : `Overdue since ${day(status.date)}`}
                        </small>
                      )}
                      {lease.block_online_payments && <small>Online payments paused</small>}
                    </span>
                    <span className="unit-expiry">
                      <span className="sr-only">Last payment </span>
                      {last ? day(last) : 'None yet'}
                    </span>
                    <span className="unit-rent">
                      <span className="sr-only">Monthly rent </span>
                      {dollars(lease.rent_amount)}
                    </span>
                    <span className={`unit-balance ${balance > 0 ? 'owing' : 'paid'}`}>
                      {balance > 0 ? (
                        <>
                          <span className="sr-only">Owes </span>
                          {dollars(balance)}
                        </>
                      ) : balance < 0 ? (
                        `${dollars(-balance)} credit`
                      ) : (
                        'Paid'
                      )}
                    </span>
                  </button>
                ))}
            </section>
          ))}
        </div>
      )}

      {notes.length > 0 && (
        <section aria-labelledby="notes" className="mt-10">
          <h2 id="notes" className="text-section">
            Needs a look
          </h2>
          <ul className="mt-2 divide-y divide-hairline border-y border-hairline">
            {notes.map((m) => (
              <li key={m.id} className="py-3 text-label break-words">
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
        </section>
      )}
      {summary && (
        <section aria-labelledby="summary" className="mt-10">
          <h2 id="summary" className="text-section">
            Daily summary
          </h2>
          <p className="mt-1 text-meta text-subtext">{timeLabel(new Date(summary.at).toISOString())}</p>
          <p className="mt-2 text-copy">{summary.text}</p>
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
    <section aria-label={`Late fee question, unit ${unit}`} className="mb-6 rounded-control bg-neutral p-4">
      <h2 className="text-section">
        {sure ? `Add a ${dollars(question.amount)} late fee?` : `Did ${name} pay another way?`}
      </h2>
      <p className="mt-2 text-copy">
        {sure
          ? `${name} will owe ${money(balance + question.amount)} and get an alert. This can’t be undone in the app.`
          : `Unit ${unit} still owes ${money(left)} for rent due ${day(question.cycle)}. No late fee is added until you answer.`}
      </p>
      <div className="mt-4 flex flex-wrap gap-2">
        {sure ? (
          <>
            <button
              type="button"
              disabled={busy}
              className={buttonClass('primary', 'min-h-12')}
              onClick={async () => {
                setBusy(true);
                if (!(await onNo())) setBusy(false);
              }}
            >
              Add late fee
            </button>
            <button type="button" className={buttonClass('ghost', 'min-h-12')} onClick={() => setSure(false)}>
              Go back
            </button>
          </>
        ) : (
          <>
            <button type="button" className={buttonClass('primary', 'min-h-12')} onClick={onYes}>
              Yes, record it
            </button>
            <button type="button" className={buttonClass('ghost', 'min-h-12')} onClick={() => setSure(true)}>
              No, they didn’t
            </button>
          </>
        )}
      </div>
    </section>
  );
};
