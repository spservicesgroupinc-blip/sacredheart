import React, {useState} from 'react';
import {features} from '../../lib/features';
import {calculateLeaseBalance} from '../../lib/pmEngine';
import {isRefund, isRent, rentStatus} from '../../lib/rent';
import type {Lease, PropertyUnit, RentLedgerEntry} from '../../types/pm';
import {Door, buttonClass, Line} from '../ui/controls';
import {day, money} from '../ui/format';
import {Sheet} from '../ui/Sheet';
import {TenantUnitInfo} from './TenantUnitInfo';

export const Receipt: React.FC<{entry: RentLedgerEntry; unit: PropertyUnit; balance: number}> = ({
  entry,
  unit,
  balance,
}) => (
  <dl className="divide-y divide-hairline border-y border-hairline">
    <Line label="Amount paid">{money(entry.amount)}</Line>
    <Line label="Date">{day(entry.date)}</Line>
    <Line label="Paid by">{entry.payment_method}</Line>
    <Line label="For">
      {unit.property_name}, Unit {unit.unit_number}
    </Line>
    <Line label="Balance now">{balance < 0 ? `${money(-balance)} credit` : money(balance)}</Line>
    <div className="py-3">
      <dt className="text-label text-subtext">Receipt number</dt>
      <dd className="text-label break-all">{entry.entry_id}</dd>
    </div>
  </dl>
);

interface TenantHomeProps {
  unit: PropertyUnit;
  lease: Lease;
  ledger: RentLedgerEntry[];
  today: string;
  canPay: boolean;
  /** Back from Stripe, and the payment has not reached the ledger yet. */
  processing: boolean;
  onPay: () => Promise<void> | void;
}

export const TenantHome: React.FC<TenantHomeProps> = ({
  unit,
  lease,
  ledger,
  today,
  canPay,
  processing,
  onPay,
}) => {
  const [busy, setBusy] = useState(false);
  const [receipt, setReceipt] = useState<RentLedgerEntry | null>(null);
  const balance = calculateLeaseBalance(lease.lease_id, ledger);
  const status = rentStatus(lease, ledger, today);
  const rows = ledger.slice().sort((a, b) => b.date.localeCompare(a.date));
  const owes = balance > 0;

  return (
    <div className="mx-auto w-full max-w-3xl pb-8">
      <section aria-labelledby="balance" className="panel p-4 md:p-6">
        <div className="flex items-center gap-4">
          <Door number={unit.unit_number} onCard />
          <div className="min-w-0">
            <p className="text-meta text-subtext">{unit.property_name}</p>
            <h1 id="balance" className="money mt-1">
              {owes ? (
                <>
                  <span className="block text-copy font-medium tracking-normal text-body">You owe</span>
                  <span className="block text-display text-danger">{money(balance)}</span>
                </>
              ) : (
                <span className={`block text-display ${balance < 0 ? 'text-success' : 'text-heading'}`}>
                  {balance < 0 ? `You have a ${money(-balance)} credit` : 'You’re paid up'}
                </span>
              )}
            </h1>
            <p className="mt-1 text-label text-subtext">
              {status.extrasOnly
                ? 'Your rent is paid. This is for other charges.'
                : status.state === 'overdue'
                ? `This was due ${day(status.date)}.`
                : status.state === 'today'
                  ? 'This is due today.'
                  : status.date
                    ? `Next rent: ${money(lease.rent_amount)}, due ${day(status.date)}.`
                    : `Your lease ends ${day(lease.end_date)}.`}
            </p>
          </div>
        </div>
        {owes &&
          (lease.block_online_payments ? (
            <p role="alert" className="mt-4 rounded-sheet bg-danger-soft p-4 text-label text-danger">
              Online payments are paused for your unit. Contact your landlord.
            </p>
          ) : canPay ? (
            <button
              type="button"
              disabled={busy}
              className={buttonClass('primary', 'mt-4 w-full')}
              onClick={async () => {
                setBusy(true);
                await onPay();
                setBusy(false);
              }}
            >
              {busy ? 'Opening payment page…' : 'Pay rent'}
            </button>
          ) : (
            <p className="mt-4 text-label text-subtext">
              Online payment is not set up yet. Contact your landlord to pay.
            </p>
          ))}
        {processing && owes && (
          <p role="status" className="mt-4 text-label">
            Your payment is being confirmed. Your balance updates here when it clears.
          </p>
        )}
      </section>

      <section aria-labelledby="history" className="mt-10">
        <h2 id="history" className="text-section">
          Payments and charges
        </h2>
        {rows.length === 0 ? (
          <p className="panel mt-2 p-4 text-label text-subtext">Nothing yet. Your payments will be listed here.</p>
        ) : (
          <ul className="panel mt-2 divide-y divide-hairline">
            {rows.map((row) => {
              const paid = row.type === 'Payment';
              const line = (
                <>
                  <span className="min-w-0">
                    <span className="block text-label font-semibold text-heading">
                      {paid
                        ? `Paid ${row.payment_method === 'Online' ? 'online' : `by ${row.payment_method === 'Zelle' ? 'Zelle' : row.payment_method.toLowerCase()}`}`
                        : isRefund(row)
                          ? 'Refund'
                          : isRent(row)
                          ? 'Rent'
                          : row.type === 'Late Fee'
                            ? 'Late fee'
                            : row.type}
                    </span>
                    <span className="block text-meta text-subtext">{day(row.date)}</span>
                  </span>
                  <span className="shrink-0 text-right">
                    <span className="money block text-label font-semibold text-heading">
                      {paid || row.type === 'Credit' ? '−' : ''}
                      {money(row.amount)}
                    </span>
                    {paid && (
                      <span className="block text-meta underline underline-offset-4">Receipt</span>
                    )}
                  </span>
                </>
              );
              const shape =
                'flex min-h-14 w-full items-center justify-between gap-4 px-4 py-2 text-left md:px-6';
              return (
                <li key={row.entry_id}>
                  {paid ? (
                    <button type="button" className={`${shape} hover:bg-neutral`} onClick={() => setReceipt(row)}>
                      {line}
                    </button>
                  ) : (
                    <div className={shape}>{line}</div>
                  )}
                </li>
              );
            })}
          </ul>
        )}
      </section>
      {features.unitInfo && (
        <div className="mt-10">
          <TenantUnitInfo unit={unit} lease={lease} />
        </div>
      )}
      {receipt && (
        <Sheet title="Receipt" onClose={() => setReceipt(null)}>
          {() => <Receipt entry={receipt} unit={unit} balance={balance} />}
        </Sheet>
      )}
    </div>
  );
};
