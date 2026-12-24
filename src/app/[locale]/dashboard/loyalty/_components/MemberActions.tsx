'use client';

// One customer's card at the counter (§60): who it is, the card, one big
// button for the visit, the rewards that are ready; showing the card's QR,
// writing a key fob and corrections stand behind "…".
// Used by the panel counter, the members list and the staff mode of the
// customer's card page (§61). Each success says in one line what happened,
// lands with motion (new stamps stamp in, a ring for a visit, confetti for a
// reward), a sound when the device's sound is on (`buaze:sound`, unlocked by
// a tap) and a short vibration on phones. Managers can take it back at once.
import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Check, Loader2, Minus, MoreHorizontal, Plus, X } from 'lucide-react';
import { AlertBanner, Modal, PulseMenu, PulseMenuDivider, PulseMenuItem } from '@/components/ui';
import LoyaltyCardFace from '@/components/loyalty/LoyaltyCardFace';
import ConfettiBurst from '@/components/loyalty/ConfettiBurst';
import '@/components/loyalty/loyalty-motion.css';
import { haptic, playSound } from '@/lib/loyalty-sound';
import { webNfcSupported } from '@/lib/web-nfc';
import NfcDialog from '@/components/panel/nfc/NfcDialog';
import {
  birthdayGiftAvailable,
  cardStatus,
  computeEarn,
  expiresAt,
  formatPhoneForDisplay,
  nextTier,
  redeemableRewards,
  tierFor,
  unitLabel,
  LOYALTY_LIMITS,
} from '@/lib/loyalty';
import AdjustDialog from './AdjustDialog';
import {
  eventLabel,
  loyaltyFetch,
  loyaltyMessage,
  relativeDay,
  type AccessDto,
  type EventDto,
  type MemberDto,
  type ProgramDto,
  LoyaltyApiError,
} from './loyalty-client';

interface Props {
  locale: 'tr' | 'en';
  restaurantId: string;
  restaurantName: string;
  program: ProgramDto;
  member: MemberDto;
  access: AccessDto;
  onChange: (member: MemberDto) => void;
  /** Show history under the actions (members tab, staff mode). */
  withHistory?: boolean;
  /** Off where the name already stands above (a dialog's title). */
  titled?: boolean;
  /** "Puts the card away": a close button beside the menu. */
  onClose?: () => void;
  /** Adds "delete this member" to the menu (members tab, managers). */
  onDelete?: () => void;
  /** Told what was done, in the words shown ("1 damga eklendi"). */
  onDone?: (member: MemberDto, text: string) => void;
}

type Result = { member: MemberDto; amount?: number; rewardTitle?: string };
type Give = { type: 'reward'; id: string; title: string; cost: number } | { type: 'birthday'; title: string };

export default function MemberActions({
  locale,
  restaurantId,
  restaurantName,
  program,
  member,
  access,
  onChange,
  withHistory = false,
  titled = true,
  onClose,
  onDelete,
  onDone,
}: Props) {
  const tr = locale === 'tr';
  const api = `/api/restaurants/${restaurantId}/loyalty/members/${member.id}`;
  const [count, setCount] = useState(1);
  const [spend, setSpend] = useState('');
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [cooldown, setCooldown] = useState(false);
  /** The last success; `undo` is what takes it back. */
  const [done, setDone] = useState<{ text: string; undo: { delta: number; label: string } | null } | null>(null);
  const [events, setEvents] = useState<EventDto[] | null>(null);
  const [showQr, setShowQr] = useState(false);
  const [adjusting, setAdjusting] = useState(false);
  const [giving, setGiving] = useState<Give | null>(null);
  const [nfcReady, setNfcReady] = useState(false);
  const [nfcUrl, setNfcUrl] = useState<string | null>(null);
  const [nfcOpen, setNfcOpen] = useState(false);
  useEffect(() => setNfcReady(webNfcSupported()), []);

  const openNfc = async () => {
    setNfcUrl(null);
    setNfcOpen(true);
    try {
      const r = await loyaltyFetch<{ url: string }>(`/api/restaurants/${restaurantId}/loyalty/qr?member=${member.id}&format=url`);
      setNfcUrl(r.url);
    } catch (err) {
      setNfcOpen(false);
      setError(loyaltyMessage(err, locale));
    }
  };
  /** The last successful action, replayed as motion on the card. */
  const [burst, setBurst] = useState<{ id: number; from: number | null; earned: boolean; reward: boolean } | null>(null);
  const burstId = useRef(0);

  const kind = program.kind;
  const unit = (n: number) => `${n.toLocaleString(tr ? 'tr-TR' : 'en-GB')} ${unitLabel(kind, n, locale)}`;
  const tier = tierFor(member.visits, program.tiers);
  const upcoming = nextTier(member.visits, program.tiers);
  const redeemable = redeemableRewards(member.balance, program.rewards);
  const birthday = birthdayGiftAvailable(program, member, new Date());
  const expiry = expiresAt(member, program.expiryDays);
  const spendNumber = Number.parseInt(spend, 10);
  const spending = Number.isFinite(spendNumber) ? spendNumber : 0;
  const earnPreview = computeEarn(program, { count, spend: spending });
  const asksSpend = kind === 'points' && program.pointsPerSpend > 0 && program.spendStep > 0;
  const paused = !program.isActive;
  const canServe = access.operate && !paused;

  useEffect(() => {
    setCooldown(false);
    setError(null);
    setDone(null);
    setCount(1);
    setSpend('');
    setBurst(null);
    setAdjusting(false);
    setGiving(null);
  }, [member.id]);

  useEffect(() => {
    if (!withHistory) return;
    let alive = true;
    loyaltyFetch<{ events: EventDto[] }>(api)
      .then((r) => alive && setEvents(r.events))
      .catch(() => alive && setEvents([]));
    return () => {
      alive = false;
    };
  }, [api, withHistory, member.balance, member.visits]);

  const act = async (
    key: 'earn' | 'redeem' | 'birthday' | 'adjust',
    body: Record<string, unknown>,
    success: (r: Result) => { text: string; undo?: { delta: number; label: string } },
  ): Promise<boolean> => {
    setBusy(key);
    setError(null);
    setDone(null);
    const before = member.balance;
    try {
      const r = await loyaltyFetch<Result>(`${api}/actions`, { method: 'POST', body: JSON.stringify(body) });
      onChange(r.member);
      const reward = key === 'redeem' || key === 'birthday';
      burstId.current += 1;
      setBurst({
        id: burstId.current,
        // New stamps land one by one; the points figure pops.
        from: key === 'earn' ? (kind === 'stamps' ? before : 0) : null,
        earned: key === 'earn',
        reward,
      });
      playSound(reward ? 'reward' : key === 'earn' ? 'stamp' : 'tap');
      haptic(reward ? [18, 50, 28] : 16);
      setCooldown(false);
      const said = success(r);
      setDone({ text: said.text, undo: access.manage ? said.undo ?? null : null });
      onDone?.(r.member, said.text);
      setSpend('');
      setCount(1);
      return true;
    } catch (err) {
      if (err instanceof LoyaltyApiError && err.code === 'COOLDOWN') setCooldown(true);
      setError(loyaltyMessage(err, locale));
      return false;
    } finally {
      setBusy(null);
    }
  };

  const earn = (override = false) =>
    act('earn', { type: 'earn', ...(kind === 'stamps' ? { count } : { spend: spending }), ...(override ? { override: true } : {}) }, (r) => {
      const amount = r.amount ?? 0;
      return {
        text: tr ? `${unit(amount)} eklendi` : `${unit(amount)} added`,
        undo: amount > 0 ? { delta: -amount, label: tr ? `${kind === 'stamps' ? 'Damgayı' : 'Puanı'} geri al` : `Take ${amount === 1 ? 'it' : 'them'} back` } : undefined,
      };
    });

  const undo = (delta: number) =>
    act('adjust', { type: 'adjust', delta, note: tr ? 'Kasada geri alındı' : 'Taken back at the counter' }, () => ({
      text: delta < 0 ? (tr ? `${unit(-delta)} geri alındı` : `${unit(-delta)} taken back`) : tr ? `${unit(delta)} geri verildi` : `${unit(delta)} given back`,
    }));

  const give = (what: Give) => {
    setGiving(null);
    if (what.type === 'birthday') {
      void act('birthday', { type: 'birthday' }, () => ({ text: tr ? 'Doğum günü hediyesi verildi' : 'Birthday gift given' }));
      return;
    }
    void act('redeem', { type: 'redeem', rewardId: what.id }, (r) => ({
      text: tr ? `${r.rewardTitle ?? what.title} verildi` : `${r.rewardTitle ?? what.title} given`,
      undo: { delta: what.cost, label: tr ? `${unit(what.cost)} geri ver` : `Give ${unit(what.cost)} back` },
    }));
  };

  const phone = access.manage && member.phone ? member.phone : null;
  const hasMenu = access.operate || Boolean(onDelete);
  // "bugün" inside a sentence; a date keeps its capital month.
  const lastDay = member.lastVisitAt ? relativeDay(member.lastVisitAt, locale) : null;
  const last = lastDay && !/\d/.test(lastDay) ? lastDay.toLocaleLowerCase(tr ? 'tr' : 'en') : lastDay;

  const quietLines = [
    upcoming &&
      (tr ? `${upcoming.visitsLeft} ziyaret sonra ${upcoming.tier.name} olur.` : `${upcoming.visitsLeft} more ${upcoming.visitsLeft === 1 ? 'visit' : 'visits'} to ${upcoming.tier.name}.`),
    expiry &&
      `${tr ? 'Bakiye' : 'The balance is valid until'} ${expiry.toLocaleDateString(tr ? 'tr-TR' : 'en-GB', { day: 'numeric', month: 'long', year: 'numeric' })}${tr ? ' tarihine kadar geçerli.' : '.'}`,
  ].filter(Boolean);

  return (
    <div>
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0 flex-1">
          {titled && (
            <h2 className="pn-card-title truncate text-pn-ink">{member.name || (tr ? 'İsimsiz üye' : 'Unnamed member')}</h2>
          )}
          <p className="mt-0.5 text-[13px] leading-[1.5] text-pn-muted">
            {last ? `${tr ? 'Son ziyaret' : 'Last visit'} ${last}, ${member.visits} ${tr ? 'ziyaret' : member.visits === 1 ? 'visit' : 'visits'}` : tr ? 'Henüz ziyareti yok' : 'No visits yet'}
          </p>
          {(phone || member.phoneMasked || (access.manage && member.email)) && (
            <p className="flex flex-wrap gap-x-3 text-[13px] leading-[1.5] text-pn-muted">
              {phone ? (
                <a href={`tel:${phone}`} className="tabular-nums underline-offset-4 hover:underline">
                  {formatPhoneForDisplay(phone)}
                </a>
              ) : (
                member.phoneMasked && <span className="tabular-nums">{member.phoneMasked}</span>
              )}
              {access.manage && member.email && <span className="min-w-0 truncate">{member.email}</span>}
            </p>
          )}
        </div>
        <div className="-mr-2.5 -mt-2.5 flex shrink-0">
          {hasMenu && (
            <PulseMenu
              className="min-w-[230px]"
              trigger={
                <button type="button" className="pn-quiet-btn" aria-label={tr ? 'Kart işlemleri' : 'Card actions'}>
                  <MoreHorizontal size={19} aria-hidden="true" />
                </button>
              }
            >
              {access.operate && (
                <PulseMenuItem onSelect={() => window.setTimeout(() => setShowQr(true), 120)}>
                  {tr ? 'Kartın kodunu göster' : 'Show the card’s code'}
                </PulseMenuItem>
              )}
              {access.operate && nfcReady && (
                <PulseMenuItem onSelect={() => window.setTimeout(() => void openNfc(), 120)}>
                  {tr ? 'NFC anahtarlığa yaz' : 'Write to an NFC key fob'}
                </PulseMenuItem>
              )}
              {access.manage && !paused && (
                <PulseMenuItem
                  onSelect={() => {
                    setError(null);
                    window.setTimeout(() => setAdjusting(true), 120);
                  }}
                >
                  {tr ? 'Bakiyeyi düzelt' : 'Correct the balance'}
                </PulseMenuItem>
              )}
              {onDelete && (
                <>
                  <PulseMenuDivider />
                  <PulseMenuItem danger onSelect={() => window.setTimeout(onDelete, 120)}>
                    {tr ? 'Üyeyi sil' : 'Delete the member'}
                  </PulseMenuItem>
                </>
              )}
            </PulseMenu>
          )}
          {onClose && (
            <button type="button" className="pn-quiet-btn" onClick={onClose} aria-label={tr ? 'Kartı kapat' : 'Close the card'}>
              <X size={19} aria-hidden="true" />
            </button>
          )}
        </div>
      </div>

      <div className="mt-4 grid gap-5 md:grid-cols-[minmax(0,340px)_minmax(0,1fr)] md:gap-8">
        <div key={burst?.id ?? 'still'} className={`relative self-start ${burst ? 'bzl-bump' : ''}`}>
          {burst?.earned && (
            <span aria-hidden="true" className="bzl-ring pointer-events-none absolute inset-0 rounded-[26px] border-[3px] border-pn-ink" />
          )}
          <LoyaltyCardFace
            businessName={restaurantName}
            programName={program.name}
            kind={kind}
            balance={member.balance}
            rewards={program.rewards}
            accentColor={program.accentColor}
            stampShape={program.stampShape}
            logoUrl={program.portal.logoUrl}
            status={cardStatus(program, member, new Date(), locale).text}
            memberName={member.name?.split(/\s+/)[0] ?? null}
            code={member.code}
            tierName={tier?.name ?? null}
            locale={locale}
            highlightFrom={burst?.from ?? null}
          />
          {burst?.reward && <ConfettiBurst className="left-1/2 top-1/2 z-10" count={28} reach={70} fall={90} />}
        </div>

        <div className="min-w-0 space-y-4">
          {paused && (
            <p className="text-[14px] leading-[1.55] text-pn-warn">
              {tr ? 'Kart yayında değil, işlem yapılamaz.' : 'The card is not published, so nothing can be added.'}
            </p>
          )}

          {canServe && (
            <div>
              <div className="flex flex-wrap items-end gap-2">
                {kind === 'stamps' ? (
                  <div role="group" className="inline-flex h-[52px] items-center rounded-full border border-pn-line-strong bg-white" aria-label={tr ? 'Damga adedi' : 'Stamp count'}>
                    <button type="button" className="flex h-[50px] w-11 items-center justify-center rounded-full text-pn-ink disabled:opacity-30" disabled={count <= 1} onClick={() => setCount((c) => Math.max(1, c - 1))} aria-label={tr ? 'Azalt' : 'Less'}>
                      <Minus size={17} aria-hidden="true" />
                    </button>
                    <span className="w-6 text-center text-[17px] font-medium tabular-nums" aria-live="polite">
                      {count}
                    </span>
                    <button type="button" className="flex h-[50px] w-11 items-center justify-center rounded-full text-pn-ink disabled:opacity-30" disabled={count >= LOYALTY_LIMITS.stampsPerVisitMax} onClick={() => setCount((c) => Math.min(LOYALTY_LIMITS.stampsPerVisitMax, c + 1))} aria-label={tr ? 'Artır' : 'More'}>
                      <Plus size={17} aria-hidden="true" />
                    </button>
                  </div>
                ) : (
                  asksSpend && (
                    <label className="block">
                      <span className="mb-2 block text-[14px] font-medium text-pn-ink">{tr ? 'Harcama (TL)' : 'Spent (TL)'}</span>
                      <input
                        type="text"
                        inputMode="numeric"
                        autoComplete="off"
                        value={spend}
                        onChange={(e) => {
                          const n = Number.parseInt(e.target.value.replace(/\D/g, ''), 10);
                          setSpend(Number.isFinite(n) ? String(Math.min(n, LOYALTY_LIMITS.spendMax)) : '');
                        }}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter' && earnPreview > 0 && !busy) void earn();
                        }}
                        className="bz-input !min-h-[52px] w-32 tabular-nums"
                        placeholder="0"
                        enterKeyHint="done"
                      />
                    </label>
                  )
                )}
                <button
                  type="button"
                  className="bz-btn-primary !min-h-[52px] min-w-[128px] flex-1 !px-4 !text-[16px]"
                  disabled={busy !== null || earnPreview <= 0}
                  aria-busy={busy === 'earn' || undefined}
                  onClick={() => void earn()}
                >
                  {busy === 'earn' && <Loader2 size={17} className="animate-spin" aria-hidden="true" />}
                  {kind === 'stamps'
                    ? count === 1
                      ? tr
                        ? 'Damga ekle'
                        : 'Add a stamp'
                      : tr
                        ? `${count} damga ekle`
                        : `Add ${count} stamps`
                    : earnPreview > 0
                      ? tr
                        ? `${unit(earnPreview)} ekle`
                        : `Add ${unit(earnPreview)}`
                      : tr
                        ? 'Puan ekle'
                        : 'Add points'}
                </button>
              </div>

              <div className="mt-2 text-[14px] leading-[1.5]" aria-live="polite">
                {done && (
                  <p key={burst?.id ?? 'done'} className="flex flex-wrap items-center gap-x-4">
                    <span className="inline-flex min-h-[44px] items-center gap-2 text-pn-positive">
                      <Check size={16} strokeWidth={2.4} aria-hidden="true" />
                      {tr ? `${done.text}, bakiye ${member.balance}.` : `${done.text}, balance ${member.balance}.`}
                    </span>
                    {done.undo && (
                      <button
                        type="button"
                        className="inline-flex min-h-[44px] items-center text-pn-ink underline underline-offset-4 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-pn-accent"
                        disabled={busy !== null}
                        onClick={() => done.undo && void undo(done.undo.delta)}
                      >
                        {done.undo.label}
                      </button>
                    )}
                  </p>
                )}
                {error && !adjusting && (
                  <div className="flex flex-wrap items-center gap-x-4 gap-y-1 pt-1.5">
                    <p role="alert" className={cooldown ? 'text-pn-warn' : 'text-pn-negative'}>
                      {error}
                    </p>
                    {cooldown && (
                      <button type="button" className="bz-btn" onClick={() => void earn(true)} disabled={busy !== null}>
                        {tr ? 'Yine de ekle' : 'Add it anyway'}
                      </button>
                    )}
                  </div>
                )}
              </div>
            </div>
          )}
          {!canServe && error && <AlertBanner kind="danger">{error}</AlertBanner>}

          {canServe && (redeemable.length > 0 || birthday) && (
            <section aria-label={tr ? 'Hazır ödüller' : 'Rewards that are ready'}>
              <h3 className="text-[15px] font-medium text-pn-ink">{tr ? 'Ödülü hazır' : 'Reward ready'}</h3>
              <ul className="pn-list mt-1">
                {redeemable.map((r) => (
                  <li key={r.id} className="flex items-center gap-3 py-2.5">
                    <span className="min-w-0 flex-1">
                      <span className="block break-words text-[15px] leading-[1.35] text-pn-ink">{r.title}</span>
                      <span className="block text-[13px] text-pn-muted">{unit(r.cost)}</span>
                    </span>
                    <button
                      type="button"
                      className="bz-btn shrink-0"
                      disabled={busy !== null}
                      aria-label={tr ? `Ödülü ver: ${r.title}` : `Give the reward: ${r.title}`}
                      onClick={() => setGiving({ type: 'reward', id: r.id, title: r.title, cost: r.cost })}
                    >
                      {tr ? 'Ödülü ver' : 'Give it'}
                    </button>
                  </li>
                ))}
                {birthday && program.birthdayReward && (
                  <li className="flex items-center gap-3 py-2.5">
                    <span className="min-w-0 flex-1">
                      <span className="block break-words text-[15px] leading-[1.35] text-pn-ink">{program.birthdayReward}</span>
                      <span className="block text-[13px] text-pn-muted">{tr ? 'Bu ay doğum günü' : 'Birthday this month'}</span>
                    </span>
                    <button
                      type="button"
                      className="bz-btn shrink-0"
                      disabled={busy !== null}
                      onClick={() => setGiving({ type: 'birthday', title: program.birthdayReward ?? '' })}
                    >
                      {tr ? 'Hediyeyi ver' : 'Give the gift'}
                    </button>
                  </li>
                )}
              </ul>
            </section>
          )}

          {(tier?.perk || quietLines.length > 0) && (
            <div className="text-[13px] leading-[1.55] text-pn-muted">
              {tier?.perk && (
                <p className="text-[14px] text-pn-ink">
                  {tier.name}: {tier.perk}
                </p>
              )}
              {quietLines.length > 0 && <p>{quietLines.join(' ')}</p>}
            </div>
          )}
        </div>
      </div>

      {withHistory && (
        <section className="mt-6">
          <h3 className="text-[15px] font-medium text-pn-ink">{tr ? 'Geçmiş' : 'History'}</h3>
          {events === null ? (
            <p className="mt-2 text-[13px] text-pn-muted">{tr ? 'Yükleniyor' : 'Loading'}</p>
          ) : events.length === 0 ? (
            <p className="mt-2 text-[13px] text-pn-muted">{tr ? 'Henüz hareket yok.' : 'No activity yet.'}</p>
          ) : (
            <ul className="pn-list mt-1">
              {events.map((e) => (
                <li key={e.id} className="flex items-baseline gap-3 py-2.5 text-[14px]">
                  <span className="min-w-0 flex-1">
                    <span className="block break-words text-pn-ink">{eventLabel(e, unitLabel(kind, Math.abs(e.amount), locale), locale)}</span>
                    <span className="block text-[13px] text-pn-muted">{relativeDay(e.createdAt, locale)}</span>
                  </span>
                  {e.amount !== 0 && (
                    <span className="shrink-0 tabular-nums text-pn-ink">
                      {e.amount > 0 ? `+${e.amount}` : `−${-e.amount}`}
                    </span>
                  )}
                </li>
              ))}
            </ul>
          )}
        </section>
      )}

      {/* In <body>: the till on /l stands in an animated section, and a dialog in there would open inside it. */}
      {(giving || adjusting || nfcOpen || showQr) &&
        createPortal(
          <>
            {giving && (
              <Modal
                title={giving.title}
                onClose={() => setGiving(null)}
                size={420}
                footer={
                  <>
                    <button type="button" className="bz-btn" onClick={() => setGiving(null)}>
                      {tr ? 'Vazgeç' : 'Cancel'}
                    </button>
                    <button type="button" className="bz-btn-primary" disabled={busy !== null} onClick={() => give(giving)}>
                      {giving.type === 'birthday' ? (tr ? 'Hediyeyi ver' : 'Give the gift') : tr ? 'Ödülü ver' : 'Give the reward'}
                    </button>
                  </>
                }
              >
                <p className="text-[15px] leading-[1.55] text-pn-ink">
                  {giving.type === 'birthday'
                    ? tr
                      ? 'Doğum günü hediyesi yılda bir kez verilir, bakiye değişmez.'
                      : 'The birthday gift is given once a year; the balance stays the same.'
                    : tr
                      ? `Bakiyeden ${unit(giving.cost)} düşer, ${unit(Math.max(0, member.balance - giving.cost))} kalır.`
                      : `${unit(giving.cost)} come off the balance and ${unit(Math.max(0, member.balance - giving.cost))} stay.`}
                </p>
              </Modal>
            )}

            {adjusting && (
              <AdjustDialog
                locale={locale}
                kind={kind}
                balance={member.balance}
                busy={busy === 'adjust'}
                error={error}
                onClose={() => {
                  setAdjusting(false);
                  setError(null);
                }}
                onSubmit={(delta, note) =>
                  void act('adjust', { type: 'adjust', delta, note }, () => ({ text: tr ? 'Bakiye düzeltildi' : 'Balance corrected' })).then((ok) => {
                    if (ok) setAdjusting(false);
                  })
                }
              />
            )}

            {nfcOpen && (
              <NfcDialog
                locale={locale}
                mode="write"
                target="fob"
                url={nfcUrl}
                title={tr ? 'Kartı NFC anahtarlığa yaz' : 'Write the card to an NFC key fob'}
                onClose={() => setNfcOpen(false)}
              />
            )}

            {showQr && (
              <CardCodeDialog locale={locale} restaurantId={restaurantId} memberId={member.id} title={tr ? 'Kartın kodu' : 'The card’s code'} onClose={() => setShowQr(false)} />
            )}
          </>,
          document.body,
        )}
    </div>
  );
}

/** The customer scans it with their own phone and has the card on it. */
export function CardCodeDialog({
  locale,
  restaurantId,
  memberId,
  title,
  onClose,
}: {
  locale: 'tr' | 'en';
  restaurantId: string;
  memberId: string;
  title: string;
  onClose: () => void;
}) {
  const tr = locale === 'tr';
  return (
    <Modal title={title} onClose={onClose} size={380}>
      <img
        src={`/api/restaurants/${restaurantId}/loyalty/qr?member=${memberId}`}
        alt={tr ? 'Kart bağlantısının QR kodu' : 'QR code of the card link'}
        width={260}
        height={260}
        className="mx-auto h-[260px] w-[260px] rounded-[16px] bg-pn-canvas"
      />
      <p className="mt-3 text-center text-[14px] leading-[1.55] text-pn-muted">
        {tr ? 'Müşteri kendi telefonuyla okutsun, kartı telefonunda açılır.' : 'The customer scans it with their own phone and the card opens there.'}
      </p>
    </Modal>
  );
}
