import React, {useEffect, useState} from 'react';
import {Download, Monitor, Share, Smartphone, X} from 'lucide-react';
import {usePWAInstall} from '../hooks/usePWAInstall';

interface PWAInstallButtonProps {
  compact?: boolean;
  fullWidth?: boolean;
  iconOnly?: boolean;
}

export const PWAInstallButton: React.FC<PWAInstallButtonProps> = ({
  compact = false,
  fullWidth = false,
  iconOnly = false,
}) => {
  const {isInstallable, isInstalled, isIOS, platform, install} = usePWAInstall();
  const [showGuide, setShowGuide] = useState(false);

  useEffect(() => {
    if (!showGuide) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setShowGuide(false);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [showGuide]);

  if (isInstalled) {
    return null;
  }

  const handleTrigger = async () => {
    if (isInstallable) {
      await install();
      return;
    }
    setShowGuide(true);
  };

  const buttonLabel = isIOS
    ? 'Add to Home Screen'
    : platform === 'desktop'
      ? 'Install Desktop App'
      : 'Install App';

  return (
    <>
      <button
        type="button"
        onClick={handleTrigger}
        aria-label={buttonLabel}
        title={buttonLabel}
        className={`inline-flex items-center justify-center gap-2 rounded-[10px] font-medium text-sm whitespace-nowrap shrink-0 spring-transition active:scale-[0.97] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-500 ${
          iconOnly
            ? 'min-w-[44px] min-h-[44px] text-[#0F766E] dark:text-[#2DD4BF] hover:bg-teal-50 dark:hover:bg-teal-500/15'
            : `min-h-[44px] ${fullWidth ? 'w-full' : ''} ${
                compact
                  ? 'px-3.5 py-2 border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-800 dark:text-slate-100 hover:bg-slate-50 dark:hover:bg-slate-700'
                  : 'px-4 py-2.5 bg-[#0F766E] hover:bg-[#115E59] dark:bg-[#14B8A6] dark:hover:bg-[#0D9488] text-white dark:text-slate-950'
              }`
        }`}
      >
        <Download className="w-4 h-4 shrink-0" />
        {!iconOnly && <span>{buttonLabel}</span>}
      </button>

      {showGuide && (
        <div
          className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-slate-950/60 p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="pwa-install-guide-title"
          onClick={(e) => {
            if (e.target === e.currentTarget) setShowGuide(false);
          }}
        >
          <div className="w-full max-w-md rounded-2xl bg-white dark:bg-[#1E293B] border border-slate-200 dark:border-[#2B3952] p-6 pb-safe animate-sheet-up">
            <div className="flex items-start justify-between gap-4">
              <div className="flex items-center gap-3">
                <div className="w-11 h-11 rounded-[10px] bg-teal-50 dark:bg-teal-500/15 text-[#0F766E] dark:text-[#2DD4BF] flex items-center justify-center shrink-0">
                  {platform === 'desktop' ? (
                    <Monitor className="w-5 h-5" />
                  ) : (
                    <Smartphone className="w-5 h-5" />
                  )}
                </div>
                <div>
                  <h3
                    id="pwa-install-guide-title"
                    className="text-lg font-semibold text-slate-900 dark:text-slate-50"
                  >
                    Install Keystone PM
                  </h3>
                  <p className="text-sm text-slate-500 dark:text-slate-400">
                    {platform === 'desktop'
                      ? 'Run as a fast standalone desktop app with offline caching'
                      : 'Launch full-screen from your phone home screen'}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setShowGuide(false)}
                aria-label="Close install guide"
                className="min-w-[44px] min-h-[44px] -mr-2 -mt-2 flex items-center justify-center rounded-[10px] text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-slate-800 spring-transition"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="mt-5 space-y-3 text-sm text-slate-700 dark:text-slate-300">
              {platform === 'ios' ? (
                <>
                  <div className="flex items-start gap-3 py-2 border-b border-slate-100 dark:border-slate-700/60">
                    <span className="font-mono-num text-xs font-semibold text-[#0F766E] dark:text-[#2DD4BF] mt-0.5">
                      01
                    </span>
                    <p>
                      Tap the <Share className="inline w-4 h-4 mx-0.5 -mt-0.5" /> <strong>Share</strong> button in your Safari toolbar.
                    </p>
                  </div>
                  <div className="flex items-start gap-3 py-2">
                    <span className="font-mono-num text-xs font-semibold text-[#0F766E] dark:text-[#2DD4BF] mt-0.5">
                      02
                    </span>
                    <p>
                      Scroll down and tap <strong>Add to Home Screen</strong>, then confirm <strong>Add</strong>.
                    </p>
                  </div>
                </>
              ) : platform === 'android' ? (
                <>
                  <div className="flex items-start gap-3 py-2 border-b border-slate-100 dark:border-slate-700/60">
                    <span className="font-mono-num text-xs font-semibold text-[#0F766E] dark:text-[#2DD4BF] mt-0.5">
                      01
                    </span>
                    <p>
                      Tap the Chrome or Edge menu (<strong>⋮</strong>) in the upper-right corner.
                    </p>
                  </div>
                  <div className="flex items-start gap-3 py-2">
                    <span className="font-mono-num text-xs font-semibold text-[#0F766E] dark:text-[#2DD4BF] mt-0.5">
                      02
                    </span>
                    <p>
                      Tap <strong>Install app</strong> (or <strong>Add to Home screen</strong>) for instant full-screen launch and offline access.
                    </p>
                  </div>
                </>
              ) : (
                <>
                  <div className="flex items-start gap-3 py-2 border-b border-slate-100 dark:border-slate-700/60">
                    <span className="font-mono-num text-xs font-semibold text-[#0F766E] dark:text-[#2DD4BF] mt-0.5">
                      01
                    </span>
                    <p>
                      In Chrome or Edge, click the <strong>Install</strong> icon on the right side of the address bar (or open <strong>⋮ → Cast, save, and share → Install Keystone PM</strong>).
                    </p>
                  </div>
                  <div className="flex items-start gap-3 py-2">
                    <span className="font-mono-num text-xs font-semibold text-[#0F766E] dark:text-[#2DD4BF] mt-0.5">
                      02
                    </span>
                    <p>
                      On macOS Safari, choose <strong>File → Add to Dock</strong> to launch Keystone PM in its own standalone window.
                    </p>
                  </div>
                </>
              )}
            </div>

            <button
              type="button"
              onClick={() => setShowGuide(false)}
              className="mt-6 w-full min-h-[48px] rounded-[10px] bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-950 font-medium text-sm hover:bg-slate-800 dark:hover:bg-white active:scale-[0.98] spring-transition"
            >
              Got It
            </button>
          </div>
        </div>
      )}
    </>
  );
};
