import React, {useMemo, useState} from 'react';
import {Lease, PMDatabase, PortfolioKPIs, PropertyUnit, RentLedgerEntry} from '../../types/pm';
import {calculateLeaseBalance, calculateMonthCollected} from '../../lib/pmEngine';
import {buttonClass, inputClass, Page, Pick, PickRow} from '../ui/controls';
import {shiftMonth, todayIso} from '../../lib/dates';
import {countWord, day, dollars, month} from '../ui/format';

interface OwnerOverviewProps {
  db: PMDatabase;
  kpis: PortfolioKPIs;
  onSelectUnit: (unit: PropertyUnit) => void;
  onOpenLogPayment: (leaseId?: string) => void;
  onOpenGenerateNotice: (leaseId?: string) => void;
  onQuickRunEngine: () => void;
  onOpenTenantPortal: (token: string) => void;
}

type UnitFilter = 'all' | 'past_due' | 'paid' | 'vacant';

export const OwnerOverview: React.FC<OwnerOverviewProps> = ({
  db,
  kpis,
  onSelectUnit,
  onOpenLogPayment,
  onOpenGenerateNotice,
  onQuickRunEngine,
  onOpenTenantPortal,
}) => {
  const [filter, setFilter] = useState<UnitFilter>('all');
  const [search, setSearch] = useState('');

  const leaseByUnit = useMemo(() => {
    const map = new Map<string, Lease>();
    for (const l of db.leases) {
      map.set(l.unit_id, l);
    }
    return map;
  }, [db.leases]);

  const enrichedUnits = useMemo(() => {
    return db.properties_units.map((unit) => {
      const lease = leaseByUnit.get(unit.unit_id) ?? null;
      const balance = lease ? calculateLeaseBalance(lease.lease_id, db.rent_ledger) : 0;
      const openTickets = db.maintenance_tickets.filter(
        (t) => t.unit_id === unit.unit_id && t.status !== 'Resolved',
      ).length;
      return {unit, lease, balance, openTickets};
    });
  }, [db.properties_units, db.rent_ledger, db.maintenance_tickets, leaseByUnit]);

  const filteredUnits = useMemo(() => {
    const q = search.trim().toLowerCase();
    return enrichedUnits.filter(({unit, lease, balance}) => {
      if (filter === 'past_due' && !(lease && balance > 0)) return false;
      if (filter === 'paid' && !(lease && balance <= 0)) return false;
      if (filter === 'vacant' && unit.status !== 'Vacant') return false;
      if (q) {
        const haystack = [
          unit.property_name,
          unit.unit_number,
          unit.address,
          lease?.tenant_name ?? 'vacant',
        ]
          .join(' ')
          .toLowerCase();
        return haystack.includes(q);
      }
      return true;
    });
  }, [enrichedUnits, filter, search]);

  const owing = enrichedUnits.filter((r) => r.lease && r.balance > 0);
  // undefined: nobody has picked yet, so the first unit that owes is open. null: closed.
  const [pickedId, setPickedId] = useState<string | null | undefined>(undefined);
  const openId = pickedId === undefined ? owing[0]?.unit.unit_id : pickedId;

  const properties = [...new Set(db.properties_units.map((u) => u.property_name))]
    .map((name) => ({
      name,
      total: db.properties_units.filter((u) => u.property_name === name).length,
      address: db.properties_units.find((u) => u.property_name === name)?.address ?? '',
      rows: filteredUnits.filter((r) => r.unit.property_name === name),
    }))
    .filter((property) => property.rows.length > 0);

  const thisMonth = todayIso().slice(0, 7);
  const billed = (yearMonth: string) =>
    db.rent_ledger
      .filter((e) => e.type === 'Charge' && e.date.startsWith(yearMonth))
      .reduce((sum, e) => sum + e.amount, 0);
  const months = [shiftMonth(thisMonth, -1), thisMonth].map((ym) => ({
    key: ym,
    label: month(`${ym}-01`).split(' ')[0],
    received: calculateMonthCollected(db.rent_ledger, ym),
    billed: billed(ym),
  }));

  const openTickets = db.maintenance_tickets.filter((t) => t.status !== 'Resolved');

  return (
    <Page
      title={
        owing.length === 0
          ? 'Everyone has paid'
          : `${countWord(owing.length)} ${owing.length === 1 ? 'unit owes' : 'units owe'} ${dollars(kpis.totalOutstanding)}`
      }
      subtitle={`${month(`${thisMonth}-01`)}. ${kpis.occupiedUnits} of ${kpis.totalUnits} units leased.${
        owing.length > 0 ? ' Orange means rent is owed.' : ''
      }`}
      tools={
        <>
          <button
            type="button"
            onClick={() => onOpenGenerateNotice()}
            className={buttonClass('secondary')}
          >
            Write notice
          </button>
          <button type="button" onClick={onQuickRunEngine} className={buttonClass('secondary')}>
            Preview rent
          </button>
        </>
      }
      action={
        <button type="button" onClick={() => onOpenLogPayment()} className={buttonClass('primary')}>
          Log payment
        </button>
      }
    >
      <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
        <PickRow label="Show units">
          {(
            [
              ['all', `All (${db.properties_units.length})`],
              ['past_due', `Owes (${kpis.delinquentUnitsCount})`],
              ['paid', 'Paid'],
              ['vacant', `Vacant (${kpis.vacantUnits})`],
            ] as [UnitFilter, string][]
          ).map(([key, label]) => (
            <Pick key={key} active={filter === key} onClick={() => setFilter(key)}>
              {label}
            </Pick>
          ))}
        </PickRow>
        <input
          type="search"
          aria-label="Filter units or tenants"
          placeholder="Find a unit or tenant"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          className={`${inputClass()} lg:max-w-72`}
        />
      </div>

      {properties.length === 0 ? (
        <div role="status" className="mt-8 rounded-control bg-surface p-6">
          <p className="text-copy font-semibold text-heading">No units match your filter</p>
          <p className="mt-1 text-label text-subtext">Clear the search or go back to all units.</p>
          <button
            type="button"
            onClick={() => {
              setFilter('all');
              setSearch('');
            }}
            className={buttonClass('secondary', 'mt-4')}
          >
            Show all units
          </button>
        </div>
      ) : (
        properties.map((property) => {
          const open = property.rows.find((r) => r.unit.unit_id === openId);
          const dense = property.total > 8;
          return (
            <section key={property.name} aria-label={property.name} className="mt-8">
              <div className="mb-3 flex flex-wrap items-baseline justify-between gap-x-4">
                <h2 className="text-section">{property.name}</h2>
                <p className="text-label text-subtext">{property.address}</p>
              </div>

              <div
                className="tiles"
                style={
                  {
                    '--wide': dense ? 6 : Math.min(property.total, 4),
                    '--phone': property.total === 4 ? 2 : Math.min(property.total, 3),
                  } as React.CSSProperties
                }
              >
                {property.rows.map(({unit, lease, balance, openTickets: repairs}) => {
                  const owes = Boolean(lease && balance > 0);
                  const isOpen = unit.unit_id === openId;
                  return (
                    <button
                      key={unit.unit_id}
                      type="button"
                      aria-expanded={isOpen}
                      onClick={() => setPickedId(isOpen ? null : unit.unit_id)}
                      className={`flex min-w-0 flex-col items-start rounded-control p-3 text-left md:p-4 ${
                        dense ? 'min-h-32' : 'min-h-40 md:min-h-52'
                      } ${
                        owes
                          ? 'bg-brand text-on-brand'
                          : lease
                            ? 'bg-surface text-heading'
                            : 'border-2 border-hairline text-heading'
                      } ${isOpen ? 'ring-4 ring-primary ring-inset' : ''}`}
                    >
                      <span
                        className={`door mb-auto pb-3 ${
                          dense || unit.unit_number.length > 4 ? 'text-display' : 'door-number'
                        }`}
                      >
                        <span className="sr-only">Unit </span>
                        {unit.unit_number}
                      </span>
                      {(repairs > 0 || lease?.block_online_payments) && (
                        <span className="mt-4 block text-meta leading-tight">
                          {[
                            repairs > 0 && `${repairs} repair${repairs > 1 ? 's' : ''} open`,
                            lease?.block_online_payments && 'Payments blocked',
                          ]
                            .filter(Boolean)
                            .join(', ')}
                        </span>
                      )}
                      <span className="mt-1 block max-w-full text-label leading-tight font-semibold break-words md:text-copy">
                        {lease ? lease.tenant_name : 'No tenant'}
                      </span>
                      <span className="money mt-1 block text-label leading-tight font-semibold">
                        {!lease
                          ? 'Ready to lease'
                          : owes
                            ? `Owes ${dollars(balance)}`
                            : 'Paid'}
                      </span>
                    </button>
                  );
                })}
              </div>

              {open && (
                <UnitPanel
                  row={open}
                  ledger={db.rent_ledger}
                  onFullDetails={() => onSelectUnit(open.unit)}
                  onOpenLogPayment={onOpenLogPayment}
                  onOpenGenerateNotice={onOpenGenerateNotice}
                  onOpenTenantPortal={onOpenTenantPortal}
                />
              )}
            </section>
          );
        })
      )}

      <div className="mt-12 grid grid-cols-[minmax(0,1fr)] gap-10 pb-8 lg:grid-cols-2">
        <section>
          <h2 className="text-section">Rent in, by month</h2>
          <dl className="mt-4 space-y-2">
            {months.map((m) => {
              const share = m.billed > 0 ? Math.min(100, (m.received / m.billed) * 100) : 0;
              return (
                <div key={m.key}>
                  <dt className="flex justify-between gap-4 text-label">
                    <span className="font-semibold text-heading">{m.label}</span>
                    <span className="money">
                      {m.billed > 0 ? `${dollars(m.received)} of ${dollars(m.billed)}` : `${dollars(m.received)}, no rent posted yet`}
                    </span>
                  </dt>
                  <dd
                    className={`mt-1 h-10 overflow-hidden rounded-control ${m.billed > 0 ? "bg-brand" : "bg-neutral"}`}
                    aria-hidden="true"
                  >
                    <div className="h-full bg-ink" style={{width: `${share}%`}} />
                  </dd>
                </div>
              );
            })}
          </dl>
          <p className="mt-3 text-label text-subtext">
            Black is in, orange is still to come. Late fees are not counted here.
          </p>
        </section>

        <section>
          <h2 className="text-section">
            {openTickets.length === 0
              ? 'No repairs open'
              : `${countWord(openTickets.length)} ${openTickets.length === 1 ? 'repair' : 'repairs'} open`}
          </h2>
          <ul className="mt-3 divide-y divide-hairline border-y border-hairline">
            {openTickets.map((t) => (
              <li key={t.ticket_id} className="py-3">
                <p className="text-label font-semibold text-heading">
                  {t.urgency === 'Emergency' && 'Emergency: '}
                  {t.issue_summary}
                </p>
                <p className="text-label text-subtext">
                  Unit {db.properties_units.find((u) => u.unit_id === t.unit_id)?.unit_number},{' '}
                  {t.estimated_cost > 0 ? `${dollars(t.estimated_cost)} estimate` : 'no estimate'},{' '}
                  {t.status.toLowerCase()}
                </p>
              </li>
            ))}
          </ul>
        </section>
      </div>
    </Page>
  );
};

interface UnitPanelProps {
  row: {unit: PropertyUnit; lease: Lease | null; balance: number};
  ledger: RentLedgerEntry[];
  onFullDetails: () => void;
  onOpenLogPayment: (leaseId?: string) => void;
  onOpenGenerateNotice: (leaseId?: string) => void;
  onOpenTenantPortal: (token: string) => void;
}

/** The black strip under a building that explains the unit you tapped. */
const UnitPanel: React.FC<UnitPanelProps> = ({
  row: {unit, lease, balance},
  ledger,
  onFullDetails,
  onOpenLogPayment,
  onOpenGenerateNotice,
  onOpenTenantPortal,
}) => {
  const thisMonth = todayIso().slice(0, 7);
  const entries = lease ? ledger.filter((e) => e.lease_id === lease.lease_id) : [];
  const sum = (type: RentLedgerEntry['type']) =>
    entries
      .filter((e) => e.type === type && e.date.startsWith(thisMonth))
      .reduce((total, e) => total + e.amount, 0);
  const lastPayment = entries
    .filter((e) => e.type === 'Payment')
    .sort((a, b) => b.date.localeCompare(a.date))[0];
  const lines: [string, number][] = lease
    ? [
        ['Monthly rent', lease.rent_amount],
        [`Paid in ${month(`${thisMonth}-01`).split(' ')[0]}`, sum('Payment')],
        ...(sum('Late Fee') > 0 ? ([['Late fee', sum('Late Fee')]] as [string, number][]) : []),
        ['Owes now', Math.max(0, balance)],
      ]
    : [['Monthly rent', unit.monthly_rent]];

  return (
    <div className="on-ink mt-1.5 grid grid-cols-[minmax(0,1fr)] gap-x-10 gap-y-6 rounded-control bg-ink p-4 text-on-ink md:p-6 lg:grid-cols-[minmax(0,1.5fr)_minmax(0,1fr)]">
      <div className="min-w-0">
        <p className="font-big text-title font-semibold">{lease ? lease.tenant_name : `Unit ${unit.unit_number}`}</p>
        <p className="mt-1 text-label text-on-ink-muted">
          {!lease
            ? 'Empty and ready to lease.'
            : lastPayment
              ? `Last payment ${dollars(lastPayment.amount)} on ${day(lastPayment.date)}. Lease ends ${day(lease.end_date)}.`
              : `No payments yet. Lease ends ${day(lease.end_date)}.`}
        </p>
        <div className="mt-5 flex flex-wrap gap-2">
          {lease && (
            <>
              <button
                type="button"
                onClick={() => onOpenLogPayment(lease.lease_id)}
                aria-label={`Log payment for Unit ${unit.unit_number}`}
                className={buttonClass('brand')}
              >
                Log payment
              </button>
              <button
                type="button"
                onClick={() => onOpenGenerateNotice(lease.lease_id)}
                className={buttonClass('dark')}
              >
                Write notice
              </button>
              <button
                type="button"
                onClick={() => onOpenTenantPortal(lease.tenant_token)}
                aria-label={`Open tenant portal for ${lease.tenant_name}`}
                className={buttonClass('dark')}
              >
                Tenant view
              </button>
            </>
          )}
          <button type="button" onClick={onFullDetails} className={buttonClass('dark')}>
            Full details
          </button>
        </div>
      </div>
      <dl className="divide-y divide-ink-raised">
        {lines.map(([label, amount]) => (
          <div key={label} className="flex justify-between gap-4 py-2 text-label">
            <dt className="text-on-ink-muted">{label}</dt>
            <dd className="money font-semibold">{dollars(amount)}</dd>
          </div>
        ))}
      </dl>
    </div>
  );
};
