import React, {useMemo, useState} from 'react';
import {CreditCard, FileText, Play, Search} from 'lucide-react';
import {
  LedgerEntryType,
  NoticeLogEntry,
  PMDatabase,
  RentEngineRunReport,
} from '../../types/pm';
import {buttonClass, inputClass, labelClass, Page, Pick, PickRow} from '../ui/controls';
import {day, money, month} from '../ui/format';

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

  const months: {label: string; rows: typeof filteredLedger}[] = [];
  for (const row of filteredLedger) {
    const label = month(row.date);
    const last = months[months.length - 1];
    if (last?.label === label) last.rows.push(row);
    else months.push({label, rows: [row]});
  }

  return (
    <Page
      title="Ledger & Automated Notices"
      subtitle="Every charge, payment, fee and credit"
      tools={
        <button
          type="button"
          onClick={() => onOpenGenerateNotice()}
          className={buttonClass('secondary')}
        >
          <FileText className="size-5" aria-hidden="true" />
          Generate PDF Notice
        </button>
      }
      action={
        <button type="button" onClick={() => onOpenLogPayment()} className={buttonClass('primary')}>
          <CreditCard className="size-5" aria-hidden="true" />
          Log Payment
        </button>
      }
    >
      {lastEngineReport && (
        <div
          role="status"
          aria-live="polite"
          className="mb-8 rounded-control border border-hairline bg-surface p-4"
        >
          <p className="text-copy font-semibold text-heading">
            Last Run: {day(lastEngineReport.runDate)}
          </p>
          <p className="money mt-1 text-label text-body">
            {lastEngineReport.chargesCreated} charges, {lastEngineReport.remindersQueued} reminders,{' '}
            {lastEngineReport.lateFeesApplied} late fees
          </p>
          <ul className="mt-2 space-y-1 text-meta text-subtext">
            {lastEngineReport.details.map((line, i) => (
              <li key={i}>{line}</li>
            ))}
          </ul>
        </div>
      )}

      <div className="grid grid-cols-[minmax(0,1fr)] gap-10 pb-8 xl:grid-cols-[minmax(0,1fr)_20rem]">
        <section aria-label="Rent ledger" className="min-w-0">
          <div className="flex flex-col gap-3">
            <PickRow label="Show entry types">
              {(['All', 'Payment', 'Charge', 'Late Fee', 'Credit'] as TypeFilter[]).map((t) => (
                <Pick key={t} active={typeFilter === t} onClick={() => setTypeFilter(t)}>
                  {t}
                </Pick>
              ))}
            </PickRow>
            <div className="relative">
              <Search
                className="pointer-events-none absolute top-1/2 left-3 size-5 -translate-y-1/2 text-subtext"
                aria-hidden="true"
              />
              <input
                type="search"
                aria-label="Search ledger entries"
                placeholder="Search tenant, method, notes"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                className={`${inputClass()} pl-10`}
              />
            </div>
          </div>

          {filteredLedger.length === 0 ? (
            <div role="status" className="mt-6 border-t border-hairline py-8">
              <span className="text-label text-subtext">No ledger entries match your search.</span>
            </div>
          ) : (
            months.map((group) => (
              <div key={group.label} className="mt-6">
                <h2 className="mb-2 text-section">{group.label}</h2>
                <ul className="border-t border-hairline">
                  {group.rows.map((entry) => {
                    const meta = leaseMap.get(entry.lease_id);
                    const isCredit = entry.type === 'Payment' || entry.type === 'Credit';
                    return (
                      <li
                        key={entry.entry_id}
                        className="flex items-start justify-between gap-4 border-b border-hairline py-3"
                      >
                        <div className="min-w-0">
                          <p className="text-label font-semibold text-heading">
                            {meta?.tenantName ?? entry.lease_id}
                            {meta && (
                              <span className="font-normal text-body">, Unit {meta.unitNumber}</span>
                            )}
                          </p>
                          <p className="text-meta text-body">
                            {entry.type}, {entry.payment_method}
                          </p>
                          <p className="text-meta text-subtext">{entry.notes}</p>
                        </div>
                        <div className="shrink-0 text-right">
                          <p
                            className={`money text-label font-semibold ${
                              isCredit
                                ? 'text-success'
                                : entry.type === 'Late Fee'
                                  ? 'text-danger'
                                  : 'text-heading'
                            }`}
                          >
                            {isCredit ? '−' : '+'}
                            {money(entry.amount)}
                          </p>
                          <p className="money text-meta text-subtext">{day(entry.date)}</p>
                        </div>
                      </li>
                    );
                  })}
                </ul>
              </div>
            ))
          )}
        </section>

        <aside aria-label="Rent engine and notices" className="min-w-0 space-y-10">
          <section>
            <h2 className="text-section">Daily Automated Rent Engine</h2>
            <p className="mt-2 text-label text-subtext">
              Posts rent on the 1st, queues reminders on the 28th, and applies late fees after the
              5-day grace period. It runs daily at 8:00 AM once your Apps Script is set up.
            </p>

            <label htmlFor="rent-engine-date" className={`${labelClass} mt-4`}>
              Date to run
            </label>
            <input
              id="rent-engine-date"
              type="date"
              aria-label="Simulate rent engine date"
              value={engineDate}
              onChange={(e) => setEngineDate(e.target.value)}
              className={`${inputClass()} money`}
            />

            <div role="group" aria-label="Quick dates" className="mt-2 flex flex-wrap gap-2">
              {[
                ['2026-12-28', 'Dec 28 (Reminders)'],
                ['2027-01-01', 'Jan 1 (Post Rent)'],
                ['2027-01-06', 'Jan 6 (Late Fees)'],
              ].map(([iso, label]) => (
                <Pick key={iso} active={engineDate === iso} onClick={() => setEngineDate(iso)}>
                  {label}
                </Pick>
              ))}
            </div>

            <button
              type="button"
              onClick={() => onRunRentEngine(engineDate)}
              className={buttonClass('secondary', 'mt-4 w-full')}
            >
              <Play className="size-5" aria-hidden="true" />
              Run for this date
            </button>
          </section>

          <section>
            <div className="flex items-center justify-between gap-4">
              <h2 className="text-section">Notices Log ({db.notices_log.length})</h2>
              <button
                type="button"
                onClick={() => onOpenGenerateNotice()}
                className={buttonClass('ghost', '-mr-4')}
              >
                New Notice
              </button>
            </div>
            <ul className="mt-1 border-t border-hairline">
              {db.notices_log
                .slice()
                .reverse()
                .map((notice) => {
                  const meta = leaseMap.get(notice.lease_id);
                  return (
                    <li
                      key={notice.notice_id}
                      className="flex items-center justify-between gap-4 border-b border-hairline py-3"
                    >
                      <div className="min-w-0">
                        <p className="text-label font-semibold text-heading">
                          {notice.notice_type} notice
                        </p>
                        <p className="text-meta text-body">
                          {meta ? `${meta.tenantName}, Unit ${meta.unitNumber}` : notice.lease_id}
                        </p>
                        <p className="text-meta text-subtext">
                          {day(notice.date_sent)}, {notice.delivery_method}, {notice.status}
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => onPreviewNotice(notice)}
                        className={buttonClass('secondary', 'shrink-0')}
                      >
                        View PDF
                      </button>
                    </li>
                  );
                })}
            </ul>
          </section>
        </aside>
      </div>
    </Page>
  );
};
