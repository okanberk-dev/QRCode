'use client';

import { send } from '@/app/mesai/_lib/send';

export default function LanguageSwitch({ locale, label }: { locale: 'tr' | 'en'; label: string }) {
  const other = locale === 'en' ? 'tr' : 'en';
  return (
    <button
      type="button"
      className="ms-link"
      lang={other}
      onClick={async () => {
        if ((await send('/personel/api/language', { lang: other })).ok) window.location.reload();
      }}
    >
      {label}
    </button>
  );
}
