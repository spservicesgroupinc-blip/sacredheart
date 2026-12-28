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

  const maxKnobPercent = 82;

  return (
    <div className="space-y-1.5">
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
        className={`relative h-[52px] w-full rounded-[10px] select-none touch-none overflow-hidden border focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-red-500 ${
          disabled
            ? 'opacity-50 cursor-not-allowed bg-slate-100 dark:bg-slate-800 border-slate-200 dark:border-slate-700'
            : isRed
              ? 'cursor-grab active:cursor-grabbing bg-red-50 dark:bg-red-950/40 border-red-200 dark:border-red-900/70'
              : 'cursor-grab active:cursor-grabbing bg-amber-50 dark:bg-amber-950/40 border-amber-200 dark:border-amber-900/70'
        }`}
      >
        <div
          className={`absolute inset-y-0 left-0 ${
            isRed ? 'bg-red-600/15 dark:bg-red-500/25' : 'bg-amber-500/20'
          }`}
          style={{
            width: `${Math.min(100, progress * 100 + 14)}%`,
            transition: dragging ? 'none' : 'width 320ms cubic-bezier(0.22, 1, 0.36, 1)',
          }}
        />

        <div className="absolute inset-0 flex items-center justify-center pointer-events-none px-14">
          <span
            className={`text-sm font-semibold truncate ${
              isRed
                ? 'text-red-700 dark:text-red-300'
                : 'text-amber-800 dark:text-amber-300'
            }`}
          >
            {confirmed ? confirmedLabel : label}
          </span>
        </div>

        <div
          className={`absolute top-1 left-1 w-11 h-11 rounded-[8px] flex items-center justify-center text-white shadow-sm ${
            confirmed
              ? 'bg-emerald-600'
              : isRed
                ? 'bg-red-600'
                : 'bg-amber-600'
          }`}
          style={{
            left: `calc(4px + ${progress} * (100% - 52px))`,
            transition: dragging ? 'none' : 'left 320ms cubic-bezier(0.22, 1, 0.36, 1)',
          }}
        >
          {confirmed ? <Check className="w-5 h-5" /> : <ArrowRight className="w-5 h-5" />}
        </div>
      </div>
      <div className="flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
        <span>Drag slider right to confirm</span>
        <button
          type="button"
          disabled={disabled || confirmed}
          onClick={completeAction}
          className="underline hover:text-slate-800 dark:hover:text-slate-200 disabled:opacity-40"
        >
          Or click to confirm
        </button>
      </div>
    </div>
  );
};
