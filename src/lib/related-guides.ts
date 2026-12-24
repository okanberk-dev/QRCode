/**
 * Guides that belong to each feature and industry page: blog posts first, then
 * help center articles. The product page and its guides link to each other
 * (posts link back through `featureForPost`), so readers and crawlers find the
 * whole topic from either side.
 *
 * Help articles share one slug in both languages; posts have one slug per
 * language. A post that is not published is left out by the component, and a
 * subject without posts lists its help articles only.
 * `tests/related-guides.test.ts` checks that every address exists.
 */
export interface GuideSet {
  help: readonly string[];
  posts: { tr: readonly string[]; en: readonly string[] };
}

export const FEATURE_GUIDES: Record<string, GuideSet> = {
  'qr-codes': {
    posts: { tr: ['qr-kod-ile-musteri-geri-bildirimi-toplama-rehberi'], en: ['how-to-get-a-google-review-link'] },
    help: ['qr-placement-guide', 'qr-print-kit', 'qr-point-report'],
  },
  'review-management': {
    posts: {
      tr: ['olumsuz-musteri-yorumlarini-yonetme', 'cok-platformlu-yorum-yonetimi'],
      en: ['handling-negative-customer-reviews', 'how-to-reply-to-reviews-with-ai'],
    },
    help: ['handle-negative-feedback', 'phone-notifications', 'review-search-and-filters'],
  },
  'google-reviews': {
    posts: {
      tr: ['google-isletme-profili-nasil-optimize-edilir', 'google-yorum-linki-nasil-alinir'],
      en: ['google-business-profile-optimization-checklist', 'how-to-get-a-google-review-link'],
    },
    help: ['google-review-link', 'google-rating-goal', 'nearby-business-comparison'],
  },
  'pulse-ai': {
    posts: {
      tr: ['yapay-zeka-ile-yorum-yaniti-nasil-yazilir', 'olumsuz-musteri-yorumlarini-yonetme'],
      en: ['how-to-reply-to-reviews-with-ai', 'handling-negative-customer-reviews'],
    },
    help: ['reply-workflow-ai'],
  },
  'analytics-reports': {
    posts: {
      tr: ['online-itibar-yonetimi-nedir', 'yerel-isletmeler-icin-google-yorumlari-neden-onemli'],
      en: ['why-google-reviews-matter-for-local-businesses', 'professional-digital-reputation-strategies'],
    },
    help: ['qr-point-report', 'weekly-review-ritual', 'csv-export-bi'],
  },
  menu: {
    posts: { tr: ['qr-menu-nasil-hazirlanir'], en: ['how-to-create-a-qr-code-menu'] },
    help: ['menu-from-photo'],
  },
  loyalty: {
    posts: { tr: ['dijital-sadakat-karti-nasil-kurulur'], en: ['digital-loyalty-card-guide'] },
    help: ['loyalty-card-setup'],
  },
  attendance: {
    // No post covers staff hours yet; an unrelated one would not help the reader.
    posts: { tr: [], en: [] },
    help: ['staff-hours-setup', 'staff-panel-access', 'staff-shift-plan', 'staff-hours-report', 'staff-panel-guide'],
  },
  surveys: {
    posts: { tr: ['musteri-memnuniyeti-anketi-nasil-hazirlanir'], en: ['customer-satisfaction-survey-questions'] },
    help: ['customer-survey-setup', 'kvkk-consent-data'],
  },
  'multi-location': {
    posts: {
      tr: ['cok-subeli-isletmelerde-yorum-yonetimi'],
      en: ['review-management-for-multi-location-businesses'],
    },
    help: ['multi-location-management', 'role-permissions'],
  },
};

export const SECTOR_GUIDES: Record<string, GuideSet> = {
  restaurants: {
    posts: {
      tr: ['restoran-yorumlari-nasil-artirilir', 'qr-menu-nasil-hazirlanir'],
      en: ['how-to-increase-restaurant-reviews', 'how-to-create-a-qr-code-menu'],
    },
    help: ['qr-placement-guide', 'menu-from-photo'],
  },
  delivery: {
    posts: {
      tr: ['cok-platformlu-yorum-yonetimi', 'olumsuz-musteri-yorumlarini-yonetme'],
      en: ['handling-negative-customer-reviews'],
    },
    help: ['delivery-platform-links', 'platform-link-checks'],
  },
  hotels: {
    posts: {
      tr: ['oteller-icin-google-yorumlarinin-gucu'],
      en: ['the-power-of-google-reviews-for-hotels'],
    },
    help: ['tripadvisor-foursquare', 'shift-handoff-reviews'],
  },
  healthcare: {
    posts: {
      tr: ['musteri-memnuniyeti-anketi-nasil-hazirlanir', 'google-isletme-profili-nasil-optimize-edilir'],
      en: ['customer-satisfaction-survey-questions', 'google-business-profile-optimization-checklist'],
    },
    help: ['kvkk-consent-data'],
  },
  'beauty-salon': {
    posts: {
      tr: ['dijital-sadakat-karti-nasil-kurulur', 'google-yorum-linki-nasil-alinir'],
      en: ['digital-loyalty-card-guide', 'how-to-get-a-google-review-link'],
    },
    help: ['loyalty-card-setup', 'qr-print-kit'],
  },
  retail: {
    posts: {
      tr: ['musteri-memnuniyeti-anketi-nasil-hazirlanir', 'cok-subeli-isletmelerde-yorum-yonetimi'],
      en: ['customer-satisfaction-survey-questions', 'review-management-for-multi-location-businesses'],
    },
    help: ['customer-survey-setup', 'qr-placement-guide'],
  },
};
