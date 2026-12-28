import React from 'react';
import {useOnlineStatus} from '../hooks/useOnlineStatus';

export const OfflineIndicator: React.FC = () => {
  const isOnline = useOnlineStatus();

  if (isOnline) return null;

  return (
    <div
      role="status"
      aria-live="polite"
      className="no-print fixed inset-x-0 bottom-(--nav-h) z-30 flex items-center gap-2 border-t border-danger/30 bg-danger-soft px-4 py-3 text-label font-medium text-danger md:bottom-0"
    >
      <span>You’re offline. Reconnect before sending messages or recording payments.</span>
    </div>
  );
};
