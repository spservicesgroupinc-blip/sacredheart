import React, {useCallback, useEffect, useId, useRef, useState} from 'react';
import {createPortal} from 'react-dom';

interface SheetProps {
  title: string;
  subtitle?: React.ReactNode;
  closeLabel?: string;
  size?: 'narrow' | 'wide';
  /** Slides in from the right on a desktop instead of opening in the middle. */
  side?: 'right';
  onClose: () => void;
  /** Receives a function that plays the closing motion, then calls onClose. */
  children: (close: () => void) => React.ReactNode;
}

/** Slides up on a phone. Mount it to open it; focus stays inside until it closes. */
export const Sheet: React.FC<SheetProps> = ({
  title,
  subtitle,
  closeLabel = 'Close',
  size = 'narrow',
  side,
  onClose,
  children,
}) => {
  const ref = useRef<HTMLDialogElement>(null);
  const dragFrom = useRef<number | null>(null);
  const latestClose = useRef(onClose);
  latestClose.current = onClose;
  const [open, setOpen] = useState(true);
  const titleId = useId();

  useEffect(() => {
    const dialog = ref.current;
    const opener = document.activeElement as HTMLElement | null;
    if (dialog && !dialog.open) dialog.showModal();
    return () => {
      dialog?.close();
      opener?.focus?.();
    };
  }, []);

  useEffect(() => {
    if (open) return;
    const timer = window.setTimeout(() => latestClose.current(), 300);
    return () => window.clearTimeout(timer);
  }, [open]);

  // While the sheet slides away its buttons must not fire again: a double tap would save twice.
  const closing = useRef(false);
  const close = useCallback(() => {
    closing.current = true;
    setOpen(false);
  }, []);
  const ignoreWhileClosing = (e: React.SyntheticEvent) => {
    if (!closing.current) return;
    e.preventDefault();
    e.stopPropagation();
  };

  const endDrag = (e: React.PointerEvent) => {
    if (dragFrom.current === null || !ref.current) return;
    const far = e.clientY - dragFrom.current > 96;
    dragFrom.current = null;
    delete ref.current.dataset.dragging;
    if (far) close();
    else ref.current.style.removeProperty('--drag');
  };

  const shape =
    side === 'right'
      ? 'lg:my-0 lg:mr-0 lg:ml-auto lg:h-dvh lg:max-h-none lg:max-w-xl lg:rounded-none'
      : `sm:my-auto sm:rounded-sheet ${size === 'wide' ? 'sm:max-w-2xl' : 'sm:max-w-lg'}`;

  return createPortal(
    <dialog
      ref={ref}
      aria-labelledby={titleId}
      data-state={open ? 'open' : 'closed'}
      data-side={side}
      onClickCapture={ignoreWhileClosing}
      onSubmitCapture={ignoreWhileClosing}
      onKeyDown={(e) => {
        // The dialog closes itself with its own motion, so the page's Escape shortcut stays out of it.
        if (e.key === 'Escape') e.stopPropagation();
      }}
      onCancel={(e) => {
        e.preventDefault();
        close();
      }}
      onClick={(e) => {
        if (e.target === e.currentTarget) close();
      }}
      className={`sheet mx-auto mt-auto mb-0 max-h-[92dvh] w-full max-w-full overflow-y-auto overscroll-contain rounded-t-sheet border-x border-t border-rule bg-surface text-body print:border-0 sm:border-b ${shape}`}
    >
      <div className="px-4 pb-[max(1rem,env(safe-area-inset-bottom))] sm:px-6 sm:pb-6">
        <div
          className="no-print touch-none pt-2 sm:pt-4"
          onPointerDown={(e) => {
            if ((e.target as Element).closest('button') || !ref.current) return;
            dragFrom.current = e.clientY;
            ref.current.dataset.dragging = 'true';
            e.currentTarget.setPointerCapture(e.pointerId);
          }}
          onPointerMove={(e) => {
            if (dragFrom.current === null) return;
            ref.current?.style.setProperty('--drag', `${Math.max(0, e.clientY - dragFrom.current)}px`);
          }}
          onPointerUp={endDrag}
          onPointerCancel={endDrag}
        >
          <div className="mx-auto h-1 w-10 rounded-full bg-control sm:hidden" />
          <div className="flex items-start justify-between gap-4 border-b border-rule py-3">
            <div className="min-w-0">
              <h2 id={titleId} className="text-title">
                {title}
              </h2>
              {subtitle && <p className="mt-1 text-meta text-subtext">{subtitle}</p>}
            </div>
            <button
              type="button"
              aria-label={closeLabel}
              onClick={close}
              className="-mr-2 min-h-11 shrink-0 rounded-control px-2 text-label font-semibold text-heading underline-offset-4 hover:bg-neutral hover:underline"
            >
              Close
            </button>
          </div>
        </div>
        {children(close)}
      </div>
    </dialog>,
    document.body,
  );
};
