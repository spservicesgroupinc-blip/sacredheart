import React, {useMemo, useRef, useState} from 'react';
import {
  ChevronLeft,
  ChevronRight,
  CreditCard,
  FileText,
  Play,
  Search,
  ShieldAlert,
} from 'lucide-react';
import {Lease, PMDatabase, PortfolioKPIs, PropertyUnit} from '../../types/pm';
import {calculateLeaseBalance} from '../../lib/pmEngine';
import {Badge, buttonClass, inputClass, Page, Pick, PickRow} from '../ui/controls';
import {dollars, money} from '../ui/format';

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
  const kpiTrackRef = useRef<HTMLDivElement>(null);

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

  const scrollKpis = (dir: -1 | 1) => {
    kpiTrackRef.current?.scrollBy({left: dir * 240, behavior: 'smooth'});
  };

  const kpiCards = [
    {
      label: 'Outstanding Balance',
      value: `$${kpis.totalOutstanding.toLocaleString()}`,
      detail:
        kpis.delinquentUnitsCount > 0
          ? `${kpis.delinquentUnitsCount} units past due`
          : 'All balances settled',
      tone:
        kpis.totalOutstanding > 0
          ? 'text-danger'
          : 'text-success',
    },
    {
      label: 'Collected (Dec)',
      value: `$${kpis.rentCollectedThisMonth.toLocaleString()}`,
      detail: `of $${kpis.monthlyRentRoll.toLocaleString()} billed`,
      tone: 'text-heading',
    },
    {
      label: 'Occupancy Rate',
      value: `${kpis.occupancyRate}%`,
      detail: `${kpis.occupiedUnits} of ${kpis.totalUnits} units leased`,
      tone: 'text-heading',
    },
    {
      label: 'Open Maintenance',
      value: String(kpis.openTicketsCount),
      detail:
        kpis.emergencyTicketsCount > 0
          ? `${kpis.emergencyTicketsCount} marked emergency`
          : 'No emergencies active',
      tone:
        kpis.emergencyTicketsCount > 0
          ? 'text-danger'
          : 'text-heading',
    },
  ];

  const groups = (
    filter === 'all'
      ? [
          {heading: 'Past due', rows: filteredUnits.filter((r) => r.lease && r.balance > 0)},
          {heading: 'Paid', rows: filteredUnits.filter((r) => r.lease && r.balance <= 0)},
          {heading: 'Vacant', rows: filteredUnits.filter((r) => !r.lease)},
        ]
      : [{heading: '', rows: filteredUnits}]
  ).filter((group) => group.rows.length > 0);

  return (
    <Page
      title="Rent Roll & Unit Operations"
      subtitle="December 2026"
      tools={
        <>
          <button
            type="button"
            onClick={() => onOpenGenerateNotice()}
            className={buttonClass('secondary')}
          >
            <FileText className="size-5" aria-hidden="true" />
            PDF Notice
          </button>
          <button type="button" onClick={onQuickRunEngine} className={buttonClass('secondary')}>
            <Play className="size-5" aria-hidden="true" />
            Run Rent Engine
          </button>
        </>
      }
      action={
        <button type="button" onClick={() => onOpenLogPayment()} className={buttonClass('primary')}>
          <CreditCard className="size-5" aria-hidden="true" />
          Log Payment
        </button>
      }
    >
      {/* Figures: a swipeable track with an edge peek on phones, one ruled strip on a desktop */}
      <section aria-label="Portfolio key metrics" className="mb-8">
        <div className="mb-1 flex items-center justify-between lg:hidden">
          <span className="text-label font-medium text-heading">Portfolio Summary</span>
          <div className="-mr-2 flex">
            <button
              type="button"
              onClick={() => scrollKpis(-1)}
              aria-label="Scroll metrics left"
              className="grid size-11 place-items-center rounded-control text-body hover:bg-neutral"
            >
              <ChevronLeft className="size-5" aria-hidden="true" />
            </button>
            <button
              type="button"
              onClick={() => scrollKpis(1)}
              aria-label="Scroll metrics right"
              className="grid size-11 place-items-center rounded-control text-body hover:bg-neutral"
            >
              <ChevronRight className="size-5" aria-hidden="true" />
            </button>
          </div>
        </div>

        <div
          ref={kpiTrackRef}
          role="group"
          aria-label="Portfolio figures"
          tabIndex={0}
          className="no-bar -mx-4 flex snap-x snap-mandatory scroll-px-4 gap-2 overflow-x-auto px-4 lg:mx-0 lg:grid lg:grid-cols-4 lg:gap-0 lg:divide-x lg:divide-hairline lg:overflow-visible lg:border-y lg:border-hairline lg:px-0"
        >
          {kpiCards.map((card) => (
            <div
              key={card.label}
              className="w-3/5 shrink-0 snap-start rounded-control border border-hairline bg-surface p-4 sm:w-2/5 lg:w-auto lg:rounded-none lg:border-y-0 lg:border-r-0 lg:bg-transparent lg:px-6 lg:first:border-l-0 lg:first:pl-0"
            >
              <p className="text-meta text-subtext">{card.label}</p>
              <p className={`money display-tight mt-1 text-title font-semibold ${card.tone}`}>
                {card.value}
              </p>
              <p className="mt-1 text-meta text-subtext">{card.detail}</p>
            </div>
          ))}
        </div>
      </section>

      <section aria-label="Units" className="pb-8">
        <div className="flex flex-col gap-3 xl:flex-row xl:items-center xl:justify-between">
          <PickRow label="Show units">
            {(
              [
                ['all', `All Units (${db.properties_units.length})`],
                ['past_due', `Past Due (${kpis.delinquentUnitsCount})`],
                ['paid', 'Paid'],
                ['vacant', `Vacant (${kpis.vacantUnits})`],
              ] as [UnitFilter, string][]
            ).map(([key, label]) => (
              <Pick key={key} active={filter === key} onClick={() => setFilter(key)}>
                {label}
              </Pick>
            ))}
          </PickRow>

          <div className="relative w-full xl:w-72">
            <Search
              className="pointer-events-none absolute top-1/2 left-3 size-5 -translate-y-1/2 text-subtext"
              aria-hidden="true"
            />
            <input
              type="search"
              aria-label="Filter units or tenants"
              placeholder="Search unit or tenant"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className={`${inputClass()} pl-10`}
            />
          </div>
        </div>

        {filteredUnits.length === 0 ? (
          <div className="mt-6 border-t border-hairline py-8">
            <p className="text-copy font-semibold text-heading">No units match your filter</p>
            <p className="mt-1 text-label text-subtext">
              Try clearing your search or switching back to All Units.
            </p>
            <button
              type="button"
              onClick={() => {
                setFilter('all');
                setSearch('');
              }}
              className={buttonClass('secondary', 'mt-4')}
            >
              Reset Filters
            </button>
          </div>
        ) : (
          groups.map((group) => (
            <div key={group.heading || filter} className="mt-6">
              {group.heading && <h2 className="mb-2 text-section">{group.heading}</h2>}
              <ul className="border-t border-hairline">
                {group.rows.map(({unit, lease, balance, openTickets}, idx) => {
                  const isPastDue = Boolean(lease && balance > 0);
                  return (
                    <li
                      key={unit.unit_id}
                      style={{'--i': idx} as React.CSSProperties}
                      className="animate-stagger-in flex items-center gap-4 border-b border-hairline"
                    >
                      <button
                        type="button"
                        onClick={() => onSelectUnit(unit)}
                        className="flex min-h-16 min-w-0 flex-1 items-center gap-4 rounded-control py-4 text-left -outline-offset-2 hover:bg-neutral"
                      >
                        <span className="min-w-0 flex-1 xl:grid xl:grid-cols-[minmax(0,1.3fr)_minmax(0,1fr)] xl:items-center xl:gap-4">
                          <span className="block min-w-0">
                            <span className="block text-copy font-semibold text-heading">
                              {lease ? lease.tenant_name : 'Vacant Unit'}
                            </span>
                            <span className="flex flex-wrap items-center gap-x-3 gap-y-1 text-label text-body">
                              Unit {unit.unit_number}
                              {openTickets > 0 && (
                                <Badge tone="warning">
                                  {openTickets} open ticket{openTickets > 1 ? 's' : ''}
                                </Badge>
                              )}
                              {lease?.block_online_payments && (
                                <Badge tone="danger">
                                  <ShieldAlert className="size-4" aria-hidden="true" />
                                  Payments Blocked
                                </Badge>
                              )}
                            </span>
                          </span>
                          <span className="block min-w-0 text-meta text-subtext">
                            <span className="block">{unit.property_name}</span>
                            <span className="money block">
                              {dollars(unit.monthly_rent)} a month
                            </span>
                          </span>
                        </span>
                        <span className="shrink-0 text-right xl:w-28">
                          {lease && (
                            <span className="money block text-copy font-semibold text-heading">
                              {money(balance)}
                            </span>
                          )}
                          <span
                            className={`block text-meta font-medium ${
                              isPastDue ? 'text-danger' : lease ? 'text-success' : 'text-subtext'
                            }`}
                          >
                            {isPastDue ? 'Past due' : lease ? 'Paid in full' : 'Ready to lease'}
                          </span>
                        </span>
                      </button>

                      <div className="hidden w-56 shrink-0 justify-end gap-2 xl:flex">
                        {lease && (
                          <>
                            <button
                              type="button"
                              onClick={() => onOpenLogPayment(lease.lease_id)}
                              aria-label={`Log payment for Unit ${unit.unit_number}`}
                              className={buttonClass('secondary')}
                            >
                              Log payment
                            </button>
                            <button
                              type="button"
                              onClick={() => onOpenTenantPortal(lease.tenant_token)}
                              aria-label={`Open tenant portal for ${lease.tenant_name}`}
                              className={buttonClass('ghost')}
                            >
                              Portal
                            </button>
                          </>
                        )}
                      </div>
                    </li>
                  );
                })}
              </ul>
            </div>
          ))
        )}
      </section>
    </Page>
  );
};
