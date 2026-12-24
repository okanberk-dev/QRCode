'use client';

// "Kasada göster" (CLAUDE.md §61): one card on a white screen for the till.
// QR, code, balance; the screen stays on. Swipe sideways for the next card.
import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import { formatMemberCode, stampCardSize, unitLabel, type LoyaltyKind, type LoyaltyRewardLike } from '@/lib/loyalty';
import BusinessMark from '../BusinessMark';
import { useKeepAwake } from './useKeepAwake';
import { useLeaving } from './useLeaving';
import { useModalDialog } from './useModalDialog';

/** More dots than this say nothing and do not fit a small phone. */
const MOST_DOTS = 8;

export interface CounterPassCard {
  id: string;
  businessName: string;
  logoUrl: string | null;
  accentColor: string | null;
  code: string;
  /** Image address of the QR (`cardQrImage`). */
  qr: string;
  kind: LoyaltyKind;
  balance: number;
  rewards: LoyaltyRewardLike[];
}

interface CounterPassProps {
  open: boolean;
  onClose: () => void;
  cards: CounterPassCard[];
  /** The card it opens on; the first one without it. */
  startId?: string;
  /** The card on screen changed (also called once on opening): the page listens to that card's stamps. */
  onCard?: (id: string) => void;
  locale: 'tr' | 'en';
}

export default function CounterPass(props: CounterPassProps) {
  const { shown, leaving } = useLeaving(props.open, 180);
  return shown && props.cards.length > 0 ? <OpenPass {...props} leaving={leaving} /> : null;
}

function OpenPass({ leaving, onClose, cards, startId, onCard, locale }: CounterPassProps & { leaving: boolean }) {
  const tr = locale === 'tr';
  const dialog = useModalDialog();
  const track = useRef<HTMLDivElement>(null);
  const [index, setIndex] = useState(() => Math.max(0, cards.findIndex((c) => c.id === startId)));
  useKeepAwake();

  const slideTo = (i: number, behavior: ScrollBehavior) => track.current?.scrollTo({ left: i * track.current.clientWidth, behavior });

  // Before paint, so it opens on its card instead of sliding to it.
  useLayoutEffect(() => {
    slideTo(index, 'instant');
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const current = cards[index]?.id;
  useEffect(() => {
    if (current) onCard?.(current);
  }, [current, onCard]);

  return (
    <dialog
      ref={dialog}
      className="cp-pass"
      aria-label={tr ? 'Kasada gösterilecek kart' : 'Card to show at the counter'}
      data-leaving={leaving || undefined}
      onCancel={(event) => {
        event.preventDefault();
        onClose();
      }}
    >
      <div className="cp-pass-body">
        <div
          ref={track}
          className="cp-pass-track"
          onScroll={(event) => {
            const { scrollLeft, clientWidth } = event.currentTarget;
            setIndex(Math.min(cards.length - 1, Math.max(0, Math.round(scrollLeft / clientWidth))));
          }}
        >
          {cards.map((card, i) => (
            <section key={card.id} className="cp-pass-one" aria-label={card.businessName} aria-hidden={i !== index}>
              <p className="flex max-w-full items-center gap-3">
                <BusinessMark name={card.businessName} logoUrl={card.logoUrl} accentColor={card.accentColor} />
                <span className="truncate text-[20px] font-semibold tracking-[-0.02em]">{card.businessName}</span>
              </p>
              <img
                src={card.qr}
                alt={tr ? 'Kartın QR kodu' : 'QR code of the card'}
                style={{ width: 'var(--cp-qr)', height: 'var(--cp-qr)' }}
              />
              <p className="cp-pass-code">{formatMemberCode(card.code)}</p>
              <p className="text-[22px] font-semibold leading-none tracking-[-0.03em] tabular-nums">
                {card.kind === 'stamps'
                  ? `${Math.min(card.balance, stampCardSize(card.rewards))} / ${stampCardSize(card.rewards)}`
                  : `${card.balance.toLocaleString(tr ? 'tr-TR' : 'en-GB')} ${unitLabel('points', card.balance, locale)}`}
              </p>
            </section>
          ))}
        </div>
        <div className="cp-column">
          {cards.length > 1 && (
            <div className="cp-pass-turn">
              <button
                type="button"
                className="cp-round"
                disabled={index === 0}
                onClick={() => slideTo(index - 1, 'smooth')}
                aria-label={tr ? 'Önceki kart' : 'Previous card'}
              >
                <ChevronLeft size={20} aria-hidden="true" />
              </button>
              {cards.length <= MOST_DOTS && (
                <span className="flex gap-1.5" aria-hidden="true">
                  {cards.map((card, i) => (
                    <span key={card.id} className="cp-pass-dot" data-on={i === index || undefined} />
                  ))}
                </span>
              )}
              <button
                type="button"
                className="cp-round"
                disabled={index === cards.length - 1}
                onClick={() => slideTo(index + 1, 'smooth')}
                aria-label={tr ? 'Sonraki kart' : 'Next card'}
              >
                <ChevronRight size={20} aria-hidden="true" />
              </button>
            </div>
          )}
          <button type="button" className="cp-button mt-3" data-size="big" onClick={onClose}>
            {tr ? 'Kapat' : 'Close'}
          </button>
        </div>
      </div>
    </dialog>
  );
}
