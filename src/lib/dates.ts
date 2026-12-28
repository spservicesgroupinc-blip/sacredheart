/** Today in the user's own time zone, as YYYY-MM-DD. */
export function todayIso(now = new Date()): string {
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`;
}

/** Moves a YYYY-MM month forward or back. */
export function shiftMonth(yearMonth: string, by: number): string {
  const [year, month] = yearMonth.split('-').map(Number);
  return todayIso(new Date(year, month - 1 + by, 1)).slice(0, 7);
}

/** The reminder, rent and late-fee days nearest to today. */
export function rentRunDates(today: string, lead=5): {iso: string; what: string}[] {
  const thisMonth = today.slice(0, 7);
  const rentMonth = Number(today.slice(8)) <= 15 ? thisMonth : shiftMonth(thisMonth, 1);
  return [
    {iso: new Date(Date.parse(rentMonth+'-01')-lead*86400000).toISOString().slice(0,10), what: 'reminders'},
    {iso: `${rentMonth}-01`, what: 'rent'},
    {iso: `${rentMonth}-06`, what: 'late fees'},
  ];
}
