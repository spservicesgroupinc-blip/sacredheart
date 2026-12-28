import React, {useMemo, useState} from 'react';
import {Check, Printer} from 'lucide-react';
import {
  Lease,
  NoticeDeliveryMethod,
  NoticeLogEntry,
  NoticeType,
  PropertyUnit,
  RentLedgerEntry,
} from '../../types/pm';
import {calculateLeaseBalance, generateNoticeDocumentContent} from '../../lib/pmEngine';
import {buttonClass, inputClass, labelClass, Pick} from '../ui/controls';
import {day, money} from '../ui/format';
import {Sheet} from '../ui/Sheet';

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

  const handleDispatchNotice = (close: () => void) => {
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
      close();
    }, 850);
  };

  if (!doc || !selectedLease || !selectedUnit) return null;

  return (
    <Sheet
      title={readOnlyNotice ? 'Notice PDF Record' : 'PDF Notice Generator'}
      subtitle="Filled in from the current ledger balance"
      closeLabel="Close notice modal"
      size="wide"
      onClose={onClose}
    >
      {(close) => (
        <div className="space-y-6 pt-4">
          {!readOnlyNotice && (
            <div className="no-print grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div>
                <label htmlFor="notice-lease-select" className={labelClass}>
                  Tenant & Unit
                </label>
                <select
                  id="notice-lease-select"
                  value={leaseId}
                  onChange={(e) => setLeaseId(e.target.value)}
                  className={inputClass()}
                >
                  {leases.map((lease) => {
                    const u = units.find((item) => item.unit_id === lease.unit_id);
                    const b = calculateLeaseBalance(lease.lease_id, ledger);
                    return (
                      <option key={lease.lease_id} value={lease.lease_id}>
                        Unit {u?.unit_number}, {lease.tenant_name} (${b.toLocaleString()})
                      </option>
                    );
                  })}
                </select>
              </div>

              <div>
                <label htmlFor="notice-type-select" className={labelClass}>
                  Notice Template
                </label>
                <select
                  id="notice-type-select"
                  value={noticeType}
                  onChange={(e) => setNoticeType(e.target.value as NoticeType)}
                  className={inputClass()}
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

          {/* The printable page. It stays paper-white in both appearances. */}
          <article className="-mx-4 space-y-6 border-y border-paper-line bg-paper px-4 py-6 text-paper-text sm:-mx-6 sm:px-6">
            <div className="flex flex-wrap items-start justify-between gap-4">
              <div className="min-w-0">
                <h3 className="text-title text-paper-text">{doc.title}</h3>
                <p className="mt-1 text-label text-paper-muted">{doc.subtitle}</p>
              </div>
              <div className="text-label text-paper-muted sm:text-right">
                <p>Keystone Property Management</p>
                <p>{day(doc.dateFormatted)}</p>
              </div>
            </div>

            <div className="flex flex-wrap items-end justify-between gap-4 border-y border-paper-line py-4">
              <div className="min-w-0 text-label">
                <p className="font-semibold">{doc.tenantName}</p>
                <p className="text-paper-muted">Unit {doc.unitNumber}</p>
                <p className="text-paper-muted">{doc.propertyAddress}</p>
              </div>
              <div className="sm:text-right">
                <p className="text-label text-paper-muted">Ledger Balance Due</p>
                <p className="money text-title font-semibold">{money(doc.balanceDue)}</p>
              </div>
            </div>

            <div className="max-w-[65ch] space-y-4 text-label">
              {doc.bodyParagraphs.map((paragraph, idx) => (
                <p key={idx}>{paragraph}</p>
              ))}
            </div>

            <div className="flex flex-wrap justify-between gap-x-4 gap-y-1 border-t border-paper-line pt-4 text-meta text-paper-muted">
              <span>{doc.footerNote}</span>
              <span>Signature on File</span>
            </div>
          </article>

          {!readOnlyNotice && (
            <div className="no-print space-y-4">
              <div role="group" aria-labelledby="notice-delivery-label">
                <span id="notice-delivery-label" className={labelClass}>
                  How you will deliver it
                </span>
                <div className="flex gap-2">
                  {(['Email', 'Door Posted'] as NoticeDeliveryMethod[]).map((m) => (
                    <Pick key={m} active={deliveryMethod === m} onClick={() => setDeliveryMethod(m)}>
                      {m}
                    </Pick>
                  ))}
                </div>
                <p className="mt-2 text-label text-subtext">
                  Email is not connected yet. Save the PDF and send it yourself, then log it here.
                </p>
              </div>

              <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                <button
                  type="button"
                  onClick={() => window.print()}
                  className={buttonClass('secondary')}
                >
                  <Printer className="size-5" aria-hidden="true" />
                  Print / Save PDF
                </button>
                <button
                  type="button"
                  disabled={sentSuccess}
                  onClick={() => handleDispatchNotice(close)}
                  className={buttonClass()}
                >
                  {sentSuccess && <Check className="size-5" aria-hidden="true" />}
                  {sentSuccess
                    ? 'Added to the log'
                    : deliveryMethod === 'Email'
                      ? 'Log as Emailed'
                      : 'Log as Posted'}
                </button>
              </div>
            </div>
          )}

          {readOnlyNotice && (
            <button
              type="button"
              onClick={() => window.print()}
              className={buttonClass('primary', 'no-print w-full')}
            >
              <Printer className="size-5" aria-hidden="true" />
              Print / Export PDF
            </button>
          )}
        </div>
      )}
    </Sheet>
  );
};
