import type { ComponentType, ReactNode } from 'react';
import type { BlogFigureKey } from '@/lib/blog-figures';
import { FigureFrame } from './FigureFrame';
import {
  GoogleProfileScene,
  LoyaltyScene,
  MenuAnalyticsScene,
  PlatformLinksScene,
  QrFlowScene,
  QrMenuScene,
  RecommendScoreScene,
  ReplyInboxScene,
  SurveyScene,
} from './scenes';
import './figures.css';

type Lang = 'tr' | 'en';

const FIGURES: Record<
  BlogFigureKey,
  { stage: string; Scene: ComponentType<{ tr: boolean }>; caption: Record<Lang, ReactNode> }
> = {
  'qr-flow': {
    stage: 'bf-qf',
    Scene: QrFlowScene,
    caption: {
      tr: (
        <>
          <strong>QR ile puan.</strong> Müşteri masadaki kodu okutur ve puan verir. Belirlediğiniz eşikte (varsayılan 5★)
          seçtiğiniz platformun yorum sayfası açılır; daha düşük puanda müşteri önce size yazabilir ve herkese açık yorum
          bağlantısı aynı ekranda kalır.
        </>
      ),
      en: (
        <>
          <strong>Rating by QR.</strong> The customer scans the code and gives a rating. At your threshold (5★ by
          default) the review page of the platform you chose opens; below it the customer can write to you first, and the
          public review link stays on the same screen.
        </>
      ),
    },
  },
  'reply-inbox': {
    stage: 'bf-ri',
    Scene: ReplyInboxScene,
    caption: {
      tr: (
        <>
          <strong>Yanıt kutusu.</strong> Düşük puanlı geri bildirimi açın, isterseniz Pulse AI&apos;dan taslak isteyin,
          düzenleyip müşteriye e-postayla gönderin. Taslak siz göndermeden hiçbir yere gitmez.
        </>
      ),
      en: (
        <>
          <strong>Reply inbox.</strong> Open a low-rated piece of feedback, ask Pulse AI for a draft if you like, edit it
          and email it to the customer. The draft goes nowhere until you send it.
        </>
      ),
    },
  },
  'google-profile': {
    stage: 'bf-gp',
    Scene: GoogleProfileScene,
    caption: {
      tr: (
        <>
          <strong>Google profili.</strong> İşletmenizin adını yazıp seçtiğinizde puanınız, yorum sayınız ve 6 maddelik
          profil kontrol listesi görünür; Google yorum bağlantınız da hazırlanır.
        </>
      ),
      en: (
        <>
          <strong>Google profile.</strong> Type and pick your business name to see your rating, review count and a
          six-item profile checklist; your Google review link is prepared as well.
        </>
      ),
    },
  },
  'platform-links': {
    stage: 'bf-pl',
    Scene: PlatformLinksScene,
    caption: {
      tr: (
        <>
          <strong>Platform bağlantıları.</strong> Kayıtlı yorum linkleriniz her gün kontrol edilir; ana sayfaya giden ya da
          açılmayan bir link olduğunda panel size söyler.
        </>
      ),
      en: (
        <>
          <strong>Platform links.</strong> Your saved review links are checked every day; the panel tells you when one
          points to a home page or stops opening.
        </>
      ),
    },
  },
  'loyalty-card': {
    stage: 'bf-lc',
    Scene: LoyaltyScene,
    caption: {
      tr: (
        <>
          <strong>Sadakat kartı.</strong> Kasada müşterinin kartını kendi telefonunuzun kamerasıyla okutursunuz; damga,
          müşterinin telefonundaki karta anında düşer. Kart yalnız ziyaret içindir, yorumla bağlantısı yoktur.
        </>
      ),
      en: (
        <>
          <strong>Loyalty card.</strong> At the till you scan the customer&apos;s card with your own phone camera; the
          stamp lands on the card on their phone at once. The card is for visits only and has nothing to do with reviews.
        </>
      ),
    },
  },
  'qr-menu': {
    stage: 'bf-qm',
    Scene: QrMenuScene,
    caption: {
      tr: (
        <>
          <strong>QR menü.</strong> Müşteri kategoriler arasında gezinir, alerjenleri her üründe görür. Servis görünümünde
          tek dokunuşla “Tükendi” işaretlediğiniz ürün menüde hemen öyle görünür.
        </>
      ),
      en: (
        <>
          <strong>QR menu.</strong> Guests move between categories and see allergens on every item. Mark an item sold out
          with one tap in the service view and the menu shows it at once.
        </>
      ),
    },
  },
  'menu-analytics': {
    stage: 'bf-ma',
    Scene: MenuAnalyticsScene,
    caption: {
      tr: (
        <>
          <strong>Menü analitiği.</strong> Hangi ürünün çok görüntülenip az açıldığını görürsünüz; fotoğrafını ya da
          açıklamasını buna göre yenilersiniz. Rakamlar örnektir.
        </>
      ),
      en: (
        <>
          <strong>Menu analytics.</strong> See which items get many views but few opens, then refresh their photo or
          description. The numbers are an example.
        </>
      ),
    },
  },
  survey: {
    stage: 'bf-sv',
    Scene: SurveyScene,
    caption: {
      tr: (
        <>
          <strong>Anket.</strong> Her soru kendi ekranında; yıldız, 0–10 tavsiye, çoktan seçmeli ve metin soruları telefonda
          rahatça yanıtlanır.
        </>
      ),
      en: (
        <>
          <strong>Survey.</strong> One question per screen; star, 0–10 recommend, multiple-choice and text questions are
          easy to answer on a phone.
        </>
      ),
    },
  },
  'recommend-score': {
    stage: 'bf-rs',
    Scene: RecommendScoreScene,
    caption: {
      tr: (
        <>
          <strong>Tavsiye skoru.</strong> 9–10 verenlerin oranından 0–6 verenlerin oranı çıkarılır. Grafikteki 50 yanıt
          örnek veridir.
        </>
      ),
      en: (
        <>
          <strong>Recommend score.</strong> The share of 9–10 answers minus the share of 0–6 answers. The 50 answers in the
          chart are sample data.
        </>
      ),
    },
  },
};

export function BlogFigure({ figure, lang, number }: { figure: BlogFigureKey; lang: Lang; number: number }) {
  const { stage, Scene, caption } = FIGURES[figure];
  return (
    <FigureFrame stageClass={stage} lang={lang} number={number} caption={caption[lang]}>
      <Scene tr={lang === 'tr'} />
    </FigureFrame>
  );
}
