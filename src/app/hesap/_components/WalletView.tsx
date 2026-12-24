'use client';

// The wallet (CLAUDE.md §61): the card used last in full, the others as
// strips that open in place, "Kasada göster" under the thumb. The same for a
// signed-in customer and for the cards a phone knows without an account.
import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react';
import { ChevronDown, ChevronRight, Gift } from 'lucide-react';
import CounterPass from '@/components/loyalty/customer/CounterPass';
import Moment, { HALF_TURN_MS, soundMoment, UNCOVER_MS, WORDS_AFTER_MS, WORDS_MS, type SaidWords } from '@/components/loyalty/customer/Moment';
import { Button, CustomerPage } from '@/components/loyalty/customer/pieces';
import { useCardLive } from '@/components/loyalty/customer/useCardLive';
import { LoyaltyCardFace } from '@/components/loyalty/LoyaltyCardFace';
import LoyaltyCardPass from '@/components/loyalty/LoyaltyCardPass';
import { cardStatus, groupWallet } from '@/lib/loyalty';
import type { WalletCard } from '@/lib/loyalty-server';
import { cardMoment, momentWords } from '@/lib/loyalty-moment';
import { unlockAudio } from '@/lib/loyalty-sound';
import { ACCOUNT_COPY, type AccountLocale } from '../account-copy';
import { fetchWalletCard } from '../phone-cards';
import { AccountBrand } from './chrome';

const statusOf = (card: WalletCard, now: Date, locale: AccountLocale) =>
  card.available ? cardStatus(card.program, card, now, locale).text : ACCOUNT_COPY[locale].paused;

export default function WalletView({
  locale,
  cards,
  onCards,
  now,
  title,
  end,
  before,
  dock,
  children,
}: {
  locale: AccountLocale;
  cards: WalletCard[];
  onCards: (update: (cards: WalletCard[]) => WalletCard[]) => void;
  now: Date;
  /** Heading of the page, in its head. */
  title?: string;
  /** Right side of the head. */
  end: ReactNode;
  /** Above the cards: something to know. */
  before?: ReactNode;
  /** Instead of "Kasada göster" while there is no card to show. */
  dock?: ReactNode;
  children?: ReactNode;
}) {
  const c = ACCOUNT_COPY[locale];
  const { first, others, rarely } = groupWallet(cards, now);
  const usable = [first, ...others, ...rarely].filter((card): card is WalletCard => Boolean(card?.available));
  const [openId, setOpenId] = useState<string | null>(null);
  const [showRarely, setShowRarely] = useState(false);
  const [pass, setPass] = useState<{ open: boolean; startId?: string }>({ open: false });
  const [passCard, setPassCard] = useState<string | null>(null);
  const [landed, setLanded] = useState<{ id: string; from: number; turn: boolean; count: number } | null>(null);
  const [words, setWords] = useState<SaidWords | null>(null);

  const open = usable.find((card) => card.id === openId) ?? usable[0];
  // The till changes the card that is held up, or the one drawn in full.
  const live = pass.open ? usable.find((card) => card.id === passCard) : open;

  // A card that was opened, or changed by the till, is in view above the button.
  const inView = useRef<HTMLElement>(null);
  useEffect(() => {
    inView.current?.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
  }, [landed, openId]);
  useEffect(() => {
    if (!words) return;
    const timer = window.setTimeout(() => setWords(null), WORDS_MS);
    return () => window.clearTimeout(timer);
  }, [words]);

  // The stream and the timer may both bring the same news.
  const told = useRef<string | undefined>(undefined);
  const reread = async () => {
    if (!live) return;
    let next: WalletCard | null;
    try {
      next = await fetchWalletCard(live.token);
    } catch {
      return; // no signal: the next change asks again
    }
    if (!next) return onCards((all) => all.filter((card) => card.id !== live.id));
    const card = next;
    const event = card.lastEvent?.id;
    if (event === live.lastEvent?.id || event === told.current) return;
    told.current = event;
    const { rewards, kind, stampShape } = card.program;
    const moment = cardMoment(live, card, rewards);
    const turn = moment?.kind === 'redeem';
    setPass((p) => ({ ...p, open: false }));
    window.setTimeout(() => {
      const swap = () => onCards((all) => all.map((old) => (old.id === card.id ? card : old)));
      if (turn) window.setTimeout(swap, HALF_TURN_MS);
      else swap();
      setOpenId(card.id);
      if (rarely.some((old) => old.id === card.id)) setShowRarely(true);
      setLanded((last) => ({ id: card.id, from: live.balance, turn, count: (last?.count ?? 0) + 1 }));
      if (!moment) return;
      soundMoment(moment);
      window.setTimeout(() => setWords({ ...momentWords(moment, kind, stampShape, locale), key: Date.now() }), WORDS_AFTER_MS);
    }, UNCOVER_MS);
  };
  useCardLive(live?.token ?? null, () => void reread());

  const showPass = (startId?: string) => {
    unlockAudio(); // inside the tap: the stamp may be heard later
    setPassCard(startId ?? null);
    setPass({ open: true, startId });
  };
  const closePass = useCallback(() => setPass((p) => ({ ...p, open: false })), []);

  const readyCards = usable.filter((card) => cardStatus(card.program, card, now, locale).kind === 'ready');

  const full = (card: WalletCard, unfold = false) => {
    const fresh = landed?.id === card.id ? landed : null;
    return (
      <article ref={fresh || unfold ? inView : undefined} className={`scroll-mb-[104px] scroll-mt-24 ${unfold && !fresh ? 'bzl-unfold' : ''}`}>
        <button
          type="button"
          className="block w-full rounded-[26px] text-left"
          onClick={() => showPass(card.id)}
          disabled={!card.available}
          aria-label={`${card.businessName}. ${statusOf(card, now, locale)}. ${c.showAtCounter}`}
        >
          <span key={fresh?.count} className={`block ${fresh?.turn ? 'bzl-turn' : ''}`}>
            <LoyaltyCardFace
              businessName={card.businessName}
              programName={card.program.name}
              kind={card.program.kind}
              balance={card.balance}
              rewards={card.program.rewards}
              accentColor={card.program.accentColor}
              stampShape={card.program.stampShape}
              logoUrl={card.logoUrl}
              status={statusOf(card, now, locale)}
              code={card.code}
              locale={locale}
              highlightFrom={fresh && !fresh.turn ? fresh.from : null}
            />
          </span>
        </button>
        {card.available && (
          <a href={card.cardPath} className="cp-link ml-5 gap-1 !no-underline">
            {c.details}
            <ChevronRight size={16} aria-hidden="true" />
          </a>
        )}
      </article>
    );
  };

  const list = (group: WalletCard[]) => (
    <ul className="grid grid-cols-1 gap-3">
      {group.map((card) => (
        <li key={card.id}>
          {card.id === openId ? (
            full(card, true)
          ) : (
            <button type="button" className="block w-full rounded-[24px]" onClick={() => setOpenId(card.id)} aria-expanded={false}>
              <LoyaltyCardPass
                businessName={card.businessName}
                logoUrl={card.logoUrl}
                accentColor={card.program.accentColor}
                kind={card.program.kind}
                balance={card.balance}
                rewards={card.program.rewards}
                status={statusOf(card, now, locale)}
                locale={locale}
              />
            </button>
          )}
        </li>
      ))}
    </ul>
  );

  return (
    <>
      <CustomerPage
        start={<AccountBrand locale={locale} title={title} />}
        end={end}
        dock={
          usable.length > 0 ? (
            <Button big onClick={() => showPass(open?.id)}>
              {c.showAtCounter}
            </Button>
          ) : (
            dock
          )
        }
      >
        <div className="grid grid-cols-1 gap-3">
          {before}
          {readyCards.length > 0 && (
            <button type="button" className="cp-strip w-full text-left" onClick={() => showPass(readyCards[0].id)}>
              <Gift size={20} aria-hidden="true" />
              <span className="flex-1">{c.ready(readyCards.length)}</span>
              <ChevronRight size={18} aria-hidden="true" />
            </button>
          )}
          {first && <div>{full(first)}</div>}
          {others.length > 0 && list(others)}
          {rarely.length > 0 && (
            <section>
              <button type="button" className="cp-row" onClick={() => setShowRarely(!showRarely)} aria-expanded={showRarely}>
                <span className="flex-1 text-[16px] font-medium">{c.rarely(rarely.length)}</span>
                <ChevronDown size={18} className={`transition-transform motion-reduce:transition-none ${showRarely ? 'rotate-180' : ''}`} aria-hidden="true" />
              </button>
              {showRarely && <div className="mt-2">{list(rarely)}</div>}
            </section>
          )}
          {children}
        </div>
        <Moment words={words} />
      </CustomerPage>

      <CounterPass
        open={pass.open}
        onClose={closePass}
        cards={usable.map((card) => ({ ...card, accentColor: card.program.accentColor, kind: card.program.kind, rewards: card.program.rewards }))}
        startId={pass.startId}
        onCard={setPassCard}
        locale={locale}
      />
    </>
  );
}
