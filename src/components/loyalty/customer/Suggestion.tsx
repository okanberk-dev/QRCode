'use client';

import { useEffect, useState, type ReactNode } from 'react';

const QUIET_MS = 90 * 86_400_000;
const PREFIX = 'buaze:card-tip:';

export interface CardSuggestion {
  /** Remembered under this name after "Şimdi değil". */
  id: string;
  /** This is the moment for it. */
  when: boolean;
  title: string;
  body?: ReactNode;
  /** The button that does it (`<Button>` or a link with `cp-button`). */
  action?: ReactNode;
}

function isQuiet(id: string): boolean {
  try {
    return Number(window.localStorage.getItem(PREFIX + id) ?? 0) > Date.now();
  } catch {
    // Without storage "not now" could not be remembered, so nothing is offered.
    return true;
  }
}

/** One offer at a time: the first of the list whose moment has come and that was not put off in the last 90 days. */
export default function Suggestion({ suggestions, locale }: { suggestions: CardSuggestion[]; locale: 'tr' | 'en' }) {
  // Storage is read after mount: the server cannot know what was put off.
  const [quiet, setQuiet] = useState<Set<string> | null>(null);
  const ids = suggestions.map((s) => s.id).join(' ');
  useEffect(() => {
    setQuiet(new Set(ids.split(' ').filter(isQuiet)));
  }, [ids]);

  const offer = quiet && suggestions.find((s) => s.when && !quiet.has(s.id));
  if (!offer) return null;
  return (
    <section className="cp-card">
      <h2 className="text-[17px] leading-[1.3]">{offer.title}</h2>
      {offer.body && <p className="cp-quiet mt-1">{offer.body}</p>}
      <div className="mt-4 flex flex-wrap gap-2">
        {offer.action}
        <button
          type="button"
          className="cp-button"
          data-kind="quiet"
          onClick={() => {
            try {
              window.localStorage.setItem(PREFIX + offer.id, String(Date.now() + QUIET_MS));
            } catch {
              /* storage turned off in between: hidden for this visit only */
            }
            setQuiet(new Set(quiet).add(offer.id));
          }}
        >
          {locale === 'tr' ? 'Şimdi değil' : 'Not now'}
        </button>
      </div>
    </section>
  );
}
