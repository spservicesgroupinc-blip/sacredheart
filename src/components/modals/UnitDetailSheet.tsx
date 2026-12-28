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
        <div className="space-y-8 pt-4">
          <div>
            <p className="text-label text-subtext">
              {lease ? 'Balance' : 'Monthly rent'}
            </p>
            <p className="money display-tight text-display font-semibold text-heading">
              {money(lease ? Math.abs(balance) : unit.monthly_rent)}
            </p>
            <p
              className="text-label font-semibold text-heading"
            >
              {!lease ? 'Vacant' : balance > 0 ? 'Owes rent' : balance < 0 ? 'Has a credit' : 'Paid up'}
            </p>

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
                <dl className="mt-4 divide-y divide-hairline border-y border-hairline">
                  <Line label="Monthly rent">{dollars(lease.rent_amount)}</Line>
                  <Line label="Due">Day {lease.due_day} of the month</Line>
                  <Line label="Late fee">
                    {dollars(lease.late_fee_amount)} after {lease.grace_days} days
                  </Line>
                  <Line label="Lease starts">{day(lease.start_date)}</Line>
                  <Line label="Lease ends">{day(lease.end_date)}</Line>
                  <Line label="Phone">
                    <a className="underline underline-offset-4" href={`tel:${lease.tenant_phone.replace(/[^\d+]/g, '')}`}>
                      {lease.tenant_phone}
                    </a>
                  </Line>
                  <Line label="Email">
                    <span className="break-all">{lease.tenant_email}</span>
                  </Line>
                </dl>
              </>
            )}
          </div>

          {lease && (
            <>
              <section>
                <h3 className="text-copy">Payments and charges</h3>
                <ul className="mt-2 divide-y divide-hairline border-y border-hairline">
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
                <button
                  type="button"
                  onClick={() => onOpenTenantView(lease.lease_id)}
                  className={buttonClass('secondary', 'w-full')}
                >
                  See the app as {lease.tenant_name}
                </button>
              )}

              {features.pauseControl && <section>
                <h3 className="text-copy">
                  Online payments
                </h3>
                <p className="mt-1 mb-4 text-label text-subtext">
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

          <section>
            <h3 className="text-copy">About this unit</h3>
            <dl className="mt-2 space-y-4 text-label">
              <div>
                <dt className="font-medium text-heading">Water shutoff</dt>
                <dd>{unit.shutoff_valve_location}</dd>
              </div>
              <div>
                <dt className="font-medium text-heading">Utilities and trash</dt>
                <dd>{unit.utility_notes}</dd>
              </div>
              <div>
                <dt className="font-medium text-heading">Appliances and heating</dt>
                <dd>{unit.appliance_notes}</dd>
              </div>
              {lease && (
                <div>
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
