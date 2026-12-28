import type { CSSProperties, ReactNode } from 'react';
import {
  AlertTriangle,
  Camera,
  Check,
  Gift,
  Hash,
  Lightbulb,
  Link2,
  ListChecks,
  MapPin,
  Search,
  Sparkles,
  Star,
  Type,
} from 'lucide-react';
import { FakeQr } from './FakeQr';
import PlatformLogo from '@/components/marketing/PlatformLogo';
import { REVIEW_PLATFORMS } from '@/components/marketing/commercial/review-platforms';

/**
 * The scenes behind blog figures and page scenes (styles in scenes.css). Plain markup, CSS
 * animation only; generic sample data, no real names or statistics. Each one
 * mirrors a real Buaze screen closely enough to be honest. Hidden from
 * screen readers by FigureFrame (the caption says what is shown).
 */

type SceneProps = { tr: boolean };

/** Generic sample businesses, so a sector page shows its own kind of place. */
export type SceneSample = 'cafe' | 'hotel' | 'clinic' | 'salon' | 'shop';

interface SampleCopy {
  name: string;
  initial: string;
  place: string;
  ask: string;
  complaint: [string, string];
  reward: string;
}

const SAMPLES: Record<SceneSample, { tr: SampleCopy; en: SampleCopy }> = {
  cafe: {
    tr: {
      name: 'Örnek Kafe',
      initial: 'Ö',
      place: 'Masa A4',
      ask: 'Bugünkü deneyiminizi puanlar mısınız?',
      complaint: ['Siparişimiz biraz geç geldi,', 'çorba da ılıktı.'],
      reward: '10 damgada ücretsiz kahve',
    },
    en: {
      name: 'Sample Café',
      initial: 'S',
      place: 'Table A4',
      ask: 'How was your visit today?',
      complaint: ['Our order came a bit late,', 'and the soup was lukewarm.'],
      reward: 'Free coffee at 10 stamps',
    },
  },
  hotel: {
    tr: {
      name: 'Örnek Otel',
      initial: 'Ö',
      place: 'Oda 204',
      ask: 'Konaklamanızı puanlar mısınız?',
      complaint: ['Odamız geç hazırlandı,', 'klima da gürültülüydü.'],
      reward: '10 konaklamada 1 gece hediye',
    },
    en: {
      name: 'Sample Hotel',
      initial: 'S',
      place: 'Room 204',
      ask: 'How was your stay with us?',
      complaint: ['Our room was ready late,', 'and the air conditioning was noisy.'],
      reward: 'A free night at 10 stays',
    },
  },
  clinic: {
    tr: {
      name: 'Örnek Klinik',
      initial: 'Ö',
      place: 'Bekleme salonu',
      ask: 'Bugünkü ziyaretinizi puanlar mısınız?',
      complaint: ['Randevu saatinden 30 dakika', 'sonra içeri alındık.'],
      reward: '10 damgada ücretsiz kontrol',
    },
    en: {
      name: 'Sample Clinic',
      initial: 'S',
      place: 'Waiting room',
      ask: 'How was your visit today?',
      complaint: ['We were seen 30 minutes', 'after our appointment time.'],
      reward: 'A free check-up at 10 stamps',
    },
  },
  salon: {
    tr: {
      name: 'Örnek Kuaför',
      initial: 'Ö',
      place: 'Koltuk 2',
      ask: 'Bugünkü hizmetimizi puanlar mısınız?',
      complaint: ['Randevumuz biraz gecikti,', 'bekleme alanı da kalabalıktı.'],
      reward: '10 damgada ücretsiz saç bakımı',
    },
    en: {
      name: 'Sample Salon',
      initial: 'S',
      place: 'Chair 2',
      ask: 'How was your appointment today?',
      complaint: ['Our appointment started late,', 'and the waiting area was crowded.'],
      reward: 'A free hair treatment at 10 stamps',
    },
  },
  shop: {
    tr: {
      name: 'Örnek Mağaza',
      initial: 'Ö',
      place: 'Kasa',
      ask: 'Alışverişinizi puanlar mısınız?',
      complaint: ['Aradığım beden yoktu,', 'kasada sıra da uzundu.'],
      reward: '10 damgada %20 indirim',
    },
    en: {
      name: 'Sample Store',
      initial: 'S',
      place: 'Checkout',
      ask: 'How was your shopping today?',
      complaint: ['My size was out of stock,', 'and the checkout queue was long.'],
      reward: '20% off at 10 stamps',
    },
  },
};

export function sampleCopy(sample: SceneSample | undefined, tr: boolean): SampleCopy {
  const entry = SAMPLES[sample ?? 'cafe'];
  return tr ? entry.tr : entry.en;
}

const vars = (v: Record<string, string | number>) => v as CSSProperties;

function Phone({ children, className = '' }: { children: ReactNode; className?: string }) {
  return (
    <div className={`bf-phone ${className}`}>
      <div className="bf-phone__screen">
        <span className="bf-phone__notch" />
        {children}
      </div>
    </div>
  );
}

function StarRow({ fillClass = '' }: { fillClass?: string }) {
  const row = (
    <span className="bf-stars__row">
      {Array.from({ length: 5 }, (_, i) => (
        <Star key={i} size={26} strokeWidth={0} fill="currentColor" />
      ))}
    </span>
  );
  return (
    <span className="bf-stars">
      {row}
      <span className={`bf-stars__fill ${fillClass}`}>{row}</span>
    </span>
  );
}

/* ─── 1 · QR flow ───────────────────────────────────────────────────────── */

export function QrFlowScene({ tr, sample }: SceneProps & { sample?: SceneSample }) {
  const biz = sampleCopy(sample, tr);
  return (
    <>
      <div className="bf-qf__tent bf-narrow-hide">
        <div className="bf-qf__tent-qr">
          <FakeQr size={110} />
          <span className="bf-qf__laser bf-a" />
        </div>
        <p className="bf-qf__tent-label">{tr ? 'Bizi puanlayın' : 'Rate us'}</p>
      </div>

      <Phone>
        <div className="bf-screen bf-qf__a bf-a">
          <div className="bf-qf__biz">
            <span className="bf-logo">{biz.initial}</span>
            <div>
              <b>{biz.name}</b>
              <span>{biz.place}</span>
            </div>
          </div>
          <p className="bf-qf__ask">{biz.ask}</p>
          <StarRow fillClass="bf-qf__fill bf-a" />
          <div className="bf-qf__scale">
            <span>{tr ? 'Kötü' : 'Poor'}</span>
            <span>{tr ? 'Harika' : 'Great'}</span>
          </div>
          <p className="bf-qf__note">
            {tr
              ? 'Uygulama indirmeden, birkaç saniyede. Yorumunuzu nerede yazacağınıza siz karar verirsiniz.'
              : 'No app, a few seconds. You decide where to write your review.'}
          </p>
        </div>

        <div className="bf-screen bf-qf__b bf-a">
          <span className="bf-qf__check">
            <Check size={30} strokeWidth={3} />
          </span>
          <div className="bf-h4">{tr ? 'Teşekkürler!' : 'Thank you!'}</div>
          <p>{tr ? 'Google yorum sayfanız açılıyor…' : 'Opening the Google review page…'}</p>
          <span className="bf-qf__bar">
            <i />
          </span>
          <span className="bf-qf__dest">
            <PlatformLogo id="google" size={18} rounded={9} />
            Google Maps
          </span>
        </div>

        <div className="bf-screen bf-qf__c bf-a">
          <div className="bf-qf__biz">
            <span className="bf-logo">{biz.initial}</span>
            <div>
              <b>{biz.name}</b>
              <span>{tr ? 'Size özel geri bildirim' : 'Private feedback'}</span>
            </div>
          </div>
          <div className="bf-h4">{tr ? 'Üzgünüz. Ne oldu?' : "We're sorry. What happened?"}</div>
          <div className="bf-qf__field">
            <span className="bf-qf__t1 bf-a">{biz.complaint[0]}</span>
            <span className="bf-qf__t2 bf-a">{biz.complaint[1]}</span>
          </div>
          <div className="bf-qf__input">{tr ? 'E-posta (isteğe bağlı)' : 'Email (optional)'}</div>
          <span className="bf-btn">{tr ? 'Gönder' : 'Send'}</span>
          <p className="bf-qf__public bf-a">
            {tr ? 'Herkese açık yorum yazmak isterseniz: ' : 'Prefer to post publicly? '}
            <b>{tr ? "Google'da yaz →" : 'Write on Google →'}</b>
          </p>
        </div>
      </Phone>

      <div className="bf-qf__paths bf-narrow-hide">
        <p className="bf-qf__threshold">{tr ? 'Eşik 5★, siz seçersiniz' : 'Threshold 5★, you choose'}</p>
        <div className="bf-qf__path bf-qf__path--high bf-a">
          <b>5★</b>
          {tr ? 'Seçtiğiniz platformun yorum sayfası açılır.' : 'The review page of the platform you chose opens.'}
          <span className="bf-qf__logos">
            {REVIEW_PLATFORMS.map((platform) => (
              <span key={platform.key} className={platform.key === 'google' ? 'bf-qf__pick bf-a' : undefined}>
                <PlatformLogo id={platform.logo} size={20} rounded={6} />
              </span>
            ))}
          </span>
        </div>
        <div className="bf-qf__path bf-qf__path--low bf-a">
          <b>1–4★</b>
          {tr
            ? 'Müşteri önce size yazabilir; herkese açık yorum bağlantısı aynı ekranda kalır.'
            : 'The customer can write to you first; the public review link stays on the same screen.'}
        </div>
      </div>
    </>
  );
}

/* ─── 2 · Reply inbox ───────────────────────────────────────────────────── */

export function ReplyInboxScene({ tr }: SceneProps) {
  const items = tr
    ? [
        { r: 2, name: 'Anonim müşteri', text: 'Siparişimiz geç geldi…', tone: 'low' },
        { r: 3, name: 'Misafir', text: 'Masalar daha temiz olabilirdi.', tone: 'mid' },
        { r: 1, name: 'Müşteri', text: 'Rezervasyonumuz bulunamadı.', tone: 'low' },
      ]
    : [
        { r: 2, name: 'Anonymous customer', text: 'Our order came late…', tone: 'low' },
        { r: 3, name: 'Guest', text: 'Tables could have been cleaner.', tone: 'mid' },
        { r: 1, name: 'Customer', text: 'They could not find our booking.', tone: 'low' },
      ];
  return (
    <div className="bf-panel">
      <div className="bf-ri__list bf-narrow-hide">
        <p className="bf-ri__list-title">{tr ? 'Yorumlar' : 'Reviews'}</p>
        {items.map((it, i) => (
          <div key={it.name} className={`bf-ri__item${i === 0 ? ' bf-ri__item--on' : ''}`}>
            <span className={`bf-ri__rate bf-ri__rate--${it.tone}`}>{it.r}★</span>
            <div style={{ minWidth: 0 }}>
              <b>{it.name}</b>
              <p>{it.text}</p>
              {i === 0 ? (
                <span className="bf-ri__status bf-swap">
                  <span className="bf-chip bf-ri__wait bf-a">{tr ? 'Yanıt bekliyor' : 'Awaiting reply'}</span>
                  <span className="bf-chip bf-ri__done bf-a">{tr ? 'Yanıtlandı' : 'Replied'}</span>
                </span>
              ) : null}
            </div>
          </div>
        ))}
      </div>

      <div className="bf-ri__detail">
        <div className="bf-ri__meta">
          <span className="bf-ri__rate bf-ri__rate--low" style={{ width: 34 }}>
            2★
          </span>
          <div>
            <b>{tr ? 'Anonim müşteri' : 'Anonymous customer'}</b>
            <span>{tr ? 'QR geri bildirimi · e-posta bıraktı' : 'QR feedback · left an email'}</span>
          </div>
        </div>
        <p className="bf-ri__comment">
          {tr
            ? 'Yemekler lezzetliydi ama siparişimiz 40 dakika gecikti, çorba da ılıktı.'
            : 'The food was tasty, but our order was 40 minutes late and the soup was lukewarm.'}
        </p>
        <div className="bf-ri__compose">
          <div className="bf-ri__compose-head">
            <span>{tr ? 'Yanıtınız' : 'Your reply'}</span>
            <span className="bf-btn bf-btn--lime bf-ri__ai bf-a">
              <Sparkles size={13} />
              {tr ? 'AI taslağı' : 'AI draft'}
            </span>
          </div>
          <div className="bf-ri__draft">
            <span className="bf-ri__l1 bf-a">{tr ? 'Merhaba, yaşadığınız gecikme için özür dileriz.' : 'Hello, we are sorry about the delay.'}</span>
            <span className="bf-ri__l2 bf-a">{tr ? 'Mutfak sıramızı bu hafta yeniden düzenledik.' : 'We have reorganised our kitchen queue this week.'}</span>
            <span className="bf-ri__l3 bf-a">{tr ? 'Bir dahaki ziyaretinizde sizi ağırlamak isteriz.' : 'We would love to welcome you again.'}</span>
            <span className="bf-ri__shimmer bf-a" aria-hidden="true">
              <i />
              <i />
              <i />
            </span>
          </div>
          <div className="bf-ri__foot">
            <span className="bf-ri__consent">
              <span className="bf-ri__box">
                <span className="bf-ri__tick bf-a">
                  <Check size={11} strokeWidth={3.2} />
                </span>
              </span>
              {tr ? 'İçeriğin sorumluluğu bende' : 'I am responsible for this reply'}
            </span>
            <span className="bf-btn bf-ri__send bf-a">{tr ? 'E-postayla gönder' : 'Send by email'}</span>
          </div>
        </div>
        <p className="bf-ri__hint">
          {tr ? 'Taslak yalnız siz isteyince yazılır, siz göndermeden gitmez.' : 'Drafts are written only when you ask, and never sent without you.'}
        </p>
        <span className="bf-ri__toast bf-a">
          <i>
            <Check size={12} strokeWidth={3} />
          </i>
          {tr ? 'Müşteriye e-postayla gönderildi' : 'Emailed to the customer'}
        </span>
      </div>
    </div>
  );
}

/* ─── 3 · Google profile ────────────────────────────────────────────────── */

export function GoogleProfileScene({ tr }: SceneProps) {
  const checks = tr
    ? [
        { label: 'Telefon', ok: true },
        { label: 'Web sitesi', ok: true },
        { label: 'Çalışma saatleri', ok: true },
        { label: 'Fotoğraflar', ok: false, note: '4+ önerilir' },
        { label: 'İşletme durumu', ok: true },
        { label: 'Kategori', ok: true },
      ]
    : [
        { label: 'Phone', ok: true },
        { label: 'Website', ok: true },
        { label: 'Opening hours', ok: true },
        { label: 'Photos', ok: false, note: '4+ suggested' },
        { label: 'Business status', ok: true },
        { label: 'Category', ok: true },
      ];
  return (
    <div className="bf-panel">
      <div className="bf-panel__head">
        <span className="bf-panel__title bf-gp__title">
          <PlatformLogo id="google" size={22} rounded={6} />
          {tr ? 'Google profiliniz' : 'Your Google profile'}
        </span>
        <span className="bf-chip">{tr ? 'Google girişi gerekmez' : 'No Google sign-in needed'}</span>
      </div>
      <div className="bf-gp__search">
        <Search size={15} />
        <span className="bf-gp__typed bf-a">{tr ? 'Örnek Kafe' : 'Sample Café'}</span>
        <span className="bf-gp__caret" />
        <div className="bf-gp__drop bf-a">
          <div className="bf-gp__opt bf-a">
            <MapPin size={14} />
            <b>{tr ? 'Örnek Kafe' : 'Sample Café'}</b>
            <span>{tr ? '· Kafe · Moda' : '· Café · High St'}</span>
          </div>
        </div>
      </div>

      <div className="bf-gp__card bf-a">
        <div className="bf-gp__top">
          <div>
            <b>{tr ? 'Örnek Kafe' : 'Sample Café'}</b>
            <small>{tr ? 'Kafe · Google Maps' : 'Café · Google Maps'}</small>
          </div>
          <div className="bf-gp__score">
            4,6
            <span>{tr ? '128 yorum' : '128 reviews'}</span>
          </div>
        </div>
        <div className="bf-gp__list">
          {checks.map((c, i) => (
            <div key={c.label} className="bf-gp__row bf-a" style={vars({ '--i': i })}>
              <span className={`bf-gp__dot ${c.ok ? 'bf-gp__dot--ok' : 'bf-gp__dot--warn'}`}>
                <span className="bf-a" style={vars({ '--i': i })}>
                  {c.ok ? <Check size={11} strokeWidth={3.2} /> : <AlertTriangle size={10} strokeWidth={2.6} />}
                </span>
              </span>
              {c.label}
              {c.note ? <em>{c.note}</em> : null}
            </div>
          ))}
        </div>
        <div className="bf-gp__foot">
          <span className="bf-chip bf-chip--lime bf-gp__link bf-a">
            <Link2 size={12} />
            {tr ? 'Yorum bağlantısı hazır' : 'Review link ready'}
          </span>
          <span className="bf-gp__attr">{tr ? 'Veri: Google Maps' : 'Data: Google Maps'}</span>
        </div>
      </div>
    </div>
  );
}

/* ─── 4 · Platform links ────────────────────────────────────────────────── */

export function PlatformLinksScene({ tr }: SceneProps) {
  const rows = [
    { logo: 'google', name: 'Google', url: 'search.google.com/local/writereview…', ok: true },
    { logo: 'yemeksepeti', name: 'Yemeksepeti', url: 'yemeksepeti.com/restaurant/…', ok: true },
    { logo: 'getir-yemek', name: 'Getir', url: 'getir.com/yemek/restoran/…', ok: true },
    { logo: 'trendyol-go', name: 'Uber Eats Trendyol Go', url: 'tgoyemek.com/restoran/…', ok: true },
    { logo: 'tripadvisor', name: 'Tripadvisor', url: 'tripadvisor.com.tr', ok: false },
  ] as const;
  const shown = new Set<string>(rows.map((r) => r.logo));
  const more = REVIEW_PLATFORMS.filter((p) => !shown.has(p.logo));
  return (
    <div className="bf-panel">
      <div className="bf-panel__head">
        <span className="bf-panel__title">{tr ? 'Platform bağlantıları' : 'Platform links'}</span>
        <span className="bf-btn bf-pl__check bf-a">{tr ? 'Tümünü kontrol et' : 'Check all'}</span>
      </div>
      {rows.map((r, i) => (
        <div key={r.name} className="bf-pl__row">
          <span className="bf-pl__logo">
            <PlatformLogo id={r.logo} size={30} rounded={9} />
          </span>
          <span className="bf-pl__name">
            <b>{r.name}</b>
            <span>{r.url}</span>
          </span>
          <span className="bf-pl__state bf-swap">
            <span className="bf-pl__spin bf-a" style={vars({ '--i': i })}>
              <i />
              {tr ? 'Kontrol' : 'Checking'}
            </span>
            <span className={`bf-pl__res ${r.ok ? 'bf-pl__res--ok' : 'bf-pl__res--warn'} bf-a`} style={vars({ '--i': i })}>
              {r.ok ? <Check size={12} strokeWidth={3} /> : <AlertTriangle size={12} strokeWidth={2.6} />}
              {r.ok ? (tr ? 'Çalışıyor' : 'Working') : tr ? 'Ana sayfa' : 'Home page'}
            </span>
          </span>
        </div>
      ))}
      <div className="bf-pl__more">
        <span className="bf-pl__stack">
          {more.map((p, i) => (
            <span key={p.key} className="bf-a" style={vars({ '--i': i })}>
              <PlatformLogo id={p.logo} size={24} rounded={7} />
            </span>
          ))}
        </span>
        <span>
          <b>{tr ? `+${more.length} platform daha` : `+${more.length} more platforms`}</b>
          {more.map((p) => p.name).join(', ')}
        </span>
      </div>
      <p className="bf-pl__fix bf-a">
        {tr
          ? 'Tripadvisor bağlantısı ana sayfaya gidiyor. İşletmenizin yorum sayfasının linkini ekleyin.'
          : 'The Tripadvisor link goes to the home page. Add the link to your listing’s review page.'}
      </p>
      <p className="bf-pl__note">
        {tr
          ? 'Bağlantılar her gün kontrol edilir. Çalışmayan bir bağlantı varsa müşteri sıradaki platforma gönderilir.'
          : 'Links are checked every day. If one stops working, customers are sent to the next platform.'}
      </p>
    </div>
  );
}

/* ─── 5 · Loyalty card ──────────────────────────────────────────────────── */

export function LoyaltyScene({ tr, sample }: SceneProps & { sample?: SceneSample }) {
  const biz = sampleCopy(sample, tr);
  return (
    <>
      <div className="bf-narrow-hide">
        <p className="bf-lc__label">{tr ? 'Kasada, sizin telefonunuz' : 'At the till, your phone'}</p>
        <Phone>
          <div className="bf-screen bf-lc__cam">
            <p className="bf-lc__cam-title">{tr ? 'Kartı okutun' : 'Scan the card'}</p>
            <div className="bf-lc__finder">
              <div className="bf-lc__qr">
                <FakeQr size={110} />
              </div>
              <span className="bf-lc__corner bf-lc__corner--tl bf-a" />
              <span className="bf-lc__corner bf-lc__corner--tr bf-a" />
              <span className="bf-lc__corner bf-lc__corner--bl bf-a" />
              <span className="bf-lc__corner bf-lc__corner--br bf-a" />
              <span className="bf-lc__scan bf-a" />
              <span className="bf-lc__flash bf-a" />
            </div>
            <div className="bf-lc__sheet bf-a">
              <b>{tr ? 'Kart okundu' : 'Card found'}</b>
              <span>{tr ? 'Üye · 6 / 10 damga' : 'Member · 6 / 10 stamps'}</span>
              <span className="bf-btn bf-btn--lime bf-a">{tr ? '+1 damga' : '+1 stamp'}</span>
            </div>
          </div>
        </Phone>
      </div>

      <div>
        <p className="bf-lc__label">{tr ? 'Müşterinin telefonu' : "Customer's phone"}</p>
        <Phone>
          <div className="bf-screen bf-lc__card-screen">
            <div className="bf-qf__biz">
              <span className="bf-logo">{biz.initial}</span>
              <div>
                <b>{biz.name}</b>
                <span>{tr ? 'Sadakat kartı' : 'Loyalty card'}</span>
              </div>
            </div>
            <div className="bf-lc__card bf-a">
              <div className="bf-lc__card-head">
                <span>{tr ? 'Damga kartı' : 'Stamp card'}</span>
                <b>{tr ? 'Kod 4K7Q2M' : 'Code 4K7Q2M'}</b>
              </div>
              <div className="bf-lc__grid">
                {Array.from({ length: 10 }, (_, i) => (
                  <span
                    key={i}
                    className={`bf-lc__slot${i < 6 ? ' bf-lc__slot--on' : i === 6 ? ' bf-lc__slot--new' : ''}`}
                  />
                ))}
              </div>
              <div className="bf-lc__count">
                <span>{tr ? 'Damga' : 'Stamps'}</span>
                <span className="bf-swap">
                  <b className="bf-lc__n6 bf-a">6 / 10</b>
                  <b className="bf-lc__n7 bf-a">7 / 10</b>
                </span>
              </div>
            </div>
            <div className="bf-lc__reward">
              <b>{biz.reward}</b>
              <span className="bf-swap">
                <span className="bf-lc__n6 bf-a">{tr ? '4 damga kaldı' : '4 stamps to go'}</span>
                <span className="bf-lc__n7 bf-a">{tr ? '3 damga kaldı' : '3 stamps to go'}</span>
              </span>
              <span className="bf-lc__bar">
                <i />
              </span>
            </div>
          </div>
          <div className="bf-lc__toast bf-a">
            <Gift size={15} />
            {tr ? '+1 damga eklendi' : '+1 stamp added'}
          </div>
        </Phone>
      </div>
    </>
  );
}

/* ─── 6 · QR menu ───────────────────────────────────────────────────────── */

export function QrMenuScene({ tr }: SceneProps) {
  const sections = tr
    ? [
        { title: 'Kahvaltı', items: [['Menemen', '180 ₺', ['Vejetaryen', 'Yumurta']], ['Serpme kahvaltı', '420 ₺', ['Gluten', 'Süt']]] },
        { title: 'Ana yemek', items: [['Izgara köfte', '320 ₺', ['Gluten']], ['Mantar sote', '240 ₺', ['Vejetaryen', 'Süt']]] },
        { title: 'Tatlı', items: [['Sütlaç', '140 ₺', ['Süt']], ['Fıstıklı baklava', '210 ₺', ['Gluten', 'Kuruyemiş']]] },
        { title: 'İçecek', items: [['Ev yapımı limonata', '95 ₺', ['Vegan']], ['Türk kahvesi', '85 ₺', ['Vegan']]] },
      ]
    : [
        { title: 'Breakfast', items: [['Shakshuka', '£9', ['Vegetarian', 'Egg']], ['Full breakfast', '£14', ['Gluten', 'Dairy']]] },
        { title: 'Mains', items: [['Grilled meatballs', '£13', ['Gluten']], ['Mushroom sauté', '£11', ['Vegetarian', 'Dairy']]] },
        { title: 'Desserts', items: [['Rice pudding', '£6', ['Dairy']], ['Pistachio baklava', '£8', ['Gluten', 'Nuts']]] },
        { title: 'Drinks', items: [['Homemade lemonade', '£4', ['Vegan']], ['Turkish coffee', '£3', ['Vegan']]] },
      ];
  const veg = tr ? 'Vejetaryen' : 'Vegetarian';
  const chips = tr ? ['Kahvaltı', 'Ana yemek', 'Tatlı', 'İçecek'] : ['Breakfast', 'Mains', 'Desserts', 'Drinks'];
  return (
    <>
      <Phone>
        <div className="bf-screen bf-qm__screen">
          <div className="bf-qm__cover">
            <b>{tr ? 'Örnek Kafe' : 'Sample Café'}</b>
            <span>{tr ? 'Her gün 08:00–23:00' : 'Open daily 8am–11pm'}</span>
          </div>
          <div className="bf-qm__nav">
            {chips.map((c, i) => (
              <span key={c} className={`bf-qm__chip${i < 3 ? ` bf-qm__chip--${i + 1} bf-a` : ''}`}>
                {c}
              </span>
            ))}
          </div>
          <div className="bf-qm__viewport">
            <div className="bf-qm__list bf-a">
              {sections.map((s) => (
                <div key={s.title} className="bf-qm__sec">
                  <div className="bf-h5">{s.title}</div>
                  {s.items.map(([name, price, tags], j) => (
                    <div key={name as string} className="bf-qm__item">
                      <b>{name as string}</b>
                      <em>{price as string}</em>
                      <span className="bf-qm__tags">
                        {(tags as string[]).map((t) => (
                          <span key={t} className={t === veg ? 'bf-qm__veg' : undefined}>
                            {t}
                          </span>
                        ))}
                      </span>
                      {s === sections[2] && j === 0 ? (
                        <span className="bf-qm__soldout bf-a">
                          <span>{tr ? 'Tükendi' : 'Sold out'}</span>
                        </span>
                      ) : null}
                    </div>
                  ))}
                </div>
              ))}
            </div>
          </div>
        </div>
      </Phone>

      <div className="bf-panel bf-narrow-hide">
        <div className="bf-panel__head">
          <span className="bf-panel__title">{tr ? 'Servis görünümü' : 'Service view'}</span>
          <span className="bf-chip bf-chip--dark">{tr ? '● Canlı' : '● Live'}</span>
        </div>
        {(tr ? ['Menemen', 'Izgara köfte', 'Sütlaç'] : ['Shakshuka', 'Grilled meatballs', 'Rice pudding']).map((n, i) => (
          <div key={n} className={`bf-qm__srow${i === 2 ? ' bf-qm__ring bf-a' : ''}`}>
            <div>
              {n}
              {i === 2 ? (
                <span className="bf-swap">
                  <span className="bf-qm__on bf-a">{tr ? 'Satışta' : 'On sale'}</span>
                  <span className="bf-qm__off bf-a">{tr ? 'Tükendi' : 'Sold out'}</span>
                </span>
              ) : (
                <span>{tr ? 'Satışta' : 'On sale'}</span>
              )}
            </div>
            <span className={`bf-switch${i === 2 ? ' bf-switch--flip bf-a' : ''}`} />
          </div>
        ))}
        <p className="bf-pl__note">
          {tr ? 'Tek dokunuş; menüde hemen “Tükendi” görünür.' : 'One tap; the menu shows “Sold out” at once.'}
        </p>
      </div>
    </>
  );
}

/* ─── 7 · Menu analytics ────────────────────────────────────────────────── */

export function MenuAnalyticsScene({ tr }: SceneProps) {
  const rows = tr
    ? [
        ['Serpme kahvaltı', 92, 18, true],
        ['Menemen', 70, 46, false],
        ['Izgara köfte', 58, 38, false],
        ['Sütlaç', 40, 26, false],
        ['Limonata', 30, 14, false],
      ]
    : [
        ['Full breakfast', 92, 18, true],
        ['Shakshuka', 70, 46, false],
        ['Grilled meatballs', 58, 38, false],
        ['Rice pudding', 40, 26, false],
        ['Lemonade', 30, 14, false],
      ];
  return (
    <div className="bf-panel">
      <div className="bf-panel__head">
        <span className="bf-panel__title">{tr ? 'Menü analitiği' : 'Menu analytics'}</span>
        <span className="bf-chip">{tr ? 'Son 30 gün' : 'Last 30 days'}</span>
      </div>
      <div className="bf-ma__legend">
        <span>
          <i style={{ background: '#dff58f' }} />
          {tr ? 'Görüntülenme' : 'Views'}
        </span>
        <span>
          <i style={{ background: '#0a0a0a' }} />
          {tr ? 'Açılma' : 'Opens'}
        </span>
      </div>
      {rows.map(([name, views, clicks, hot], i) => (
        <div key={name as string} className={`bf-ma__row${hot ? ' bf-ma__row--hot bf-a' : ''}`}>
          <b>{name as string}</b>
          <div className="bf-ma__bars">
            <span className="bf-ma__bar bf-ma__views">
              <i style={vars({ width: `${views}%`, '--i': i })} />
            </span>
            <span className="bf-ma__bar bf-ma__clicks">
              <i style={vars({ width: `${clicks}%`, '--i': i })} />
            </span>
          </div>
        </div>
      ))}
      <div className="bf-ma__tip bf-a">
        <Lightbulb size={15} />
        <span>
          {tr
            ? 'Serpme kahvaltı çok görüntüleniyor ama az açılıyor. Fotoğrafını ve açıklamasını yenilemeyi deneyin.'
            : 'Full breakfast gets many views but few opens. Try a new photo and description.'}
        </span>
      </div>
    </div>
  );
}

/* ─── 8 · Survey ────────────────────────────────────────────────────────── */

export function SurveyScene({ tr }: SceneProps) {
  const types = tr
    ? [
        { icon: <Star size={14} />, label: 'Yıldız (1–5)' },
        { icon: <Hash size={14} />, label: 'Tavsiye (0–10)' },
        { icon: <ListChecks size={14} />, label: 'Çoktan seçmeli' },
        { icon: <Type size={14} />, label: 'Kısa / uzun metin' },
      ]
    : [
        { icon: <Star size={14} />, label: 'Stars (1–5)' },
        { icon: <Hash size={14} />, label: 'Recommend (0–10)' },
        { icon: <ListChecks size={14} />, label: 'Multiple choice' },
        { icon: <Type size={14} />, label: 'Short / long text' },
      ];
  const next = tr ? 'Devam' : 'Next';
  return (
    <>
      <Phone>
        <div className="bf-screen bf-sv__screen">
          <div className="bf-sv__top">
            <span className="bf-sv__progress">
              <i />
            </span>
          </div>
          <div className="bf-sv__stack">
            <div className="bf-sv__q bf-a" style={vars({ '--i': 0 })}>
              <span className="bf-sv__num">1 / 4</span>
              <div className="bf-h4">{tr ? 'Yemeğin lezzetini nasıl değerlendirirsiniz?' : 'How would you rate the taste of your meal?'}</div>
              <StarRow fillClass="bf-sv__fill bf-a" />
              <span className="bf-btn">{next}</span>
            </div>
            <div className="bf-sv__q bf-a" style={vars({ '--i': 1 })}>
              <span className="bf-sv__num">2 / 4</span>
              <div className="bf-h4">{tr ? 'Bizi bir arkadaşınıza önerme olasılığınız nedir?' : 'How likely are you to recommend us to a friend?'}</div>
              <div className="bf-sv__nps">
                {Array.from({ length: 11 }, (_, n) => (
                  <span key={n} className={n === 9 ? 'bf-sv__pick bf-a' : undefined}>
                    {n}
                  </span>
                ))}
              </div>
              <div className="bf-sv__ends">
                <span>{tr ? 'Hiç' : 'Not at all'}</span>
                <span>{tr ? 'Kesinlikle' : 'Definitely'}</span>
              </div>
              <span className="bf-btn">{next}</span>
            </div>
            <div className="bf-sv__q bf-a" style={vars({ '--i': 2 })}>
              <span className="bf-sv__num">3 / 4</span>
              <div className="bf-h4">{tr ? 'Hangi öğün için geldiniz?' : 'Which meal did you come for?'}</div>
              {(tr ? ['Kahvaltı', 'Öğle yemeği', 'Akşam yemeği'] : ['Breakfast', 'Lunch', 'Dinner']).map((o, j) => (
                <span key={o} className={`bf-sv__opt${j === 2 ? ' bf-sv__opt--pick bf-a' : ''}`}>
                  <i />
                  {o}
                </span>
              ))}
              <span className="bf-btn">{next}</span>
            </div>
            <div className="bf-sv__q bf-a" style={vars({ '--i': 3 })}>
              <span className="bf-sv__num">4 / 4</span>
              <div className="bf-h4">{tr ? 'Neyi daha iyi yapabilirdik?' : 'What could we have done better?'}</div>
              <div className="bf-sv__area">
                <span className="bf-sv__w1 bf-a">{tr ? 'Tatlı menüsü biraz daha' : 'The dessert menu could'}</span>
                <span className="bf-sv__w2 bf-a">{tr ? 'çeşitli olabilir.' : 'have more choice.'}</span>
              </div>
              <span className="bf-btn">{tr ? 'Gönder' : 'Send'}</span>
            </div>
            <div className="bf-sv__q bf-sv__thanks bf-a" style={vars({ '--i': 4 })}>
              <span className="bf-qf__check">
                <Check size={30} strokeWidth={3} />
              </span>
              <div className="bf-h4">{tr ? 'Teşekkürler!' : 'Thank you!'}</div>
              <p>{tr ? 'Yanıtlarınız işletmeye iletildi.' : 'Your answers were sent to the business.'}</p>
            </div>
          </div>
        </div>
      </Phone>

      <div className="bf-sv__types bf-narrow-hide">
        {types.map((t, i) => (
          <div key={t.label} className="bf-sv__type bf-a" style={vars({ '--i': i })}>
            <span>{t.icon}</span>
            {t.label}
          </div>
        ))}
      </div>
    </>
  );
}

/* ─── 9 · Recommend score ───────────────────────────────────────────────── */

/** Sample answers to the 0–10 question; 50 in total. */
const NPS_SAMPLE = [1, 0, 1, 1, 1, 1, 2, 4, 8, 13, 18];

export function RecommendScoreScene({ tr }: SceneProps) {
  const max = Math.max(...NPS_SAMPLE);
  return (
    <div className="bf-panel">
      <div className="bf-panel__head">
        <span className="bf-panel__title">{tr ? 'Tavsiye skoru' : 'Recommend score'}</span>
        <span className="bf-chip">{tr ? 'Örnek veri · 50 yanıt' : 'Sample data · 50 answers'}</span>
      </div>
      <div className="bf-rs__chart">
        {NPS_SAMPLE.map((count, score) => (
          <div
            key={score}
            className={`bf-rs__col ${score <= 6 ? 'bf-rs__det' : score <= 8 ? 'bf-rs__pas' : 'bf-rs__pro'}`}
          >
            <i style={vars({ height: `calc((100% - 17px) * ${Math.max(0.04, count / max).toFixed(3)})`, '--i': score })} />
            <span>{score}</span>
          </div>
        ))}
      </div>
      <div className="bf-rs__groups">
        <div className="bf-rs__group bf-rs__group--det bf-a">
          <b>
            <span className="bf-count" style={vars({ '--bf-to': 14 })} />
          </b>
          {tr ? 'Tavsiye etmez (0–6)' : 'Detractors (0–6)'}
        </div>
        <div className="bf-rs__group bf-rs__group--pas bf-a">
          <b>
            <span className="bf-count" style={vars({ '--bf-to': 24 })} />
          </b>
          {tr ? 'Kararsız (7–8)' : 'Passives (7–8)'}
        </div>
        <div className="bf-rs__group bf-rs__group--pro bf-a">
          <b>
            <span className="bf-count" style={vars({ '--bf-to': 62 })} />
          </b>
          {tr ? 'Tavsiye eder (9–10)' : 'Promoters (9–10)'}
        </div>
      </div>
      <div className="bf-rs__result bf-a">
        <div>
          <small>{tr ? 'Tavsiye eden − tavsiye etmeyen' : 'Promoters − detractors'}</small>
          <span className="bf-rs__formula">{tr ? '%62 − %14' : '62% − 14%'}</span>
        </div>
        <span className="bf-rs__score bf-count" style={vars({ '--bf-to': 48 })} />
      </div>
    </div>
  );
}

/* ─── 10 · Audit checklist ──────────────────────────────────────────────── */

export function AuditScene({ tr }: SceneProps) {
  return (
    <>
      <Phone>
        <div className="bf-screen bf-au__screen">
          <div className="bf-au__head">
            <span>{tr ? 'Örnek Kafe · her gün 08:30' : 'Sample Café · daily 8:30'}</span>
            <b>{tr ? 'Açılış kontrolü' : 'Opening checklist'}</b>
            <span className="bf-au__progress">
              <i />
            </span>
          </div>
          <div className="bf-au__q">
            <p>{tr ? '1. Tezgâh ve yüzeyler temiz mi?' : '1. Are counters and surfaces clean?'}</p>
            <div className="bf-au__row">
              <span className="bf-au__opt bf-au__yes bf-a">{tr ? 'Evet' : 'Yes'}</span>
              <span className="bf-au__opt">{tr ? 'Hayır' : 'No'}</span>
            </div>
          </div>
          <div className="bf-au__q">
            <p>{tr ? '2. Buzdolabı sıcaklığı' : '2. Fridge temperature'}</p>
            <div className="bf-au__row">
              <span className="bf-au__opt bf-au__pick bf-a">
                <i />
                0–4 °C
              </span>
              <span className="bf-au__opt">
                <i />
                {tr ? '5 °C ve üstü' : '5 °C or more'}
              </span>
            </div>
          </div>
          <div className="bf-au__q">
            <p>{tr ? '3. Mutfak girişinin fotoğrafı' : '3. Photo of the kitchen entrance'}</p>
            <div className="bf-au__photo bf-swap">
              <span className="bf-au__cam bf-a">
                <Camera size={13} />
                {tr ? 'Fotoğraf ekle' : 'Add a photo'}
              </span>
              <span className="bf-au__shot bf-a">
                <i />
                <Check size={12} strokeWidth={3} />
                {tr ? 'giris.jpg eklendi' : 'entrance.jpg added'}
              </span>
            </div>
          </div>
          <div className="bf-au__q">
            <p>{tr ? '4. Salonun genel düzeni (1–5)' : '4. Overall tidiness of the room (1–5)'}</p>
            <div className="bf-au__scale">
              {[1, 2, 3, 4, 5].map((n) => (
                <span key={n} className={n === 5 ? 'bf-au__five bf-a' : undefined}>
                  {n}
                </span>
              ))}
            </div>
          </div>
          <span className="bf-btn bf-au__send bf-a">{tr ? 'Gönder' : 'Submit'}</span>
        </div>
      </Phone>

      <div className="bf-panel bf-au__result bf-a bf-narrow-hide">
        <div className="bf-panel__head">
          <span className="bf-panel__title">{tr ? 'Denetim sonucu' : 'Audit result'}</span>
          <span className="bf-chip bf-chip--lime bf-au__pass bf-a">
            <Check size={12} strokeWidth={3} />
            {tr ? 'Geçti' : 'Passed'}
          </span>
        </div>
        <div className="bf-au__score">
          <svg viewBox="0 0 80 80" width="92" height="92" aria-hidden="true">
            <circle cx="40" cy="40" r="34" className="bf-au__track" />
            <circle cx="40" cy="40" r="34" className="bf-au__ring bf-a" />
          </svg>
          <b className="bf-au__pct">
            <span className="bf-count" style={vars({ '--bf-to': 100 })} />
          </b>
        </div>
        <ul className="bf-au__facts">
          <li>{tr ? 'Puanlama: yüzde · geçme puanı %80' : 'Scoring: percentage · pass mark 80%'}</li>
          <li>{tr ? '4 / 4 madde tamamlandı' : '4 / 4 items completed'}</li>
          <li>{tr ? '1 fotoğraf eklendi' : '1 photo attached'}</li>
          <li>{tr ? 'Giriş yapmadan, paylaşılan bağlantıdan dolduruldu' : 'Filled in from a shared link, no sign-in'}</li>
        </ul>
      </div>
    </>
  );
}

/* ─── 11 · Rating analytics ─────────────────────────────────────────────── */

/** [redirects, private feedback] per day — sample data. */
const VOLUME_SAMPLE: Array<[number, number]> = [
  [3, 1], [4, 1], [2, 0], [5, 2], [6, 1], [3, 1], [4, 0],
  [7, 2], [5, 1], [4, 1], [6, 2], [3, 0], [5, 1], [8, 1],
];

export function AnalyticsScene({ tr }: SceneProps) {
  const max = Math.max(...VOLUME_SAMPLE.map(([r, f]) => r + f));
  const total = VOLUME_SAMPLE.reduce((sum, [r, f]) => sum + r + f, 0);
  const share = (n: number) => `${((n / max) * 100).toFixed(1)}%`;
  return (
    <div className="bf-panel">
      <div className="bf-panel__head">
        <span className="bf-panel__title">{tr ? 'Analitik · son 14 gün' : 'Analytics · last 14 days'}</span>
        <span className="bf-chip">{tr ? 'Örnek veri' : 'Sample data'}</span>
      </div>
      <div className="bf-an__kpis">
        <div className="bf-an__kpi bf-a">
          <small>{tr ? 'Puan' : 'Ratings'}</small>
          <b>
            <span className="bf-count" style={vars({ '--bf-to': total })} />
          </b>
        </div>
        <div className="bf-an__kpi bf-a">
          <small>{tr ? 'Ortalama puan' : 'Average rating'}</small>
          <b>{tr ? '4,4' : '4.4'}</b>
        </div>
        <div className="bf-an__kpi bf-an__kpi--dark bf-a">
          <small>{tr ? 'Memnuniyet farkı' : 'Happy vs unhappy'}</small>
          <b>
            +<span className="bf-count" style={vars({ '--bf-to': 31 })} />
          </b>
          <em className="bf-narrow-hide">{tr ? '%55 memnun · %24 memnun değil' : '55% happy · 24% unhappy'}</em>
        </div>
      </div>
      <div className="bf-an__chart">
        {VOLUME_SAMPLE.map(([redirects, feedback], day) => (
          <div key={day} className="bf-an__col" style={vars({ '--i': day })}>
            <i className="bf-an__fb" style={vars({ height: share(feedback) })} />
            <i className="bf-an__rd" style={vars({ height: share(redirects) })} />
          </div>
        ))}
      </div>
      <div className="bf-an__legend">
        <span>
          <i className="bf-an__key bf-an__key--rd" />
          {tr ? 'Yorum sayfasına yönlendirme' : 'Sent to review page'}
        </span>
        <span>
          <i className="bf-an__key bf-an__key--fb" />
          {tr ? 'Özel geri bildirim' : 'Private feedback'}
        </span>
      </div>
    </div>
  );
}

/* ─── 12 · Location report ──────────────────────────────────────────────── */

const BRANCH_SAMPLE = [
  { tr: 'Merkez', en: 'Centre', reviews: 42, rating: [4.6, 0.2], reply: 92, broken: 0 },
  { tr: 'Sahil', en: 'Seafront', reviews: 31, rating: [4.1, -0.3], reply: 70, broken: 1 },
  { tr: 'AVM', en: 'Mall', reviews: 18, rating: [4.4, 0.1], reply: 85, broken: 0 },
] as const;

export function BranchReportScene({ tr }: SceneProps) {
  const num = (n: number) => (tr ? n.toFixed(1).replace('.', ',') : n.toFixed(1));
  return (
    <div className="bf-panel">
      <div className="bf-panel__head">
        <span className="bf-panel__title">{tr ? 'Şube raporu · son 30 gün' : 'Location report · last 30 days'}</span>
        <span className="bf-chip">{tr ? 'Örnek veri' : 'Sample data'}</span>
      </div>
      <div className="bf-br__table">
        <div className="bf-br__row bf-br__row--head">
          <span>{tr ? 'Şube' : 'Location'}</span>
          <span>{tr ? 'Yorum' : 'Reviews'}</span>
          <span>{tr ? 'Puan' : 'Rating'}</span>
          <span className="bf-narrow-hide">{tr ? 'Yanıt' : 'Replied'}</span>
          <span>{tr ? 'Linkler' : 'Links'}</span>
        </div>
        {BRANCH_SAMPLE.map((b, index) => (
          <div
            key={b.en}
            className={`bf-br__row bf-a${b.broken ? ' bf-br__row--warn' : ''}`}
            style={vars({ '--i': index })}
          >
            <span className="bf-br__name">{tr ? b.tr : b.en}</span>
            <span>{b.reviews}</span>
            <span>
              {num(b.rating[0])}{' '}
              <small className={b.rating[1] < 0 ? 'bf-br__down' : 'bf-br__up'}>
                {b.rating[1] < 0 ? '↓' : '↑'} {num(Math.abs(b.rating[1]))}
              </small>
            </span>
            <span className="bf-narrow-hide">{tr ? `%${b.reply}` : `${b.reply}%`}</span>
            <span>
              {b.broken ? (
                <em className="bf-br__broken bf-a">{tr ? `${b.broken} bozuk` : `${b.broken} broken`}</em>
              ) : (
                <Check size={13} strokeWidth={3} className="bf-br__ok" />
              )}
            </span>
          </div>
        ))}
      </div>
      <div className="bf-br__actions">
        <span className="bf-btn bf-btn--ghost">{tr ? 'Yazdır' : 'Print'}</span>
        <span className="bf-btn bf-br__pdf bf-a">PDF</span>
      </div>
    </div>
  );
}

/* ─── 13 · QR point report ──────────────────────────────────────────────── */

const QR_POINT_SAMPLE = [
  { tr: 'Masa 3', en: 'Table 3', scans: 64, ratings: 22, avg: 4.6, warn: false },
  { tr: 'Teras', en: 'Terrace', scans: 48, ratings: 15, avg: 4.8, warn: false },
  { tr: 'Kasa', en: 'Checkout', scans: 52, ratings: 5, avg: 4.2, warn: true },
  { tr: 'Masa 7', en: 'Table 7', scans: 0, ratings: 0, avg: null, warn: false },
] as const;

export function QrReportScene({ tr }: SceneProps) {
  const pct = (scans: number, ratings: number) => {
    if (!scans) return '—';
    const p = Math.round((ratings / scans) * 100);
    return tr ? `%${p}` : `${p}%`;
  };
  const num = (n: number | null) => (n === null ? '—' : tr ? n.toFixed(1).replace('.', ',') : n.toFixed(1));
  const scans = QR_POINT_SAMPLE.reduce((sum, p) => sum + p.scans, 0);
  const ratings = QR_POINT_SAMPLE.reduce((sum, p) => sum + p.ratings, 0);
  return (
    <div className="bf-panel">
      <div className="bf-panel__head">
        <span className="bf-panel__title">
          {tr ? 'Hangi QR çalışıyor?' : 'Which QR works?'}
          <span className="bf-narrow-hide">{tr ? ' · son 30 gün' : ' · last 30 days'}</span>
        </span>
        <span className="bf-chip">{tr ? 'Örnek veri' : 'Sample data'}</span>
      </div>
      <div className="bf-qr__stats">
        <div className="bf-qr__stat bf-a">
          <small>{tr ? 'Okutma' : 'Scans'}</small>
          <b>
            <span className="bf-count" style={vars({ '--bf-to': scans })} />
          </b>
        </div>
        <div className="bf-qr__stat bf-a">
          <small>{tr ? 'Puan' : 'Ratings'}</small>
          <b>
            <span className="bf-count" style={vars({ '--bf-to': ratings })} />
          </b>
        </div>
        <div className="bf-qr__stat bf-a">
          <small>{tr ? 'Puan verme oranı' : 'Rating rate'}</small>
          <b>{pct(scans, ratings)}</b>
        </div>
      </div>
      <div className="bf-qr__table">
        <div className="bf-qr__row bf-qr__row--head">
          <span>{tr ? 'Nokta' : 'Point'}</span>
          <span>{tr ? 'Okutma' : 'Scans'}</span>
          <span>{tr ? 'Puan' : 'Ratings'}</span>
          <span>{tr ? 'Oran' : 'Rate'}</span>
          <span className="bf-narrow-hide">{tr ? 'Ort.' : 'Avg.'}</span>
        </div>
        {QR_POINT_SAMPLE.map((p, index) => (
          <div
            key={p.en}
            className={`bf-qr__row bf-a${p.warn ? ' bf-qr__row--warn' : ''}${p.scans ? '' : ' bf-qr__row--idle'}`}
            style={vars({ '--i': index })}
          >
            <span className="bf-qr__name">{tr ? p.tr : p.en}</span>
            <span>{p.scans}</span>
            <span>{p.ratings}</span>
            <span>{p.warn ? <em className="bf-qr__low bf-a">{pct(p.scans, p.ratings)}</em> : pct(p.scans, p.ratings)}</span>
            <span className="bf-narrow-hide">{num(p.avg)}</span>
          </div>
        ))}
      </div>
      <div className="bf-qr__tips">
        <p className="bf-qr__tip bf-a" style={vars({ '--i': 0 })}>
          <Lightbulb size={14} strokeWidth={2.2} />
          {tr
            ? 'Kasa çok okutuluyor ama puan verme oranı düşük (%10). Kartın üzerindeki yazıyı ya da QR’ın yerini değiştirmeyi deneyin.'
            : 'Checkout is scanned often, but only 10% of those people rate. Try new wording on the card or a new spot for the QR.'}
        </p>
        <p className="bf-qr__tip bf-a" style={vars({ '--i': 1 })}>
          <AlertTriangle size={14} strokeWidth={2.2} />
          {tr
            ? 'Masa 7 bu dönemde hiç okutulmadı. QR yerinde mi, görünüyor mu kontrol edin.'
            : 'Table 7 was not scanned in this period. Check that it is in place and easy to see.'}
        </p>
      </div>
    </div>
  );
}

/* ─── 14 · Phone alert ──────────────────────────────────────────────────── */

export function PhoneAlertScene({ tr, sample }: SceneProps & { sample?: SceneSample }) {
  const biz = sampleCopy(sample, tr);
  const comment = `${biz.complaint[0]} ${biz.complaint[1]}`;
  return (
    <>
      <Phone>
        <div className="bf-screen bf-pa__lock bf-a">
          <span className="bf-pa__time">09:41</span>
          <div className="bf-pa__note bf-a">
            <div className="bf-pa__note-head">
              <span className="bf-pa__app">b</span>
              <b>Buaze</b>
              <span>{tr ? 'şimdi' : 'now'}</span>
            </div>
            <b className="bf-pa__note-title">{tr ? `Düşük puan · ${biz.name}` : `Low rating · ${biz.name}`}</b>
            <span className="bf-pa__note-body">2★ · {comment}</span>
            <i className="bf-pa__tap bf-a" />
          </div>
        </div>

        <div className="bf-screen bf-pa__open bf-a">
          <span className="bf-pa__crumb">{tr ? 'Panel › Yorumlar' : 'Panel › Reviews'}</span>
          <div className="bf-pa__card">
            <div className="bf-pa__card-head">
              <span className="bf-logo">{biz.initial}</span>
              <div>
                <b>{tr ? 'İsimsiz' : 'Anonymous'}</b>
                <span className="bf-pa__meta">{biz.place}</span>
              </div>
              <span className="bf-pa__rating">2★</span>
            </div>
            <p>{comment}</p>
            <span className="bf-chip">{tr ? 'E-posta bıraktı' : 'Left an email'}</span>
          </div>
          <div className="bf-pa__actions">
            <span className="bf-btn bf-btn--ghost">
              <Sparkles size={13} />
              {tr ? 'AI taslağı' : 'AI draft'}
            </span>
            <span className="bf-btn bf-pa__reply bf-a">{tr ? 'Yanıt yaz' : 'Write reply'}</span>
          </div>
        </div>
      </Phone>

      <div className="bf-panel bf-pa__side bf-narrow-hide">
        <div className="bf-panel__head">
          <span className="bf-panel__title">{tr ? 'Telefon bildirimleri' : 'Phone notifications'}</span>
          <span className="bf-pa__switch" aria-hidden="true">
            <i />
          </span>
        </div>
        <ul className="bf-pa__list">
          <li>
            <Check size={13} strokeWidth={3} />
            {tr ? '1–3★ puan gelince telefonunuza düşer' : 'Arrives on your phone for 1–3★ ratings'}
          </li>
          <li>
            <Check size={13} strokeWidth={3} />
            {tr ? 'Kilit ekranında müşteri adı görünmez' : 'No customer name on the lock screen'}
          </li>
          <li>
            <Check size={13} strokeWidth={3} />
            {tr ? 'Dokununca yorum panelde açılır' : 'Tap to open the review in your panel'}
          </li>
        </ul>
      </div>
    </>
  );
}

/* ─── 15 · Staff hours ──────────────────────────────────────────────────── */

export function StaffHoursScene({ tr, sample }: SceneProps & { sample?: SceneSample }) {
  const biz = sampleCopy(sample, tr);
  const days = tr ? ['Pzt', 'Sal', 'Çar', 'Per'] : ['Mon', 'Tue', 'Wed', 'Thu'];
  const done = [
    ['08:57', '18:03'],
    ['09:01', '18:06'],
  ];
  // The day line runs from 08:00 to 20:00; the bars end at 13:00 ("now").
  const at = (hour: number) => `${((hour - 8) / 12) * 100}%`;
  const span = (from: number, to: number): CSSProperties => ({ left: at(from), width: `${((to - from) / 12) * 100}%` });
  const now = 13;
  const lanes = [
    {
      id: 'a',
      name: 'Ayşe Y.',
      plan: [9, 18],
      from: 9 + 2 / 60,
      before: tr ? 'Bekleniyor' : 'Expected',
      after: tr ? '09:02’de geldi' : 'In at 09:02',
    },
    {
      id: 'b',
      name: 'Mehmet K.',
      plan: [9, 18],
      from: 9 + 25 / 60,
      before: tr ? 'Bekleniyor' : 'Expected',
      after: tr ? '09:25’te geldi, ' : 'In at 09:25, ',
      late: tr ? '25 dk geç' : '25 min late',
    },
    {
      id: 'c',
      name: 'Elif T.',
      plan: [12, 20],
      from: 11 + 56 / 60,
      before: tr ? '12:00’de bekleniyor' : 'Expected at 12:00',
      after: tr ? '11:56’da geldi' : 'In at 11:56',
    },
  ];
  return (
    <>
      <Phone>
        <div className="bf-screen bf-sh__phone">
          <span className="bf-sh__biz">{biz.name}</span>
          <span className="bf-sh__clock">09:02</span>
          <span className="bf-sh__date">
            {tr ? '23 Aralık Çarşamba' : 'Wednesday, 23 December'}
            <br />
            {tr ? 'Mesai 09:00 – 18:00' : 'Shift 09:00 – 18:00'}
          </span>
          <div className="bf-sh__card">
            <i className="bf-sh__hole" />
            <b className="bf-sh__name">Ayşe Y.</b>
            <div className="bf-sh__row bf-sh__row--head">
              <span />
              <span>{tr ? 'Giriş' : 'In'}</span>
              <span>{tr ? 'Çıkış' : 'Out'}</span>
            </div>
            {days.map((day, i) => (
              <div key={day} className={`bf-sh__row${i === 2 ? ' bf-sh__row--today' : i > 2 ? ' bf-sh__row--ahead' : ''}`}>
                <span>{day}</span>
                {i === 2 ? (
                  <>
                    <span className="bf-swap">
                      <i className="bf-sh__slot bf-a" />
                      <em className="bf-sh__stamp bf-a">09:02</em>
                    </span>
                    <i className="bf-sh__line" />
                  </>
                ) : (
                  <>
                    <em>{done[i]?.[0]}</em>
                    <em>{done[i]?.[1]}</em>
                  </>
                )}
              </div>
            ))}
          </div>
          <div className="bf-swap bf-sh__action">
            <span className="bf-btn bf-btn--lime bf-sh__in bf-a">{tr ? 'Giriş yap' : 'Check in'}</span>
            <span className="bf-btn bf-btn--lime bf-sh__check bf-a">{tr ? 'Konum doğrulanıyor…' : 'Checking your location…'}</span>
            <span className="bf-btn bf-btn--lime bf-sh__done bf-a">{tr ? 'Girişiniz kaydedildi' : 'You are checked in'}</span>
            <i className="bf-sh__tap bf-a" />
          </div>
        </div>
      </Phone>

      <div className="bf-panel bf-sh__panel">
        <div className="bf-panel__head">
          <span className="bf-panel__title">{tr ? 'Bugün' : 'Today'}</span>
        </div>
        <p className="bf-sh__count">
          <b className="bf-swap">
            {[0, 1, 2, 3].map((n) => (
              <span key={n} className={`bf-sh__n bf-sh__n${n} bf-a`}>
                {n}
              </span>
            ))}
          </b>
          {tr ? 'kişi içeride' : 'inside now'}
        </p>
        <div className="bf-sh__axis">
          {[8, 10, 12, 14, 16, 18, 20].map((h) => (
            <span key={h} style={{ left: at(h) }}>
              {String(h).padStart(2, '0')}
            </span>
          ))}
        </div>
        {lanes.map((lane) => (
          <div key={lane.id} className="bf-sh__lane">
            <div className="bf-sh__who">
              <b>{lane.name}</b>
              <span className="bf-swap">
                <span className={`bf-sh__before bf-sh__before--${lane.id} bf-a`}>{lane.before}</span>
                <span className={`bf-sh__after bf-sh__after--${lane.id} bf-a`}>
                  {lane.after}
                  {lane.late ? <em>{lane.late}</em> : null}
                </span>
              </span>
            </div>
            <div className="bf-sh__track">
              <i className="bf-sh__plan" style={span(lane.plan[0], lane.plan[1])} />
              {lane.late ? <i className="bf-sh__gap bf-a" style={span(lane.plan[0], lane.from)} /> : null}
              <i className={`bf-sh__bar bf-sh__bar--${lane.id} bf-a`} style={span(lane.from, now)} />
              <i className="bf-sh__now bf-a" style={{ left: at(now) }} />
              <i className={`bf-sh__cap bf-sh__cap--${lane.id} bf-a`} style={{ left: at(now) }} />
            </div>
          </div>
        ))}
      </div>
    </>
  );
}

/** The staff panel next to the owner's "Bugün" tab: leave is asked for, approved, and stands in the plan. */
export function StaffPanelScene({ tr, sample }: SceneProps & { sample?: SceneSample }) {
  const biz = sampleCopy(sample, tr);
  const names = tr ? ['Pzt', 'Sal', 'Çar', 'Per', 'Cum', 'Cmt', 'Paz'] : ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
  /** Hours of the week; the strip behind them runs from 06:00 to 24:00. */
  const hours: ([number, number] | null)[] = [[9, 18], [9, 18], [9, 18], [9, 18], [11, 20], [9, 18], null];
  const two = (hour: number) => `${String(hour).padStart(2, '0')}:00`;
  const bar = ([from, to]: [number, number]): CSSProperties => ({ left: `${((from - 6) / 18) * 100}%`, width: `${((to - from) / 18) * 100}%` });
  const today = 2;
  const asked = 5;
  const staff = tr
    ? [
        { initials: 'AY', name: 'Ayşe Y.', job: 'Garson', state: 'Panelini kullanıyor', on: true },
        { initials: 'MK', name: 'Mehmet K.', job: 'Aşçı', state: 'Davet gönderildi', on: false },
        { initials: 'ET', name: 'Elif T.', job: 'Kasa', state: 'Şifresi var', on: false },
      ]
    : [
        { initials: 'AY', name: 'Ayşe Y.', job: 'Waiter', state: 'Uses the panel', on: true },
        { initials: 'MK', name: 'Mehmet K.', job: 'Cook', state: 'Invited', on: false },
        { initials: 'ET', name: 'Elif T.', job: 'Till', state: 'Has a password', on: false },
      ];
  return (
    <>
      <Phone>
        <div className="bf-screen bf-sp__phone">
          <div className="bf-sp__top">
            <span>{biz.name}</span>
            <i>AY</i>
          </div>
          <div className="bf-sp__title">
            <b>{tr ? 'Planım' : 'My shifts'}</b>
            <span className="bf-swap">
              <span className="bf-btn bf-sp__ask bf-a">{tr ? 'İzin iste' : 'Ask for leave'}</span>
              <i className="bf-sp__tap bf-sp__tap--ask bf-a" />
            </span>
          </div>
          <div className="bf-sp__card">
            <b className="bf-sp__week">{tr ? 'Bu hafta' : 'This week'}</b>
            {names.map((name, i) => {
              const plan = hours[i];
              return (
                <div key={name} className={`bf-sp__day${i === today ? ' bf-sp__day--today' : i < today ? ' bf-sp__day--past' : ''}`}>
                  <span className="bf-sp__date">
                    {name}
                    <b>{21 + i}</b>
                  </span>
                  {i === asked ? (
                    <span className="bf-swap bf-sp__change">
                      <span className="bf-sp__plan bf-sp__plan--was bf-a">
                        {two(9)} – {two(18)}
                      </span>
                      <span className="bf-sp__plan bf-sp__plan--leave bf-a">{tr ? 'İzinli' : 'On leave'}</span>
                    </span>
                  ) : (
                    <span className={`bf-sp__plan${plan ? '' : ' bf-sp__plan--free'}`}>{plan ? `${two(plan[0])} – ${two(plan[1])}` : tr ? 'Boş' : 'Off'}</span>
                  )}
                  {i === asked ? (
                    <span className="bf-swap bf-sp__mark">
                      <span className="bf-sp__strip bf-sp__strip--was bf-a">
                        <i style={plan ? bar(plan) : undefined} />
                      </span>
                      <em className="bf-sp__asked bf-a">{tr ? 'İstendi' : 'Asked'}</em>
                    </span>
                  ) : (
                    <span className="bf-sp__strip">{plan ? <i style={bar(plan)} /> : null}</span>
                  )}
                </div>
              );
            })}
          </div>
          <div className="bf-swap bf-sp__note">
            <span className="bf-sp__sent bf-a">{tr ? 'İsteğiniz yöneticinizde' : 'Your manager has your request'}</span>
            <span className="bf-sp__ok bf-a">
              <Check size={13} strokeWidth={3} aria-hidden="true" />
              {tr ? 'İzin isteğiniz onaylandı' : 'Your leave was approved'}
            </span>
          </div>
        </div>
      </Phone>

      <div className="bf-panel bf-sp__panel">
        <div className="bf-swap bf-sp__head">
          <span className="bf-sp__quiet bf-a">{tr ? 'Bekleyen istek yok' : 'No requests waiting'}</span>
          <span className="bf-sp__waiting bf-a">{tr ? '1 istek yanıtınızı bekliyor' : '1 request is waiting for you'}</span>
        </div>
        <div className="bf-swap bf-sp__body">
          <span className="bf-sp__hint bf-a">{tr ? 'İzin ve saat düzeltme istekleri burada görünür.' : 'Requests for leave and corrected times appear here.'}</span>
          <div className="bf-sp__request bf-a">
            <span>
              <b>Ayşe Y.</b>, {tr ? 'Garson' : 'Waiter'}
            </span>
            <span>{tr ? 'İzin, 26 Aralık Cumartesi' : 'Leave, Saturday 26 December'}</span>
            <q>{tr ? 'Kardeşimin düğünü var' : 'My sister is getting married'}</q>
            <div className="bf-sp__acts">
              <span className="bf-btn bf-btn--ghost">{tr ? 'Reddet' : 'Decline'}</span>
              <span className="bf-swap">
                <span className="bf-btn bf-sp__approve bf-a">{tr ? 'Onayla' : 'Approve'}</span>
                <span className="bf-btn bf-btn--lime bf-sp__approved bf-a">
                  <Check size={14} strokeWidth={2.6} aria-hidden="true" />
                  {tr ? 'Onaylandı' : 'Approved'}
                </span>
                <i className="bf-sp__tap bf-sp__tap--approve bf-a" />
              </span>
            </div>
          </div>
        </div>
        <div className="bf-sp__staff bf-narrow-hide">
          <span className="bf-sp__staff-title">{tr ? 'Personel' : 'Staff'}</span>
          {staff.map((person) => (
            <div key={person.initials} className="bf-sp__person">
              <i>{person.initials}</i>
              <span>
                <b>{person.name}</b>
                <em>{person.job}</em>
              </span>
              <span className={`bf-sp__state${person.on ? ' bf-sp__state--on' : ''}`}>
                {person.on ? (
                  <i>
                    <Check size={10} strokeWidth={3.4} aria-hidden="true" />
                  </i>
                ) : null}
                {person.state}
              </span>
            </div>
          ))}
        </div>
      </div>
    </>
  );
}
