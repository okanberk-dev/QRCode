'use client';

import type { CSSProperties } from 'react';
import Link, { useLinkStatus } from 'next/link';
import { usePathname } from 'next/navigation';
import { CalendarDays, Clock3, House, LoaderCircle, type LucideIcon } from 'lucide-react';
import { staffCopy } from '../_lib/copy';

const TABS: { key: 'today' | 'plan' | 'hours'; href: string; Icon: LucideIcon }[] = [
  { key: 'today', href: '/personel', Icon: House },
  { key: 'plan', href: '/personel/plan', Icon: CalendarDays },
  { key: 'hours', href: '/personel/saatler', Icon: Clock3 },
];

/** The three pages: at the bottom on a phone, in the head on a wide screen. */
export default function Dock({ locale, newDays }: { locale: 'tr' | 'en'; newDays: boolean }) {
  const t = staffCopy(locale);
  const path = usePathname();
  const index = TABS.findIndex((tab) => tab.href === path);
  return (
    <nav className="sp-dock" aria-label={t.appName}>
      <div className="sp-tabs" data-on={index >= 0 || undefined} style={{ '--i': Math.max(index, 0) } as CSSProperties}>
        {TABS.map(({ key, href, Icon }, i) => (
          <Link key={key} href={href} className="sp-tab" aria-current={i === index ? 'page' : undefined}>
            <TabIcon Icon={Icon} />
            {t.tabs[key]}
            {key === 'plan' && newDays && i !== index && <span className="sp-dot" role="img" aria-label={t.plan.changed} />}
          </Link>
        ))}
      </div>
    </nav>
  );
}

/** Turns only when the next page takes a while (weak connection). */
function TabIcon({ Icon }: { Icon: LucideIcon }) {
  const { pending } = useLinkStatus();
  return pending ? <LoaderCircle size={19} className="animate-spin [animation-delay:300ms]" aria-hidden="true" /> : <Icon size={19} strokeWidth={1.9} aria-hidden="true" />;
}
