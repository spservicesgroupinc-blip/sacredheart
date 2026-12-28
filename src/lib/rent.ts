import type {Lease, RentLedgerEntry} from '../types/pm';

export const shiftDays = (iso: string, n: number) =>
  new Date(Date.parse(iso) + n * 86400000).toISOString().slice(0, 10);

/** The rent date in a month (YYYY-MM). A due day of 31 falls on the last day of a short month. */
export function dueOn(month: string, dueDay: number) {
  const [y, m] = month.split('-').map(Number);
  const last = new Date(Date.UTC(y, m, 0)).getUTCDate();
  return `${month}-${String(Math.min(dueDay, last)).padStart(2, '0')}`;
}

/** Money returned through Stripe. It is stored as a charge. */
export const isRefund = (e: RentLedgerEntry) => e.entry_id.startsWith('refund:');
/** A month's rent, as opposed to a refund or something the landlord added by hand. */
export const isRent = (e: RentLedgerEntry) =>
  e.type === 'Charge' && !isRefund(e) && !e.entry_id.startsWith('owner:');

/**
 * What is still unpaid, oldest first. Money received covers rent first, then refunds and late
 * fees, so a tenant who pays rent on time is never late again because of an old fee.
 */
export function unpaid(rows: RentLedgerEntry[]) {
  const cents = (e: RentLedgerEntry) => Math.round(e.amount * 100);
  const isMoney = (e: RentLedgerEntry) => e.type === 'Payment' || e.type === 'Credit';
  const extra = (e: RentLedgerEntry) => Number(e.type === 'Late Fee' || isRefund(e));
  let money = rows.filter(isMoney).reduce((sum, e) => sum + cents(e), 0);
  return rows
    .filter((e) => !isMoney(e))
    .sort((a, b) => extra(a) - extra(b) || a.date.localeCompare(b.date))
    .flatMap((entry) => {
      const covered = Math.min(cents(entry), money);
      money -= covered;
      return cents(entry) > covered ? [{entry, amount: (cents(entry) - covered) / 100}] : [];
    });
}
/** What is left of one month's rent. */
export const unpaidRent = (rows: RentLedgerEntry[], cycle: string) =>
  unpaid(rows)
    .filter(({entry}) => isRent(entry) && entry.date.slice(0, 7) === cycle.slice(0, 7))
    .reduce((sum, u) => sum + u.amount, 0);

export type RentStatus = {
  state: 'paid' | 'today' | 'overdue';
  /** When paid, the next rent date, or empty if the lease ends first. Otherwise the oldest unpaid date. */
  date: string;
  /** Something is owed, but not rent: a late fee or a refund. */
  extrasOnly: boolean;
};

/** Where a tenant stands today. Pass only this lease's ledger rows. */
export function rentStatus(
  lease: Pick<Lease, 'due_day' | 'end_date'>,
  rows: RentLedgerEntry[],
  today: string,
): RentStatus {
  const left = unpaid(rows);
  if (!left.length) {
    const thisMonth = dueOn(today.slice(0, 7), lease.due_day);
    const next =
      thisMonth > today
        ? thisMonth
        : dueOn(shiftDays(today.slice(0, 7) + '-28', 7).slice(0, 7), lease.due_day);
    return {state: 'paid', date: next <= lease.end_date ? next : '', extrasOnly: false};
  }
  const date = left.reduce((first, {entry}) => (entry.date < first ? entry.date : first), today);
  return {
    state: date === today ? 'today' : 'overdue',
    date,
    extrasOnly: left.every(({entry}) => entry.type === 'Late Fee' || isRefund(entry)),
  };
}

/** The lease that applies to a unit today, or the latest one when none does. */
export function leaseFor(leases: Lease[], unitId: string, today: string) {
  const here = leases
    .filter((l) => l.unit_id === unitId)
    .sort((a, b) => b.start_date.localeCompare(a.start_date));
  return here.find((l) => l.start_date <= today && today <= l.end_date) ?? here[0];
}

export const shortDate = (iso: string) =>
  new Date(iso + 'T12:00:00Z').toLocaleDateString('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
    timeZone: 'UTC',
  });
