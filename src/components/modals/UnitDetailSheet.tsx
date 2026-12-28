import React, {useState} from 'react';
import {Check, Copy, ShieldAlert, ShieldCheck} from 'lucide-react';
import {Lease, PropertyUnit, RentLedgerEntry} from '../../types/pm';
import {calculateLeaseBalance} from '../../lib/pmEngine';
import {SwipeToConfirm} from '../SwipeToConfirm';
import {buttonClass, inputClass, Line} from '../ui/controls';
import {day, dollars, money} from '../ui/format';
import {Sheet} from '../ui/Sheet';

interface UnitDetailSheetProps {
  unit: PropertyUnit;
  lease: Lease | null;
  ledger: RentLedgerEntry[];
  onClose: () => void;
  onOpenLogPayment: (leaseId: string) => void;
  onOpenGenerateNotice: (leaseId: string) => void;
  onToggleBlockPayments: (leaseId: string, blocked: boolean) => void;
  onOpenTenantPortal: (token: string) => void;
}

export const UnitDetailSheet: React.FC<UnitDetailSheetProps> = ({
  unit,
  lease,
  ledger,
  onClose,
  onOpenLogPayment,
  onOpenGenerateNotice,
  onToggleBlockPayments,
  onOpenTenantPortal,
}) => {
  const [copiedLink, setCopiedLink] = useState(false);

  const unitLedger = lease
    ? ledger
        .filter((e) => e.lease_id === lease.lease_id)
        .slice()
        .sort((a, b) => b.date.localeCompare(a.date))
    : [];

  const balance = lease ? calculateLeaseBalance(lease.lease_id, ledger) : 0;
  const magicLink = lease
    ? `${window.location.origin}/?token=${encodeURIComponent(lease.tenant_token)}`
    : '';

  const handleCopyLink = async () => {
    if (!magicLink) return;
    try {
      await navigator.clipboard.writeText(magicLink);
      setCopiedLink(true);
      window.setTimeout(() => setCopiedLink(false), 1800);
    } catch {
      setCopiedLink(true);
      window.setTimeout(() => setCopiedLink(false), 1800);
    }
  };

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
              {lease ? 'Live Ledger Balance' : 'Market Monthly Rent'}
            </p>
            <p className="money display-tight text-display font-semibold text-heading">
              {money(lease ? balance : unit.monthly_rent)}
            </p>
            <p
              className={`text-label font-medium ${
                !lease ? 'text-subtext' : balance > 0 ? 'text-danger' : 'text-success'
              }`}
            >
              {!lease ? 'Ready to lease' : balance > 0 ? 'Past due' : 'Paid in full'}
            </p>

            {lease && (
              <>
                <div className="mt-4 grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => onOpenLogPayment(lease.lease_id)}
                    className={buttonClass()}
                  >
                    Log Payment
                  </button>
                  <button
                    type="button"
                    onClick={() => onOpenGenerateNotice(lease.lease_id)}
                    className={buttonClass('secondary')}
                  >
                    PDF Notice
                  </button>
                </div>
                <dl className="mt-4 divide-y divide-hairline border-y border-hairline">
                  <Line label="Monthly rent">{dollars(lease.rent_amount)}</Line>
                  <Line label="Due day">{lease.due_day}</Line>
                  <Line label="Lease ends">{day(lease.end_date)}</Line>
                  <Line label="Unit ID">{unit.unit_id}</Line>
                </dl>
              </>
            )}
          </div>

          {lease && (
            <>
              <section>
                <h3 className="text-copy">Recent Ledger Activity</h3>
                <ul className="mt-2 divide-y divide-hairline border-y border-hairline">
                  {unitLedger.slice(0, 6).map((row) => {
                    const isCredit = row.type === 'Payment' || row.type === 'Credit';
                    return (
                      <li key={row.entry_id} className="flex items-baseline justify-between gap-4 py-3">
                        <div className="min-w-0">
                          <p className="text-label font-medium text-heading">
                            {row.type}, {row.payment_method}
                          </p>
                          <p className="text-meta text-subtext">
                            {day(row.date)}. {row.notes}
                          </p>
                        </div>
                        <span
                          className={`money shrink-0 text-label font-semibold ${
                            isCredit ? 'text-success' : 'text-heading'
                          }`}
                        >
                          {isCredit ? '−' : ''}
                          {money(row.amount)}
                        </span>
                      </li>
                    );
                  })}
                </ul>
              </section>

              <section>
                <h3 className="text-copy">Tenant Portal Link</h3>
                <p className="mt-1 text-label text-subtext">
                  Anyone with this link can open the portal. No password is needed.
                </p>
                <input
                  type="text"
                  readOnly
                  aria-label="Tenant portal magic link"
                  value={magicLink}
                  className={`${inputClass()} mt-2`}
                />
                <div className="mt-2 grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={handleCopyLink}
                    aria-label="Copy tenant portal link"
                    className={buttonClass('secondary')}
                  >
                    {copiedLink ? (
                      <Check className="size-5 text-success" aria-hidden="true" />
                    ) : (
                      <Copy className="size-5" aria-hidden="true" />
                    )}
                    {copiedLink ? 'Copied' : 'Copy'}
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      onClose();
                      onOpenTenantPortal(lease.tenant_token);
                    }}
                    className={buttonClass('secondary')}
                  >
                    Open Portal
                  </button>
                </div>
              </section>

              <section>
                <h3 className="flex items-center gap-2 text-copy">
                  {lease.block_online_payments ? (
                    <ShieldAlert className="size-5 text-danger" aria-hidden="true" />
                  ) : (
                    <ShieldCheck className="size-5 text-success" aria-hidden="true" />
                  )}
                  Online Payments Kill Switch
                </h3>
                <p className="mt-1 mb-4 text-label text-subtext">
                  {lease.block_online_payments
                    ? 'Online payments are blocked for this tenant. This protects Pay or Quit and eviction proceedings from accidental partial payments.'
                    : 'Online payments are active. Enable the kill switch during formal eviction or Pay or Quit proceedings to block partial payments.'}
                </p>
                {lease.block_online_payments ? (
                  <button
                    type="button"
                    onClick={() => onToggleBlockPayments(lease.lease_id, false)}
                    className={buttonClass('secondary', 'w-full')}
                  >
                    Restore Online Payments
                  </button>
                ) : (
                  <SwipeToConfirm
                    label="Swipe to block payments"
                    confirmedLabel="Online payments blocked"
                    variant="destructive"
                    onConfirm={() => onToggleBlockPayments(lease.lease_id, true)}
                  />
                )}
              </section>
            </>
          )}

          <section>
            <h3 className="text-copy">Property & AI Triage Context</h3>
            <dl className="mt-2 space-y-4 text-label">
              <div>
                <dt className="font-medium text-heading">Shutoff Valve Location</dt>
                <dd>{unit.shutoff_valve_location}</dd>
              </div>
              <div>
                <dt className="font-medium text-heading">Utilities & Trash</dt>
                <dd>{unit.utility_notes}</dd>
              </div>
              <div>
                <dt className="font-medium text-heading">Appliances & HVAC</dt>
                <dd>{unit.appliance_notes}</dd>
              </div>
              {lease && (
                <div>
                  <dt className="font-medium text-heading">Lease Summary (shared with the AI chat)</dt>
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
