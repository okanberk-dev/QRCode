'use client';

// "Paylaş": the survey's code and its link in one card, and the last screen
// after publishing (`SurveyLive`). A draft says so here; "Yayınla" itself is in
// the page header (one place).

import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react';
import { Check, Copy, Download } from 'lucide-react';
import type { Locale } from '@/lib/translations';
import { PulseMenu, PulseMenuItem } from '@/components/ui';
import { WizardDone } from '@/components/ui/WizardSteps';
import { MENU_TOUCH } from './menu-touch';
import { formatFullDateTimeInTimeZone } from '@/lib/timezone';
import { copyText, type DetailSurvey } from './survey-owner-ui';

interface Props {
  locale: Locale;
  survey: DetailSurvey;
  publicUrl: string;
}

const qrUrl = (id: string, query: string) => `/api/surveys/${id}/qr?${query}`;
const shown = (url: string) => url.replace(/^https?:\/\/(www\.)?/, '');

/** Straight from the API: `preview=1` is the frame-less code that stays legible at this size. */
function Code({ survey, isTr, className = '' }: { survey: DetailSurvey; isTr: boolean; className?: string }) {
  return (
    <img
      src={qrUrl(survey.id, 'format=svg&preview=1&width=400')}
      alt={isTr ? `${survey.title} QR kodu` : `QR code for ${survey.title}`}
      width={400}
      height={400}
      className={`aspect-square h-auto rounded-[20px] bg-white ${className}`}
    />
  );
}

export function CopySurveyLink({ url, locale, primary = false }: { url: string; locale: Locale; primary?: boolean }) {
  const isTr = locale === 'tr';
  const [state, setState] = useState<'idle' | 'copied' | 'failed'>('idle');
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(
    () => () => {
      if (timer.current) clearTimeout(timer.current);
    },
    [],
  );
  const copy = async () => {
    const ok = await copyText(url);
    setState(ok ? 'copied' : 'failed');
    if (timer.current) clearTimeout(timer.current);
    if (ok) timer.current = setTimeout(() => setState('idle'), 1800);
  };
  return (
    <>
      <button type="button" className={`${primary ? 'bz-btn-primary' : 'bz-btn'} min-w-[156px]`} onClick={() => void copy()}>
        {state === 'copied' ? <Check size={16} aria-hidden="true" /> : <Copy size={16} aria-hidden="true" />}
        {state === 'copied' ? (isTr ? 'Kopyalandı' : 'Copied') : isTr ? 'Linki kopyala' : 'Copy the link'}
      </button>
      <span className="sr-only" role="status">
        {state === 'copied' ? (isTr ? 'Link kopyalandı' : 'Link copied') : ''}
      </span>
      {state === 'failed' && (
        <p role="alert" className="basis-full text-[13px] text-pn-negative">
          {isTr ? 'Link kopyalanamadı. Yukarıdaki adresi seçip kopyalayın.' : "The link couldn't be copied. Select the address above and copy it."}
        </p>
      )}
    </>
  );
}

function DownloadCode({ survey, isTr }: { survey: DetailSurvey; isTr: boolean }) {
  return (
    <PulseMenu
      align="start"
      className={`min-w-[270px] ${MENU_TOUCH}`}
      trigger={
        <button type="button" className="bz-btn">
          <Download size={16} aria-hidden="true" />
          {isTr ? 'QR kodunu indir' : 'Download the QR code'}
        </button>
      }
    >
      <PulseMenuItem href={qrUrl(survey.id, 'format=png&width=1200')}>{isTr ? 'Tasarımlı, resim (PNG)' : 'Designed, picture (PNG)'}</PulseMenuItem>
      <PulseMenuItem href={qrUrl(survey.id, 'format=svg&width=1000')}>{isTr ? 'Tasarımlı, büyük baskı (SVG)' : 'Designed, large prints (SVG)'}</PulseMenuItem>
      <PulseMenuItem href={qrUrl(survey.id, 'format=png&style=plain&width=1200')}>{isTr ? 'Sade, resim (PNG)' : 'Plain, picture (PNG)'}</PulseMenuItem>
      <PulseMenuItem href={qrUrl(survey.id, 'format=svg&style=plain&width=1000')}>{isTr ? 'Sade, büyük baskı (SVG)' : 'Plain, large prints (SVG)'}</PulseMenuItem>
    </PulseMenu>
  );
}

export default function SurveyShareTab({ locale, survey, publicUrl }: Props) {
  const isTr = locale === 'tr';
  const whatsappHref = `https://wa.me/?text=${encodeURIComponent(`${survey.title} ${publicUrl}`)}`;
  const day = (iso: string) => formatFullDateTimeInTimeZone(iso, locale);
  const facts = [
    survey.publishedAt
      ? isTr
        ? `Yayına alındı: ${day(survey.publishedAt)}.`
        : `Published: ${day(survey.publishedAt)}.`
      : isTr
        ? `Oluşturuldu: ${day(survey.createdAt)}.`
        : `Created: ${day(survey.createdAt)}.`,
    survey.collectContact
      ? isTr
        ? 'Müşteri isterse iletişim bilgisi bırakır.'
        : 'Customers may leave contact details.'
      : isTr
        ? 'İletişim bilgisi istenmez.'
        : 'Contact details are not asked for.',
    survey.couponCode ? (isTr ? `Teşekkür kuponu: ${survey.couponCode}.` : `Thank-you coupon: ${survey.couponCode}.`) : '',
  ].filter(Boolean);

  return (
    <>
      <section className="bz-card p-5 sm:p-6" aria-labelledby="survey-share-title">
        <div className="grid gap-6 sm:grid-cols-[minmax(0,280px)_minmax(0,1fr)] sm:items-center sm:gap-10">
          <Code survey={survey} isTr={isTr} className="mx-auto w-full max-w-[280px]" />
          <div className="min-w-0">
            <h2 id="survey-share-title" className="pn-card-title text-pn-ink">
              {survey.isPublished
                ? isTr
                  ? 'Müşteri okutur, anket açılır'
                  : 'The customer scans it and the survey opens'
                : isTr
                  ? 'Anket henüz yayında değil'
                  : 'The survey is not live yet'}
            </h2>
            <p className="mt-2 max-w-[52ch] text-[14px] leading-[1.55] text-pn-muted">
              {survey.isPublished
                ? isTr
                  ? 'Masa kartına ya da fişe basın, linki mesajla gönderin.'
                  : 'Print it on table cards or receipts, or send the link in a message.'
                : isTr
                  ? 'Yayınlayana kadar bu kodu okutan müşteri anketin kapalı olduğunu görür.'
                  : 'Until you publish it, customers who scan this code see that the survey is closed.'}
            </p>
            <a
              href={publicUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="mt-2 inline-flex min-h-[44px] max-w-full items-center break-all text-[14px] text-pn-ink underline underline-offset-4"
            >
              {shown(publicUrl)}
            </a>
            <div className="mt-3 flex flex-wrap gap-2 max-sm:[&>a]:basis-full max-sm:[&>button]:basis-full">
              <CopySurveyLink url={publicUrl} locale={locale} primary={survey.isPublished} />
              <DownloadCode survey={survey} isTr={isTr} />
              {survey.isPublished && (
                <a href={whatsappHref} target="_blank" rel="noopener noreferrer" className="bz-btn">
                  {isTr ? 'WhatsApp’ta paylaş' : 'Share on WhatsApp'}
                </a>
              )}
            </div>
          </div>
        </div>
      </section>
      <p className="mt-4 px-1 text-[13px] leading-[1.55] text-pn-muted">{facts.join(' ')}</p>
    </>
  );
}

/** Where publishing ends: the survey is live, this is its code and its link. */
export function SurveyLive({ locale, survey, publicUrl, actions }: Props & { actions: ReactNode }) {
  const isTr = locale === 'tr';
  // Once, when it appears: a screen reader starts at what has just happened.
  const heading = useCallback((el: HTMLHeadingElement | null) => el?.focus({ preventScroll: true }), []);
  return (
    <WizardDone
      title={isTr ? 'Anketiniz yayında' : 'Your survey is live'}
      description={isTr ? 'Kodu masaya ya da fişe basın, linki mesajla gönderin.' : 'Print the code on table cards or receipts, or send the link in a message.'}
      headingRef={heading}
      actions={
        <>
          <CopySurveyLink url={publicUrl} locale={locale} primary />
          <DownloadCode survey={survey} isTr={isTr} />
          {actions}
        </>
      }
    >
      <Code survey={survey} isTr={isTr} className="mx-auto w-full max-w-[240px]" />
      <p className="mt-3 break-all text-[14px] text-pn-muted">{shown(publicUrl)}</p>
    </WizardDone>
  );
}
