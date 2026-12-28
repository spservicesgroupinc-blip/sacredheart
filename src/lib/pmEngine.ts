import type {
  Lease,
  MaintenanceTicket,
  NoticeLogEntry,
  NoticeType,
  PMDatabase,
  PortfolioKPIs,
  PropertyUnit,
  RentEngineRunReport,
  RentLedgerEntry,
  Vendor,
  VendorTrade,
} from '../types/pm';

/**
 * Computes net outstanding balance for a given lease from the append-only Rent_Ledger.
 * Positive value = tenant owes money. Zero or negative = paid in full / credit.
 */
export function calculateLeaseBalance(leaseId: string, ledger: RentLedgerEntry[]): number {
  let balance = 0;
  for (const entry of ledger) {
    if (entry.lease_id !== leaseId) continue;
    if (entry.type === 'Charge' || entry.type === 'Late Fee') {
      balance += entry.amount;
    } else if (entry.type === 'Payment' || entry.type === 'Credit') {
      balance -= entry.amount;
    }
  }
  return Math.round(balance * 100) / 100;
}

/**
 * Computes monthly rent collected for a specific YYYY-MM month prefix.
 */
export function calculateMonthCollected(ledger: RentLedgerEntry[], yearMonth: string): number {
  let collected = 0;
  for (const entry of ledger) {
    if (!entry.date.startsWith(yearMonth)) continue;
    if (entry.type === 'Payment') collected += entry.amount;
    else if (entry.entry_id.startsWith('refund:')) collected -= entry.amount;
  }
  return Math.round(collected * 100) / 100;
}

/**
 * Computes Owner Dashboard KPIs across all units, active leases, ledger, and maintenance tickets.
 */
export function calculatePortfolioKPIs(db: PMDatabase, currentYearMonth = '2026-12'): PortfolioKPIs {
  const totalUnits = db.properties_units.length;
  const occupiedUnits = db.properties_units.filter((u) => u.status === 'Occupied').length;
  const vacantUnits = totalUnits - occupiedUnits;
  const occupancyRate = totalUnits > 0 ? Math.round((occupiedUnits / totalUnits) * 100) : 0;

  let monthlyRentRoll = 0;
  let totalOutstanding = 0;
  let delinquentUnitsCount = 0;

  for (const lease of db.leases) {
    monthlyRentRoll += lease.rent_amount;
    const bal = calculateLeaseBalance(lease.lease_id, db.rent_ledger);
    if (bal > 0) {
      totalOutstanding += bal;
      delinquentUnitsCount += 1;
    }
  }

  const rentCollectedThisMonth = calculateMonthCollected(db.rent_ledger, currentYearMonth);
  const openTickets = db.maintenance_tickets.filter((t) => t.status !== 'Resolved');
  const emergencyTicketsCount = openTickets.filter((t) => t.urgency === 'Emergency').length;

  return {
    totalUnits,
    occupiedUnits,
    vacantUnits,
    occupancyRate,
    monthlyRentRoll: Math.round(monthlyRentRoll * 100) / 100,
    rentCollectedThisMonth,
    totalOutstanding: Math.round(totalOutstanding * 100) / 100,
    openTicketsCount: openTickets.length,
    emergencyTicketsCount,
    delinquentUnitsCount,
  };
}

/**
 * Matches the best vendor for a trade category (falls back to Handyman or first vendor).
 */
export function matchVendorForTrade(vendors: Vendor[], trade: VendorTrade | 'None'): Vendor | null {
  if (vendors.length === 0 || trade === 'None') return null;
  const exact = vendors.find((v) => v.trade.toLowerCase() === trade.toLowerCase());
  if (exact) return exact;
  return vendors.find((v) => v.trade === 'Handyman') ?? vendors[0];
}

/**
 * Pure implementation of the daily 8:00 AM Apps Script cron (`runDailyRentEngine`).
 * - Day 1 of month: appends Monthly Rent Charge per active lease (idempotent per lease+YYYY-MM).
 * - 5 calendar days before the due date: logs Rent Reminder notice.
 * - After due_day + grace_days (e.g. day >= 6) with positive balance: appends Late Fee (idempotent per month) and logs Late notice.
 */
export function runDailyRentEngine(
  db: PMDatabase,
  runDateIso: string,
): {nextDb: PMDatabase; report: RentEngineRunReport} {
  const [yearStr, monthStr, dayStr] = runDateIso.split('-');
  const year = Number(yearStr);
  const month = Number(monthStr);
  const day = Number(dayStr);
  const yearMonth = `${yearStr}-${monthStr}`;

  const monthNames = [
    'Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun',
    'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec',
  ];
  const monthLabel = `${monthNames[(month - 1) % 12]} ${year}`;

  const nextLedger: RentLedgerEntry[] = [...db.rent_ledger];
  const nextNotices: NoticeLogEntry[] = [...db.notices_log];
  const details: string[] = [];

  let chargesCreated = 0;
  let remindersQueued = 0;
  let lateFeesApplied = 0;
  let lateNoticesQueued = 0;

  let ledgerSeq = nextLedger.length + 1;
  let noticeSeq = nextNotices.length + 1;

  for (const lease of db.leases) {
    // Skip leases not yet started or already ended
    if (runDateIso < lease.start_date || runDateIso > lease.end_date) {
      continue;
    }

    // 1. On due day (e.g., 1st of month): post monthly rent charge if not already posted this month
    if (day === lease.due_day) {
      const alreadyCharged = nextLedger.some(
        (e) =>
          e.lease_id === lease.lease_id &&
          e.type === 'Charge' &&
          e.date.startsWith(yearMonth),
      );
      if (!alreadyCharged) {
        const entry: RentLedgerEntry = {
          entry_id: `LED-${yearStr}${monthStr}-${ledgerSeq++}`,
          lease_id: lease.lease_id,
          date: runDateIso,
          type: 'Charge',
          amount: lease.rent_amount,
          payment_method: 'System',
          notes: `Monthly Rent — ${monthLabel}`,
          receipt_url: '',
        };
        nextLedger.push(entry);
        chargesCreated += 1;
        details.push(`Posted $${lease.rent_amount.toLocaleString()} rent charge for ${lease.tenant_name} (${lease.unit_id}).`);
      }
    }

    // 2. Five calendar days before the due date, including short months
    const ahead = new Date(Date.UTC(year,month-1,day+5));
    const last = new Date(Date.UTC(ahead.getUTCFullYear(),ahead.getUTCMonth()+1,0)).getUTCDate();
    if (ahead.getUTCDate()===Math.min(last,lease.due_day)) {
      const alreadyReminded = nextNotices.some(
        (n) =>
          n.lease_id === lease.lease_id &&
          n.notice_type === 'Reminder' &&
          n.date_sent === runDateIso,
      );
      if (!alreadyReminded) {
        nextNotices.push({
          notice_id: `NTC-${yearStr}${monthStr}-${noticeSeq++}`,
          lease_id: lease.lease_id,
          date_sent: runDateIso,
          notice_type: 'Reminder',
          delivery_method: 'Email',
          pdf_url: '',
          status: 'Not sent yet',
        });
        remindersQueued += 1;
        details.push(`Rent reminder ready to send to ${lease.tenant_name} (${lease.tenant_email}).`);
      }
    }

    // 3. Past grace period (day > due_day + grace_days - 1, i.e. day >= due_day + grace_days)
    const lateTriggerDay = lease.due_day + lease.grace_days;
    if (day >= lateTriggerDay) {
      const currentBalance = calculateLeaseBalance(lease.lease_id, nextLedger);
      const alreadyChargedLateFee = nextLedger.some(
        (e) =>
          e.lease_id === lease.lease_id &&
          e.type === 'Late Fee' &&
          e.date.startsWith(yearMonth),
      );

      if (currentBalance > 0 && lease.late_fee_amount > 0 && !alreadyChargedLateFee) {
        nextLedger.push({
          entry_id: `LED-${yearStr}${monthStr}-${ledgerSeq++}`,
          lease_id: lease.lease_id,
          date: runDateIso,
          type: 'Late Fee',
          amount: lease.late_fee_amount,
          payment_method: 'System',
          notes: `Automated Late Fee — ${monthLabel} (past ${lease.grace_days}-day grace period)`,
          receipt_url: '',
        });
        lateFeesApplied += 1;

        nextNotices.push({
          notice_id: `NTC-${yearStr}${monthStr}-${noticeSeq++}`,
          lease_id: lease.lease_id,
          date_sent: runDateIso,
          notice_type: 'Late',
          delivery_method: 'Email',
          pdf_url: '',
          status: 'Not sent yet',
        });
        lateNoticesQueued += 1;

        details.push(
          `Applied $${lease.late_fee_amount} late fee and logged Overdue Notice for ${lease.tenant_name} (new balance $${(currentBalance + lease.late_fee_amount).toLocaleString()}).`,
        );
      }
    }
  }

  if (details.length === 0) {
    details.push(`No new charges, reminders, or late fees triggered for ${runDateIso}. All leases up to date.`);
  }

  return {
    nextDb: {
      ...db,
      rent_ledger: nextLedger,
      notices_log: nextNotices,
    },
    report: {
      runDate: runDateIso,
      chargesCreated,
      remindersQueued,
      lateFeesApplied,
      lateNoticesQueued,
      details,
    },
  };
}

export interface NoticeDocument {
  title: string;
  subtitle: string;
  dateFormatted: string;
  tenantName: string;
  propertyAddress: string;
  unitNumber: string;
  balanceDue: number;
  bodyParagraphs: string[];
  footerNote: string;
}

/**
 * Generates structured official notice document content ready for PDF export / printing.
 */
export function generateNoticeDocumentContent(
  noticeType: NoticeType,
  unit: PropertyUnit,
  lease: Lease,
  balance: number,
  dateIso: string,
): NoticeDocument {
  const formattedBalance = `$${Math.max(0, balance).toLocaleString('en-US', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;

  const templates: Record<NoticeType, {title: string; subtitle: string; paragraphs: string[]}> = {
    Reminder: {
      title: 'Upcoming Rent Payment Reminder',
      subtitle: 'Courtesy Statement of Account',
      paragraphs: [
        `Dear ${lease.tenant_name}, this is a courtesy reminder that your monthly rent of $${lease.rent_amount.toLocaleString()} for ${unit.property_name}, Unit ${unit.unit_number} is due on day ${lease.due_day} of the month.`,
        `Your current ledger balance stands at ${formattedBalance}. You may review your ledger and submit payment anytime through your Sacred Heart Apartments Tenant Portal.`,
        `Payments received after the ${lease.grace_days}-day grace period are subject to a $${lease.late_fee_amount} late fee per Section 4 of your lease agreement.`,
      ],
    },
    Late: {
      title: 'Notice of Past-Due Rent',
      subtitle: 'Formal Delinquency Statement',
      paragraphs: [
        `Dear ${lease.tenant_name}, our records indicate that rent for ${unit.property_name}, Unit ${unit.unit_number} (${unit.address}) has not been received in full within the ${lease.grace_days}-day grace period.`,
        `As of ${dateIso}, your total unpaid balance—including applicable late fees—is ${formattedBalance}.`,
        `Please remit full payment immediately to avoid formal statutory demand proceedings. If you have already sent payment via check or Zelle, please reply with your confirmation number.`,
      ],
    },
    'Pay or Quit': {
      title: '3-Day Notice to Pay Rent or Vacate',
      subtitle: 'Statutory Demand for Possession',
      paragraphs: [
        `TO: ${lease.tenant_name} and all occupants in possession of ${unit.address}, Unit ${unit.unit_number}.`,
        `PLEASE TAKE NOTICE that you are justly indebted to the Landlord in the sum of ${formattedBalance} for past-due rent and accrued charges under your residential lease dated ${lease.start_date}.`,
        `Within THREE (3) days after delivery of this notice, you are required to pay the full amount stated above or deliver up possession of the premises. Note: Partial payments may not be accepted while this notice is active.`,
      ],
    },
    Renewal: {
      title: 'Lease Renewal Offer & Notice',
      subtitle: 'Upcoming Term Expiration Notice',
      paragraphs: [
        `Dear ${lease.tenant_name}, your current lease agreement for ${unit.property_name}, Unit ${unit.unit_number} is scheduled to conclude on ${lease.end_date}.`,
        `We appreciate having you as a resident and are pleased to offer a 12-month lease renewal at $${lease.rent_amount.toLocaleString()}/month under your existing lease terms.`,
        `Please confirm your intent to renew—or submit a 30-day Notice to Vacate inside your Tenant Portal—no later than 30 days before your lease end date.`,
      ],
    },
    'Entry Notice': {
      title: '24-Hour Notice of Intent to Enter',
      subtitle: 'Scheduled Inspection / Maintenance Access',
      paragraphs: [
        `Dear ${lease.tenant_name}, in accordance with your lease agreement, property management or an authorized licensed vendor will enter ${unit.property_name}, Unit ${unit.unit_number} at least 24 hours from the date of this notice.`,
        `Purpose of entry: Scheduled preventive maintenance, HVAC filter inspection, or requested service repair.`,
        `If you have pets inside the unit or require an alternate arrival window, please reply directly inside your Tenant Portal Maintenance Chat.`,
      ],
    },
  };

  const tpl = templates[noticeType];

  return {
    title: tpl.title,
    subtitle: tpl.subtitle,
    dateFormatted: dateIso,
    tenantName: lease.tenant_name,
    propertyAddress: unit.address,
    unitNumber: unit.unit_number,
    balanceDue: Math.max(0, balance),
    bodyParagraphs: tpl.paragraphs,
    footerNote: `Sacred Heart Apartments, lease ${lease.lease_id}, unit ${unit.unit_id}`,
  };
}

/**
 * Escapes and serializes an array of plain records to CSV for Google Sheets export.
 */
export function exportTableToCSV(rows: Record<string, unknown>[]): string {
  if (rows.length === 0) return '';
  const headers = Object.keys(rows[0]);
  const escapeCell = (val: unknown): string => {
    const str = val === null || val === undefined ? '' : String(val);
    if (str.includes(',') || str.includes('"') || str.includes('\n')) {
      return `"${str.replace(/"/g, '""')}"`;
    }
    return str;
  };
  const lines = [
    headers.join(','),
    ...rows.map((row) => headers.map((h) => escapeCell(row[h])).join(',')),
  ];
  return lines.join('\n');
}

/**
 * Validates that a user-provided Google Apps Script Web App URL points exclusively to Google's Apps Script domain.
 */
export function isValidAppsScriptUrl(rawUrl: string): boolean {
  try {
    const parsed = new URL(rawUrl.trim());
    if (parsed.protocol !== 'https:') return false;
    return (
      parsed.hostname === 'script.google.com' ||
      parsed.hostname === 'script.googleusercontent.com'
    );
  } catch {
    return false;
  }
}

// Node runs this file directly in production, so the extension is required.
export {generateAppsScriptCodeGs} from './appsScriptTemplate.ts';
export type {AppsScriptConfigOptions} from './appsScriptTemplate';

