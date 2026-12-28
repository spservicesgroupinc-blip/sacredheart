import React from 'react';
import {useOnlineStatus} from '../hooks/useOnlineStatus';

export const OfflineIndicator: React.FC = () => {
  const isOnline = useOnlineStatus();

  if (isOnline) return null;

  return (
    <div
      role="status"
      aria-live="polite"
      className="no-print fixed bottom-36 left-4 z-30 flex items-center gap-2 rounded-control border border-warning bg-warning-soft px-4 py-3 text-label font-medium text-warning md:right-6 md:bottom-6 md:left-auto"
    >
      <span>You’re offline. Reconnect before sending messages or recording payments.</span>
    </div>
  );
};
