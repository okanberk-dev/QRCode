'use client';

// Denetim Merkezi — sihirbaz (oluştur + düzenle).
//
//   1 · Başla    — tek dokunuş: hazır şablon ya da boş liste / test
//                  (`AuditStartStep`). Doldurulacak alan yok.
//   2 · Maddeler — denetimin adı + hızlı ekleme + sürüklenebilir madde listesi.
//   3 · Yayınla  — özet, açıklama, geçme puanı, dil, ek ayarlar; "Taslak olarak
//                  kaydet" ya da "Yayınla ve linki al".
//
//   • Düzenlemede yalnız 2 ve 3 vardır; "Kaydet" ikisinde de görünür. Yayındaki
//     denetim linkleri kapatılmadan, madde id'leri değişmeden kaydedilir
//     (kalıcı id'ler + `expectedUpdatedAt`); yanıt almış maddelerin yapısı
//     kilitlidir. Kaydedince detaya `?saved=1` ile döner.
//   • Hazır şablondan (`?from=`) açılınca maddelerle, ikinci adımda başlar;
//     "Geri" ve "Başla" şablon seçimine döner.
//   • "İleri" yalnız o adımın alanlarını kontrol eder; kaydet tüm adımları
//     kontrol eder ve ilk hatanın olduğu adıma döner.
//   • Oluştur: yayınlanırsa varsayılan sürekli link aynı istekte açılır →
//     `/audits/{id}?share=1`.
//   • Tür, puan modu, sektör sorulardan / işletmeden türetilir; "Daha fazla
//     ayar" altında düzeltilebilir.
//   • Adımlar gizlenir, kaldırılmaz: madde listesinin iç durumu (hızlı ekleme
//     metni, açık "Detay") adım değişince kaybolmaz.
//   • Kaydedilmemiş değişiklikte hem sekme kapatma hem uygulama içi gezinme
//     onay ister.

import { useCallback, useEffect, useId, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { ArrowLeft, ArrowRight, Building2, ClipboardList, Link2, ListChecks, Loader2, Pencil, Save } from 'lucide-react';
import { AlertBanner, Field, PageHeader, PulseSelect, useConfirmDialog } from '@/components/ui';
import {
  WIZARD_BACK_CLASS,
  WIZARD_NEXT_CLASS,
  WizardFooter,
  WizardPanel,
  WizardSteps,
  WizardSummaryRow,
} from '@/components/ui/WizardSteps';
import { getTranslations, type Locale } from '@/lib/translations';
import {
  AUDIT_SCORING_MODES,
  AUDIT_SECTORS,
  type AuditLocale,
  type AuditScoringMode,
  type AuditSector,
} from '@/lib/audits/types';
import { auditSectorForBusiness, type AuditKind } from '@/lib/audits/kind';
import { parseAuditErrorResponse, type ParsedAuditError } from '@/lib/audits/error-humanizer';
import type { AuditBuilderQuestion } from '@/lib/audits/question-normalize';
import AuditQuestionList from './AuditQuestionList';
import AuditStartStep from './AuditStartStep';
import Disclosure from './Disclosure';
import { useActiveBusinessSelection } from './useActiveBusinessSelection';
import { useUnsavedGuard } from './useUnsavedGuard';
import { itemsCount, itemsHeading, kindLabel, localizeYesNoQuestions } from './audit-ui';
import {
  WIZARD_LAST_STEP,
  buildCreatePayload,
  buildEditPayload,
  buildInitialState,
  builderSnapshot,
  effectiveKind,
  firstErrorInStep,
  hasScorableQuestion,
  pickStarterTemplates,
  readPassingScore,
  resolveScoringMode,
  sanitizePassingInput,
  stepForTarget,
  validateBuilder,
  wizardStepsFor,
  type BuilderCategoryOption,
  type BuilderEditSource,
  type BuilderFocusTarget,
  type BuilderForkSource,
  type BuilderMode,
  type BuilderRestaurantOption,
  type BuilderStarterTemplate,
  type WizardStepIndex,
} from './builder-state';

export interface AuditBuilderProps {
  mode: BuilderMode;
  locale: Locale;
  /** Oluştur: erişilebilen işletmeler. Düzenle: yalnız denetimin işletmesi. */
  restaurants: BuilderRestaurantOption[];
  /** Sunucunun çözdüğü işletme (URL `?restaurantId` ya da ilk işletme). */
  hydratedRestaurantId: string;
  categories: BuilderCategoryOption[];
  /** `?from=<hazır şablon>` ile açıldıysa kaynak. */
  fork?: BuilderForkSource | null;
  /** `?from=` verildi ama şablon artık yok / yayında değil. */
  forkMissing?: boolean;
  /** Düzenle modunda yüklenen denetim. */
  edit?: BuilderEditSource | null;
  /** İlk adımda önerilecek hazır şablonlar (yalnız sıfırdan oluştururken). */
  starterTemplates?: BuilderStarterTemplate[];
}

type SavingState = null | 'draft' | 'publish' | 'save';

/** İlk adımda gösterilen hazır şablon sayısı. */
const STARTER_CARDS = 6;

const IDS = {
  title: 'audit-builder-title',
  quick: 'audit-builder-quick',
  passing: 'audit-builder-passing',
  locale: 'audit-builder-locale',
} as const;

function prefersReducedMotion(): boolean {
  return typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
}

/** Dokunmatikte alana kendiliğinden odaklanmak klavyeyi açar; yalnız fare/kalemde. */
function hasFinePointer(): boolean {
  return typeof window !== 'undefined' && Boolean(window.matchMedia?.('(pointer: fine)').matches);
}

export default function AuditBuilderClient({
  mode,
  locale,
  restaurants,
  hydratedRestaurantId,
  categories,
  fork = null,
  forkMissing = false,
  edit = null,
  starterTemplates = [],
}: AuditBuilderProps) {
  const isTr = locale === 'tr';
  const t = getTranslations(locale);
  const router = useRouter();
  const isEdit = mode === 'edit' && edit !== null;
  const baseId = useId();

  // İlk durum bir kez kurulur (sayfa rotaya göre yeniden mount olur).
  const [init] = useState(() => buildInitialState({ mode, fork, edit, uiLocale: isTr ? 'tr' : 'en' }));

  const [title, setTitle] = useState(init.title);
  const [description, setDescription] = useState(init.description);
  const [auditLocale, setAuditLocale] = useState<AuditLocale>(init.locale);
  const [questions, setQuestions] = useState<AuditBuilderQuestion[]>(init.questions);
  const [passingInput, setPassingInput] = useState(init.passingScoreInput);
  const [sectorOverride, setSectorOverride] = useState<AuditSector | null>(init.sectorOverride);
  const [scoringOverride, setScoringOverride] = useState<AuditScoringMode | null>(init.scoringOverride);
  const [categoryId, setCategoryId] = useState<string | null>(init.categoryId);
  const [startKind, setStartKind] = useState<AuditKind>(init.startKind);
  const [moreOpen, setMoreOpen] = useState(false);

  // Hazır şablondan kopyalanan ya da düzenlenen denetim maddelerle açılır.
  const [step, setStep] = useState<WizardStepIndex>(isEdit || fork ? 1 : 0);
  // En ileri gidilen adım (oluştururken adım çubuğunda geri dönülebilecek yer).
  const [reached, setReached] = useState<WizardStepIndex>(isEdit ? WIZARD_LAST_STEP : fork ? 1 : 0);
  // Hataları gösterilen adımlar (ilk "İleri" / kaydet denemesinden sonra canlı).
  const [checked, setChecked] = useState<ReadonlySet<WizardStepIndex>>(() => new Set());

  const [saving, setSaving] = useState<SavingState>(null);
  const [navigating, setNavigating] = useState(false);
  const [serverError, setServerError] = useState<ParsedAuditError | null>(null);
  const savingRef = useRef(false);
  const errorRef = useRef<HTMLDivElement>(null);
  const topRef = useRef<HTMLDivElement>(null);
  const stepHeadingRefs = useRef<Array<HTMLHeadingElement | null>>([]);
  const pendingFocus = useRef<BuilderFocusTarget | 'heading' | null>(null);
  const [confirmEl, askConfirm] = useConfirmDialog();

  // ─── İşletme ──────────────────────────────────────────────────────────
  // Oluştururken denetim kabuktaki (üst çubuk) seçili işletme için açılır.
  const business = useActiveBusinessSelection(restaurants, hydratedRestaurantId);
  const restaurantId = isEdit ? edit.restaurantId : (business.activeId ?? hydratedRestaurantId);
  const activeRestaurant = restaurants.find((r) => r.id === restaurantId) ?? restaurants[0] ?? null;

  // ─── Türetilmişler ────────────────────────────────────────────────────
  const kind = effectiveKind(questions, startKind);
  const sector: AuditSector = sectorOverride ?? auditSectorForBusiness(activeRestaurant?.category);
  const hasResponses = isEdit && edit.hasResponses;
  const scoringMode = resolveScoringMode({
    mode: isEdit ? 'edit' : 'create',
    questions,
    storedMode: isEdit ? edit.scoringMode : null,
    hasResponses,
    explicitMode: scoringOverride,
  });
  const hasScorable = hasScorableQuestion(questions, auditLocale);
  const passing = readPassingScore(passingInput);
  const answeredIds = useMemo(() => new Set(edit?.answeredQuestionIds ?? []), [edit]);
  const initialById = useMemo(
    () =>
      new Map(
        init.questions
          .filter((q) => q.persistedId)
          .map((q) => [q.persistedId as string, q] as const),
      ),
    [init],
  );

  const validation = useMemo(
    () =>
      validateBuilder({
        uiLocale: locale,
        kind,
        title,
        questions,
        auditLocale,
        passingScoreInput: passingInput,
        hasScorable,
        scoringMode,
      }),
    [locale, kind, title, questions, auditLocale, passingInput, hasScorable, scoringMode],
  );
  const titleError = checked.has(1) ? validation.titleError : null;
  const questionsError = checked.has(1) ? validation.questionsError : null;
  const questionErrors = checked.has(1) ? validation.questionErrors : undefined;
  const passingError = checked.has(2) ? validation.passingScoreError : null;

  // ─── Kaydedilmemiş değişiklik koruması ────────────────────────────────
  const initialSnapshot = useMemo(
    () =>
      builderSnapshot({
        title: init.title,
        description: init.description,
        auditLocale: init.locale,
        passingScoreInput: init.passingScoreInput,
        sectorOverride: init.sectorOverride,
        scoringOverride: init.scoringOverride,
        categoryId: init.categoryId,
        questions: init.questions,
      }),
    [init],
  );
  const dirty =
    builderSnapshot({
      title,
      description,
      auditLocale,
      passingScoreInput: passingInput,
      sectorOverride,
      scoringOverride,
      categoryId,
      questions,
    }) !== initialSnapshot;

  const base = `/${locale}/dashboard/audits`;
  const businessQuery = restaurantId ? `?restaurantId=${encodeURIComponent(restaurantId)}` : '';
  const backHref = isEdit ? `${base}/${edit.id}` : `${base}${businessQuery}`;

  const askLeave = useCallback(
    (href: string) => {
      askConfirm({
        title: isTr ? 'Kaydedilmemiş değişiklikler var' : 'You have unsaved changes',
        body: isTr
          ? 'Sayfadan ayrılırsanız yaptığınız değişiklikler kaybolur.'
          : 'If you leave this page, your changes will be lost.',
        variant: 'danger',
        confirmLabel: isTr ? 'Ayrıl' : 'Leave',
        cancelLabel: isTr ? 'Burada kal' : 'Stay',
        onConfirm: () => {
          setNavigating(true);
          router.push(href);
        },
      });
    },
    [askConfirm, isTr, router],
  );
  useUnsavedGuard({ active: dirty && !navigating, onBlocked: askLeave });

  // ─── Odak / kaydırma ──────────────────────────────────────────────────
  const focusTarget = useCallback((target: BuilderFocusTarget) => {
    let el: HTMLElement | null = null;
    switch (target.kind) {
      case 'title':
        el = document.getElementById(IDS.title);
        break;
      case 'questions':
        el = document.getElementById(IDS.quick);
        break;
      case 'question': {
        const row = document.querySelector<HTMLElement>(`[data-q-key="${target.clientKey}"]`);
        el = row?.querySelector<HTMLElement>('textarea') ?? row;
        break;
      }
      case 'passingScore':
        el = document.getElementById(IDS.passing);
        break;
    }
    if (!el) return;
    el.focus({ preventScroll: true });
    el.scrollIntoView({ block: 'center', behavior: prefersReducedMotion() ? 'auto' : 'smooth' });
  }, []);

  // Adım değişince: istenen alana odak, yoksa adım başlığına (ekran okuyucu
  // yeni adımı duyar) ve sayfanın başına.
  useEffect(() => {
    const pending = pendingFocus.current;
    pendingFocus.current = null;
    if (!pending) return;
    if (pending === 'heading') {
      topRef.current?.scrollIntoView({ block: 'start', behavior: prefersReducedMotion() ? 'auto' : 'smooth' });
      stepHeadingRefs.current[step]?.focus({ preventScroll: true });
      return;
    }
    focusTarget(pending);
  }, [step, focusTarget]);

  // Sunucu hatası ekranın dışında kalmasın (eylem çubuğu sayfanın altında).
  useEffect(() => {
    if (!serverError) return;
    errorRef.current?.scrollIntoView({ block: 'center', behavior: prefersReducedMotion() ? 'auto' : 'smooth' });
  }, [serverError]);

  // ─── Adım geçişleri ───────────────────────────────────────────────────
  const markChecked = useCallback((steps: WizardStepIndex[]) => {
    setChecked((prev) => {
      const next = new Set(prev);
      steps.forEach((s) => next.add(s));
      return next;
    });
  }, []);

  /** Adıma git; aynı adımdaysa doğrudan odakla. */
  const showStep = useCallback(
    (target: WizardStepIndex, focus: BuilderFocusTarget | 'heading') => {
      setReached((r) => (target > r ? target : r));
      if (target === step) {
        if (focus === 'heading') stepHeadingRefs.current[step]?.focus({ preventScroll: true });
        else focusTarget(focus);
        return;
      }
      pendingFocus.current = focus;
      setStep(target);
    },
    [step, focusTarget],
  );

  /** İleri (ya da adım çubuğundan ileri atlama): aradaki her adım geçerli olmalı. */
  const goTo = useCallback(
    (target: WizardStepIndex) => {
      if (target <= step) {
        setServerError(null);
        showStep(target, 'heading');
        return;
      }
      for (let s = step; s < target; s++) {
        const err = firstErrorInStep(validation, s as WizardStepIndex);
        if (err) {
          markChecked([s as WizardStepIndex]);
          showStep(s as WizardStepIndex, err);
          return;
        }
      }
      setServerError(null);
      showStep(target, 'heading');
    },
    [step, validation, markChecked, showStep],
  );

  /** Sihirbazın dışındaki bir adres: değişiklik varsa önce sorar. */
  function leaveTo(href: string) {
    if (dirty) askLeave(href);
    else router.push(href);
  }

  // ─── Değişiklik işleyicileri ──────────────────────────────────────────
  /** Boş başlangıç: tür ilk maddenin cevap türünü belirler, sihirbaz ikinci adıma geçer. */
  function startBlank(next: AuditKind) {
    setStartKind(next);
    setServerError(null);
    showStep(1, hasFinePointer() && !title.trim() ? { kind: 'title' } : 'heading');
  }

  function changeAuditLocale(next: AuditLocale) {
    setAuditLocale(next);
    // Evet/Hayır maddelerinin sözcükleri ve uygun cevabı yeni dile geçer.
    setQuestions((prev) => localizeYesNoQuestions(prev, next));
  }

  function changeSector(next: AuditSector) {
    setSectorOverride(next);
    // Seçili kategori yeni sektöre uymuyorsa bırak (admin sınıflaması sektöre bağlı).
    const cat = categories.find((c) => c.id === categoryId);
    if (cat && cat.sector !== next && cat.sector !== 'other') setCategoryId(null);
  }

  // ─── Kaydet ───────────────────────────────────────────────────────────
  async function save(action: Exclude<SavingState, null>) {
    if (savingRef.current || !restaurantId) return;
    markChecked([1, 2]);
    if (!validation.ok) {
      setServerError(null);
      if (validation.first) showStep(stepForTarget(validation.first), validation.first);
      return;
    }

    savingRef.current = true;
    setSaving(action);
    setServerError(null);
    let navigated = false;
    try {
      const meta = {
        title,
        description,
        auditLocale,
        sector,
        categoryId,
        scoringMode,
        passingScore: hasScorable ? passing.value : null,
      };
      const res = isEdit
        ? await fetch(`/api/restaurants/${restaurantId}/audits/templates/${edit.id}`, {
            method: 'PATCH',
            headers: { 'content-type': 'application/json' },
            body: JSON.stringify(buildEditPayload(meta, questions, edit.updatedAt, initialById)),
          })
        : await fetch(`/api/restaurants/${restaurantId}/audits/templates`, {
            method: 'POST',
            headers: { 'content-type': 'application/json' },
            body: JSON.stringify(buildCreatePayload(meta, questions, action === 'publish')),
          });

      if (!res.ok) {
        setServerError(await parseAuditErrorResponse(res, locale));
        return;
      }

      const json = (await res.json().catch(() => ({}))) as { data?: { id?: string } };
      const id = isEdit ? edit.id : json.data?.id;
      if (!id) {
        setServerError({
          title: isTr ? 'Kaydedildi ama denetim açılamadı. Listeden bakın.' : 'Saved, but the audit could not be opened. Check the list.',
          details: [],
          code: null,
        });
        return;
      }
      navigated = true;
      setNavigating(true);
      router.push(`${base}/${id}${isEdit ? '?saved=1' : action === 'publish' ? '?share=1' : ''}`);
    } catch {
      setServerError({
        title: isTr ? 'Bağlantı hatası' : 'Connection error',
        details: [],
        code: null,
      });
    } finally {
      // Yönlendirme sürerken düğmeler kapalı kalır (çift kayıt olmasın).
      if (!navigated) {
        savingRef.current = false;
        setSaving(null);
      }
    }
  }

  // ─── Görünüm ──────────────────────────────────────────────────────────
  const pageTitle = isEdit ? (isTr ? 'Denetimi düzenle' : 'Edit audit') : isTr ? 'Yeni denetim' : 'New audit';
  const pageDescription = isEdit
    ? undefined
    : isTr
      ? 'Ekibinizin telefonundan dolduracağı kontrol listesini ya da testi hazırlayın.'
      : 'Prepare the checklist or test your team fills in on their phones.';

  const heading = itemsHeading(kind, locale);
  const quiz = kind === 'quiz';
  const sectorOptions = AUDIT_SECTORS.map((s) => ({
    value: s,
    label: t[`audits_sector_${s}` as 'audits_sector_food'],
  }));
  const scoringOptions = AUDIT_SCORING_MODES.map((m) => ({
    value: m,
    label: t[`audits_score_mode_${m}` as 'audits_score_mode_percentage'],
  }));
  const categoryOptions = [
    { value: '', label: isTr ? 'Kategori yok' : 'No category' },
    ...categories
      .filter((c) => c.sector === sector || c.sector === 'other')
      .map((c) => ({ value: c.id, label: isTr ? c.labelTr : c.labelEn })),
  ];
  const busy = saving !== null;
  const fromBlank = !isEdit && !fork;
  const localeLocked = hasResponses;

  // ─── İlk adım: hazır şablonlar ────────────────────────────────────────
  const suggestions = useMemo(
    () =>
      fromBlank
        ? pickStarterTemplates(starterTemplates, sector, locale === 'en' ? 'en' : 'tr', STARTER_CARDS)
        : [],
    [fromBlank, starterTemplates, sector, locale],
  );
  const sectorLabel = t[`audits_sector_${sector}` as 'audits_sector_food'];
  const suggestionsTitle =
    suggestions.length > 0 && suggestions[0].sector === sector && sector !== 'other'
      ? isTr
        ? `${sectorLabel} için önerilenler`
        : `Recommended for ${sectorLabel}`
      : isTr
        ? 'Hazır şablonlar'
        : 'Ready-made templates';
  const startHref = `${base}/new${businessQuery}`;
  const templateHref = (id: string) =>
    `${base}/new?from=${encodeURIComponent(id)}${restaurantId ? `&restaurantId=${encodeURIComponent(restaurantId)}` : ''}`;
  const allTemplatesHref = `${base}?tab=ready${restaurantId ? `&restaurantId=${encodeURIComponent(restaurantId)}` : ''}`;

  // ─── Adım çubuğu ──────────────────────────────────────────────────────
  const visibleSteps = wizardStepsFor(isEdit ? 'edit' : 'create');
  const stepLabels: Record<WizardStepIndex, string> = {
    0: isTr ? 'Başla' : 'Start',
    1: heading,
    2: isEdit ? (isTr ? 'Ayarlar' : 'Settings') : isTr ? 'Yayınla' : 'Publish',
  };
  const stepComplete = (target: WizardStepIndex) =>
    target < reached && firstErrorInStep(validation, target) === null;
  /** Şablondan açılan denetimde "Başla" bu sayfada yok: şablon seçimine döner. */
  const selectStep = (target: WizardStepIndex) => {
    if (target === 0 && !fromBlank) leaveTo(startHref);
    else goTo(target);
  };

  const filledQuestions = questions.filter((q) => q.prompt.trim()).length;

  // Adım numarası üstteki adım göstergesinde; burada ikinci bir "Adım 1 / 3" etiketi yok.
  // Her adımın başlığı kendi beyaz kartının başlığıdır (WizardPanel).
  const stepHeading = (index: WizardStepIndex, text: string, sub?: string) => ({
    headingId: `${baseId}-s${index}`,
    headingRef: (el: HTMLHeadingElement | null) => {
      stepHeadingRefs.current[index] = el;
    },
    title: text,
    description: sub,
  });

  const itemsStepTitle = isEdit
    ? isTr
      ? `Ad ve ${quiz ? 'sorular' : 'maddeler'}`
      : `Name and ${quiz ? 'questions' : 'items'}`
    : fork
      ? isTr
        ? 'Şablonu kendinize göre düzenleyin'
        : 'Make the template yours'
      : isTr
        ? `Adını yazın, ${quiz ? 'soruları' : 'maddeleri'} ekleyin`
        : `Name it and add the ${quiz ? 'questions' : 'items'}`;
  const itemsStepSub = fork
    ? isTr
      ? `"${fork.title}" şablonunun kopyası. Değişiklikler yalnız sizin denetiminizi etkiler.`
      : `A copy of the "${fork.title}" template. Your changes only affect your own audit.`
    : undefined;

  const settingsPanel = (
    <div className="space-y-5">
      <Field
        label={isTr ? 'Açıklama' : 'Description'}
        hint={isTr ? 'Linki açan kişi bu yazıyı en üstte görür.' : 'Whoever opens the link sees this at the top.'}
        htmlFor={`${baseId}-description`}
      >
        <textarea
          id={`${baseId}-description`}
          className="bz-input min-h-[92px] text-[16px] sm:text-[14px]"
          value={description}
          maxLength={4000}
          placeholder={isTr ? 'Örn. Her sabah açılıştan önce doldurun.' : 'e.g. Fill in every morning before opening.'}
          onChange={(e) => setDescription(e.target.value)}
        />
      </Field>

      <div className="grid gap-5 sm:grid-cols-2">
        {hasScorable && (
          <Field
            label={isTr ? 'Geçme puanı' : 'Pass mark'}
            htmlFor={IDS.passing}
            error={passingError}
            hint={
              <>
                {isTr
                  ? 'Bu puan ve üstü "geçti" sayılır. Boş bırakırsanız yalnız puan gösterilir.'
                  : 'This score and above counts as passed. Leave empty to show only the score.'}
                {hasResponses && (
                  <> {isTr ? 'Önceki yanıtların sonucu değişmez.' : "Results of earlier responses don't change."}</>
                )}
              </>
            }
          >
            <div className="flex items-center gap-2">
              <input
                id={IDS.passing}
                className="bz-input w-24 text-center text-[16px] tabular-nums sm:text-[14px]"
                type="text"
                inputMode="numeric"
                autoComplete="off"
                enterKeyHint="done"
                value={passingInput}
                placeholder="80"
                onChange={(e) => setPassingInput(sanitizePassingInput(e.target.value))}
              />
              <span className="text-[14px] text-[#737373]">/ 100</span>
            </div>
          </Field>
        )}

        <Field
          label={isTr ? 'Denetimin dili' : 'Audit language'}
          htmlFor={IDS.locale}
          hint={
            localeLocked
              ? isTr
                ? 'Yanıt almış denetimin dili değişmez.'
                : "The language can't change once the audit has responses."
              : isTr
                ? 'Linki açanların göreceği dil. Evet/Hayır sözcükleri buna göre yazılır.'
                : 'The language people see when they open the link. Yes/No words follow it.'
          }
        >
          <PulseSelect
            id={IDS.locale}
            className="w-full sm:max-w-[240px]"
            value={auditLocale}
            disabled={localeLocked}
            onChange={(v) => changeAuditLocale(v === 'en' ? 'en' : 'tr')}
            options={[
              { value: 'tr', label: 'Türkçe' },
              { value: 'en', label: 'English' },
            ]}
          />
        </Field>
      </div>

      <div className="border-t border-pn-line pt-1">
        <Disclosure open={moreOpen} onToggle={() => setMoreOpen((v) => !v)} controls={`${baseId}-more`}>
          {isTr ? 'Daha fazla ayar' : 'More options'}
        </Disclosure>
        {moreOpen && (
          <div id={`${baseId}-more`} className="mt-3 grid gap-4 sm:grid-cols-2">
            <Field label={isTr ? 'Sektör' : 'Sector'} htmlFor={`${baseId}-sector`}>
              <PulseSelect
                id={`${baseId}-sector`}
                className="w-full"
                value={sector}
                onChange={(v) => changeSector(v as AuditSector)}
                options={sectorOptions}
              />
            </Field>
            <Field
              label={isTr ? 'Puan hesabı' : 'Score calculation'}
              htmlFor={`${baseId}-mode`}
              hint={
                scoringMode === 'weighted'
                  ? isTr
                    ? "Her maddenin puandaki ağırlığı hesaba katılır (maddenin 'Detay'ında)."
                    : "Each item's weight in the score counts (in the item's 'Details')."
                  : scoringMode === 'pass_fail'
                    ? isTr
                      ? 'Geçme puanına ulaşanlar geçti sayılır. Geçme puanını yukarıya yazın.'
                      : 'Those who reach the pass mark count as passed. Enter it above.'
                    : isTr
                      ? 'Tüm maddeler eşit sayılır.'
                      : 'All items count equally.'
              }
            >
              <PulseSelect
                id={`${baseId}-mode`}
                className="w-full"
                value={scoringMode}
                onChange={(v) => setScoringOverride(v as AuditScoringMode)}
                options={scoringOptions}
              />
            </Field>
            <Field
              label={isTr ? 'Kategori' : 'Category'}
              htmlFor={`${baseId}-category`}
              className="sm:col-span-2"
            >
              <PulseSelect
                id={`${baseId}-category`}
                className="w-full sm:max-w-[360px]"
                value={categoryId ?? ''}
                onChange={(v) => setCategoryId(v || null)}
                options={categoryOptions}
              />
            </Field>
          </div>
        )}
      </div>
    </div>
  );

  return (
    <div ref={topRef} className="mx-auto max-w-[920px] scroll-mt-24 space-y-4 px-4 py-6 sm:space-y-5 sm:px-7 lg:pb-8 lg:pt-4">
      <PageHeader
        trail={[
          { label: isTr ? 'Denetim Merkezi' : 'Audit Center', href: `${base}${businessQuery}` },
          ...(isEdit ? [{ label: edit.title, href: backHref }] : []),
        ]}
        crumb={isEdit ? (isTr ? 'Düzenle' : 'Edit') : undefined}
        title={pageTitle}
        description={pageDescription}
      />

      <WizardSteps
        steps={visibleSteps.map((i) => ({ label: stepLabels[i] }))}
        current={visibleSteps.indexOf(step)}
        isComplete={(i) => stepComplete(visibleSteps[i])}
        canSelect={(i) => isEdit || visibleSteps[i] <= reached}
        onSelect={(i) => selectStep(visibleSteps[i])}
        ariaLabel={isTr ? 'Denetim adımları' : 'Audit steps'}
        locale={isTr ? 'tr' : 'en'}
      />

      {forkMissing && (
        <AlertBanner kind="warn">
          {isTr
            ? 'Bu hazır şablon artık yok. Başka bir şablon seçebilir ya da boş başlayabilirsiniz.'
            : 'This ready-made template no longer exists. Pick another one or start from blank.'}
        </AlertBanner>
      )}

      {isEdit && edit.isPublished && (
        <AlertBanner kind="info">
          {isTr
            ? 'Bu denetim yayında. Kaydedince paylaştığınız linkler açık kalır, değişiklikler hemen geçerli olur.'
            : 'This audit is live. After you save, shared links stay open and the changes apply right away.'}
        </AlertBanner>
      )}

      {serverError && (
        <div ref={errorRef} className="scroll-mt-24">
          <AlertBanner kind="danger" onDismiss={() => setServerError(null)}>
            <div className="space-y-1">
              <p className="font-medium">{serverError.title}</p>
              {serverError.details.length > 0 && (
                <ul className="list-disc space-y-0.5 pl-5 text-[13px]">
                  {serverError.details.map((d, i) => (
                    <li key={i}>{d}</li>
                  ))}
                </ul>
              )}
              {serverError.code === 'STALE_EDIT' && (
                <button
                  type="button"
                  className="bz-btn-ghost mt-1 min-h-11 sm:min-h-9"
                  onClick={() => window.location.reload()}
                >
                  {isTr ? 'Sayfayı yenile' : 'Refresh the page'}
                </button>
              )}
            </div>
          </AlertBanner>
        </div>
      )}

      {/* ── Adım 1 · Başla (yalnız sıfırdan oluştururken) ───────────────── */}
      {fromBlank && (
        <section hidden={step !== 0} aria-labelledby={`${baseId}-s0`}>
          <AuditStartStep
            locale={locale}
            headingId={`${baseId}-s0`}
            headingRef={(el) => {
              stepHeadingRefs.current[0] = el;
            }}
            templates={suggestions}
            templatesTitle={suggestionsTitle}
            templateHref={templateHref}
            allTemplatesHref={allTemplatesHref}
            onBlank={startBlank}
          />
        </section>
      )}

      {/* ── Adım 2 · Ad ve maddeler ─────────────────────────────────────── */}
      <section hidden={step !== 1} aria-labelledby={`${baseId}-s1`}>
        <WizardPanel as="div" {...stepHeading(1, itemsStepTitle, itemsStepSub)}>
          <Field label={isTr ? 'Denetimin adı' : 'Audit name'} required htmlFor={IDS.title} error={titleError}>
            <input
              id={IDS.title}
              className="bz-input text-[16px] sm:text-[14px]"
              value={title}
              maxLength={200}
              autoComplete="off"
              enterKeyHint="next"
              placeholder={
                quiz
                  ? isTr
                    ? 'Örn. Garson hizmet testi'
                    : 'e.g. Service knowledge test'
                  : isTr
                    ? 'Örn. Mutfak açılış kontrolü'
                    : 'e.g. Kitchen opening check'
              }
              onChange={(e) => setTitle(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter' && !e.nativeEvent.isComposing) {
                  e.preventDefault();
                  document.getElementById(IDS.quick)?.focus();
                }
              }}
            />
          </Field>

          <div className="mb-3 mt-6 flex items-baseline justify-between gap-3">
            <h3 className="text-[16px] font-medium text-pn-ink">{heading}</h3>
            {filledQuestions > 0 && (
              <span className="text-[13px] tabular-nums text-[#737373]">
                {itemsCount(filledQuestions, locale, kind)}
              </span>
            )}
          </div>
          {questionsError && (
            <p className="mb-3 text-[13px] font-medium text-[#B91C1C]" role="alert">
              {questionsError}
            </p>
          )}
          <AuditQuestionList
            key={fromBlank ? startKind : 'fixed'}
            locale={locale}
            auditLocale={auditLocale}
            kind={kind}
            startKind={startKind}
            questions={questions}
            onChange={setQuestions}
            answeredIds={answeredIds}
            errors={questionErrors}
            inputId={IDS.quick}
          />
        </WizardPanel>
      </section>

      {/* ── Adım 3 · Yayınla / Ayarlar ─────────────────────────────────── */}
      <section hidden={step !== 2} aria-labelledby={`${baseId}-s2`} className="space-y-2.5">
        {isEdit ? (
          <WizardPanel as="div" {...stepHeading(2, isTr ? 'Ayarlar' : 'Settings')}>
            {settingsPanel}
          </WizardPanel>
        ) : (
          <>
            <WizardPanel
              as="div"
              {...stepHeading(
                2,
                isTr ? 'Kontrol edin ve yayınlayın' : 'Review and publish',
                isTr
                  ? 'Yayınlayınca bir link oluşur, ekibiniz telefonundan açıp doldurur.'
                  : 'Publishing creates a link your team opens on their phones.',
              )}
            >
              <div className="grid gap-2 sm:grid-cols-3">
                <WizardSummaryRow
                  stack
                  icon={<ClipboardList size={16} aria-hidden="true" />}
                  label={isTr ? 'Ad' : 'Name'}
                  value={title.trim() || (isTr ? 'Yazılmadı' : 'Missing')}
                  action={<SummaryEdit label={isTr ? 'Adı düzenle' : 'Edit name'} onEdit={() => showStep(1, { kind: 'title' })} />}
                />
                <WizardSummaryRow
                  stack
                  icon={<ListChecks size={16} aria-hidden="true" />}
                  label={kindLabel(kind, locale)}
                  value={itemsCount(filledQuestions, locale, kind)}
                  action={
                    <SummaryEdit
                      label={isTr ? (quiz ? 'Soruları düzenle' : 'Maddeleri düzenle') : quiz ? 'Edit questions' : 'Edit items'}
                      onEdit={() => goTo(1)}
                    />
                  }
                />
                <WizardSummaryRow
                  stack
                  icon={<Building2 size={16} aria-hidden="true" />}
                  label={isTr ? 'İşletme' : 'Business'}
                  value={activeRestaurant?.name ?? ''}
                />
              </div>
            </WizardPanel>

            <WizardPanel
              as="div"
              title={isTr ? 'Ayarlar' : 'Settings'}
              description={isTr ? 'Hepsi isteğe bağlı.' : 'All optional.'}
            >
              {settingsPanel}
            </WizardPanel>
          </>
        )}
      </section>

      {/* Eylem çubuğu — telefonda altta sabit (beyaz, ince çizgi, güvenli alan),
          640px'ten itibaren yüzen beyaz çubuk. İlk adımda seçim kartlarıyla
          ilerlenir; çubuk yalnız geri dönmüş kullanıcıya "İleri" için görünür. */}
      {(step > 0 || reached > 0) && (
        <WizardFooter>
          {step === 0 ? (
            <Link href={backHref} className={`${WIZARD_BACK_CLASS} sm:mr-auto`}>
              {isTr ? 'Vazgeç' : 'Cancel'}
            </Link>
          ) : isEdit && step === 1 ? (
            <Link href={backHref} className={`${WIZARD_BACK_CLASS} sm:mr-auto`}>
              {isTr ? 'Vazgeç' : 'Cancel'}
            </Link>
          ) : (
            <button
              type="button"
              className={`${WIZARD_BACK_CLASS} sm:mr-auto`}
              onClick={() => selectStep((step - 1) as WizardStepIndex)}
              disabled={busy}
            >
              <ArrowLeft size={15} aria-hidden="true" />
              {isTr ? 'Geri' : 'Back'}
            </button>
          )}

          {isEdit && (
            <button
              type="button"
              id="audit-builder-save"
              className={step === WIZARD_LAST_STEP ? WIZARD_NEXT_CLASS : WIZARD_BACK_CLASS}
              onClick={() => void save('save')}
              disabled={busy}
            >
              {saving === 'save' ? (
                <Loader2 size={15} className="animate-spin" aria-hidden="true" />
              ) : (
                <Save size={15} aria-hidden="true" />
              )}
              {saving === 'save' ? (isTr ? 'Kaydediliyor' : 'Saving') : isTr ? 'Kaydet' : 'Save'}
            </button>
          )}

          {step < WIZARD_LAST_STEP ? (
            <button
              type="button"
              id="audit-builder-next"
              className={WIZARD_NEXT_CLASS}
              onClick={() => goTo((step + 1) as WizardStepIndex)}
              disabled={busy}
            >
              {isTr ? 'İleri' : 'Next'}
              <ArrowRight size={15} aria-hidden="true" />
            </button>
          ) : (
            !isEdit && (
              <>
                <button
                  type="button"
                  id="audit-builder-draft"
                  className={`${WIZARD_BACK_CLASS} leading-tight`}
                  onClick={() => void save('draft')}
                  disabled={busy}
                >
                  {saving === 'draft' && <Loader2 size={15} className="animate-spin" aria-hidden="true" />}
                  {saving === 'draft'
                    ? isTr
                      ? 'Kaydediliyor'
                      : 'Saving'
                    : isTr
                      ? 'Taslak olarak kaydet'
                      : 'Save as draft'}
                </button>
                <button
                  type="button"
                  id="audit-builder-publish"
                  className={`${WIZARD_NEXT_CLASS} leading-tight max-sm:basis-full`}
                  onClick={() => void save('publish')}
                  disabled={busy}
                >
                  {saving === 'publish' ? (
                    <Loader2 size={15} className="animate-spin" aria-hidden="true" />
                  ) : (
                    <Link2 size={15} aria-hidden="true" />
                  )}
                  {saving === 'publish'
                    ? isTr
                      ? 'Yayınlanıyor'
                      : 'Publishing'
                    : isTr
                      ? 'Yayınla ve linki al'
                      : 'Publish and get link'}
                </button>
              </>
            )
          )}
        </WizardFooter>
      )}

      {confirmEl}
    </div>
  );
}

// ─── Özet satırı: düzenle düğmesi ───────────────────────────────────────

function SummaryEdit({ label, onEdit }: { label: string; onEdit: () => void }) {
  return (
    <button
      type="button"
      onClick={onEdit}
      aria-label={label}
      title={label}
      className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-white text-pn-ink transition-colors hover:bg-[#EDEDED] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-pn-accent max-sm:bg-[#F6F6F6] sm:h-9 sm:w-9"
    >
      <Pencil size={14} aria-hidden="true" />
    </button>
  );
}
