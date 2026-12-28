import React, {useRef, useState} from 'react';
import {ArrowRight, Check} from 'lucide-react';

interface SwipeToConfirmProps {
  label: string;
  confirmedLabel?: string;
  variant?: 'destructive' | 'warning';
  disabled?: boolean;
  onConfirm: () => void;
}

/**
 * Deliberate swipe-to-confirm slider for high-impact actions
 * (e.g., enabling Block Online Payments kill switch or resetting database).
 * Supports pointer drag AND accessible keyboard / click-hold confirmation fallback.
 */
export const SwipeToConfirm: React.FC<SwipeToConfirmProps> = ({
  label,
  confirmedLabel = 'Confirmed',
  variant = 'destructive',
  disabled = false,
  onConfirm,
}) => {
  const trackRef = useRef<HTMLDivElement>(null);
  const [progress, setProgress] = useState(0);
  const [dragging, setDragging] = useState(false);
  const [confirmed, setConfirmed] = useState(false);

  const isRed = variant === 'destructive';

  const completeAction = () => {
    setConfirmed(true);
    setProgress(1);
    onConfirm();
    window.setTimeout(() => {
      setConfirmed(false);
      setProgress(0);
    }, 1200);
  };

  const updateFromClientX = (clientX: number) => {
    const track = trackRef.current;
    if (!track) return 0;
    const rect = track.getBoundingClientRect();
    const knobSize = 44;
    const maxTravel = Math.max(1, rect.width - knobSize - 8);
    const offset = Math.min(maxTravel, Math.max(0, clientX - rect.left - knobSize / 2 - 4));
    const ratio = offset / maxTravel;
    setProgress(ratio);
    return ratio;
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (disabled || confirmed) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    setDragging(true);
    updateFromClientX(e.clientX);
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!dragging || disabled || confirmed) return;
    const ratio = updateFromClientX(e.clientX);
    if (ratio >= 0.88) {
      setDragging(false);
      completeAction();
    }
  };

  const handlePointerUp = () => {
    if (!dragging) return;
    setDragging(false);
    if (progress >= 0.85) {
      completeAction();
    } else {
      setProgress(0);
    }
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLDivElement>) => {
    if (disabled || confirmed) return;
    if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault();
      completeAction();
    }
  };

  return (
    <div>
      <div
        ref={trackRef}
        role="slider"
        tabIndex={disabled ? -1 : 0}
        aria-label={label}
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={Math.round(progress * 100)}
        aria-disabled={disabled}
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerUp}
        onPointerCancel={handlePointerUp}
        onKeyDown={handleKeyDown}
        className={`relative h-14 w-full touch-none overflow-hidden rounded-control border select-none ${
          disabled
            ? 'cursor-not-allowed border-hairline bg-neutral text-subtext opacity-55'
            : isRed
              ? 'cursor-grab border-danger bg-danger-soft text-danger active:cursor-grabbing'
              : 'cursor-grab border-warning bg-warning-soft text-warning active:cursor-grabbing'
        }`}
      >
        <div className="pointer-events-none absolute inset-0 flex items-center justify-center pr-3 pl-14">
          <span className="truncate text-label font-semibold">{confirmed ? confirmedLabel : label}</span>
        </div>

        {/* The rail is as wide as the knob's travel, so 100% of it is a full swipe. */}
        <div
          className="pointer-events-none absolute inset-y-1 right-13 left-1"
          style={{
            transform: `translateX(${progress * 100}%)`,
            transition: dragging ? 'none' : 'transform 320ms cubic-bezier(0.22, 1, 0.36, 1)',
          }}
        >
          <div
            className={`grid h-full w-11 place-items-center rounded-control text-surface ${
              confirmed ? 'bg-success' : isRed ? 'bg-danger' : 'bg-warning'
            }`}
          >
            {confirmed ? (
              <Check className="size-5" aria-hidden="true" />
            ) : (
              <ArrowRight className="size-5" aria-hidden="true" />
            )}
          </div>
        </div>
      </div>
      <button
        type="button"
        disabled={disabled || confirmed}
        onClick={completeAction}
        className="-ml-2 min-h-11 rounded-control px-2 text-label font-medium whitespace-nowrap text-body underline underline-offset-4"
      >
        Or click to confirm
      </button>
    </div>
  );
};
