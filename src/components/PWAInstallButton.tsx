import React, {useState} from 'react';
import {Download, Share} from 'lucide-react';
import {usePWAInstall} from '../hooks/usePWAInstall';
import {buttonClass} from './ui/controls';
import {Sheet} from './ui/Sheet';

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

  const steps: React.ReactNode[] =
    platform === 'ios'
      ? [
          <>
            Tap the <Share className="inline size-5 align-text-bottom" aria-hidden="true" />{' '}
            <strong>Share</strong> button in your Safari toolbar.
          </>,
          <>
            Scroll down and tap <strong>Add to Home Screen</strong>, then confirm <strong>Add</strong>.
          </>,
        ]
      : platform === 'android'
        ? [
            <>
              Tap the Chrome or Edge menu (<strong>⋮</strong>) in the upper-right corner.
            </>,
            <>
              Tap <strong>Install app</strong> (or <strong>Add to Home screen</strong>).
            </>,
          ]
        : [
            <>
              In Chrome or Edge, click the <strong>Install</strong> icon on the right side of the
              address bar. You can also open the <strong>⋮</strong> menu, then{' '}
              <strong>Cast, save, and share</strong>, then <strong>Install Keystone PM</strong>.
            </>,
            <>
              In Safari on a Mac, open the <strong>File</strong> menu and choose{' '}
              <strong>Add to Dock</strong>.
            </>,
          ];

  return (
    <>
      <button
        type="button"
        onClick={handleTrigger}
        aria-label={buttonLabel}
        title={buttonLabel}
        className={
          iconOnly
            ? 'grid size-11 place-items-center rounded-control text-on-ink-muted'
            : compact
              ? buttonClass('secondary')
              : `flex min-h-12 items-center gap-3 rounded-control px-3 text-label font-medium whitespace-nowrap text-body hover:bg-neutral ${fullWidth ? 'w-full' : ''}`
        }
      >
        <Download className="size-5 shrink-0" aria-hidden="true" />
        {!iconOnly && <span>{buttonLabel}</span>}
      </button>

      {showGuide && (
        <Sheet
          title="Install Keystone PM"
          subtitle={
            platform === 'desktop'
              ? 'Opens in its own window and works offline'
              : 'Opens full screen from your home screen'
          }
          closeLabel="Close install guide"
          onClose={() => setShowGuide(false)}
        >
          {(close) => (
            <>
              <ol className="list-decimal space-y-4 py-4 pl-6 text-label marker:font-semibold marker:text-accent">
                {steps.map((step, i) => (
                  <li key={i} className="pl-2">
                    {step}
                  </li>
                ))}
              </ol>
              <button type="button" onClick={close} className={buttonClass('primary', 'w-full')}>
                Got It
              </button>
            </>
          )}
        </Sheet>
      )}
    </>
  );
};
