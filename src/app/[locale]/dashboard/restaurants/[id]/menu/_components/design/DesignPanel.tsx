'use client';

import { useEffect, useMemo, useRef, useState, type KeyboardEvent, type ReactNode } from 'react';
import * as TabsPrimitive from '@radix-ui/react-tabs';
import { AlertTriangle, ImagePlus, Info, Loader2, Palette, RotateCcw, X } from 'lucide-react';
import { AlertBanner } from '@/components/ui';
import { MENU_FONT_VARIABLES } from '@/components/menu/menu-fonts';
import { MENU_RENDERERS } from '@/components/menu/designs';
import { normaliseHex } from '@/lib/qr-colors';
import {
  MENU_DESIGNS, MENU_DESIGN_ORDER, countOverrides, normalizeMenuDesign, resolveMenuDesign,
  type MenuDesignId, type ResolvedMenuDesign,
} from '@/lib/menu-design';
import type { ThemeDraft } from '../data/useThemeDraft';
import { Sheet } from '../kit/Sheet';
import { useMenuCopy } from '../kit/useMenuCopy';
import { draftDesignId, type ThemeValues } from '../menu-theme';
import { AccentPicker } from './AccentPicker';
import { ContrastNote } from './ContrastNote';
import { CoverField } from './CoverField';
import { LogoField } from './LogoField';
import { OptionGroup, rovingDelta } from './OptionGroup';
import { TaglineField } from './TaglineField';
import { ThemeCard } from './ThemeCard';

type TabId = 'design' | 'settings' | 'brand';
const TABS: TabId[] = ['design', 'settings', 'brand'];

const accentOf = (v: string | null) => (v ? normaliseHex(v) ?? v : null);

/** Which tabs hold unapplied changes (a design switch dots only "Tasarım"). */
function dirtyTabs(applied: ThemeValues, draft: ThemeValues): Record<TabId, boolean> {
  const a = normalizeMenuDesign(applied.menuDesign);
  const d = normalizeMenuDesign(draft.menuDesign);
  return {
    design: draftDesignId(applied) !== draftDesignId(draft),
    settings:
      accentOf(applied.menuAccentColor) !== accentOf(draft.menuAccentColor) ||
      JSON.stringify(a?.options ?? {}) !== JSON.stringify(d?.options ?? {}),
    brand:
      (applied.menuLogoUrl || null) !== (draft.menuLogoUrl || null) ||
      (applied.menuCoverUrl || null) !== (draft.menuCoverUrl || null) ||
      (a?.tagline ?? null) !== (d?.tagline ?? null),
  };
}

function SectionTitle({ id, children, aside }: { id: string; children: ReactNode; aside?: ReactNode }) {
  return (
    <div className="mb-3 flex items-baseline justify-between gap-3">
      <h3 id={id}>
        <span className="text-[14px] font-medium text-pn-ink">{children}</span>
      </h3>
      {aside}
    </div>
  );
}

/**
 * "Menü görünümü": three tabs — Tasarım (the designs, each with its own mini
 * menu), Ayarlar (colour + the chosen design's own options), Marka (logo,
 * cover, tagline). Every choice changes only the preview; "Uygula" saves the
 * changed fields at once (one PATCH) and the page toasts "Görünüm uygulandı"
 * with "Geri al".
 *
 * - `docked` (≥1024): replaces the outline in the workspace column; the right
 *   column shows the draft preview. The apply bar sticks to the bottom.
 * - `sheet` (<1024): a bottom sheet — phone: a bare preview strip on top,
 *   settings below; tablet: settings | preview side by side.
 *
 * Every close path (X, Vazgeç, Esc, backdrop, the header button) goes through
 * the page, which asks first while there are unapplied changes; inside the
 * sheet the question renders in place (`leaveConfirm`) because nothing outside
 * a Radix modal is clickable while it is open.
 */
export function DesignPanel({
  presentation, design, restaurantName, isTr, isPublished, readOnly, onRequestClose, onApplied,
  onPreviewTop, leaveConfirm, preview,
}: {
  presentation: 'docked' | 'sheet';
  design: ThemeDraft;
  /** Drawn in the design thumbnails. */
  restaurantName: string;
  isTr: boolean;
  isPublished: boolean;
  /** Viewer or module off: everything stays visible but disabled. */
  readOnly?: boolean;
  onRequestClose: () => void;
  /** Apply succeeded; the page toasts (after closing the sheet). */
  onApplied: (undo: (() => Promise<{ ok: boolean; message?: string }>) | undefined) => void;
  /** The preview should jump to its top (opening, logo, cover or tagline changed). */
  onPreviewTop?: () => void;
  leaveConfirm?: { onConfirm: () => void; onCancel: () => void } | null;
  /** Sheet only: the bare preview (owns the preview slot while the sheet is open). */
  preview?: ReactNode;
}) {
  const copy = useMenuCopy();
  const lang = isTr ? 'tr' : 'en';
  const { draft, applied, dirty, applying, uploading } = design;
  const locked = applying || Boolean(readOnly);
  const [tab, setTab] = useState<TabId>('design');
  const [droppedFor, setDroppedFor] = useState<MenuDesignId | null>(null);
  const designRefs = useRef<(HTMLButtonElement | null)[]>([]);
  const coverButtonRef = useRef<HTMLButtonElement | null>(null);
  const logoButtonRef = useRef<HTMLButtonElement | null>(null);
  const titleRef = useRef<HTMLHeadingElement | null>(null);
  const sectionRef = useRef<HTMLElement | null>(null);
  const designId = draftDesignId(draft);
  const def = MENU_DESIGNS[designId];
  const hasCover = Boolean(draft.menuCoverUrl);
  const hasLogo = Boolean(draft.menuLogoUrl);

  const resolved = useMemo(
    () => resolveMenuDesign({ menuAccentColor: draft.menuAccentColor, menuDesign: draft.menuDesign, hasLogo, hasCover }),
    [draft.menuAccentColor, draft.menuDesign, hasLogo, hasCover],
  );
  const stored = useMemo(() => normalizeMenuDesign(draft.menuDesign), [draft.menuDesign]);
  const overrides = countOverrides(stored);

  // One mini menu per design: the draft on the selected card, the design's defaults elsewhere.
  const thumbs = useMemo(() => {
    const out = {} as Record<MenuDesignId, ResolvedMenuDesign>;
    for (const id of MENU_DESIGN_ORDER) {
      out[id] = resolveMenuDesign({
        menuAccentColor: draft.menuAccentColor,
        menuDesign: id === designId ? draft.menuDesign : { v: 2, design: id },
        hasLogo,
        hasCover,
      });
    }
    return out;
  }, [draft.menuDesign, draft.menuAccentColor, designId, hasLogo, hasCover]);

  const dirtyByTab = useMemo(() => dirtyTabs(applied, draft), [applied, draft]);

  // Docked: the panel takes the outline's place — bring its top into view (the
  // page may have been scrolled far down the outline) and focus its title.
  useEffect(() => {
    if (presentation !== 'docked') return;
    const section = sectionRef.current;
    if (section && section.getBoundingClientRect().top < 56) section.scrollIntoView({ block: 'start', behavior: 'auto' });
    titleRef.current?.focus({ preventScroll: true });
  }, [presentation]);

  // The preview jumps to its top when something in the opening changes.
  const previewTop = useRef(onPreviewTop);
  previewTop.current = onPreviewTop;
  const topSignal = [resolved.options.hero, resolved.options.brand, resolved.options.paper, draft.menuLogoUrl, draft.menuCoverUrl, resolved.tagline];
  const firstTop = useRef(true);
  useEffect(() => {
    if (firstTop.current) {
      firstTop.current = false;
      return;
    }
    previewTop.current?.();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, topSignal);
  // Opening Marka also shows the top (where logo, cover and tagline live), but
  // leaving it keeps the owner's scroll position.
  const prevTab = useRef(tab);
  useEffect(() => {
    if (tab === 'brand' && prevTab.current !== 'brand') previewTop.current?.();
    prevTab.current = tab;
  }, [tab]);

  const pickDesign = (id: MenuDesignId) => {
    if (id === designId) return;
    const dropped = design.setDesign(id);
    setDroppedFor(dropped ? id : null);
  };
  const restoreDesign = () => {
    design.restoreDesign();
    setDroppedFor(null);
  };
  const setOption = (key: string, value: string) => {
    setDroppedFor(null);
    design.setOption(key, value);
  };

  const onDesignKey = (e: KeyboardEvent<HTMLButtonElement>, index: number) => {
    const delta = rovingDelta(e);
    if (!delta) return;
    e.preventDefault();
    const next = (index + delta + MENU_DESIGN_ORDER.length) % MENU_DESIGN_ORDER.length;
    pickDesign(MENU_DESIGN_ORDER[next]);
    designRefs.current[next]?.focus();
  };

  const goToBrand = (target: 'logo' | 'cover') => {
    setTab('brand');
    const ref = target === 'logo' ? logoButtonRef : coverButtonRef;
    requestAnimationFrame(() => requestAnimationFrame(() => ref.current?.focus()));
  };

  const apply = async () => {
    if (!dirty || applying || uploading || readOnly) return;
    const r = await design.apply();
    if (r.ok) onApplied(r.undo);
  };

  // ── tab bodies ──
  const designTab = (
    <div className="space-y-4">
      <section aria-labelledby="menu-design-gallery">
        <SectionTitle id="menu-design-gallery">{copy.design.gallery}</SectionTitle>
        <div role="radiogroup" aria-labelledby="menu-design-gallery" className="grid grid-cols-2 gap-3 @min-[520px]:grid-cols-3">
          {MENU_DESIGN_ORDER.map((id, index) => {
            const label = MENU_DESIGNS[id].label[lang];
            const checked = id === designId;
            const Thumb = MENU_RENDERERS[id].Thumb;
            return (
              <ThemeCard
                key={id}
                buttonRef={(el) => {
                  designRefs.current[index] = el;
                }}
                thumb={<Thumb d={thumbs[id]} name={restaurantName} locale={lang} />}
                label={label}
                vibe={MENU_DESIGNS[id].vibe[lang]}
                ariaLabel={copy.design.designCardLabel(label)}
                customizedLabel={copy.design.customized}
                customized={checked && overrides > 0}
                checked={checked}
                disabled={locked}
                onSelect={() => pickDesign(id)}
                onKeyDown={(e) => onDesignKey(e, index)}
              />
            );
          })}
        </div>
        <p className="mt-3 text-[13px] leading-relaxed text-[#525252]">{def.summary[lang]}</p>
        <p className="mt-1 text-[12px] text-[#737373]">{copy.design.galleryHint}</p>
      </section>
      {droppedFor === designId && (
        <div role="status" className="flex flex-wrap items-center gap-x-3 gap-y-1.5 rounded-[20px] bg-pn-canvas px-3 py-2 ring-1 ring-pn-line">
          <p className="min-w-0 flex-1 text-[13px] text-[#404040]">{copy.design.optionsReset}</p>
          <button type="button" onClick={restoreDesign} disabled={locked} className="bz-btn-ghost min-h-11 px-3 pointer-fine:min-h-8">
            <RotateCcw size={13} strokeWidth={2} aria-hidden="true" />
            {copy.design.restoreOptions}
          </button>
        </div>
      )}
    </div>
  );

  const settingsTab = (
    <div className="space-y-7">
      <section aria-labelledby="menu-design-accent" className="space-y-3">
        <SectionTitle id="menu-design-accent">{copy.design.accent}</SectionTitle>
        <AccentPicker value={draft.menuAccentColor} fallback={def.defaultAccent} isTr={isTr} disabled={locked} onChange={design.setAccent} />
        <ContrastNote resolved={resolved} />
      </section>
      <div className="grid grid-cols-1 gap-x-5 gap-y-5 @min-[560px]:grid-cols-2">
        {def.options.map((opt) => {
          const needsMissing = (opt.needs === 'logo' && !hasLogo) || (opt.needs === 'cover' && !hasCover);
          return (
            <OptionGroup<string>
              key={opt.key}
              label={opt.label[lang]}
              options={opt.values.map((v) => ({ value: v.id, label: v.label[lang] }))}
              value={stored?.options?.[opt.key] ?? opt.default}
              defaultValue={opt.default}
              defaultLabel={copy.design.optionDefault}
              disabled={locked || needsMissing}
              onChange={(v) => setOption(opt.key, v)}
            >
              {needsMissing ? (
                <div role="note" className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1.5 rounded-[20px] bg-pn-canvas px-3 py-2 ring-1 ring-pn-line">
                  <Info size={14} strokeWidth={2} className="shrink-0 text-[#525252]" aria-hidden="true" />
                  <p className="min-w-0 flex-1 text-[13px] text-[#404040]">
                    {opt.needs === 'logo' ? copy.design.needsLogo : copy.design.needsCover}
                  </p>
                  <button
                    type="button"
                    onClick={() => goToBrand(opt.needs === 'logo' ? 'logo' : 'cover')}
                    disabled={locked}
                    className="bz-btn min-h-11 px-3 pointer-fine:min-h-8"
                  >
                    <ImagePlus size={13} strokeWidth={2} aria-hidden="true" />
                    {opt.needs === 'logo' ? copy.design.addLogo : copy.design.addCover}
                  </button>
                </div>
              ) : opt.hint ? (
                <p className="mt-1.5 text-[12px] leading-snug text-[#737373]">{opt.hint[lang]}</p>
              ) : null}
            </OptionGroup>
          );
        })}
      </div>
      {overrides > 0 && (
        <button
          type="button"
          onClick={() => {
            setDroppedFor(null);
            design.resetOptions();
          }}
          disabled={locked}
          className="bz-btn-ghost min-h-11 pointer-fine:min-h-9"
        >
          <RotateCcw size={13} strokeWidth={2} aria-hidden="true" />
          {copy.design.resetAll}
        </button>
      )}
    </div>
  );

  const brandTab = (
    <div className="space-y-7">
      <section aria-labelledby="menu-design-logo">
        <SectionTitle id="menu-design-logo">{copy.design.logo}</SectionTitle>
        <LogoField
          buttonRef={logoButtonRef}
          value={draft.menuLogoUrl}
          accent={resolved.themeColor}
          uploading={design.logoUploading}
          disabled={locked}
          onFile={(file) => void design.setLogoFile(file)}
          onRemove={design.removeLogo}
        />
      </section>
      <section aria-labelledby="menu-design-cover">
        <SectionTitle id="menu-design-cover">{copy.design.cover}</SectionTitle>
        <CoverField
          buttonRef={coverButtonRef}
          value={draft.menuCoverUrl}
          uploading={design.coverUploading}
          disabled={locked}
          onFile={(file) => void design.setCoverFile(file)}
          onRemove={design.removeCover}
        />
      </section>
      <section aria-labelledby="menu-design-tagline">
        <SectionTitle id="menu-design-tagline">{copy.design.tagline}</SectionTitle>
        <TaglineField value={resolved.tagline} disabled={locked} onChange={design.setTagline} />
      </section>
    </div>
  );

  const bodies: Record<TabId, ReactNode> = { design: designTab, settings: settingsTab, brand: brandTab };

  const settings = (
    <TabsPrimitive.Root value={tab} onValueChange={(v) => setTab(v as TabId)} className={MENU_FONT_VARIABLES}>
      <div
        className={`sticky z-10 -mx-4 bg-white px-4 pb-3 pt-1 sm:-mx-5 sm:px-5 ${
          presentation === 'docked' ? 'top-0' : 'top-[-16px] pt-4'
        }`}
      >
        <TabsPrimitive.List
          aria-label={copy.design.title}
          className="flex gap-1 overflow-x-auto rounded-[20px] bg-[#F4F4F4] p-1 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
        >
          {TABS.map((id) => {
            const name = copy.design.tabs[id];
            const isDirty = dirtyByTab[id];
            return (
              <TabsPrimitive.Trigger
                key={id}
                value={id}
                aria-label={isDirty ? copy.design.tabDirty(name) : name}
                className="relative inline-flex h-11 min-w-fit flex-1 shrink-0 items-center justify-center gap-1.5 whitespace-nowrap rounded-[9px] px-2.5 text-[13px] font-medium text-[#525252] transition-colors duration-[160ms] hover:text-pn-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-pn-accent data-[state=active]:bg-white data-[state=active]:text-pn-ink data-[state=active]:shadow-[0_1px_3px_rgba(10,10,10,0.12)] pointer-fine:h-9"
              >
                {name}
                {isDirty && <span className="h-1.5 w-1.5 shrink-0 rounded-full bg-pn-accent" aria-hidden="true" />}
              </TabsPrimitive.Trigger>
            );
          })}
        </TabsPrimitive.List>
      </div>
      {TABS.map((id) => (
        <TabsPrimitive.Content key={id} value={id} className="pt-2 focus-visible:outline-none">
          {bodies[id]}
        </TabsPrimitive.Content>
      ))}
    </TabsPrimitive.Root>
  );

  const applyBar = (
    <div className="space-y-2">
      {design.error && (
        <AlertBanner kind="danger" icon={<AlertTriangle size={14} strokeWidth={2} className="mt-0.5" />} onDismiss={design.clearError}>
          {design.error}
        </AlertBanner>
      )}
      <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
        <div className="min-w-0 flex-1">
          <p role="status" className="text-[13px] font-medium text-pn-ink">
            {dirty ? copy.design.dirty : copy.design.clean}
          </p>
          {dirty && isPublished && (
            <p className="mt-0.5 flex items-center gap-1.5 text-[12px] text-[#737373]">
              <span className="h-1.5 w-1.5 shrink-0 rounded-full bg-[#16A34A]" aria-hidden="true" />
              {copy.design.applyLiveHint}
            </p>
          )}
        </div>
        {dirty ? (
          <div className="flex w-full gap-2 sm:w-auto">
            <button type="button" onClick={onRequestClose} disabled={applying} className="bz-btn-ghost min-h-11 flex-1 sm:flex-none pointer-fine:min-h-9">
              {copy.design.discard}
            </button>
            <button
              type="button"
              onClick={() => void apply()}
              disabled={applying || uploading || Boolean(readOnly)}
              aria-busy={applying || undefined}
              className="bz-btn-lime min-h-11 flex-1 sm:flex-none pointer-fine:min-h-9"
            >
              {applying && <Loader2 size={14} className="animate-spin" aria-hidden="true" />}
              {applying ? copy.design.applying : copy.design.apply}
            </button>
          </div>
        ) : (
          <button type="button" onClick={onRequestClose} className="bz-btn-ghost min-h-11 pointer-fine:min-h-9">
            {copy.design.close}
          </button>
        )}
      </div>
    </div>
  );

  if (presentation === 'sheet') {
    const confirm = leaveConfirm ? (
      <div
        role="alertdialog"
        aria-labelledby="design-leave-title"
        aria-describedby="design-leave-body"
        className="absolute inset-0 z-20 flex items-center justify-center bg-white/95 p-6 backdrop-blur-sm"
      >
        <div className="w-full max-w-[320px] text-center">
          <p id="design-leave-title" className="bz-h-tight [word-spacing:0.1em] text-[16px] text-pn-ink">
            {copy.design.closeDirtyTitle}
          </p>
          <p id="design-leave-body" className="mt-2 text-[13px] leading-relaxed text-[#525252]">
            {copy.design.closeDirtyBody}
          </p>
          <div className="mt-5 flex flex-col gap-2 sm:flex-row">
            <button type="button" autoFocus onClick={leaveConfirm.onCancel} className="bz-btn-ghost min-h-11 flex-1">
              {copy.design.closeDirtyCancel}
            </button>
            <button type="button" onClick={leaveConfirm.onConfirm} className="bz-btn-danger min-h-11 flex-1">
              {copy.design.closeDirtyConfirm}
            </button>
          </div>
        </div>
      </div>
    ) : null;

    return (
      <Sheet
        open
        side="bottom"
        title={copy.design.title}
        onRequestClose={onRequestClose}
        footer={applyBar}
        overlay={confirm}
        bodyClassName="flex-1 overflow-y-auto px-4 py-4 sm:px-6"
      >
        <div className="sm:grid sm:grid-cols-[minmax(0,1fr)_280px] sm:items-start sm:gap-5">
          {preview && (
            <div className="mb-5 h-[38dvh] overflow-y-auto overscroll-contain rounded-[20px] sm:sticky sm:top-0 sm:order-2 sm:mb-0 sm:h-auto sm:max-h-[64dvh]">
              {preview}
            </div>
          )}
          {/* The container is the settings column, not the sheet body: on a tablet the
              280 px preview sits beside it, so the grids must measure the column. */}
          <div className="@container min-w-0 sm:order-1">{settings}</div>
        </div>
      </Sheet>
    );
  }

  return (
    <section ref={sectionRef} role="region" aria-labelledby="design-panel-title" className="bz-card relative scroll-mt-[72px] p-0">
      <div className="flex items-center gap-2 border-b border-pn-line px-4 py-3 sm:px-5">
        <Palette size={16} strokeWidth={2} className="shrink-0 text-[#525252]" aria-hidden="true" />
        <h2 id="design-panel-title" ref={titleRef} tabIndex={-1} className="min-w-0 flex-1 outline-none">
          <span className="bz-h-tight [word-spacing:0.1em] text-[18px] text-pn-ink">{copy.design.title}</span>
        </h2>
        <button type="button" onClick={onRequestClose} aria-label={copy.design.close} className="bz-btn-icon h-8 w-8 shrink-0">
          <X size={15} strokeWidth={2} />
        </button>
      </div>
      <div className="@container px-4 pb-6 pt-3 sm:px-5">{settings}</div>
      <div className="sticky bottom-0 z-10 rounded-b-xl border-t border-pn-line bg-white/95 px-4 py-3 backdrop-blur sm:px-5">
        {applyBar}
      </div>
    </section>
  );
}
