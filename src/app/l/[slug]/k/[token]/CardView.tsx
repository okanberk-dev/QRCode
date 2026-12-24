'use client';

// The customer's loyalty card (CLAUDE.md §60, §61). Counter first: whose
// card, the card, its QR, on one phone screen; everything else is below or
// in a sheet. The page listens to the card, so a stamp given at the till
// lands on the phone at once: an open QR closes, the stamp drops in, then
// the words.
import { useCallback, useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { Bell, Cake, Crown, Eye, Gift, History, Info, Loader2, Phone, Settings2, Smartphone, Trash2, UserPlus, UserRound, Volume2, WalletCards } from 'lucide-react';
import BusinessRow from '@/components/loyalty/customer/BusinessRow';
import CounterPass from '@/components/loyalty/customer/CounterPass';
import { Button, CustomerPage, Row } from '@/components/loyalty/customer/pieces';
import Sheet from '@/components/loyalty/customer/Sheet';
import Suggestion from '@/components/loyalty/customer/Suggestion';
import Moment, { HALF_TURN_MS, soundMoment, UNCOVER_MS, WORDS_AFTER_MS, WORDS_MS, type SaidWords } from '@/components/loyalty/customer/Moment';
import { useCardLive } from '@/components/loyalty/customer/useCardLive';
import LoyaltyCardFace from '@/components/loyalty/LoyaltyCardFace';
import PortalContact, { contactLines } from '@/components/loyalty/PortalContact';
import PortalFooter from '@/components/loyalty/PortalFooter';
import PortalHeader from '@/components/loyalty/PortalHeader';
import PortalOffers from '@/components/loyalty/PortalOffers';
import PortalRewardsInfo from '@/components/loyalty/PortalRewardsInfo';
import {
  birthdayGiftAvailable,
  cardStatus,
  earnRuleLine,
  expiresAt,
  formatMemberCode,
  historyWords,
  nextReward,
  nextTier,
  tierFor,
  unitLabel,
} from '@/lib/loyalty';
import { cardMoment, momentWords, type CardReading, type MomentWords } from '@/lib/loyalty-moment';
import type { PublicCardDto } from '@/lib/loyalty-server';
import { haptic, isSoundOn, playSound, setSoundOn, unlockOnFirstTouch } from '@/lib/loyalty-sound';
import ClosedCard from '../../../ClosedCard';
import { CARD_STORAGE_PREFIX, type PublicLocale } from '../../../loyalty-public';
import { linkCard, useCardPush, useHomeScreen, type LinkResult } from './card-tools';
import { CardHistory, formatDay, HomeScreenSteps, LeaveForm, LinkCardForm, PushChoice } from './CardSheets';

type SheetName = 'history' | 'how' | 'contact' | 'options' | 'home' | 'notify' | 'link' | 'leave';

const reading = (card: PublicCardDto): CardReading => ({ balance: card.member.balance, lastEvent: card.events[0] ?? null });

export default function CardView({
  locale,
  token,
  slug,
  initial,
  qr,
  renderedAt,
  firstVisit,
  justJoined,
  adopt,
  viewer,
  staffHref,
  pushKey,
}: {
  locale: PublicLocale;
  token: string;
  slug: string;
  initial: PublicCardDto;
  qr: string;
  /** The server's clock, so the first paint says the same on both sides. */
  renderedAt: string;
  /** This phone has not seen this card before: the full branded header. */
  firstVisit: boolean;
  justJoined: boolean;
  /** They signed in to keep this card: add it to the account now. */
  adopt: boolean;
  /** Signed-in Buaze customer looking at this card (§61). */
  viewer: { signedIn: boolean; owns: boolean };
  /**
   * Set when a panel user opened the customer view from staff mode (§61):
   * a bar leads back, and nothing is saved on this (staff) phone.
   */
  staffHref: string | null;
  /** VAPID public key: card notifications are available (§61). */
  pushKey: string | null;
}) {
  const tr = locale === 'tr';
  const lang = tr ? '' : 'lang=en&';
  const [card, setCard] = useState(initial);
  const [now, setNow] = useState(() => new Date(renderedAt));
  const [passOpen, setPassOpen] = useState(false);
  const [sheet, setSheet] = useState<SheetName | null>(null);
  const [gone, setGone] = useState<'left' | 'closed' | null>(null);
  const [owns, setOwns] = useState(viewer.owns);
  const [linking, setLinking] = useState(false);
  /** Why the card is not in the account yet; the sheet goes on from there. */
  const [linkResult, setLinkResult] = useState<LinkResult | null>(null);
  const [sound, setSound] = useState(true);

  // Movement of the card: new stamps drop in from `from`; `turn` counts the used cards.
  const [drop, setDrop] = useState<{ key: number; from: number | null }>({ key: 0, from: justJoined ? 0 : null });
  const [turn, setTurn] = useState(0);
  const [words, setWords] = useState<SaidWords | null>(null);

  const cardBox = useRef<HTMLDivElement>(null);
  const seen = useRef(reading(initial));
  const covered = useRef(false);
  const timers = useRef<number[]>([]);
  const home = useHomeScreen();
  const push = useCardPush(token, staffHref ? null : pushKey);

  useEffect(() => {
    covered.current = passOpen || sheet !== null;
  }, [passOpen, sheet]);
  useEffect(() => () => timers.current.forEach((id) => window.clearTimeout(id)), []);

  const later = useCallback((ms: number, run: () => void) => {
    timers.current.push(window.setTimeout(run, ms));
  }, []);

  const say = useCallback((next: MomentWords) => {
    const key = Date.now();
    setWords({ ...next, key });
    later(WORDS_MS, () => setWords((current) => (current?.key === key ? null : current)));
  }, [later]);

  const show = useCallback(
    (next: PublicCardDto) => {
      const moment = cardMoment(seen.current, reading(next), next.program.rewards);
      seen.current = reading(next);
      setNow(new Date());
      if (!moment) {
        setCard(next);
        return;
      }
      const wait = covered.current ? UNCOVER_MS : 0;
      setPassOpen(false);
      setSheet(null);
      const behavior = wait ? 'instant' : 'smooth';
      if (firstVisit) cardBox.current?.scrollIntoView({ block: 'nearest', behavior });
      else window.scrollTo({ top: 0, behavior });
      later(wait, () => {
        if (moment.kind === 'redeem') {
          setDrop((d) => ({ ...d, from: null }));
          setTurn((n) => n + 1);
          later(HALF_TURN_MS, () => setCard(next));
        } else {
          if (moment.kind === 'earn') setDrop((d) => ({ key: d.key + 1, from: next.program.kind === 'stamps' ? moment.from : 0 }));
          setCard(next);
        }
        soundMoment(moment);
        later(WORDS_AFTER_MS, () => say(momentWords(moment, next.program.kind, next.program.stampShape, locale)));
      });
    },
    [firstVisit, later, locale, say],
  );

  const refresh = useCallback(
    async (remember = false) => {
      try {
        const res = await fetch(`/api/public/loyalty/card/${token}${remember ? '?remember=1' : ''}`, { cache: 'no-store' });
        if (res.status === 404) setGone((g) => g ?? 'closed');
        else if (res.ok) show((await res.json()) as PublicCardDto);
      } catch {
        /* offline: the next change or tick reads it again */
      }
    },
    [show, token],
  );

  useCardLive(gone ? null : token, () => void refresh());

  const linked = () => {
    setOwns(true);
    setSheet(null);
    void refresh(); // deleting it now asks for the account, not for the code
    later(UNCOVER_MS, () => say({ title: tr ? 'Kart hesabınıza eklendi' : 'The card is in your account', confetti: false }));
  };
  const addToAccount = async () => {
    setLinking(true);
    const result = await linkCard(token);
    setLinking(false);
    if (result === 'done') return linked();
    setLinkResult(result);
    setSheet('link');
  };

  // Remember this phone. A staff preview remembers nothing: it is not the customer's phone.
  useEffect(() => {
    document.documentElement.lang = locale;
    setSound(isSoundOn());
    if (!staffHref) {
      try {
        window.localStorage.setItem(`${CARD_STORAGE_PREFIX}${slug}`, window.location.pathname);
      } catch {
        /* storage blocked: the cookie still remembers the card */
      }
      void refresh(true);
    }
    if (justJoined) {
      haptic([16, 40, 20]);
      playSound('stamp');
      say({ title: tr ? 'Kartınız açıldı' : 'Your card is open', body: tr ? 'Kasada bu kartı gösterin' : 'Show this card at the counter', confetti: true });
    }
    if (adopt) void addToAccount();
    if (justJoined || adopt) {
      // A reload does not celebrate or add the card again.
      const url = new URL(window.location.href);
      url.searchParams.delete('new');
      url.searchParams.delete('ekle');
      window.history.replaceState(window.history.state, '', url.pathname + url.search);
    }
    return unlockOnFirstTouch();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const { program, member, business, portal } = card;
  const { kind } = program;
  const brand = <BusinessRow name={business.name} logoUrl={portal.logoUrl} accentColor={business.color} />;

  if (gone) {
    return (
      <CustomerPage start={brand}>
        <ClosedCard locale={locale} left={gone === 'left'} />
      </CustomerPage>
    );
  }

  const status = cardStatus(program, member, now, locale);
  const next = nextReward(member.balance, program.rewards);
  const tier = tierFor(member.visits, program.tiers);
  const tierAhead = nextTier(member.visits, program.tiers);
  const birthday = birthdayGiftAvailable(program, member, now);
  const lapses = expiresAt(member, program.expiryDays);
  const contact = contactLines(portal, business, locale);
  const canLink = !owns && !member.hasAccount;
  const path = `/l/${slug}/k/${token}`;
  const signUpHref = `/hesap/kayit?${lang}next=${encodeURIComponent(`${path}?ekle=1`)}`;

  const page = (
    <>
      <div className="grid grid-cols-1 gap-9">
        <div className="grid grid-cols-1 gap-2.5">
          {staffHref && (
            <a href={staffHref} className="cp-button !justify-between !bg-[#111110] !text-[15px] !text-white">
              <span className="flex min-w-0 items-center gap-2 font-medium">
                <Eye size={18} className="shrink-0" aria-hidden="true" />
                <span className="truncate">{tr ? 'Müşterinin gördüğü kart' : 'What the customer sees'}</span>
              </span>
              <span className="shrink-0 underline underline-offset-4">{tr ? 'Kasaya dön' : 'Back to the till'}</span>
            </a>
          )}
          {birthday && (
            <p className="cp-strip !text-[15px] leading-[1.3]">
              <Cake size={20} className="shrink-0" aria-hidden="true" />
              {tr ? `Hediyeniz: ${program.birthdayReward}` : `Your gift: ${program.birthdayReward}`}
            </p>
          )}
          <div ref={cardBox} key={turn} className={`scroll-mt-24 ${turn > 0 ? 'bzl-turn' : ''}`}>
            <LoyaltyCardFace
              key={drop.key}
              businessName={business.name}
              programName={program.name}
              kind={kind}
              balance={member.balance}
              rewards={program.rewards}
              accentColor={business.color}
              stampShape={program.stampShape}
              logoUrl={portal.logoUrl}
              status={status.text}
              memberName={member.firstName}
              tierName={tier?.name ?? null}
              locale={locale}
              highlightFrom={drop.from}
            />
          </div>
          <section className="cp-card flex flex-col items-center !p-4" aria-label={tr ? 'Kasada okutulacak QR kod' : 'QR code for the counter'}>
            <button
              type="button"
              onClick={() => setPassOpen(true)}
              className={`bg-white ${portal.theme === 'dark' ? 'rounded-[20px] p-3' : 'rounded-[4px]'}`}
              aria-label={tr ? 'QR kodu büyüt' : 'Enlarge the QR code'}
            >
              <img src={qr} alt="" style={{ width: QR_SIZE, height: QR_SIZE }} />
            </button>
            <p className="cp-pass-code mt-3 !text-[26px]">
              <span className="sr-only">{tr ? 'Kart kodu: ' : 'Card code: '}</span>
              {formatMemberCode(member.code)}
            </p>
            <Button className="mt-3.5 w-full" onClick={() => setPassOpen(true)}>
              {tr ? 'Kasada göster' : 'Show at the counter'}
            </Button>
          </section>
          {!staffHref && (
            <Suggestion
              locale={locale}
              suggestions={[
                {
                  id: 'account',
                  when: canLink && member.visits >= 1,
                  title: tr ? 'Kartı kaydedin' : 'Keep this card',
                  body: tr ? 'Ücretsiz Buaze hesabınızda durur, telefonunuz değişse de kaybolmaz.' : 'It stays in your free Buaze account, even if you change phones.',
                  action: viewer.signedIn ? (
                    <Button busy={linking} onClick={() => void addToAccount()}>
                      {tr ? 'Hesabıma ekle' : 'Add to my account'}
                    </Button>
                  ) : (
                    <a className="cp-button" href={signUpHref}>
                      {tr ? 'Kaydet' : 'Keep it'}
                    </a>
                  ),
                },
                {
                  id: 'home',
                  when: home.way !== null && member.visits >= 2,
                  title: tr ? 'Ana ekrana ekleyin' : 'Add it to your home screen',
                  body: tr ? 'Kartınız uygulama gibi tek dokunuşla açılır.' : 'Your card opens in one tap, like an app.',
                  action: <Button onClick={() => (home.way === 'prompt' ? void home.ask() : setSheet('home'))}>{home.way === 'prompt' ? (tr ? 'Ekle' : 'Add') : tr ? 'Nasıl eklerim?' : 'Show me how'}</Button>,
                },
                {
                  id: 'notify',
                  when: push.state === 'off' && next !== null && member.balance * 2 > next.reward.cost,
                  title: tr ? 'Ödül hazır olunca haber verelim' : 'We can tell you when it is ready',
                  body: tr ? 'Yalnız ödülünüz hazır olunca ve doğum gününüzde. Reklam yok.' : 'Only when your reward is ready and on your birthday. No ads.',
                  action: (
                    <Button busy={push.busy} onClick={() => void push.turnOn()}>
                      {tr ? 'Haber ver' : 'Tell me'}
                    </Button>
                  ),
                },
              ]}
            />
          )}
        </div>

        <section>
          <h2 className="text-[17px]">{tr ? 'Ödüller' : 'Rewards'}</h2>
          <div className="cp-rows mt-3">
            {program.rewards.map((r) => (
              <Row
                key={r.id}
                icon={Gift}
                label={r.title}
                value={r.description && <span className="whitespace-normal">{r.description}</span>}
                end={
                  member.balance >= r.cost ? (
                    <span className="cp-chip" data-tone="used">
                      {tr ? 'Hazır' : 'Ready'}
                    </span>
                  ) : (
                    <Cost>{`${r.cost} ${unitLabel(kind, r.cost, locale)}`}</Cost>
                  )
                }
              />
            ))}
            {tierAhead && (
              <Row
                icon={Crown}
                label={tierAhead.tier.name}
                value={<span className="whitespace-normal">{tierAhead.tier.perk}</span>}
                end={<Cost>{tr ? `${tierAhead.visitsLeft} ziyaret sonra` : `in ${tierAhead.visitsLeft} visits`}</Cost>}
              />
            )}
          </div>
        </section>

        <PortalOffers offers={portal.offers} locale={locale} />

        <div className="cp-rows">
          {card.events[0] && (
            <Row
              icon={History}
              label={tr ? 'Son hareketler' : 'Recent activity'}
              value={`${historyWords(card.events[0], kind, locale).text}, ${formatDay(card.events[0].createdAt, locale)}`}
              onClick={() => setSheet('history')}
            />
          )}
          <Row icon={Info} label={tr ? 'Nasıl çalışır?' : 'How it works'} onClick={() => setSheet('how')} />
          {contact.length > 0 && <Row icon={Phone} label={tr ? 'İletişim' : 'Contact'} value={contact.map((c) => c.label).join(', ')} onClick={() => setSheet('contact')} />}
          {!staffHref && <Row icon={Settings2} label={tr ? 'Kart seçenekleri' : 'Card options'} onClick={() => setSheet('options')} />}
        </div>
        <PortalFooter locale={locale} slug={slug} businessName={business.name} />
      </div>

      <Sheet open={sheet === 'history'} onClose={() => setSheet(null)} title={tr ? 'Son hareketler' : 'Recent activity'} locale={locale}>
        <CardHistory card={card} locale={locale} />
      </Sheet>
      <Sheet open={sheet === 'how'} onClose={() => setSheet(null)} title={tr ? 'Nasıl çalışır?' : 'How it works'} locale={locale}>
        <PortalRewardsInfo
          locale={locale}
          kind={kind}
          earnLine={earnRuleLine(program, locale)}
          birthdayReward={program.birthdayReward}
          tiers={program.tiers}
          terms={program.terms}
          branchNames={business.branchNames}
          validUntil={lapses && formatDay(lapses, locale)}
        />
      </Sheet>
      <Sheet open={sheet === 'contact'} onClose={() => setSheet(null)} title={business.name} locale={locale}>
        <PortalContact lines={contact} />
      </Sheet>
      <Sheet open={sheet === 'home'} onClose={() => setSheet(null)} title={tr ? 'Ana ekrana ekleyin' : 'Add to your home screen'} locale={locale}>
        <HomeScreenSteps locale={locale} />
      </Sheet>
      <Sheet open={sheet === 'notify'} onClose={() => setSheet(null)} title={tr ? 'Bildirimler' : 'Notifications'} locale={locale}>
        <PushChoice push={push} locale={locale} onSteps={() => setSheet('home')} />
      </Sheet>
      <Sheet open={sheet === 'link'} onClose={() => setSheet(null)} title={tr ? 'Kartı hesabınıza ekleyin' : 'Add the card to your account'} locale={locale}>
        {linkResult && <LinkCardForm token={token} locale={locale} start={linkResult} onDone={linked} />}
      </Sheet>
      <Sheet open={sheet === 'leave'} onClose={() => setSheet(null)} title={tr ? 'Kartı sil' : 'Delete the card'} locale={locale}>
        <LeaveForm locale={locale} token={token} slug={slug} member={member} viewerOwns={owns} onLeft={() => setGone('left')} onCancel={() => setSheet(null)} />
      </Sheet>
      <Sheet open={sheet === 'options'} onClose={() => setSheet(null)} title={tr ? 'Kart seçenekleri' : 'Card options'} locale={locale}>
        <div className="cp-rows">
          {owns ? (
            <Row icon={WalletCards} label={tr ? 'Kartlarım' : 'My cards'} value={tr ? 'Bu kart hesabınızda' : 'This card is in your account'} href="/hesap" />
          ) : canLink ? (
            viewer.signedIn ? (
              <Row
                icon={UserRound}
                label={tr ? 'Kartı hesabıma ekle' : 'Add the card to my account'}
                end={linking ? <Loader2 size={18} className="shrink-0 animate-spin" aria-hidden="true" /> : undefined}
                onClick={() => void addToAccount()}
              />
            ) : (
              <Row icon={UserRound} label={tr ? 'Kartı kaydet' : 'Keep this card'} value={tr ? 'Ücretsiz Buaze hesabı' : 'Free Buaze account'} href={signUpHref} />
            )
          ) : (
            <Row icon={UserRound} label={tr ? 'Hesabıma giriş yap' : 'Sign in to my account'} value={tr ? 'Bu kart bir hesaba bağlı' : 'This card is in an account'} href={`/hesap/giris?${lang}next=${encodeURIComponent(path)}`} />
          )}
          {home.way && (
            <Row icon={Smartphone} label={tr ? 'Ana ekrana ekle' : 'Add to home screen'} onClick={() => (home.way === 'prompt' ? void home.ask() : setSheet('home'))} />
          )}
          {push.state !== 'unsupported' && (
            <Row icon={Bell} label={tr ? 'Bildirimler' : 'Notifications'} value={push.state === 'on' ? (tr ? 'Açık' : 'On') : tr ? 'Kapalı' : 'Off'} onClick={() => setSheet('notify')} />
          )}
          <Row
            icon={Volume2}
            label={tr ? 'Ses' : 'Sound'}
            value={sound ? (tr ? 'Açık' : 'On') : tr ? 'Kapalı' : 'Off'}
            end={<span className="cp-link">{sound ? (tr ? 'Kapat' : 'Turn off') : tr ? 'Aç' : 'Turn on'}</span>}
            onClick={() => {
              setSoundOn(!sound);
              setSound(!sound);
              playSound('tap');
            }}
          />
          <Row icon={UserPlus} label={tr ? 'Bu telefonda başka biri için kart aç' : 'Open a card for someone else on this phone'} href={`/l/${slug}?${lang}new=1`} />
          <Row icon={Trash2} label={tr ? 'Kartı sil ve programdan ayrıl' : 'Delete the card and leave'} danger onClick={() => setSheet('leave')} />
        </div>
      </Sheet>

      <CounterPass
        open={passOpen}
        onClose={() => setPassOpen(false)}
        cards={[
          {
            id: member.code,
            businessName: business.name,
            logoUrl: portal.logoUrl,
            accentColor: business.color,
            code: member.code,
            qr,
            kind,
            balance: member.balance,
            rewards: program.rewards,
          },
        ]}
        locale={locale}
      />
      <Moment words={words} />
    </>
  );

  if (firstVisit) {
    return (
      <div className="cp-page">
        <PortalHeader portal={portal} businessName={business.name} programName={program.name} accentColor={business.color} stampShape={program.stampShape} />
        <main className="cp-column cp-main !pt-6">{page}</main>
      </div>
    );
  }
  return (
    <CustomerPage
      start={brand}
      end={
        staffHref ? undefined : (
          <Link href="/hesap" prefetch={false} className="cp-round" aria-label={tr ? 'Kartlarım' : 'My cards'}>
            <WalletCards size={20} strokeWidth={1.8} aria-hidden="true" />
          </Link>
        )
      }
    >
      {page}
    </CustomerPage>
  );
}

/** As large as the phone allows with the head, the card and the button still on the first screen. */
const QR_SIZE = 'clamp(148px, calc(100dvh - 470px), 216px)';

function Cost({ children }: { children: string }) {
  return <span className="shrink-0 text-[14px] tabular-nums text-[color:var(--cp-muted)]">{children}</span>;
}
