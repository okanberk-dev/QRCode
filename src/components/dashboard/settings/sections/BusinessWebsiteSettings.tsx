'use client';

import { useMemo, useState } from 'react';
import { Copy, Check, Info, Sparkles } from 'lucide-react';
import { AlertBanner, Eyebrow } from '@/components/ui';
import EmbedBrowserPreview from './EmbedBrowserPreview';
import GoogleReviewsEmbedCard from './GoogleReviewsEmbedCard';
import type { Locale } from '@/lib/translations';

interface BusinessWebsiteSettingsProps {
  restaurantId: string;
  slug: string;
  businessName: string;
  /** Owner-tanımladığı web site URL — mock parent address bar'da kullanılır. */
  website: string | null;
  locale?: Locale;
}

const APP_URL =
  typeof process !== 'undefined' && process.env.NEXT_PUBLIC_APP_URL
    ? process.env.NEXT_PUBLIC_APP_URL
    : 'https://www.buaze.com';

/**
 * Web sitesi widget — embed kod kopyala + tema/boyut + browser-frame önizleme.
 * Settings tab içinde gömülü ("keşif" pattern, ana navigasyonda flag yok).
 *
 * Not: Widget kullanan siteler (embed analytics) owner panelinden kaldırıldı.
 * Sadece admin paneli /admin/restaurants/[id] üzerinden görülebilir.
 */
export function BusinessWebsiteSettings({
  restaurantId,
  slug,
  businessName,
  website,
  locale = 'tr',
}: BusinessWebsiteSettingsProps) {
  const isTr = locale === 'tr';

  const [theme, setTheme] = useState<'light' | 'dark'>('light');
  const [variant, setVariant] = useState<'wall' | 'badge' | 'spotlight'>('wall');
  const [scriptMode, setScriptMode] = useState<'iframe' | 'script'>('iframe');
  const [copied, setCopied] = useState(false);

  const embedSnippet = useMemo(() => {
    const heights: Record<typeof variant, number> = {
      badge: 110,
      spotlight: 320,
      wall: 440,
    };
    const url = `${APP_URL}/embed/${slug}?theme=${theme}&variant=${variant}`;
    if (scriptMode === 'script') {
      return `<script src="${APP_URL}/buaze-embed.js" data-buaze="${slug}" data-theme="${theme}" data-variant="${variant}" defer></script>`;
    }
    const height = heights[variant];
    return `<iframe src="${url}" width="100%" height="${height}" frameborder="0" style="border:none;max-width:600px"></iframe>`;
  }, [slug, theme, variant, scriptMode]);

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(embedSnippet);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      /* clipboard denied — kullanıcı manuel select+copy yapar */
    }
  };

  const websiteDomain = useMemo(() => {
    if (website) {
      try {
        return new URL(website).hostname;
      } catch {
        // ignore — fall through
      }
    }
    return isTr ? 'isletme-adi.com' : 'business-name.com';
  }, [website, isTr]);

  return (
    <div className="space-y-5">
      {/* The section heading above already names this ("Web sitesi"), so
          only the how-to line + BETA badge stay here. */}
      <div className="flex items-start justify-between gap-3">
        <div>
          <p className="text-[13px] text-pn-muted">
            {isTr
              ? 'Aşağıdaki kodu sitenize yapıştırın; ziyaretçileriniz ortalama puanınızı görür ve puan verebilir. Müşterilerin size yazdığı yeni notlar özeldir, burada yayınlanmaz. Yorum göstermek için aşağıdaki Google yorumları kutusunu kullanın.'
              : 'Paste this code into your site. Visitors see your average rating and can rate you. New notes customers write to you are private and are not published here. To show reviews, use the Google reviews box below.'}
          </p>
        </div>
        <span className="text-[13px] font-medium shrink-0 rounded-full bg-pn-accent-soft px-2 py-1 text-pn-ink">
          BETA
        </span>
      </div>

      {/* Theme + Size + Script-mode toggles */}
      <div className="bz-card p-4 sm:p-5">
        <div className="flex flex-wrap items-center gap-x-5 gap-y-3">
          <div className="flex items-center gap-2">
            <span className="text-[13px] font-medium text-pn-muted">
              {isTr ? 'Tema' : 'Theme'}
            </span>
            <div
              className="inline-flex items-center gap-1 rounded-full border border-pn-line p-1"
              role="group"
              aria-label={isTr ? 'Tema seçimi' : 'Theme'}
            >
              {(['light', 'dark'] as const).map((t) => (
                <button
                  key={t}
                  type="button"
                  onClick={() => setTheme(t)}
                  className={`min-h-[44px] px-2.5 py-1 text-[12px] font-medium rounded-[10px] transition-colors sm:min-h-0 ${
                    theme === t
                      ? 'bg-pn-accent text-white'
                      : 'text-pn-muted hover:bg-pn-canvas'
                  }`}
                  aria-pressed={theme === t}
                >
                  {t === 'light' ? (isTr ? 'Açık' : 'Light') : isTr ? 'Koyu' : 'Dark'}
                </button>
              ))}
            </div>
          </div>

          <div className="flex items-center gap-2">
            <span className="text-[13px] font-medium text-pn-muted">
              {isTr ? 'Stil' : 'Style'}
            </span>
            <div
              className="inline-flex items-center gap-1 rounded-full border border-pn-line p-1"
              role="group"
              aria-label={isTr ? 'Stil seçimi' : 'Style'}
            >
              {(
                [
                  { id: 'wall', tr: 'Duvar', en: 'Wall' },
                  { id: 'spotlight', tr: 'Vitrin', en: 'Spotlight' },
                  { id: 'badge', tr: 'Rozet', en: 'Badge' },
                ] as const
              ).map((v) => (
                <button
                  key={v.id}
                  type="button"
                  onClick={() => setVariant(v.id)}
                  className={`min-h-[44px] px-2.5 py-1 text-[12px] font-medium rounded-[10px] transition-colors sm:min-h-0 ${
                    variant === v.id
                      ? 'bg-pn-accent text-white'
                      : 'text-pn-muted hover:bg-pn-canvas'
                  }`}
                  aria-pressed={variant === v.id}
                >
                  {isTr ? v.tr : v.en}
                </button>
              ))}
            </div>
          </div>

          <div className="flex items-center gap-2 ml-auto">
            <span className="text-[13px] font-medium text-pn-muted">
              {isTr ? 'Kod türü' : 'Code type'}
            </span>
            <div
              className="inline-flex items-center gap-1 rounded-full border border-pn-line p-1"
              role="group"
              aria-label={isTr ? 'Kod türü' : 'Code type'}
            >
              {(['iframe', 'script'] as const).map((m) => (
                <button
                  key={m}
                  type="button"
                  onClick={() => setScriptMode(m)}
                  className={`min-h-[44px] px-2.5 py-1 text-[12px] font-medium rounded-[10px] transition-colors sm:min-h-0 ${
                    scriptMode === m
                      ? 'bg-pn-accent text-white'
                      : 'text-pn-muted hover:bg-pn-canvas'
                  }`}
                  aria-pressed={scriptMode === m}
                >
                  {m}
                </button>
              ))}
            </div>
          </div>
        </div>

        {/* Code block — the copy button sits in its own header row so it
            never covers the first line of the snippet. */}
        <div className="mt-4 overflow-hidden rounded-[14px] border border-pn-line bg-pn-canvas">
          <div className="flex items-center justify-between gap-2 border-b border-pn-line bg-white px-3 py-2">
            <span className="text-[13px] font-medium text-pn-muted">
              {isTr ? 'Yerleştirme kodu' : 'Embed code'}
            </span>
            <button
              type="button"
              onClick={handleCopy}
              className="bz-btn bz-btn-sm min-h-[44px] shrink-0 sm:min-h-9"
            >
              {copied ? (
                <>
                  <Check size={12} className="text-pn-positive" aria-hidden="true" />
                  <span aria-live="polite">{isTr ? 'Kopyalandı' : 'Copied'}</span>
                </>
              ) : (
                <>
                  <Copy size={12} aria-hidden="true" />
                  <span aria-live="polite">{isTr ? 'Kodu kopyala' : 'Copy code'}</span>
                </>
              )}
            </button>
          </div>
          <pre
            className="overflow-x-auto whitespace-pre-wrap break-all p-3 text-[12px] leading-[1.55] text-pn-ink"
            style={{ fontFamily: 'var(--font-mono)' }}
          >
            {embedSnippet}
          </pre>
        </div>

        {/* Privacy disclosure */}
        <AlertBanner kind="info" icon={<Info size={14} />}>
          {isTr
            ? 'Yorum kutusu anonim trafik verisi (IP, ziyaretçinin geldiği site) toplar. Bunu sitenizin gizlilik politikasında belirtmenizi öneririz.'
            : "The review box collects anonymous traffic data (IP, referrer hostname). Mention this in your site\u2019s Privacy Policy."}
        </AlertBanner>
      </div>

      {/* Browser-frame önizleme */}
      <section className="bz-card p-4 sm:p-5">
        <header className="mb-3 flex items-center gap-2">
          <Sparkles size={14} className="text-pn-ink" />
          <Eyebrow>{isTr ? 'Sitenizde nasıl görünecek' : 'How it looks on your site'}</Eyebrow>
        </header>
        <EmbedBrowserPreview
          slug={slug}
          websiteDomain={websiteDomain}
          businessName={businessName}
          theme={theme}
          variant={variant}
          isTr={isTr}
        />
      </section>

      <GoogleReviewsEmbedCard restaurantId={restaurantId} slug={slug} locale={isTr ? 'tr' : 'en'} />
    </div>
  );
}

export default BusinessWebsiteSettings;
