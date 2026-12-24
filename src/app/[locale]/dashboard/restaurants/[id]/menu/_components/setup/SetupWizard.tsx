'use client';

import { useEffect, useMemo, useRef, useState, type MutableRefObject } from 'react';
import { ArrowDown, ArrowUp, Check, ChevronDown, Plus, Trash2 } from 'lucide-react';
import { AlertBanner, ProgressBar, useConfirmDialog } from '@/components/ui';
import {
  WIZARD_BACK_CLASS,
  WIZARD_NEXT_CLASS,
  WizardDraftNote,
  WizardFooter,
  WizardSteps,
} from '@/components/ui/WizardSteps';
import { formatPrice } from '@/lib/format';
import { MENU_BULK_MAX_ITEMS } from '@/lib/menu-bulk-parse';
import type { SectorKey } from '@/lib/sector-platforms';
import { useMenuCopy } from '../kit/useMenuCopy';
import { PhotoImportButton, PhotoImportResultNote, PhotoImportStatus } from '../import/PhotoImportPanel';
import { usePhotoImport, type PhotoImportResult } from '../import/usePhotoImport';
import { useStudio } from '../studio/studio-context';
import { parsePasteBlock, setupCategoriesFromPaste } from '../menu-paste';
import {
  SETUP_CATEGORY_NAME_MAX, SETUP_MAX_CATEGORIES, buildSetupPlan, categoriesFromPreset, emptySetupCategory,
  moveSetupCategory, planTotals, previewSetupItems, validateSetupCategories,
  type SetupCategory, type SetupPlanCategory,
} from '../menu-setup';
import { STARTER_FEATURED_COUNT, orderStarterPresets, type StarterPreset } from '../menu-starter-data';
import { scrollBehavior } from '../menu-ui';
import type { SetupDraftState, SetupEntry } from './useSetupDraft';

type Step = 0 | 1 | 2;

/** Category names written out on a template row; the rest is a count. */
const ROW_NAMES = 3;

const ROW_CLASS =
  'pn-list-row w-[calc(100%+24px)] text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-pn-accent disabled:cursor-not-allowed disabled:opacity-60';

function ChoiceRow({
  title, body, selected, disabled, onPick,
}: {
  title: string;
  body: string;
  selected: boolean;
  disabled: boolean;
  onPick: () => void;
}) {
  return (
    <li>
      <button type="button" onClick={onPick} disabled={disabled} aria-pressed={selected} className={ROW_CLASS}>
        <span className="min-w-0 flex-1">
          <span className="block text-[15px] font-medium text-pn-ink">{title}</span>
          <span className="mt-0.5 block text-[14px] leading-snug text-pn-muted">{body}</span>
        </span>
        {selected && <Check size={18} strokeWidth={2} className="shrink-0 text-pn-ink" aria-hidden="true" />}
      </button>
    </li>
  );
}

function presetSummary(preset: StarterPreset, isTr: boolean): string {
  const { categories } = preset[isTr ? 'tr' : 'en'];
  const names = categories.slice(0, ROW_NAMES).join(', ');
  const extra = categories.length - ROW_NAMES;
  if (extra <= 0) return names;
  return isTr ? `${names} ve ${extra} kategori daha` : `${names} and ${extra} more`;
}

/**
 * Setup wizard for an empty menu (spec §10, must-keep #11): [Tür | Yapıştır]
 * → Kategoriler → Ürünler (isteğe bağlı), then one "Menüyü oluştur". Template
 * entry: presets ordered for the business's sector (first four shown).
 * Paste entry: the owner's own list; lines without a price become categories.
 * Steps stay mounted (hidden) so nothing typed is lost; the state is kept in
 * the tab's session (`onChange` → `useSetupDraft`) and mirrored to the
 * right-column preview.
 */
export function SetupWizard({
  entry, initial, photoResult = null, sector, isTr, restored, goToRef, onStartOver, onExit, onChange, onCreate,
}: {
  entry: SetupEntry;
  initial: SetupDraftState | null;
  /** The wizard was opened from "Fotoğraftan oluştur": what was read (shown above the text). */
  photoResult?: PhotoImportResult | null;
  sector: SectorKey | null;
  isTr: boolean;
  /** The state came back from this tab's session: say so, offer "Baştan başla". */
  restored: boolean;
  onStartOver: () => void;
  /** The phone's back gesture (kept by the studio, with the first screen as its step 0) moves the steps through this. */
  goToRef: MutableRefObject<((step: number) => void) | null>;
  /** "Geri" on the first step: back to the four ways in (what was typed is kept for the way back). */
  onExit: () => void;
  /** Every change: the session draft and the plan the preview shows. */
  onChange: (state: SetupDraftState, plan: SetupPlanCategory[]) => void;
  onCreate: (
    plan: SetupPlanCategory[],
    onProgress: (done: number, total: number) => void,
  ) => Promise<{ categories: number; failed: string | null }>;
}) {
  const copy = useMenuCopy();
  const s = copy.setup;
  const f = copy.fmt.setup;
  const [step, setStep] = useState<Step>(initial?.step ?? 0);
  const [reached, setReached] = useState<Step>(initial?.reached ?? 0);
  const [choice, setChoice] = useState<string | null>(initial?.choice ?? null);
  const [categories, setCategories] = useState<SetupCategory[]>(initial?.list ?? []);
  const [pasteText, setPasteText] = useState(initial?.pasteText ?? '');
  const [listFromPaste, setListFromPaste] = useState<string | null>(initial?.listFromPaste ?? null);
  const [photoNote, setPhotoNote] = useState<PhotoImportResult | null>(photoResult);
  const { restaurantId } = useStudio();
  // "Fotoğraftan oku" in the paste step: a further read is added under what is already there.
  const photo = usePhotoImport({
    restaurantId,
    isTr,
    onResult: (result) => {
      setPhotoNote(result);
      if (result.text) setPasteText((prev) => (prev.trim() ? `${prev.trimEnd()}\n\n${result.text}` : result.text));
    },
  });
  const [showMore, setShowMore] = useState(false);
  const [attempted, setAttempted] = useState(false);
  const [openKey, setOpenKey] = useState<string | null>(null);
  const [creating, setCreating] = useState<{ done: number; total: number } | null>(null);
  const [error, setError] = useState<string | null>(null);
  /** "İleri" was pressed on the first step with nothing chosen or pasted. */
  const [missing, setMissing] = useState(false);
  const [confirmEl, askConfirm] = useConfirmDialog();

  const topRef = useRef<HTMLElement | null>(null);
  const headingRefs = useRef<(HTMLHeadingElement | null)[]>([]);
  const inputRefs = useRef(new Map<string, HTMLInputElement>());
  const pendingFocus = useRef<string | 'heading' | null>(null);

  const ordered = useMemo(() => orderStarterPresets(sector), [sector]);
  const featured = ordered.slice(0, STARTER_FEATURED_COUNT);
  const others = ordered.slice(STARTER_FEATURED_COUNT);
  const otherPicked = others.some((p) => p.id === choice);

  const pasteCategories = useMemo(
    () => (entry === 'paste' ? setupCategoriesFromPaste(parsePasteBlock(pasteText, isTr).sections, isTr) : []),
    [entry, pasteText, isTr],
  );
  const pasteTotals = planTotals(buildSetupPlan(pasteCategories));

  const validation = useMemo(() => validateSetupCategories(categories, isTr), [categories, isTr]);
  const plan = useMemo(() => buildSetupPlan(categories), [categories]);
  const locked = creating !== null;
  const money = (cents: number) => formatPrice(cents, 'TRY', isTr ? 'tr-TR' : 'en-US');

  // Session draft + right-column preview (before "İleri" the preview follows the pasted text).
  const previewPlan = useMemo(
    () => (entry === 'paste' && step === 0 ? buildSetupPlan(pasteCategories) : plan),
    [entry, step, pasteCategories, plan],
  );
  const changeRef = useRef(onChange);
  changeRef.current = onChange;
  useEffect(() => {
    changeRef.current({ entry, step, reached, choice, list: categories, pasteText, listFromPaste }, previewPlan);
  }, [entry, step, reached, choice, categories, pasteText, listFromPaste, previewPlan]);

  // After a step change: focus the requested input, else the step heading.
  useEffect(() => {
    const pending = pendingFocus.current;
    pendingFocus.current = null;
    if (!pending) return;
    if (pending === 'heading') {
      const top = topRef.current;
      if (top && top.getBoundingClientRect().top < 0) top.scrollIntoView({ block: 'start', behavior: scrollBehavior() });
      headingRefs.current[step]?.focus({ preventScroll: true });
      return;
    }
    inputRefs.current.get(pending)?.focus();
  }, [step, categories]);

  const show = (next: Step) => {
    pendingFocus.current = 'heading';
    setStep(next);
    setReached((r) => (next > r ? next : r));
  };

  const fromPaste = () => {
    const apply = () => {
      const rows = pasteCategories.length ? pasteCategories : [emptySetupCategory()];
      setCategories(rows);
      setListFromPaste(pasteText);
      setAttempted(false);
      setOpenKey(null);
      show(1);
    };
    if (listFromPaste !== null && listFromPaste !== pasteText && categories.length > 0) {
      askConfirm({ title: s.replaceTitle, body: s.replacePasteBody, confirmLabel: s.replace, cancelLabel: s.keep, variant: 'danger', onConfirm: apply });
      return;
    }
    if (listFromPaste === pasteText && categories.length > 0) return show(1);
    apply();
  };

  const goTo = (next: Step) => {
    if (locked) return;
    if (next <= step) return show(next);
    if (step === 0) {
      if (entry === 'paste' ? pasteCategories.length === 0 : choice === null) {
        setMissing(true);
        if (entry === 'paste') document.getElementById('menu-setup-paste')?.focus();
        return;
      }
      setMissing(false);
      if (entry === 'paste' && next === 1) return fromPaste();
    }
    if (next === 2 || step === 1) {
      if (!validation.ok) {
        setAttempted(true);
        if (step !== 1) show(1);
        const firstBad = categories.find((c) => validation.errors[c.key]);
        if (firstBad) inputRefs.current.get(firstBad.key)?.focus();
        return;
      }
      if (next === 2 && openKey === null) setOpenKey(categories.find((c) => c.name.trim())?.key ?? null);
    }
    show(next);
  };

  useEffect(() => {
    goToRef.current = (to) => goTo(Math.min(2, Math.max(0, to)) as Step);
    return () => {
      goToRef.current = null;
    };
  });

  const pick = (next: string) => {
    setMissing(false);
    const apply = () => {
      const preset = ordered.find((p) => p.id === next);
      const rows = preset ? categoriesFromPreset(preset, isTr) : [emptySetupCategory()];
      setChoice(next);
      setCategories(rows);
      setAttempted(false);
      setOpenKey(null);
      pendingFocus.current = preset ? 'heading' : rows[0].key;
      setStep(1);
      setReached(1);
    };
    const edited = categories.some((c) => c.itemsText.trim()) || (choice !== null && choice !== next && reached > 1);
    if (edited && next !== choice) {
      askConfirm({ title: s.replaceTitle, body: s.replaceBody, confirmLabel: s.replace, cancelLabel: s.keep, variant: 'danger', onConfirm: apply });
      return;
    }
    if (next === choice && categories.length > 0) return show(1);
    apply();
  };

  const updateCategory = (key: string, patch: Partial<SetupCategory>) =>
    setCategories((prev) => prev.map((c) => (c.key === key ? { ...c, ...patch } : c)));

  const addCategory = (afterIndex?: number) => {
    const row = emptySetupCategory();
    pendingFocus.current = row.key;
    setCategories((prev) => {
      const next = prev.slice();
      next.splice(afterIndex === undefined ? next.length : afterIndex + 1, 0, row);
      return next;
    });
  };

  const removeCategory = (key: string) => setCategories((prev) => prev.filter((c) => c.key !== key));

  const create = async () => {
    if (locked) return;
    if (!validation.ok) {
      setAttempted(true);
      show(1);
      return;
    }
    setError(null);
    setCreating({ done: 0, total: plan.length });
    const result = await onCreate(plan, (done, total) => setCreating({ done, total }));
    // Something was created: the page swaps this wizard for the studio.
    // Nothing was: the wizard stays as it was, with the reason.
    if (result.categories === 0) {
      setCreating(null);
      if (result.failed) setError(result.failed);
    }
  };

  const heading = (index: Step, title: string, body: string) => (
    <div className="space-y-1">
      <h2
        ref={(el) => {
          headingRefs.current[index] = el;
        }}
        tabIndex={-1}
        className="outline-none"
      >
        <span className="sr-only">{f.stepOf(index + 1)}: </span>
        <span className="text-[20px] font-medium leading-[26px] tracking-[-0.015em] text-pn-ink">{title}</span>
      </h2>
      <p className="text-[14px] leading-[1.5] text-pn-muted">{body}</p>
    </div>
  );

  const presetRow = (p: StarterPreset) => (
    <ChoiceRow
      key={p.id}
      title={p[isTr ? 'tr' : 'en'].label}
      body={presetSummary(p, isTr)}
      selected={choice === p.id}
      disabled={locked}
      onPick={() => pick(p.id)}
    />
  );
  const showOthers = showMore || otherPicked;

  const steps = [
    entry === 'template' ? { label: s.stepType, short: s.stepTypeShort } : { label: s.stepPaste },
    { label: s.stepCategories },
    { label: s.stepItems, short: s.stepItemsShort },
  ];

  return (
    <section
      ref={topRef}
      aria-label={s.title}
      className="bz-card scroll-mt-[84px] p-5 sm:p-6 lg:scroll-mt-4"
    >
      <div className="space-y-5">
        {restored && <WizardDraftNote locale={isTr ? 'tr' : 'en'} onRestart={onStartOver} />}

        <WizardSteps
          steps={steps}
          current={step}
          isComplete={(i) => i < reached && (i !== 1 || validation.ok)}
          canSelect={(i) => !locked && i <= reached}
          onSelect={(i) => goTo(i as Step)}
          ariaLabel={s.stepsAria}
          locale={isTr ? 'tr' : 'en'}
          surface="card"
        />

        {error && <AlertBanner kind="danger">{error}</AlertBanner>}

        {/* ── 1 · Business type / paste ── */}
        <div hidden={step !== 0} className="space-y-3">
          {entry === 'template' ? (
            <>
              {heading(0, s.s0Title, s.s0Body)}
              <ul role="list" className="pn-list">
                {featured.map(presetRow)}
                {showOthers && others.map(presetRow)}
                <ChoiceRow
                  title={s.custom}
                  body={s.customHint}
                  selected={choice === 'custom'}
                  disabled={locked}
                  onPick={() => pick('custom')}
                />
              </ul>
              {others.length > 0 && !otherPicked && (
                <button type="button" onClick={() => setShowMore((v) => !v)} aria-expanded={showMore} className="bz-btn">
                  {showMore ? s.lessTemplates : `${s.moreTemplates} (${others.length})`}
                </button>
              )}
            </>
          ) : (
            <>
              {heading(0, s.pasteStepTitle, s.pasteStepBody)}
              {photo.input}
              <div className="flex flex-wrap items-center gap-2">
                <PhotoImportButton
                  onClick={() => {
                    photo.clearError();
                    photo.open();
                  }}
                  disabled={locked || photo.state.phase === 'reading'}
                />
                <span className="min-w-0 flex-1 basis-[220px] text-[13px] leading-snug text-pn-muted">{copy.photoImport.privacy}</span>
              </div>
              <PhotoImportStatus state={photo.state} onCancel={photo.cancel} onRetry={photo.open} onDismiss={photo.clearError} />
              {photoNote && photo.state.phase !== 'reading' && (
                <PhotoImportResultNote result={photoNote} onDismiss={() => setPhotoNote(null)} />
              )}
              <label htmlFor="menu-setup-paste" className="sr-only">
                {s.pasteStepTitle}
              </label>
              <textarea
                id="menu-setup-paste"
                className="bz-input min-h-[200px] text-[16px] sm:text-[14px]"
                rows={10}
                value={pasteText}
                placeholder={s.pastePlaceholder}
                disabled={locked}
                onChange={(e) => setPasteText(e.target.value)}
              />
              <p role="status" className="text-[14px] text-pn-muted">
                {pasteText.trim() ? f.pasteFound(pasteTotals.categories, pasteTotals.items) : ''}
              </p>

            </>
          )}
        </div>

        {/* ── 2 · Categories ── */}
        <div hidden={step !== 1} className="space-y-3">
          {heading(1, s.s1Title, s.s1Body)}
          {attempted && (validation.noCategories || validation.tooMany) && (
            <p role="alert" className="text-[14px] text-pn-negative">
              {validation.noCategories ? s.noCategories : s.tooMany}
            </p>
          )}
          <ol className="pn-list">
            {categories.map((c, i) => {
              const err = attempted ? validation.errors[c.key] : undefined;
              const errId = `setup-cat-err-${c.key}`;
              return (
                <li key={c.key} className="py-2">
                  <div className="flex items-center gap-1">
                    <input
                      ref={(el) => {
                        if (el) inputRefs.current.set(c.key, el);
                        else inputRefs.current.delete(c.key);
                      }}
                      className={`bz-input min-w-0 flex-1 max-sm:!px-3 font-body text-[16px] sm:text-[14px] ${err ? 'border-pn-negative' : ''}`}
                      value={c.name}
                      maxLength={SETUP_CATEGORY_NAME_MAX + 20}
                      placeholder={s.categoryPlaceholder}
                      aria-label={f.categoryLabel(i + 1)}
                      aria-invalid={err ? true : undefined}
                      aria-describedby={err ? errId : undefined}
                      enterKeyHint="next"
                      autoCapitalize="sentences"
                      disabled={locked}
                      onChange={(e) => updateCategory(c.key, { name: e.target.value })}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter' && !e.nativeEvent.isComposing) {
                          e.preventDefault();
                          const nextRow = categories[i + 1];
                          if (nextRow) inputRefs.current.get(nextRow.key)?.focus();
                          else addCategory(i);
                        }
                      }}
                    />
                    <div className="ml-1 flex shrink-0 items-center">
                      <button
                        type="button"
                        onClick={() => setCategories((prev) => moveSetupCategory(prev, i, -1))}
                        disabled={locked || i === 0}
                        aria-label={`${s.moveUp}: ${c.name || f.categoryLabel(i + 1)}`}
                        className="pn-quiet-btn !w-9 disabled:opacity-30"
                      >
                        <ArrowUp size={17} strokeWidth={1.9} aria-hidden="true" />
                      </button>
                      <button
                        type="button"
                        onClick={() => setCategories((prev) => moveSetupCategory(prev, i, 1))}
                        disabled={locked || i === categories.length - 1}
                        aria-label={`${s.moveDown}: ${c.name || f.categoryLabel(i + 1)}`}
                        className="pn-quiet-btn !w-9 disabled:opacity-30"
                      >
                        <ArrowDown size={17} strokeWidth={1.9} aria-hidden="true" />
                      </button>
                    </div>
                    <button
                      type="button"
                      onClick={() => removeCategory(c.key)}
                      disabled={locked}
                      aria-label={`${s.remove}: ${c.name || f.categoryLabel(i + 1)}`}
                      className="pn-quiet-btn !w-9 hover:!text-pn-negative disabled:opacity-30"
                    >
                      <Trash2 size={17} strokeWidth={1.8} aria-hidden="true" />
                    </button>
                  </div>
                  {err && (
                    <p id={errId} className="mt-1.5 pl-4 text-[13px] text-pn-negative">
                      {s.categoryErrors[err]}
                    </p>
                  )}
                </li>
              );
            })}
          </ol>
          <button
            type="button"
            onClick={() => addCategory()}
            disabled={locked || categories.length >= SETUP_MAX_CATEGORIES + 5}
            className="bz-btn"
          >
            <Plus size={16} aria-hidden="true" />
            {s.addCategory}
          </button>
        </div>

        {/* ── 3 · Items (optional) ── */}
        <div hidden={step !== 2} className="space-y-3">
          {heading(2, s.s2Title, s.s2Body)}
          <ul className="pn-list">
            {categories
              .filter((c) => c.name.trim())
              .map((c) => {
                const preview = previewSetupItems(c.itemsText);
                const open = openKey === c.key;
                const panelId = `setup-items-${c.key}`;
                return (
                  <li key={c.key}>
                    <button
                      type="button"
                      onClick={() => setOpenKey(open ? null : c.key)}
                      aria-expanded={open}
                      aria-controls={panelId}
                      className="flex min-h-[60px] w-full items-center justify-between gap-3 py-2.5 text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-pn-accent"
                    >
                      <span className="min-w-0">
                        <span className="block truncate font-body text-[15px] font-medium text-pn-ink">{c.name.trim()}</span>
                        <span className="block text-[13px] text-pn-muted">
                          {preview.items.length > 0 ? f.willAdd(Math.min(preview.items.length, MENU_BULK_MAX_ITEMS)) : s.noItemsYet}
                        </span>
                      </span>
                      <ChevronDown size={16} strokeWidth={2} className={`shrink-0 text-pn-muted ${open ? 'rotate-180' : ''}`} aria-hidden="true" />
                    </button>
                    <div id={panelId} hidden={!open} className="space-y-2.5 pb-4">
                      <label className="sr-only" htmlFor={`${panelId}-text`}>
                        {f.itemsFor(c.name.trim())}
                      </label>
                      <textarea
                        id={`${panelId}-text`}
                        className="bz-input min-h-[120px] text-[16px] sm:text-[14px]"
                        value={c.itemsText}
                        placeholder={s.itemsPlaceholder}
                        disabled={locked}
                        onChange={(e) => updateCategory(c.key, { itemsText: e.target.value })}
                      />
                      {preview.items.length > 0 && (
                        <ul className="pn-list text-[14px]" aria-label={f.willAdd(Math.min(preview.items.length, MENU_BULK_MAX_ITEMS))}>
                          {preview.items.slice(0, MENU_BULK_MAX_ITEMS).map((it, idx) => (
                            <li
                              key={`${it.name}-${idx}`}
                              className="flex items-baseline justify-between gap-3 py-1.5 text-pn-ink"
                            >
                              <span className="min-w-0 break-words">{it.name}</span>
                              <span className="shrink-0 tabular-nums text-pn-muted">{money(it.priceCents)}</span>
                            </li>
                          ))}
                        </ul>
                      )}
                      {preview.unreadable > 0 && <p className="text-[13px] text-pn-warn">{f.unreadable(preview.unreadable)}</p>}
                      {preview.overLimit && <p className="text-[13px] text-pn-warn">{s.overLimit}</p>}
                    </div>
                  </li>
                );
              })}
          </ul>
        </div>

        {/* ── Actions — a floating white bar pinned to the bottom ── */}
        <WizardFooter
          variant="float"
          top={
            creating ? (
              <ProgressBar
                value={creating.done}
                max={Math.max(1, creating.total)}
                ariaLabel={f.creating(creating.done, creating.total)}
                color="#111110"
                height={4}
              />
            ) : missing && step === 0 && (entry === 'paste' ? pasteCategories.length === 0 : choice === null) ? (
              <p role="alert" className="px-2 text-[14px] text-pn-negative">
                {entry === 'paste' ? s.pasteFirst : s.pickType}
              </p>
            ) : undefined
          }
        >
          <button
            type="button"
            onClick={() => (step === 0 ? onExit() : goTo((step - 1) as Step))}
            disabled={locked}
            className={`${WIZARD_BACK_CLASS} sm:mr-auto`}
          >
            {s.back}
          </button>
          {step < 2 ? (
            <button
              type="button"
              onClick={() => goTo((step + 1) as Step)}
              disabled={locked}
              className={WIZARD_NEXT_CLASS}
            >
              {s.next}
            </button>
          ) : (
            <button
              type="button"
              onClick={() => void create()}
              disabled={locked}
              aria-busy={creating !== null || undefined}
              className={`${WIZARD_NEXT_CLASS} leading-tight`}
            >
              {creating ? f.creating(creating.done, creating.total) : s.create}
            </button>
          )}
        </WizardFooter>
      </div>
      {confirmEl}
    </section>
  );
}
