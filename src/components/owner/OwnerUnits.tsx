import React, {useState} from 'react';
import type {PMDatabase, PropertyUnit} from '../../types/pm';
import {inputClass} from '../ui/controls';
import {leaseFor} from '../../lib/rent';
import {day, dollars} from '../ui/format';

const FILTERS = {all: 'All', leased: 'Leased', vacant: 'Vacant'} as const;
type Filter = keyof typeof FILTERS;

export const OwnerUnits: React.FC<{db: PMDatabase; today: string; onSelectUnit: (unit: PropertyUnit) => void}> = ({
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

  return (
    <div className="roll pb-8">
      <h1 className="mb-6 text-display">Units and tenants</h1>
      <div className="roll-tools">
        <div role="group" aria-label="Show units" className="roll-tabs">
          {(Object.keys(FILTERS) as Filter[]).map((key) => (
            <button key={key} type="button" aria-pressed={key === filter} onClick={() => setFilter(key)}>
              {FILTERS[key]} <span>{groups[key].length}</span>
            </button>
          ))}
        </div>
        <input
          type="search"
          value={search}
          placeholder="Search units or tenants"
          aria-label="Search units or tenants"
          onChange={(e) => setSearch(e.target.value)}
          className={inputClass()}
        />
      </div>
      <p role="status" className="sr-only">
        {visible.length} units shown
      </p>
      {visible.length === 0 ? (
        <p className="py-8 text-copy">{filter === 'vacant' && !term ? 'No vacant units.' : 'No matching units.'}</p>
      ) : (
        <div className="unit-list">
          {[...new Set(visible.map((r) => r.unit.property_name))].map((name) => {
            const here = visible.filter((r) => r.unit.property_name === name);
            return (
              <section aria-label={name} key={name}>
                <h2 className="building-name">
                  {name}
                  <span className="block text-meta font-normal text-subtext">{here[0].unit.address}</span>
                </h2>
                {here.map(({unit, lease}) => (
                  <button
                    key={unit.unit_id}
                    type="button"
                    aria-haspopup="dialog"
                    className="unit-columns units-only unit-line money"
                    onClick={() => onSelectUnit(unit)}
                  >
                    <span className="unit-id">
                      <span className="sr-only">Unit </span>
                      {unit.unit_number}
                    </span>
                    <span className="unit-name">
                      {lease?.tenant_name ?? (unit.status === 'Vacant' ? 'Vacant' : 'No lease on file')}
                      {lease && (
                        <small>
                          Lease ends {day(lease.end_date)}
                        </small>
                      )}
                    </span>
                    <span className="text-right">
                      <span className="sr-only">Monthly rent </span>
                      {dollars(lease?.rent_amount ?? unit.monthly_rent)}
                    </span>
                  </button>
                ))}
              </section>
            );
          })}
        </div>
      )}
    </div>
  );
};
