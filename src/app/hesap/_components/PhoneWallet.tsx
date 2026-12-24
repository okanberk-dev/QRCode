'use client';

// /hesap for somebody who is not signed in: the cards this phone knows,
// ready for the till, and one offer to keep them. Without a card: sign in.
import { useEffect, useState } from 'react';
import { ScanLine } from 'lucide-react';
import { Button, CustomerPage } from '@/components/loyalty/customer/pieces';
import type { WalletCard } from '@/lib/loyalty-server';
import { ACCOUNT_COPY, type AccountLocale, type AccountNotice } from '../account-copy';
import { loadPhoneCards, phoneCardTokens } from '../phone-cards';
import AuthView from './AuthView';
import CardScanner from './CardScanner';
import WalletView from './WalletView';
import { AccountBrand, AccountFoot } from './chrome';

/** After signing in from here, the wallet adds this phone's cards to the account. */
const KEEP = '/hesap?ekle=1';

type Known =
  /** The phone has not been asked yet: the server cannot know. */
  | { state: 'asking'; count: number }
  | { state: 'ready'; cards: WalletCard[]; complete: boolean };

export default function PhoneWallet({ locale, notice }: { locale: AccountLocale; notice: AccountNotice | null }) {
  const c = ACCOUNT_COPY[locale];
  const [known, setKnown] = useState<Known>({ state: 'asking', count: 0 });
  const [scanning, setScanning] = useState(false);
  const [now] = useState(() => new Date());

  useEffect(() => {
    const count = phoneCardTokens().length;
    if (count === 0) return setKnown({ state: 'ready', cards: [], complete: true });
    setKnown({ state: 'asking', count });
    void loadPhoneCards().then((read) => setKnown({ state: 'ready', ...read }));
  }, []);

  const lang = locale === 'en' ? 'lang=en&' : '';
  const signIn = (
    <a href={`/hesap/giris?${lang}next=${encodeURIComponent(KEEP)}`} className="cp-button !min-h-[44px] !px-5 !text-[15px]" data-kind="canvas">
      {c.login}
    </a>
  );
  const said = notice && (
    <p className="cp-alert" data-tone={notice.tone === 'good' ? 'good' : undefined} role="status">
      {notice.text}
    </p>
  );

  if (known.state === 'asking') {
    return (
      <CustomerPage start={<AccountBrand locale={locale} />} end={signIn}>
        <div className="grid grid-cols-1 gap-3" aria-busy="true">
          {said}
          {Array.from({ length: Math.min(known.count, 4) }, (_, i) => (
            <div key={i} className="hs-wait" />
          ))}
        </div>
      </CustomerPage>
    );
  }

  const failed = !known.complete && (
    <p className="cp-alert" role="alert">
      {c.phoneFailed}
    </p>
  );

  if (known.cards.length === 0) {
    return (
      <>
        <CustomerPage start={<AccountBrand locale={locale} />}>
          <div className="mb-6 grid gap-3 empty:hidden">
            {said}
            {failed}
          </div>
          <AuthView locale={locale} mode="login" next="/hesap" />
          <Button kind="canvas" className="mt-8 w-full" onClick={() => setScanning(true)}>
            <ScanLine size={19} aria-hidden="true" />
            {c.scan}
          </Button>
          <div className="mt-8">
            <AccountFoot locale={locale} />
          </div>
        </CustomerPage>
        {scanning && <CardScanner locale={locale} onFound={(address) => window.location.assign(address.href)} onClose={() => setScanning(false)} />}
      </>
    );
  }

  return (
    <WalletView
      locale={locale}
      cards={known.cards}
      onCards={(update) => setKnown((k) => (k.state === 'ready' ? { ...k, cards: update(k.cards) } : k))}
      now={now}
      end={signIn}
      before={
        <>
          {said}
          {failed}
          <h1 className="px-1 text-[22px] leading-[1.25]">{c.phoneTitle}</h1>
        </>
      }
    >
      <section className="cp-card mt-2">
        <h2 className="text-[20px] leading-[1.25]">{c.offerTitle}</h2>
        <p className="cp-quiet mt-1.5 mb-5">{c.offerLead}</p>
        <AuthView locale={locale} mode="register" next={KEEP} embedded folded />
      </section>
      <AccountFoot locale={locale} />
    </WalletView>
  );
}
