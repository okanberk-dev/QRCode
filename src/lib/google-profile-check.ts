// Public free Google profile check (/solutions/google-profile-check).
//
// Pure and client-safe: the API route builds the result with it and the page
// renders it. The six checks are the same rules as the panel checklist
// (buildPlacesChecklist) with the marketing site's formal "siz" copy.
//
// Places content stance (CLAUDE.md §5.1.2): nothing here is stored. The only
// value carried forward is the Place ID (in the sign-up link), which is the
// one Google Maps value the product keeps.

import {
  PLACES_FEW_REVIEWS_BELOW,
  PLACES_MAX_PHOTOS,
  PLACES_PHOTOS_TARGET,
  isValidPlacesApiId,
  placesWebsiteHost,
  type PlacesBusinessStatus,
  type PlacesChecklistItemId,
  type PlacesChecklistState,
  type PlacesProfile,
} from './google-places';

export type ProfileCheckLocale = 'tr' | 'en';

export interface ProfileCheckItem {
  id: PlacesChecklistItemId;
  label: string;
  state: PlacesChecklistState;
  /** What Google shows (number, host, "10+", …); null when there is nothing. */
  value: string | null;
  /** The next step on Google; null when the item is done. */
  help: string | null;
}

export interface ProfileCheckReport {
  items: ProfileCheckItem[];
  /** Items in state `done`. A count, not a score. */
  done: number;
  total: number;
  /** Shown under the list when the business has few reviews. */
  reviewTip: string | null;
}

export interface ProfileCheckResult {
  placeId: string;
  name: string | null;
  address: string | null;
  mapsUri: string | null;
  category: string | null;
  businessStatus: PlacesBusinessStatus;
  rating: number | null;
  /** Google omits the count when there are no ratings; 0 then. */
  ratingCount: number;
  report: ProfileCheckReport;
}

interface Copy {
  labels: Record<PlacesChecklistItemId, string>;
  hoursValue: string;
  operatingValue: string;
  help: {
    phone: string;
    website: string;
    hours: string;
    photosNone: string;
    photosFew: string;
    statusTemp: string;
    statusPerm: string;
    category: string;
  };
  fewReviews: (count: number) => string;
  noReviews: string;
}

const COPY: Record<ProfileCheckLocale, Copy> = {
  tr: {
    labels: {
      phone: 'Telefon',
      website: 'Web sitesi',
      hours: 'Çalışma saatleri',
      photos: 'Fotoğraflar',
      status: 'İşletme durumu',
      category: 'Kategori',
    },
    hoursValue: 'Girilmiş',
    operatingValue: 'Faaliyette',
    help: {
      phone: 'Telefon numarası görünmüyor; müşteriler sizi profilden arayamaz. Numaranızı Google İşletme Profili’ne ekleyin.',
      website: 'Web sitesi bağlantısı yok. Siteniz ya da çevrim içi menünüz varsa profile ekleyin.',
      hours: 'Çalışma saatleri görünmüyor; müşteriler açık olup olmadığınızı göremez. Saatlerinizi ekleyin.',
      photosNone: 'Profilde fotoğraf yok. Dış cephe, iç mekân ve ürünlerinizden ya da hizmetlerinizden birkaç fotoğraf ekleyin.',
      photosFew: 'Birkaç fotoğraf daha ekleyin; en az 4 öneriyoruz.',
      statusTemp: 'Google’da “Geçici olarak kapalı” görünüyor. Açıksanız durumu Google’da güncelleyin.',
      statusPerm: 'Google’da “Kalıcı olarak kapandı” görünüyor. Doğru değilse Google’a bildirin.',
      category: 'Ana kategori görünmüyor. Google İşletme Profili’nde doğru kategoriyi seçin.',
    },
    fewReviews: (n) =>
      `Yorum sayınız az (${n}). Kasaya ya da masaya koyacağınız bir QR kod, müşterilerinizin yorum bırakmasını kolaylaştırır.`,
    noReviews:
      'Henüz Google puanınız yok. Kasaya ya da masaya koyacağınız bir QR kod, müşterilerinizin yorum bırakmasını kolaylaştırır.',
  },
  en: {
    labels: {
      phone: 'Phone',
      website: 'Website',
      hours: 'Opening hours',
      photos: 'Photos',
      status: 'Business status',
      category: 'Category',
    },
    hoursValue: 'Set',
    operatingValue: 'Operating',
    help: {
      phone: 'No phone number is shown, so customers can’t call you from the profile. Add your number to your Google Business Profile.',
      website: 'There is no website link. If you have a site or an online menu, add it to the profile.',
      hours: 'Opening hours aren’t shown, so customers can’t tell whether you’re open. Add your hours.',
      photosNone: 'The profile has no photos. Add a few of the exterior, the interior and your products or services.',
      photosFew: 'Add a few more photos; we suggest at least 4.',
      statusTemp: 'Google shows “Temporarily closed”. If you’re open, update the status on Google.',
      statusPerm: 'Google shows “Permanently closed”. If that’s wrong, report it to Google.',
      category: 'No main category is shown. Pick the right category in your Google Business Profile.',
    },
    fewReviews: (n) =>
      `You have few reviews (${n}). A QR code at the counter or on the table makes it easy for customers to leave one.`,
    noReviews:
      'You have no Google rating yet. A QR code at the counter or on the table makes it easy for customers to leave a review.',
  },
};

function copyFor(locale: ProfileCheckLocale): Copy {
  return COPY[locale === 'en' ? 'en' : 'tr'];
}

/** The six checks, worded for the public page. Status is left out when Google sends none. */
export function buildProfileCheckReport(profile: PlacesProfile, locale: ProfileCheckLocale = 'tr'): ProfileCheckReport {
  const copy = copyFor(locale);
  const items: ProfileCheckItem[] = [];
  const item = (
    id: PlacesChecklistItemId,
    state: PlacesChecklistState,
    value: string | null,
    help: string | null,
  ): ProfileCheckItem => ({ id, label: copy.labels[id], state, value, help: state === 'done' ? null : help });

  items.push(profile.phone ? item('phone', 'done', profile.phone, null) : item('phone', 'todo', null, copy.help.phone));

  const host = placesWebsiteHost(profile.website);
  items.push(profile.website && host ? item('website', 'done', host, null) : item('website', 'todo', null, copy.help.website));

  items.push(
    profile.hasOpeningHours ? item('hours', 'done', copy.hoursValue, null) : item('hours', 'todo', null, copy.help.hours),
  );

  const photos = Math.max(0, Math.floor(profile.photoCount));
  if (photos >= PLACES_PHOTOS_TARGET) {
    items.push(item('photos', 'done', photos >= PLACES_MAX_PHOTOS ? `${PLACES_MAX_PHOTOS}+` : String(photos), null));
  } else if (photos === 0) {
    items.push(item('photos', 'critical', null, copy.help.photosNone));
  } else {
    items.push(item('photos', 'todo', String(photos), copy.help.photosFew));
  }

  if (profile.businessStatus === 'OPERATIONAL') {
    items.push(item('status', 'done', copy.operatingValue, null));
  } else if (profile.businessStatus === 'CLOSED_TEMPORARILY') {
    items.push(item('status', 'critical', null, copy.help.statusTemp));
  } else if (profile.businessStatus === 'CLOSED_PERMANENTLY') {
    items.push(item('status', 'critical', null, copy.help.statusPerm));
  }

  items.push(
    profile.category ? item('category', 'done', profile.category, null) : item('category', 'todo', null, copy.help.category),
  );

  const reviews = profile.ratingCount ?? 0;
  const reviewTip =
    reviews === 0 ? copy.noReviews : reviews < PLACES_FEW_REVIEWS_BELOW ? copy.fewReviews(reviews) : null;

  return {
    items,
    done: items.filter((i) => i.state === 'done').length,
    total: items.length,
    reviewTip,
  };
}

/** What the public check route returns. */
export function buildProfileCheckResult(profile: PlacesProfile, locale: ProfileCheckLocale = 'tr'): ProfileCheckResult {
  return {
    placeId: profile.placeId,
    name: profile.name,
    address: profile.address,
    mapsUri: profile.mapsUri,
    category: profile.category,
    businessStatus: profile.businessStatus,
    rating: profile.rating,
    ratingCount: profile.ratingCount ?? 0,
    report: buildProfileCheckReport(profile, locale),
  };
}

/** Search text kept for the onboarding hand-off: whitespace collapsed, 2–180 characters. */
export function normalizeProfileQuery(raw: unknown): string | null {
  if (typeof raw !== 'string') return null;
  const q = raw.replace(/[\u0000-\u001f\u007f]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 180).trim();
  return q.length >= 2 ? q : null;
}

/**
 * Sign-up link of the "this is my business" button: registration, then the
 * onboarding wizard opens with this Google listing found and selected.
 */
export function profileCheckSignupHref(locale: ProfileCheckLocale, placeId: string, query: string | null): string {
  const loc = locale === 'en' ? 'en' : 'tr';
  const params = new URLSearchParams();
  if (isValidPlacesApiId(placeId)) params.set('place', placeId);
  const q = normalizeProfileQuery(query);
  if (q) params.set('q', q);
  const qs = params.toString();
  const next = `/${loc}/onboarding${qs ? `?${qs}` : ''}`;
  return `/${loc}/auth/register?next=${encodeURIComponent(next)}`;
}

/** `?place=` and `?q=` of the onboarding page, validated. */
export function readOnboardingPlaceParams(search: string): { placeId: string | null; query: string | null } {
  let params: URLSearchParams;
  try {
    params = new URLSearchParams(search);
  } catch {
    return { placeId: null, query: null };
  }
  const place = params.get('place');
  return {
    placeId: place && isValidPlacesApiId(place) ? place : null,
    query: normalizeProfileQuery(params.get('q')),
  };
}
