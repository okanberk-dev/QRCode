'use client';

import { useEffect, useId, useRef, useState, type MouseEvent, type ReactNode } from 'react';
import { X } from 'lucide-react';

const LEAVE_MS = 160;

/**
 * A sheet from the bottom of a phone, a window on a wide screen. The
 * browser's own <dialog>: it keeps the focus inside, closes with Escape and
 * with the back gesture of Android, and gives the focus back.
 */
export default function Sheet({
  title,
  closeLabel,
  onClose,
  children,
}: {
  title: string;
  closeLabel: string;
  onClose: () => void;
  children: ReactNode;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  const [leaving, setLeaving] = useState(false);
  const titleId = useId();

  useEffect(() => {
    const dialog = ref.current;
    if (dialog && !dialog.open) dialog.showModal();
  }, []);

  useEffect(() => {
    if (!leaving) return;
    const timer = window.setTimeout(onClose, LEAVE_MS);
    return () => window.clearTimeout(timer);
  }, [leaving, onClose]);

  return (
    <dialog
      ref={ref}
      className="sp-sheet"
      aria-labelledby={titleId}
      data-leaving={leaving || undefined}
      onCancel={(event) => {
        event.preventDefault();
        setLeaving(true);
      }}
      onClick={(event: MouseEvent<HTMLDialogElement>) => {
        // The dialog itself is only hit outside its content: on the backdrop.
        if (event.target === event.currentTarget) setLeaving(true);
      }}
    >
      <div className="sp-sheet-body">
        <div className="sp-sheet-head">
          <h2 id={titleId} className="min-w-0 text-[20px] leading-[1.2]">
            {title}
          </h2>
          <button type="button" className="sp-round" onClick={() => setLeaving(true)} aria-label={closeLabel}>
            <X size={18} aria-hidden="true" />
          </button>
        </div>
        {children}
      </div>
    </dialog>
  );
}
