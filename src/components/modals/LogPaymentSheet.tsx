import React, {useMemo, useState} from 'react';
import {Lease, LedgerEntryType, PaymentMethod, PropertyUnit, RentLedgerEntry} from '../../types/pm';
import {features} from '../../lib/features';
import {calculateLeaseBalance} from '../../lib/pmEngine';
import {buttonClass, inputClass, labelClass, Line, Pick} from '../ui/controls';
import {money} from '../ui/format';
import {Sheet} from '../ui/Sheet';

interface LogPaymentSheetProps {
  units: PropertyUnit[];
  leases: Lease[];
  ledger: RentLedgerEntry[];
  initialLeaseId?: string;
  today: string;
  onClose: () => void;
  /** Resolves to what went wrong, or to nothing when it was saved. */
  onSave: (entry: Omit<RentLedgerEntry, 'entry_id'>) => Promise<string>;
}

const METHODS: PaymentMethod[] = ['Cash', 'Check', 'Zelle'];
const ENTRY_TYPES: LedgerEntryType[] = ['Payment', 'Credit', 'Charge'];

export const LogPaymentSheet: React.FC<LogPaymentSheetProps> = ({
  units,
  leases,
  ledger,
  initialLeaseId,
  today,
  onClose,
  onSave,
}) => {
  const defaultLeaseId = useMemo(() => {
    if (initialLeaseId) return initialLeaseId;
    const overdue = leases.find((l) => calculateLeaseBalance(l.lease_id, ledger) > 0);
    return overdue?.lease_id ?? leases[0]?.lease_id ?? '';
  }, [initialLeaseId, leases, ledger]);

  const [leaseId, setLeaseId] = useState(defaultLeaseId);
  const [entryType, setEntryType] = useState<LedgerEntryType>('Payment');
  const [method, setMethod] = useState<PaymentMethod>('Cash');
  const [date, setDate] = useState(today);
  const [notes, setNotes] = useState('');
  const [error, setError] = useState('');
  const [shakeKey, setShakeKey] = useState(0);

  const selectedBalance = useMemo(
    () => (leaseId ? calculateLeaseBalance(leaseId, ledger) : 0),
    [leaseId, ledger],
  );

  const [amount, setAmount] = useState<string>(() => {
    const bal = defaultLeaseId ? calculateLeaseBalance(defaultLeaseId, ledger) : 0;
    return bal > 0 ? String(bal) : '';
  });

  const handleLeaseChange = (nextLeaseId: string) => {
    setLeaseId(nextLeaseId);
    const bal = calculateLeaseBalance(nextLeaseId, ledger);
    if (entryType === 'Payment') setAmount(bal > 0 ? String(bal) : '');
    setError('');
  };

  const [saving,setSaving]=useState(false);
  const handleSubmit = async (e: React.FormEvent, close: () => void) => {
    e.preventDefault();
    const numeric = Number(amount);
    if (!leaseId) {
      setError('Select a tenant lease first.');
      setShakeKey((k) => k + 1);
      return;
    }
    if (!Number.isFinite(numeric) || numeric <= 0) {
      setError('Enter a valid amount greater than $0.');
      setShakeKey((k) => k + 1);
      return;
    }

    if(saving)return;
    setSaving(true);
    const wrong=await onSave({
      lease_id: leaseId,
      date,
      type: entryType,
      amount: Math.round(numeric * 100) / 100,
      payment_method: entryType === 'Charge' || entryType === 'Late Fee' ? 'System' : method,
      notes: notes.trim(),
      receipt_url: '',
    });
    setSaving(false);
    if(wrong)setError(wrong);
    else close();
  };

  // The tenant's standing as a chip: red while money is owed, green once it is settled.
  const balanceChip =
    selectedBalance > 0
      ? {cls: 'chip chip-late', label: 'Owes'}
      : selectedBalance < 0
        ? {cls: 'chip chip-good', label: 'Credit'}
        : {cls: 'chip chip-good', label: 'Paid up'};

  return (
    <Sheet
      title="Record a payment"
      subtitle="The balance updates right away and the tenant gets a receipt."
      closeLabel="Close payment sheet"
      onClose={onClose}
    >
      {(close) => (
        <form onSubmit={(e) => handleSubmit(e, close)} className="pt-1">
          <div className="divide-y divide-rule">
            <div className="py-4">
              <label htmlFor="payment-lease-select" className={labelClass}>
                Tenant
              </label>
              <select
                id="payment-lease-select"
                value={leaseId}
                onChange={(e) => handleLeaseChange(e.target.value)}
                className={inputClass()}
              >
                {leases.map((lease) => {
                  const unit = units.find((u) => u.unit_id === lease.unit_id);
                  const bal = calculateLeaseBalance(lease.lease_id, ledger);
                  return (
                    <option key={lease.lease_id} value={lease.lease_id}>
                      Unit {unit?.unit_number ?? lease.unit_id}, {lease.tenant_name} (
                      {bal > 0 ? `owes ${money(bal)}` : 'paid up'})
                    </option>
                  );
                })}
              </select>
              <dl>
                <Line
                  label={
                    <span className="flex items-center gap-2">
                      <span className={balanceChip.cls}>{balanceChip.label}</span>
                      {selectedBalance < 0 ? 'Credit now' : 'Owes now'}
                    </span>
                  }
                >
                  {money(Math.abs(selectedBalance))}
                </Line>
              </dl>
            </div>

            {features.manualCharges && (
            <div role="group" aria-labelledby="entry-type-label" className="py-4">
              <span id="entry-type-label" className={labelClass}>
                Type
              </span>
              <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
                {ENTRY_TYPES.map((t) => (
                  <Pick key={t} active={entryType === t} onClick={() => setEntryType(t)}>
                    {t}
                  </Pick>
                ))}
              </div>
            </div>
            )}

            <div className="grid grid-cols-1 gap-6 py-4 sm:grid-cols-2 sm:gap-4">
              <div key={shakeKey} className={error ? 'animate-gentle-shake' : ''}>
                <label htmlFor="payment-amount-input" className={labelClass}>
                  Amount received
                </label>
                <input
                  id="payment-amount-input"
                  type="number"
                  inputMode="decimal"
                  step="0.01"
                  min="0"
                  placeholder="0.00"
                  value={amount}
                  aria-invalid={error ? true : undefined}
                  aria-describedby={error ? 'payment-error' : undefined}
                  onChange={(e) => {
                    setAmount(e.target.value);
                    if (error) setError('');
                  }}
                  className={`${inputClass(Boolean(error))} money`}
                />
                {error && (
                  <p id="payment-error" role="alert" className="mt-1 text-meta font-medium text-danger">
                    {error}
                  </p>
                )}
                {selectedBalance > 0 && entryType === 'Payment' && (
                  <button
                    type="button"
                    onClick={() => {
                      setAmount(String(selectedBalance));
                      setError('');
                    }}
                    className="-ml-2 min-h-11 rounded-control px-2 text-label font-medium text-accent underline-offset-4 hover:underline"
                  >
                    Fill ${selectedBalance.toLocaleString()}
                  </button>
                )}
              </div>

              <div>
                <label htmlFor="payment-date-input" className={labelClass}>
                  Date
                </label>
                <input
                  id="payment-date-input"
                  type="date"
                  max={today}
                  required
                  value={date}
                  onChange={(e) => setDate(e.target.value)}
                  className={inputClass()}
                />
              </div>
            </div>

            {(entryType === 'Payment' || entryType === 'Credit') && (
              <div role="group" aria-labelledby="payment-method-label" className="py-4">
                <span id="payment-method-label" className={labelClass}>
                  How did they pay?
                </span>
                <div className="grid grid-cols-3 gap-2">
                  {METHODS.map((m) => (
                    <Pick key={m} active={method === m} onClick={() => setMethod(m)}>
                      {m}
                    </Pick>
                  ))}
                </div>
              </div>
            )}

            <div className="pb-1 pt-4">
              <label htmlFor="payment-notes-input" className={labelClass}>
                Note for your records (optional)
              </label>
              <input
                id="payment-notes-input"
                type="text"
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                className={inputClass()}
              />
            </div>
          </div>

          <div className="grid grid-cols-2 gap-2 pb-2 pt-4">
            <button type="button" onClick={close} className={buttonClass('secondary')}>
              Cancel
            </button>
            <button type="submit" disabled={saving} className={buttonClass('primary')}>
              {saving ? 'Recording…' : 'Record a payment'}
            </button>
          </div>
        </form>
      )}
    </Sheet>
  );
};
