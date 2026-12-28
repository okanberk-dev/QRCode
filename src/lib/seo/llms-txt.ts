import { FRANCHISE_CONTACT_PATH, PLAN_CATALOG, type CatalogPlan } from '@/lib/plan-catalog';

/**
 * /llms.txt (site overview for AI systems). Client-safe, no Prisma: the route
 * (src/app/llms.txt/route.ts) loads the prices and calls `buildLlmsTxt`. Plan
 * prices and the price of an extra business come from the database
 * (CLAUDE.md §15.2, §5.2); `catalogLlmsPrices()` is the fallback.
 * A contact-sales plan (Franchise) has no price: its line says the price is
 * agreed in a meeting and links to the contact form.
 * Everything else is the fixed text below. Admin plan saves revalidate /llms.txt (revalidatePricing).
 */

export type LlmsPlanKey = CatalogPlan['key'];

export interface LlmsPlan {
  /** Catalogue plan this row matches (by English name), null = admin-made plan. */
  key: LlmsPlanKey | null;
  nameTr: string;
  nameEn: string;
  descriptionEn: string;
  /** Monthly TL price that is charged (discount applied). */
  monthlyTry: number;
  maxBusinesses: number | null;
  /** Monthly TL price of one extra business, null = no extra businesses. */
  extraTry: number | null;
  maxExtra: number;
  /** Contact-sales plan (Franchise): no list price, a meeting instead. */
  contactSales?: boolean;
}

export interface LlmsPrices {
  plans: LlmsPlan[];
}

const PLAN_SUMMARY: Record<LlmsPlanKey, string> = {
  standard:
    'The review loop (QR ratings, private feedback, alerts, replies, analytics), the digital menu, surveys, links to nine review platforms besides Google, and staff hours.',
  premium:
    'Everything in Standard, plus the loyalty card, Pulse AI reply drafts and AI analytics: the same features that are on during the trial.',
  scale:
    "Every module for any number of branches, plus Google review replies (subject to Google's access approval), one-to-one onboarding and priority support.",
};

/** Catalogue plan for an English plan name ("Standard", "Pro" → scale), or null. */
export function catalogKeyForName(nameEn: string): LlmsPlanKey | null {
  const name = nameEn.trim().toLowerCase();
  return PLAN_CATALOG.find((p) => p.matchNames.includes(name))?.key ?? null;
}

/** Prices from the code catalogue (fresh database or a database error). */
export function catalogLlmsPrices(): LlmsPrices {
  return {
    plans: PLAN_CATALOG.map((p) => ({
      key: p.key,
      nameTr: p.nameTr,
      nameEn: p.nameEn,
      descriptionEn: p.descriptionEn,
      monthlyTry: p.priceTry,
      maxBusinesses: p.maxBusinesses,
      extraTry: p.extraBusinessPriceTry,
      maxExtra: p.maxExtraBusinesses ?? 0,
      contactSales: p.contactSales,
    })),
  };
}

export function formatTl(amount: number): string {
  return `${amount.toLocaleString('en-US')} TL`;
}

function businesses(n: number): string {
  return n === 1 ? '1 business' : `${n} businesses`;
}

function joinAnd(items: string[]): string {
  if (items.length <= 1) return items.join('');
  return `${items.slice(0, -1).join(', ')} and ${items[items.length - 1]}`;
}

function planLabel(p: LlmsPlan): string {
  return p.nameTr && p.nameEn && p.nameTr !== p.nameEn ? `${p.nameTr} (${p.nameEn})` : p.nameTr || p.nameEn;
}

/** Plain word wrap at `width`; continuation lines get `indent`. */
export function wrapText(text: string, width = 95, indent = ''): string {
  // "499 TL/month" never breaks between the number and "TL".
  const words = text
    .split(/\s+/)
    .filter(Boolean)
    .reduce<string[]>((acc, w) => {
      if (/^TL\b/.test(w) && acc.length > 0) acc[acc.length - 1] += ` ${w}`;
      else acc.push(w);
      return acc;
    }, []);
  const lines: string[] = [];
  let line = '';
  for (const word of words) {
    const prefix = lines.length === 0 ? '' : indent;
    if (line && prefix.length + line.length + 1 + word.length > width) {
      lines.push(prefix + line);
      line = word;
    } else {
      line = line ? `${line} ${word}` : word;
    }
  }
  if (line) lines.push((lines.length === 0 ? '' : indent) + line);
  return lines.join('\n');
}

function sellable(prices: LlmsPrices): LlmsPrices {
  return {
    plans: prices.plans.filter(
      (p) => p.contactSales === true || (Number.isFinite(p.monthlyTry) && p.monthlyTry > 0),
    ),
  };
}

const CONTACT_URL = `https://www.buaze.com/en${FRANCHISE_CONTACT_PATH}`;

/** Per-business plan: the price covers one business and each further one costs the same. */
function isPerBusiness(p: LlmsPlan): boolean {
  return !p.contactSales && p.maxBusinesses === 1 && p.extraTry != null && p.extraTry === p.monthlyTry && p.maxExtra > 0;
}

function hasExtras(p: LlmsPlan): p is LlmsPlan & { extraTry: number } {
  return !p.contactSales && p.extraTry != null && p.extraTry > 0 && p.maxExtra > 0 && p.maxBusinesses != null;
}

/** Extra businesses on plans that are not priced per business (every further one costs less than the first). */
function extrasSentence(plans: LlmsPlan[]): string | null {
  const withExtras = plans.filter((p) => hasExtras(p) && !isPerBusiness(p));
  if (withExtras.length === 0) return null;
  const each = joinAnd(withExtras.map((p) => `${formatTl(p.extraTry ?? 0)}/month each on ${p.nameTr} (up to ${p.maxExtra})`));
  return `Extra businesses can be added: ${each}; with yearly payment an extra business costs 10 months.`;
}

function priceText(p: LlmsPlan): string {
  if (p.contactSales) return 'custom price agreed in a meeting, no business limit';
  if (isPerBusiness(p)) return `${formatTl(p.monthlyTry)}/month per business, up to ${businesses(1 + p.maxExtra)} by card`;
  const limit = p.maxBusinesses == null ? 'no business limit' : businesses(p.maxBusinesses);
  return `${formatTl(p.monthlyTry)}/month, ${limit}`;
}

/** Free use after the trial (src/lib/free-tier.ts): what an account keeps when nobody pays. */
const FREE_USE_SENTENCE = {
  en: 'Modules are not sold on their own. Every module except replying to Google reviews is on during the 14-day trial. Without a payment the account is not closed: it continues with free use (QR ratings, private feedback, links to the Google review page, alerts, replies by e-mail and reports) with all its businesses, and the rest turns off until a plan is chosen.',
  tr: 'Modüller tek tek satılmaz. 14 günlük denemede Google yorumlarına yanıt dışındaki bütün modüller açıktır. Ödeme yapılmazsa hesap kapanmaz: bütün işletmeleriyle ücretsiz kullanımda kalır (QR ile puan, özel geri bildirim, Google yorum sayfasına yönlendirme, uyarılar, e-postayla yanıt ve raporlar); diğer özellikler paket seçilene kadar kapanır.',
} as const;

function planLines(prices: LlmsPrices): string {
  const out: string[] = [];
  for (const p of prices.plans) {
    const summary = (p.key ? PLAN_SUMMARY[p.key] : p.descriptionEn.trim()) || '';
    const contact = p.contactSales ? ` Book a meeting: ${CONTACT_URL}` : '';
    out.push(wrapText(`- ${planLabel(p)}: ${priceText(p)}. ${summary}${contact}`.trim(), 95, '  '));
  }
  const extras = extrasSentence(prices.plans);
  if (extras) out.push(wrapText(extras));
  out.push(wrapText(FREE_USE_SENTENCE.en));
  return out.join('\n');
}

function costAnswer(prices: LlmsPrices): string {
  const plans = prices.plans
    .map((p) => {
      const name = p.nameEn || p.nameTr;
      if (p.contactSales) return `${name}: custom price agreed in a meeting`;
      if (isPerBusiness(p)) return `${name} ${formatTl(p.monthlyTry)}/month per business (up to ${businesses(1 + p.maxExtra)} by card)`;
      const limit = p.maxBusinesses == null ? 'no business limit' : businesses(p.maxBusinesses);
      return `${name} ${formatTl(p.monthlyTry)}/month (${limit})`;
    })
    .join('; ');
  const extras = extrasSentence(prices.plans) != null;
  const text = plans
    ? `A 14-day free trial needs no credit card and never charges automatically. Plans: ${plans}. ${extras ? 'Extra businesses are added for a monthly price. ' : ''}A yearly payment equals 10 months. Without a payment the account stays open with free use. Details are on the pricing page.`
    : 'A 14-day free trial needs no credit card and never charges automatically. Plans and prices are on the pricing page.';
  return wrapText(text);
}

const PLAN_SUMMARY_TR: Record<LlmsPlanKey, string> = {
  standard:
    'Yorum akışı (QR ile puan, özel geri bildirim, uyarılar, yanıt, analitik), dijital menü, anketler, Google dışında dokuz yorum platformunun bağlantısı ve mesai takibi.',
  premium:
    'Standart paketindeki her şeye ek olarak sadakat kartı, Pulse AI yanıt taslakları ve AI analitik: denemede açık olan özelliklerin tamamı.',
  scale:
    'Her sayıda şube için bütün modüller, Google erişim onayına bağlı olarak Google yorumlarına yanıt, birebir kurulum desteği ve öncelikli destek.',
};

function tl(amount: number): string {
  return `${amount.toLocaleString('tr-TR')} TL`;
}

function planLinesTr(prices: LlmsPrices): string {
  const out: string[] = [];
  for (const p of prices.plans) {
    const perBusiness = isPerBusiness(p);
    const price = p.contactSales
      ? 'fiyat görüşmede belirlenir, işletme sınırı yok'
      : perBusiness
        ? `işletme başına ayda ${tl(p.monthlyTry)}, kartla en çok ${1 + p.maxExtra} işletme`
        : hasExtras(p)
          ? `${p.maxBusinesses} işletme için ayda ${tl(p.monthlyTry)}; her ek işletme ayda ${tl(p.extraTry)}, kartla en çok ${(p.maxBusinesses ?? 1) + p.maxExtra} işletme`
          : `ayda ${tl(p.monthlyTry)}, ${p.maxBusinesses == null ? 'işletme sınırı yok' : `${p.maxBusinesses} işletme`}`;
    const summary = p.key ? ` ${PLAN_SUMMARY_TR[p.key]}` : '';
    const contact = p.contactSales ? ` Görüşme talebi: https://www.buaze.com/tr${FRANCHISE_CONTACT_PATH}` : '';
    out.push(`- ${p.nameTr || p.nameEn}: ${price}.${summary}${contact}`);
  }
  out.push('', `${FREE_USE_SENTENCE.tr} Yıllık ödeme 10 aylık tutardır; fiyatlara KDV dahildir.`);
  return out.join('\n');
}

/** Plan price lines for /llms-full.txt, one line per plan. */
export function llmsPlanSection(input: LlmsPrices, locale: 'tr' | 'en'): string {
  const prices = sellable(input);
  return locale === 'tr' ? planLinesTr(prices) : planLines(prices);
}

/** What Buaze does not do. One list for llms.txt and the full text. */
export const BUAZE_LIMITS: Record<'tr' | 'en', readonly string[]> = {
  en: [
    "It does not import, edit, hide or delete reviews on Google or any other platform. Buaze stores the businesses' public review links; it is not connected to those platforms' review data.",
    'It does not write reviews. It does not offer discounts, gifts or other rewards for reviews.',
    "Replying to Google reviews from the Buaze panel depends on Google's access approval and is not generally available.",
  ],
  tr: [
    'Google’daki ya da başka bir platformdaki yorumları içeri aktarmaz, düzenlemez, gizlemez ve silmez. Buaze işletmenin herkese açık yorum bağlantılarını tutar; bu platformların yorum verisine bağlı değildir.',
    'Yorum yazmaz. Yorum karşılığında indirim, hediye ya da başka bir ödül sunmaz.',
    'Google yorumlarına panelden yanıt vermek Google’ın erişim onayına bağlıdır ve henüz herkese açık değildir.',
  ],
};

/** The full llms.txt text. Plans with no TL price are left out. */
export function buildLlmsTxt(input: LlmsPrices): string {
  const prices = sellable(input);
  return LLMS_TEMPLATE.replace('{{PLAN_LINES}}', planLines(prices)).replace('{{COST_ANSWER}}', costAnswer(prices));
}

const LLMS_TEMPLATE = `# Buaze — site overview for AI systems

## What is Buaze?
Buaze (www.buaze.com) is a QR feedback and online reputation tool for local businesses:
restaurants and cafés, hotels, clinics, salons, shops and other service businesses.
The business places Buaze QR codes on tables, room cards, counters or delivery bags.
Customers scan the code and rate their visit. They are then sent to the business's chosen
public review page, or they leave private feedback for the business. The business handles
all feedback in one panel, which includes:
- e-mail alerts for low ratings
- Pulse AI reply drafts for feedback (Turkish or English, three tones); a person reads and
  sends each one. Automatic replies to Google reviews are a separate setting: off until the
  business turns it on, and subject to Google's access approval
- analytics, a customer list and a printable branch report for businesses with several locations
- a Google Business Profile page: rating, review count, a 6-item profile checklist, a ready
  Google review link and a "Google profile health" score; an optional AI analysis turns the
  score into a short prioritised to-do list (Premium; Google review texts are not sent to the AI)
- QR menus, surveys and checklists (Denetim Merkezi)
- a digital loyalty card (stamps or points) with no app to install; see below
- staff hours: staff check in and out with a QR code at the door; see below

## How the review flow works
1. The customer scans the QR code and gives a rating from 1 to 5.
2. If the rating meets or exceeds the threshold the business sets (5 stars by default,
   optionally 4), the review page of the business's chosen platform opens.
3. Below that threshold, the customer can first send private feedback to the business.
   The public review link is shown on the same screen.

## What Buaze does not do
${BUAZE_LIMITS.en.map((item) => wrapText(`- ${item}`, 88, '  ')).join('\n')}

## Loyalty card
Customers join the business's stamp or points card from a QR code or NFC tag and keep it on
their phone; there is no app to install. Staff scan the card with their phone at the counter
to add a visit or give a reward, and the card updates at once. One card can be valid in all
branches of a chain. Customers can turn on notifications for two things only: a reward is
ready, and the birthday gift is waiting. Businesses can send a short reminder e-mail to
members who agreed to receive offers and have not visited for a while; every e-mail has a
one-click unsubscribe link. The loyalty card is for visits only and is never linked to
reviews or ratings. Customers can keep all their cards in one free Buaze account.
→ https://www.buaze.com/en/features/loyalty

## Staff hours (Mesai takibi)
Staff scan a QR code at the door with their own phone, only on the way in and on the way out.
The owner prints the code once and it stays the same; an NFC tag can carry the same link. Staff
type their number the first time and the phone remembers it; there is no app to install. When
the check-in button is tapped, the phone's position is read once and compared with the place of
the door; it needs location permission and the position is not stored, only the distance. An
optional tablet at the door shows a changing code and can take the staff number of people without
a phone. The owner sets the working hours, the days the business is closed and a tolerance for
lateness, plans changing shifts week by week (named shifts, copy last week, send by WhatsApp or
print), and sees who is in, late arrivals, missing check-outs, hours worked and the time above the
weekly hours (45 by default), with a summary e-mail every Monday and a table to download.
Employees can have their own staff panel on their phone, opened with an invite link by e-mail or
WhatsApp, a QR code on the owner's screen or a password the owner gives them: today's shift, the
plan of the coming weeks, their hours month by month, and requests for leave and corrected times
that the owner approves or declines. They see only their own records.
No fingerprint or other biometric data is taken, and it does not calculate payroll. It is in every plan with no fee per person and in the 14-day
trial, not in free use.
→ https://www.buaze.com/en/features/attendance

## Review platforms whose links Buaze manages
Google, Yemeksepeti, Getir, Uber Eats Trendyol Go, Tripadvisor, Booking.com, Airbnb, Yandex, Yelp,
Foursquare.

## Plans
14-day free trial, no credit card required, no automatic charge; Pulse AI, AI analytics, the
digital menu, surveys, the loyalty card and staff hours are on during the trial. Card payment is
in Turkish lira (PayNKolay); each payment opens one month or one year, and the account is not
charged again by itself. A yearly payment equals 10 months. Turkish lira prices include VAT; the
English pricing page shows USD for reference with the lira amount next to it.
{{PLAN_LINES}}
Changing the plan or the number of businesses during a paid period keeps the value of the
unused days as extra days on the new period. Data is not deleted when a trial or a paid period
ends.
Current plans and prices: https://www.buaze.com/en/pricing

## Languages
Turkish (primary) and English, for the website, the panel, customer forms, e-mails and AI
drafts.

## Discovery
- Sitemap: https://www.buaze.com/sitemap.xml
- Blog RSS (TR): https://www.buaze.com/tr/blog/rss.xml
- Blog RSS (EN): https://www.buaze.com/en/blog/rss.xml
- Full text of the site for AI systems (English): https://www.buaze.com/llms-full.txt
- Full text of the site for AI systems (Turkish): https://www.buaze.com/tr/llms-full.txt
- Markdown copy of any blog post or help article: add .md to its address, for example
  https://www.buaze.com/en/help/quick-start.md
- Security disclosure: https://www.buaze.com/.well-known/security.txt

## Main pages (every page exists in Turkish /tr/… and English /en/…)
- https://www.buaze.com/tr — homepage
- https://www.buaze.com/tr/features — all features
- https://www.buaze.com/tr/features/review-management — QR feedback and review management
- https://www.buaze.com/tr/features/qr-codes — feedback QR codes per table and per platform (PNG, A5 PDF), print kit (table tent, A6 table card, sticker, check card; optional menu and Wi-Fi QR) and a per-label report of scans and ratings
- https://www.buaze.com/tr/features/google-reviews — Google rating, review count, profile checklist, Google profile health score, Google rating goal with the number of new reviews left, Google review link and a live comparison with nearby businesses of the same kind
- https://www.buaze.com/tr/features/pulse-ai — Pulse AI reply drafts
- https://www.buaze.com/tr/features/analytics-reports — analytics and reports
- https://www.buaze.com/tr/features/menu — QR menu builder; set up from a photo or PDF of an existing menu (items and prices are read, the owner checks them before they are added)
- https://www.buaze.com/tr/features/surveys — QR surveys
- https://www.buaze.com/tr/features/audit-center — checklists and audits (Denetim Merkezi)
- https://www.buaze.com/tr/features/loyalty — digital loyalty card (stamps or points)
- https://www.buaze.com/tr/features/attendance — staff hours: clock-in and clock-out with a fixed QR code at the door, shift plan, late arrivals, weekly report, table download, and a staff panel where employees see their shifts and hours and ask for leave
- https://www.buaze.com/tr/features/multi-location — several businesses in one account: businesses table, branch report, per-location team access
- https://www.buaze.com/tr/how-it-works — how the QR review flow works
- https://www.buaze.com/tr/integrations — review platform links
- https://www.buaze.com/tr/google-compliance — Google's review rules and how the Buaze flow works
- https://www.buaze.com/tr/pricing — plans and prices
- https://www.buaze.com/tr/roi — ROI estimate calculator
- https://www.buaze.com/tr/compare — comparison with static QR codes and spreadsheets
- https://www.buaze.com/tr/solutions — sector pages (restaurants and cafés, delivery, hotels,
  healthcare clinics, beauty salons, retail)
- https://www.buaze.com/tr/solutions/qr-generator — free QR code generator (no account)
- https://www.buaze.com/tr/solutions/google-profile-check — free Google Business Profile check (no account): rating, review count, six profile basics
- https://www.buaze.com/tr/faq — frequently asked questions
- https://www.buaze.com/tr/glossary — glossary: review gating, Place ID, rating threshold, Net
  Promoter Score and other terms, each with a short definition
- https://www.buaze.com/tr/help — help center
- https://www.buaze.com/tr/blog — blog
- https://www.buaze.com/tr/about — about Buaze
- https://www.buaze.com/tr/contact — contact
- Legal: /tr/kvkk, /tr/gizlilik (English: /en/privacy), /tr/cookie, /tr/terms,
  /tr/ticari-ileti, /tr/mesafeli-hizmet-sozlesmesi, /tr/iade-iptal-politikasi,
  /tr/veri-isleyici-sozlesmesi

## Not indexable
- /admin/*, /api/*, /tr/dashboard/*, /en/dashboard/* — signed-in areas and internal APIs
- /r/* — a business's QR review page (one per business, for its customers)
- /tr/auth/*, /en/auth/*, onboarding and team-invite pages

## Short answers (link to the page for details)

### What is Buaze?
A QR feedback and online reputation tool for local businesses. Customers scan a QR code and
rate their visit. They are then sent to the business's chosen review platform, or they leave
private feedback. The business handles the feedback in one panel with alerts, AI reply
drafts and analytics.
→ https://www.buaze.com/en

### Does Buaze hide, filter or delete negative reviews?
No. Buaze cannot edit or remove reviews on any platform and does not try to. Every customer
sees the public review link. Below the rating threshold the business sets, the customer can
first write to the business privately.
→ https://www.buaze.com/en/google-compliance

### Which platforms does Buaze work with?
Buaze keeps the public review links of 10 platforms: Google, Yemeksepeti, Getir, Uber Eats Trendyol
Go, Tripadvisor, Booking.com, Airbnb, Yandex, Yelp and Foursquare. When a rating is at or above the
business's threshold, the review page of the platform it chose opens; below it, the same link stays
under the private form. It does not import those platforms' reviews.
→ https://www.buaze.com/en/integrations

### How does Buaze handle personal data?
- The feedback form shows a KVKK notice and does not ask for marketing consent. Surveys and the
  loyalty card ask for it in a separate box that is off by default.
- IP addresses are anonymised after 90 days.
- The database is hosted in the EU (Frankfurt). Some service providers are in the US; they
  are listed in the data processing agreement.
- Feedback text is sent to an AI provider (Anthropic, with OpenAI as a backup) for reply drafts,
  feedback summaries, analytics topics and the weekly summary. Replies are checked by it before they are sent.
→ https://www.buaze.com/en/kvkk

### What does Buaze cost?
{{COST_ANSWER}}
→ https://www.buaze.com/en/pricing

## Contact
- Website: https://www.buaze.com
- E-mail: support@buaze.com
- Location: Istanbul, Türkiye
- Support hours: weekdays 09:00–18:00 (Turkey time); replies usually within one business day
- Last updated: 2026-12-24
`;
