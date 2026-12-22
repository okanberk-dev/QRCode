'use client';

import Image from 'next/image';
import { useEffect, useId, useRef, useState, type FormEvent, type KeyboardEvent, type ReactNode } from 'react';

/**
 * Client islands of the marketing design (CLAUDE.md §62): tabs, the sticky
 * steps and the e-mail capture. Everything renders on the server first, so
 * the content is in the HTML without JavaScript.
 */

/* ---------- Segment kontrol + panel (.rt-segmented) ---------- */
export function RtSegmented({
  tabs,
  label,
  align = 'end',
  head,
}: {
  tabs: { id: string; label: string; content: ReactNode }[];
  label: string;
  align?: 'end' | 'center';
  /** Section heading; the control then sits at its right, as in the design. */
  head?: ReactNode;
}) {
  const [active, setActive] = useState(tabs[0]?.id);
  const id = useId();
  const onKey = (e: KeyboardEvent<HTMLButtonElement>) => {
    const step = e.key === 'ArrowRight' ? 1 : e.key === 'ArrowLeft' ? -1 : 0;
    if (!step) return;
    e.preventDefault();
    const next = tabs[(tabs.findIndex((t) => t.id === active) + step + tabs.length) % tabs.length];
    setActive(next.id);
    document.getElementById(`${id}-t-${next.id}`)?.focus();
  };
  const tablist = (
      <div className="rt-segmented" role="tablist" aria-label={label} style={head ? undefined : align === 'center' ? { margin: '0 auto 48px' } : { marginBottom: 32 }}>
        {tabs.map((t) => (
          <button
            key={t.id}
            type="button"
            role="tab"
            id={`${id}-t-${t.id}`}
            aria-selected={active === t.id}
            aria-controls={`${id}-p-${t.id}`}
            tabIndex={active === t.id ? 0 : -1}
            onClick={() => setActive(t.id)}
            onKeyDown={onKey}
          >
            {t.label}
          </button>
        ))}
      </div>
  );
  return (
    <>
      {head ? (
        <div className="rt-section-head">
          {head}
          {tablist}
        </div>
      ) : (
        tablist
      )}
      {tabs.map((t) => (
        <div key={t.id} id={`${id}-p-${t.id}`} role="tabpanel" aria-labelledby={`${id}-t-${t.id}`} hidden={active !== t.id}>
          {t.content}
        </div>
      ))}
    </>
  );
}

/* ---------- Adımlar + yapışkan görsel (.rt-sticky-feature) ---------- */
export interface StickyItem {
  title: string;
  body: string;
  img: string;
  alt: string;
  /** object-position of the picture inside the frame. */
  focus?: string;
}
/**
 * Steps on the left, one sticky picture on the right that follows the step in
 * the middle of the screen. Below 1024 px the sticky column is hidden and
 * every step shows its own picture (`.rt-sticky-feature__shot`).
 */
export function RtStickyFeature({ head, items }: { head: ReactNode; items: StickyItem[] }) {
  const [active, setActive] = useState(0);
  const refs = useRef<(HTMLLIElement | null)[]>([]);
  useEffect(() => {
    if (!('IntersectionObserver' in window)) return;
    const io = new IntersectionObserver(
      (entries) => {
        entries.forEach((en) => {
          if (en.isIntersecting) setActive(refs.current.indexOf(en.target as HTMLLIElement));
        });
      },
      { rootMargin: '-45% 0px -45% 0px' },
    );
    refs.current.forEach((el) => el && io.observe(el));
    return () => io.disconnect();
  }, []);
  return (
    <div className="rt-sticky-feature__inner">
      <div>
        <div className="rt-sticky-feature__head">{head}</div>
        <ol className="rt-sticky-feature__list">
          {items.map((it, i) => (
            <li
              key={it.title}
              ref={(el) => {
                refs.current[i] = el;
              }}
              className={`rt-sticky-feature__item${active === i ? ' rt-is-active' : ''}`}
              onClick={() => setActive(i)}
            >
              <h3 className="rt-sticky-feature__title">
                <span aria-hidden="true">{i + 1}.</span>
                {it.title}
              </h3>
              <p className="rt-sticky-feature__body">{it.body}</p>
              <div className="rt-sticky-feature__shot">
                <Image src={it.img} alt={it.alt} fill sizes="(max-width: 1023px) 100vw, 1px" style={{ objectPosition: it.focus }} />
              </div>
            </li>
          ))}
        </ol>
      </div>
      <div className="rt-sticky-feature__media" aria-hidden="true">
        {items.map((it, i) => (
          <div key={it.img} className={`rt-sticky-feature__frame${active === i ? ' rt-is-active' : ''}`}>
            <Image src={it.img} alt="" fill sizes="(max-width: 1023px) 1px, 700px" style={{ objectPosition: it.focus }} />
          </div>
        ))}
      </div>
    </div>
  );
}

/* ---------- E-posta yakalama (.rt-capture) → kayıt sayfası ---------- */
export function RtCapture({
  locale,
  button,
  placeholder,
  label,
}: {
  locale: 'tr' | 'en';
  button: string;
  placeholder: string;
  label: string;
}) {
  const ref = useRef<HTMLInputElement>(null);
  const inputId = useId();
  const onSubmit = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const input = ref.current;
    if (!input) return;
    const v = input.value.trim();
    if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(v)) {
      input.setCustomValidity(locale === 'tr' ? 'Geçerli bir e-posta adresi girin.' : 'Enter a valid e-mail address.');
      input.reportValidity();
      return;
    }
    window.location.href = `/${locale}/auth/register?email=${encodeURIComponent(v)}`;
  };
  return (
    <form className="rt-capture" onSubmit={onSubmit} noValidate action={`/${locale}/auth/register`} method="get">
      <label className="sr-only" htmlFor={inputId}>
        {label}
      </label>
      <input
        ref={ref}
        id={inputId}
        name="email"
        type="email"
        placeholder={placeholder}
        autoComplete="email"
        inputMode="email"
        autoCapitalize="off"
        autoCorrect="off"
        spellCheck={false}
        enterKeyHint="go"
        onInput={(e) => e.currentTarget.setCustomValidity('')}
      />
      <button type="submit" className="rt-btn rt-btn--primary">
        {button}
      </button>
    </form>
  );
}

