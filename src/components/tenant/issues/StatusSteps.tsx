import React from 'react';

const STEPS = ['Received', 'Scheduled', 'Fixed'] as const;

export const StatusSteps: React.FC<{status: (typeof STEPS)[number]}> = ({status}) => {
  const at = STEPS.indexOf(status);
  return (
    <ol className="status-steps" aria-label="Repair status">
      {STEPS.map((step, i) => (
        <li key={step} data-done={i <= at || undefined} aria-current={i === at ? 'step' : undefined}>
          {step}
        </li>
      ))}
    </ol>
  );
};
