import React, {useState} from 'react';
import type {Lease, PropertyUnit} from '../../types/pm';
import {buttonClass, Line} from '../ui/controls';
import {day, dollars} from '../ui/format';
import {Sheet} from '../ui/Sheet';

/** Hidden for now (features.unitInfo): unit details and the lease summary on the tenant's home. */
export const TenantUnitInfo: React.FC<{unit: PropertyUnit; lease: Lease}> = ({unit, lease}) => {
  const [open, setOpen] = useState(false);
  return (
    <section aria-labelledby="unit-info-heading">
      <h2 id="unit-info-heading" className="text-section">
        Your unit
      </h2>
      <dl className="panel mt-2 divide-y divide-hairline px-4 md:px-6">
        <div className="py-3">
          <dt className="text-meta text-subtext">Water shutoff, in an emergency</dt>
          <dd className="mt-1 text-label font-medium text-heading">{unit.shutoff_valve_location}</dd>
        </div>
        <div className="py-3">
          <dt className="text-meta text-subtext">Utilities and trash</dt>
          <dd className="mt-1 text-label font-medium text-heading">{unit.utility_notes}</dd>
        </div>
        <div className="py-3">
          <dt className="text-meta text-subtext">Lease term</dt>
          <dd className="money mt-1 text-label font-medium text-heading">
            {day(lease.start_date)} to {day(lease.end_date)}
          </dd>
        </div>
        <Line label="Security deposit">{dollars(lease.security_deposit)}</Line>
      </dl>
      <button
        type="button"
        onClick={() => setOpen(true)}
        className={buttonClass('secondary', 'mt-4 w-full')}
      >
        Read lease summary
      </button>
      {open && (
        <Sheet
          title={`Lease summary, unit ${unit.unit_number}`}
          subtitle={`Lease ${lease.lease_id}, ${day(lease.start_date)} to ${day(lease.end_date)}`}
          onClose={() => setOpen(false)}
        >
          {() => <p className="pt-2 text-copy">{lease.lease_summary_text}</p>}
        </Sheet>
      )}
    </section>
  );
};
