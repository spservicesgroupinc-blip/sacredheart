import React from 'react';
import {WifiOff} from 'lucide-react';
import {useOnlineStatus} from '../hooks/useOnlineStatus';

export const OfflineIndicator: React.FC = () => {
  const isOnline = useOnlineStatus();

  if (isOnline) return null;

  return (
    <div
      role="status"
      aria-live="polite"
      className="no-print fixed bottom-36 left-4 z-30 flex items-center gap-2 rounded-control border border-warning bg-warning-soft px-4 py-3 text-label font-medium text-warning lg:right-6 lg:bottom-6 lg:left-auto"
    >
      <WifiOff className="size-5 shrink-0" aria-hidden="true" />
      <span>You’re offline. Showing the copy saved on this device.</span>
    </div>
  );
};
