'use client';

// A loyalty address that does not open: the business paused the card, or it
// was deleted. Somebody at a till needs one sentence, not our website. The
// language is known only in the browser (a not-found page reads no headers).
import { useEffect, useState } from 'react';
import BuazeLogo from '@/components/marketing/BuazeLogo';
import { CustomerPage } from '@/components/loyalty/customer/pieces';
import { pickPublicLocale, type PublicLocale } from './loyalty-public';
import ClosedCard from './ClosedCard';

export default function NotFound() {
  const [locale, setLocale] = useState<PublicLocale>('tr');
  useEffect(() => {
    const picked = pickPublicLocale(new URLSearchParams(window.location.search).get('lang') ?? undefined, navigator.language);
    setLocale(picked);
    document.documentElement.lang = picked;
  }, []);
  return (
    <CustomerPage start={<BuazeLogo size={26} />}>
      <ClosedCard locale={locale} />
    </CustomerPage>
  );
}
