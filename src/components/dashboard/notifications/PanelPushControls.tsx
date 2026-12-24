'use client';

import { useEffect, useState } from 'react';
import { X } from 'lucide-react';
import { usePanelPush, type PanelPushState, type PanelPushTestResult } from './usePanelPush';

type Locale = 'tr' | 'en';

const PROMPT_DISMISS_KEY = 'buaze:panel-push-prompt';

function stateText(state: PanelPushState, tr: boolean): string {
  switch (state) {
    case 'on':
      return tr
        ? 'Bu cihazda açık. 1–3 yıldızlı puan ya da Google yorumu gelince bildirim alırsınız.'
        : 'On for this device. You are notified of every 1–3 star rating and Google review.';
    case 'denied':
      return tr
        ? 'Bildirimler bu tarayıcıda engelli. Açmak için tarayıcı ya da telefon ayarlarından buaze.com’a izin verin, sonra sayfayı yenileyin.'
        : 'Notifications are blocked in this browser. Allow buaze.com in the browser or phone settings, then reload the page.';
    case 'ios_install':
      return tr
        ? 'iPhone’da bildirim için paneli ana ekrana ekleyin: Safari’de Paylaş düğmesine, sonra “Ana Ekrana Ekle”ye dokunun. Ardından ana ekrandaki Buaze’den açıp buradan bildirimleri açın.'
        : 'On iPhone, add the panel to your home screen first: tap Share in Safari, then “Add to Home Screen”. Open Buaze from the home screen and turn notifications on here.';
    case 'unsupported':
      return tr
        ? 'Bu tarayıcı bildirimleri desteklemiyor. Chrome, Edge, Firefox ya da Safari’nin güncel sürümünü kullanın.'
        : 'This browser does not support notifications. Use a recent Chrome, Edge, Firefox or Safari.';
    case 'unavailable':
      return tr
        ? 'Bildirimler işletme hesabıyla açılır.'
        : 'Notifications are turned on from a business account.';
    case 'error':
      return tr ? 'Bildirimler açılamadı. Yeniden deneyin.' : 'Could not turn notifications on. Please try again.';
    default:
      return tr
        ? 'Düşük puan gelince bu cihaza bildirim gelir. Her cihazda ayrı açılır.'
        : 'This device is notified when a low rating arrives. Turned on per device.';
  }
}

function testText(result: PanelPushTestResult, tr: boolean): string {
  switch (result) {
    case 'sent':
      return tr ? 'Test bildirimi gönderildi. Birkaç saniye içinde gelmesi gerekir.' : 'Test notification sent. It should arrive in a few seconds.';
    case 'none':
      return tr ? 'Gönderilecek cihaz bulunamadı. Bildirimleri kapatıp yeniden açın.' : 'No device to send to. Turn notifications off and on again.';
    case 'limit':
      return tr ? 'Çok sık denendi. Birkaç dakika sonra tekrar deneyin.' : 'Tried too often. Try again in a few minutes.';
    default:
      return tr ? 'Test bildirimi gönderilemedi.' : 'The test notification could not be sent.';
  }
}

/** Settings card (Hesabım → Bildirimler). */
export function PanelPushCard({ locale }: { locale: Locale }) {
  const tr = locale === 'tr';
  const { state, enable, disable, sendTest } = usePanelPush(locale);
  const [testing, setTesting] = useState(false);
  const [testResult, setTestResult] = useState<PanelPushTestResult | null>(null);

  if (state === 'unavailable') return null;

  const onTest = async () => {
    setTesting(true);
    setTestResult(await sendTest());
    setTesting(false);
  };

  const busy = state === 'busy' || state === 'checking';
  const canEnable = state === 'off' || state === 'error' || state === 'busy';

  return (
    <section className="bz-card p-5 sm:p-6" aria-labelledby="panel-push-title">
      <h3 id="panel-push-title" className="pn-card-title text-pn-ink">
        {tr ? 'Bu cihazda bildirim' : 'Notifications on this device'}
      </h3>
      <p
        aria-live="polite"
        className={`mt-1 max-w-[62ch] text-[14px] leading-[1.5] ${state === 'error' ? 'text-pn-negative' : 'text-pn-muted'}`}
      >
        {state === 'checking' ? (tr ? 'Kontrol ediliyor' : 'Checking') : stateText(state, tr)}
      </p>

      {canEnable && (
        <button type="button" onClick={() => void enable()} disabled={busy} aria-busy={busy || undefined} className="bz-btn-primary mt-5">
          {state === 'busy' ? (tr ? 'Açılıyor' : 'Turning on') : tr ? 'Bildirimleri aç' : 'Turn on notifications'}
        </button>
      )}
      {state === 'on' && (
        <div className="mt-5 flex flex-wrap gap-2">
          <button type="button" onClick={() => void onTest()} disabled={testing} aria-busy={testing || undefined} className="bz-btn">
            {tr ? 'Deneme bildirimi gönder' : 'Send a test'}
          </button>
          <button
            type="button"
            onClick={() => {
              setTestResult(null);
              void disable();
            }}
            className="bz-btn"
          >
            {tr ? 'Kapat' : 'Turn off'}
          </button>
        </div>
      )}
      {testResult && (
        <p className={`mt-3 text-[14px] leading-[1.5] ${testResult === 'sent' ? 'text-pn-positive' : 'text-pn-muted'}`} role="status">
          {testText(testResult, tr)}
        </p>
      )}
      {(canEnable || state === 'on') && (
        <p className="mt-4 max-w-[62ch] text-[13px] leading-[1.45] text-pn-muted">
          {tr
            ? 'Kilit ekranında müşterinin adı yazmaz; yıldız ve yorumun ilk satırı görünür.'
            : 'The lock screen never shows the customer’s name, only the stars and the first line of the comment.'}
        </p>
      )}
    </section>
  );
}

/**
 * Home-page nudge: shown only when this browser can turn notifications on
 * (or is an iPhone that first needs the home-screen app) and the owner did
 * not dismiss it. Renders nothing during the check, so the server HTML and
 * the first client render match.
 */
export function PanelPushPrompt({ locale, className = '' }: { locale: Locale; className?: string }) {
  const tr = locale === 'tr';
  const { state, enable } = usePanelPush(locale);
  const [dismissed, setDismissed] = useState(true);

  useEffect(() => {
    try {
      setDismissed(window.localStorage.getItem(PROMPT_DISMISS_KEY) === '1');
    } catch {
      setDismissed(false);
    }
  }, []);

  const dismiss = () => {
    setDismissed(true);
    try {
      window.localStorage.setItem(PROMPT_DISMISS_KEY, '1');
    } catch {
      /* storage blocked */
    }
  };

  const visible = !dismissed && (state === 'off' || state === 'busy' || state === 'error' || state === 'ios_install');
  if (!visible) return null;

  return (
    <section
      className={`bz-card relative p-5 sm:p-6 ${className}`}
      aria-label={tr ? 'Bildirimleri aç' : 'Turn on notifications'}
    >
      <button
        type="button"
        onClick={dismiss}
        aria-label={tr ? 'Kapat' : 'Dismiss'}
        className="pn-quiet-btn absolute right-2 top-2"
      >
        <X size={18} aria-hidden="true" />
      </button>
      <h2 className="pn-card-title pr-10 text-pn-ink">{tr ? 'Düşük puanı anında görün' : 'See low ratings right away'}</h2>
      <p
        className={`mt-1 max-w-[62ch] pr-6 text-[14px] leading-[1.5] ${state === 'error' ? 'text-pn-negative' : 'text-pn-muted'}`}
        aria-live="polite"
      >
        {state === 'ios_install' || state === 'error'
          ? stateText(state, tr)
          : tr
            ? '1–3 yıldız gelince bu cihaza bildirim gönderelim; müşteri masadayken düzeltirsiniz.'
            : 'We notify this device when 1–3 stars arrive, while you can still fix it at the table.'}
      </p>
      {state !== 'ios_install' && (
        <div className="mt-5 flex flex-wrap gap-2">
          <button
            type="button"
            onClick={async () => {
              if (await enable()) dismiss();
            }}
            disabled={state === 'busy'}
            aria-busy={state === 'busy' || undefined}
            className="bz-btn-primary"
          >
            {tr ? 'Bildirimleri aç' : 'Turn on notifications'}
          </button>
          <button type="button" onClick={dismiss} className="bz-btn">
            {tr ? 'Şimdi değil' : 'Not now'}
          </button>
        </div>
      )}
    </section>
  );
}
