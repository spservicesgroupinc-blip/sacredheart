import React, {useMemo, useState} from 'react';
import {Check, FileText, Mail, Printer, X} from 'lucide-react';
import {
  Lease,
  NoticeDeliveryMethod,
  NoticeLogEntry,
  NoticeType,
  PropertyUnit,
  RentLedgerEntry,
} from '../../types/pm';
import {calculateLeaseBalance, generateNoticeDocumentContent} from '../../lib/pmEngine';

interface NoticePreviewModalProps {
  units: PropertyUnit[];
  leases: Lease[];
  ledger: RentLedgerEntry[];
  initialLeaseId?: string;
  initialNoticeType?: NoticeType;
  readOnlyNotice?: NoticeLogEntry | null;
  onClose: () => void;
  onLogNotice?: (notice: Omit<NoticeLogEntry, 'notice_id'>) => void;
}

const NOTICE_TYPES: NoticeType[] = [
  'Late',
  'Pay or Quit',
  'Entry Notice',
  'Reminder',
  'Renewal',
];

export const NoticePreviewModal: React.FC<NoticePreviewModalProps> = ({
  units,
  leases,
  ledger,
  initialLeaseId,
  initialNoticeType = 'Late',
  readOnlyNotice = null,
  onClose,
  onLogNotice,
}) => {
  const [leaseId, setLeaseId] = useState(
    readOnlyNotice?.lease_id ??
      initialLeaseId ??
      leases.find((l) => calculateLeaseBalance(l.lease_id, ledger) > 0)?.lease_id ??
      leases[0]?.lease_id ??
      '',
  );
  const [noticeType, setNoticeType] = useState<NoticeType>(
    readOnlyNotice?.notice_type ?? initialNoticeType,
  );
  const [deliveryMethod, setDeliveryMethod] = useState<NoticeDeliveryMethod>(
    readOnlyNotice?.delivery_method ?? 'Email',
  );
  const [sentSuccess, setSentSuccess] = useState(false);

  const selectedLease = useMemo(
    () => leases.find((l) => l.lease_id === leaseId) ?? leases[0],
    [leases, leaseId],
  );
  const selectedUnit = useMemo(
    () => units.find((u) => u.unit_id === selectedLease?.unit_id) ?? units[0],
    [units, selectedLease],
  );
  const balance = useMemo(
    () => (selectedLease ? calculateLeaseBalance(selectedLease.lease_id, ledger) : 0),
    [selectedLease, ledger],
  );

  const dateIso = readOnlyNotice?.date_sent ?? '2026-12-28';

  const doc = useMemo(() => {
    if (!selectedLease || !selectedUnit) return null;
    return generateNoticeDocumentContent(noticeType, selectedUnit, selectedLease, balance, dateIso);
  }, [noticeType, selectedUnit, selectedLease, balance, dateIso]);

  const handleDispatchNotice = () => {
    if (!selectedLease || !onLogNotice) return;
    onLogNotice({
      lease_id: selectedLease.lease_id,
      date_sent: dateIso,
      notice_type: noticeType,
      delivery_method: deliveryMethod,
      pdf_url: `#notice-${noticeType.toLowerCase().replace(/\s+/g, '-')}-${Date.now()}`,
      status: deliveryMethod === 'Email' ? 'Sent' : 'Ready to Post',
    });
    setSentSuccess(true);
    window.setTimeout(() => {
      onClose();
    }, 850);
  };

  if (!doc || !selectedLease || !selectedUnit) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-slate-950/60 sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="notice-generator-title"
    >
      <div className="w-full sm:max-w-2xl rounded-t-3xl sm:rounded-2xl bg-white dark:bg-[#1E293B] border-t sm:border border-slate-200 dark:border-[#2B3952] animate-sheet-up max-h-[92vh] flex flex-col">
        <div className="w-10 h-1.5 rounded-full bg-slate-300 dark:bg-slate-600 mx-auto mt-3 sm:hidden no-print" />

        <div className="flex items-center justify-between px-6 py-4 border-b border-slate-200 dark:border-[#2B3952] no-print">
          <div className="flex items-center gap-2.5">
            <FileText className="w-5 h-5 text-[#0F766E] dark:text-[#2DD4BF]" />
            <div>
              <h2
                id="notice-generator-title"
                className="text-lg font-semibold text-slate-900 dark:text-slate-50"
              >
                {readOnlyNotice ? 'Notice PDF Record' : 'One-Click PDF Notice Generator'}
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Auto-filled from live Rent_Ledger balance
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close notice modal"
            className="min-w-[44px] min-h-[44px] -mr-2 flex items-center justify-center rounded-[10px] text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-slate-800 spring-transition"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-6 overflow-y-auto space-y-5">
          {!readOnlyNotice && (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 no-print">
              <div>
                <label
                  htmlFor="notice-lease-select"
                  className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1.5"
                >
                  Tenant & Unit
                </label>
                <select
                  id="notice-lease-select"
                  value={leaseId}
                  onChange={(e) => setLeaseId(e.target.value)}
                  className="w-full min-h-[44px] rounded-[10px] border border-slate-200 dark:border-[#2B3952] bg-slate-50 dark:bg-[#151E31] px-3 text-sm text-slate-900 dark:text-slate-100"
                >
                  {leases.map((lease) => {
                    const u = units.find((item) => item.unit_id === lease.unit_id);
                    const b = calculateLeaseBalance(lease.lease_id, ledger);
                    return (
                      <option key={lease.lease_id} value={lease.lease_id}>
                        Unit {u?.unit_number} — {lease.tenant_name} (${b.toLocaleString()})
                      </option>
                    );
                  })}
                </select>
              </div>

              <div>
                <label
                  htmlFor="notice-type-select"
                  className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1.5"
                >
                  Notice Template
                </label>
                <select
                  id="notice-type-select"
                  value={noticeType}
                  onChange={(e) => setNoticeType(e.target.value as NoticeType)}
                  className="w-full min-h-[44px] rounded-[10px] border border-slate-200 dark:border-[#2B3952] bg-slate-50 dark:bg-[#151E31] px-3 text-sm text-slate-900 dark:text-slate-100"
                >
                  {NOTICE_TYPES.map((type) => (
                    <option key={type} value={type}>
                      {type}
                    </option>
                  ))}
                </select>
              </div>
            </div>
          )}

          {/* Official Printable Document Surface */}
          <article className="rounded-xl border border-slate-200 dark:border-slate-700 bg-white text-slate-900 p-6 sm:p-8 space-y-5 shadow-xs">
            <div className="flex flex-wrap items-start justify-between gap-4 border-b border-slate-200 pb-4">
              <div>
                <p className="text-xs font-semibold tracking-wider text-teal-800">
                  KEYSTONE PROPERTY MANAGEMENT
                </p>
                <h3 className="mt-1 text-xl font-bold tracking-tight text-slate-900">
                  {doc.title}
                </h3>
                <p className="text-sm text-slate-500">{doc.subtitle}</p>
              </div>
              <div className="text-right font-mono-num text-xs text-slate-600">
                <p>Date: {doc.dateFormatted}</p>
                <p className="mt-1">Unit {doc.unitNumber}</p>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-sm border-b border-slate-100 pb-4">
              <div>
                <span className="text-xs text-slate-500 block">Resident</span>
                <span className="font-semibold text-slate-900">{doc.tenantName}</span>
                <span className="block text-xs text-slate-600 mt-0.5">{doc.propertyAddress}</span>
              </div>
              <div className="sm:text-right">
                <span className="text-xs text-slate-500 block">Ledger Balance Due</span>
                <span className="text-2xl font-bold font-mono-num text-slate-900">
                  ${doc.balanceDue.toLocaleString('en-US', {minimumFractionDigits: 2})}
                </span>
              </div>
            </div>

            <div className="space-y-3 text-sm leading-relaxed text-slate-700">
              {doc.bodyParagraphs.map((paragraph, idx) => (
                <p key={idx}>{paragraph}</p>
              ))}
            </div>

            <div className="pt-5 border-t border-slate-200 flex items-center justify-between text-xs text-slate-500">
              <span>{doc.footerNote}</span>
              <span>Signature on File</span>
            </div>
          </article>

          {!readOnlyNotice && (
            <div className="flex flex-wrap items-center justify-between gap-3 no-print">
              <div className="flex items-center gap-1 p-1 rounded-[10px] bg-slate-100 dark:bg-[#151E31]">
                {(['Email', 'Door Posted'] as NoticeDeliveryMethod[]).map((m) => (
                  <button
                    key={m}
                    type="button"
                    onClick={() => setDeliveryMethod(m)}
                    className={`min-h-[40px] px-3.5 rounded-[8px] text-xs font-medium whitespace-nowrap spring-transition ${
                      deliveryMethod === m
                        ? 'bg-white dark:bg-[#1E293B] text-slate-900 dark:text-slate-50 shadow-xs'
                        : 'text-slate-600 dark:text-slate-400'
                    }`}
                  >
                    {m}
                  </button>
                ))}
              </div>

              <div className="flex items-center gap-2.5">
                <button
                  type="button"
                  onClick={() => window.print()}
                  className="min-h-[44px] px-4 rounded-[10px] border border-slate-200 dark:border-[#2B3952] text-sm font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 inline-flex items-center gap-2 active:scale-[0.97] spring-transition"
                >
                  <Printer className="w-4 h-4" />
                  <span>Print / Save PDF</span>
                </button>
                <button
                  type="button"
                  disabled={sentSuccess}
                  onClick={handleDispatchNotice}
                  className="min-h-[44px] px-4 rounded-[10px] bg-[#0F766E] hover:bg-[#115E59] dark:bg-[#14B8A6] dark:hover:bg-[#0D9488] text-white dark:text-slate-950 text-sm font-semibold inline-flex items-center gap-2 active:scale-[0.97] spring-transition disabled:opacity-70"
                >
                  {sentSuccess ? (
                    <>
                      <Check className="w-4 h-4" />
                      <span>Logged to Notices_Log</span>
                    </>
                  ) : (
                    <>
                      <Mail className="w-4 h-4" />
                      <span>{deliveryMethod === 'Email' ? 'Send & Log PDF' : 'Save Door Notice'}</span>
                    </>
                  )}
                </button>
              </div>
            </div>
          )}

          {readOnlyNotice && (
            <div className="flex justify-end gap-2.5 no-print">
              <button
                type="button"
                onClick={() => window.print()}
                className="min-h-[44px] px-4 rounded-[10px] bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-950 text-sm font-medium inline-flex items-center gap-2"
              >
                <Printer className="w-4 h-4" />
                <span>Print / Export PDF</span>
              </button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
