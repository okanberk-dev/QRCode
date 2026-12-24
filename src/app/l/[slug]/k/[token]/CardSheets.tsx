'use client';

// What the sheets of the card page hold (CLAUDE.md §61): history, home
// screen, notifications, adding the card to the account, leaving.
import { useState } from 'react';
import { Share } from 'lucide-react';
import { Button, Field } from '@/components/loyalty/customer/pieces';
import { formatMemberCode, historyWords } from '@/lib/loyalty';
import type { PublicCardDto } from '@/lib/loyalty-server';
import { CARD_STORAGE_PREFIX, type PublicLocale } from '../../../loyalty-public';
import { linkCard, type LinkResult, type useCardPush } from './card-tools';

export function formatDay(iso: string | Date, locale: PublicLocale): string {
  return new Date(iso).toLocaleDateString(locale === 'tr' ? 'tr-TR' : 'en-GB', {
    day: 'numeric',
    month: 'long',
    year: 'numeric',
    timeZone: 'Europe/Istanbul',
  });
}

export function CardHistory({ card, locale }: { card: PublicCardDto; locale: PublicLocale }) {
  return (
    <ol className="divide-y divide-[color:var(--cp-line)]">
      {card.events.map((event) => {
        const { text, chip } = historyWords(event, card.program.kind, locale);
        return (
          <li key={event.id} className="flex min-h-[64px] items-center gap-3 py-2.5">
            <span className="min-w-0 flex-1">
              <span className="block text-[16px] font-medium leading-[1.35]">{text}</span>
              <span className="block text-[14px] text-[color:var(--cp-muted)]">{formatDay(event.createdAt, locale)}</span>
            </span>
            {chip && (
              <span className="cp-chip" data-tone={chip.tone}>
                {chip.text}
              </span>
            )}
          </li>
        );
      })}
    </ol>
  );
}

/** iPhone: Apple lets nobody but the owner of the phone add a page. */
export function HomeScreenSteps({ locale }: { locale: PublicLocale }) {
  const tr = locale === 'tr';
  const steps = tr
    ? [
        <>
          Tarayıcıda Paylaş simgesine dokunun <Share size={18} className="ml-1 inline -translate-y-0.5" aria-hidden="true" />
        </>,
        'Listeden “Ana Ekrana Ekle”yi seçin',
        'Sağ üstte “Ekle”ye dokunun',
      ]
    : [
        <>
          Tap the Share symbol in the browser <Share size={18} className="ml-1 inline -translate-y-0.5" aria-hidden="true" />
        </>,
        'Choose “Add to Home Screen” in the list',
        'Tap “Add” at the top right',
      ];
  return (
    <ol className="grid gap-4">
      {steps.map((step, i) => (
        <li key={i} className="flex items-center gap-3.5 text-[16px] leading-[1.4]">
          <span className="grid h-9 w-9 shrink-0 place-items-center rounded-full bg-[var(--cp-soft)] text-[15px] font-semibold tabular-nums">{i + 1}</span>
          <span>{step}</span>
        </li>
      ))}
    </ol>
  );
}

export function PushChoice({ push, locale, onSteps }: { push: ReturnType<typeof useCardPush>; locale: PublicLocale; onSteps: () => void }) {
  const tr = locale === 'tr';
  if (push.state === 'install-first') {
    return (
      <>
        <p className="cp-quiet">
          {tr
            ? 'iPhone, bildirimlere yalnız ana ekrandaki karttan izin verir. Kartı ana ekrana ekleyip oradan açın, sonra bu seçeneğe dönün.'
            : 'An iPhone allows notifications only for a card on the home screen. Add the card, open it from there and come back to this option.'}
        </p>
        <Button big onClick={onSteps}>
          {tr ? 'Ana ekrana nasıl eklerim?' : 'How do I add it?'}
        </Button>
      </>
    );
  }
  if (push.state === 'blocked') {
    return (
      <p className="cp-quiet">
        {tr
          ? 'Bu tarayıcıda bildirimler kapalı. Telefonunuzun ayarlarından bu siteye bildirim izni verin.'
          : 'Notifications are blocked in this browser. Allow them for this site in your phone’s settings.'}
      </p>
    );
  }
  const on = push.state === 'on';
  return (
    <>
      <p className="cp-quiet">
        {tr
          ? 'Yalnız iki durumda haber veririz: ödülünüz hazır olunca ve doğum gününüzde. Reklam göndermeyiz.'
          : 'We write in two cases only: when your reward is ready and on your birthday. No ads.'}
      </p>
      {push.failed && (
        <p className="cp-alert" role="alert">
          {tr ? 'Olmadı. Bağlantınızı kontrol edip tekrar deneyin.' : 'That did not work. Check your connection and try again.'}
        </p>
      )}
      <Button big kind={on ? 'quiet' : undefined} busy={push.busy} onClick={() => void (on ? push.turnOff() : push.turnOn())}>
        {on ? (tr ? 'Bildirimleri kapat' : 'Turn notifications off') : tr ? 'Bildirimleri aç' : 'Turn notifications on'}
      </Button>
    </>
  );
}

const DIGITS = 'max-w-[180px] text-center text-[22px] tabular-nums tracking-[0.3em]';

/** The card has a phone the account does not know: its last 4 digits prove whose it is. */
export function LinkCardForm({ token, locale, start, onDone }: { token: string; locale: PublicLocale; start: LinkResult; onDone: () => void }) {
  const tr = locale === 'tr';
  const [result, setResult] = useState(start);
  const [digits, setDigits] = useState('');
  const [busy, setBusy] = useState(false);

  const send = async (last4?: string) => {
    setBusy(true);
    const next = await linkCard(token, last4);
    setBusy(false);
    if (next === 'done') onDone();
    else setResult(next);
  };

  if (result === 'taken') {
    return <p className="cp-quiet">{tr ? 'Bu kart eklenemedi: ya başka bir hesaba bağlı ya da hesabınızda bu işletmenin kartı var.' : 'This card cannot be added: it belongs to another account, or your account already has a card of this business.'}</p>;
  }
  if (result === 'too-many' || result === 'error') {
    return (
      <>
        <p className="cp-alert" role="alert">
          {result === 'too-many'
            ? tr
              ? 'Çok fazla deneme oldu. Birkaç dakika sonra tekrar deneyin.'
              : 'Too many tries. Try again in a few minutes.'
            : tr
              ? 'Kart eklenemedi. Bağlantınızı kontrol edin.'
              : 'The card could not be added. Check your connection.'}
        </p>
        <Button big busy={busy} onClick={() => void send()}>
          {tr ? 'Tekrar dene' : 'Try again'}
        </Button>
      </>
    );
  }
  return (
    <form
      className="grid gap-5"
      onSubmit={(e) => {
        e.preventDefault();
        void send(digits);
      }}
    >
      <Field
        label={tr ? 'Telefonunuzun son 4 hanesi' : 'Last 4 digits of your phone'}
        hint={tr ? 'Kartta kayıtlı numara. Kartın sizin olduğunu böyle anlarız.' : 'The number on the card. This is how we know it is yours.'}
        error={result === 'wrong-digits' ? (tr ? 'Bu haneler karttaki numarayla eşleşmedi.' : 'These digits do not match the number on the card.') : null}
        className={DIGITS}
        value={digits}
        onChange={(e) => setDigits(e.target.value.replace(/\D/g, '').slice(0, 4))}
        inputMode="numeric"
        autoComplete="off"
      />
      <Button type="submit" big busy={busy} disabled={digits.length !== 4}>
        {tr ? 'Hesabıma ekle' : 'Add to my account'}
      </Button>
    </form>
  );
}

/**
 * Deletes the card for good. Proof that it is the customer's: the phone's
 * last 4 digits; without a phone the account that owns the card; without
 * both the code on the card.
 */
export function LeaveForm({
  locale,
  token,
  slug,
  member,
  viewerOwns,
  onLeft,
  onCancel,
}: {
  locale: PublicLocale;
  token: string;
  slug: string;
  member: PublicCardDto['member'];
  viewerOwns: boolean;
  onLeft: () => void;
  onCancel: () => void;
}) {
  const tr = locale === 'tr';
  const [proof, setProof] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const by = member.phoneEnd ? 'phone' : member.hasAccount ? 'account' : 'code';

  if (by === 'account' && !viewerOwns) {
    return (
      <>
        <p className="cp-quiet">{tr ? 'Bu kart bir Buaze hesabına bağlı. Silmek için önce o hesaba giriş yapın.' : 'This card is in a Buaze account. Sign in to that account to delete it.'}</p>
        <a className="cp-button" data-size="big" href={`/hesap/giris?${tr ? '' : 'lang=en&'}next=${encodeURIComponent(`/l/${slug}/k/${token}`)}`}>
          {tr ? 'Giriş yap' : 'Sign in'}
        </a>
      </>
    );
  }

  const leave = async () => {
    setBusy(true);
    setError(null);
    let status = 0;
    try {
      const res = await fetch(`/api/public/loyalty/card/${token}/leave`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(by === 'phone' ? { last4: proof } : by === 'code' ? { code: proof } : {}),
      });
      if (res.ok) {
        try {
          window.localStorage.removeItem(`${CARD_STORAGE_PREFIX}${slug}`);
        } catch {
          /* storage blocked: nothing was kept there */
        }
        onLeft();
        return;
      }
      status = res.status;
    } catch {
      /* offline: the message below */
    }
    setBusy(false);
    setError(
      status === 400
        ? by === 'code'
          ? tr
            ? 'Kart kodu eşleşmedi.'
            : 'The card code does not match.'
          : tr
            ? 'Bu haneler karttaki numarayla eşleşmedi.'
            : 'These digits do not match the number on the card.'
        : status === 429
          ? tr
            ? 'Çok fazla deneme oldu. Bir saat sonra tekrar deneyin.'
            : 'Too many tries. Try again in an hour.'
          : tr
            ? 'Kart silinemedi. Bağlantınızı kontrol edip tekrar deneyin.'
            : 'The card could not be deleted. Check your connection and try again.',
    );
  };

  return (
    <form
      className="grid gap-5"
      onSubmit={(e) => {
        e.preventDefault();
        void leave();
      }}
    >
      <p className="cp-quiet">
        {tr ? 'Kartınız, biriken damga ya da puanınız ve geçmişiniz kalıcı olarak silinir.' : 'Your card, what you collected and your history are deleted for good.'}
      </p>
      {by === 'account' ? (
        error && (
          <p className="cp-alert" role="alert">
            {error}
          </p>
        )
      ) : (
        <Field
          label={by === 'phone' ? (tr ? 'Telefonunuzun son 4 hanesi' : 'Last 4 digits of your phone') : tr ? 'Kart kodunuz' : 'Your card code'}
          hint={by === 'phone' ? (tr ? 'Silmeyi onaylamak için yazın.' : 'Type it to confirm.') : tr ? `Silmeyi onaylamak için ${formatMemberCode(member.code)} yazın.` : `Type ${formatMemberCode(member.code)} to confirm.`}
          error={error}
          className={DIGITS}
          value={proof}
          onChange={(e) =>
            setProof(by === 'phone' ? e.target.value.replace(/\D/g, '').slice(0, 4) : e.target.value.replace(/[^A-Za-z0-9]/g, '').toUpperCase().slice(0, 6))
          }
          inputMode={by === 'phone' ? 'numeric' : 'text'}
          autoCapitalize="characters"
          autoComplete="off"
          spellCheck={false}
        />
      )}
      <div className="grid gap-2">
        <Button type="submit" kind="danger" big busy={busy} disabled={by === 'phone' ? proof.length !== 4 : by === 'code' && proof.length !== 6}>
          {tr ? 'Kartımı sil' : 'Delete my card'}
        </Button>
        <Button kind="quiet" big onClick={onCancel}>
          {tr ? 'Vazgeç' : 'Cancel'}
        </Button>
      </div>
    </form>
  );
}
