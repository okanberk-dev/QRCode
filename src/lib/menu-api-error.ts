/**
 * Owner-facing messages for the menu builder's API failures.
 *
 * The menu endpoints answer with raw server text ("Kategoride aktif ürünler
 * var. Önce taşıyın veya silin.", "forbidden_role", "Görsel 5 MB'dan büyük
 * olamaz"…) that is Turkish-only, sometimes a machine token, and never meant
 * for display. Every error the builder shows goes through `mapMenuApiError`:
 * known failures map to a short sentence in the owner's language, anything
 * else becomes a generic retry hint. **Raw server text and raw codes are
 * never returned.**
 *
 * Pure and dependency-free so it can run in the client bundle and in tests.
 */

export type MenuApiErrorInput =
  | {
      status?: number | null;
      code?: string | null;
      error?: string | null;
      name?: string | null;
      message?: string | null;
    }
  | Error
  | null
  | undefined;

type Copy = { tr: string; en: string };

const KNOWN: Record<string, Copy> = {
  forbidden_role: {
    tr: 'Bu işlem için yetkiniz yok (yalnızca görüntüleme).',
    en: "You don't have permission for this (view-only).",
  },
  MENU_MODULE_DISABLED: {
    tr: 'Menü düzenleme bu işletme için kapalı.',
    en: 'Menu editing is turned off for this business.',
  },
  MENU_EMPTY: {
    tr: 'Yayına almak için en az bir ürün ekleyin.',
    en: 'Add at least one item to publish.',
  },
  CATEGORY_NOT_EMPTY: {
    tr: 'Bu kategoride ürün var. Kategoriyi ürünleriyle birlikte silebilir ya da önce ürünleri başka kategoriye taşıyabilirsiniz.',
    en: 'This category has items. Delete it together with its items, or move the items to another category first.',
  },
  IMAGE_TOO_LARGE: {
    tr: 'Fotoğraf çok büyük. Daha küçük bir fotoğraf deneyin.',
    en: 'The photo is too large. Try a smaller one.',
  },
  IMAGE_UNPROCESSABLE: {
    tr: 'Bu fotoğraf işlenemedi. Başka bir fotoğraf deneyin.',
    en: "This photo couldn't be processed. Try another.",
  },
  // `POST …/menu/restore` (undo of a delete): the 30-minute window has passed
  // (410), or an item's category is itself still deleted (a `skipped` code).
  RESTORE_EXPIRED: {
    tr: 'Bu işlem artık geri alınamıyor.',
    en: 'This can no longer be undone.',
  },
  CATEGORY_DELETED: {
    tr: 'Ürünün kategorisi silinmiş. Önce kategoriyi geri alın.',
    en: "This item's category was deleted. Restore the category first.",
  },
  // `PATCH …/theme`: the stored menu theme moved to another family since the
  // Studio loaded (an admin, another tab), so the design no longer fits it.
  // `POST …/menu/import` ("Fotoğraftan menü"): reading menu photos / a PDF.
  IMPORT_NO_FILES: {
    tr: 'Menünüzün fotoğrafını ya da PDF dosyasını seçin.',
    en: 'Choose a photo or a PDF of your menu.',
  },
  IMPORT_TOO_MANY_FILES: {
    tr: 'En çok 4 fotoğraf ya da tek bir PDF seçebilirsiniz.',
    en: 'Choose up to 4 photos or a single PDF.',
  },
  IMPORT_FILE_TYPE: {
    tr: 'Bu dosya açılamadı. JPEG, PNG ya da PDF deneyin.',
    en: "This file couldn't be opened. Try a JPEG, PNG or PDF.",
  },
  IMPORT_FILE_TOO_LARGE: {
    tr: 'Dosya çok büyük. Fotoğraf başına 8 MB, PDF için 10 MB sınırı var.',
    en: 'The file is too large. The limit is 8 MB per photo and 10 MB for a PDF.',
  },
  IMPORT_PDF_TOO_LONG: {
    tr: 'PDF en çok 8 sayfa olabilir. Menünün sayfalarını birkaç seferde okutun.',
    en: 'The PDF can have at most 8 pages. Read the menu in parts.',
  },
  IMPORT_UNREADABLE: {
    tr: 'Menü okunamadı. Daha net, karşıdan ve iyi ışıkta çekilmiş bir fotoğraf deneyin.',
    en: "The menu couldn't be read. Try a sharper photo taken straight on, in good light.",
  },
  IMPORT_TOO_LONG: {
    tr: 'Menü tek seferde okunamayacak kadar uzun. Sayfaları birkaç seferde okutun.',
    en: 'The menu is too long to read at once. Read the pages in a few goes.',
  },
  IMPORT_NOT_A_MENU: {
    tr: 'Bu dosyada bir menü görünmüyor.',
    en: "This file doesn't look like a menu.",
  },
  IMPORT_EMPTY: {
    tr: 'Menüde ürün bulunamadı. Ürünlerin ve fiyatların göründüğü bir fotoğraf deneyin.',
    en: 'No items were found. Try a photo where the items and prices are visible.',
  },
  IMPORT_UNAVAILABLE: {
    tr: 'Fotoğraftan okuma şu an kullanılamıyor. Biraz sonra tekrar deneyin ya da listenizi yapıştırın.',
    en: 'Reading from photos is unavailable right now. Try again later, or paste your list.',
  },
  IMPORT_DAILY_LIMIT: {
    tr: 'Bugünkü fotoğraftan okuma hakkınız doldu. Yarın tekrar deneyebilir ya da listenizi yapıştırabilirsiniz.',
    en: "You've used today's photo reads. Try again tomorrow, or paste your list.",
  },
  IMPORT_RATE_LIMITED: {
    tr: 'Kısa sürede çok okuma yapıldı. 10 dakika sonra tekrar deneyin.',
    en: 'Too many reads in a short time. Try again in 10 minutes.',
  },
  DESIGN_CONFLICT: {
    tr: 'Görünüm başka bir yerden değişti. Sayfayı yenileyip tekrar deneyin.',
    en: 'The design was changed somewhere else. Refresh the page and try again.',
  },
};

const RATE_LIMITED: Copy = {
  tr: 'Çok fazla istek. Birazdan tekrar deneyin.',
  en: 'Too many requests. Try again shortly.',
};

const NETWORK: Copy = {
  tr: 'Bağlantı sorunu. Tekrar deneyin.',
  en: 'Connection problem. Try again.',
};

const GENERIC: Copy = {
  tr: 'Bir şey ters gitti. Tekrar deneyin.',
  en: 'Something went wrong. Try again.',
};

// Browser wording for a request that never completed (Chrome / Safari /
// Firefox). English only on purpose: matching Turkish words here would also
// catch unrelated server sentences.
const NETWORK_MESSAGE = /network|failed to fetch|fetch failed|load failed/i;

function pick(copy: Copy, isTr: boolean): string {
  return isTr ? copy.tr : copy.en;
}

function lookup(token: unknown): Copy | null {
  if (typeof token !== 'string') return null;
  return Object.prototype.hasOwnProperty.call(KNOWN, token) ? KNOWN[token] : null;
}

function isNetworkFailure(input: NonNullable<MenuApiErrorInput>): boolean {
  if (input instanceof Error) {
    // `fetch()` rejects with a TypeError when the request never completed.
    return input.name === 'TypeError' || NETWORK_MESSAGE.test(input.message);
  }
  if (input.status === 0) return true;
  if (input.name === 'TypeError') return true;
  // A response object (has a status) is a server answer, not a network error —
  // only fall back to the message sniffing when there is no status at all.
  if (typeof input.status !== 'number' && typeof input.message === 'string') {
    return NETWORK_MESSAGE.test(input.message);
  }
  return false;
}

/**
 * Map a menu API failure to an owner-facing sentence.
 *
 * Accepts the parsed error body plus the HTTP status
 * (`{ status, code, error }`), a thrown `Error` (a rejected `fetch` is a
 * `TypeError`), or nothing at all.
 *
 * Resolution order: explicit `code` → the `error` field when it is itself a
 * known token (`forbidden_role` arrives as `{ error: 'forbidden_role' }`) →
 * HTTP status (429, 413) → network failure → generic message.
 */
export function mapMenuApiError(input: MenuApiErrorInput, isTr: boolean): string {
  if (input === null || input === undefined) return pick(GENERIC, isTr);

  if (input instanceof Error) {
    // `throw new Error(data.error)` loses the status/code — still resolve a
    // message that is exactly one of the known tokens.
    const byMessage = lookup(input.message);
    if (byMessage) return pick(byMessage, isTr);
  } else {
    const byCode = lookup(input.code);
    if (byCode) return pick(byCode, isTr);

    const byErrorToken = lookup(input.error);
    if (byErrorToken) return pick(byErrorToken, isTr);

    if (input.status === 429) return pick(RATE_LIMITED, isTr);
    // The only 413 the menu endpoints (or the platform in front of them) send
    // is an oversized upload.
    if (input.status === 413) return pick(KNOWN.IMAGE_TOO_LARGE, isTr);
  }

  if (isNetworkFailure(input)) return pick(NETWORK, isTr);

  return pick(GENERIC, isTr);
}
