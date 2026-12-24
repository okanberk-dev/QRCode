'use client';

import { useState } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { Check, ChevronsUpDown, Plus } from 'lucide-react';
import { send } from '@/app/mesai/_lib/send';
import { staffCopy } from '../_lib/copy';
import Sheet from './Sheet';

export default function Header({
  locale,
  initials,
  name,
  workplaces,
}: {
  locale: 'tr' | 'en';
  initials: string;
  name: string;
  /** Every business this phone is signed in to; the first one is open. */
  workplaces: { slug: string; name: string }[];
}) {
  const t = staffCopy(locale);
  const path = usePathname();
  const [choosing, setChoosing] = useState(false);
  const [open] = workplaces;

  async function change(slug: string) {
    if (slug === open.slug) return setChoosing(false);
    await send('/personel/api/switch', { slug });
    // Another business: nothing of the page may stay.
    window.location.assign('/personel');
  }

  return (
    <header className="sp-head sp-wide">
      {workplaces.length > 1 ? (
        <button type="button" className="sp-place" onClick={() => setChoosing(true)} aria-haspopup="dialog">
          <span className="truncate">{open.name}</span>
          <ChevronsUpDown size={16} className="shrink-0 text-[var(--ms-muted)]" aria-hidden="true" />
        </button>
      ) : (
        <p className="sp-place">
          <span className="truncate">{open.name}</span>
        </p>
      )}
      <Link href="/personel/hesap" className="sp-me" aria-label={`${t.account}, ${name}`} aria-current={path === '/personel/hesap' ? 'page' : undefined}>
        {initials}
      </Link>
      {choosing && (
        <Sheet title={t.workplaces} closeLabel={t.close} onClose={() => setChoosing(false)}>
          <div className="sp-list">
            {workplaces.map((place, i) => (
              <button key={place.slug} type="button" className="sp-row text-[16px] font-medium" onClick={() => change(place.slug)} aria-current={i === 0 || undefined}>
                <span className="min-w-0 flex-1 truncate">{place.name}</span>
                {i === 0 && <Check size={18} aria-hidden="true" />}
              </button>
            ))}
            <Link href="/personel/giris?ekle=1" className="sp-row text-[15px] text-[var(--ms-muted)]">
              <Plus size={18} aria-hidden="true" />
              {t.addWorkplace}
            </Link>
          </div>
        </Sheet>
      )}
    </header>
  );
}
