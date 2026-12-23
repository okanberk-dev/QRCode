'use client';

import Link from 'next/link';
import Image from 'next/image';
import { useCallback, useEffect, useRef, useState } from 'react';
import { usePathname } from 'next/navigation';
import type { Locale } from '@/lib/translations';
import { RELATED_SOLUTIONS_LIST } from '@/lib/related-solutions';
import BuazeLogo from './BuazeLogo';
import LanguageLink from './footer/LanguageLink';
import { RtIcon } from './ritim/icons';
import { useMarketingAuth } from '@/hooks/useMarketingAuth';

/**
 * Marketing header (CLAUDE.md §62, docs/design/MARKETING_DESIGN.md): a thin
 * announcement strip, the 72 px sticky header, a full-width panel per menu
 * (link lists on the left, two pictures on the right) and a drawer below
 * 1024 px. Closed panels stay in the HTML (crawlable) but are `inert`, so
 * links get `prefetch={false}` (§51); their pictures are only requested once
 * a visitor points at the menu.
 */

interface MarketingNavbarClientProps {
  locale: Locale;
  logoUrl?: string | null;
}

type MegaId = 'product' | 'solutions' | 'resources';

interface MegaCard {
  href: string;
  img: string;
  title: string;
}
interface MegaGroup {
  title: string;
  links: { href: string; label: string }[];
}
interface Mega {
  id: MegaId;
  label: string;
  cards: MegaCard[];
  groups: MegaGroup[];
}

const AUTH_REL = 'nofollow';
const PROMO_KEY = 'buaze:promo-closed';

export default function MarketingNavbarClient({ locale, logoUrl }: MarketingNavbarClientProps) {
  const isTr = locale === 'tr';
  const base = `/${locale}`;
  const pathname = usePathname() || base;

  const { isLoggedIn, source } = useMarketingAuth();
  const isAdmin = source === 'admin';
  const dashboardHref = isAdmin ? '/admin/dashboard' : `${base}/dashboard`;
  const dashboardLabel = isAdmin ? (isTr ? 'Admin paneli' : 'Admin panel') : isTr ? 'Panel' : 'Dashboard';

  const [open, setOpen] = useState<MegaId | null>(null);
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [scrolled, setScrolled] = useState(false);
  const [promoHidden, setPromoHidden] = useState(false);
  /** The panels' pictures load after the first hover, focus or tap on the menu. */
  const [showPhotos, setShowPhotos] = useState(false);
  const headerRef = useRef<HTMLElement>(null);
  const burgerRef = useRef<HTMLButtonElement>(null);
  const [drawerTop, setDrawerTop] = useState<number | null>(null);

  const closeMega = useCallback(() => setOpen(null), []);

  useEffect(() => {
    try {
      if (sessionStorage.getItem(PROMO_KEY) === '1') setPromoHidden(true);
    } catch {
      /* storage blocked */
    }
  }, []);

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 8);
    onScroll();
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, []);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return;
      setOpen(null);
      if (drawerOpen) {
        setDrawerOpen(false);
        burgerRef.current?.focus();
      }
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [drawerOpen]);

  useEffect(() => {
    if (!open) return;
    const onPointer = (e: PointerEvent) => {
      if (headerRef.current && !headerRef.current.contains(e.target as Node)) setOpen(null);
    };
    document.addEventListener('pointerdown', onPointer);
    return () => document.removeEventListener('pointerdown', onPointer);
  }, [open]);

  useEffect(() => {
    setOpen(null);
    setDrawerOpen(false);
  }, [pathname]);

  // Drawer: lock page scroll, start right under the header, close at desktop width.
  useEffect(() => {
    window.dispatchEvent(new CustomEvent('buaze:mobile-drawer', { detail: { open: drawerOpen } }));
    if (!drawerOpen) return;
    document.body.style.overflow = 'hidden';
    const desktop = window.matchMedia('(min-width: 1024px)');
    const onViewport = () => {
      if (desktop.matches) setDrawerOpen(false);
    };
    desktop.addEventListener?.('change', onViewport);
    return () => {
      document.body.style.overflow = '';
      desktop.removeEventListener?.('change', onViewport);
    };
  }, [drawerOpen]);

  const toggleDrawer = () => {
    const next = !drawerOpen;
    if (next && headerRef.current) setDrawerTop(Math.max(0, headerRef.current.getBoundingClientRect().bottom));
    setDrawerOpen(next);
  };

  const hidePromo = () => {
    setPromoHidden(true);
    try {
      sessionStorage.setItem(PROMO_KEY, '1');
    } catch {
      /* storage blocked */
    }
  };

  const isCurrent = (href: string) => {
    const current = pathname.replace(/\/+$/, '');
    return current === href || current.startsWith(`${href}/`);
  };

  const sectors = RELATED_SOLUTIONS_LIST.map((s) => ({ href: `${base}/solutions/${s.slug}`, label: isTr ? s.tr : s.en }));

  // Pictures with readable text have an English version under /en.
  const photo = (name: string, translated = false) => `/images/site/${translated && !isTr ? 'en/' : ''}${name}.jpg`;

  const megas: Mega[] = [
    {
      id: 'product',
      label: isTr ? 'Ürün' : 'Product',
      cards: [
        { href: `${base}/features/review-management`, img: photo('yorum-telefon', true), title: isTr ? 'Yorum yönetimi' : 'Review management' },
        { href: `${base}/features/loyalty`, img: photo('sadakat-karti', true), title: isTr ? 'Sadakat kartı' : 'Loyalty card' },
      ],
      groups: [
        {
          title: isTr ? 'Yorumlar' : 'Reviews',
          links: [
            { href: `${base}/features/review-management`, label: isTr ? 'Yorum yönetimi' : 'Review management' },
            { href: `${base}/features/qr-codes`, label: isTr ? 'QR kodları' : 'QR codes' },
            { href: `${base}/features/google-reviews`, label: isTr ? 'Google yorumları' : 'Google reviews' },
            { href: `${base}/features/pulse-ai`, label: 'Pulse AI' },
            { href: `${base}/integrations`, label: isTr ? 'Platform bağlantıları' : 'Platform links' },
            { href: `${base}/features/analytics-reports`, label: isTr ? 'Analitik ve raporlar' : 'Analytics and reports' },
          ],
        },
        {
          title: isTr ? 'İşletme araçları' : 'Business tools',
          links: [
            { href: `${base}/features/menu`, label: isTr ? 'QR Menü' : 'QR Menu' },
            { href: `${base}/features/loyalty`, label: isTr ? 'Sadakat kartı' : 'Loyalty card' },
            { href: `${base}/features/surveys`, label: isTr ? 'Anketler' : 'Surveys' },
            { href: `${base}/features/attendance`, label: isTr ? 'Mesai takibi' : 'Staff hours' },
            { href: `${base}/features/audit-center`, label: isTr ? 'Denetim Merkezi' : 'Audit Center' },
            { href: `${base}/features/multi-location`, label: isTr ? 'Çok şubeli işletmeler' : 'Multi-location' },
            { href: `${base}/features`, label: isTr ? 'Tüm özellikler' : 'All features' },
          ],
        },
      ],
    },
    {
      id: 'solutions',
      label: isTr ? 'Çözümler' : 'Solutions',
      cards: [
        { href: `${base}/solutions/restaurants`, img: photo('sektor-restoran', true), title: isTr ? 'Restoranlar ve kafeler' : 'Restaurants and cafés' },
        { href: `${base}/solutions/hotels`, img: photo('sektor-otel', true), title: isTr ? 'Oteller' : 'Hotels' },
      ],
      groups: [
        {
          title: isTr ? 'Sektöre göre' : 'By industry',
          links: [...sectors, { href: `${base}/solutions`, label: isTr ? 'Tüm sektörler' : 'All industries' }],
        },
        {
          title: isTr ? 'Karar verirken' : 'Before you decide',
          links: [
            { href: `${base}/how-it-works`, label: isTr ? 'Nasıl çalışır' : 'How it works' },
            { href: `${base}/pricing`, label: isTr ? 'Fiyatlandırma' : 'Pricing' },
            { href: `${base}/compare`, label: isTr ? 'Karşılaştırma' : 'Comparisons' },
            { href: `${base}/integrations`, label: isTr ? 'Desteklenen platformlar' : 'Supported platforms' },
          ],
        },
      ],
    },
    {
      id: 'resources',
      label: isTr ? 'Kaynaklar' : 'Resources',
      cards: [
        { href: `${base}/solutions/qr-generator`, img: photo('qr-seti', true), title: isTr ? 'Ücretsiz QR kod oluşturucu' : 'Free QR code generator' },
        { href: `${base}/solutions/google-profile-check`, img: photo('google-profil'), title: isTr ? 'Ücretsiz Google profil analizi' : 'Free Google profile check' },
      ],
      groups: [
        {
          title: isTr ? 'Öğrenin' : 'Learn',
          links: [
            { href: `${base}/blog`, label: 'Blog' },
            { href: `${base}/help`, label: isTr ? 'Yardım merkezi' : 'Help center' },
            { href: `${base}/faq`, label: isTr ? 'Sık sorulan sorular' : 'FAQ' },
            { href: `${base}/google-compliance`, label: isTr ? 'Google yorum kuralları' : 'Google review rules' },
          ],
        },
        {
          title: isTr ? 'Ücretsiz araçlar' : 'Free tools',
          links: [
            { href: `${base}/solutions/qr-generator`, label: isTr ? 'QR kod oluşturucu' : 'QR code generator' },
            { href: `${base}/solutions/google-profile-check`, label: isTr ? 'Google profil analizi' : 'Google profile check' },
            { href: `${base}/roi`, label: isTr ? 'ROI hesaplayıcı' : 'ROI calculator' },
          ],
        },
        {
          title: isTr ? 'Şirket' : 'Company',
          links: [
            { href: `${base}/about`, label: isTr ? 'Hakkımızda' : 'About us' },
            { href: `${base}/press`, label: isTr ? 'Basın kiti' : 'Press kit' },
            { href: `${base}/contact`, label: isTr ? 'İletişim' : 'Contact' },
          ],
        },
      ],
    },
  ];

  const pricingHref = `${base}/pricing`;
  const contactHref = `${base}/contact`;
  const signInLabel = isTr ? 'Giriş yap' : 'Sign in';
  const trialLabel = isTr ? 'Ücretsiz deneyin' : 'Start free trial';

  const ctas = isLoggedIn ? (
    <Link href={dashboardHref} className="rt-btn rt-btn--solid rt-btn--sm">
      {dashboardLabel}
    </Link>
  ) : (
    <>
      <Link href={`${base}/auth/login`} rel={AUTH_REL} className="rt-btn rt-btn--outline rt-btn--sm">
        {signInLabel}
      </Link>
      <Link href={`${base}/auth/register`} rel={AUTH_REL} className="rt-btn rt-btn--solid rt-btn--sm">
        {trialLabel}
      </Link>
    </>
  );

  return (
    <>
      <a href="#main-content" className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-3 focus:z-[100] focus:rounded-full focus:bg-[var(--rt-ink-900)] focus:px-4 focus:py-2 focus:text-white">
        {isTr ? 'İçeriğe geç' : 'Skip to content'}
      </a>

      {!promoHidden && (
        <div className="rt-promo" role="region" aria-label={isTr ? 'Duyuru' : 'Announcement'}>
          <div className="rt-container">
            <p>
              <strong>{isTr ? '14 gün ücretsiz deneyin.' : 'Try it free for 14 days.'}</strong>{' '}
              {isTr ? 'Kredi kartı gerekmez. ' : 'No credit card needed. '}
              <Link href={pricingHref} prefetch={false}>
                {isTr ? 'Fiyatları görün' : 'See the prices'}
              </Link>
            </p>
            <button type="button" className="rt-promo__close" onClick={hidePromo} aria-label={isTr ? 'Duyuruyu kapat' : 'Close announcement'}>
              ×
            </button>
          </div>
        </div>
      )}

      <header ref={headerRef} className={`rt-site-header rt-header${scrolled ? ' rt-is-scrolled' : ''}`}>
        <nav className="rt-container rt-nav" aria-label={isTr ? 'Ana menü' : 'Main menu'}>
          <Link href={base} className="rt-nav__logo" aria-label={isTr ? 'Buaze ana sayfa' : 'Buaze home'}>
            <BuazeLogo size={28} imageUrl={logoUrl} />
            <span aria-hidden="true">Buaze</span>
          </Link>

          <ul className="rt-nav__menu" onPointerEnter={() => setShowPhotos(true)} onFocus={() => setShowPhotos(true)}>
            {megas.map((m) => (
              <li key={m.id} className="rt-nav__item">
                <button
                  type="button"
                  className="rt-nav__link"
                  aria-expanded={open === m.id}
                  aria-controls={`mega-${m.id}`}
                  onClick={() => setOpen((cur) => (cur === m.id ? null : m.id))}
                >
                  {m.label}
                  <i className="rt-nav__chev" aria-hidden="true" />
                </button>
              </li>
            ))}
            <li className="rt-nav__item">
              <Link href={pricingHref} className={`rt-nav__link${isCurrent(pricingHref) ? ' rt-is-current' : ''}`} aria-current={isCurrent(pricingHref) ? 'page' : undefined}>
                {isTr ? 'Fiyatlandırma' : 'Pricing'}
              </Link>
            </li>
            <li className="rt-nav__item">
              <Link href={contactHref} className={`rt-nav__link${isCurrent(contactHref) ? ' rt-is-current' : ''}`} aria-current={isCurrent(contactHref) ? 'page' : undefined}>
                {isTr ? 'İletişim' : 'Contact'}
              </Link>
            </li>
          </ul>

          <div className="rt-nav__actions">
            <LanguageLink locale={locale} icon={RtIcon.globe} className="rt-nav__meta" />
            {ctas}
          </div>

          <button
            ref={burgerRef}
            type="button"
            className="rt-nav__burger"
            aria-label={drawerOpen ? (isTr ? 'Menüyü kapat' : 'Close menu') : isTr ? 'Menüyü aç' : 'Open menu'}
            aria-expanded={drawerOpen}
            aria-controls="rt-drawer"
            onClick={toggleDrawer}
          >
            <span />
          </button>
        </nav>

        {megas.map((m) => (
          <div key={m.id} id={`mega-${m.id}`} className={`rt-mega${open === m.id ? ' rt-is-open' : ''}`} inert={open !== m.id}>
            <div className="rt-container rt-mega__inner">
              <div className="rt-mega__groups">
                {m.groups.map((g) => (
                  <div key={g.title}>
                    <p>{g.title}</p>
                    <ul>
                      {g.links.map((l) => (
                        <li key={l.href}>
                          <Link href={l.href} prefetch={false} onClick={closeMega} aria-current={pathname === l.href ? 'page' : undefined}>
                            {l.label}
                          </Link>
                        </li>
                      ))}
                    </ul>
                  </div>
                ))}
              </div>
              <div className="rt-mega__cards">
                {m.cards.map((c) => (
                  <Link key={c.href} href={c.href} prefetch={false} onClick={closeMega}>
                    <span className="rt-mega__photo">
                      {showPhotos ? <Image src={c.img} alt="" fill sizes="280px" /> : null}
                    </span>
                    <span>{c.title}</span>
                  </Link>
                ))}
              </div>
            </div>
          </div>
        ))}
      </header>

      <div className={`rt-mega-scrim${open ? ' rt-is-open' : ''}`} aria-hidden="true" onClick={closeMega} />

      <div
        id="rt-drawer"
        className={`rt-drawer${drawerOpen ? ' rt-is-open' : ''}`}
        style={drawerTop !== null ? { top: drawerTop } : undefined}
        inert={!drawerOpen}
        aria-label={isTr ? 'Mobil menü' : 'Mobile menu'}
      >
        {megas.map((m) => (
          <details key={m.id}>
            <summary>{m.label}</summary>
            {m.groups.flatMap((g) => g.links).map((l) => (
              <Link key={`${m.id}-${l.href}`} href={l.href} prefetch={false} className="rt-drawer__sub">
                {l.label}
              </Link>
            ))}
          </details>
        ))}
        <Link href={pricingHref} prefetch={false} className="rt-drawer__link">
          {isTr ? 'Fiyatlandırma' : 'Pricing'}
        </Link>
        <Link href={contactHref} prefetch={false} className="rt-drawer__link">
          {isTr ? 'İletişim' : 'Contact'}
        </Link>
        <LanguageLink locale={locale} icon={RtIcon.globe} className="rt-drawer__link rt-drawer__lang" />
        <div className="rt-drawer__cta">
          {isLoggedIn ? (
            <Link href={dashboardHref} className="rt-btn rt-btn--solid rt-btn--block">
              {dashboardLabel}
            </Link>
          ) : (
            <>
              <Link href={`${base}/auth/register`} rel={AUTH_REL} prefetch={false} className="rt-btn rt-btn--solid rt-btn--block">
                {trialLabel}
              </Link>
              <Link href={`${base}/auth/login`} rel={AUTH_REL} prefetch={false} className="rt-btn rt-btn--outline rt-btn--block">
                {signInLabel}
              </Link>
            </>
          )}
        </div>
      </div>
    </>
  );
}
