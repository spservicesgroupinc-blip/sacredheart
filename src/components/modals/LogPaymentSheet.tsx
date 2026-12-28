import React, {useMemo, useState} from 'react';
import {Check, DollarSign, X} from 'lucide-react';
import {Lease, LedgerEntryType, PaymentMethod, PropertyUnit, RentLedgerEntry} from '../../types/pm';
import {calculateLeaseBalance} from '../../lib/pmEngine';

interface LogPaymentSheetProps {
  units: PropertyUnit[];
  leases: Lease[];
  ledger: RentLedgerEntry[];
  initialLeaseId?: string;
  onClose: () => void;
  onSave: (entry: Omit<RentLedgerEntry, 'entry_id'>) => void;
}

const METHODS: PaymentMethod[] = ['Zelle', 'Cash', 'Check', 'Online'];
const ENTRY_TYPES: LedgerEntryType[] = ['Payment', 'Credit', 'Charge', 'Late Fee'];

export const LogPaymentSheet: React.FC<LogPaymentSheetProps> = ({
  units,
  leases,
  ledger,
  initialLeaseId,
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
  const [method, setMethod] = useState<PaymentMethod>('Zelle');
  const [date, setDate] = useState('2026-12-28');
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
    if (bal > 0 && entryType === 'Payment') {
      setAmount(String(bal));
    }
    setError('');
  };

  const handleSubmit = (e: React.FormEvent) => {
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

    onSave({
      lease_id: leaseId,
      date,
      type: entryType,
      amount: Math.round(numeric * 100) / 100,
      payment_method: entryType === 'Charge' || entryType === 'Late Fee' ? 'System' : method,
      notes: notes.trim() || `${method} ${entryType.toLowerCase()} logged by owner`,
      receipt_url: entryType === 'Payment' ? `#rcpt-${Date.now()}` : '',
    });
    onClose();
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-slate-950/60 sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="log-payment-title"
    >
      <div className="w-full sm:max-w-lg rounded-t-3xl sm:rounded-2xl bg-white dark:bg-[#1E293B] border-t sm:border border-slate-200 dark:border-[#2B3952] animate-sheet-up max-h-[92vh] flex flex-col">
        <div className="w-10 h-1.5 rounded-full bg-slate-300 dark:bg-slate-600 mx-auto mt-3 sm:hidden" />

        <div className="flex items-center justify-between px-6 py-4 border-b border-slate-200 dark:border-[#2B3952]">
          <div>
            <h2
              id="log-payment-title"
              className="text-lg font-semibold text-slate-900 dark:text-slate-50"
            >
              Log Ledger Entry
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Appends directly to Rent_Ledger
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close payment sheet"
            className="min-w-[44px] min-h-[44px] -mr-2 flex items-center justify-center rounded-[10px] text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-slate-800 spring-transition"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-6 space-y-5 overflow-y-auto">
          <div>
            <label
              htmlFor="payment-lease-select"
              className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1.5"
            >
              Unit & Tenant
            </label>
            <select
              id="payment-lease-select"
              value={leaseId}
              onChange={(e) => handleLeaseChange(e.target.value)}
              className="w-full min-h-[46px] rounded-[10px] border border-slate-200 dark:border-[#2B3952] bg-slate-50 dark:bg-[#151E31] px-3.5 text-sm text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-teal-500"
            >
              {leases.map((lease) => {
                const unit = units.find((u) => u.unit_id === lease.unit_id);
                const bal = calculateLeaseBalance(lease.lease_id, ledger);
                return (
                  <option key={lease.lease_id} value={lease.lease_id}>
                    Unit {unit?.unit_number ?? lease.unit_id} — {lease.tenant_name} (Bal: $
                    {bal.toLocaleString()})
                  </option>
                );
              })}
            </select>
            <div className="mt-2 flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
              <span>Current Balance Due</span>
              <span
                className={`font-mono-num font-semibold ${
                  selectedBalance > 0
                    ? 'text-red-600 dark:text-red-400'
                    : 'text-emerald-600 dark:text-emerald-400'
                }`}
              >
                ${selectedBalance.toLocaleString('en-US', {minimumFractionDigits: 2})}
              </span>
            </div>
          </div>

          <div>
            <span className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1.5">
              Entry Type
            </span>
            <div className="grid grid-cols-4 gap-1.5 p-1 rounded-[10px] bg-slate-100 dark:bg-[#151E31]">
              {ENTRY_TYPES.map((t) => (
                <button
                  key={t}
                  type="button"
                  onClick={() => setEntryType(t)}
                  className={`min-h-[40px] rounded-[8px] text-xs font-medium whitespace-nowrap spring-transition ${
                    entryType === t
                      ? 'bg-white dark:bg-[#1E293B] text-slate-900 dark:text-slate-50 shadow-xs'
                      : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100'
                  }`}
                >
                  {t}
                </button>
              ))}
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div key={shakeKey} className={error ? 'animate-gentle-shake' : ''}>
              <div className="flex items-center justify-between mb-1.5">
                <label
                  htmlFor="payment-amount-input"
                  className="text-sm font-medium text-slate-700 dark:text-slate-300"
                >
                  Amount (USD)
                </label>
                {selectedBalance > 0 && entryType === 'Payment' && (
                  <button
                    type="button"
                    onClick={() => {
                      setAmount(String(selectedBalance));
                      setError('');
                    }}
                    className="text-xs font-medium text-teal-700 dark:text-teal-300 hover:underline"
                  >
                    Fill ${selectedBalance.toLocaleString()}
                  </button>
                )}
              </div>
              <div className="relative">
                <DollarSign className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                <input
                  id="payment-amount-input"
                  type="number"
                  step="0.01"
                  min="0"
                  placeholder="0.00"
                  value={amount}
                  onChange={(e) => {
                    setAmount(e.target.value);
                    if (error) setError('');
                  }}
                  className={`w-full min-h-[46px] rounded-[10px] border bg-slate-50 dark:bg-[#151E31] pl-9 pr-3.5 font-mono-num text-sm text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 ${
                    error
                      ? 'border-red-500 focus:ring-red-500'
                      : 'border-slate-200 dark:border-[#2B3952] focus:ring-teal-500'
                  }`}
                />
              </div>
              {error && (
                <p role="alert" className="mt-1.5 text-xs font-medium text-red-600 dark:text-red-400">
                  {error}
                </p>
              )}
            </div>

            <div>
              <label
                htmlFor="payment-date-input"
                className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1.5"
              >
                Date
              </label>
              <input
                id="payment-date-input"
                type="date"
                value={date}
                onChange={(e) => setDate(e.target.value)}
                className="w-full min-h-[46px] rounded-[10px] border border-slate-200 dark:border-[#2B3952] bg-slate-50 dark:bg-[#151E31] px-3.5 font-mono-num text-sm text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-teal-500"
              />
            </div>
          </div>

          {(entryType === 'Payment' || entryType === 'Credit') && (
            <div>
              <span className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                Payment Method
              </span>
              <div className="grid grid-cols-4 gap-2">
                {METHODS.map((m) => (
                  <button
                    key={m}
                    type="button"
                    onClick={() => setMethod(m)}
                    className={`min-h-[44px] rounded-[10px] border text-sm font-medium spring-transition active:scale-[0.97] ${
                      method === m
                        ? 'border-[#0F766E] dark:border-[#14B8A6] bg-teal-50 dark:bg-teal-500/15 text-[#0F766E] dark:text-teal-300'
                        : 'border-slate-200 dark:border-[#2B3952] bg-white dark:bg-[#151E31] text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800'
                    }`}
                  >
                    {m}
                  </button>
                ))}
              </div>
            </div>
          )}

          <div>
            <label
              htmlFor="payment-notes-input"
              className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1.5"
            >
              Notes (Optional)
            </label>
            <input
              id="payment-notes-input"
              type="text"
              placeholder="e.g., Check #451 or Zelle confirmation ref"
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              className="w-full min-h-[46px] rounded-[10px] border border-slate-200 dark:border-[#2B3952] bg-slate-50 dark:bg-[#151E31] px-3.5 text-sm text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-teal-500"
            />
          </div>

          <div className="grid grid-cols-2 gap-3 pt-2">
            <button
              type="button"
              onClick={onClose}
              className="min-h-[48px] rounded-[10px] border border-slate-200 dark:border-[#2B3952] text-sm font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 active:scale-[0.97] spring-transition"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="min-h-[48px] rounded-[10px] bg-[#0F766E] hover:bg-[#115E59] dark:bg-[#14B8A6] dark:hover:bg-[#0D9488] text-white dark:text-slate-950 text-sm font-semibold flex items-center justify-center gap-2 active:scale-[0.97] spring-transition"
            >
              <Check className="w-4 h-4" />
              <span>Save to Ledger</span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
