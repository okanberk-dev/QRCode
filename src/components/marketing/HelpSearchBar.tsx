'use client';

import { useRouter } from 'next/navigation';
import { useId, useState } from 'react';

interface Props {
  locale: 'tr' | 'en';
  /** Optional initial query (used on /help/search). */
  initial?: string;
}

const COPY = {
  tr: { label: 'Yardım merkezinde ara', placeholder: 'Ne arıyorsunuz? Ör. QR kodu yazdırma', button: 'Ara' },
  en: { label: 'Search the help center', placeholder: 'What are you looking for? E.g. print a QR code', button: 'Search' },
} as const;

/**
 * Help search box. Submitting navigates to `/{locale}/help/search?q=...`,
 * where results are matched on the client against a static index (the page
 * stays static). An empty query goes back to the hub.
 */
export default function HelpSearchBar({ locale, initial = '' }: Props) {
  const router = useRouter();
  const inputId = useId();
  const copy = COPY[locale === 'en' ? 'en' : 'tr'];
  const [q, setQ] = useState(initial);

  const submit = (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const trimmed = q.trim().slice(0, 100);
    router.push(trimmed ? `/${locale}/help/search?q=${encodeURIComponent(trimmed)}` : `/${locale}/help`);
  };

  return (
    <form role="search" action={`/${locale}/help/search`} method="get" onSubmit={submit} className="rt-search">
      <label htmlFor={inputId} className="sr-only">
        {copy.label}
      </label>
      <input
        id={inputId}
        type="search"
        name="q"
        value={q}
        onChange={(event) => setQ(event.target.value)}
        placeholder={copy.placeholder}
        maxLength={100}
        autoComplete="off"
        spellCheck={false}
        enterKeyHint="search"
      />
      <button type="submit" className="rt-btn rt-btn--solid">
        {copy.button}
      </button>
    </form>
  );
}
