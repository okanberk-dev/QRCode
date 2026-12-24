'use client';

// Publishing and pausing the card (§60, §61): their own buttons, saved at
// once, apart from the fields of the programme.
import { useState } from 'react';
import { Loader2 } from 'lucide-react';
import { useConfirmDialog } from '@/components/ui';
import { PublishTerms } from './ProgramFields';
import { draftFromProgram, loyaltyMessage, saveProgram, type ProgramDto, type StatsDto } from './loyalty-client';

interface Props {
  locale: 'tr' | 'en';
  restaurantId: string;
  program: ProgramDto;
  onSaved: (program: ProgramDto, stats: StatsDto) => void;
}

/** On every tab while customers cannot use the card. */
export function PublishCard({ locale, restaurantId, program, onSaved, canManage }: Props & { canManage: boolean }) {
  const tr = locale === 'tr';
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const publish = async () => {
    setBusy(true);
    setError(null);
    try {
      const res = await saveProgram(restaurantId, draftFromProgram(program), true);
      onSaved(res.program, res.stats);
    } catch (err) {
      setError(loyaltyMessage(err, locale));
      setBusy(false);
    }
  };
  return (
    <section className="bz-card p-5 sm:p-6" aria-labelledby="loyalty-publish">
      <div className="flex flex-wrap items-center justify-between gap-x-6 gap-y-4">
        <div className="min-w-0 flex-1 basis-[260px]">
          <h2 id="loyalty-publish" className="pn-card-title text-pn-ink">
            {tr ? 'Kart yayında değil' : 'The card is not published'}
          </h2>
          <p className="mt-1 text-[14px] leading-[1.55] text-pn-muted">
            {tr ? 'Müşteriler katılamaz, kasada işlem yapılamaz.' : 'Customers cannot join and nothing can be added at the counter.'}{' '}
            {!canManage && (tr ? 'Kartı işletme sahibi ya da yönetici yayınlar.' : 'The owner or a manager publishes it.')}
          </p>
        </div>
        {canManage && (
          <button type="button" className="bz-btn-primary max-sm:w-full" disabled={busy} aria-busy={busy || undefined} onClick={() => void publish()}>
            {busy && <Loader2 size={16} className="animate-spin" aria-hidden="true" />}
            {tr ? 'Kartı yayınla' : 'Publish the card'}
          </button>
        )}
      </div>
      {canManage && <PublishTerms locale={locale} className="mt-3" />}
      {error && (
        <p role="alert" className="mt-3 text-[14px] text-pn-negative">
          {error}
        </p>
      )}
    </section>
  );
}

/** The last line of the "Program" tab. */
export function PauseCard({ locale, restaurantId, program, onSaved }: Props) {
  const tr = locale === 'tr';
  const [confirm, ask] = useConfirmDialog();
  const [error, setError] = useState<string | null>(null);
  return (
    <div className="flex flex-wrap items-center gap-x-4 px-1">
      <button
        type="button"
        className="inline-flex min-h-[44px] items-center text-[14px] text-pn-ink underline underline-offset-4"
        onClick={() =>
          ask({
            title: tr ? 'Kart duraklatılsın mı?' : 'Pause the card?',
            body: tr
              ? 'Yeniden yayınlayana kadar müşteriler katılamaz, kasada işlem yapılamaz. Üyeler ve bakiyeleri kalır.'
              : 'Until you publish it again customers cannot join and nothing can be added at the counter. Members and balances stay.',
            confirmLabel: tr ? 'Kartı duraklat' : 'Pause the card',
            cancelLabel: tr ? 'Vazgeç' : 'Cancel',
            onConfirm: async () => {
              setError(null);
              try {
                const res = await saveProgram(restaurantId, draftFromProgram(program), false);
                onSaved(res.program, res.stats);
              } catch (err) {
                setError(loyaltyMessage(err, locale));
              }
            },
          })
        }
      >
        {tr ? 'Kartı duraklat' : 'Pause the card'}
      </button>
      {error && (
        <p role="alert" className="text-[14px] text-pn-negative">
          {error}
        </p>
      )}
      {confirm}
    </div>
  );
}
