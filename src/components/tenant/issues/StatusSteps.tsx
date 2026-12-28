import React from 'react';

const STEPS = ['Received', 'Scheduled', 'Fixed'] as const;

/** Inline labels behind 2px left rules, like the steps on an owner's ticket. */
export const StatusSteps: React.FC<{status: (typeof STEPS)[number]}> = ({status}) => {
  const at = STEPS.indexOf(status);
  return (
    <ol className="mt-3 flex flex-wrap" aria-label="Repair status">
      {STEPS.map((step, i) => (
        <li
          key={step}
          aria-current={i === at ? 'step' : undefined}
          className={`border-l-2 border-hairline px-3 text-meta first:border-l-0 first:pl-0 ${
            i < at ? 'font-semibold text-heading' : i === at ? 'font-semibold text-accent' : 'text-subtext'
          }`}
        >
          {step}
        </li>
      ))}
    </ol>
  );
};
