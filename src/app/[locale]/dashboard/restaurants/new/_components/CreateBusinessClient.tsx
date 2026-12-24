'use client';

// "İşletme ekle": one question, "İşletmenizin adı". A Google search (one billed
// call per press, never while typing, CLAUDE.md §5.1.2) fills name, address,
// sector and the review page; "elle ekleyeyim" asks for name and sector only.
// Then one short screen to confirm, and the finished screen with the QR code.
// The page address is made from the name; e-mail, phone, colour and the other
// platforms have a sensible default and live in the settings.

import { useCallback, useRef, useState, type FormEvent } from 'react';
import { useRouter } from 'next/navigation';
import { Loader2, Printer, Search } from 'lucide-react';
import { AlertBanner, Field, PageHeader, PulseSelect } from '@/components/ui';
import {
  WIZARD_BACK_CLASS,
  WIZARD_NEXT_CLASS,
  WizardDone,
  WizardDraftNote,
  WizardFooter,
  WizardPanel,
} from '@/components/ui/WizardSteps';
import { useStepHistory } from '@/components/ui/useStepHistory';
import { useWizardDraft } from '@/components/ui/useWizardDraft';
import { PrintKitDialog } from '@/components/panel/qr/PrintKitDialog';
import { QrGlyph } from '@/components/panel/qr/QrGlyph';
import { ACTIVE_BUSINESS_STORAGE_KEY } from '@/lib/active-business';
import { businessSlugCandidates } from '@/lib/create-business-wizard';
import { cityFromAddress, guessSectorFromCategory } from '@/lib/onboarding/place-prefill';
import { reviewQrUrl } from '@/lib/qr-link';
import { getSectorById, getSectorByLabel, SECTORS } from '@/lib/sectors';
import { SITE_URL } from '@/lib/site';
import type { Locale } from '@/lib/translations';

interface Props {
  locale: Locale;
  initialNotificationEmail: string;
}

interface PlaceResult {
  placeId: string;
  displayName: string;
  formattedAddress: string | null;
  /** Google's own category ("Kafe"); used once to suggest the sector. */
  category?: string | null;
}

interface BusinessForm {
  name: string;
  /** Stored sector label; empty until picked. */
  category: string;
  address: string;
  /** Set when the business was picked from Google. */
  placeId: string | null;
}

/** What is kept in this browser: the owner's own typing, nothing Google sent. */
interface Draft {
  query: string;
  manual: { name: string; category: string } | null;
}

interface Created {
  id: string;
  name: string;
  slug: string;
}

const EMPTY: BusinessForm = { name: '', category: '', address: '', placeId: null };
const NAME_MAX = 120;

const TEXT_ACTION =
  'inline-flex min-h-[44px] items-center rounded-full text-[14px] text-pn-ink underline underline-offset-4 outline-none focus-visible:ring-2 focus-visible:ring-pn-accent';

export default function CreateBusinessClient({ locale, initialNotificationEmail }: Props) {
  const tr = locale === 'tr';
  const router = useRouter();

  const [step, setStep] = useState<0 | 1>(0);
  const [query, setQuery] = useState('');
  const [queryError, setQueryError] = useState('');
  const [searching, setSearching] = useState(false);
  const [searchNote, setSearchNote] = useState('');
  const [places, setPlaces] = useState<PlaceResult[] | null>(null);

  const [form, setForm] = useState<BusinessForm>(EMPTY);
  const [errors, setErrors] = useState<{ name?: string; category?: string }>({});
  const [failure, setFailure] = useState('');
  const [creating, setCreating] = useState(false);
  const [created, setCreated] = useState<Created | null>(null);
  const [printing, setPrinting] = useState(false);

  const queryRef = useRef<HTMLInputElement>(null);
  const nameRef = useRef<HTMLInputElement>(null);
  const sectorRef = useRef<HTMLDivElement>(null);
  const resultsRef = useRef<HTMLDivElement>(null);
  const heading = useRef<HTMLHeadingElement | null>(null);

  const go = useCallback((to: 0 | 1) => {
    setStep(to);
    setFailure('');
    window.requestAnimationFrame(() => {
      heading.current?.focus({ preventScroll: true });
      heading.current?.closest('[data-new-business]')?.scrollIntoView({ block: 'start' });
    });
  }, []);

  const { leave } = useStepHistory({
    step,
    goTo: (to) => {
      if (to < step && !creating) go(0);
    },
    active: created === null,
  });

  const draft: Draft = { query, manual: step === 1 && !form.placeId ? { name: form.name, category: form.category } : null };
  const draftText = JSON.stringify(draft);
  const kept = useWizardDraft<string>({
    name: 'new-business',
    version: 1,
    value: draftText,
    active: created === null && (query.trim() !== '' || draft.manual !== null),
    restore: (text) => {
      let value: Partial<Draft> | null = null;
      try {
        value = JSON.parse(text) as Partial<Draft>;
      } catch {
        return false;
      }
      if (!value || typeof value.query !== 'string') return false;
      setQuery(value.query.slice(0, NAME_MAX));
      const manual = value.manual;
      if (manual && typeof manual.name === 'string' && typeof manual.category === 'string') {
        setForm({ ...EMPTY, name: manual.name.slice(0, NAME_MAX), category: getSectorByLabel(manual.category) ? manual.category : '' });
        setStep(1);
      }
      return true;
    },
  });

  const byHand = () => {
    setForm((prev) => ({ ...EMPTY, name: query.trim() || prev.name, category: prev.placeId ? '' : prev.category }));
    setErrors({});
    go(1);
  };

  const search = async (event: FormEvent) => {
    event.preventDefault();
    if (searching) return;
    const text = query.trim();
    if (text.length < 2) {
      setQueryError(tr ? 'İşletmenizin adını yazın.' : 'Write the name of your business.');
      queryRef.current?.focus();
      return;
    }
    setSearching(true);
    setSearchNote('');
    try {
      const res = await fetch('/api/google/places/search', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ query: text, locale }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setPlaces(null);
        setSearchNote(
          data?.code === 'GOOGLE_PLACES_NOT_CONFIGURED'
            ? tr
              ? 'Google araması şu an kullanılamıyor. İşletmenizi elle ekleyin, Google sayfanızı sonra bağlarsınız.'
              : 'Google search is not available right now. Add your business by hand and connect its Google page later.'
            : typeof data?.error === 'string' && data.error
              ? data.error
              : tr
                ? 'Arama tamamlanamadı. Yeniden deneyin ya da elle ekleyin.'
                : 'The search did not finish. Try again or add it by hand.',
        );
        return;
      }
      const list: PlaceResult[] = Array.isArray(data?.places) ? data.places : [];
      setPlaces(list);
      // The phone's keyboard covers the answers: put it away and show them.
      if (list.length > 0) {
        if (window.matchMedia('(pointer: coarse)').matches) queryRef.current?.blur();
        window.requestAnimationFrame(() => resultsRef.current?.scrollIntoView({ block: 'center' }));
      }
      if (list.length === 0) {
        setSearchNote(
          tr ? 'Google’da bulunamadı. Şehrini ekleyip yeniden arayın ya da elle ekleyin.' : 'Not found on Google. Add the city and search again, or add it by hand.',
        );
      }
    } catch {
      setPlaces(null);
      setSearchNote(tr ? 'Bağlantı kurulamadı. Yeniden deneyin.' : 'No connection. Try again.');
    } finally {
      setSearching(false);
    }
  };

  const pick = (place: PlaceResult) => {
    setForm({
      name: place.displayName.slice(0, NAME_MAX),
      category: getSectorById(guessSectorFromCategory(place.category))?.label ?? '',
      address: place.formattedAddress ?? '',
      placeId: place.placeId,
    });
    setErrors({});
    go(1);
  };

  const create = async (event: FormEvent) => {
    event.preventDefault();
    if (creating) return;
    const name = form.name.trim();
    const missing = {
      name: name.length < 2 ? (tr ? 'İşletmenizin adını yazın.' : 'Write the name of your business.') : undefined,
      category: form.category ? undefined : tr ? 'Sektörünüzü seçin.' : 'Pick your sector.',
    };
    if (missing.name || missing.category) {
      setErrors(missing);
      if (missing.name) nameRef.current?.focus();
      else sectorRef.current?.querySelector('button')?.focus();
      return;
    }
    setCreating(true);
    setFailure('');
    try {
      const body = {
        name,
        category: form.category,
        notificationEmail: initialNotificationEmail,
        primaryColor: '#111110',
        address: form.address.trim(),
        city: cityFromAddress(form.address) ?? undefined,
        ...(form.placeId ? { googlePlaceId: form.placeId, googleReviewUrl: form.placeId } : {}),
      };
      for (const slug of businessSlugCandidates(name)) {
        const res = await fetch('/api/restaurants', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ ...body, slug }),
        });
        // The address belongs to another business: the next one has a number.
        if (res.status === 409) continue;
        const data = await res.json().catch(() => null);
        if (!res.ok || typeof data?.id !== 'string') {
          setFailure(failureText(data, res.status, tr));
          return;
        }
        // The general code, so it already stands in the QR list. The finished
        // screen draws the same code by itself when this fails.
        await fetch(`/api/restaurants/${data.id}/qr/history`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ labels: [null], platform: null, dark: null, light: null }),
        }).catch(() => undefined);
        try {
          window.localStorage.setItem(ACTIVE_BUSINESS_STORAGE_KEY, data.id);
        } catch {
          /* storage blocked: the panel link carries the business */
        }
        kept.clear();
        await leave();
        setCreated({ id: data.id, name, slug: typeof data.slug === 'string' ? data.slug : slug });
        window.requestAnimationFrame(() => {
          heading.current?.focus({ preventScroll: true });
          heading.current?.closest('[data-new-business]')?.scrollIntoView({ block: 'start' });
        });
        return;
      }
      setFailure(tr ? 'İşletme eklenemedi. Yeniden deneyin.' : 'The business could not be added. Try again.');
    } catch {
      setFailure(tr ? 'Bağlantı kurulamadı. Yeniden deneyin.' : 'No connection. Try again.');
    } finally {
      setCreating(false);
    }
  };

  const header = (
    <PageHeader
      trail={[{ label: tr ? 'İşletmeler' : 'Businesses', href: `/${locale}/dashboard/restaurants` }]}
      title={tr ? 'İşletme ekle' : 'Add business'}
    />
  );
  const setHeading = (el: HTMLHeadingElement | null) => {
    heading.current = el;
  };

  if (created) {
    const qrUrl = reviewQrUrl(SITE_URL, created.slug, { table: null, platform: null });
    return (
      <div data-new-business="" className={WRAPPER}>
        <WizardDone
          headingRef={setHeading}
          title={tr ? `${created.name} eklendi` : `${created.name} is added`}
          description={
            tr
              ? 'QR kodu hazır. Masaya ya da kasaya koyun, okutan müşteri puan verir.'
              : 'Its QR code is ready. Put it on a table or at the counter; customers who scan it leave a rating.'
          }
          actions={
            <>
              <button type="button" onClick={() => setPrinting(true)} className="bz-btn-primary">
                <Printer size={16} aria-hidden="true" />
                {tr ? 'Masa kartını yazdır' : 'Print the table card'}
              </button>
              <button
                type="button"
                className="bz-btn"
                onClick={() => {
                  router.push(`/${locale}/dashboard?restaurantId=${created.id}`);
                  // The switcher has to learn about the new business.
                  router.refresh();
                }}
              >
                {tr ? 'Panele geç' : 'Go to the panel'}
              </button>
            </>
          }
        >
          <QrGlyph
            url={qrUrl}
            label={tr ? `${created.name} QR kodu` : `${created.name} QR code`}
            className="mx-auto w-[200px] rounded-[16px] ring-1 ring-pn-line"
          />
        </WizardDone>
        {printing && (
          <PrintKitDialog
            targets={[{ id: 'general', label: null, qrUrl }]}
            restaurant={{ id: created.id, name: created.name, slug: created.slug, primaryColor: '#111110', menuAvailable: false }}
            locale={tr ? 'tr' : 'en'}
            onClose={() => setPrinting(false)}
            onPrinted={() => {
              void fetch(`/api/restaurants/${created.id}/activation`, {
                method: 'PATCH',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ action: 'mark_qr_printed' }),
              }).catch(() => undefined);
            }}
          />
        )}
      </div>
    );
  }

  return (
    <div data-new-business="" className={WRAPPER}>
      {header}
      {kept.restored && (
        <WizardDraftNote
          locale={tr ? 'tr' : 'en'}
          onRestart={() => {
            kept.clear();
            setQuery('');
            setForm(EMPTY);
            setErrors({});
            setPlaces(null);
            setSearchNote('');
            if (step !== 0) go(0);
          }}
        />
      )}

      {step === 0 ? (
        <WizardPanel>
          <form onSubmit={search}>
            <Field
              label={
                <span ref={setHeading as (el: HTMLSpanElement | null) => void} tabIndex={-1} className="pn-card-title outline-none">
                  {tr ? 'İşletmenizin adı' : 'The name of your business'}
                </span>
              }
              hint={tr ? 'Google’da bulup bilgilerini dolduralım. Şehrini de yazarsanız kolaylaşır.' : 'We look it up on Google and fill in the details. Adding the city helps.'}
              error={queryError || undefined}
            >
              <input
                ref={queryRef}
                className="bz-input w-full"
                value={query}
                maxLength={NAME_MAX}
                autoComplete="organization"
                enterKeyHint="search"
                placeholder={tr ? 'Kahve Durağı Kadıköy' : 'Coffee Corner Istanbul'}
                onChange={(e) => {
                  setQuery(e.target.value);
                  setQueryError('');
                  setSearchNote('');
                }}
              />
            </Field>
            <div className="mt-4 flex flex-wrap items-center gap-x-5 gap-y-1">
              <button type="submit" disabled={searching} aria-busy={searching || undefined} className={places?.length ? 'bz-btn' : 'bz-btn-primary'}>
                {searching ? <Loader2 size={16} className="animate-spin" aria-hidden="true" /> : <Search size={16} aria-hidden="true" />}
                {tr ? 'Google’da ara' : 'Search on Google'}
              </button>
              <button type="button" onClick={byHand} className={TEXT_ACTION}>
                {tr ? 'Google’da yok, elle ekleyeyim' : 'It is not on Google, add it by hand'}
              </button>
            </div>
          </form>

          <div aria-live="polite">
            {searchNote && <p className="mt-4 text-[14px] leading-[1.5] text-pn-ink">{searchNote}</p>}
            {places && places.length > 0 && (
              <div ref={resultsRef} className="mt-6">
                <h3 className="text-[15px] font-medium text-pn-ink">{tr ? 'Hangisi sizin?' : 'Which one is yours?'}</h3>
                <ul className="pn-list mt-1">
                  {places.map((place) => (
                    <li key={place.placeId}>
                      <button type="button" onClick={() => pick(place)} className="pn-list-row w-[calc(100%+24px)] text-left">
                        <span className="min-w-0 flex-1">
                          <span className="block text-[15px] font-medium text-pn-ink">{place.displayName}</span>
                          {place.formattedAddress && (
                            <span className="mt-0.5 line-clamp-2 block text-[13px] leading-[1.45] text-pn-muted">{place.formattedAddress}</span>
                          )}
                        </span>
                        <span className="shrink-0 text-[14px] text-pn-ink underline underline-offset-4">{tr ? 'Seç' : 'Pick'}</span>
                      </button>
                    </li>
                  ))}
                </ul>
                <p className="mt-2 text-[13px] text-pn-muted">Google Maps</p>
              </div>
            )}
          </div>
        </WizardPanel>
      ) : (
        <form onSubmit={create} noValidate className="space-y-3">
          <WizardPanel
            headingRef={setHeading}
            title={form.placeId ? (tr ? 'Bilgiler doğru mu?' : 'Is this right?') : tr ? 'İşletmeniz' : 'Your business'}
            description={
              form.placeId
                ? tr
                  ? 'Google yorum sayfanız kendiliğinden bağlanacak.'
                  : 'Its Google review page will be connected.'
                : tr
                  ? 'Google sayfanızı sonra Platform bağlantıları’ndan ekleyebilirsiniz.'
                  : 'You can add its Google page later under Platform links.'
            }
          >
            <div className="max-w-[560px] space-y-5">
              <Field label={tr ? 'Adı' : 'Name'} error={errors.name}>
                <input
                  ref={nameRef}
                  className="bz-input w-full"
                  value={form.name}
                  maxLength={NAME_MAX}
                  autoComplete="organization"
                  onChange={(e) => {
                    setForm((prev) => ({ ...prev, name: e.target.value }));
                    setErrors((prev) => ({ ...prev, name: undefined }));
                  }}
                />
              </Field>
              <div ref={sectorRef}>
                <Field label={tr ? 'Sektör' : 'Sector'} error={errors.category}>
                  <PulseSelect
                    className="w-full"
                    value={form.category}
                    placeholder={tr ? 'Seçin' : 'Pick one'}
                    onChange={(category) => {
                      setForm((prev) => ({ ...prev, category }));
                      setErrors((prev) => ({ ...prev, category: undefined }));
                    }}
                    options={SECTORS.map((sector) => ({ value: sector.label, label: sector.display[tr ? 'tr' : 'en'] }))}
                  />
                </Field>
              </div>
              {form.placeId && (
                <Field label={tr ? 'Adres (isteğe bağlı)' : 'Address (optional)'}>
                  <input
                    className="bz-input w-full"
                    value={form.address}
                    maxLength={500}
                    autoComplete="street-address"
                    onChange={(e) => setForm((prev) => ({ ...prev, address: e.target.value }))}
                  />
                </Field>
              )}
              <p className="break-words text-[13px] leading-[1.5] text-pn-muted">
                {tr
                  ? `Düşük puan uyarıları ${initialNotificationEmail} adresine gider. İşletme ayarlarından değiştirebilirsiniz.`
                  : `Low rating alerts go to ${initialNotificationEmail}. You can change this in the business settings.`}
              </p>
            </div>
          </WizardPanel>
          {failure && (
            <AlertBanner kind="danger" onDismiss={() => setFailure('')}>
              {failure}
            </AlertBanner>
          )}
          <WizardFooter>
            <button type="button" onClick={() => window.history.back()} disabled={creating} className={WIZARD_BACK_CLASS}>
              {tr ? 'Geri' : 'Back'}
            </button>
            <span className="hidden flex-1 sm:block" />
            <button type="submit" disabled={creating} aria-busy={creating || undefined} className={WIZARD_NEXT_CLASS}>
              {creating && <Loader2 size={16} className="animate-spin" aria-hidden="true" />}
              {tr ? 'İşletmeyi ekle' : 'Add the business'}
            </button>
          </WizardFooter>
        </form>
      )}
    </div>
  );
}

const WRAPPER = 'mx-auto max-w-[920px] scroll-mt-20 space-y-3 px-4 py-6 sm:px-7 lg:pb-8 lg:pt-4';

function failureText(data: Record<string, unknown> | null, status: number, tr: boolean): string {
  if (data?.code === 'PLAN_BUSINESS_LIMIT') {
    const message = tr ? data.error : data.errorEn;
    if (typeof message === 'string' && message) return message;
  }
  if (status === 403) return tr ? 'Bu hesapla yeni işletme ekleyemezsiniz.' : 'This account cannot add businesses.';
  if (data?.error === 'validation_error') {
    return tr ? 'Ad ya da adres çok uzun. Kısaltıp yeniden deneyin.' : 'The name or address is too long. Shorten it and try again.';
  }
  return tr ? 'İşletme eklenemedi. Yeniden deneyin.' : 'The business could not be added. Try again.';
}
