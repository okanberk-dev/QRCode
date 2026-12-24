'use client';

// Corrects a card's balance (managers, §60): more or less, how many, and why.
// The reason is kept in the card's history.
import { useState } from 'react';
import { Loader2 } from 'lucide-react';
import { Field, Modal, Segmented } from '@/components/ui';
import { LOYALTY_LIMITS, unitLabel, type LoyaltyKind } from '@/lib/loyalty';

export default function AdjustDialog({
  locale,
  kind,
  balance,
  busy,
  error,
  onSubmit,
  onClose,
}: {
  locale: 'tr' | 'en';
  kind: LoyaltyKind;
  balance: number;
  busy: boolean;
  /** What the server said. */
  error: string | null;
  onSubmit: (delta: number, note: string) => void;
  onClose: () => void;
}) {
  const tr = locale === 'tr';
  const [way, setWay] = useState<'add' | 'take'>('add');
  const [amount, setAmount] = useState('1');
  const [note, setNote] = useState('');
  const [tried, setTried] = useState(false);
  const count = Number.parseInt(amount, 10);
  const amountError =
    !Number.isFinite(count) || count < 1
      ? tr
        ? 'Kaç tane olduğunu yazın.'
        : 'Enter how many.'
      : way === 'take' && count > balance
        ? tr
          ? `Kartta ${balance} ${unitLabel(kind, balance, locale)} var.`
          : `The card has ${balance} ${unitLabel(kind, balance, locale)}.`
        : null;
  const noteError = note.trim().length < 3 ? (tr ? 'Nedenini yazın, geçmişte görünür.' : 'Enter the reason; it shows in the history.') : null;

  const submit = () => {
    setTried(true);
    if (amountError || noteError) {
      document.getElementById(amountError ? 'adjust-amount' : 'adjust-note')?.focus();
      return;
    }
    onSubmit(way === 'add' ? count : -count, note.trim());
  };

  return (
    <Modal
      title={tr ? 'Bakiyeyi düzelt' : 'Correct the balance'}
      onClose={onClose}
      size={440}
      footer={
        <>
          <button type="button" className="bz-btn" onClick={onClose}>
            {tr ? 'Vazgeç' : 'Cancel'}
          </button>
          <button type="button" className="bz-btn-primary" disabled={busy} aria-busy={busy || undefined} onClick={submit}>
            {busy && <Loader2 size={16} className="animate-spin" aria-hidden="true" />}
            {tr ? 'Bakiyeyi düzelt' : 'Correct the balance'}
          </button>
        </>
      }
    >
      <form
        className="space-y-5"
        onSubmit={(e) => {
          e.preventDefault();
          submit();
        }}
      >
        <Segmented
          fill
          ariaLabel={tr ? 'Ne yapılacak' : 'What to do'}
          value={way}
          onChange={setWay}
          items={[
            { id: 'add', label: tr ? 'Ekle' : 'Add' },
            { id: 'take', label: tr ? 'Çıkar' : 'Take away' },
          ]}
        />
        <Field
          label={kind === 'stamps' ? (tr ? 'Kaç damga' : 'How many stamps') : tr ? 'Kaç puan' : 'How many points'}
          htmlFor="adjust-amount"
          error={tried ? amountError : null}
        >
          <input
            id="adjust-amount"
            type="text"
            inputMode="numeric"
            autoComplete="off"
            value={amount}
            onChange={(e) => setAmount(e.target.value.replace(/\D/g, '').slice(0, 6))}
            className="bz-input w-32 tabular-nums"
          />
        </Field>
        <Field label={tr ? 'Neden' : 'Reason'} htmlFor="adjust-note" error={tried ? noteError : null}>
          <input
            id="adjust-note"
            value={note}
            maxLength={LOYALTY_LIMITS.noteMax}
            onChange={(e) => setNote(e.target.value)}
            className="bz-input w-full"
            placeholder={tr ? 'Yanlış karta eklendi' : 'Added to the wrong card'}
            autoComplete="off"
            enterKeyHint="done"
          />
        </Field>
        {error && (
          <p role="alert" className="text-[13px] leading-[1.45] text-pn-negative">
            {error}
          </p>
        )}
      </form>
    </Modal>
  );
}
