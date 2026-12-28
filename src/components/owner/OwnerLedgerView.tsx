import React, {useMemo, useState} from 'react';
import {
  LedgerEntryType,
  NoticeLogEntry,
  PMDatabase,
  RentEngineRunReport,
} from '../../types/pm';
import {rentRunDates, todayIso} from '../../lib/dates';
import {calculateLeaseBalance} from '../../lib/pmEngine';
import {buttonClass, Door, inputClass, labelClass, Page, Pick, PickRow} from '../ui/controls';
import {day, money, month} from '../ui/format';

interface OwnerLedgerViewProps {
  automation: React.ReactNode;
  db: PMDatabase;
  lastEngineReport: RentEngineRunReport | null;
  onOpenLogPayment: (leaseId?: string) => void;
  onOpenGenerateNotice: (leaseId?: string) => void;
  onPreviewNotice: (notice: NoticeLogEntry) => void;
  lead:number;
  onRunRentEngine: (dateIso: string) => void;
}

type TypeFilter = 'All' | LedgerEntryType;

export const OwnerLedgerView: React.FC<OwnerLedgerViewProps> = ({
  db,automation,
  lastEngineReport,
  onOpenLogPayment,
  onOpenGenerateNotice,
  onPreviewNotice,
  lead,onRunRentEngine,
}) => {
  const [typeFilter, setTypeFilter] = useState<TypeFilter>('All');
  const [search, setSearch] = useState('');
  const [engineDate, setEngineDate] = useState(todayIso);

  const leaseMap = useMemo(() => {
    const map = new Map<string, {tenantName: string; unitNumber: string; owes: boolean}>();
    for (const l of db.leases) {
      const u = db.properties_units.find((item) => item.unit_id === l.unit_id);
      map.set(l.lease_id, {
        tenantName: l.tenant_name,
        unitNumber: u?.unit_number ?? l.unit_id,
        owes: calculateLeaseBalance(l.lease_id, db.rent_ledger) > 0,
      });
    }
    return map;
  }, [db.leases, db.properties_units, db.rent_ledger]);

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
      title="Ledger"
      subtitle="Every charge, payment, fee and credit"
      tools={
        <button
          type="button"
          onClick={() => onOpenGenerateNotice()}
          className={buttonClass('secondary')}
        >
          Write notice
        </button>
      }
      action={
        <button type="button" onClick={() => onOpenLogPayment()} className={buttonClass('primary')}>
          Log payment
        </button>
      }
    >
      {automation}
      {lastEngineReport && (
        <div
          role="status"
          aria-live="polite"
          className="panel mb-4 p-4 md:p-6"
        >
          <p className="text-copy font-semibold text-heading">
            Preview: {day(lastEngineReport.runDate)}
          </p>
          <p className="money mt-1 text-label text-body">
            {lastEngineReport.chargesCreated} charges, {lastEngineReport.remindersQueued} reminders to send,{' '}
            {lastEngineReport.lateFeesApplied} late fees
          </p>
          <ul className="mt-2 space-y-1 text-meta text-subtext">
            {lastEngineReport.details.map((line, i) => (
              <li key={i}>{line}</li>
            ))}
          </ul>
        </div>
      )}

      <div className="grid grid-cols-[minmax(0,1fr)] gap-4 pb-8 xl:grid-cols-[minmax(0,1fr)_20rem] xl:gap-6">
        <section aria-label="Rent ledger" className="min-w-0">
          <div className="flex flex-col gap-3">
            <PickRow label="Show entry types">
              {(['All', 'Payment', 'Charge', 'Late Fee', 'Credit'] as TypeFilter[]).map((t) => (
                <Pick key={t} active={typeFilter === t} onClick={() => setTypeFilter(t)}>
                  {t}
                </Pick>
              ))}
            </PickRow>
              <input
                type="search"
                aria-label="Search ledger entries"
                placeholder="Search tenant, method, notes"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                className={inputClass()}
              />
          </div>

          {filteredLedger.length === 0 ? (
            <div role="status" className="panel mt-4 p-4">
              <span className="text-label text-subtext">No ledger entries match your search.</span>
            </div>
          ) : (
            months.map((group) => (
              <div key={group.label} className="panel mt-4 overflow-hidden">
                <h2 className="border-b border-rule px-4 py-3 text-label font-semibold text-heading">{group.label}</h2>
                <ul className="divide-y divide-rule">
                  {group.rows.map((entry) => {
                    const meta = leaseMap.get(entry.lease_id);
                    const isCredit = entry.type === 'Payment' || entry.type === 'Credit';
                    return (
                      <li
                        key={entry.entry_id}
                        className="flex items-start gap-3 px-4 py-3"
                      >
                        {meta && <Door number={meta.unitNumber} owes={meta.owes} />}
                        <div className="min-w-0 flex-1">
                          <p className="text-label font-semibold text-heading">
                            {meta?.tenantName ?? entry.lease_id}
                          </p>
                          <p className="text-meta text-body">
                            {entry.type}
                            {entry.payment_method !== 'System' && `, ${entry.payment_method}`}
                          </p>
                          {entry.notes && <p className="text-meta text-subtext">{entry.notes}</p>}
                        </div>
                        <div className="shrink-0 text-right">
                          <p
                            className="money text-label font-semibold text-heading"
                          >
                            {isCredit ? '−' : ''}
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

        <aside aria-label="Rent engine and notices" className="min-w-0 space-y-4">
          <section className="panel p-4 md:p-6">
            <h2 className="text-copy font-semibold text-heading">Preview rent</h2>
            <p className="mt-2 text-label text-subtext">
              Check the schedule without posting charges or sending email. Dates follow each lease.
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
              {rentRunDates(todayIso(),lead).map(({iso, what}) => (
                <Pick key={iso} active={engineDate === iso} onClick={() => setEngineDate(iso)}>
                  {day(iso).replace(/, \d{4}$/, '')}, {what}
                </Pick>
              ))}
            </div>

            <button
              type="button"
              onClick={() => onRunRentEngine(engineDate)}
              className={buttonClass('secondary', 'mt-4 w-full')}
            >
              Preview this date
            </button>
          </section>

          <section className="panel">
            <div className="flex items-center justify-between gap-4 border-b border-rule px-4 py-3">
              <h2 className="text-label font-semibold text-heading">Notices ({db.notices_log.length})</h2>
              <button
                type="button"
                onClick={() => onOpenGenerateNotice()}
                className={buttonClass('ghost', '-mr-2')}
              >
                New notice
              </button>
            </div>
            {db.notices_log.length === 0 ? (
              <p className="px-4 py-3 text-label text-subtext">No notices yet.</p>
            ) : (
              <ul className="divide-y divide-rule">
                {db.notices_log
                  .slice()
                  .reverse()
                  .map((notice) => {
                    const meta = leaseMap.get(notice.lease_id);
                    return (
                      <li
                        key={notice.notice_id}
                        className="flex items-center justify-between gap-4 px-4 py-3"
                      >
                        <div className="min-w-0">
                          <p className="text-label font-semibold text-heading">
                            {notice.notice_type} notice
                          </p>
                          <p className="text-meta text-body">
                            {meta ? `${meta.tenantName}, Unit ${meta.unitNumber}` : notice.lease_id}
                          </p>
                          <p className="text-meta text-subtext">
                            {day(notice.date_sent)}, {notice.delivery_method === 'Email' ? 'email' : 'door'},{' '}
                            {notice.status.toLowerCase()}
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
            )}
          </section>
        </aside>
      </div>
    </Page>
  );
};
