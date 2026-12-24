'use client';

import { useId, type ReactNode } from 'react';
import { X } from 'lucide-react';
import { useLeaving } from './useLeaving';
import { useModalDialog } from './useModalDialog';

interface SheetProps {
  open: boolean;
  onClose: () => void;
  title: string;
  locale: 'tr' | 'en';
  children: ReactNode;
}

/**
 * A sheet from the bottom of a phone, a window on a wide screen. A <dialog>:
 * it keeps the focus inside, closes with Escape and with Android's back
 * gesture.
 */
export default function Sheet(props: SheetProps) {
  const { shown, leaving } = useLeaving(props.open, 160);
  return shown ? <OpenSheet {...props} leaving={leaving} /> : null;
}

function OpenSheet({ leaving, onClose, title, locale, children }: SheetProps & { leaving: boolean }) {
  const ref = useModalDialog();
  const titleId = useId();
  return (
    <dialog
      ref={ref}
      className="cp-sheet"
      aria-labelledby={titleId}
      data-leaving={leaving || undefined}
      onCancel={(event) => {
        event.preventDefault();
        onClose();
      }}
      onClick={(event) => {
        // The dialog itself is only hit outside its content: on the backdrop.
        if (event.target === event.currentTarget) onClose();
      }}
    >
      <div className="cp-sheet-body">
        <div className="cp-sheet-head">
          <h2 id={titleId} className="min-w-0 text-[20px] leading-[1.2]">
            {title}
          </h2>
          <button type="button" className="cp-round" onClick={onClose} aria-label={locale === 'tr' ? 'Kapat' : 'Close'}>
            <X size={18} aria-hidden="true" />
          </button>
        </div>
        {children}
      </div>
    </dialog>
  );
}
