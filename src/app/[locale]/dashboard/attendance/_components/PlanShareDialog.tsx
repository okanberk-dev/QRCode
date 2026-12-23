'use client';

// Sends the week: everybody's to a group, or each person their own.
import { Copy, Send } from 'lucide-react';
import { Modal } from '@/components/ui';
import type { PanelLocale, PlanHours, PlanPerson, PlanView } from '@/lib/attendance-panel';
import { personMessage, planCopy, teamMessage } from './plan-copy';
import { CopyButton } from './setup-kit';
import { whatsAppLink } from '@/lib/staff-words';

export default function PlanShareDialog({
  locale,
  view,
  businessName,
  hoursOf,
  onClose,
}: {
  locale: PanelLocale;
  view: PlanView;
  businessName: string;
  hoursOf: (person: PlanPerson, index: number) => PlanHours;
  onClose: () => void;
}) {
  const t = planCopy(locale);
  const everybody = teamMessage(view, businessName, locale, hoursOf);
  const look = 'bz-btn inline-flex shrink-0 items-center justify-center whitespace-nowrap !px-4';
  return (
    <Modal title={t.shareTitle} onClose={onClose} size={520}>
      <p className="-mt-1 mb-4 text-[14px] leading-[1.5] text-[#737373]">{t.shareLead}</p>
      <div className="flex flex-wrap gap-2">
        <a className="bz-btn-primary inline-flex items-center justify-center max-sm:w-full" href={`https://wa.me/?text=${encodeURIComponent(everybody)}`} target="_blank" rel="noopener noreferrer">
          <Send size={16} aria-hidden="true" />
          {t.shareGroup}
        </a>
        <CopyButton
          className="bz-btn inline-flex items-center justify-center max-sm:w-full"
          icon={<Copy size={16} aria-hidden="true" />}
          text={everybody}
          label={t.shareCopy}
          done={t.copyDone}
          failed={t.copyFailed}
        />
      </div>
      <ul className="pn-list mt-4">
        {view.people.map((person) => {
          const message = personMessage(person, view, businessName, locale, hoursOf);
          const icon = <Send size={15} aria-hidden="true" />;
          const whose = <span className="sr-only">, {person.name}</span>;
          return (
            <li key={person.id} className="flex items-center gap-4 py-2.5">
              <span className="min-w-0 flex-1">
                <span className="line-clamp-2 break-words text-[14px] font-medium leading-[1.35] text-pn-ink">{person.name}</span>
                {person.title && <span className="block truncate text-[13px] text-[#737373]">{person.title}</span>}
              </span>
              {person.phone ? (
                <a className={look} href={whatsAppLink(person.phone, message)} target="_blank" rel="noopener noreferrer">
                  {icon}
                  <span>
                    {t.shareOne}
                    {whose}
                  </span>
                </a>
              ) : (
                <CopyButton className={look} icon={<Copy size={15} aria-hidden="true" />} text={message} label={locale === 'tr' ? 'Kopyala' : 'Copy'} done={t.copyDone} failed={t.copyFailed} after={whose} />
              )}
            </li>
          );
        })}
      </ul>
    </Modal>
  );
}
