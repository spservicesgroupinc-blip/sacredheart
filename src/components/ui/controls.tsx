import React from 'react';

const LOOKS = {
  primary: 'bg-primary text-on-primary hover:bg-primary-pressed',
  secondary: 'border border-edge bg-transparent text-heading hover:bg-neutral',
  danger: 'border border-danger/30 bg-transparent text-danger hover:bg-danger-soft',
  ghost: 'text-accent underline underline-offset-4 hover:bg-neutral',
  // On the navy rail and panels only.
  brand: 'bg-brand text-on-brand hover:bg-brand-pressed',
  dark: 'bg-ink-raised text-on-ink hover:bg-ink',
};

export const buttonClass = (look: keyof typeof LOOKS = 'primary', extra = '') =>
  `inline-flex min-h-11 items-center justify-center gap-2 rounded-control px-4 text-label font-semibold whitespace-nowrap select-none transition-transform duration-150 ease-settle active:scale-[0.97] ${LOOKS[look]} ${extra}`;

export const inputClass = (invalid = false) =>
  `block min-h-11 w-full min-w-0 rounded-control border bg-surface px-3 py-2 text-label text-heading placeholder:text-subtext ${
    invalid ? 'border-danger' : 'border-control'
  }`;

export const labelClass = 'mb-1 block text-label font-medium text-heading';

// Status chips. Grey is context, amber is waiting on you, solid red is an emergency.
const TONES = {
  neutral: 'chip',
  waiting: 'chip chip-part',
  danger: 'chip chip-solid',
  good: 'chip chip-good',
  brand: 'chip chip-brand',
};

export const Badge: React.FC<{tone: keyof typeof TONES; children: React.ReactNode}> = ({
  tone,
  children,
}) => <span className={TONES[tone]}>{children}</span>;

/** One choice in a row of filters, types or tabs. */
export const Pick: React.FC<
  React.ButtonHTMLAttributes<HTMLButtonElement> & {active: boolean; key?: React.Key}
> = ({active, className = '', ...rest}) => (
  <button
    type="button"
    aria-pressed={active}
    {...rest}
    className={`text-choice ${className}`}
  />
);

/** Keep all choices visible on small screens. */
export const PickRow: React.FC<{label: string; children: React.ReactNode}> = ({label, children}) => (
  <div
    role="group"
    aria-label={label}
    className="flex flex-wrap gap-x-2 py-1"
  >
    {children}
  </div>
);

/** One line of a receipt: name on the left, value on the right. */
export const Line: React.FC<{label: React.ReactNode; children: React.ReactNode}> = ({
  label,
  children,
}) => (
  <div className="flex items-baseline justify-between gap-4 py-3">
    <dt className="text-label text-subtext">{label}</dt>
    <dd className="money text-right text-label font-medium text-heading">{children}</dd>
  </div>
);

/** The unit's number, like the one on its door. A red wash means rent is owed. */
export const Door: React.FC<{number: string; owes?: boolean; onCard?: boolean}> = ({
  number,
  owes = false,
  onCard = false,
}) => (
  <span
    className={`door grid min-h-11 min-w-14 shrink-0 place-items-center rounded-control px-2 text-copy ${
      owes ? 'bg-danger-soft text-danger' : 'bg-neutral text-heading'
    }`}
  >
    <span className="sr-only">Unit </span>
    {number}
    {owes && <span className="sr-only">, rent owed</span>}
  </span>
);

interface PageProps {
  title: string;
  subtitle?: React.ReactNode;
  /** Secondary actions beside the title. */
  tools?: React.ReactNode;
  /** The main action. */
  action?: React.ReactNode;
  children: React.ReactNode;
}

export const Page: React.FC<PageProps> = ({title, subtitle, tools, action, children}) => (
  <div className="flex flex-1 flex-col">
    <header className="mb-8 flex flex-wrap items-start justify-between gap-x-6 gap-y-4">
      <div className="min-w-0">
        <h1 className="text-display">{title}</h1>
        {subtitle && <p className="mt-2 text-copy text-subtext">{subtitle}</p>}
      </div>
      {(tools || action) && (
        <div className="flex flex-wrap gap-2">
          {tools}
          {action}
        </div>
      )}
    </header>
    {children}
  </div>
);
