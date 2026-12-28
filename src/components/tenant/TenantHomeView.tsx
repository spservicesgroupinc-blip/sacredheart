import React, {useState} from 'react';
import {
  CheckCircle2,
  CreditCard,
  FileText,
  Info,
  MessageSquare,
  ShieldAlert,
  Wrench,
} from 'lucide-react';
import {Lease, PropertyUnit, RentLedgerEntry} from '../../types/pm';
import {calculateLeaseBalance} from '../../lib/pmEngine';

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
    <div className="space-y-6">
      {/* Greeting Header */}
      <div>
        <p className="text-sm text-slate-500 dark:text-slate-400">
          {unit.property_name} · Unit {unit.unit_number}
        </p>
        <h1 className="mt-1 text-2xl sm:text-3xl font-bold tracking-tight text-slate-900 dark:text-slate-50">
          Welcome home, {lease.tenant_name.split(' ')[0]}
        </h1>
      </div>

      {/* Live Balance Card (Receipt Rule) */}
      <section className="rounded-2xl bg-white dark:bg-[#1E293B] border border-slate-200 dark:border-[#2B3952] p-6 space-y-5">
        <div className="flex flex-wrap items-baseline justify-between gap-4">
          <div>
            <p className="text-sm text-slate-500 dark:text-slate-400">Current Balance Due</p>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              Monthly rent ${lease.rent_amount.toLocaleString()} · Due on the {lease.due_day}st
            </p>
          </div>
          <p
            className={`text-3xl sm:text-4xl font-bold font-mono-num ${
              balance > 0
                ? 'text-red-600 dark:text-red-400'
                : 'text-emerald-600 dark:text-emerald-400'
            }`}
          >
            ${Math.max(0, balance).toLocaleString('en-US', {minimumFractionDigits: 2})}
          </p>
        </div>

        {/* Owner Kill Switch Enforcement */}
        {lease.block_online_payments ? (
          <div
            role="alert"
            className="rounded-xl border border-red-200 dark:border-red-900/70 bg-red-50 dark:bg-red-950/40 p-4 flex items-start gap-3"
          >
            <ShieldAlert className="w-5 h-5 text-red-600 dark:text-red-400 shrink-0 mt-0.5" />
            <div className="text-sm">
              <p className="font-semibold text-red-800 dark:text-red-300">
                Online payments are currently paused for your unit
              </p>
              <p className="text-red-700 dark:text-red-300/90 mt-0.5">
                Please contact property management directly regarding payment arrangements or formal
                account notices.
              </p>
            </div>
          </div>
        ) : balance > 0 ? (
          <button
            type="button"
            disabled={paying}
            onClick={handleOnlinePay}
            className="w-full min-h-[50px] rounded-[10px] bg-[#0F766E] hover:bg-[#115E59] dark:bg-[#14B8A6] dark:hover:bg-[#0D9488] text-white dark:text-slate-950 text-sm font-semibold inline-flex items-center justify-center gap-2 active:scale-[0.98] spring-transition disabled:opacity-60"
          >
            <CreditCard className="w-4 h-4" />
            <span>
              {paying
                ? 'Processing ACH Payment...'
                : `Pay $${balance.toLocaleString('en-US', {minimumFractionDigits: 2})} Now`}
            </span>
          </button>
        ) : (
          <div className="flex items-center gap-2 text-sm font-medium text-emerald-700 dark:text-emerald-400">
            <CheckCircle2 className="w-4 h-4 shrink-0" />
            <span>
              {paidConfirmation
                ? 'Payment received and posted to your ledger.'
                : 'Your account is paid in full. Thank you!'}
            </span>
          </div>
        )}
      </section>

      {/* Primary Resident Actions */}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
        <button
          type="button"
          onClick={onGoToAIChat}
          className="rounded-2xl bg-white dark:bg-[#1E293B] border border-slate-200 dark:border-[#2B3952] p-5 text-left hover:border-[#0F766E] dark:hover:border-[#2DD4BF] active:scale-[0.98] spring-transition"
        >
          <MessageSquare className="w-5 h-5 text-[#0F766E] dark:text-[#2DD4BF]" />
          <h2 className="mt-3 text-base font-semibold text-slate-900 dark:text-slate-50">
            AI Maintenance & Lease Assistant
          </h2>
          <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
            Snap a photo of a leak or ask questions about pets, trash, and your lease.
          </p>
        </button>

        <button
          type="button"
          onClick={onGoToForms}
          className="rounded-2xl bg-white dark:bg-[#1E293B] border border-slate-200 dark:border-[#2B3952] p-5 text-left hover:border-[#0F766E] dark:hover:border-[#2DD4BF] active:scale-[0.98] spring-transition"
        >
          <FileText className="w-5 h-5 text-[#0F766E] dark:text-[#2DD4BF]" />
          <h2 className="mt-3 text-base font-semibold text-slate-900 dark:text-slate-50">
            Move-In Checklist & Notice Forms
          </h2>
          <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
            Upload room inspection photos or submit a 30-day Notice to Vacate.
          </p>
        </button>
      </div>

      {/* Lease & Unit Essentials */}
      <section className="rounded-2xl bg-white dark:bg-[#1E293B] border border-slate-200 dark:border-[#2B3952] p-5 sm:p-6 space-y-4">
        <div className="flex items-center justify-between">
          <h2 className="text-base font-semibold text-slate-900 dark:text-slate-50 flex items-center gap-2">
            <Info className="w-4 h-4 text-slate-500" />
            <span>Lease & Unit Information</span>
          </h2>
          <button
            type="button"
            onClick={() => setShowLeaseModal(true)}
            className="text-sm font-medium text-[#0F766E] dark:text-[#2DD4BF] hover:underline"
          >
            View Lease Summary
          </button>
        </div>

        <dl className="divide-y divide-slate-100 dark:divide-slate-800 text-sm">
          <div className="py-2.5 flex items-center justify-between gap-4">
            <dt className="text-slate-500 dark:text-slate-400">Lease Term</dt>
            <dd className="font-mono-num font-medium text-slate-900 dark:text-slate-100">
              {lease.start_date} to {lease.end_date}
            </dd>
          </div>
          <div className="py-2.5 flex items-center justify-between gap-4">
            <dt className="text-slate-500 dark:text-slate-400">Security Deposit</dt>
            <dd className="font-mono-num font-medium text-slate-900 dark:text-slate-100">
              ${lease.security_deposit.toLocaleString()}
            </dd>
          </div>
          <div className="py-2.5">
            <dt className="text-slate-500 dark:text-slate-400 flex items-center gap-1.5">
              <Wrench className="w-3.5 h-3.5" />
              Emergency Water Shutoff Valve
            </dt>
            <dd className="mt-1 text-slate-800 dark:text-slate-200">
              {unit.shutoff_valve_location}
            </dd>
          </div>
          <div className="py-2.5">
            <dt className="text-slate-500 dark:text-slate-400">Utilities & Trash</dt>
            <dd className="mt-1 text-slate-800 dark:text-slate-200">{unit.utility_notes}</dd>
          </div>
        </dl>
      </section>

      {/* Recent Payment History */}
      <section className="rounded-2xl bg-white dark:bg-[#1E293B] border border-slate-200 dark:border-[#2B3952] overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-200 dark:border-[#2B3952]">
          <h2 className="text-base font-semibold text-slate-900 dark:text-slate-50">
            Payment & Ledger History
          </h2>
        </div>
        <ul className="divide-y divide-slate-200 dark:divide-[#2B3952]">
          {unitLedger.map((row) => {
            const isCredit = row.type === 'Payment' || row.type === 'Credit';
            return (
              <li
                key={row.entry_id}
                className="px-5 py-3.5 flex items-center justify-between gap-4"
              >
                <div className="min-w-0">
                  <p className="text-sm font-medium text-slate-900 dark:text-slate-100 truncate">
                    {row.type} · {row.payment_method}
                  </p>
                  <p className="text-xs text-slate-500 dark:text-slate-400 truncate">
                    {row.date} · {row.notes}
                  </p>
                </div>
                <span
                  className={`font-mono-num text-sm font-bold shrink-0 ${
                    isCredit
                      ? 'text-emerald-600 dark:text-emerald-400'
                      : 'text-slate-900 dark:text-slate-100'
                  }`}
                >
                  {isCredit ? '-' : '+'}$
                  {row.amount.toLocaleString('en-US', {minimumFractionDigits: 2})}
                </span>
              </li>
            );
          })}
        </ul>
      </section>

      {showLeaseModal && (
        <div
          className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-slate-950/55 backdrop-blur-xs sm:p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="lease-summary-title"
        >
          <div className="w-full sm:max-w-lg rounded-t-3xl sm:rounded-2xl bg-white dark:bg-[#1E293B] border-t sm:border border-slate-200 dark:border-[#2B3952] p-6 space-y-4 animate-sheet-up">
            <h3
              id="lease-summary-title"
              className="text-lg font-semibold text-slate-900 dark:text-slate-50"
            >
              Signed Lease Summary — Unit {unit.unit_number}
            </h3>
            <p className="text-xs font-mono-num text-slate-500 dark:text-slate-400">
              Lease ID: {lease.lease_id} · {lease.start_date} to {lease.end_date}
            </p>
            <p className="text-sm leading-relaxed text-slate-700 dark:text-slate-300">
              {lease.lease_summary_text}
            </p>
            <button
              type="button"
              onClick={() => setShowLeaseModal(false)}
              className="w-full min-h-[46px] rounded-[10px] bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-950 text-sm font-semibold"
            >
              Close
            </button>
          </div>
        </div>
      )}
    </div>
  );
};
