import React, {useEffect, useRef, useState} from 'react';
import {registerSW} from 'virtual:pwa-register';
import {buttonClass} from './ui/controls';

export const PWAUpdatePrompt: React.FC = () => {
  const [needRefresh, setNeedRefresh] = useState(false);
  const updateSWRef = useRef<((reloadPage?: boolean) => Promise<void>) | null>(null);

  useEffect(() => {
    if (!('serviceWorker' in navigator)) return;

    let registrationRef: ServiceWorkerRegistration | undefined;
    const updateSW = registerSW({
      immediate: true,
      onNeedRefresh() {
        setNeedRefresh(true);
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

  if (!needRefresh) {
    return null;
  }

  return (
    <div
      role="status"
      aria-live="polite"
      className="update-prompt no-print flex shrink-0 items-center justify-between gap-4 border-b border-hairline bg-surface px-4 py-1 md:ml-(--rail)"
    >
      <div className="min-w-0">
        <p className="text-label font-semibold text-heading">
          App update ready
        </p>
        <p className="text-meta text-subtext">
          Refresh to load the latest version.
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

          }}
          aria-label="Dismiss notification"
          className="min-h-11 rounded-control px-3 text-label font-semibold text-heading underline underline-offset-4"
        >
          Close
        </button>
      </div>
    </div>
  );
};
