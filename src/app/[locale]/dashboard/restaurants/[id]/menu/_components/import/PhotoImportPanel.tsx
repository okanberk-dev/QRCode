'use client';

import { AlertCircle, Camera, CheckCircle2, Loader2, X } from 'lucide-react';
import { useMenuCopy } from '../kit/useMenuCopy';
import type { PhotoImportResult, PhotoImportState } from './usePhotoImport';

/** "Fotoğraftan oku" — the button that opens the file picker (call `open()` from its click). */
export function PhotoImportButton({
  onClick,
  disabled,
  label,
  className = '',
}: {
  onClick: () => void;
  disabled?: boolean;
  label?: string;
  className?: string;
}) {
  const copy = useMenuCopy();
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      className={`bz-btn min-h-11 pointer-fine:min-h-9 ${className}`}
    >
      <Camera size={14} strokeWidth={2} aria-hidden="true" />
      {label ?? copy.photoImport.button}
    </button>
  );
}

/** While reading: spinner + "Vazgeç". After a failure: the reason + "Başka fotoğraf seç". */
export function PhotoImportStatus({
  state,
  onCancel,
  onRetry,
  onDismiss,
}: {
  state: PhotoImportState;
  onCancel: () => void;
  onRetry: () => void;
  onDismiss: () => void;
}) {
  const copy = useMenuCopy();
  const p = copy.photoImport;
  if (state.phase === 'reading') {
    return (
      <div role="status" aria-live="polite" className="flex items-start gap-3 rounded-[18px] bg-pn-canvas p-3.5 sm:p-4">
        <span className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-pn-accent text-white" aria-hidden="true">
          <Loader2 size={17} strokeWidth={2} className="animate-spin motion-reduce:animate-none" />
        </span>
        <span className="min-w-0 flex-1">
          <span className="block text-[14px] font-medium text-pn-ink">
            {state.isPdf ? p.readingPdf : state.files > 1 ? copy.fmt.photoImport.reading(state.files) : p.reading}
          </span>
          <span className="mt-0.5 block text-[13px] leading-snug text-pn-muted">{p.readingHint}</span>
        </span>
        <button type="button" onClick={onCancel} className="bz-btn bz-btn-sm min-h-11 shrink-0 pointer-fine:min-h-8">
          {p.cancel}
        </button>
      </div>
    );
  }
  if (state.phase === 'error') {
    return (
      <div role="alert" className="flex items-start gap-3 rounded-[18px] bg-pn-negative-soft p-3.5 sm:p-4">
        <AlertCircle size={18} strokeWidth={2} className="mt-0.5 shrink-0 text-pn-negative" aria-hidden="true" />
        <span className="min-w-0 flex-1 text-[13px] leading-snug text-pn-negative">{state.message}</span>
        <span className="flex shrink-0 items-center gap-1">
          <button type="button" onClick={onRetry} className="bz-btn bz-btn-sm min-h-11 pointer-fine:min-h-8">
            {p.retry}
          </button>
          <button
            type="button"
            onClick={onDismiss}
            aria-label={p.close}
            className="inline-flex h-11 w-11 items-center justify-center rounded-full text-pn-negative hover:bg-white/60 pointer-fine:h-8 pointer-fine:w-8"
          >
            <X size={14} strokeWidth={2} aria-hidden="true" />
          </button>
        </span>
      </div>
    );
  }
  return null;
}

/** After a read: what was found, what needs a look, and the reminder to check before adding. */
export function PhotoImportResultNote({ result, onDismiss }: { result: PhotoImportResult; onDismiss?: () => void }) {
  const copy = useMenuCopy();
  const p = copy.photoImport;
  const f = copy.fmt.photoImport;
  const notes: string[] = [];
  if (result.items === 0 && result.unpricedCount > 0) notes.push(p.noPricedItems);
  if (result.unpricedCount > 0) {
    const names = result.unpriced.join(', ') + (result.unpricedCount > result.unpriced.length ? '…' : '');
    notes.push(f.unpriced(result.unpricedCount, names));
  }
  if (result.foreignCurrency) notes.push(f.foreignCurrency(result.foreignCurrency));
  if (result.truncated) notes.push(p.truncated);
  return (
    <div role="status" className="flex items-start gap-3 rounded-[18px] bg-pn-accent-soft p-3.5 sm:p-4">
      <CheckCircle2 size={18} strokeWidth={2} className="mt-0.5 shrink-0 text-pn-ink" aria-hidden="true" />
      <div className="min-w-0 flex-1 space-y-1 text-[13px] leading-snug text-pn-ink">
        {result.items > 0 && <p className="font-medium">{f.read(result.categories, result.items)}</p>}
        {notes.map((n) => (
          <p key={n} className="text-pn-muted">
            {n}
          </p>
        ))}
        <p className="text-pn-muted">{p.check}</p>
      </div>
      {onDismiss && (
        <button
          type="button"
          onClick={onDismiss}
          aria-label={p.close}
          className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-full text-pn-ink hover:bg-white/60 pointer-fine:h-8 pointer-fine:w-8"
        >
          <X size={14} strokeWidth={2} aria-hidden="true" />
        </button>
      )}
    </div>
  );
}
