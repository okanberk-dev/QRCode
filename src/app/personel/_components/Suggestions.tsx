'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { staffCopy } from '../_lib/copy';

interface InstallPrompt extends Event {
  prompt: () => Promise<unknown>;
}

const QUIET_MS = 90 * 86_400_000;
const keyOf = (what: string) => `buaze:staff-tip:${what}`;

function isQuiet(what: string): boolean {
  try {
    return Number(localStorage.getItem(keyOf(what)) ?? 0) > Date.now();
  } catch {
    return true;
  }
}

function quiet(what: string): void {
  try {
    localStorage.setItem(keyOf(what), String(Date.now() + QUIET_MS));
  } catch {
    // Storage is off: it comes back next time.
  }
}

/** One thing at a time, never the same one again for three months after "Şimdi değil". */
export default function Suggestions({ locale, password }: { locale: 'tr' | 'en'; password: 'none' | 'given' | 'own' }) {
  const t = staffCopy(locale);
  const [prompt, setPrompt] = useState<InstallPrompt | null>(null);
  const [show, setShow] = useState<'install' | 'ios' | 'password' | null>(null);

  useEffect(() => {
    const installed = window.matchMedia('(display-mode: standalone)').matches || (navigator as { standalone?: boolean }).standalone === true;
    const ios = /iPhone|iPad|iPod/.test(navigator.userAgent);
    const later = password !== 'own' && !isQuiet('password') ? ('password' as const) : null;
    setShow(!installed && ios && !isQuiet('home') ? 'ios' : later);
    if (installed || isQuiet('home')) return;
    const offer = (event: Event) => {
      event.preventDefault();
      setPrompt(event as InstallPrompt);
      setShow('install');
    };
    window.addEventListener('beforeinstallprompt', offer);
    return () => window.removeEventListener('beforeinstallprompt', offer);
  }, [password]);

  if (!show) return null;
  const later = () => {
    quiet(show === 'password' ? 'password' : 'home');
    setShow(null);
  };
  const home = show !== 'password';
  return (
    <section className="sp-card mt-3">
      <h2 className="text-[17px] leading-[1.3]">{home ? t.home.title : t.secure.title}</h2>
      <p className="sp-quiet mt-1">{home ? `${t.home.lead}${show === 'ios' ? ` ${t.home.ios}` : ''}` : password === 'given' ? t.secure.leadGiven : t.secure.lead}</p>
      <div className="mt-3 flex flex-wrap gap-2">
        {show === 'install' && (
          <button
            type="button"
            className="sp-pill"
            data-strong
            onClick={() => {
              void prompt?.prompt();
              later();
            }}
          >
            {t.home.add}
          </button>
        )}
        {show === 'password' && (
          <Link href="/personel/hesap?sifre=1" className="sp-pill" data-strong>
            {t.secure.action}
          </Link>
        )}
        <button type="button" className="sp-pill" onClick={later}>
          {t.home.later}
        </button>
      </div>
    </section>
  );
}
