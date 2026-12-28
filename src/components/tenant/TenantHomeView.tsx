import React, {useState} from 'react';
import {Lease, PropertyUnit, RentLedgerEntry} from '../../types/pm';
import {calculateLeaseBalance} from '../../lib/pmEngine';
import {buttonClass, Line, Page} from '../ui/controls';
import {day, dollars, money} from '../ui/format';
import {Sheet} from '../ui/Sheet';

const rowClass = 'block min-h-12 w-full rounded-control py-3 text-left hover:bg-neutral';

interface TenantHomeViewProps {
  unit: PropertyUnit;
  lease: Lease;
  ledger: RentLedgerEntry[];
  onSubmitOnlinePayment: (amount: number) => void;
  onGoToAIChat: () => void;
  onGoToForms: () => void;
}

export const TenantHomeView: React.FC<TenantHomeViewProps> = ({
  unit,
  lease,
  ledger,
  onSubmitOnlinePayment,
  onGoToAIChat,
  onGoToForms,
}) => {
  const [paying, setPaying] = useState(false);
  const [paidConfirmation, setPaidConfirmation] = useState(false);
  const [showLeaseModal, setShowLeaseModal] = useState(false);

  const unitLedger = ledger
    .filter((e) => e.lease_id === lease.lease_id)
    .slice()
    .sort((a, b) => b.date.localeCompare(a.date));

  const balance = calculateLeaseBalance(lease.lease_id, ledger);

  const handleOnlinePay = () => {
    if (lease.block_online_payments || balance <= 0) return;
    setPaying(true);
    window.setTimeout(() => {
      onSubmitOnlinePayment(balance);
      setPaying(false);
      setPaidConfirmation(true);
      window.setTimeout(() => setPaidConfirmation(false), 3000);
    }, 350);
  };

  return (
    <>
      <Page
        title={`Welcome home, ${lease.tenant_name.split(' ')[0]}`}
        subtitle={`${unit.property_name}, Unit ${unit.unit_number}`}
        action={
          <button type="button" onClick={onGoToAIChat} className={buttonClass('primary')}>
            Report a problem
          </button>
        }
      >
        <div className="grid gap-10 pb-8 xl:grid-cols-[minmax(0,1fr)_20rem] xl:gap-12">
          <div className="min-w-0 space-y-10">
            <section aria-labelledby="balance-heading">
              <div
                className={`flex flex-wrap items-end justify-between gap-x-8 gap-y-6 rounded-control p-4 md:p-6 ${
                  balance > 0 ? 'bg-brand text-on-brand' : 'bg-surface text-heading'
                }`}
              >
                <span aria-hidden="true" className="door door-number">
                  {unit.unit_number}
                </span>
                <div className="min-w-0">
                  <h2 id="balance-heading" className="text-section text-current">
                    {balance > 0 ? 'You owe' : 'You are paid up'}
                  </h2>
                  <p className="money display-tight text-display font-semibold">
                    {money(Math.max(0, balance))}
                  </p>
                  <p className="mt-1 text-label">
                    Rent is {dollars(lease.rent_amount)}, due on day {lease.due_day} of each month.
                  </p>
                  {balance > 0 && !lease.block_online_payments && (
                    <button
                      type="button"
                      disabled={paying}
                      onClick={handleOnlinePay}
                      className="mt-4 min-h-12 rounded-control bg-ink px-4 text-label font-semibold text-on-ink hover:bg-ink-raised"
                    >
                      {paying ? 'Recording payment…' : `Record payment of ${money(balance)}`}
                    </button>
                  )}
                </div>
              </div>

              {lease.block_online_payments ? (
                <div
                  role="alert"
                  className="mt-4 flex items-start gap-3 rounded-control bg-danger-soft p-4 text-label text-danger"
                >
                  <div className="min-w-0">
                    <p className="font-semibold">Online payments are currently paused for your unit</p>
                    <p className="mt-1">
                      Please contact property management directly regarding payment arrangements or
                      formal account notices.
                    </p>
                  </div>
                </div>
              ) : balance > 0 ? (
                <p className="mt-3 text-label text-subtext">
                  This demo does not move money yet. Recording a payment only updates the ledger in
                  this browser.
                </p>
              ) : (
                <p
                  role="status"
                  className="mt-4 flex items-start gap-2 text-label font-medium text-success"
                >
                  <span>
                    {paidConfirmation
                      ? 'Payment recorded in the ledger. No money was moved.'
                      : 'Your account is paid in full. Thank you!'}
                  </span>
                </p>
              )}
            </section>

            <section aria-labelledby="history-heading">
              <h2 id="history-heading" className="text-section">
                Payments and charges
              </h2>
              {unitLedger.length === 0 ? (
                <p className="mt-2 text-label text-subtext">
                  No charges or payments yet. They will be listed here.
                </p>
              ) : (
                <ul className="mt-2 divide-y divide-hairline border-y border-hairline">
                  {unitLedger.map((row) => {
                    const isCredit = row.type === 'Payment' || row.type === 'Credit';
                    return (
                      <li key={row.entry_id} className="flex items-start justify-between gap-4 py-3">
                        <div className="min-w-0">
                          <p className="text-label font-medium text-heading">
                            {row.type}
                            {row.payment_method !== 'System' && `, ${row.payment_method}`}
                          </p>
                          {row.notes && (
                            <p className="text-meta break-words text-subtext">{row.notes}</p>
                          )}
                        </div>
                        <div className="shrink-0 text-right">
                          <p
                            className="money text-copy font-semibold text-heading"
                          >
                            {isCredit ? '−' : ''}
                            {money(row.amount)}
                          </p>
                          <p className="money text-meta text-subtext">{day(row.date)}</p>
                        </div>
                      </li>
                    );
                  })}
                </ul>
              )}
            </section>
          </div>

          <aside className="min-w-0 space-y-10">
            <section aria-labelledby="unit-info-heading">
              <h2 id="unit-info-heading" className="text-section">
                Your unit
              </h2>
              <dl className="mt-2 divide-y divide-hairline border-y border-hairline">
                <div className="py-3">
                  <dt className="flex items-center gap-2 text-label font-medium text-heading">
                    Water shutoff, in an emergency
                  </dt>
                  <dd className="mt-1 text-label">{unit.shutoff_valve_location}</dd>
                </div>
                <div className="py-3">
                  <dt className="text-label font-medium text-heading">Utilities and trash</dt>
                  <dd className="mt-1 text-label">{unit.utility_notes}</dd>
                </div>
                <div className="py-3">
                  <dt className="text-label font-medium text-heading">Lease term</dt>
                  <dd className="money mt-1 text-label">
                    {day(lease.start_date)} to {day(lease.end_date)}
                  </dd>
                </div>
                <Line label="Security deposit">{dollars(lease.security_deposit)}</Line>
              </dl>
              <button
                type="button"
                onClick={() => setShowLeaseModal(true)}
                className={buttonClass('secondary', 'mt-4 w-full')}
              >
                Read lease summary
              </button>
            </section>

            <section aria-labelledby="help-heading">
              <h2 id="help-heading" className="text-section">
                Help and forms
              </h2>
              <ul className="mt-2 divide-y divide-hairline border-y border-hairline">
                <li>
                  <button type="button" onClick={onGoToAIChat} className={rowClass}>
                    <span className="block text-label font-semibold text-heading underline underline-offset-4">
                      Ask a question or report a repair
                    </span>
                    <span className="mt-1 block text-meta text-subtext">
                      Snap a photo of a leak or ask questions about pets, trash, and your lease.
                    </span>
                  </button>
                </li>
                <li>
                  <button type="button" onClick={onGoToForms} className={rowClass}>
                    <span className="block text-label font-semibold text-heading underline underline-offset-4">
                      Move-in checklist and notices
                    </span>
                    <span className="mt-1 block text-meta text-subtext">
                      Upload room inspection photos or submit a 30-day Notice to Vacate.
                    </span>
                  </button>
                </li>
              </ul>
            </section>
          </aside>
        </div>
      </Page>

      {showLeaseModal && (
        <Sheet
          title={`Lease summary, unit ${unit.unit_number}`}
          subtitle={`Lease ${lease.lease_id}, ${day(lease.start_date)} to ${day(lease.end_date)}`}
          onClose={() => setShowLeaseModal(false)}
        >
          {(close) => (
            <div className="space-y-6 pt-2">
              <p className="text-copy">{lease.lease_summary_text}</p>
              <button type="button" onClick={close} className={buttonClass('secondary', 'w-full')}>
                Close
              </button>
            </div>
          )}
        </Sheet>
      )}
    </>
  );
};
