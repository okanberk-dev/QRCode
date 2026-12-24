'use client';

// Surveys — the single-page editor (create + edit; replaces the 5-step wizard).
//
// Create: phase A "pick a ready survey" (publish it as it is, or edit it) →
// phase B "edit + live preview". `?template=<id>` goes straight to phase B; the
// phone's back gesture returns to phase A. What is written is kept in this
// browser until it is saved (`useWizardDraft`), so leaving never asks.
// Edit: phase B only, with the stored survey; leaving asks when there are
// unsaved changes.
//
// Lossless editing (CLAUDE.md data rule: answers must never vanish by accident):
//   - stored questions keep their id and are updated IN PLACE on save;
//   - only questions the owner deleted here are sent in `removedQuestionIds`
//     (the server refuses every other removal with 409);
//   - answered questions keep their type, answered choice options are locked,
//     deleting an answered question asks first and names the answer count;
//   - a 409 "changed somewhere else" asks for a reload instead of overwriting.
//
// The module switch (`surveysEnabled`) is explained BEFORE the owner fills
// anything: create shows only the notice; edit shows it on top and hides the
// buttons that publish.
//
// Business: create targets the business picked in the shell's switcher (the
// only business picker — `useActiveBusinessSelection` follows it); the page
// shows that business as read-only text.
//
// Layout: two columns from `lg` (form | sticky phone preview), one column below
// with a "Preview" button that opens the same phone in a modal. The action bar
// is sticky and carries every message about saving.

import { useCallback, useEffect, useId, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { Loader2, Plus, Smartphone } from 'lucide-react';
import { APSwitch, Field, Modal, PageHeader, PulseMenu, PulseMenuItem, useConfirmDialog } from '@/components/ui';
import {
  WIZARD_BACK_CLASS,
  WIZARD_BACK_DESKTOP_CLASS,
  WIZARD_NEXT_CLASS,
  WizardDraftNote,
  WizardFooter,
} from '@/components/ui/WizardSteps';
import { useStepHistory } from '@/components/ui/useStepHistory';
import { useWizardDraft } from '@/components/ui/useWizardDraft';
import { useActiveBusinessSelection } from '@/components/audits/useActiveBusinessSelection';
import { detectSector } from '@/lib/sector-platforms';
import {
  estimateSurveySeconds,
  formatSurveyDuration,
  MAX_QUESTIONS_PER_SURVEY,
  TITLE_MAX,
  DESCRIPTION_MAX,
  THANK_YOU_MAX,
} from '@/lib/surveys';
import {
  SURVEY_TEMPLATE_THANK_YOU,
  getSurveyTemplate,
  instantiateTemplate,
  type SurveyTemplateId,
} from '@/lib/survey-templates';
import { normaliseHex } from '@/lib/qr-colors';
import Fold from './Fold';
import { MENU_TOUCH } from './menu-touch';
import QuestionCard, { QUESTION_TYPE_ICONS, type QuestionCardHandle } from './QuestionCard';
import SurveyPhonePreview from './SurveyPhonePreview';
import SurveyTemplatePicker, { type TemplatePick } from './SurveyTemplatePicker';
import { useUnsavedGuard } from './useUnsavedGuard';
import PlanLockedNotice from '@/components/dashboard/plan/PlanLockedNotice';
import {
  QUESTION_TYPE_LABELS,
  QUESTION_TYPE_MENU_ORDER,
  accentChoices,
  blankEditorQuestion,
  blankForm,
  buildCreateBody,
  buildPatchBody,
  describeSaveError,
  duplicateEditorQuestion,
  editorSnapshot,
  formFromKept,
  formFromStored,
  formFromTemplate,
  insertDuplicate,
  isPresetAccent,
  moveQuestion,
  rebaseAfterSave,
  removeQuestionFromForm,
  validateEditor,
  type EditorForm,
  type EditorLocale,
  type EditorQuestion,
  type FocusTarget,
  type SaveErrorInfo,
  type StoredEditorSurvey,
} from './survey-editor-state';

export interface EditorRestaurant {
  id: string;
  name: string;
  slug: string;
  primaryColor: string;
  category: string | null;
  /** Admin master switch (feature-access). */
  surveysEnabled: boolean;
}

export interface SurveyEditorProps {
  mode: 'create' | 'edit';
  locale: EditorLocale;
  /** Create: every business the owner may use. Edit: just the survey's business. */
  restaurants: EditorRestaurant[];
  /** Create: the business the server resolved (URL `?restaurantId` or the first). */
  initialRestaurantId: string;
  /** Create: `?template=` value ('blank' or a template id), already validated. */
  initialTemplate?: string | null;
  /** Edit: the stored survey with answer counts and used options. */
  survey?: StoredEditorSurvey | null;
}

type Phase = 'pick' | 'edit';
type SubmitAction = 'draft' | 'publish' | 'save' | 'saveAndPublish';

/** Shown with the plan notice while the Surveys module is off. */
const MODULE_OFF_NOTE = {
  tr: 'Bu sürede yeni anket oluşturulamaz ve yayınlanamaz; mevcut anketler korunur.',
  en: 'Meanwhile surveys can\'t be created or published; existing surveys are kept.',
} as const;

/** Deterministic ids for the first render, so server and browser build the same state. */
function sequentialIds(prefix: string): () => string {
  let n = 0;
  return () => {
    n += 1;
    return `${prefix}_${n}`;
  };
}

function initialFormFor(
  mode: 'create' | 'edit',
  locale: EditorLocale,
  template: string | null | undefined,
  survey: StoredEditorSurvey | null | undefined,
  brandColor: string,
): EditorForm {
  const makeId = sequentialIds('q_init');
  const makeKey = sequentialIds('o_init');
  if (mode === 'edit' && survey) return formFromStored(survey, brandColor, makeId, makeKey);
  if (template && template !== 'blank') {
    const t = getSurveyTemplate(template);
    if (t) return formFromTemplate(instantiateTemplate(t, locale, makeId), makeKey);
  }
  return blankForm(makeId, makeKey);
}

// The live phone only fits beside the form when the screen is wide AND tall
// enough to keep it clear of the sticky action bar; on a short screen (a
// landscape tablet, a small laptop) the "Preview" button opens it in a modal.
// Keep this query in sync with the `[@media(...)]` classes below.
const TALL_DESKTOP_QUERY = '(min-width: 1024px) and (min-height: 740px)';

function useIsDesktop(): boolean {
  const [desktop, setDesktop] = useState(false);
  useEffect(() => {
    const query = window.matchMedia(TALL_DESKTOP_QUERY);
    const sync = () => setDesktop(query.matches);
    sync();
    query.addEventListener('change', sync);
    return () => query.removeEventListener('change', sync);
  }, []);
  return desktop;
}

function prefersReducedMotion(): boolean {
  return typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
}

function setTemplateParam(value: string | null) {
  const url = new URL(window.location.href);
  if (value) url.searchParams.set('template', value);
  else url.searchParams.delete('template');
  // replaceState (not router.replace): the page is force-dynamic and a router
  // call would run the server component again.
  window.history.replaceState(window.history.state, '', `${url.pathname}${url.search}${url.hash}`);
}

export default function SurveyEditorClient({
  mode,
  locale,
  restaurants,
  initialRestaurantId,
  initialTemplate = null,
  survey = null,
}: SurveyEditorProps) {
  const isTr = locale === 'tr';
  const isEdit = mode === 'edit' && survey !== null;
  const router = useRouter();
  const uid = useId();
  const ids = {
    title: `${uid}-title`,
    description: `${uid}-description`,
    thanks: `${uid}-thanks`,
    couponCode: `${uid}-coupon-code`,
    couponLabel: `${uid}-coupon-label`,
    coupon: `${uid}-coupon`,
  };

  // ── Business ────────────────────────────────────────────────────────────
  const business = useActiveBusinessSelection(restaurants, initialRestaurantId);
  const restaurant: EditorRestaurant | null = isEdit
    ? (restaurants.find((r) => r.id === initialRestaurantId) ?? restaurants[0] ?? null)
    : (restaurants.find((r) => r.id === business.activeId) ??
        restaurants.find((r) => r.id === initialRestaurantId) ??
        restaurants[0] ??
        null);
  const moduleOff = restaurant ? restaurant.surveysEnabled === false : false;
  const sector = detectSector(restaurant?.category);
  const brandColor = restaurant?.primaryColor ?? '#C6F24E';

  // ── Form ────────────────────────────────────────────────────────────────
  const [initialForm, setInitialForm] = useState<EditorForm>(() =>
    initialFormFor(mode, locale, initialTemplate, survey, brandColor),
  );
  const [form, setForm] = useState<EditorForm>(initialForm);
  const [phase, setPhase] = useState<Phase>(() => {
    if (isEdit) return 'edit';
    return initialTemplate && (initialTemplate === 'blank' || getSurveyTemplate(initialTemplate))
      ? 'edit'
      : 'pick';
  });
  const [descriptionOpen, setDescriptionOpen] = useState(() => form.description.trim() !== '');
  /** What the new survey started from. */
  const [pick, setPick] = useState<TemplatePick>(() => (initialTemplate as TemplatePick | null) ?? 'blank');
  const [publishing, setPublishing] = useState<SurveyTemplateId | null>(null);
  const [publishError, setPublishError] = useState<{ pick: SurveyTemplateId; message: string } | null>(null);
  const [previewOpen, setPreviewOpen] = useState(false);
  const isDesktop = useIsDesktop();

  const [attempted, setAttempted] = useState(false);
  const [lastAction, setLastAction] = useState<SubmitAction>('draft');
  const [submitting, setSubmitting] = useState<SubmitAction | null>(null);
  const [serverError, setServerError] = useState<SaveErrorInfo | null>(null);
  const [announcement, setAnnouncement] = useState('');
  const inFlightRef = useRef(false);
  const cardRefs = useRef(new Map<string, QuestionCardHandle>());
  const [pendingFocusId, setPendingFocusId] = useState<string | null>(null);
  const [confirmEl, askConfirm] = useConfirmDialog();

  const patch = useCallback((partial: Partial<EditorForm>) => {
    setForm((prev) => ({ ...prev, ...partial }));
  }, []);

  // ── Derived ─────────────────────────────────────────────────────────────
  const baselineSnapshot = useMemo(() => editorSnapshot(initialForm), [initialForm]);
  const dirty = editorSnapshot(form) !== baselineSnapshot;
  // A new survey is kept in this browser; only changes to a stored one can be lost.
  const { dialog: guardDialog, releaseGuard } = useUnsavedGuard(isEdit && dirty, locale);
  const keptValue = useMemo(() => ({ pick, form }), [pick, form]);
  const kept = useWizardDraft<{ pick: TemplatePick; form: EditorForm }>({
    name: isEdit || !business.ready ? 'survey:off' : `survey:${restaurant?.id ?? ''}`,
    version: 1,
    value: keptValue,
    active: !isEdit && business.ready && dirty,
    restore: (value) => {
      if (isEdit) return false;
      // The address asks for another survey than the kept one.
      if (initialTemplate && value?.pick !== initialTemplate) return false;
      const restored = formFromKept(value?.form);
      if (!restored) return false;
      setPick(value.pick);
      setForm(restored);
      setDescriptionOpen(restored.description.trim() !== '');
      setPhase('edit');
    },
  });
  const { leave } = useStepHistory({
    step: phase === 'edit' ? 1 : 0,
    active: !isEdit,
    goTo: (to) => {
      if (inFlightRef.current) return;
      setPhase(to === 0 ? 'pick' : 'edit');
      setTemplateParam(to === 0 ? null : pick);
    },
  });

  const validation = useMemo(
    () =>
      validateEditor(form, {
        locale,
        initialCoupon: isEdit
          ? { code: initialForm.couponCode, label: initialForm.couponLabel }
          : undefined,
      }),
    [form, locale, isEdit, initialForm.couponCode, initialForm.couponLabel],
  );

  const questionCount = form.questions.length;
  const maxReached = questionCount >= MAX_QUESTIONS_PER_SURVEY;
  const duration = formatSurveyDuration(estimateSurveySeconds(questionCount), locale);
  const responseCount = survey?.responseCount ?? 0;
  const isPublished = survey?.isPublished ?? false;
  const listHref = `/${locale}/dashboard/surveys${
    !isEdit && restaurant ? `?restaurantId=${encodeURIComponent(restaurant.id)}` : ''
  }`;
  const detailHref = isEdit && survey ? `/${locale}/dashboard/surveys/${survey.id}` : listHref;
  const busy = submitting !== null;

  // ── Focus helpers ───────────────────────────────────────────────────────
  const focusTarget = useCallback(
    (target: FocusTarget) => {
      const reveal = (el: HTMLElement | null) => {
        if (!el) return;
        el.focus();
        el.scrollIntoView({ block: 'center', behavior: prefersReducedMotion() ? 'auto' : 'smooth' });
      };
      switch (target.kind) {
        case 'title':
          reveal(document.getElementById(ids.title));
          break;
        case 'questions':
          reveal(document.getElementById(`${uid}-add-first`));
          break;
        case 'question':
          cardRefs.current.get(target.localId)?.focusText();
          break;
        case 'option':
          cardRefs.current.get(target.localId)?.focusOption(target.index);
          break;
        case 'coupon':
          document.getElementById(ids.coupon)?.setAttribute('open', '');
          window.requestAnimationFrame(() => reveal(document.getElementById(ids.couponLabel)));
          break;
      }
    },
    [ids.title, ids.coupon, ids.couponLabel, uid],
  );

  // A question that was just added gets the cursor.
  useEffect(() => {
    if (!pendingFocusId) return;
    cardRefs.current.get(pendingFocusId)?.focusText();
    setPendingFocusId(null);
  }, [pendingFocusId, form.questions]);

  // Desktop, fresh survey: start typing the title right away (never on touch
  // devices — it would pop the keyboard open).
  useEffect(() => {
    if (isEdit || phase !== 'edit') return;
    if (!window.matchMedia?.('(pointer: fine)').matches) return;
    document.getElementById(ids.title)?.focus({ preventScroll: true });
    // Only when the editor first appears.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [phase]);

  // ── Question operations ─────────────────────────────────────────────────
  const updateQuestion = useCallback((localId: string, next: EditorQuestion) => {
    setForm((prev) => ({
      ...prev,
      questions: prev.questions.map((q) => (q.localId === localId ? next : q)),
    }));
  }, []);

  function addQuestion(type: EditorQuestion['type']) {
    if (form.questions.length >= MAX_QUESTIONS_PER_SURVEY) return;
    const q = blankEditorQuestion(type);
    setForm((prev) => ({ ...prev, questions: [...prev.questions, q] }));
    // The closing menu puts the focus back on its button first.
    window.setTimeout(() => setPendingFocusId(q.localId), 60);
    setAnnouncement(isTr ? 'Soru eklendi' : 'Question added');
  }

  function move(index: number, direction: -1 | 1) {
    setForm((prev) => ({ ...prev, questions: moveQuestion(prev.questions, index, direction) }));
    setAnnouncement(
      isTr
        ? `Soru ${index + 1}, ${direction === -1 ? 'yukarı' : 'aşağı'} taşındı`
        : `Question ${index + 1} moved ${direction === -1 ? 'up' : 'down'}`,
    );
  }

  function duplicate(index: number) {
    if (form.questions.length >= MAX_QUESTIONS_PER_SURVEY) return;
    const source = form.questions[index];
    if (!source) return;
    const copy = duplicateEditorQuestion(source);
    setForm((prev) => ({ ...prev, questions: insertDuplicate(prev.questions, index, copy) }));
    window.setTimeout(() => setPendingFocusId(copy.localId), 60);
    setAnnouncement(isTr ? 'Soru çoğaltıldı' : 'Question duplicated');
  }

  function requestDelete(q: EditorQuestion) {
    if (form.questions.length <= 1) return;
    const remove = () => {
      setForm((prev) => removeQuestionFromForm(prev, q.localId));
      setAnnouncement(isTr ? 'Soru silindi' : 'Question deleted');
    };
    if (q.id && q.answerCount > 0) {
      askConfirm({
        title: isTr ? 'Bu soru silinsin mi?' : 'Delete this question?',
        body: isTr
          ? `Bu sorunun ${q.answerCount} yanıtı da silinecek. Bu işlem geri alınamaz.`
          : `This question's ${q.answerCount} responses will be deleted too. This can't be undone.`,
        variant: 'danger',
        confirmLabel: isTr ? 'Sil' : 'Delete',
        cancelLabel: isTr ? 'Vazgeç' : 'Cancel',
        onConfirm: remove,
      });
      return;
    }
    remove();
  }

  // ── Template flow (create) ──────────────────────────────────────────────
  function pickTemplate(next: TemplatePick) {
    const open = () => {
      startFrom(next);
      window.requestAnimationFrame(() => document.getElementById(`${uid}-top`)?.scrollIntoView({ block: 'start', behavior: 'auto' }));
    };
    if (!dirty) {
      open();
      return;
    }
    // Back on the first screen with a survey half written: one is kept at a time.
    askConfirm({
      title: isTr ? 'Yarım kalan anket silinsin mi?' : 'Drop the unfinished survey?',
      body: isTr ? 'Yazdıklarınızın yerine seçtiğiniz anket açılır.' : 'The survey you picked opens in place of what you wrote.',
      variant: 'danger',
      confirmLabel: isTr ? 'Sil ve devam et' : 'Drop it and go on',
      cancelLabel: isTr ? 'Vazgeç' : 'Cancel',
      onConfirm: open,
    });
  }

  function startFrom(pick: TemplatePick) {
    const template = pick === 'blank' ? undefined : getSurveyTemplate(pick);
    const next = template
      ? formFromTemplate(instantiateTemplate(template, locale))
      : blankForm();
    kept.clear();
    setPick(pick);
    setInitialForm(next);
    setForm(next);
    setDescriptionOpen(false);
    setAttempted(false);
    setServerError(null);
    setPhase('edit');
    setTemplateParam(pick);
  }

  /** To the first screen; what was written stays kept. */
  function backToTemplates() {
    setPhase('pick');
    setAttempted(false);
    setServerError(null);
    setTemplateParam(null);
    window.requestAnimationFrame(() => {
      document.getElementById(`${uid}-top`)?.scrollIntoView({ block: 'start', behavior: 'auto' });
    });
  }

  /** "Olduğu gibi yayınla": the ready survey goes live and its share screen opens. */
  async function publishReady(id: SurveyTemplateId) {
    const template = getSurveyTemplate(id);
    if (!template || !restaurant || inFlightRef.current) return;
    inFlightRef.current = true;
    setPublishing(id);
    setPublishError(null);
    let leaving = false;
    try {
      const res = await fetch('/api/surveys', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify(buildCreateBody(formFromTemplate(instantiateTemplate(template, locale)), restaurant.id, true)),
      });
      const json = (await res.json().catch(() => null)) as { survey?: { id?: string }; error?: unknown; message?: unknown } | null;
      const created = json?.survey?.id;
      if (!res.ok || !created) {
        setPublishError({ pick: id, message: describeSaveError(res.ok ? 500 : res.status, json, locale).message });
        return;
      }
      leaving = true;
      router.push(`/${locale}/dashboard/surveys/${created}?tab=share&new=1`);
    } catch {
      setPublishError({
        pick: id,
        message: isTr ? 'Bağlantı hatası. İnternetinizi kontrol edip tekrar deneyin.' : 'Connection error. Check your internet and try again.',
      });
    } finally {
      if (!leaving) {
        inFlightRef.current = false;
        setPublishing(null);
      }
    }
  }

  // ── Save ────────────────────────────────────────────────────────────────
  async function submit(action: SubmitAction) {
    if (inFlightRef.current || !restaurant) return;
    setLastAction(action);
    setAttempted(true);
    if (!validation.ok) {
      setServerError(null);
      if (validation.first) focusTarget(validation.first);
      return;
    }

    inFlightRef.current = true;
    setSubmitting(action);
    setServerError(null);
    let leaving = false;
    const connectionError: SaveErrorInfo = {
      kind: 'generic',
      message: isTr
        ? 'Bağlantı hatası. İnternetinizi kontrol edip tekrar deneyin.'
        : 'Connection error. Check your internet and try again.',
    };
    try {
      if (!isEdit) {
        const res = await fetch('/api/surveys', {
          method: 'POST',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify(buildCreateBody(form, restaurant.id, action === 'publish')),
        });
        const json = (await res.json().catch(() => null)) as {
          survey?: { id?: string };
          error?: unknown;
          message?: unknown;
        } | null;
        if (!res.ok) {
          setServerError(describeSaveError(res.status, json, locale));
          return;
        }
        const id = json?.survey?.id;
        if (!id) {
          setServerError(describeSaveError(500, null, locale));
          return;
        }
        leaving = true;
        kept.clear();
        await leave();
        router.push(`/${locale}/dashboard/surveys/${id}?tab=share&new=1`);
        return;
      }

      // Edit: save in place, then (draft only) publish.
      const surveyId = survey!.id;
      const res = await fetch(`/api/surveys/${surveyId}`, {
        method: 'PATCH',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify(buildPatchBody(form, initialForm)),
      });
      const json = (await res.json().catch(() => null)) as {
        survey?: { questions?: Array<{ id: string }> };
        error?: unknown;
        message?: unknown;
        question?: unknown;
      } | null;
      if (!res.ok) {
        setServerError(describeSaveError(res.status, json, locale));
        return;
      }

      if (action === 'saveAndPublish') {
        const pub = await fetch(`/api/surveys/${surveyId}/publish`, {
          method: 'POST',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify({ publish: true }),
        });
        if (!pub.ok) {
          // Saved, but not live. Stay here with the stored ids adopted, so a
          // retry matches the saved questions instead of looking stale.
          const savedIds = (json?.survey?.questions ?? []).map((q) => q.id);
          const rebased = rebaseAfterSave(form, savedIds);
          setForm(rebased);
          setInitialForm(rebased);
          const info = describeSaveError(pub.status, await pub.json().catch(() => null), locale);
          setServerError({
            kind: info.kind,
            message: `${
              isTr
                ? 'Değişiklikler kaydedildi ama anket yayınlanamadı.'
                : 'Your changes were saved, but the survey could not be published.'
            } ${info.message}`,
          });
          return;
        }
      }

      leaving = true;
      releaseGuard();
      router.push(
        action === 'saveAndPublish'
          ? `/${locale}/dashboard/surveys/${surveyId}?tab=share&new=1`
          : `/${locale}/dashboard/surveys/${surveyId}?saved=1`,
      );
    } catch {
      setServerError(connectionError);
    } finally {
      // While the redirect runs the buttons stay disabled (no double submit).
      if (!leaving) {
        inFlightRef.current = false;
        setSubmitting(null);
      }
    }
  }

  // ── Render helpers ──────────────────────────────────────────────────────
  const pageTitle = isEdit ? (survey?.title ?? '') : isTr ? 'Yeni anket' : 'New survey';
  const summary = isTr
    ? `${questionCount} soru, ${duration}`
    : `${questionCount} ${questionCount === 1 ? 'question' : 'questions'}, ${duration}`;
  // The business is named when it could be another one; the menu's switcher changes it.
  const namesBusiness = !isEdit && restaurants.length > 1;

  const previewBusiness = restaurant
    ? { id: restaurant.id, name: restaurant.name, slug: restaurant.slug, primaryColor: restaurant.primaryColor }
    : null;

  const publishes = lastAction === 'publish' || lastAction === 'saveAndPublish';
  const missingMessage =
    attempted && !validation.ok
      ? isTr
        ? `${publishes ? 'Yayınlamadan' : 'Kaydetmeden'} önce ${validation.count} eksik var.`
        : `${validation.count} ${validation.count === 1 ? 'thing' : 'things'} to fix before ${publishes ? 'publishing' : 'saving'}.`
      : null;

  const canPublish = !moduleOff;
  const showSaveAndPublish = isEdit && !isPublished && canPublish;

  // ── No business at all (should not happen: the page redirects) ──────────
  if (!restaurant) return null;

  const shell = 'relative mx-auto w-full max-w-[1280px] px-4 py-6 sm:px-7 lg:pb-8 lg:pt-4';

  // ── Create + module off: only the notice ────────────────────────────────
  if (!isEdit && moduleOff) {
    return (
      <div data-survey-editor="" className={shell}>
        <PageHeader trail={[{ label: isTr ? 'Anketler' : 'Surveys', href: listHref }]} title={pageTitle} subtitle={restaurant.name} />
        <PlanLockedNotice module="surveys" locale={locale} businessName={restaurant.name} note={MODULE_OFF_NOTE[locale]} showForViewers />
        <Link href={listHref} className="bz-btn mt-4">
          {isTr ? 'Anketlere dön' : 'Back to surveys'}
        </Link>
      </div>
    );
  }

  const spinner = (action: SubmitAction) => submitting === action && <Loader2 size={16} className="animate-spin" aria-hidden="true" />;

  const stickyBar = (
    <WizardFooter
      className="mt-5"
      top={
        serverError ? (
          <div role="alert" className="flex flex-wrap items-center gap-x-4 text-[13px] leading-[1.45] text-pn-negative">
            <p className="min-w-0 flex-1 basis-[240px]">{serverError.message}</p>
            {serverError.kind === 'stale' && (
              <button
                type="button"
                className="inline-flex min-h-[44px] items-center text-pn-ink underline underline-offset-4"
                onClick={() => {
                  releaseGuard();
                  window.location.reload();
                }}
              >
                {isTr ? 'Sayfayı yenile' : 'Reload the page'}
              </button>
            )}
          </div>
        ) : missingMessage ? (
          <p role="status" aria-live="polite" className="text-[13px] text-pn-negative sm:text-right">
            {missingMessage}
          </p>
        ) : undefined
      }
    >
      <Link href={detailHref} className={`${WIZARD_BACK_DESKTOP_CLASS} sm:mr-auto`}>
        {isTr ? 'Vazgeç' : isEdit ? 'Discard' : 'Cancel'}
      </Link>

      <button
        type="button"
        className="bz-btn !bg-pn-canvas max-sm:!w-11 max-sm:!px-0 [@media(min-width:1024px)_and_(min-height:740px)]:!hidden"
        aria-label={isTr ? 'Önizle' : 'Preview'}
        onClick={() => setPreviewOpen(true)}
      >
        <Smartphone size={17} aria-hidden="true" />
        <span className="max-sm:hidden">{isTr ? 'Önizle' : 'Preview'}</span>
      </button>

      {isEdit ? (
        <>
          <button
            type="button"
            id={`${uid}-save`}
            className={showSaveAndPublish ? WIZARD_BACK_CLASS : WIZARD_NEXT_CLASS}
            disabled={busy}
            aria-busy={submitting === 'save' || undefined}
            onClick={() => void submit('save')}
          >
            {spinner('save')}
            {isTr ? 'Kaydet' : 'Save'}
          </button>
          {showSaveAndPublish && (
            <button
              type="button"
              id={`${uid}-save-publish`}
              className={WIZARD_NEXT_CLASS}
              disabled={busy}
              aria-busy={submitting === 'saveAndPublish' || undefined}
              onClick={() => void submit('saveAndPublish')}
            >
              {spinner('saveAndPublish')}
              <BarLabel short={isTr ? 'Yayınla' : 'Publish'} full={isTr ? 'Kaydet ve yayınla' : 'Save and publish'} />
            </button>
          )}
        </>
      ) : (
        <>
          <button
            type="button"
            id={`${uid}-draft`}
            className={WIZARD_BACK_CLASS}
            disabled={busy}
            aria-busy={submitting === 'draft' || undefined}
            onClick={() => void submit('draft')}
          >
            {spinner('draft')}
            <BarLabel short={isTr ? 'Taslak' : 'Draft'} full={isTr ? 'Taslak olarak kaydet' : 'Save as a draft'} />
          </button>
          <button
            type="button"
            id={`${uid}-publish`}
            className={WIZARD_NEXT_CLASS}
            disabled={busy}
            aria-busy={submitting === 'publish' || undefined}
            onClick={() => void submit('publish')}
          >
            {spinner('publish')}
            {isTr ? 'Yayınla' : 'Publish'}
          </button>
        </>
      )}
    </WizardFooter>
  );

  const editing = phase === 'edit';

  // `relative` on the wrapper: `sr-only` helpers and the switch internals are
  // absolutely positioned, and without a positioned ancestor inside the panel's
  // scroll column they belong to the (overflow-hidden) shell. That makes the
  // whole shell programmatically scrollable, and a focus() on a new question then
  // slides the sidebar and topbar up by ~200 px.
  return (
    <div data-survey-editor="" className={shell}>
      <div id={`${uid}-top`} className="scroll-mt-24">
        <PageHeader
          trail={[
            { label: isTr ? 'Anketler' : 'Surveys', href: listHref },
            ...(isEdit && detailHref ? [{ label: pageTitle, href: detailHref }] : []),
          ]}
          crumb={isEdit ? (isTr ? 'Düzenle' : 'Edit') : undefined}
          title={pageTitle}
          subtitle={
            editing ? (
              <>
                {namesBusiness && `${restaurant.name}, `}
                <span data-testid="survey-summary">{summary}</span>
                {isEdit && isPublished && (isTr ? '. Yayında: kaydettikleriniz müşterilere hemen yansır.' : '. Live: what you save reaches customers at once.')}
              </>
            ) : namesBusiness ? (
              isTr ? (
                `${restaurant.name} için`
              ) : (
                `For ${restaurant.name}`
              )
            ) : undefined
          }
          more={
            !isEdit && editing
              ? [{ id: 'change', label: isTr ? 'Başka anket seç' : 'Pick another survey', onSelect: backToTemplates }]
              : undefined
          }
        />
      </div>

      {!editing ? (
        <>
          {dirty && (
            <p className="mb-3 flex flex-wrap items-center gap-x-4 px-1 text-[14px] text-pn-muted">
              {isTr ? 'Yarım kalan anketiniz duruyor.' : 'Your unfinished survey is still here.'}
              <button
                type="button"
                className="inline-flex min-h-[44px] items-center text-pn-ink underline underline-offset-4"
                onClick={() => {
                  setPhase('edit');
                  setTemplateParam(pick);
                }}
              >
                {isTr ? 'Devam edin' : 'Go on with it'}
              </button>
            </p>
          )}
          <SurveyTemplatePicker
            locale={locale}
            sector={sector}
            onEdit={pickTemplate}
            onPublish={(id) => void publishReady(id)}
            publishing={publishing}
            error={publishError}
          />
        </>
      ) : (
        <>
          {kept.restored && (
            <div className="mb-3 px-1">
              <WizardDraftNote
                locale={locale}
                onRestart={() => {
                  startFrom(pick);
                  backToTemplates();
                }}
              />
            </div>
          )}
          <div className="[@media(min-width:1024px)_and_(min-height:740px)]:grid [@media(min-width:1024px)_and_(min-height:740px)]:grid-cols-[minmax(0,1fr)_380px] [@media(min-width:1024px)_and_(min-height:740px)]:items-start [@media(min-width:1024px)_and_(min-height:740px)]:gap-6">
            <div className="min-w-0 space-y-3">
              {/* 1 · Title */}
              <section className="bz-card space-y-4 p-5 sm:p-6" aria-label={isTr ? 'Anketin başlığı' : 'Survey title'}>
                <Field label={isTr ? 'Başlık' : 'Title'} htmlFor={ids.title} error={attempted ? validation.titleError : null}>
                  <input
                    id={ids.title}
                    className="bz-input scroll-mt-24 scroll-mb-[calc(var(--dash-bottom-nav-h,0px)+120px)]"
                    value={form.title}
                    maxLength={TITLE_MAX}
                    autoComplete="off"
                    enterKeyHint="next"
                    placeholder={isTr ? 'Bugün nasıldı?' : 'How was it today?'}
                    onChange={(e) => patch({ title: e.target.value })}
                  />
                </Field>

                {descriptionOpen ? (
                  <Field label={isTr ? 'Açıklama (isteğe bağlı)' : 'Description (optional)'} htmlFor={ids.description}>
                    <textarea
                      id={ids.description}
                      className="bz-input min-h-[84px]"
                      value={form.description}
                      maxLength={DESCRIPTION_MAX}
                      onChange={(e) => patch({ description: e.target.value })}
                    />
                  </Field>
                ) : (
                  <button
                    type="button"
                    className="-my-2 inline-flex min-h-[44px] items-center text-[14px] text-pn-ink underline underline-offset-4 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-pn-accent"
                    onClick={() => {
                      setDescriptionOpen(true);
                      window.requestAnimationFrame(() => document.getElementById(ids.description)?.focus());
                    }}
                  >
                    {form.description.trim() ? (isTr ? 'Açıklamayı düzenle' : 'Edit the description') : isTr ? 'Açıklama ekle' : 'Add a description'}
                  </button>
                )}
              </section>

              {/* 2 · Questions: one card, one row per question. */}
              <section aria-labelledby={`${uid}-questions-h`} className="bz-card p-5 sm:p-6">
                <h2 id={`${uid}-questions-h`} className="pn-card-title text-pn-ink">
                  {isTr ? 'Sorular' : 'Questions'}
                </h2>
                {responseCount > 0 && (
                  <p className="mt-0.5 text-[13px] leading-[1.5] text-pn-muted">
                    {isTr ? 'Yanıtı olan soruların tipi değişmez.' : 'The type of an answered question stays.'}
                  </p>
                )}
                <ol className="pn-list">
                  {form.questions.map((q, index) => (
                    <QuestionCard
                      key={q.localId}
                      ref={(handle) => {
                        if (handle) cardRefs.current.set(q.localId, handle);
                        else cardRefs.current.delete(q.localId);
                      }}
                      locale={locale}
                      question={q}
                      index={index}
                      total={questionCount}
                      errors={attempted ? validation.questionErrors[q.localId] : undefined}
                      maxReached={maxReached}
                      onChange={(next) => updateQuestion(q.localId, next)}
                      onMove={(direction) => move(index, direction)}
                      onDuplicate={() => duplicate(index)}
                      onDelete={() => requestDelete(q)}
                    />
                  ))}
                </ol>
                {attempted && validation.questionsError && (
                  <p role="alert" className="mt-2 text-[13px] text-pn-negative">
                    {validation.questionsError}
                  </p>
                )}
                <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-2">
                  <PulseMenu
                    align="start"
                    className={`min-w-[230px] ${MENU_TOUCH}`}
                    trigger={
                      <button id={`${uid}-add-first`} type="button" className="bz-btn" disabled={maxReached}>
                        <Plus size={17} aria-hidden="true" />
                        {isTr ? 'Soru ekle' : 'Add a question'}
                      </button>
                    }
                  >
                    {QUESTION_TYPE_MENU_ORDER.map((type) => {
                      const Icon = QUESTION_TYPE_ICONS[type];
                      return (
                        <PulseMenuItem key={type} icon={<Icon size={16} />} onSelect={() => addQuestion(type)}>
                          {QUESTION_TYPE_LABELS[type][locale]}
                        </PulseMenuItem>
                      );
                    })}
                  </PulseMenu>
                  {(maxReached || questionCount > 5) && (
                    <p className="min-w-0 flex-1 basis-[200px] text-[13px] leading-[1.45] text-pn-muted">
                      {maxReached
                        ? isTr
                          ? `Bir ankette en çok ${MAX_QUESTIONS_PER_SURVEY} soru olur.`
                          : `A survey takes ${MAX_QUESTIONS_PER_SURVEY} questions at most.`
                        : isTr
                          ? 'Uzun anketler yarım bırakılır, 3-5 soru yeter.'
                          : 'Long surveys get abandoned, 3-5 questions are enough.'}
                    </p>
                  )}
                </div>
                {sector === 'clinic' && (
                  <p className="mt-4 text-[13px] leading-[1.5] text-pn-muted">
                    {isTr
                      ? 'Teşhis ya da tedavi gibi sağlık bilgisi sormayın; KVKK’da özel nitelikli veridir.'
                      : 'Do not ask about diagnosis or treatment; health data is a special category under KVKK.'}
                  </p>
                )}
                <p className="sr-only" aria-live="polite" role="status">
                  {announcement}
                </p>
              </section>

              {/* 3 · Look and settings, each with what it is set to. */}
              <section className="bz-card px-5 pb-2 pt-5 sm:px-6 sm:pt-6" aria-labelledby={`${uid}-settings-h`}>
                <h2 id={`${uid}-settings-h`} className="pn-card-title mb-1 text-pn-ink">
                  {isTr ? 'Ayarlar' : 'Settings'}
                </h2>
                <ul className="pn-list">
                  <Fold
                    label={isTr ? 'Renk' : 'Colour'}
                    value={
                      <span
                        aria-hidden="true"
                        className="inline-block h-5 w-5 rounded-full align-middle shadow-[inset_0_0_0_1px_rgba(17,17,16,0.12)]"
                        style={{ background: normaliseHex(form.accentColor) ?? form.accentColor }}
                      />
                    }
                  >
                    <AccentPicker locale={locale} value={form.accentColor} brandColor={brandColor} onChange={(hex) => patch({ accentColor: hex })} />
                  </Fold>
                  <Fold label={isTr ? 'Teşekkür mesajı' : 'Thank-you message'} value={form.thankYouMessage.trim() || SURVEY_TEMPLATE_THANK_YOU[locale]}>
                    <textarea
                      id={ids.thanks}
                      className="bz-input min-h-[84px]"
                      value={form.thankYouMessage}
                      maxLength={THANK_YOU_MAX}
                      placeholder={SURVEY_TEMPLATE_THANK_YOU[locale]}
                      aria-label={isTr ? 'Teşekkür mesajı' : 'Thank-you message'}
                      onChange={(e) => patch({ thankYouMessage: e.target.value })}
                    />
                  </Fold>
                  <Fold
                    id={ids.coupon}
                    label={isTr ? 'Teşekkür kuponu' : 'Thank-you coupon'}
                    value={form.couponCode.trim() || form.couponLabel.trim() || (isTr ? 'Yok' : 'None')}
                  >
                    <div className="grid gap-4 sm:grid-cols-2">
                      <Field label={isTr ? 'Kupon kodu' : 'Coupon code'} htmlFor={ids.couponCode}>
                        <input
                          id={ids.couponCode}
                          className="bz-input"
                          value={form.couponCode}
                          maxLength={40}
                          autoComplete="off"
                          autoCapitalize="characters"
                          placeholder="TESEKKUR10"
                          onChange={(e) => patch({ couponCode: e.target.value })}
                        />
                      </Field>
                      <Field label={isTr ? 'Ne kazandırır' : 'What it gives'} htmlFor={ids.couponLabel} error={attempted ? validation.couponError : null}>
                        <input
                          id={ids.couponLabel}
                          className="bz-input"
                          value={form.couponLabel}
                          maxLength={120}
                          autoComplete="off"
                          placeholder={isTr ? 'Bir sonraki ziyarette %10 indirim' : '10% off your next visit'}
                          onChange={(e) => patch({ couponLabel: e.target.value })}
                        />
                      </Field>
                    </div>
                    <p className="mt-3 text-[13px] leading-[1.5] text-pn-muted">
                      {isTr ? 'Teşekkür ekranında görünür. Geçerlilik gibi koşulları açıklamaya yazın.' : 'It shows on the thank-you screen. Put terms such as validity in the text.'}
                    </p>
                  </Fold>
                  <li>
                    <label className="flex min-h-[56px] cursor-pointer items-center justify-between gap-4 py-3">
                    <span className="min-w-0">
                      <span className="block text-[15px] text-pn-ink">{isTr ? 'İletişim bilgisi iste' : 'Ask for contact details'}</span>
                      <span className="block text-[13px] leading-[1.45] text-pn-muted">
                        {isTr ? 'Müşteri isterse bırakır; KVKK metni kendiliğinden görünür.' : 'Optional for the customer; the KVKK notice shows by itself.'}
                      </span>
                    </span>
                    <APSwitch
                      checked={form.collectContact}
                      onChange={(next) => patch({ collectContact: next })}
                      ariaLabel={isTr ? 'İletişim bilgisi iste' : 'Ask for contact details'}
                    />
                    </label>
                  </li>
                </ul>
              </section>

              {isEdit && moduleOff && (
                <PlanLockedNotice module="surveys" locale={locale} variant="inline" surface="white" businessName={restaurant.name} note={MODULE_OFF_NOTE[locale]} />
              )}
            </div>

            {/* Desktop: live phone preview, sticky below the topbar */}
            <aside
              className="hidden self-start [@media(min-width:1024px)_and_(min-height:740px)]:sticky [@media(min-width:1024px)_and_(min-height:740px)]:top-4 [@media(min-width:1024px)_and_(min-height:740px)]:block"
              aria-label={isTr ? 'Müşterinin göreceği ekran' : 'What customers will see'}
            >
              {isDesktop && previewBusiness && <SurveyPhonePreview locale={locale} form={form} business={previewBusiness} />}
            </aside>
          </div>

          {stickyBar}
        </>
      )}

      {/* Phone preview in a modal below lg */}
      {previewOpen && previewBusiness && !isDesktop && (
        <Modal onClose={() => setPreviewOpen(false)} size={420} title={isTr ? 'Müşterinin göreceği ekran' : 'What customers will see'}>
          <SurveyPhonePreview locale={locale} form={form} business={previewBusiness} />
        </Modal>
      )}

      {guardDialog}
      {confirmEl}
    </div>
  );
}

// ── Action bar label ────────────────────────────────────────────────────────

/** One word on phones (three controls share the bar), the full phrase from 640px. */
function BarLabel({ short, full }: { short: string; full: string }) {
  return (
    <>
      <span className="sm:hidden">{short}</span>
      <span className="max-sm:hidden">{full}</span>
    </>
  );
}

// ── Accent colour ───────────────────────────────────────────────────────────

function AccentPicker({
  locale,
  value,
  brandColor,
  onChange,
}: {
  locale: EditorLocale;
  value: string;
  brandColor: string;
  onChange: (hex: string) => void;
}) {
  const isTr = locale === 'tr';
  const { swatches, brand } = accentChoices(brandColor);
  const current = normaliseHex(value) ?? value.toUpperCase();
  const custom = !isPresetAccent(value, brandColor);

  const ring =
    'inline-flex h-12 w-12 shrink-0 items-center justify-center rounded-full focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-pn-accent';
  const dot = 'block h-9 w-9 rounded-full shadow-[inset_0_0_0_1px_rgba(17,17,16,0.12)]';
  const chosen = 'outline outline-2 outline-offset-2 outline-pn-ink';

  return (
    <div role="radiogroup" aria-label={isTr ? 'Renk' : 'Colour'} className="-m-1 flex flex-wrap items-center">
      {[...swatches.map((c) => ({ hex: c.hex, name: isTr ? c.tr : c.en })), ...(brand ? [{ hex: brand, name: isTr ? 'Marka rengim' : 'My brand colour' }] : [])].map((c) => (
        <button key={c.hex} type="button" role="radio" aria-checked={current === c.hex} aria-label={c.name} title={c.name} className={ring} onClick={() => onChange(c.hex)}>
          <span aria-hidden="true" className={`${dot} ${current === c.hex ? chosen : ''}`} style={{ background: c.hex }} />
        </button>
      ))}
      <label className="relative ml-1 inline-flex min-h-[48px] cursor-pointer items-center gap-2 rounded-full px-1 text-[14px] text-pn-ink focus-within:ring-2 focus-within:ring-pn-accent">
        {custom && <span aria-hidden="true" className={`${dot} ${chosen}`} style={{ background: current }} />}
        <span className="underline underline-offset-4">{isTr ? 'Başka renk' : 'Another colour'}</span>
        <input
          type="color"
          className="absolute inset-0 h-full w-full cursor-pointer opacity-0"
          value={normaliseHex(value)?.toLowerCase() ?? '#c6f24e'}
          aria-label={isTr ? 'Başka renk seç' : 'Pick another colour'}
          onChange={(e) => onChange(e.target.value.toUpperCase())}
        />
      </label>
    </div>
  );
}
