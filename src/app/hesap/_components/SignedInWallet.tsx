'use client';

import { useEffect, useRef, useState, type FormEvent } from 'react';
import BusinessMark from '@/components/loyalty/BusinessMark';
import { Button, Field } from '@/components/loyalty/customer/pieces';
import Sheet from '@/components/loyalty/customer/Sheet';
import Suggestion from '@/components/loyalty/customer/Suggestion';
import { LoyaltyCardFace } from '@/components/loyalty/LoyaltyCardFace';
import type { CustomerDto } from '@/lib/customer-auth';
import { readLoyaltyAddress, type LoyaltyAddress } from '@/lib/loyalty-address';
import type { WalletCard } from '@/lib/loyalty-server';
import { ACCOUNT_COPY, accountError, customerApi, errorCode, type AccountLocale, type AccountNotice } from '../account-copy';
import { loadPhoneCards, phoneCardTokens } from '../phone-cards';
import CardScanner from './CardScanner';
import { ResendVerify } from './ResendVerify';
import WalletView from './WalletView';

const slugOf = (card: WalletCard) => card.cardPath.split('/')[2];

/** `token`: the card is known and only waits for the last 4 digits; null: its link has to be pasted. */
interface Adding {
  token: string | null;
  error: string | null;
}

export default function SignedInWallet({
  locale,
  account,
  cards: initial,
  now: nowIso,
  notice: initialNotice,
  adopt,
}: {
  locale: AccountLocale;
  account: CustomerDto;
  cards: WalletCard[];
  now: string;
  notice: AccountNotice | null;
  /** They signed in to keep the cards of this phone: add them now. */
  adopt: boolean;
}) {
  const c = ACCOUNT_COPY[locale];
  const [cards, setCards] = useState(initial);
  const [now] = useState(() => new Date(nowIso));
  const [notice, setNotice] = useState(initialNotice);
  const [loose, setLoose] = useState<WalletCard[]>([]);
  const [adding, setAdding] = useState<Adding | null>(null);
  const [busy, setBusy] = useState(false);
  const [scanning, setScanning] = useState(false);

  const link = (token: string, last4?: string) => customerApi('/api/customer/cards/link', { body: last4 ? { token, last4 } : { token } });

  const reload = async () => {
    const { data } = await customerApi<{ cards: WalletCard[] }>('/api/customer/cards');
    setCards(data.cards);
    // One card per business and account: a second one stays where it is.
    setLoose((all) => all.filter((card) => !data.cards.some((own) => slugOf(own) === slugOf(card))));
  };

  const addCard = async (token: string, last4?: string) => {
    setBusy(true);
    try {
      await link(token, last4);
      await reload();
      setAdding(null);
      setNotice({ tone: 'good', text: c.added(1) });
      window.scrollTo({ top: 0, behavior: 'smooth' });
    } catch (err) {
      const code = errorCode(err);
      const askDigits = code === 'CARD_VERIFY_REQUIRED' || code === 'WRONG_DIGITS';
      setAdding({ token: askDigits ? token : null, error: code === 'CARD_VERIFY_REQUIRED' ? null : accountError(c, code) });
    } finally {
      setBusy(false);
    }
  };

  // Cards this phone opened before the customer signed in.
  const started = useRef(false);
  useEffect(() => {
    if (started.current) return;
    started.current = true;
    // After the router has written its own entry; a reload then does not add them again.
    if (adopt) window.setTimeout(() => window.history.replaceState(window.history.state, '', window.location.pathname), 0);
    if (phoneCardTokens().length === 0) return;
    void (async () => {
      const known = (await loadPhoneCards()).cards.filter((card) => !card.inAccount && !initial.some((own) => slugOf(own) === slugOf(card)));
      if (!adopt) return setLoose(known);
      const done = await Promise.allSettled(known.map((card) => link(card.token)));
      const left = known.filter((_, i) => done[i].status === 'rejected');
      setLoose(left);
      if (left.length === known.length) return;
      await reload();
      setNotice({ tone: 'good', text: c.added(known.length - left.length) });
    })().catch(() => undefined); // no signal: the cards stay on the phone and are offered next time
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const found = (address: LoyaltyAddress) => {
    if (!address.token) return window.location.assign(address.href);
    setScanning(false);
    void addCard(address.token);
  };

  const initials = `${account.firstName.charAt(0)}${account.lastName.charAt(0)}`.toLocaleUpperCase(locale === 'tr' ? 'tr-TR' : 'en-GB');
  const empty = cards.length === 0;

  return (
    <>
      <WalletView
        locale={locale}
        cards={cards}
        onCards={setCards}
        now={now}
        title={c.myCards}
        end={
          <a href={`/hesap/profil${locale === account.locale ? '' : `?lang=${locale}`}`} className="cp-round" aria-label={`${c.account}, ${account.firstName}`}>
            {initials}
          </a>
        }
        before={
          notice && (
            <p className="cp-alert" data-tone={notice.tone === 'good' ? 'good' : undefined} role="status">
              {notice.text}
            </p>
          )
        }
        dock={
          <Button big onClick={() => setScanning(true)}>
            {c.scan}
          </Button>
        }
      >
        {empty && <EmptyWallet locale={locale} />}

        {loose.length > 0 && (
          <section className="cp-card mt-2 !pb-3">
            <h2 className="text-[17px] leading-[1.3]">{c.looseTitle}</h2>
            <ul className="mt-2">
              {loose.map((card) => (
                <li key={card.id} className="flex min-h-[64px] items-center gap-3">
                  <BusinessMark name={card.businessName} logoUrl={card.logoUrl} accentColor={card.program.accentColor} size={40} />
                  <span className="min-w-0 flex-1 truncate text-[16px] font-medium">{card.businessName}</span>
                  <Button kind="quiet" className="!min-h-[44px] !px-5 !text-[15px]" disabled={busy} onClick={() => void addCard(card.token)}>
                    {c.looseAdd}
                  </Button>
                </li>
              ))}
            </ul>
          </section>
        )}

        {!empty && (
          <Suggestion
            locale={locale}
            suggestions={[{ id: 'verify', when: !account.emailVerified, title: c.verifyTitle, body: c.verifyLead, action: <ResendVerify locale={locale} /> }]}
          />
        )}

        <p className={`flex flex-wrap items-center gap-x-5 px-1 ${empty ? 'justify-center' : 'mt-1'}`}>
          {!empty && (
            <button type="button" className="cp-link" onClick={() => setScanning(true)}>
              {c.scan}
            </button>
          )}
          <button type="button" className="cp-link" onClick={() => setAdding({ token: null, error: null })}>
            {c.byLink}
          </button>
        </p>
      </WalletView>

      {scanning && <CardScanner locale={locale} onFound={found} onClose={() => setScanning(false)} />}
      <Sheet open={adding !== null} onClose={() => setAdding(null)} title={adding?.token ? c.ownerTitle : c.linkTitle} locale={locale}>
        {adding && <AddForm key={adding.token} locale={locale} adding={adding} busy={busy} onAdd={(token, last4) => void addCard(token, last4)} onError={(error) => setAdding({ token: null, error })} />}
      </Sheet>
    </>
  );
}

function AddForm({
  locale,
  adding,
  busy,
  onAdd,
  onError,
}: {
  locale: AccountLocale;
  adding: Adding;
  busy: boolean;
  onAdd: (token: string, last4?: string) => void;
  onError: (error: string) => void;
}) {
  const c = ACCOUNT_COPY[locale];
  const [value, setValue] = useState('');
  const { token, error } = adding;
  const submit = (event: FormEvent) => {
    event.preventDefault();
    if (token) return onAdd(token, value);
    const address = readLoyaltyAddress(value, window.location.host);
    if (!address) return onError(c.errors.CARD_NOT_FOUND);
    if (!address.token) return window.location.assign(address.href);
    onAdd(address.token);
  };
  return (
    <form onSubmit={submit} className="grid gap-5">
      {token ? (
        <Field
          label={c.ownerLabel}
          hint={c.ownerHint}
          error={error}
          value={value}
          onChange={(e) => setValue(e.target.value.replace(/\D/g, '').slice(0, 4))}
          inputMode="numeric"
          autoComplete="off"
          pattern="\d{4}"
          required
        />
      ) : (
        <Field
          label={c.linkLabel}
          hint={c.linkHint}
          error={error}
          value={value}
          onChange={(e) => setValue(e.target.value)}
          inputMode="url"
          autoComplete="off"
          autoCapitalize="off"
          autoCorrect="off"
          spellCheck={false}
          required
        />
      )}
      <Button type="submit" big busy={busy}>
        {c.linkSubmit}
      </Button>
    </form>
  );
}

function EmptyWallet({ locale }: { locale: AccountLocale }) {
  const c = ACCOUNT_COPY[locale];
  return (
    <section className="text-center">
      <div className="relative" aria-hidden="true">
        <div className="hs-sample text-left">
          <LoyaltyCardFace
            businessName={c.sampleBusiness}
            programName={c.sampleProgram}
            kind="stamps"
            balance={3}
            rewards={[{ title: c.sampleReward, cost: 10 }]}
            accentColor="#1F4D3A"
            stampShape="cup"
            locale={locale}
          />
        </div>
        <span className="cp-chip absolute bottom-4 right-4 !min-h-[34px] !bg-white !px-4 !text-[14px]">{c.sample}</span>
      </div>
      <h2 className="mt-7 text-[24px] leading-[1.2]">{c.emptyTitle}</h2>
      <p className="cp-quiet mx-auto mt-2 max-w-[300px] !text-[16px]">{c.emptyLead}</p>
    </section>
  );
}
