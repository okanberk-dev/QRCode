'use client';

import { useMemo, useState, type ReactNode } from 'react';
import { Segmented } from '@/components/ui/Segmented';
import { SettingsCard } from '../SettingsCard';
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
    <>
      <SettingsCard
        title={isTr ? 'Yorum kutusu' : 'Review box'}
        description={
          isTr
            ? 'Kodu sitenize yapıştırın. Ziyaretçiler ortalamanızı ve son yorumları görür.'
            : 'Paste the code into your site. Visitors see your average and the latest reviews.'
        }
      >
        <div className="flex flex-wrap gap-x-6 gap-y-4">
          <Choice label={isTr ? 'Görünüm' : 'Style'}>
            <Segmented
              ariaLabel={isTr ? 'Görünüm' : 'Style'}
              value={variant}
              onChange={setVariant}
              items={[
                { id: 'wall', label: isTr ? 'Liste' : 'List' },
                { id: 'spotlight', label: isTr ? 'Tek yorum' : 'One review' },
                { id: 'badge', label: isTr ? 'Rozet' : 'Badge' },
              ]}
            />
          </Choice>
          <Choice label={isTr ? 'Zemin' : 'Background'}>
            <Segmented
              ariaLabel={isTr ? 'Zemin' : 'Background'}
              value={theme}
              onChange={setTheme}
              items={[
                { id: 'light', label: isTr ? 'Açık' : 'Light' },
                { id: 'dark', label: isTr ? 'Koyu' : 'Dark' },
              ]}
            />
          </Choice>
          <Choice label={isTr ? 'Kod türü' : 'Code type'}>
            <Segmented
              ariaLabel={isTr ? 'Kod türü' : 'Code type'}
              value={scriptMode}
              onChange={setScriptMode}
              items={[
                { id: 'iframe', label: 'iframe' },
                { id: 'script', label: 'script' },
              ]}
            />
          </Choice>
        </div>

        <pre
          tabIndex={0}
          aria-label={isTr ? 'Yerleştirme kodu' : 'Embed code'}
          className="mt-5 whitespace-pre-wrap break-all rounded-[16px] bg-pn-canvas p-4 text-[13px] leading-[1.55] text-pn-ink"
          style={{ fontFamily: 'var(--font-mono)' }}
        >
          {embedSnippet}
        </pre>
        <button type="button" onClick={handleCopy} className="bz-btn-primary mt-4">
          <span aria-live="polite">{copied ? (isTr ? 'Kopyalandı' : 'Copied') : isTr ? 'Kodu kopyala' : 'Copy code'}</span>
        </button>
        <p className="mt-4 max-w-[62ch] text-[13px] leading-[1.45] text-pn-muted">
          {isTr
            ? 'Kutu, ziyaretçinin IP adresini ve geldiği siteyi kaydeder. Bunu sitenizin gizlilik metninde belirtin.'
            : 'The box records the visitor’s IP address and referring site. Mention this in your site’s privacy policy.'}
        </p>
      </SettingsCard>

      <SettingsCard title={isTr ? 'Sitenizde nasıl görünür?' : 'How does it look on your site?'}>
        <EmbedBrowserPreview
          slug={slug}
          websiteDomain={websiteDomain}
          businessName={businessName}
          theme={theme}
          variant={variant}
          isTr={isTr}
        />
      </SettingsCard>

      <GoogleReviewsEmbedCard restaurantId={restaurantId} slug={slug} locale={isTr ? 'tr' : 'en'} />
    </>
  );
}

function Choice({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="min-w-0">
      <p className="mb-2 text-[14px] font-medium text-pn-ink">{label}</p>
      {children}
    </div>
  );
}

export default BusinessWebsiteSettings;
