import React, {useMemo, useState} from 'react';
import type {PMDatabase, PortfolioKPIs, PropertyUnit} from '../../types/pm';
import {calculateLeaseBalance, calculateMonthCollected} from '../../lib/pmEngine';
import {buttonClass, inputClass} from '../ui/controls';
import {shiftMonth} from '../../lib/dates';
import {day, dollars, month} from '../ui/format';

interface OwnerOverviewProps {
  db: PMDatabase;
  kpis: PortfolioKPIs;
  today: string;
  onSelectUnit: (unit: PropertyUnit) => void;
  onOpenLogPayment: (leaseId?: string) => void;
  onOpenGenerateNotice: (leaseId?: string) => void;
  onQuickRunEngine: () => void;
  onOpenRepairs: () => void;
}

const filters = {all: 'All units', owing: 'Unpaid', paid: 'Paid', vacant: 'Vacant'};
type Filter = keyof typeof filters;

export const OwnerOverview: React.FC<OwnerOverviewProps> = ({
  db,
  kpis,
  today,
  onSelectUnit,
  onOpenLogPayment,
  onOpenGenerateNotice,
  onQuickRunEngine,
  onOpenRepairs,
}) => {
  const [filter, setFilter] = useState<Filter>('all');
  const [search, setSearch] = useState('');
  const openTickets = db.maintenance_tickets.filter((t) => t.status !== 'Resolved');
  const units = useMemo(() => {
    const leases = new Map(db.leases.map((l) => [l.unit_id, l]));
    return db.properties_units.map((unit) => {
      const lease = leases.get(unit.unit_id);
      const balance = lease ? calculateLeaseBalance(lease.lease_id, db.rent_ledger) : 0;
      const state =
        unit.status === 'Vacant' ? 'vacant' : !lease ? 'unknown' : balance > 0 ? 'owing' : 'paid';
      const terms = [unit.property_name, unit.address, unit.unit_number, lease?.tenant_name, state]
        .join(' ')
        .toLowerCase();
      return {unit, lease, balance, state, terms};
    });
  }, [db]);
  const term = search.trim().toLowerCase();
  const matches = units.filter((r) => r.terms.includes(term));
  const visible = matches.filter((r) => filter === 'all' || r.state === filter);
  const properties = [...new Set(visible.map((r) => r.unit.property_name))];
  const period = today.slice(0, 7);
  const months = [period, shiftMonth(period, -1)].map((key) => ({
    key,
    label: month(key + '-01'),
    received: calculateMonthCollected(db.rent_ledger, key),
    billed: db.rent_ledger
      .filter((e) => e.type === 'Charge' && e.date.startsWith(key))
      .reduce((sum, e) => sum + e.amount, 0),
  }));
  const current = months[0];
  const owing = units.filter((r) => r.state === 'owing').length;
  const occupied = kpis.totalUnits ? Math.round((100 * kpis.occupiedUnits) / kpis.totalUnits) : 0;

  return (
    <div className="roll">
      <header className="roll-head">
        <div>
          <h1 className="text-display">Rent roll</h1>
          <p>{current.label}</p>
        </div>
        <div className="roll-actions">
          <button onClick={() => onOpenGenerateNotice()} className={buttonClass('ghost')}>
            Write notice
          </button>
          <button onClick={() => onOpenLogPayment()} className={buttonClass()}>
            Log payment
          </button>
        </div>
      </header>

      <dl className="totals money">
        <div>
          <dt>Outstanding</dt>
          <dd className={owing ? 'text-accent' : ''}>{dollars(kpis.totalOutstanding)}</dd>
          <dd>
            {owing === 0 ? 'No balances' : owing === 1 ? 'Across 1 unit' : 'Across ' + owing + ' units'}
          </dd>
        </div>
        <div>
          <dt>Collected</dt>
          <dd>{dollars(current.received)}</dd>
          <dd>{current.billed ? 'of ' + dollars(current.billed) + ' billed' : 'No charges yet'}</dd>
        </div>
        <div>
          <dt>Occupancy</dt>
          <dd>{kpis.totalUnits ? occupied + '%' : 'No units'}</dd>
          <dd>
            {kpis.occupiedUnits} of {kpis.totalUnits} leased
          </dd>
        </div>
      </dl>

      <div className="roll-tools">
        <div role="group" aria-label="Show units" className="roll-tabs">
          {(Object.keys(filters) as Filter[]).map((key) => (
            <button key={key} aria-pressed={key === filter} onClick={() => setFilter(key)}>
              {filters[key]}{' '}
              <span>
                {key === 'all' ? matches.length : matches.filter((r) => r.state === key).length}
              </span>
            </button>
          ))}
        </div>
        <input
          type="search"
          value={search}
          placeholder="Search units or tenants"
          aria-label="Filter units or tenants"
          onChange={(e) => setSearch(e.target.value)}
          className={inputClass()}
        />
      </div>
      <p role="status" className="sr-only">
        {visible.length} units shown
      </p>
      {!visible.length ? (
        <section className="py-8">
          <h2 className="text-section">{units.length ? 'No matching units' : 'No units recorded'}</h2>
          {!!units.length && (
            <button
              className={buttonClass('secondary', 'mt-3')}
              onClick={() => {
                setSearch('');
                setFilter('all');
              }}
            >
              Show all units
            </button>
          )}
        </section>
      ) : (
        <div className="unit-list">
          <div className="unit-columns column-labels" aria-hidden="true">
            <span>Unit</span>
            <span>Tenant</span>
            <span>Lease ends</span>
            <span>Monthly rent</span>
            <span>Balance</span>
          </div>
          {properties.map((name) => (
            <section aria-label={name} key={name}>
              <h2 className="building-name">{name}</h2>
              {visible
                .filter((r) => r.unit.property_name === name)
                .map(({unit, lease, state, balance}) => {
                  const repairs = openTickets.filter((t) => t.unit_id === unit.unit_id).length;
                  return (
                    <button
                      key={unit.unit_id}
                      className="unit-columns unit-line money"
                      onClick={() => onSelectUnit(unit)}
                      aria-haspopup="dialog"
                    >
                      <span className="unit-id">
                        <span className="sr-only">Unit </span>
                        {unit.unit_number}
                      </span>
                      <span className="unit-name">
                        {state === 'vacant' ? 'Vacant' : lease?.tenant_name || 'No lease'}
                        {repairs > 0 && (
                          <small>
                            {repairs} open {repairs === 1 ? 'repair' : 'repairs'}
                          </small>
                        )}
                        {lease?.block_online_payments && <small>Online payments paused</small>}
                      </span>
                      <span className="unit-expiry">
                        {lease && (
                          <>
                            <span className="sr-only">Lease ends </span>
                            {day(lease.end_date)}
                          </>
                        )}
                      </span>
                      <span className="unit-rent">
                        <span className="sr-only">Monthly rent </span>
                        {dollars(lease?.rent_amount ?? unit.monthly_rent)}
                      </span>
                      <span className={'unit-balance ' + state}>
                        {state === 'owing' ? (
                          <>
                            <span className="sr-only">Owes </span>
                            {dollars(balance)}
                          </>
                        ) : state === 'paid' ? (
                          balance < 0 ? (
                            dollars(-balance) + ' credit'
                          ) : (
                            'Paid'
                          )
                        ) : state === 'vacant' ? (
                          'Available'
                        ) : (
                          'Check lease'
                        )}
                      </span>
                    </button>
                  );
                })}
            </section>
          ))}
        </div>
      )}
      <div className="roll-extras">
        <section>
          <h2 className="text-section">Collections</h2>
          {months.map((m) => (
            <div className="my-4" key={m.key}>
              <p className="flex flex-wrap justify-between gap-x-4 text-meta">
                <span>{m.label}</span>
                <span className="money font-medium">
                  {dollars(m.received)}
                  {m.billed ? ' of ' + dollars(m.billed) : ''}
                </span>
              </p>
              {m.billed > 0 && (
                <div aria-hidden="true" className="mt-2 h-1.5 bg-neutral">
                  <div
                    className="h-full bg-primary"
                    style={{width: Math.max(0, Math.min(100, (m.received / m.billed) * 100)) + '%'}}
                  />
                </div>
              )}
            </div>
          ))}
          <button
            onClick={onQuickRunEngine}
            className="text-label font-medium underline underline-offset-4 min-h-11"
          >
            Preview rent
          </button>
        </section>
        <section>
          <h2 className="text-section">Open repairs</h2>
          {!openTickets.length && <p className="mt-3 text-label">No outstanding repairs.</p>}
          {openTickets.map((t) => (
            <button
              className="flex w-full items-baseline justify-between gap-4 border-b border-hairline py-3 text-left text-meta hover:underline"
              key={t.ticket_id}
              onClick={onOpenRepairs}
            >
              <span>
                <strong className="font-semibold">
                  Unit {db.properties_units.find((u) => u.unit_id === t.unit_id)?.unit_number}
                </strong>{' '}
                {t.issue_summary}
              </span>
              <span className="shrink-0 text-subtext">
                {t.urgency === 'Emergency'
                  ? 'Emergency'
                  : t.estimated_cost > 0
                    ? dollars(t.estimated_cost) + ' est.'
                    : t.status}
              </span>
            </button>
          ))}
        </section>
      </div>
    </div>
  );
};
