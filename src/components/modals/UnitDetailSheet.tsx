import React from 'react';
import {Lease, PropertyUnit, RentLedgerEntry} from '../../types/pm';
import {calculateLeaseBalance} from '../../lib/pmEngine';
import {features} from '../../lib/features';
import {SwipeToConfirm} from '../SwipeToConfirm';
import {buttonClass, Line} from '../ui/controls';
import {day, dollars, money} from '../ui/format';
import {Sheet} from '../ui/Sheet';

interface UnitDetailSheetProps {
  unit: PropertyUnit;
  lease: Lease | null;
  ledger: RentLedgerEntry[];
  onClose: () => void;
  onManageTenant: () => void;
  onOpenLogPayment: (leaseId: string) => void;
  onOpenGenerateNotice?: (leaseId: string) => void;
  onToggleBlockPayments: (leaseId: string, blocked: boolean) => void;
  /** Demo only. */
  onOpenTenantView?: (leaseId: string) => void;
}

export const UnitDetailSheet: React.FC<UnitDetailSheetProps> = ({
  unit,
  lease,
  ledger,
  onClose,
  onManageTenant,
  onOpenLogPayment,
  onOpenGenerateNotice,
  onToggleBlockPayments,
  onOpenTenantView,
}) => {
  const unitLedger = lease
    ? ledger
        .filter((e) => e.lease_id === lease.lease_id)
        .slice()
        .sort((a, b) => b.date.localeCompare(a.date))
    : [];

  const balance = lease ? calculateLeaseBalance(lease.lease_id, ledger) : 0;
  // The tenant's standing as a chip: red while rent is owed, blue once it is settled.
  const standing = !lease
    ? {cls: 'chip', label: 'Vacant'}
    : balance > 0
      ? {cls: 'chip chip-late', label: 'Owes rent'}
      : balance < 0
        ? {cls: 'chip chip-good', label: 'Has a credit'}
        : {cls: 'chip chip-good', label: 'Paid up'};
  return (
    <Sheet
      title={`Unit ${unit.unit_number}, ${lease ? lease.tenant_name : 'Vacant'}`}
      subtitle={
        <>
          <span className="block">{unit.property_name}</span>
          <span className="block">{unit.address}</span>
        </>
      }
      closeLabel="Close unit details"
      side="right"
      onClose={onClose}
    >
      {() => (
        <div className="divide-y divide-rule pt-1">
          <section className="pb-5 pt-3">
            <p className="text-meta text-subtext">{lease ? 'Balance' : 'Monthly rent'}</p>
            <p className="money mt-1 text-display font-bold tracking-[-0.02em] text-heading">
              {money(lease ? Math.abs(balance) : unit.monthly_rent)}
            </p>
            <p className="mt-2">
              <span className={standing.cls}>{standing.label}</span>
            </p>

            {!lease && unit.status === 'Vacant' && (
              <button className={buttonClass('primary', 'mt-4 w-full')} onClick={onManageTenant}>Add tenant</button>
            )}
            {lease && (
              <>
                <div className="mt-4 grid gap-2">
                  <button
                    type="button"
                    onClick={() => onOpenLogPayment(lease.lease_id)}
                    className={buttonClass()}
                  >
                    Record a payment
                  </button>
                  {features.notices && onOpenGenerateNotice && <button
                    type="button"
                    onClick={() => onOpenGenerateNotice(lease.lease_id)}
                    className={buttonClass('secondary')}
                  >
                    Write notice
                  </button>}
                </div>
                <dl className="mt-4 divide-y divide-rule">
                  <Line label="Monthly rent">{dollars(lease.rent_amount)}</Line>
                  <Line label="Due">Day {lease.due_day} of the month</Line>
                  <Line label="Late fee">
                    {dollars(lease.late_fee_amount)} after {lease.grace_days} days
                  </Line>
                  <Line label="Lease starts">{day(lease.start_date)}</Line>
                  <Line label="Lease ends">{day(lease.end_date)}</Line>
                  <Line label="Phone">
                    <a className="inline-flex min-h-11 items-center px-1 underline underline-offset-4" href={`tel:${lease.tenant_phone.replace(/[^\d+]/g, '')}`}>
                      {lease.tenant_phone}
                    </a>
                  </Line>
                  <Line label="Email">
                    <span className="break-all">{lease.tenant_email}</span>
                  </Line>
                  {!onOpenTenantView && <Line label="Lease ID">
                    <span className="break-all text-meta">{lease.lease_id}</span>
                  </Line>}
                </dl>
                <button className={buttonClass('danger', 'mt-3 w-full')} onClick={onManageTenant}>Delete tenant</button>
              </>
            )}
          </section>

          {lease && (
            <>
              <section className="py-5">
                <h3 className="text-label font-semibold text-heading">Payments and charges</h3>
                <ul className="mt-1 divide-y divide-rule">
                  {unitLedger.map((row) => {
                    const isCredit = row.type === 'Payment' || row.type === 'Credit';
                    return (
                      <li key={row.entry_id} className="flex items-baseline justify-between gap-4 py-3">
                        <div className="min-w-0">
                          <p className="text-label font-medium text-heading">
                            {row.type}
                            {row.payment_method !== 'System' && `, ${row.payment_method}`}
                          </p>
                          <p className="text-meta text-subtext">
                            {[day(row.date), row.notes].filter(Boolean).join('. ')}
                          </p>
                        </div>
                        <span
                          className="money shrink-0 text-label font-semibold text-heading"
                        >
                          {isCredit ? '−' : ''}
                          {money(row.amount)}
                        </span>
                      </li>
                    );
                  })}
                </ul>
              </section>

              {onOpenTenantView && (
                <section className="py-5">
                  <button
                    type="button"
                    onClick={() => onOpenTenantView(lease.lease_id)}
                    className={buttonClass('secondary', 'w-full')}
                  >
                    See the app as {lease.tenant_name}
                  </button>
                </section>
              )}

              {features.pauseControl && <section className="py-5">
                <h3 className="text-label font-semibold text-heading">
                  Online payments
                </h3>
                <p className="mb-3 mt-1 text-label text-subtext">
                  {lease.block_online_payments
                    ? 'Online payments are blocked for this tenant. This protects Pay or Quit and eviction proceedings from accidental partial payments.'
                    : 'Online payments are active. Block them during a formal eviction or Pay or Quit, so a partial payment cannot be made.'}
                </p>
                {lease.block_online_payments ? (
                  <button
                    type="button"
                    onClick={() => onToggleBlockPayments(lease.lease_id, false)}
                    className={buttonClass('secondary', 'w-full')}
                  >
                    Allow online payments
                  </button>
                ) : (
                  <SwipeToConfirm
                    label="Swipe to block payments"
                    confirmedLabel="Online payments blocked"
                    variant="destructive"
                    onConfirm={() => onToggleBlockPayments(lease.lease_id, true)}
                  />
                )}
              </section>}
            </>
          )}

          <section className="pb-2 pt-5">
            <h3 className="text-label font-semibold text-heading">About this unit</h3>
            <dl className="mt-1 divide-y divide-rule text-label">
              <div className="py-3 first:pt-1">
                <dt className="font-medium text-heading">Water shutoff</dt>
                <dd>{unit.shutoff_valve_location}</dd>
              </div>
              <div className="py-3 first:pt-1">
                <dt className="font-medium text-heading">Utilities and trash</dt>
                <dd>{unit.utility_notes}</dd>
              </div>
              <div className="py-3 first:pt-1">
                <dt className="font-medium text-heading">Appliances and heating</dt>
                <dd>{unit.appliance_notes}</dd>
              </div>
              {lease && (
                <div className="py-3 first:pt-1">
                  <dt className="font-medium text-heading">Lease summary</dt>
                  <dd>{lease.lease_summary_text}</dd>
                </div>
              )}
            </dl>
          </section>
        </div>
      )}
    </Sheet>
  );
};
