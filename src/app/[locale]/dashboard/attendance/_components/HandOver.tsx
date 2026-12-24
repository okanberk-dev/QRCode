'use client';

/**
 * After people were added (or chosen from the list): everybody's way into
 * their panel, ready to hand over (CLAUDE.md §69). Mails go out by
 * themselves; links and passwords are sent by the owner with one tap each,
 * or printed as slips.
 */
import { useCallback, useRef, useState } from 'react';
import { Check, Loader2, MessageCircle } from 'lucide-react';
import type { PanelLocale } from '@/lib/attendance-panel';
import { staffPhoneText } from '@/lib/attendance-phone';
import { inviteMessage, whatsAppLink, type WayIn } from '@/lib/staff-words';
import { changeAccess, passwordWay, type AccessPerson } from './access-client';
import { accessCopy, businessDay } from './access-copy';
import { AttendanceRequestError, attendanceErrorText } from './attendance-client';
import { SendNumber } from './SendNumber';
import { Choices, CODE_FONT, CopyIconButton, StaffCode } from './setup-kit';
import type { SlipPerson } from './StaffSlips';

/** `number` = only the door, no panel. */
export type HandOverWay = 'invite' | 'password' | 'number';

type HandOverState =
  | { kind: 'working' | 'mailing' | 'number' }
  | { kind: 'mailed'; email: string }
  | { kind: 'link'; url: string; until: string; sent: boolean; note: 'noMail' | 'manyMails' | null }
  | { kind: 'password'; password: string; sent: boolean }
  | { kind: 'failed'; text: string };

export interface HandOverItem {
  person: AccessPerson;
  way: HandOverWay;
  state: HandOverState;
}

/** Requests at the same time: a mail takes about a second. */
const AT_ONCE = 3;

export function useHandOver(locale: PanelLocale, restaurantId: string) {
  const [items, setItems] = useState<readonly HandOverItem[]>([]);
  const [printed, setPrinted] = useState(false);
  const put = useCallback((id: string, state: HandOverState) => setItems((all) => all.map((item) => (item.person.id === id ? { ...item, state } : item))), []);

  const prepare = useCallback(
    async (person: AccessPerson, way: HandOverWay) => {
      if (way === 'number') return;
      try {
        if (way === 'password') {
          const { password } = await changeAccess(restaurantId, person.id, { do: 'password' });
          return put(person.id, { kind: 'password', password, sent: false });
        }
        let note: 'noMail' | 'manyMails' | null = null;
        if (person.email) {
          try {
            const { sentTo } = await changeAccess(restaurantId, person.id, { do: 'mail', lang: locale });
            return put(person.id, { kind: 'mailed', email: sentTo });
          } catch (err) {
            const code = err instanceof AttendanceRequestError ? err.code : null;
            if (code !== 'MAIL_NOT_SENT' && code !== 'TOO_MANY_MAILS') throw err;
            // The mail is not the only way: the link goes out over WhatsApp.
            note = code === 'MAIL_NOT_SENT' ? 'noMail' : 'manyMails';
          }
        }
        const { url, expiresAt } = await changeAccess(restaurantId, person.id, { do: 'link' });
        put(person.id, { kind: 'link', url, until: businessDay(expiresAt), sent: false, note });
      } catch (err) {
        put(person.id, { kind: 'failed', text: attendanceErrorText(err, locale) });
      }
    },
    [locale, restaurantId, put],
  );

  const start = useCallback(
    async (people: readonly AccessPerson[], way: HandOverWay) => {
      const ids = new Set(people.map((person) => person.id));
      const begin = (person: AccessPerson): HandOverState => ({ kind: way === 'number' ? 'number' : way === 'invite' && person.email ? 'mailing' : 'working' });
      setItems((all) => [...all.filter((item) => !ids.has(item.person.id)), ...people.map((person) => ({ person, way, state: begin(person) }))]);
      setPrinted(false);
      const queue = [...people];
      await Promise.all(
        Array.from({ length: AT_ONCE }, async () => {
          for (let next = queue.shift(); next; next = queue.shift()) await prepare(next, way);
        }),
      );
    },
    [prepare],
  );

  /** WhatsApp was opened with it, or it was copied. */
  const markSent = (item: HandOverItem) => {
    const { person, state } = item;
    if ((state.kind !== 'link' && state.kind !== 'password') || state.sent) return;
    put(person.id, { ...state, sent: true });
    // Only invitations are "on their way"; a password is there from the moment it was given.
    if (state.kind === 'link') void changeAccess(restaurantId, person.id, { do: 'sent' }).catch(() => undefined);
  };

  /** Somebody in the list was corrected: a new address gets the invitation, the old link has ended with the change. */
  const correct = (person: AccessPerson) => {
    const item = items.find((other) => other.person.id === person.id);
    if (!item) return;
    if (item.way === 'invite' && person.email !== item.person.email) return void start([person], 'invite');
    setItems((all) => all.map((other) => (other.person.id === person.id ? { ...other, person } : other)));
  };

  return {
    items,
    start,
    correct,
    retry: (item: HandOverItem) => void start([item.person], item.way),
    markSent,
    markPrinted: () => setPrinted(true),
    /** Something is still being prepared. */
    working: items.some(({ state }) => state.kind === 'working' || state.kind === 'mailing'),
    /** Passwords that nobody has got yet, or that are just being made: closing the list loses them. */
    unhanded: !printed && items.some(({ way, state }) => (state.kind === 'password' && !state.sent) || (way === 'password' && state.kind === 'working')),
  };
}

export type HandOver = ReturnType<typeof useHandOver>;

/** What each slip carries besides the number for the door. */
export function slipsOf(items: readonly HandOverItem[], slug: string): SlipPerson[] {
  return items.map(({ person, state }) => ({
    ...person,
    way:
      state.kind === 'link'
        ? { kind: 'link', url: state.url, until: state.until }
        : state.kind === 'password'
          ? passwordWay(person, slug, state.password)
          : undefined,
  }));
}

/** How the people being added get into their panel, with one line about the chosen way. */
export function WayChoice({ locale, value, onChange, ways = ['invite', 'password', 'number'] }: { locale: PanelLocale; value: HandOverWay; onChange: (way: HandOverWay) => void; ways?: readonly HandOverWay[] }) {
  const t = accessCopy(locale).choice;
  return (
    <div>
      <p className="mb-2.5 text-[14px] font-medium text-pn-ink">{t.label}</p>
      <Choices label={t.label} value={value} onChange={onChange} options={ways.map((way) => ({ value: way, label: t.options[way] }))} />
      <p className="mt-2.5 max-w-[62ch] text-[13px] leading-[1.5] text-pn-muted" role="status">
        {t.hint[value]}
      </p>
    </div>
  );
}

export function HandOverList({ locale, businessName, slug, handOver }: { locale: PanelLocale; businessName: string; slug: string; handOver: HandOver }) {
  return (
    <ul className="pn-list">
      {handOver.items.map((item) => (
        <Row key={item.person.id} locale={locale} businessName={businessName} slug={slug} item={item} onSent={() => handOver.markSent(item)} onRetry={() => handOver.retry(item)} />
      ))}
    </ul>
  );
}

function Row({ locale, businessName, slug, item, onSent, onRetry }: { locale: PanelLocale; businessName: string; slug: string; item: HandOverItem; onSent: () => void; onRetry: () => void }) {
  const t = accessCopy(locale);
  const { person, state } = item;
  const busy = state.kind === 'working' || state.kind === 'mailing';
  const done = state.kind === 'mailed' || ((state.kind === 'link' || state.kind === 'password') && state.sent);
  const way: WayIn | null = state.kind === 'link' ? { kind: 'link', url: state.url } : state.kind === 'password' ? passwordWay(person, slug, state.password) : null;
  const message = way && inviteMessage(person, businessName, locale, way);
  const line = busy
    ? t.handOver[state.kind === 'mailing' ? 'mailing' : 'working']
    : state.kind === 'mailed'
      ? t.handOver.mailed(state.email)
      : state.kind === 'failed'
        ? state.text
        : done
          ? t.handOver.sent
          : state.kind === 'link' && state.note
            ? t.handOver[state.note]
            : [person.title, person.phone ? staffPhoneText(person.phone) : person.email].filter(Boolean).join(', ');
  return (
    <li className="flex flex-wrap items-center gap-x-4 gap-y-2.5 py-3">
      <span className="min-w-0 flex-1 basis-[190px]">
        <span className="line-clamp-2 break-words text-[15px] font-medium leading-[1.35] text-pn-ink">{person.name}</span>
        <span
          role="status"
          className={`flex items-center gap-1.5 text-[13px] leading-[1.45] ${state.kind === 'failed' ? 'text-pn-negative' : done ? 'text-pn-positive' : 'text-pn-muted'}`}
        >
          {busy && <Loader2 size={14} className="shrink-0 animate-spin" aria-hidden="true" />}
          {done && <Check size={15} className="shrink-0" aria-hidden="true" />}
          <span className="min-w-0 break-words">{line}</span>
        </span>
      </span>
      {state.kind === 'number' && (
        <>
          <StaffCode code={person.code} className="text-[20px]" />
          <SendNumber person={person} businessName={businessName} locale={locale} className="max-sm:w-full" />
        </>
      )}
      {state.kind === 'password' && <Password text={state.password} />}
      {state.kind === 'failed' && (
        <button type="button" className="bz-btn max-sm:w-full" onClick={onRetry}>
          {t.handOver.retry}
        </button>
      )}
      {message && (
        <span className="flex gap-2 max-sm:w-full">
          <WhatsAppButton href={whatsAppLink(person.phone, message)} label={t.whatsApp} whose={person.name} onOpen={onSent} className="max-sm:flex-1 max-sm:px-3" />
          <CopyIconButton text={message} label={`${t.copyMessage}, ${person.name}`} done={t.copied} onCopied={onSent} />
        </span>
      )}
    </li>
  );
}

/** Easy to read out and to compare: one weight, wide letters, never cut. */
export function Password({ text, className = 'text-[17px]' }: { text: string; className?: string }) {
  return (
    <code className={`select-all whitespace-nowrap font-medium tracking-[0.01em] text-pn-ink ${className}`} style={{ fontFamily: CODE_FONT }}>
      {text}
    </code>
  );
}

export function WhatsAppButton({ href, label, whose, onOpen, className = '' }: { href: string; label: string; whose: string; onOpen: () => void; className?: string }) {
  // The page keeps its place: the list goes on with the next person.
  const opened = useRef(false);
  return (
    <a
      className={`bz-btn inline-flex items-center justify-center whitespace-nowrap ${className}`}
      href={href}
      target="_blank"
      rel="noopener noreferrer"
      onClick={() => {
        if (!opened.current) onOpen();
        opened.current = true;
      }}
    >
      <MessageCircle size={16} aria-hidden="true" />
      <span>
        {label}
        <span className="sr-only">, {whose}</span>
      </span>
    </a>
  );
}
