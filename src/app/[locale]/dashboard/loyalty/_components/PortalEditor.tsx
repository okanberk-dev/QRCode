'use client';

// "Müşteri paneli" tab (CLAUDE.md §61): the business designs the page its
// customers see at /l/<slug>: theme, logo, cover, welcome text, offers,
// which contact details show, and the data-controller details for the legal
// texts. The phone beside the form (behind "Önizle" on a phone) is the real
// renderer (LoyaltyPortalFrame).
import { useMemo, useRef, useState } from 'react';
import { ChevronDown, ImagePlus, Loader2, MoreHorizontal, Plus } from 'lucide-react';
import { APSwitch, Field, Modal, PulseMenu, PulseMenuDivider, PulseMenuItem } from '@/components/ui';
import { WizardFooter } from '@/components/ui/WizardSteps';
import LoyaltyPortalFrame from '@/components/loyalty/LoyaltyPortalFrame';
import GoogleJoinButton from '@/components/loyalty/GoogleJoinButton';
import LoyaltyCardFace from '@/components/loyalty/LoyaltyCardFace';
import PortalRewardsInfo from '@/components/loyalty/PortalRewardsInfo';
import '@/components/loyalty/customer/customer.css';
import { activeRewards, earnRuleLine, joinLine } from '@/lib/loyalty';
import { PORTAL_LIMITS as P, portalPalette, type LoyaltyPortal, type PortalTheme } from '@/lib/loyalty-portal';
import type { PortalBusinessDto } from '@/lib/loyalty-server';
import { useUnsavedGuard } from '../../surveys/_components/useUnsavedGuard';
import { Labelled } from './ProgramFields';
import { loyaltyFetch, loyaltyMessage, type ProgramDto } from './loyalty-client';

interface Props {
  locale: 'tr' | 'en';
  restaurantId: string;
  program: ProgramDto;
  business: PortalBusinessDto | null;
  baseUrl: string;
  canManage: boolean;
  onSaved: (program: ProgramDto) => void;
}

const THEMES: Array<{ id: PortalTheme; tr: string; en: string }> = [
  { id: 'light', tr: 'Açık', en: 'Light' },
  { id: 'brand', tr: 'Marka rengi', en: 'Brand colour' },
  { id: 'dark', tr: 'Koyu', en: 'Dark' },
];

function emptyOffer(i: number) {
  return { id: `offer-${Date.now().toString(36)}-${i}`, title: '', body: '', badge: null as string | null };
}

export default function PortalEditor({ locale, restaurantId, program, business, baseUrl, canManage, onSaved }: Props) {
  const tr = locale === 'tr';
  const [draft, setDraft] = useState<LoyaltyPortal>(program.portal);
  const [saved, setSaved] = useState<LoyaltyPortal>(program.portal);
  const [busy, setBusy] = useState(false);
  const [uploading, setUploading] = useState<null | 'logo' | 'cover'>(null);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const logoInput = useRef<HTMLInputElement>(null);
  const coverInput = useRef<HTMLInputElement>(null);
  const dirty = useMemo(() => JSON.stringify(draft) !== JSON.stringify(saved), [draft, saved]);
  const { dialog } = useUnsavedGuard(dirty, locale);
  const [previewOpen, setPreviewOpen] = useState(false);
  const pageUrl = `${baseUrl}/l/${program.slug}`;

  const set = <K extends keyof LoyaltyPortal>(key: K, value: LoyaltyPortal[K]) => {
    setNotice(null);
    setError(null);
    setDraft((d) => ({ ...d, [key]: value }));
  };

  const upload = async (kind: 'logo' | 'cover', file: File | undefined) => {
    if (!file) return;
    setUploading(kind);
    setError(null);
    try {
      const body = new FormData();
      body.append('file', file);
      const res = await fetch(`/api/restaurants/${restaurantId}/loyalty/portal/image?kind=${kind}`, { method: 'POST', body });
      const data = (await res.json().catch(() => null)) as { url?: string; code?: string } | null;
      if (!res.ok || !data?.url) throw Object.assign(new Error('upload'), { code: data?.code ?? 'IMAGE_UNPROCESSABLE' });
      set(kind === 'logo' ? 'logoUrl' : 'coverUrl', data.url);
    } catch (err) {
      const code = (err as { code?: string }).code ?? 'IMAGE_UNPROCESSABLE';
      setError(loyaltyMessageFromCode(code, locale));
    } finally {
      setUploading(null);
      if (logoInput.current) logoInput.current.value = '';
      if (coverInput.current) coverInput.current.value = '';
    }
  };

  const save = async () => {
    setBusy(true);
    setError(null);
    setNotice(null);
    try {
      const offers = draft.offers.filter((o) => o.title.trim());
      const { program: next } = await loyaltyFetch<{ program: ProgramDto }>(`/api/restaurants/${restaurantId}/loyalty/portal`, {
        method: 'PUT',
        body: JSON.stringify({
          theme: draft.theme,
          logoUrl: draft.logoUrl,
          coverUrl: draft.coverUrl,
          headline: draft.headline?.trim() || null,
          welcome: draft.welcome?.trim() || null,
          offers: offers.map((o) => ({ id: o.id, title: o.title.trim(), body: o.body.trim(), badge: o.badge?.trim() || null })),
          showMenu: draft.showMenu,
          showContact: draft.showContact,
          showSocial: draft.showSocial,
          legalName: draft.legalName?.trim() || null,
          legalAddress: draft.legalAddress?.trim() || null,
          legalEmail: draft.legalEmail?.trim() || null,
        }),
      });
      setDraft(next.portal);
      setSaved(next.portal);
      onSaved(next);
      setNotice(tr ? 'Kaydedildi, müşterileriniz görüyor.' : 'Saved; customers see it.');
    } catch (err) {
      setError(loyaltyMessage(err, locale));
    } finally {
      setBusy(false);
    }
  };

  const moveOffer = (i: number, dir: -1 | 1) => {
    const j = i + dir;
    if (j < 0 || j >= draft.offers.length) return;
    const next = [...draft.offers];
    [next[i], next[j]] = [next[j], next[i]];
    set('offers', next);
  };

  const card = 'bz-card p-5 sm:p-6';
  const disabled = !canManage;
  const setOffer = (index: number, patch: Partial<LoyaltyPortal['offers'][number]>) =>
    set('offers', draft.offers.map((o, i) => (i === index ? { ...o, ...patch } : o)));

  const previewBusiness = business ?? {
    name: '',
    menuUrl: null,
    address: null,
    phone: null,
    website: null,
    instagramUrl: null,
    facebookUrl: null,
    whatsappUrl: null,
  };

  const line = joinLine(program, locale);

  const phone = (
    <div className="mx-auto h-[min(680px,calc(100dvh-190px))] min-h-[420px] w-full max-w-[340px] overflow-hidden rounded-[36px] border-[8px] border-pn-ink bg-pn-ink">
      <div className="h-full overflow-y-auto overscroll-contain rounded-[28px] [scrollbar-width:none]">
        <LoyaltyPortalFrame
          locale={locale}
          slug={program.slug}
          portal={draft}
          business={previewBusiness}
          accentColor={program.accentColor}
          programName={program.name}
          stampShape={program.stampShape}
          preview
          info={
            <PortalRewardsInfo
              locale={locale}
              kind={program.kind}
              earnLine={earnRuleLine(program, locale)}
              rewards={activeRewards(program.rewards)}
              birthdayReward={program.birthdayReward}
              tiers={program.tiers}
              terms={program.terms}
            />
          }
        >
          <div>
            {line && <p className="mb-5 mt-4 text-balance text-center text-[19px] font-semibold leading-[1.3] tracking-[-0.02em]">{line}</p>}
            <GoogleJoinButton label={tr ? 'Google ile katıl' : 'Join with Google'} tabIndex={-1} />
          </div>
          <LoyaltyCardFace
            businessName={previewBusiness.name}
            programName={program.name}
            kind={program.kind}
            balance={program.welcomeBonus}
            rewards={program.rewards}
            accentColor={program.accentColor}
            stampShape={program.stampShape}
            logoUrl={draft.logoUrl}
            status={tr ? 'Kartınız böyle görünecek' : 'Your card will look like this'}
            locale={locale}
          />
        </LoyaltyPortalFrame>
      </div>
    </div>
  );
  const openPage = (
    <a href={pageUrl} target="_blank" rel="noopener" className="inline-flex min-h-[44px] items-center text-[14px] text-pn-ink underline underline-offset-4">
      {tr ? 'Yayındaki sayfayı aç' : 'Open the live page'}
    </a>
  );

  return (
    <div className="grid grid-cols-1 gap-3 lg:grid-cols-[minmax(0,1fr)_360px] lg:items-start">
      <div className="min-w-0 space-y-3">
        <div className="flex flex-wrap items-center gap-x-4 gap-y-1 lg:hidden">
          <button type="button" className="bz-btn" onClick={() => setPreviewOpen(true)}>
            {tr ? 'Önizle' : 'Preview'}
          </button>
          {openPage}
        </div>
        {!canManage && (
          <p className="px-1 text-[14px] text-pn-muted">{tr ? 'Bu sayfayı işletme sahibi ya da yönetici düzenler.' : 'The owner or a manager edits this page.'}</p>
        )}

        <section className={card} aria-labelledby="portal-look">
          <h2 id="portal-look" className="pn-card-title mb-5 text-pn-ink">
            {tr ? 'Görünüm' : 'Look'}
          </h2>
          <div className="space-y-6">
            <Labelled label={tr ? 'Zemin' : 'Background'} hint={tr ? 'Üst alan, Program bölümündeki kart renginizi kullanır.' : 'The top of the page uses the card colour from Program.'}>
              <div className="grid max-w-[460px] grid-cols-3 items-start gap-2 sm:gap-3" role="radiogroup" aria-label={tr ? 'Zemin' : 'Background'}>
                {THEMES.map((th) => {
                  const pal = portalPalette(th.id, program.accentColor);
                  const on = draft.theme === th.id;
                  return (
                    <button
                      key={th.id}
                      type="button"
                      role="radio"
                      aria-checked={on}
                      disabled={disabled}
                      onClick={() => set('theme', th.id)}
                      className="rounded-[16px] text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-pn-accent focus-visible:ring-offset-2"
                    >
                      <span
                        aria-hidden="true"
                        className={`block h-[72px] overflow-hidden rounded-[14px] shadow-[inset_0_0_0_1px_rgba(17,17,16,0.12)] ${on ? 'outline outline-2 outline-offset-2 outline-pn-ink' : ''}`}
                        style={{ background: pal.bg }}
                      >
                        <span className="block h-7" style={{ background: pal.band }} />
                        <span className="mx-2 mt-2 block h-6 rounded-[7px]" style={{ background: pal.surface, border: `1px solid ${pal.border}` }} />
                      </span>
                      <span className={`mt-2 block text-[13px] leading-[1.35] ${on ? 'font-medium text-pn-ink' : 'text-pn-muted'}`}>{tr ? th.tr : th.en}</span>
                    </button>
                  );
                })}
              </div>
            </Labelled>
            <div className="grid grid-cols-1 gap-6 sm:grid-cols-2">
              <ImageField
                tr={tr}
                title="Logo"
                hintText={tr ? 'Kare olsun.' : 'Square.'}
                url={draft.logoUrl}
                square
                busy={uploading === 'logo'}
                disabled={disabled}
                inputRef={logoInput}
                onPick={(f) => void upload('logo', f)}
                onRemove={() => set('logoUrl', null)}
              />
              <ImageField
                tr={tr}
                title={tr ? 'Kapak fotoğrafı' : 'Cover photo'}
                hintText={tr ? 'Yatay bir fotoğraf: mekânınız ya da ürününüz.' : 'A wide photo: your place or product.'}
                url={draft.coverUrl}
                busy={uploading === 'cover'}
                disabled={disabled}
                inputRef={coverInput}
                onPick={(f) => void upload('cover', f)}
                onRemove={() => set('coverUrl', null)}
              />
            </div>
          </div>
        </section>

        <section className={card} aria-labelledby="portal-words">
          <h2 id="portal-words" className="pn-card-title mb-5 text-pn-ink">
            {tr ? 'Karşılama' : 'Welcome'}
          </h2>
          <div className="space-y-5">
            <Field label={tr ? 'Başlık (isteğe bağlı)' : 'Headline (optional)'} htmlFor="portal-headline">
              <input
                id="portal-headline"
                value={draft.headline ?? ''}
                maxLength={P.headlineMax}
                disabled={disabled}
                onChange={(e) => set('headline', e.target.value)}
                className="bz-input w-full"
                placeholder={program.name}
              />
            </Field>
            <Field label={tr ? 'Karşılama metni (isteğe bağlı)' : 'Welcome text (optional)'} htmlFor="portal-welcome">
              <textarea
                id="portal-welcome"
                value={draft.welcome ?? ''}
                maxLength={P.welcomeMax}
                disabled={disabled}
                rows={3}
                onChange={(e) => set('welcome', e.target.value)}
                className="bz-input w-full"
                placeholder={tr ? 'Mahallemize hoş geldiniz. Her kahvenize bir damga.' : 'Welcome. A stamp for every coffee.'}
              />
            </Field>
            {(draft.welcome ?? '').length > P.welcomeMax * 0.8 && (
              <p className="!mt-1 text-right text-[13px] tabular-nums text-pn-muted">
                {(draft.welcome ?? '').length}/{P.welcomeMax}
              </p>
            )}
          </div>
        </section>

        <section className={card} aria-labelledby="portal-offers">
          <h2 id="portal-offers" className="pn-card-title text-pn-ink">
            {tr ? 'Duyurular' : 'News'}
          </h2>
          <p className="mt-1 max-w-[60ch] text-[14px] leading-[1.55] text-pn-muted">
            {tr ? 'Yeni ürün, haftanın menüsü, mutlu saatler. Yorum karşılığında bir şey vaat etmeyin.' : 'A new product, this week’s menu, happy hour. Never promise anything for a review.'}
          </p>
          {draft.offers.length > 0 && (
            <ul className="pn-list mt-2">
              {draft.offers.map((o, i) => (
                <li key={o.id} className="grid grid-cols-[minmax(0,1fr)_44px] gap-2 py-4 sm:grid-cols-[minmax(0,1fr)_150px_44px]">
                  <input
                    value={o.title}
                    maxLength={P.offerTitleMax}
                    disabled={disabled}
                    onChange={(e) => setOffer(i, { title: e.target.value })}
                    className="bz-input min-w-0"
                    placeholder={tr ? 'Başlık' : 'Title'}
                    aria-label={tr ? `${i + 1}. duyurunun başlığı` : `News ${i + 1}: title`}
                  />
                  <input
                    value={o.badge ?? ''}
                    maxLength={P.badgeMax}
                    disabled={disabled}
                    onChange={(e) => setOffer(i, { badge: e.target.value || null })}
                    className="bz-input min-w-0 max-sm:order-last max-sm:col-span-2 max-sm:max-w-[180px]"
                    placeholder={tr ? 'Etiket: Yeni' : 'Label: New'}
                    aria-label={tr ? `${i + 1}. duyurunun etiketi` : `News ${i + 1}: label`}
                  />
                  <PulseMenu
                    trigger={
                      <button type="button" className="pn-quiet-btn" disabled={disabled} aria-label={tr ? `${i + 1}. duyuru için işlemler` : `Actions for news ${i + 1}`}>
                        <MoreHorizontal size={19} aria-hidden="true" />
                      </button>
                    }
                  >
                    <PulseMenuItem disabled={i === 0} onSelect={() => moveOffer(i, -1)}>
                      {tr ? 'Yukarı taşı' : 'Move up'}
                    </PulseMenuItem>
                    <PulseMenuItem disabled={i === draft.offers.length - 1} onSelect={() => moveOffer(i, 1)}>
                      {tr ? 'Aşağı taşı' : 'Move down'}
                    </PulseMenuItem>
                    <PulseMenuDivider />
                    <PulseMenuItem danger onSelect={() => set('offers', draft.offers.filter((_, j) => j !== i))}>
                      {tr ? 'Duyuruyu sil' : 'Delete'}
                    </PulseMenuItem>
                  </PulseMenu>
                  <textarea
                    value={o.body}
                    maxLength={P.offerBodyMax}
                    disabled={disabled}
                    rows={2}
                    onChange={(e) => setOffer(i, { body: e.target.value })}
                    className="bz-input col-span-2 !min-h-[76px] min-w-0 sm:col-span-3"
                    placeholder={tr ? 'Kısa açıklama' : 'Short text'}
                    aria-label={tr ? `${i + 1}. duyurunun açıklaması` : `News ${i + 1}: text`}
                  />
                </li>
              ))}
            </ul>
          )}
          {draft.offers.length < P.offersMax && canManage && (
            <button type="button" className="bz-btn mt-4" onClick={() => set('offers', [...draft.offers, emptyOffer(draft.offers.length)])}>
              <Plus size={16} aria-hidden="true" />
              {tr ? 'Duyuru ekle' : 'Add news'}
            </button>
          )}
        </section>

        <section className={card} aria-labelledby="portal-contact">
          <h2 id="portal-contact" className="pn-card-title mb-2 text-pn-ink">
            {tr ? 'İletişim' : 'Contact'}
          </h2>
          <ul className="pn-list">
            <SwitchRow
              checked={draft.showContact}
              onChange={(v) => set('showContact', v)}
              disabled={disabled}
              label={tr ? 'Adres, telefon ve web sitesi' : 'Address, phone and website'}
              hint={tr ? 'İşletme ayarlarınızdan gelir.' : 'From your business settings.'}
            />
            <SwitchRow
              checked={draft.showSocial}
              onChange={(v) => set('showSocial', v)}
              disabled={disabled}
              label="Instagram, Facebook, WhatsApp"
              hint={tr ? 'Platform bağlantılarınızdan gelir.' : 'From your platform links.'}
            />
            <SwitchRow
              checked={draft.showMenu}
              onChange={(v) => set('showMenu', v)}
              disabled={disabled}
              label={tr ? 'Menü' : 'Menu'}
              hint={business?.menuUrl ? (tr ? 'Yayındaki menünüzü açar.' : 'Opens your published menu.') : tr ? 'Menünüz yayında değil, şimdilik görünmez.' : 'Your menu is not published, so it does not show yet.'}
            />
          </ul>
        </section>

        <details className="group bz-card px-5 sm:px-6">
          <summary className="flex min-h-[64px] cursor-pointer list-none items-center gap-3 rounded-[12px] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-pn-accent [&::-webkit-details-marker]:hidden">
            <h2 className="pn-card-title flex-1 text-pn-ink">{tr ? 'Yasal bilgiler' : 'Legal details'}</h2>
            <span className="min-w-0 truncate text-[14px] text-pn-muted group-open:invisible max-sm:hidden">{draft.legalName?.trim() || business?.name}</span>
            <ChevronDown size={17} aria-hidden="true" className="shrink-0 text-pn-muted transition-transform duration-150 group-open:rotate-180" />
          </summary>
          <div className="space-y-5 pb-6">
            <p className="max-w-[62ch] text-[14px] leading-[1.55] text-pn-muted">
              {tr
                ? 'Üye bilgilerinden işletmeniz sorumludur. Bunlar üyelik koşullarında ve aydınlatma metninde yazar, boş kalanlar işletme bilgilerinizle dolar.'
                : 'Your business is responsible for member data. These stand in the membership terms and the privacy notice; empty ones use your business details.'}
            </p>
            <Field label={tr ? 'Ticari unvan (isteğe bağlı)' : 'Legal name (optional)'} htmlFor="portal-legal-name">
              <input id="portal-legal-name" value={draft.legalName ?? ''} maxLength={P.legalNameMax} disabled={disabled} onChange={(e) => set('legalName', e.target.value)} className="bz-input w-full" placeholder={business?.name ?? ''} />
            </Field>
            <Field label={tr ? 'Adres (isteğe bağlı)' : 'Address (optional)'} htmlFor="portal-legal-address">
              <input id="portal-legal-address" value={draft.legalAddress ?? ''} maxLength={P.legalAddressMax} disabled={disabled} onChange={(e) => set('legalAddress', e.target.value)} className="bz-input w-full" placeholder={business?.address ?? ''} />
            </Field>
            <Field label={tr ? 'KVKK başvurusu için e-posta (isteğe bağlı)' : 'E-mail for privacy requests (optional)'} htmlFor="portal-legal-email">
              <input id="portal-legal-email" type="email" value={draft.legalEmail ?? ''} disabled={disabled} onChange={(e) => set('legalEmail', e.target.value)} className="bz-input w-full" inputMode="email" autoCapitalize="off" spellCheck={false} />
            </Field>
            <p className="flex flex-wrap gap-x-5 text-[14px] [&>a]:inline-flex [&>a]:min-h-[44px] [&>a]:items-center [&>a]:text-pn-ink [&>a]:underline [&>a]:underline-offset-4">
              <a href={`/l/${program.slug}/kosullar`} target="_blank" rel="noopener">
                {tr ? 'Üyelik koşullarınız' : 'Your membership terms'}
              </a>
              <a href={`/l/${program.slug}/aydinlatma`} target="_blank" rel="noopener">
                {tr ? 'Aydınlatma metniniz' : 'Your privacy notice'}
              </a>
              <a href={`/${locale}/sadakat-isletme-eki`} target="_blank" rel="noopener">
                {tr ? 'İşletme eki' : 'Business addendum'}
              </a>
            </p>
          </div>
        </details>

        {!dirty && (error || notice) && (
          <p role={error ? 'alert' : 'status'} className={`px-1 text-[14px] ${error ? 'text-pn-negative' : 'text-pn-positive'}`}>
            {error ?? notice}
          </p>
        )}
        {canManage && dirty && (
          <WizardFooter
            variant="float"
            top={
              error ? (
                <p role="alert" className="text-[13px] leading-[1.45] text-pn-negative">
                  {error}
                </p>
              ) : undefined
            }
          >
            <span className="flex-1 pl-3 text-[13px] text-pn-muted max-sm:hidden">{tr ? 'Kaydedilmemiş değişiklikler var.' : 'There are unsaved changes.'}</span>
            <button
              type="button"
              className="bz-btn !bg-pn-canvas max-sm:flex-1"
              onClick={() => {
                setDraft(saved);
                setError(null);
              }}
              disabled={busy}
            >
              {tr ? 'Vazgeç' : 'Discard'}
            </button>
            <button type="button" className="bz-btn-primary max-sm:flex-1" onClick={() => void save()} disabled={busy || uploading !== null} aria-busy={busy || undefined}>
              {busy && <Loader2 size={16} className="animate-spin" aria-hidden="true" />}
              {tr ? 'Kaydet' : 'Save'}
            </button>
          </WizardFooter>
        )}
      </div>

      <aside className="max-lg:hidden lg:sticky lg:top-4" aria-label={tr ? 'Önizleme' : 'Preview'}>
        {phone}
        <p className="mt-1 text-center">{openPage}</p>
      </aside>
      {previewOpen && (
        <Modal title={tr ? 'Müşterinin gördüğü sayfa' : 'What the customer sees'} onClose={() => setPreviewOpen(false)} size={420}>
          {phone}
        </Modal>
      )}
      {dialog}
    </div>
  );
}

function SwitchRow({ checked, onChange, disabled, label, hint }: { checked: boolean; onChange: (next: boolean) => void; disabled: boolean; label: string; hint: string }) {
  return (
    <li>
      <label className="flex min-h-[60px] cursor-pointer items-center gap-4 py-3">
        <span className="min-w-0 flex-1">
          <span className="block text-[15px] leading-[1.4] text-pn-ink">{label}</span>
          <span className="block text-[13px] leading-[1.45] text-pn-muted">{hint}</span>
        </span>
        <APSwitch checked={checked} onChange={onChange} disabled={disabled} ariaLabel={label} />
      </label>
    </li>
  );
}

function loyaltyMessageFromCode(code: string, locale: 'tr' | 'en'): string {
  const tr = locale === 'tr';
  if (code === 'IMAGE_TOO_LARGE') return tr ? 'Görsel çok büyük (en çok 6 MB).' : 'The image is too large (max 6 MB).';
  if (code === 'MANAGER_ONLY') return tr ? 'Bu işlem için yönetici yetkisi gerekir.' : 'This needs a manager.';
  return tr ? 'Görsel okunamadı. JPG, PNG ya da WebP deneyin.' : 'Could not read the image. Try JPG, PNG or WebP.';
}

function ImageField({
  tr,
  title,
  hintText,
  url,
  square = false,
  busy,
  disabled,
  inputRef,
  onPick,
  onRemove,
}: {
  tr: boolean;
  title: string;
  hintText: string;
  url: string | null;
  square?: boolean;
  busy: boolean;
  disabled: boolean;
  inputRef: React.RefObject<HTMLInputElement | null>;
  onPick: (f: File | undefined) => void;
  onRemove: () => void;
}) {
  return (
    <Labelled label={title} hint={hintText}>
      <div className="flex flex-wrap items-center gap-2">
        {/* What the customer will see; an empty frame says there is none. */}
        <div
          className={`mr-1 flex h-16 shrink-0 items-center justify-center overflow-hidden rounded-[14px] bg-white shadow-[inset_0_0_0_1px_var(--color-pn-line-strong)] ${square ? 'w-16' : 'w-28'}`}
        >
          {url ? (
            <img src={url} alt="" className={`h-full w-full ${square ? 'object-contain' : 'object-cover'}`} />
          ) : (
            <ImagePlus size={18} className="text-pn-muted" aria-hidden />
          )}
        </div>
        <button type="button" className="bz-btn" disabled={disabled || busy} aria-busy={busy || undefined} onClick={() => inputRef.current?.click()} aria-label={`${title}: ${url ? (tr ? 'değiştir' : 'change') : tr ? 'yükle' : 'upload'}`}>
          {busy && <Loader2 size={16} className="animate-spin" aria-hidden="true" />}
          {url ? (tr ? 'Değiştir' : 'Change') : tr ? 'Yükle' : 'Upload'}
        </button>
        {url && (
          <button type="button" className="inline-flex min-h-[44px] items-center px-2 text-[14px] text-pn-ink underline underline-offset-4 disabled:opacity-50" disabled={disabled || busy} onClick={onRemove}>
            {tr ? 'Kaldır' : 'Remove'}
          </button>
        )}
        <input ref={inputRef} type="file" accept="image/png,image/jpeg,image/webp" className="hidden" onChange={(e) => onPick(e.target.files?.[0])} />
      </div>
    </Labelled>
  );
}
