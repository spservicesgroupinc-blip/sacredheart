import React, {useEffect, useRef, useState} from 'react';
import {X} from 'lucide-react';
import {registerSW} from 'virtual:pwa-register';
import {buttonClass} from './ui/controls';

export const PWAUpdatePrompt: React.FC = () => {
  const [needRefresh, setNeedRefresh] = useState(false);
  const [offlineReady, setOfflineReady] = useState(false);
  const updateSWRef = useRef<((reloadPage?: boolean) => Promise<void>) | null>(null);

  useEffect(() => {
    if (!('serviceWorker' in navigator)) return;

    let registrationRef: ServiceWorkerRegistration | undefined;
    const updateSW = registerSW({
      immediate: true,
      onNeedRefresh() {
        setNeedRefresh(true);
      },
      onOfflineReady() {
        setOfflineReady(true);
        window.setTimeout(() => setOfflineReady(false), 3600);
      },
      onRegisteredSW(_swUrl, registration) {
        registrationRef = registration;
      },
    });
    updateSWRef.current = updateSW;

    // Check smoothly for updates when user returns to an installed desktop/mobile PWA window
    const checkOnFocus = () => {
      if (document.visibilityState === 'visible') {
        registrationRef?.update().catch(() => {
          // ignore offline update check failures
        });
      }
    };
    document.addEventListener('visibilitychange', checkOnFocus);

    return () => {
      document.removeEventListener('visibilitychange', checkOnFocus);
    };
  }, []);

  if (!needRefresh && !offlineReady) {
    return null;
  }

  return (
    <div
      role="status"
      aria-live="polite"
      className="no-print fixed right-4 bottom-36 left-4 z-30 flex animate-stagger-in items-center justify-between gap-4 rounded-control border border-control bg-surface py-2 pr-2 pl-4 sm:right-auto sm:max-w-sm lg:right-6 lg:bottom-6 lg:left-auto"
    >
      <div className="min-w-0">
        <p className="text-label font-semibold text-heading">
          {needRefresh ? 'App update ready' : 'Ready for offline use'}
        </p>
        <p className="text-meta text-subtext">
          {needRefresh ? 'Refresh to load the latest version.' : 'Saved on this device.'}
        </p>
      </div>
      <div className="flex shrink-0 items-center gap-1">
        {needRefresh && (
          <button
            type="button"
            onClick={() => updateSWRef.current?.(true)}
            className={buttonClass('secondary')}
          >
            Update
          </button>
        )}
        <button
          type="button"
          onClick={() => {
            setNeedRefresh(false);
            setOfflineReady(false);
          }}
          aria-label="Dismiss notification"
          className="grid size-11 place-items-center rounded-control text-subtext hover:bg-neutral"
        >
          <X className="size-5" aria-hidden="true" />
        </button>
      </div>
    </div>
  );
};
