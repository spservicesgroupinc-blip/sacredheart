import React, {useMemo, useState} from 'react';
import {Calendar, CreditCard, FileText, Play, Search} from 'lucide-react';
import {
  LedgerEntryType,
  NoticeLogEntry,
  PMDatabase,
  RentEngineRunReport,
} from '../../types/pm';

interface OwnerLedgerViewProps {
  db: PMDatabase;
  lastEngineReport: RentEngineRunReport | null;
  onOpenLogPayment: (leaseId?: string) => void;
  onOpenGenerateNotice: (leaseId?: string) => void;
  onPreviewNotice: (notice: NoticeLogEntry) => void;
  onRunRentEngine: (dateIso: string) => void;
}

type TypeFilter = 'All' | LedgerEntryType;

export const OwnerLedgerView: React.FC<OwnerLedgerViewProps> = ({
  db,
  lastEngineReport,
  onOpenLogPayment,
  onOpenGenerateNotice,
  onPreviewNotice,
  onRunRentEngine,
}) => {
  const [typeFilter, setTypeFilter] = useState<TypeFilter>('All');
  const [search, setSearch] = useState('');
  const [engineDate, setEngineDate] = useState('2027-01-01');

  const leaseMap = useMemo(() => {
    const map = new Map<string, {tenantName: string; unitNumber: string}>();
    for (const l of db.leases) {
      const u = db.properties_units.find((item) => item.unit_id === l.unit_id);
      map.set(l.lease_id, {
        tenantName: l.tenant_name,
        unitNumber: u?.unit_number ?? l.unit_id,
      });
    }
    return map;
  }, [db.leases, db.properties_units]);

  const filteredLedger = useMemo(() => {
    const q = search.trim().toLowerCase();
    return db.rent_ledger
      .slice()
      .sort((a, b) => b.date.localeCompare(a.date) || b.entry_id.localeCompare(a.entry_id))
      .filter((row) => {
        if (typeFilter !== 'All' && row.type !== typeFilter) return false;
        if (!q) return true;
        const meta = leaseMap.get(row.lease_id);
        return [
          row.entry_id,
          row.date,
          row.type,
          row.payment_method,
          row.notes,
          meta?.tenantName ?? '',
          meta?.unitNumber ?? '',
        ]
          .join(' ')
          .toLowerCase()
          .includes(q);
      });
  }, [db.rent_ledger, typeFilter, search, leaseMap]);

  return (
    <div className="space-y-8">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <p className="text-sm text-slate-500 dark:text-slate-400">
            Append-Only Rent_Ledger & Notices_Log
          </p>
          <h1 className="mt-1 text-2xl sm:text-3xl font-bold tracking-tight text-slate-900 dark:text-slate-50">
            Ledger & Automated Notices
          </h1>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            onClick={() => onOpenLogPayment()}
            className="min-h-[44px] px-4 rounded-[10px] bg-[#0F766E] hover:bg-[#115E59] dark:bg-[#14B8A6] dark:hover:bg-[#0D9488] text-white dark:text-slate-950 text-sm font-semibold inline-flex items-center gap-2 whitespace-nowrap active:scale-[0.97] spring-transition"
          >
            <CreditCard className="w-4 h-4" />
            <span>Log Payment</span>
          </button>
          <button
            type="button"
            onClick={() => onOpenGenerateNotice()}
            className="min-h-[44px] px-4 rounded-[10px] border border-slate-200 dark:border-[#2B3952] bg-white dark:bg-[#1E293B] text-slate-800 dark:text-slate-100 hover:bg-slate-50 dark:hover:bg-slate-800 text-sm font-medium inline-flex items-center gap-2 whitespace-nowrap active:scale-[0.97] spring-transition"
          >
            <FileText className="w-4 h-4" />
            <span>Generate PDF Notice</span>
          </button>
        </div>
      </div>

      {/* Daily Automated Rent Engine Simulator */}
      <section className="rounded-2xl bg-white dark:bg-[#1E293B] border border-slate-200 dark:border-[#2B3952] p-5 sm:p-6 space-y-4">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div className="space-y-1">
            <h2 className="text-base font-semibold text-slate-900 dark:text-slate-50">
              Daily Automated Rent Engine
            </h2>
            <p className="text-sm text-slate-500 dark:text-slate-400">
              Runs daily at 8:00 AM in Apps Script: posts rent charges on the 1st, emails reminders
              3 days prior (28th), and applies late fees + overdue notices after the 5-day grace
              period.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5 shrink-0">
            <div className="relative">
              <Calendar className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="date"
                aria-label="Simulate rent engine date"
                value={engineDate}
                onChange={(e) => setEngineDate(e.target.value)}
                className="min-h-[44px] rounded-[10px] border border-slate-200 dark:border-[#2B3952] bg-slate-50 dark:bg-[#151E31] pl-9 pr-3 font-mono-num text-sm text-slate-900 dark:text-slate-100"
              />
            </div>
            <button
              type="button"
              onClick={() => onRunRentEngine(engineDate)}
              className="min-h-[44px] px-4 rounded-[10px] bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-950 text-sm font-semibold inline-flex items-center gap-2 whitespace-nowrap active:scale-[0.97] spring-transition"
            >
              <Play className="w-4 h-4" />
              <span>Run Trigger</span>
            </button>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500 dark:text-slate-400">
          <span>Quick dates:</span>
          {[
            ['2026-12-28', 'Dec 28 (Reminders)'],
            ['2027-01-01', 'Jan 1 (Post Rent)'],
            ['2027-01-06', 'Jan 6 (Late Fees)'],
          ].map(([iso, label]) => (
            <button
              key={iso}
              type="button"
              onClick={() => setEngineDate(iso)}
              className={`min-h-[34px] px-2.5 rounded-[8px] border spring-transition ${
                engineDate === iso
                  ? 'border-[#0F766E] dark:border-[#14B8A6] text-[#0F766E] dark:text-teal-300 bg-teal-50 dark:bg-teal-500/15 font-medium'
                  : 'border-slate-200 dark:border-[#2B3952] hover:bg-slate-50 dark:hover:bg-slate-800'
              }`}
            >
              {label}
            </button>
          ))}
        </div>

        {lastEngineReport && (
          <div
            role="status"
            aria-live="polite"
            className="pt-4 border-t border-slate-200 dark:border-[#2B3952] space-y-2"
          >
            <div className="flex flex-wrap items-center justify-between gap-2 text-xs font-medium text-slate-700 dark:text-slate-300">
              <span>Last Run: {lastEngineReport.runDate}</span>
              <span className="font-mono-num">
                {lastEngineReport.chargesCreated} charges · {lastEngineReport.remindersQueued}{' '}
                reminders · {lastEngineReport.lateFeesApplied} late fees
              </span>
            </div>
            <ul className="space-y-1 text-xs text-slate-600 dark:text-slate-400">
              {lastEngineReport.details.map((line, i) => (
                <li key={i}>{line}</li>
              ))}
            </ul>
          </div>
        )}
      </section>

      {/* Append-Only Rent Ledger Table */}
      <section className="space-y-4">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
          <div className="flex items-center gap-1 p-1 rounded-[10px] bg-slate-200/70 dark:bg-[#151E31] self-start overflow-x-auto max-w-full">
            {(['All', 'Payment', 'Charge', 'Late Fee', 'Credit'] as TypeFilter[]).map((t) => (
              <button
                key={t}
                type="button"
                onClick={() => setTypeFilter(t)}
                className={`min-h-[40px] px-3 rounded-[8px] text-xs font-medium whitespace-nowrap spring-transition ${
                  typeFilter === t
                    ? 'bg-white dark:bg-[#1E293B] text-slate-900 dark:text-slate-50 shadow-xs'
                    : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
                }`}
              >
                {t}
              </button>
            ))}
          </div>

          <div className="relative w-full md:w-72">
            <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
            <input
              type="search"
              aria-label="Search ledger entries"
              placeholder="Search tenant, method, notes..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className="w-full min-h-[44px] rounded-[10px] border border-slate-200 dark:border-[#2B3952] bg-white dark:bg-[#1E293B] pl-10 pr-3.5 text-sm text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-teal-500"
            />
          </div>
        </div>

        <div className="rounded-2xl bg-white dark:bg-[#1E293B] border border-slate-200 dark:border-[#2B3952] overflow-hidden">
          <div className="hidden sm:flex items-center justify-between px-6 py-3 border-b border-slate-200 dark:border-[#2B3952] text-xs font-medium text-slate-500 dark:text-slate-400">
            <span>Unit · Resident · Description</span>
            <span>Date & Amount</span>
          </div>

          {filteredLedger.length === 0 ? (
            <div className="px-6 py-10 text-center text-sm text-slate-500 dark:text-slate-400">
              No ledger entries match your search.
            </div>
          ) : (
            <ul className="divide-y divide-slate-200 dark:divide-[#2B3952]">
              {filteredLedger.map((entry) => {
                const meta = leaseMap.get(entry.lease_id);
                const isCredit = entry.type === 'Payment' || entry.type === 'Credit';
                return (
                  <li
                    key={entry.entry_id}
                    className="px-5 sm:px-6 py-3.5 flex items-center justify-between gap-4"
                  >
                    <div className="min-w-0">
                      <p className="text-sm font-semibold text-slate-900 dark:text-slate-100 truncate">
                        Unit {meta?.unitNumber ?? '—'} · {meta?.tenantName ?? entry.lease_id}
                      </p>
                      <p className="text-xs text-slate-500 dark:text-slate-400 truncate mt-0.5">
                        {entry.type} · {entry.payment_method} · {entry.notes}
                      </p>
                    </div>
                    <div className="text-right shrink-0">
                      <p
                        className={`font-mono-num text-sm font-bold ${
                          isCredit
                            ? 'text-emerald-600 dark:text-emerald-400'
                            : entry.type === 'Late Fee'
                              ? 'text-red-600 dark:text-red-400'
                              : 'text-slate-900 dark:text-slate-100'
                        }`}
                      >
                        {isCredit ? '-' : '+'}$
                        {entry.amount.toLocaleString('en-US', {minimumFractionDigits: 2})}
                      </p>
                      <p className="font-mono-num text-xs text-slate-500 dark:text-slate-400">
                        {entry.date}
                      </p>
                    </div>
                  </li>
                );
              })}
            </ul>
          )}
        </div>
      </section>

      {/* Notices Log */}
      <section className="space-y-3">
        <div className="flex items-center justify-between">
          <h2 className="text-lg font-semibold text-slate-900 dark:text-slate-50">
            Notices Log ({db.notices_log.length})
          </h2>
          <button
            type="button"
            onClick={() => onOpenGenerateNotice()}
            className="text-sm font-medium text-[#0F766E] dark:text-[#2DD4BF] hover:underline"
          >
            New Notice
          </button>
        </div>

        <div className="rounded-2xl bg-white dark:bg-[#1E293B] border border-slate-200 dark:border-[#2B3952] overflow-hidden">
          <ul className="divide-y divide-slate-200 dark:divide-[#2B3952]">
            {db.notices_log
              .slice()
              .reverse()
              .map((notice) => {
                const meta = leaseMap.get(notice.lease_id);
                return (
                  <li
                    key={notice.notice_id}
                    className="px-5 sm:px-6 py-3.5 flex items-center justify-between gap-4"
                  >
                    <div className="min-w-0">
                      <p className="text-sm font-semibold text-slate-900 dark:text-slate-100 truncate">
                        {notice.notice_type} — Unit {meta?.unitNumber ?? '—'}{' '}
                        {meta?.tenantName ?? notice.lease_id}
                      </p>
                      <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                        {notice.date_sent} · {notice.delivery_method} · {notice.status}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => onPreviewNotice(notice)}
                      className="min-h-[44px] px-3.5 rounded-[10px] border border-slate-200 dark:border-[#2B3952] text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 whitespace-nowrap shrink-0 active:scale-[0.97] spring-transition"
                    >
                      View PDF
                    </button>
                  </li>
                );
              })}
          </ul>
        </div>
      </section>
    </div>
  );
};
