/** Display helpers only. Amounts and dates are stored and calculated elsewhere. */
export const money = (n: number) =>
  `$${n.toLocaleString('en-US', {minimumFractionDigits: 2, maximumFractionDigits: 2})}`;

export const dollars = (n: number) => `$${n.toLocaleString('en-US')}`;

const asDate = (iso: string) => new Date(`${iso.slice(0, 10)}T12:00:00`);
const format = (iso: string, options: Intl.DateTimeFormatOptions) => {
  const date = asDate(iso);
  return Number.isNaN(date.getTime()) ? iso : date.toLocaleDateString('en-US', options);
};

export const day = (iso: string) => format(iso, {month: 'short', day: 'numeric', year: 'numeric'});
export const month = (iso: string) => format(iso, {month: 'long', year: 'numeric'});

const WORDS = ['No', 'One', 'Two', 'Three', 'Four', 'Five', 'Six', 'Seven', 'Eight', 'Nine'];
export const countWord = (n: number) => WORDS[n] ?? String(n);
