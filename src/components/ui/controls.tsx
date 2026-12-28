import React from 'react';

const LOOKS = {
  primary: 'bg-primary text-on-primary hover:bg-primary-pressed',
  secondary: 'bg-neutral text-heading hover:bg-hairline',
  danger: 'border border-danger bg-danger-soft text-danger',
  ghost: 'text-heading underline underline-offset-4 hover:bg-neutral',
  // On the black panel only.
  brand: 'bg-brand text-on-brand hover:bg-brand-pressed',
  dark: 'bg-ink-raised text-on-ink hover:bg-ink',
};

export const buttonClass = (look: keyof typeof LOOKS = 'primary', extra = '') =>
  `inline-flex min-h-12 items-center justify-center gap-2 rounded-control px-4 text-label font-semibold whitespace-nowrap select-none transition-transform duration-150 ease-settle active:scale-[0.97] ${LOOKS[look]} ${extra}`;

export const inputClass = (invalid = false) =>
  `block min-h-12 w-full min-w-0 rounded-control border bg-surface px-3 py-2 text-label text-heading placeholder:text-subtext ${
    invalid ? 'border-danger' : 'border-control'
  }`;

export const labelClass = 'mb-1 block text-label font-medium text-heading';

// Plain blocks. Black is waiting on you; red is an emergency.
const TONES = {
  neutral: 'bg-neutral text-heading',
  waiting: 'bg-primary text-on-primary',
  danger: 'bg-danger text-surface',
};

export const Badge: React.FC<{tone: keyof typeof TONES; children: React.ReactNode}> = ({
  tone,
  children,
}) => (
  <span
    className={`inline-flex items-center gap-1 rounded-control px-2 py-1 text-meta font-semibold whitespace-nowrap ${TONES[tone]}`}
  >
    {children}
  </span>
);

/** One choice in a row of filters, types or tabs. */
export const Pick: React.FC<
  React.ButtonHTMLAttributes<HTMLButtonElement> & {active: boolean; key?: React.Key}
> = ({active, className = '', ...rest}) => (
  <button
    type="button"
    aria-pressed={active}
    {...rest}
    className={`inline-flex min-h-11 shrink-0 items-center justify-center gap-2 rounded-control px-4 text-label font-medium whitespace-nowrap ${
      active
        ? 'bg-primary text-on-primary'
        : 'bg-neutral text-heading hover:bg-hairline'
    } ${className}`}
  />
);

/** A row of Picks. It scrolls sideways on a narrow phone instead of wrapping. */
export const PickRow: React.FC<{label: string; children: React.ReactNode}> = ({label, children}) => (
  <div
    role="group"
    aria-label={label}
    className="no-bar -mx-4 flex gap-2 overflow-x-auto px-4 py-1 sm:mx-0 sm:flex-wrap sm:px-0"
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

/** The unit's number, like the one on its door. Orange means rent is owed. */
export const Door: React.FC<{number: string; owes?: boolean; onCard?: boolean}> = ({
  number,
  owes = false,
  onCard = false,
}) => (
  <span
    className={`door grid h-14 min-w-16 shrink-0 place-items-center rounded-control px-2 text-title ${
      owes ? 'bg-brand text-on-brand' : onCard ? 'bg-neutral text-heading' : 'bg-surface text-heading'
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
