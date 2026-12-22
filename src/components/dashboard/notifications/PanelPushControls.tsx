'use client';

import { useEffect, useState } from 'react';
import { Bell, BellOff, BellRing, Loader2, Share, X } from 'lucide-react';
import { usePanelPush, type PanelPushState, type PanelPushTestResult } from './usePanelPush';

type Locale = 'tr' | 'en';

const PROMPT_DISMISS_KEY = 'buaze:panel-push-prompt';

function stateText(state: PanelPushState, tr: boolean): string {
  switch (state) {
    case 'on':
      return tr
        ? 'Bu cihazda açık. 1-3 yıldız bir puan ya da yeni düşük puanlı bir Google yorumu gelince bildirim gelir.'
        : 'On for this device. You get a notification for every 1-3 star rating and every new low Google review.';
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
      return tr ? 'Bildirimler açılamadı. Tekrar deneyin.' : 'Could not turn notifications on. Please try again.';
    default:
      return tr
        ? 'Düşük puan geldiğinde telefonunuza ya da bilgisayarınıza anında bildirim gelsin; e-postayı beklemeyin. Her cihazda ayrı açılır.'
        : 'Get an instant notification on your phone or computer when a low rating arrives; no waiting for e-mail. Turned on per device.';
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
      <div className="flex items-start gap-3">
        <span className="pn-row-icon shrink-0" aria-hidden="true">
          {state === 'denied' ? <BellOff size={18} /> : state === 'on' ? <BellRing size={18} /> : <Bell size={18} />}
        </span>
        <div className="min-w-0 flex-1" aria-live="polite">
          <h3 id="panel-push-title" className="text-[15px] font-medium text-pn-ink">
            {tr ? 'Telefon ve tarayıcı bildirimleri' : 'Phone and browser notifications'}
          </h3>
          <p className={`mt-1 text-[13px] leading-[1.55] ${state === 'error' ? 'text-[#D92D20]' : 'text-[#525252]'}`}>
            {state === 'checking' ? (tr ? 'Kontrol ediliyor' : 'Checking') : stateText(state, tr)}
          </p>

          <div className="mt-3 flex flex-wrap items-center gap-2">
            {canEnable && (
              <button
                type="button"
                onClick={() => void enable()}
                disabled={busy}
                className="bz-btn-primary inline-flex min-h-[44px] items-center gap-1.5 sm:min-h-[36px] disabled:opacity-60"
              >
                {state === 'busy' ? <Loader2 size={14} className="animate-spin" /> : <Bell size={14} aria-hidden="true" />}
                {tr ? 'Bu cihazda bildirimleri aç' : 'Turn on for this device'}
              </button>
            )}
            {state === 'on' && (
              <>
                <button
                  type="button"
                  onClick={() => void onTest()}
                  disabled={testing}
                  className="bz-btn inline-flex min-h-[44px] items-center gap-1.5 sm:min-h-[36px] disabled:opacity-60"
                >
                  {testing ? <Loader2 size={14} className="animate-spin" /> : <BellRing size={14} aria-hidden="true" />}
                  {tr ? 'Test bildirimi gönder' : 'Send a test'}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setTestResult(null);
                    void disable();
                  }}
                  className="bz-btn inline-flex min-h-[44px] items-center gap-1.5 sm:min-h-[36px]"
                >
                  <BellOff size={14} aria-hidden="true" />
                  {tr ? 'Bu cihazda kapat' : 'Turn off for this device'}
                </button>
              </>
            )}
          </div>
          {testResult && (
            <p className={`mt-2 text-[12.5px] ${testResult === 'sent' ? 'text-[#23863A]' : 'text-[#737373]'}`} role="status">
              {testText(testResult, tr)}
            </p>
          )}
          <p className="mt-3 text-[12px] leading-[1.55] text-[#9A9A9A]">
            {tr
              ? 'Kilit ekranında müşterinin adı gösterilmez; yalnız yıldız ve yorumun ilk satırı görünür. E-posta uyarısı bu ayardan bağımsızdır.'
              : 'The customer’s name is never shown on the lock screen; only the stars and the first line of the comment. E-mail alerts are separate.'}
          </p>
        </div>
      </div>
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
        className="bz-btn-icon absolute right-3 top-3 inline-flex h-10 w-10 items-center justify-center"
      >
        <X size={16} aria-hidden="true" />
      </button>
      <div className="flex items-start gap-3 pr-10">
        <span className="pn-row-icon shrink-0" aria-hidden="true">
          <BellRing size={18} />
        </span>
        <div className="min-w-0">
          <h2 className="text-[16px] font-medium text-pn-ink">
            {tr ? 'Düşük puanı anında görün' : 'See low ratings instantly'}
          </h2>
          <p className="mt-1 text-[13px] leading-[1.55] text-[#525252]" aria-live="polite">
            {state === 'ios_install'
              ? stateText('ios_install', tr)
              : state === 'error'
                ? stateText('error', tr)
                : tr
                  ? 'Müşteri 1-3 yıldız verdiğinde telefonunuza bildirim gelsin; masadayken düzeltebilirsiniz.'
                  : 'Get a notification when a customer gives 1-3 stars, while you can still fix it at the table.'}
          </p>
        </div>
      </div>
      {state !== 'ios_install' ? (
        <div className="mt-4 flex flex-wrap gap-2">
          <button
            type="button"
            onClick={async () => {
              if (await enable()) dismiss();
            }}
            disabled={state === 'busy'}
            className="bz-btn-primary inline-flex min-h-[44px] items-center gap-1.5 sm:min-h-[36px] disabled:opacity-60"
          >
            {state === 'busy' ? <Loader2 size={14} className="animate-spin" /> : <Bell size={14} aria-hidden="true" />}
            {tr ? 'Bildirimleri aç' : 'Turn on notifications'}
          </button>
          <button type="button" onClick={dismiss} className="bz-btn inline-flex min-h-[44px] items-center sm:min-h-[36px]">
            {tr ? 'Şimdi değil' : 'Not now'}
          </button>
        </div>
      ) : (
        <p className="mt-3 inline-flex items-center gap-1.5 text-[12.5px] text-[#737373]">
          <Share size={13} aria-hidden="true" />
          {tr ? 'Önce Paylaş, sonra Ana Ekrana Ekle' : 'Share, then Add to Home Screen'}
        </p>
      )}
    </section>
  );
}
