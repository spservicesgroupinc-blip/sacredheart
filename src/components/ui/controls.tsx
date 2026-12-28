import React from 'react';

const LOOKS = {
  primary: 'bg-brand text-on-brand hover:bg-brand-pressed',
  secondary: 'border border-control bg-surface text-heading hover:bg-neutral',
  danger: 'border border-danger bg-danger-soft text-danger',
  ghost: 'text-accent hover:bg-brand-soft',
};

export const buttonClass = (look: keyof typeof LOOKS = 'primary', extra = '') =>
  `inline-flex min-h-12 items-center justify-center gap-2 rounded-control px-4 text-label font-semibold whitespace-nowrap select-none transition-transform duration-150 ease-settle active:scale-[0.97] ${LOOKS[look]} ${extra}`;

export const inputClass = (invalid = false) =>
  `block min-h-12 w-full min-w-0 rounded-control border bg-surface px-3 py-2 text-label text-heading placeholder:text-subtext ${
    invalid ? 'border-danger' : 'border-control'
  }`;

export const labelClass = 'mb-1 block text-label font-medium text-heading';

const TONES = {
  neutral: 'bg-neutral text-body',
  success: 'bg-success-soft text-success',
  warning: 'bg-warning-soft text-warning',
  danger: 'bg-danger-soft text-danger',
  info: 'bg-info-soft text-info',
};

export const Badge: React.FC<{tone: keyof typeof TONES; children: React.ReactNode}> = ({
  tone,
  children,
}) => (
  <span
    className={`inline-flex items-center gap-1 rounded-control px-2 py-1 text-meta font-medium whitespace-nowrap ${TONES[tone]}`}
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
    className={`inline-flex min-h-11 shrink-0 items-center justify-center gap-2 rounded-control border px-3 text-label font-medium whitespace-nowrap ${
      active
        ? 'border-accent bg-brand-soft text-heading'
        : 'border-control bg-surface text-body hover:bg-neutral'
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

interface PageProps {
  title: string;
  subtitle?: React.ReactNode;
  /** Secondary actions beside the title. */
  tools?: React.ReactNode;
  /** The main action: in thumb reach on a phone, top right on a desktop. */
  action?: React.ReactNode;
  children: React.ReactNode;
}

export const Page: React.FC<PageProps> = ({title, subtitle, tools, action, children}) => (
  <div className="relative flex flex-1 flex-col">
    <header
      className={`mb-6 flex flex-wrap items-start justify-between gap-4 lg:mb-8 ${action ? 'lg:pr-44' : ''}`}
    >
      <div className="min-w-0">
        <h1 className="display-tight text-display">{title}</h1>
        {subtitle && <p className="mt-1 text-label text-subtext">{subtitle}</p>}
      </div>
      {tools && <div className="flex flex-wrap gap-2">{tools}</div>}
    </header>
    {children}
    {action && (
      <div className="no-print sticky bottom-(--nav-h) z-20 -mx-4 mt-auto border-t border-hairline bg-canvas px-4 py-2 *:w-full lg:absolute lg:top-0 lg:right-0 lg:bottom-auto lg:m-0 lg:w-40 lg:border-0 lg:p-0">
        {action}
      </div>
    )}
  </div>
);
