"use client";

import { ReactNode, useState, useCallback } from "react";
import { Loader2 } from "lucide-react";
import { Modal } from "./Modal";

interface ConfirmDialogProps {
  open: boolean;
  title: ReactNode;
  body?: ReactNode;
  confirmLabel?: ReactNode;
  cancelLabel?: ReactNode;
  /** 'danger': red button for something that can't be undone; 'default': black. */
  variant?: "default" | "danger";
  loading?: boolean;
  onConfirm: () => void | Promise<void>;
  onCancel: () => void;
}

/**
 * Tek-tip onay modali. Yerli `confirm()` çağrılarının yerine kullanılır —
 * başlık soruyu, düğme işin adını söyler ("Sil", "Ayrıl"); süs ikonu yok.
 *
 * Kullanım:
 *   const [confirm, setConfirm] = useState(false);
 *   ...
 *   <ConfirmDialog
 *     open={confirm}
 *     title="Kod silinsin mi?"
 *     body="Basılmış kopyalar da çalışmaz."
 *     variant="danger"
 *     onConfirm={async () => { await doDelete(); setConfirm(false); }}
 *     onCancel={() => setConfirm(false)}
 *   />
 */
export function ConfirmDialog({
  open,
  title,
  body,
  confirmLabel = "Onayla",
  cancelLabel = "Vazgeç",
  variant = "default",
  loading = false,
  onConfirm,
  onCancel,
}: ConfirmDialogProps) {
  if (!open) return null;

  return (
    <Modal onClose={onCancel} size={440} title={title} ariaLabel={typeof title === "string" ? title : undefined}>
      <div className="flex flex-col gap-5">
        {body && <div className="text-[14px] leading-[1.55] text-pn-muted">{body}</div>}
        {/* Phones: two equal, thumb-sized buttons; from 640px a quiet row on the right. */}
        <div className="flex gap-2 sm:justify-end">
          <button
            type="button"
            className="bz-btn min-h-11 max-sm:flex-1 max-sm:justify-center"
            onClick={onCancel}
            disabled={loading}
          >
            {cancelLabel}
          </button>
          <button
            type="button"
            onClick={() => {
              void onConfirm();
            }}
            disabled={loading}
            aria-busy={loading || undefined}
            className={
              variant === "danger"
                ? "inline-flex min-h-11 items-center justify-center gap-2 rounded-full bg-pn-negative px-5 text-[14px] font-medium text-white transition-[background-color,transform] duration-200 hover:bg-pn-negative active:scale-[.97] disabled:cursor-not-allowed disabled:opacity-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-pn-accent focus-visible:ring-offset-2 max-sm:flex-1"
                : "bz-btn-primary min-h-11 max-sm:flex-1 max-sm:justify-center"
            }
          >
            {loading && <Loader2 size={15} className="animate-spin" aria-hidden="true" />}
            {confirmLabel}
          </button>
        </div>
      </div>
    </Modal>
  );
}

/**
 * Imperatif kullanım — useState boilerplate'inden kaçınmak için. Bir sayfada
 * birden fazla farklı onay diyaloğu varsa state ayrımı için kullanılır.
 *
 *   const [confirm, askConfirm] = useConfirmDialog();
 *   ...
 *   askConfirm({ title: '...', onConfirm: async () => ... });
 *   ...
 *   {confirm}
 */
export function useConfirmDialog() {
  const [state, setState] = useState<
    | (Omit<ConfirmDialogProps, "open" | "onCancel"> & { onCancel?: () => void })
    | null
  >(null);

  // The dialog stays open (button spinning, second click ignored) until the action settles;
  // it closes only when the action succeeded.
  const [busy, setBusy] = useState(false);

  const askConfirm = useCallback(
    (opts: Omit<ConfirmDialogProps, "open" | "onCancel"> & { onCancel?: () => void }) => {
      setState(opts);
    },
    [],
  );

  const close = useCallback(() => setState(null), []);

  const dialog = state ? (
    <ConfirmDialog
      open
      {...state}
      loading={busy}
      onConfirm={async () => {
        if (busy) return;
        setBusy(true);
        try {
          await state.onConfirm();
          setState(null);
        } finally {
          setBusy(false);
        }
      }}
      onCancel={() => {
        state.onCancel?.();
        setState(null);
      }}
    />
  ) : null;

  return [dialog, askConfirm, close] as const;
}

export default ConfirmDialog;
