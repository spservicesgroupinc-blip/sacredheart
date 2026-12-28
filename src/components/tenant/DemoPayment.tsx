import React, {useEffect, useRef, useState} from 'react';
import type {PropertyUnit, RentLedgerEntry} from '../../types/pm';
import {buttonClass, Line} from '../ui/controls';
import {money} from '../ui/format';
import {Receipt} from './TenantHome';

interface DemoPaymentProps {
  unit: PropertyUnit;
  balance: number;
  /** Resolves to the new ledger entry, or null when nothing was paid. */
  onPay: (cents: number) => Promise<RentLedgerEntry | null>;
  onDone: () => void;
}

/** Stands where Stripe's own payment page will be. It never asks for a card. */
export const DemoPayment: React.FC<DemoPaymentProps> = ({unit, balance, onPay, onDone}) => {
  const [busy, setBusy] = useState(false);
  const [paid, setPaid] = useState<RentLedgerEntry | null>(null);
  const heading = useRef<HTMLHeadingElement>(null);
  useEffect(() => heading.current?.focus(), [paid]);

  return (
    <div className="mx-auto w-full max-w-lg pb-8">
      <h1 ref={heading} tabIndex={-1} className="text-display outline-none">
        {paid ? 'Paid. Thank you.' : 'Pay rent'}
      </h1>
      {paid ? (
        <>
          <p className="mt-2 mb-6 text-copy">Your receipt is also in Alerts.</p>
          <Receipt entry={paid} unit={unit} balance={balance} />
          <button type="button" className={buttonClass('primary', 'mt-6 min-h-14 w-full')} onClick={onDone}>
            Done
          </button>
        </>
      ) : (
        <>
          <p className="mt-2 mb-6 text-copy">
            <strong>Demo payment. No card is charged.</strong> Stripe’s secure page goes here when the app
            is live.
          </p>
          <dl className="divide-y divide-hairline border-y border-hairline">
            <Line label="For">
              {unit.property_name}, Unit {unit.unit_number}
            </Line>
            <Line label="Amount">{money(balance)}</Line>
          </dl>
          <button
            type="button"
            disabled={busy || balance <= 0}
            className={buttonClass('primary', 'mt-6 min-h-14 w-full text-copy')}
            onClick={async () => {
              setBusy(true);
              const entry = await onPay(Math.round(balance * 100));
              setBusy(false);
              if (entry) setPaid(entry);
            }}
          >
            {busy ? 'Paying…' : `Pay ${money(balance)}`}
          </button>
          <button type="button" className={buttonClass('ghost', 'mt-2 w-full')} onClick={onDone}>
            Cancel
          </button>
        </>
      )}
    </div>
  );
};
