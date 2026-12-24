'use client';

/**
 * How one person gets into their panel (CLAUDE.md §69): a link by mail or
 * WhatsApp, a code they scan from this screen, a password. Also for the day
 * their phone changes; here the owner sees which phones are signed in.
 */
import { useCallback, useEffect, useId, useRef, useState } from 'react';
import { Check, Copy, KeyRound, Loader2, Mail, RotateCw, Smartphone } from 'lucide-react';
import { Field, Modal } from '@/components/ui';
import type { AttendancePageData, PanelLocale, PanelStaff } from '@/lib/attendance-panel';
import { SCREEN_LINK_MINUTES, staffEmail, type StaffAccess } from '@/lib/staff-access';
import { inviteMessage, whatsAppLink } from '@/lib/staff-words';
import { changeAccess, passwordWay, readAccess, type SignedInPhone } from './access-client';
import { accessCopy, accessText, businessDay } from './access-copy';
import { AttendanceRequestError, attendanceErrorText, attendanceRequest } from './attendance-client';
import { Password, WhatsAppButton } from './HandOver';
import { PrintSlipsButton } from './StaffSlips';
import { setupCopy } from './setup-copy';
import { BusyButton, Choices, CopyButton, CopyIconButton, QrImage, useQrShape } from './setup-kit';

type Way = 'send' | 'qr' | 'password';
type Business = Pick<AttendancePageData, 'restaurantId' | 'restaurantName' | 'slug'>;

/** The page asks how it went this often while a code is on the screen. */
const ASK_MS = 2_500;

interface WayProps {
  locale: PanelLocale;
  business: Business;
  person: PanelStaff;
  onAccess: (access: StaffAccess, phones?: readonly SignedInPhone[]) => void;
}

export default function AccessDialog({
  locale,
  business,
  person,
  onChanged,
  onClose,
}: {
  locale: PanelLocale;
  business: Business;
  person: PanelStaff;
  onChanged: (person: PanelStaff) => void;
  onClose: () => void;
}) {
  const t = accessCopy(locale);
  const [access, setAccess] = useState(person.access);
  const [phones, setPhones] = useState<readonly SignedInPhone[]>([]);
  // Somebody with a contact is usually not standing here; without one the code on the screen is the shortest way.
  const [way, setWay] = useState<Way>(person.email || person.phone ? 'send' : 'qr');
  const [closing, setClosing] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  /** A password on the screen that nobody has got yet. */
  const [unhanded, setUnhanded] = useState(false);

  // The list behind the dialog shows the same.
  const latest = useRef(person);
  latest.current = person;
  const changed = useRef(onChanged);
  changed.current = onChanged;
  const learn = useCallback((next: StaffAccess, on?: readonly SignedInPhone[]) => {
    setAccess(next);
    if (on) setPhones(on);
    changed.current({ ...latest.current, access: next });
  }, []);
  useEffect(() => {
    let stopped = false;
    readAccess(business.restaurantId, person.id).then(
      (answer) => {
        if (stopped) return;
        setAccess(answer.access);
        setPhones(answer.phones);
      },
      () => undefined, // What the list knew stays on the screen.
    );
    return () => {
      stopped = true;
    };
  }, [business.restaurantId, person.id]);

  const act = async (job: () => Promise<void>) => {
    setBusy(true);
    setError(null);
    try {
      await job();
    } catch (err) {
      setError(attendanceErrorText(err, locale));
    } finally {
      setBusy(false);
    }
  };
  const signOut = (phone: SignedInPhone) =>
    act(async () => {
      const answer = await changeAccess(business.restaurantId, person.id, { do: 'signout', phone: phone.id });
      learn(answer.access, answer.phones);
    });
  const closePanel = () =>
    act(async () => {
      const answer = await changeAccess(business.restaurantId, person.id, { do: 'close' });
      learn(answer.access, answer.phones);
      setClosing(false);
    });

  const props: WayProps = { locale, business, person, onAccess: learn };
  return (
    <Modal
      title={person.name}
      onClose={onClose}
      size={560}
      closeGuard={() => unhanded}
      closeConfirm={{ ...t.handOver.notHanded, ...t.password.notHanded }}
      footer={
        closing ? (
          <div className="w-full">
            <p className="text-[14px] font-medium text-pn-ink">{t.close.title(person.name)}</p>
            <p className="mt-1 text-[13px] leading-[1.5] text-pn-muted">{t.close.body}</p>
            <div className="mt-3 flex gap-2 sm:justify-end">
              <button type="button" className="bz-btn max-sm:flex-1" onClick={() => setClosing(false)} disabled={busy}>
                {t.close.cancel}
              </button>
              <BusyButton className="bz-btn-danger inline-flex items-center justify-center max-sm:flex-1" busy={busy} onClick={() => void closePanel()}>
                {t.close.do}
              </BusyButton>
            </div>
          </div>
        ) : (
          <div className="flex w-full items-center justify-between gap-3">
            {access.state !== 'none' ? (
              <button type="button" className="min-h-[44px] rounded-full text-[14px] font-medium text-pn-negative underline decoration-[#E9B4AF] underline-offset-4 transition-colors hover:decoration-[#C9271B] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-pn-accent" onClick={() => setClosing(true)}>
                {t.close.do}
              </button>
            ) : (
              <span />
            )}
            <button type="button" className="bz-btn-primary" onClick={onClose}>
              {setupCopy(locale).ok}
            </button>
          </div>
        )
      }
    >
      <p className="flex items-center gap-2.5 text-[14px] text-pn-ink">
        <StateMark access={access} />
        {accessText(access, locale)}
      </p>

      <div className="mt-5 border-t border-pn-line pt-5">
        <p className="mb-2.5 text-[14px] font-medium text-pn-ink">{access.state === 'in' ? t.ways.again : t.ways.label}</p>
        <Choices
          label={t.ways.label}
          value={way}
          onChange={setWay}
          options={[
            { value: 'send', label: t.ways.send },
            { value: 'qr', label: t.ways.qr },
            { value: 'password', label: t.ways.password },
          ]}
        />
        <div className="mt-4">
          {way === 'send' && <SendWay {...props} onChanged={onChanged} />}
          {way === 'qr' && <ScanWay {...props} />}
          {/* Stays: a password that was made is shown only once. */}
          <div hidden={way !== 'password'}>
            <PasswordWay {...props} onHanded={(handed) => setUnhanded(!handed)} replaces={access.hasPassword || phones.length > 0} />
          </div>
        </div>
      </div>

      {phones.length > 0 && (
        <section className="mt-6 border-t border-pn-line pt-5" aria-label={t.phones.title}>
          <h3 className="text-[14px] font-medium text-pn-ink">{t.phones.title}</h3>
          <ul className="pn-list mt-1">
            {phones.map((phone) => {
              const name = phone.label ?? t.phones.unknown;
              return (
                <li key={phone.id} className="flex items-center gap-3 py-2.5">
                  <Smartphone size={18} className="shrink-0 text-pn-muted" aria-hidden="true" />
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-[14px] text-pn-ink">{name}</span>
                    <span className="block text-[13px] text-pn-muted">{t.phones.since(businessDay(phone.signedInAt))}</span>
                  </span>
                  <BusyButton className="bz-btn" busy={busy} spinner={0} onClick={() => void signOut(phone)}>
                    <span aria-hidden="true">{t.phones.signOut}</span>
                    <span className="sr-only">{t.phones.signOutOf(name)}</span>
                  </BusyButton>
                </li>
              );
            })}
          </ul>
        </section>
      )}
      {error && (
        <p role="alert" className="mt-4 text-[13px] text-pn-negative">
          {error}
        </p>
      )}
    </Modal>
  );
}

/** Lime tick = in; ring = on the way; empty = nothing yet. */
export function StateMark({ access }: { access: StaffAccess }) {
  if (access.state === 'in') {
    return (
      <span aria-hidden="true" className="inline-flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-pn-olive text-pn-ink">
        <Check size={13} strokeWidth={2.6} />
      </span>
    );
  }
  const look = access.state === 'expired' ? 'border-[#D97706]' : access.state === 'none' ? 'border-[#BDBDBD]' : 'border-pn-ink';
  return <span aria-hidden="true" className={`mx-[3px] h-3.5 w-3.5 shrink-0 rounded-full border-2 ${look}`} />;
}

const lead = 'max-w-[56ch] text-[13px] leading-[1.5] text-pn-muted';

// ─── a link ───────────────────────────────────────────────────────────────

function SendWay({ locale, business, person, onAccess, onChanged }: WayProps & { onChanged: (person: PanelStaff) => void }) {
  const t = accessCopy(locale);
  const [email, setEmail] = useState(person.email ?? '');
  const [url, setUrl] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [sentTo, setSentTo] = useState<string | null>(null);
  const [failed, setFailed] = useState<{ field: boolean; text: string } | null>(null);
  // Made before the tap: a browser opens WhatsApp only straight from the tap itself.
  useEffect(() => {
    let stopped = false;
    changeAccess(business.restaurantId, person.id, { do: 'link' }).then(
      (answer) => !stopped && setUrl(answer.url),
      (err) => !stopped && setFailed({ field: false, text: attendanceErrorText(err, locale) }),
    );
    return () => {
      stopped = true;
    };
  }, [business.restaurantId, person.id, locale]);

  const mail = async () => {
    const address = staffEmail(email);
    if (!address) return setFailed({ field: true, text: setupCopy(locale).people.issues.email });
    setBusy(true);
    setFailed(null);
    setSentTo(null);
    try {
      if (address !== person.email) {
        const { staff } = await attendanceRequest<{ staff: PanelStaff }>(business.restaurantId, `staff/${person.id}`, { method: 'PATCH', body: { email: address } });
        onChanged(staff);
      }
      const answer = await changeAccess(business.restaurantId, person.id, { do: 'mail', lang: locale });
      onAccess(answer.access);
      setSentTo(answer.sentTo);
    } catch (err) {
      const code = err instanceof AttendanceRequestError ? err.code : '';
      setFailed({
        field: code === 'EMAIL_TAKEN' || code === 'INVALID_EMAIL',
        text: code === 'MAIL_NOT_SENT' ? t.handOver.noMail : code === 'TOO_MANY_MAILS' ? t.handOver.manyMails : attendanceErrorText(err, locale),
      });
    } finally {
      setBusy(false);
    }
  };
  const sent = () => void changeAccess(business.restaurantId, person.id, { do: 'sent' }).then((answer) => onAccess(answer.access), () => undefined);
  const message = url && inviteMessage(person, business.restaurantName, locale, { kind: 'link', url });

  return (
    <div>
      <p className={lead}>{t.send.lead}</p>
      <form
        className="mt-4"
        noValidate
        onSubmit={(event) => {
          event.preventDefault();
          if (!busy) void mail();
        }}
      >
        <Field label={t.send.email} error={failed?.field ? failed.text : null}>
          <div className="flex gap-2 max-sm:flex-col">
            <input
              className="bz-input w-full min-w-0 flex-1"
              type="email"
              inputMode="email"
              autoComplete="off"
              autoCapitalize="none"
              spellCheck={false}
              value={email}
              maxLength={254}
              onChange={(event) => {
                setEmail(event.target.value);
                setFailed(null);
              }}
            />
            <button type="submit" className="bz-btn inline-flex shrink-0 items-center justify-center" aria-busy={busy || undefined}>
              {busy ? <Loader2 size={16} className="animate-spin" aria-hidden="true" /> : <Mail size={16} aria-hidden="true" />}
              {t.send.mail}
            </button>
          </div>
        </Field>
      </form>
      <p role="status" className="mt-2 text-[13px] text-pn-positive empty:hidden">
        {sentTo && t.send.mailed(sentTo)}
      </p>
      {failed && !failed.field && (
        <p role="alert" className="mt-2 text-[13px] text-pn-negative">
          {failed.text}
        </p>
      )}
      <p className="mb-2 mt-5 text-[13px] text-pn-muted">{t.send.or}</p>
      <div className="flex flex-wrap gap-2">
        {message && url ? (
          <>
            <WhatsAppButton href={whatsAppLink(person.phone, message)} label={t.whatsApp} whose={person.name} onOpen={sent} className="max-sm:w-full" />
            <CopyButton
              className="bz-btn inline-flex items-center justify-center max-sm:w-full"
              icon={<Copy size={16} aria-hidden="true" />}
              text={url}
              label={t.copyLink}
              done={t.copied}
              failed={t.copyFailed}
              onCopied={sent}
            />
          </>
        ) : (
          <span className="h-11 w-full rounded-full bg-pn-canvas sm:w-[330px]" aria-hidden="true" />
        )}
      </div>
    </div>
  );
}

// ─── a code on this screen ────────────────────────────────────────────────

function ScanWay({ locale, business, person, onAccess }: WayProps) {
  const t = accessCopy(locale).qr;
  const [url, setUrl] = useState<string | null>(null);
  const [over, setOver] = useState(false);
  const [round, setRound] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const [came, setCame] = useState<SignedInPhone | null>(null);
  const shape = useQrShape(url, 'M');
  const arrived = useRef(onAccess);
  arrived.current = onAccess;
  const { restaurantId } = business;

  useEffect(() => {
    let stopped = false;
    let timer = 0;
    const key = (phone: SignedInPhone) => `${phone.id}|${phone.signedInAt}`;
    setUrl(null);
    setOver(false);
    setError(null);
    const run = async () => {
      // Who was signed in before the code was there, so that a new phone is noticed.
      const known = new Set((await readAccess(restaurantId, person.id)).phones.map(key));
      const code = await changeAccess(restaurantId, person.id, { do: 'qr' });
      if (stopped) return;
      setUrl(code.url);
      const end = Date.now() + SCREEN_LINK_MINUTES * 60_000;
      const ask = async () => {
        if (Date.now() >= end) {
          setUrl(null);
          return setOver(true);
        }
        if (document.visibilityState === 'visible') {
          const now = await readAccess(restaurantId, person.id).catch(() => null);
          if (stopped) return;
          const fresh = now?.phones.find((phone) => !known.has(key(phone)));
          if (now && fresh) {
            setCame(fresh);
            return arrived.current(now.access, now.phones);
          }
        }
        timer = window.setTimeout(() => void ask(), ASK_MS);
      };
      timer = window.setTimeout(() => void ask(), ASK_MS);
    };
    run().catch((err) => !stopped && setError(attendanceErrorText(err, locale)));
    return () => {
      stopped = true;
      window.clearTimeout(timer);
    };
  }, [restaurantId, person.id, locale, round]);

  if (came) {
    return (
      <div role="status" className="flex flex-col items-center gap-1 rounded-[20px] bg-pn-accent-soft px-5 py-9 text-center">
        <span aria-hidden="true" className="mb-3 inline-flex h-16 w-16 items-center justify-center rounded-full bg-pn-olive text-pn-ink motion-safe:animate-[pn-pop_360ms_cubic-bezier(.2,.9,.3,1.2)]">
          <Check size={30} strokeWidth={2.4} />
        </span>
        <p className="text-[18px] font-medium text-pn-ink">{t.done}</p>
        <p className="text-[14px] text-pn-muted">{t.doneOn(came.label)}</p>
      </div>
    );
  }
  return (
    <div>
      <p className={lead}>{t.lead(person.name)}</p>
      <div className="mt-4 flex flex-col items-center rounded-[20px] bg-pn-canvas px-5 py-6">
        <div className="grid h-[232px] w-[232px] place-items-center rounded-[18px] bg-white p-4">
          {shape ? (
            <QrImage shape={shape} size="200px" label={t.alt} />
          ) : over || error ? (
            <button type="button" className="bz-btn inline-flex items-center justify-center" onClick={() => setRound((n) => n + 1)}>
              <RotateCw size={16} aria-hidden="true" />
              {t.again}
            </button>
          ) : (
            <Loader2 size={22} className="animate-spin text-pn-muted" aria-hidden="true" />
          )}
        </div>
        <p role="status" className={`mt-4 flex items-center gap-2 text-[14px] ${error ? 'text-pn-negative' : 'text-pn-muted'}`}>
          {error ?? (over ? t.over : shape ? <><Dot />{t.waiting}</> : null)}
        </p>
      </div>
    </div>
  );
}

const Dot = () => <span aria-hidden="true" className="h-2 w-2 rounded-full bg-pn-ink motion-safe:animate-pulse" />;

// ─── a password ───────────────────────────────────────────────────────────

function PasswordWay({ locale, business, person, onAccess, onHanded, replaces }: WayProps & { onHanded: (handed: boolean) => void; replaces: boolean }) {
  const t = accessCopy(locale);
  const p = t.password;
  const id = useId();
  const [own, setOwn] = useState(false);
  const [typed, setTyped] = useState('');
  const [given, setGiven] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const give = async (password?: string) => {
    setBusy(true);
    setError(null);
    try {
      const answer = await changeAccess(business.restaurantId, person.id, { do: 'password', ...(password === undefined ? {} : { password }) });
      setGiven(answer.password);
      setOwn(false);
      setTyped('');
      // One they thought of themselves is not lost with the dialog.
      onHanded(password !== undefined);
      onAccess(answer.access, answer.phones);
    } catch (err) {
      setError(attendanceErrorText(err, locale));
    } finally {
      setBusy(false);
    }
  };
  const handed = () => onHanded(true);
  const way = given ? passwordWay(person, business.slug, given) : null;
  const message = way && inviteMessage(person, business.restaurantName, locale, way);

  return (
    <div>
      <p className={lead}>
        {p.lead} {replaces && !given && p.replaces}
      </p>
      {given && message && way ? (
        <div className="mt-4 rounded-[20px] bg-pn-canvas p-5" role="status">
          <p className="text-[13px] text-pn-muted">
            {p.shown}. {p.once}
          </p>
          <p className="mt-1.5 break-all">
            <Password text={given} className="text-[26px] tracking-[-0.01em]" />
          </p>
          <div className="mt-4 flex flex-wrap gap-2">
            <WhatsAppButton href={whatsAppLink(person.phone, message)} label={t.whatsApp} whose={person.name} onOpen={handed} className="max-sm:flex-1" />
            <CopyIconButton text={message} label={t.copyMessage} done={t.copied} onCopied={handed} />
            <PrintSlipsButton people={[{ ...person, way }]} businessName={business.restaurantName} locale={locale} label={p.print} onPrinted={handed} className="bz-btn inline-flex items-center justify-center max-sm:w-full" />
          </div>
        </div>
      ) : own ? (
        <form
          className="mt-4"
          noValidate
          onSubmit={(event) => {
            event.preventDefault();
            if (!busy) void give(typed);
          }}
        >
          <label htmlFor={id} className="mb-1.5 block text-[13px] font-medium text-pn-ink">
            {p.ownLabel}
          </label>
          <div className="flex gap-2 max-sm:flex-col">
            <input id={id} className="bz-input w-full min-w-0 flex-1" type="text" autoFocus autoComplete="off" autoCapitalize="none" autoCorrect="off" spellCheck={false} maxLength={72} value={typed} aria-describedby={`${id}-hint`} onChange={(event) => setTyped(event.target.value)} />
            <button type="submit" className="bz-btn inline-flex shrink-0 items-center justify-center" aria-busy={busy || undefined}>
              {busy && <Loader2 size={16} className="animate-spin" aria-hidden="true" />}
              {p.give}
            </button>
          </div>
          <p id={`${id}-hint`} className="mt-1.5 text-[13px] text-pn-muted">
            {p.ownHint}
          </p>
        </form>
      ) : (
        <div className="mt-4 flex flex-wrap items-center gap-2">
          <BusyButton className="bz-btn inline-flex items-center justify-center max-sm:w-full" busy={busy} onClick={() => void give()}>
            {!busy && <KeyRound size={16} aria-hidden="true" />}
            {replaces ? p.makeNew : p.make}
          </BusyButton>
          <button type="button" className="min-h-[44px] rounded-full px-3 text-[14px] font-medium text-pn-ink underline decoration-[#BDBDBD] underline-offset-4 transition-colors hover:decoration-pn-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-pn-accent" onClick={() => setOwn(true)}>
            {p.own}
          </button>
        </div>
      )}
      {error && (
        <p role="alert" className="mt-2 text-[13px] text-pn-negative">
          {error}
        </p>
      )}
    </div>
  );
}
