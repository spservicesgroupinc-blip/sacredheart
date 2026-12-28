import React, {useEffect, useRef, useState} from 'react';
import {RefreshCw, X} from 'lucide-react';
import {registerSW} from 'virtual:pwa-register';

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
      className="fixed bottom-20 lg:bottom-6 left-4 right-4 sm:right-auto sm:max-w-sm z-50 rounded-xl bg-white dark:bg-[#1E293B] border border-slate-200 dark:border-[#2B3952] px-4 py-3 shadow-lg flex items-center justify-between gap-3 animate-stagger-in no-print"
    >
      <div className="min-w-0">
        <p className="text-sm font-semibold text-slate-900 dark:text-slate-50">
          {needRefresh ? 'App update ready' : 'Ready for offline use'}
        </p>
        <p className="text-xs text-slate-500 dark:text-slate-400">
          {needRefresh
            ? 'Refresh to load the latest Keystone PM build.'
            : 'Cached locally for fast desktop & mobile launch.'}
        </p>
      </div>

      <div className="flex items-center gap-1.5 shrink-0">
        {needRefresh && (
          <button
            type="button"
            onClick={() => updateSWRef.current?.(true)}
            className="min-h-[40px] px-3 rounded-[10px] bg-[#0F766E] hover:bg-[#115E59] dark:bg-[#14B8A6] dark:text-slate-950 text-white text-xs font-semibold inline-flex items-center gap-1.5 active:scale-[0.97] spring-transition"
          >
            <RefreshCw className="w-3.5 h-3.5" />
            <span>Update</span>
          </button>
        )}
        <button
          type="button"
          onClick={() => {
            setNeedRefresh(false);
            setOfflineReady(false);
          }}
          aria-label="Dismiss notification"
          className="min-w-[40px] min-h-[40px] rounded-[10px] flex items-center justify-center text-slate-500 hover:bg-slate-100 dark:text-slate-400 dark:hover:bg-slate-800 spring-transition"
        >
          <X className="w-4 h-4" />
        </button>
      </div>
    </div>
  );
};
