import React, {useState} from 'react';
import type {PMDatabase, PropertyUnit} from '../../types/pm';
import {buttonClass, inputClass, Page, Pick, PickRow} from '../ui/controls';
import {leaseFor} from '../../lib/rent';
import {day, dollars} from '../ui/format';

const FILTERS = {all: 'All', leased: 'Leased', vacant: 'Vacant'} as const;
type Filter = keyof typeof FILTERS;

/** Column template shared by the head row and every unit row, so they line up. */
const COLS =
  'grid grid-cols-[3rem_minmax(0,1fr)_auto_auto] items-center gap-x-3 sm:grid-cols-[3rem_minmax(0,1fr)_8rem_5.5rem_3.5rem] sm:gap-x-4';

export const OwnerUnits: React.FC<{db: PMDatabase; today: string; onAdd: () => void; onSelectUnit: (unit: PropertyUnit) => void}> = ({
  onAdd,
  db,
  today,
  onSelectUnit,
}) => {
  const [filter, setFilter] = useState<Filter>('all');
  const [search, setSearch] = useState('');
  const term = search.trim().toLowerCase();
  const rows = db.properties_units
    .map((unit) => ({
      unit,
      lease: unit.status === 'Vacant' ? undefined : leaseFor(db.leases, unit.unit_id, today),
    }))
    .filter(({unit, lease}) =>
      `${unit.property_name} ${unit.address} ${unit.unit_number} ${lease?.tenant_name ?? 'vacant'}`
        .toLowerCase()
        .includes(term),
    );
  const groups = {
    all: rows,
    leased: rows.filter((r) => r.unit.status !== 'Vacant'),
    vacant: rows.filter((r) => r.unit.status === 'Vacant'),
  };
  const visible = groups[filter];
  const properties = new Set(db.properties_units.map((u) => u.property_name)).size;

  return (
    <Page
      title="Units and tenants"
      action={<button className={buttonClass()} onClick={onAdd}>Add tenant</button>}
      subtitle={`${properties} ${properties === 1 ? 'property' : 'properties'}, ${db.properties_units.length} units`}
    >
      <div className="mb-4 flex flex-wrap items-center justify-between gap-x-4 gap-y-1">
        <div className="w-full max-w-xs min-w-0">
          <input
            type="search"
            value={search}
            placeholder="Search units or tenants"
            aria-label="Search units or tenants"
            onChange={(e) => setSearch(e.target.value)}
            className={inputClass()}
          />
        </div>
        <PickRow label="Show units">
          {(Object.keys(FILTERS) as Filter[]).map((key) => (
            <Pick key={key} active={key === filter} onClick={() => setFilter(key)}>
              {FILTERS[key]} <span className="text-subtext">{groups[key].length}</span>
            </Pick>
          ))}
        </PickRow>
      </div>
      <p role="status" className="sr-only">
        {visible.length} units shown
      </p>
      {visible.length === 0 ? (
        <div className="panel p-4">
          <p className="text-label text-subtext">
            {filter === 'vacant' && !term ? 'No vacant units.' : 'No matching units.'}
          </p>
        </div>
      ) : (
        <div className="space-y-4">
          {[...new Set(visible.map((r) => r.unit.property_name))].map((name) => {
            const here = visible.filter((r) => r.unit.property_name === name);
            return (
              <section aria-label={name} key={name} className="panel overflow-hidden">
                <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1 border-b border-rule px-4 py-3">
                  <h2 className="text-label font-semibold text-heading">{name}</h2>
                  <p className="text-meta text-subtext">{here[0].unit.address}</p>
                </div>
                <div className={`${COLS} px-4 py-2 text-meta text-subtext`}>
                  <span>Unit</span>
                  <span>Tenant</span>
                  <span className="hidden sm:block">Lease ends</span>
                  <span className="text-right">Rent</span>
                  <span className="sr-only text-right">Open unit details</span>
                </div>
                {here.map(({unit, lease}) => (
                  <button
                    key={unit.unit_id}
                    type="button"
                    aria-haspopup="dialog"
                    className={`${COLS} w-full border-t border-rule px-4 py-3 text-left hover:bg-neutral`}
                    onClick={() => onSelectUnit(unit)}
                  >
                    <span className="door text-label text-heading">
                      <span className="sr-only">Unit </span>
                      {unit.unit_number}
                    </span>
                    <span className="min-w-0">
                      {lease?.tenant_name ? (
                        <span className="block truncate text-label text-heading">{lease.tenant_name}</span>
                      ) : (
                        <span className="chip">{unit.status === 'Vacant' ? 'Vacant' : 'No lease on file'}</span>
                      )}
                      {lease && (
                        <span className="block text-meta text-subtext sm:hidden">Lease ends {day(lease.end_date)}</span>
                      )}
                    </span>
                    <span className="hidden text-meta text-subtext sm:block">
                      {lease ? day(lease.end_date) : unit.status === 'Vacant' ? 'Ready to lease' : ''}
                    </span>
                    <span className="money text-right text-label text-heading">
                      <span className="sr-only">Monthly rent </span>
                      {dollars(lease?.rent_amount ?? unit.monthly_rent)}
                    </span>
                    <span className="text-right text-label font-semibold text-accent">Open</span>
                  </button>
                ))}
              </section>
            );
          })}
        </div>
      )}
    </Page>
  );
};
