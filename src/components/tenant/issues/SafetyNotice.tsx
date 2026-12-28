import React from 'react';
import {SAFETY} from '../../../lib/danger';

/** Works with no signal and before anything is sent. */
export const SafetyNotice: React.FC<{note?: string}> = ({note}) => (
  <div role="alert" className="rounded-control bg-emergency p-4 text-on-emergency">
    <p className="text-section font-semibold">{SAFETY}</p>
    {note && <p className="mt-2 text-label">{note}</p>}
    <a
      href="tel:911"
      className="mt-3 flex min-h-12 items-center justify-center rounded-control bg-on-emergency px-4 text-copy font-semibold text-emergency"
    >
      Call 911
    </a>
  </div>
);
