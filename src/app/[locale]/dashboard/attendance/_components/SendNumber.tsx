'use client';

import { Send } from 'lucide-react';
import type { PanelLocale, PanelStaff } from '@/lib/attendance-panel';
import { CopyButton, StaffCode } from './setup-kit';
import { setupCopy } from './setup-copy';
import { inviteMessage, whatsAppLink } from '@/lib/staff-words';

type NumberOwner = Pick<PanelStaff, 'id' | 'name' | 'title' | 'phone' | 'code'>;

/** Opens WhatsApp with the message; without a phone number the message is copied. */
export function SendNumber({ person, businessName, locale, className = '' }: { person: NumberOwner; businessName: string; locale: PanelLocale; className?: string }) {
  const t = setupCopy(locale);
  const message = inviteMessage(person, businessName, locale);
  const look = `bz-btn inline-flex shrink-0 items-center justify-center whitespace-nowrap !px-4 ${className}`;
  const icon = <Send size={15} aria-hidden="true" />;
  // The same words stand in every row: a screen reader also hears whose number it is.
  const whose = <span className="sr-only">, {person.name}</span>;
  if (!person.phone) return <CopyButton className={look} icon={icon} text={message} label={t.sendNumber} done={t.messageCopied} failed={t.copyFailed} after={whose} />;
  return (
    <a className={look} href={whatsAppLink(person.phone, message)} target="_blank" rel="noopener noreferrer">
      {icon}
      <span>
        {t.sendNumber}
        {whose}
      </span>
    </a>
  );
}

/** Who has which number, each with its send button. */
export function NumberList({ people, businessName, locale }: { people: readonly NumberOwner[]; businessName: string; locale: PanelLocale }) {
  return (
    <ul className="pn-list">
      {people.map((person) => (
        <li key={person.id} className="flex flex-wrap items-center gap-x-4 gap-y-2 py-3">
          <span className="min-w-0 flex-1 basis-[120px]">
            <span className="line-clamp-2 break-words text-[14px] font-medium leading-[1.35] text-pn-ink">{person.name}</span>
            {person.title && <span className="block truncate text-[13px] text-[#737373]">{person.title}</span>}
          </span>
          <StaffCode code={person.code} className="text-[20px]" />
          <SendNumber person={person} businessName={businessName} locale={locale} className="max-sm:w-full" />
        </li>
      ))}
    </ul>
  );
}
