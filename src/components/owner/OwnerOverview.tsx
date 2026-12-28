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
      label: 'Collected (Dec)',
      value: `$${kpis.rentCollectedThisMonth.toLocaleString()}`,
      detail: `of $${kpis.monthlyRentRoll.toLocaleString()} billed`,
      tone: 'text-slate-900 dark:text-slate-50',
    },
    {
      label: 'Outstanding Balance',
      value: `$${kpis.totalOutstanding.toLocaleString()}`,
      detail:
        kpis.delinquentUnitsCount > 0
          ? `${kpis.delinquentUnitsCount} units past due`
          : 'All balances settled',
      tone:
        kpis.totalOutstanding > 0
          ? 'text-red-600 dark:text-red-400'
          : 'text-emerald-600 dark:text-emerald-400',
    },
    {
      label: 'Occupancy Rate',
      value: `${kpis.occupancyRate}%`,
      detail: `${kpis.occupiedUnits} of ${kpis.totalUnits} units leased`,
      tone: 'text-slate-900 dark:text-slate-50',
    },
    {
      label: 'Open Maintenance',
      value: String(kpis.openTicketsCount),
      detail:
        kpis.emergencyTicketsCount > 0
          ? `${kpis.emergencyTicketsCount} emergency urgent`
          : 'No emergencies active',
      tone:
        kpis.emergencyTicketsCount > 0
          ? 'text-red-600 dark:text-red-400'
          : 'text-slate-900 dark:text-slate-50',
    },
  ];

  return (
    <div className="space-y-8">
      {/* Page Title & Primary Quick Actions */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <p className="text-sm text-slate-500 dark:text-slate-400">
            Owner Portfolio · December 2026
          </p>
          <h1 className="mt-1 text-2xl sm:text-3xl font-bold tracking-tight text-slate-900 dark:text-slate-50 text-balance">
            Rent Roll & Unit Operations
          </h1>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            onClick={() => onOpenLogPayment()}
            className="min-h-[44px] px-4 rounded-[10px] bg-[#0F766E] hover:bg-[#115E59] dark:bg-[#14B8A6] dark:hover:bg-[#0D9488] text-white dark:text-slate-950 text-sm font-semibold inline-flex items-center gap-2 whitespace-nowrap active:scale-[0.97] spring-transition"
          >
            <CreditCard className="w-4 h-4" />
            <span>Log Payment</span>
          </button>
          <button
            type="button"
            onClick={() => onOpenGenerateNotice()}
            className="min-h-[44px] px-4 rounded-[10px] border border-slate-200 dark:border-[#2B3952] bg-white dark:bg-[#1E293B] text-slate-800 dark:text-slate-100 hover:bg-slate-50 dark:hover:bg-slate-800 text-sm font-medium inline-flex items-center gap-2 whitespace-nowrap active:scale-[0.97] spring-transition"
          >
            <FileText className="w-4 h-4" />
            <span>PDF Notice</span>
          </button>
          <button
            type="button"
            onClick={onQuickRunEngine}
            className="min-h-[44px] px-4 rounded-[10px] border border-slate-200 dark:border-[#2B3952] bg-white dark:bg-[#1E293B] text-slate-800 dark:text-slate-100 hover:bg-slate-50 dark:hover:bg-slate-800 text-sm font-medium inline-flex items-center gap-2 whitespace-nowrap active:scale-[0.97] spring-transition"
          >
            <Play className="w-4 h-4" />
            <span>Run Rent Engine</span>
          </button>
        </div>
      </div>

      {/* KPI Strip: Horizontal swipe track with edge-peek on mobile, full 4-column grid on lg */}
      <section aria-label="Portfolio key metrics">
        <div className="flex items-center justify-between mb-2 lg:hidden">
          <span className="text-xs font-medium text-slate-500 dark:text-slate-400">
            Portfolio Summary
          </span>
          <div className="flex items-center gap-1">
            <button
              type="button"
              onClick={() => scrollKpis(-1)}
              aria-label="Scroll metrics left"
              className="min-w-[36px] min-h-[36px] rounded-[8px] flex items-center justify-center text-slate-500 hover:bg-slate-200/60 dark:hover:bg-slate-800"
            >
              <ChevronLeft className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={() => scrollKpis(1)}
              aria-label="Scroll metrics right"
              className="min-w-[36px] min-h-[36px] rounded-[8px] flex items-center justify-center text-slate-500 hover:bg-slate-200/60 dark:hover:bg-slate-800"
            >
              <ChevronRight className="w-4 h-4" />
            </button>
          </div>
        </div>

        <div
          ref={kpiTrackRef}
          className="flex lg:grid lg:grid-cols-4 gap-3.5 overflow-x-auto lg:overflow-visible snap-track pb-1 -mx-4 px-4 lg:mx-0 lg:px-0"
        >
          {kpiCards.map((card, idx) => (
            <div
              key={card.label}
              style={{animationDelay: `${idx * 40}ms`}}
              className="snap-card shrink-0 w-[78%] sm:w-[44%] lg:w-auto rounded-2xl bg-white dark:bg-[#1E293B] border border-slate-200 dark:border-[#2B3952] p-5 animate-stagger-in"
            >
              <p className="text-xs font-medium text-slate-500 dark:text-slate-400">{card.label}</p>
              <p className={`mt-2 text-2xl sm:text-3xl font-bold font-mono-num ${card.tone}`}>
                {card.value}
              </p>
              <p className="mt-1.5 text-xs text-slate-500 dark:text-slate-400">{card.detail}</p>
            </div>
          ))}
        </div>
      </section>

      {/* Units & Live Balances List (Receipt Rule: Hard-left descriptors, Hard-right financials) */}
      <section className="space-y-4">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
          <div className="flex items-center gap-1 p-1 rounded-[10px] bg-slate-200/70 dark:bg-[#151E31] self-start">
            {(
              [
                ['all', `All Units (${db.properties_units.length})`],
                ['past_due', `Past Due (${kpis.delinquentUnitsCount})`],
                ['paid', 'Paid'],
                ['vacant', `Vacant (${kpis.vacantUnits})`],
              ] as [UnitFilter, string][]
            ).map(([key, label]) => (
              <button
                key={key}
                type="button"
                onClick={() => setFilter(key)}
                className={`min-h-[40px] px-3 rounded-[8px] text-xs font-medium whitespace-nowrap spring-transition ${
                  filter === key
                    ? 'bg-white dark:bg-[#1E293B] text-slate-900 dark:text-slate-50 shadow-xs'
                    : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
                }`}
              >
                {label}
              </button>
            ))}
          </div>

          <div className="relative w-full md:w-72">
            <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
            <input
              type="search"
              aria-label="Filter units or tenants"
              placeholder="Search unit or tenant..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className="w-full min-h-[44px] rounded-[10px] border border-slate-200 dark:border-[#2B3952] bg-white dark:bg-[#1E293B] pl-10 pr-3.5 text-sm text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-teal-500"
            />
          </div>
        </div>

        <div className="rounded-2xl bg-white dark:bg-[#1E293B] border border-slate-200 dark:border-[#2B3952] overflow-hidden">
          {/* Desktop Column Labels */}
          <div className="hidden sm:flex items-center justify-between px-6 py-3 border-b border-slate-200 dark:border-[#2B3952] text-xs font-medium text-slate-500 dark:text-slate-400">
            <span>Property · Unit · Resident</span>
            <span>Live Balance & Actions</span>
          </div>

          {filteredUnits.length === 0 ? (
            <div className="px-6 py-12 text-center space-y-3">
              <p className="text-base font-semibold text-slate-900 dark:text-slate-100">
                No units match your filter
              </p>
              <p className="text-sm text-slate-500 dark:text-slate-400">
                Try clearing your search or switching back to All Units.
              </p>
              <button
                type="button"
                onClick={() => {
                  setFilter('all');
                  setSearch('');
                }}
                className="min-h-[44px] px-4 rounded-[10px] bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-950 text-sm font-medium"
              >
                Reset Filters
              </button>
            </div>
          ) : (
            <ul className="divide-y divide-slate-200 dark:divide-[#2B3952]">
              {filteredUnits.map(({unit, lease, balance, openTickets}) => {
                const isPastDue = Boolean(lease && balance > 0);
                return (
                  <li
                    key={unit.unit_id}
                    className="px-5 sm:px-6 py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 hover:bg-slate-50/80 dark:hover:bg-[#151E31]/60 spring-transition"
                  >
                    <button
                      type="button"
                      onClick={() => onSelectUnit(unit)}
                      className="text-left flex-1 min-w-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-500 rounded-lg"
                    >
                      <div className="flex items-center gap-2 text-base font-semibold text-slate-900 dark:text-slate-50">
                        <span className="truncate">
                          Unit {unit.unit_number} · {lease ? lease.tenant_name : 'Vacant Unit'}
                        </span>
                      </div>
                      <div className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-slate-500 dark:text-slate-400">
                        <span>{unit.property_name}</span>
                        <span aria-hidden="true">·</span>
                        <span className="font-mono-num">
                          ${unit.monthly_rent.toLocaleString()}/mo
                        </span>
                        {openTickets > 0 && (
                          <>
                            <span aria-hidden="true">·</span>
                            <span className="text-amber-700 dark:text-amber-400 font-medium">
                              {openTickets} open ticket{openTickets > 1 ? 's' : ''}
                            </span>
                          </>
                        )}
                        {lease?.block_online_payments && (
                          <>
                            <span aria-hidden="true">·</span>
                            <span className="inline-flex items-center gap-1 text-red-600 dark:text-red-400 font-medium">
                              <ShieldAlert className="w-3.5 h-3.5" />
                              Payments Blocked
                            </span>
                          </>
                        )}
                      </div>
                    </button>

                    <div className="flex items-center justify-between sm:justify-end gap-4 shrink-0">
                      <div className="text-left sm:text-right">
                        <p
                          className={`text-base font-bold font-mono-num ${
                            isPastDue
                              ? 'text-red-600 dark:text-red-400'
                              : lease
                                ? 'text-emerald-600 dark:text-emerald-400'
                                : 'text-slate-500 dark:text-slate-400'
                          }`}
                        >
                          {lease
                            ? `$${balance.toLocaleString('en-US', {minimumFractionDigits: 2})}`
                            : 'Vacant'}
                        </p>
                        <p className="text-xs text-slate-500 dark:text-slate-400">
                          {isPastDue ? 'Past due' : lease ? 'Paid in full' : 'Ready to lease'}
                        </p>
                      </div>

                      <div className="flex items-center gap-2">
                        {lease && (
                          <>
                            <button
                              type="button"
                              onClick={() => onOpenLogPayment(lease.lease_id)}
                              aria-label={`Log payment for Unit ${unit.unit_number}`}
                              className="min-h-[44px] px-3 rounded-[10px] border border-slate-200 dark:border-[#2B3952] text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 whitespace-nowrap active:scale-[0.97] spring-transition"
                            >
                              Pay
                            </button>
                            <button
                              type="button"
                              onClick={() => onOpenTenantPortal(lease.tenant_token)}
                              aria-label={`Open tenant portal for ${lease.tenant_name}`}
                              className="min-h-[44px] px-3 rounded-[10px] border border-slate-200 dark:border-[#2B3952] text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 whitespace-nowrap active:scale-[0.97] spring-transition"
                            >
                              Portal
                            </button>
                          </>
                        )}
                        <button
                          type="button"
                          onClick={() => onSelectUnit(unit)}
                          aria-label={`Inspect Unit ${unit.unit_number}`}
                          className="min-h-[44px] px-3 rounded-[10px] bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-950 text-xs font-semibold hover:bg-slate-800 dark:hover:bg-white whitespace-nowrap active:scale-[0.97] spring-transition"
                        >
                          Manage
                        </button>
                      </div>
                    </div>
                  </li>
                );
              })}
            </ul>
          )}
        </div>
      </section>
    </div>
  );
};
