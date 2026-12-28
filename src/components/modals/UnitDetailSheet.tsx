import React, {useState} from 'react';
import {
  Check,
  Copy,
  CreditCard,
  ExternalLink,
  FileText,
  ShieldAlert,
  ShieldCheck,
  Wrench,
  X,
} from 'lucide-react';
import {Lease, PropertyUnit, RentLedgerEntry} from '../../types/pm';
import {calculateLeaseBalance} from '../../lib/pmEngine';
import {SwipeToConfirm} from '../SwipeToConfirm';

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
    <div
      className="fixed inset-0 z-50 flex items-end lg:items-stretch lg:justify-end bg-slate-950/60"
      role="dialog"
      aria-modal="true"
      aria-labelledby="unit-detail-title"
    >
      <div className="w-full lg:max-w-xl rounded-t-3xl lg:rounded-none lg:rounded-l-2xl bg-white dark:bg-[#1E293B] border-t lg:border-t-0 lg:border-l border-slate-200 dark:border-[#2B3952] animate-sheet-up lg:animate-drawer-in max-h-[92vh] lg:max-h-screen flex flex-col">
        <div className="w-10 h-1.5 rounded-full bg-slate-300 dark:bg-slate-600 mx-auto mt-3 lg:hidden" />

        <div className="flex items-start justify-between gap-4 px-6 py-5 border-b border-slate-200 dark:border-[#2B3952]">
          <div>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              {unit.property_name} · {unit.unit_id} · {unit.status}
            </p>
            <h2
              id="unit-detail-title"
              className="mt-0.5 text-xl font-bold tracking-tight text-slate-900 dark:text-slate-50"
            >
              Unit {unit.unit_number}
              {lease ? ` — ${lease.tenant_name}` : ' — Vacant'}
            </h2>
            <p className="text-sm text-slate-500 dark:text-slate-400 mt-0.5">{unit.address}</p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close unit details"
            className="min-w-[44px] min-h-[44px] -mr-2 -mt-1 flex items-center justify-center rounded-[10px] text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-slate-800 spring-transition"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-6 overflow-y-auto space-y-6 flex-1">
          {/* Receipt Rule Live Balance Header */}
          <div className="flex items-baseline justify-between pb-5 border-b border-slate-200 dark:border-[#2B3952]">
            <div>
              <span className="text-sm text-slate-500 dark:text-slate-400 block">
                {lease ? 'Live Ledger Balance' : 'Market Monthly Rent'}
              </span>
              {lease && (
                <span className="text-xs text-slate-500 dark:text-slate-400">
                  Rent ${lease.rent_amount.toLocaleString()}/mo · Due day {lease.due_day} · Ends{' '}
                  {lease.end_date}
                </span>
              )}
            </div>
            <div className="text-right">
              <span
                className={`text-3xl font-bold font-mono-num ${
                  lease && balance > 0
                    ? 'text-red-600 dark:text-red-400'
                    : 'text-slate-900 dark:text-slate-50'
                }`}
              >
                $
                {(lease ? balance : unit.monthly_rent).toLocaleString('en-US', {
                  minimumFractionDigits: 2,
                })}
              </span>
            </div>
          </div>

          {lease && (
            <>
              {/* Symmetrical Quick Actions */}
              <div className="grid grid-cols-2 gap-3">
                <button
                  type="button"
                  onClick={() => onOpenLogPayment(lease.lease_id)}
                  className="min-h-[48px] px-4 rounded-[10px] bg-[#0F766E] hover:bg-[#115E59] dark:bg-[#14B8A6] dark:hover:bg-[#0D9488] text-white dark:text-slate-950 text-sm font-semibold inline-flex items-center justify-center gap-2 active:scale-[0.97] spring-transition"
                >
                  <CreditCard className="w-4 h-4" />
                  <span>Log Payment</span>
                </button>
                <button
                  type="button"
                  onClick={() => onOpenGenerateNotice(lease.lease_id)}
                  className="min-h-[48px] px-4 rounded-[10px] border border-slate-200 dark:border-[#2B3952] text-sm font-semibold text-slate-800 dark:text-slate-100 hover:bg-slate-50 dark:hover:bg-slate-800 inline-flex items-center justify-center gap-2 active:scale-[0.97] spring-transition"
                >
                  <FileText className="w-4 h-4" />
                  <span>PDF Notice</span>
                </button>
              </div>

              {/* Passwordless Magic Link */}
              <section className="space-y-2.5 pt-2 border-t border-slate-200 dark:border-[#2B3952]">
                <div className="flex items-center justify-between">
                  <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                    Passwordless Tenant Portal Link
                  </h3>
                  <span className="font-mono-num text-xs text-slate-500 dark:text-slate-400">
                    {lease.tenant_token}
                  </span>
                </div>
                <div className="flex items-center gap-2">
                  <input
                    type="text"
                    readOnly
                    aria-label="Tenant portal magic link"
                    value={magicLink}
                    className="flex-1 min-h-[44px] rounded-[10px] border border-slate-200 dark:border-[#2B3952] bg-slate-50 dark:bg-[#151E31] px-3 font-mono-num text-xs text-slate-600 dark:text-slate-300 truncate"
                  />
                  <button
                    type="button"
                    onClick={handleCopyLink}
                    aria-label="Copy tenant portal link"
                    className="min-h-[44px] min-w-[44px] px-3 rounded-[10px] border border-slate-200 dark:border-[#2B3952] text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 inline-flex items-center justify-center gap-1.5 text-xs font-medium active:scale-[0.97] spring-transition"
                  >
                    {copiedLink ? <Check className="w-4 h-4 text-emerald-600" /> : <Copy className="w-4 h-4" />}
                    <span>{copiedLink ? 'Copied' : 'Copy'}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      onClose();
                      onOpenTenantPortal(lease.tenant_token);
                    }}
                    className="min-h-[44px] px-3.5 rounded-[10px] bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-950 text-xs font-semibold inline-flex items-center gap-1.5 whitespace-nowrap active:scale-[0.97] spring-transition"
                  >
                    <ExternalLink className="w-3.5 h-3.5" />
                    <span>Open Portal</span>
                  </button>
                </div>
              </section>

              {/* Block Online Payments Kill Switch */}
              <section className="space-y-3 pt-4 border-t border-slate-200 dark:border-[#2B3952]">
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100 flex items-center gap-2">
                      {lease.block_online_payments ? (
                        <ShieldAlert className="w-4 h-4 text-red-600 dark:text-red-400" />
                      ) : (
                        <ShieldCheck className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
                      )}
                      <span>Online Payments Kill Switch</span>
                    </h3>
                    <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
                      {lease.block_online_payments
                        ? 'Online payments are currently BLOCKED for this tenant (protects statutory Pay or Quit / eviction proceedings from accidental partial payments).'
                        : 'Online payments are active. Enable the kill switch during formal eviction or Pay or Quit proceedings to block partial payments.'}
                    </p>
                  </div>
                </div>

                {lease.block_online_payments ? (
                  <button
                    type="button"
                    onClick={() => onToggleBlockPayments(lease.lease_id, false)}
                    className="w-full min-h-[46px] rounded-[10px] border border-emerald-300 dark:border-emerald-700 bg-emerald-50 dark:bg-emerald-950/30 text-emerald-800 dark:text-emerald-300 text-sm font-semibold hover:bg-emerald-100 dark:hover:bg-emerald-950/50 active:scale-[0.98] spring-transition"
                  >
                    Restore Online Payments
                  </button>
                ) : (
                  <SwipeToConfirm
                    label="Swipe to Block Online Payments"
                    confirmedLabel="Online Payments Blocked"
                    variant="destructive"
                    onConfirm={() => onToggleBlockPayments(lease.lease_id, true)}
                  />
                )}
              </section>

              {/* Recent Unit Ledger (Receipt Rule) */}
              <section className="space-y-2.5 pt-4 border-t border-slate-200 dark:border-[#2B3952]">
                <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                  Recent Ledger Activity
                </h3>
                <div className="divide-y divide-slate-100 dark:divide-slate-800">
                  {unitLedger.slice(0, 6).map((row) => {
                    const isCredit = row.type === 'Payment' || row.type === 'Credit';
                    return (
                      <div key={row.entry_id} className="py-3 flex items-center justify-between gap-4">
                        <div className="min-w-0">
                          <p className="text-sm font-medium text-slate-900 dark:text-slate-100 truncate">
                            {row.type} · {row.payment_method}
                          </p>
                          <p className="text-xs text-slate-500 dark:text-slate-400 truncate">
                            {row.date} · {row.notes}
                          </p>
                        </div>
                        <span
                          className={`font-mono-num text-sm font-semibold shrink-0 ${
                            isCredit
                              ? 'text-emerald-600 dark:text-emerald-400'
                              : 'text-slate-900 dark:text-slate-100'
                          }`}
                        >
                          {isCredit ? '-' : '+'}$
                          {row.amount.toLocaleString('en-US', {minimumFractionDigits: 2})}
                        </span>
                      </div>
                    );
                  })}
                </div>
              </section>
            </>
          )}

          {/* Unit Shutoff & Property Notes */}
          <section className="space-y-3 pt-4 border-t border-slate-200 dark:border-[#2B3952]">
            <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100 flex items-center gap-2">
              <Wrench className="w-4 h-4 text-slate-500" />
              <span>Property & AI Triage Context</span>
            </h3>
            <dl className="space-y-2.5 text-sm">
              <div>
                <dt className="text-xs font-medium text-slate-500 dark:text-slate-400">
                  Shutoff Valve Location
                </dt>
                <dd className="text-slate-800 dark:text-slate-200 mt-0.5">
                  {unit.shutoff_valve_location}
                </dd>
              </div>
              <div>
                <dt className="text-xs font-medium text-slate-500 dark:text-slate-400">
                  Utilities & Trash
                </dt>
                <dd className="text-slate-800 dark:text-slate-200 mt-0.5">{unit.utility_notes}</dd>
              </div>
              <div>
                <dt className="text-xs font-medium text-slate-500 dark:text-slate-400">
                  Appliances & HVAC
                </dt>
                <dd className="text-slate-800 dark:text-slate-200 mt-0.5">{unit.appliance_notes}</dd>
              </div>
              {lease && (
                <div>
                  <dt className="text-xs font-medium text-slate-500 dark:text-slate-400">
                    Lease Summary (Injected into AI Chat)
                  </dt>
                  <dd className="text-slate-700 dark:text-slate-300 text-xs leading-relaxed mt-0.5">
                    {lease.lease_summary_text}
                  </dd>
                </div>
              )}
            </dl>
          </section>
        </div>
      </div>
    </div>
  );
};
