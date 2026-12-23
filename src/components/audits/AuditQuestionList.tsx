'use client';

// Denetim Merkezi — builder'ın madde listesi (spec §3.4).
//
// Tek bileşen: hızlı ekleme satırı + sürüklenebilir madde listesi + "Detay"
// editörü. Eski wizard ile edit ekranındaki iki kopya `SortableQuestionItem`
// bunun yerine geçer.
//
//   • Hızlı ekleme: metin + tür çipleri; Enter maddeyi varsayılanlarla ekler ve
//     odak kutuda kalır → 6 maddelik kontrol listesi = 6 × (yaz + Enter).
//     "Seçenekli" seçenek istediği için editörü hemen açar.
//   • Hazır maddeler (`SuggestedItems`): sektöre göre, dokununca eklenir; boş
//     listede açık, dolu listede kapalı gelir. `sector` verilmezse görünmez.
//   • Satır tek sıradır: sürükle, numara, yerinde düzenlenen metin (otomatik
//     boy), Evet/Hayır'da uygun cevap seçici (diğerlerinde cevap türü),
//     "Detay", sil. Zorunluluk, ağırlık, seçenekler "Detay"dadır; satırda
//     yalnız varsayılandan farklıysa kısa not olarak görünür.
//   • Düzen kapsayıcıya göre kırılır (`@container/items`): dar yerde cevap ve
//     düğmeler metnin altına iner (telefon, admin penceresi).
//   • Yanıt almış maddeler (kalıcı id'si `answeredIds`'te) kilitli: tür /
//     seçenek / uygun cevap / ağırlık değişmez, silinemez; metin serbest.

import {
  memo,
  useCallback,
  useEffect,
  useId,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import { Check, GripVertical, Lock, Plus, Trash2 } from 'lucide-react';
import {
  type Announcements,
  DndContext,
  type DragEndEvent,
  KeyboardSensor,
  PointerSensor,
  TouchSensor,
  closestCenter,
  useSensor,
  useSensors,
} from '@dnd-kit/core';
import {
  SortableContext,
  arrayMove,
  sortableKeyboardCoordinates,
  useSortable,
  verticalListSortingStrategy,
} from '@dnd-kit/sortable';
import { CSS } from '@dnd-kit/utilities';
import type { Locale } from '@/lib/translations';
import { humanQuestionType, type AuditKind } from '@/lib/audits/kind';
import { getYesNoDefaultOptions } from '@/lib/audits/options';
import { makeDefaultQuestion, type AuditBuilderQuestion } from '@/lib/audits/question-normalize';
import type { AuditSector } from '@/lib/audits/types';
import AuditQuestionEditor from './AuditQuestionEditor';
import ChipRadioGroup from './ChipRadioGroup';
import SuggestedItems from './SuggestedItems';
import {
  QUICK_ADD_TYPES,
  applyDraftToQuestion,
  defaultQuickAddType,
  expectedAnswerLabel,
  questionToDraft,
  quickAddLabel,
  yesNoCorrectIndex,
  type QuickAddType,
} from './audit-ui';

export const AUDIT_MAX_QUESTIONS = 100;

export interface AuditQuestionListProps {
  /** Arayüz dili. */
  locale: Locale;
  /** Denetimin dili (Evet/Hayır ↔ Yes/No). */
  auditLocale: 'tr' | 'en';
  /** Türetilmiş tür: "Uygun cevap" / "Doğru cevap" ve yer tutucu metni. */
  kind: AuditKind;
  /** Hızlı ekleme çipinin başlangıç değeri (oluşturmada seçilen tür). */
  startKind: AuditKind;
  /** Hazır maddeler bu sektöre göre seçilir; verilmezse bölüm görünmez. */
  sector?: AuditSector;
  questions: AuditBuilderQuestion[];
  onChange: (next: AuditBuilderQuestion[]) => void;
  /** Yanıt almış sorular (kalıcı id'ler). */
  answeredIds?: ReadonlySet<string>;
  /** clientKey → doğrulama hatası. */
  errors?: Readonly<Record<string, string>>;
  /** Hızlı ekleme kutusunun id'si (builder başlıktan Enter ile buraya odaklar). */
  inputId?: string;
  max?: number;
}

// ─── Yardımcılar ────────────────────────────────────────────────────────

const useIsoLayoutEffect = typeof window === 'undefined' ? useEffect : useLayoutEffect;

/** Yerinde düzenlenen madde metni: içeriğe göre boy ayarlar, Enter odağı kutuya taşır. */
function AutoTextarea({
  value,
  onChange,
  onEnter,
  ariaLabel,
  invalid,
  placeholder,
}: {
  value: string;
  onChange: (v: string) => void;
  onEnter: () => void;
  ariaLabel: string;
  invalid: boolean;
  placeholder: string;
}) {
  const ref = useRef<HTMLTextAreaElement>(null);

  const fit = useCallback(() => {
    const el = ref.current;
    if (!el) return;
    el.style.height = 'auto';
    el.style.height = `${el.scrollHeight}px`;
  }, []);

  useIsoLayoutEffect(() => {
    fit();
  }, [value, fit]);

  // Genişlik değişince (döndürme, yan panel) satır sayısı da değişir.
  useEffect(() => {
    const el = ref.current;
    if (!el || typeof ResizeObserver === 'undefined') return;
    let lastWidth = el.clientWidth;
    const ro = new ResizeObserver(() => {
      const w = el.clientWidth;
      if (w !== lastWidth) {
        lastWidth = w;
        fit();
      }
    });
    ro.observe(el);
    return () => ro.disconnect();
  }, [fit]);

  return (
    <textarea
      ref={ref}
      rows={1}
      value={value}
      maxLength={2000}
      placeholder={placeholder}
      aria-label={ariaLabel}
      aria-invalid={invalid || undefined}
      enterKeyHint="next"
      onChange={(e) => onChange(e.target.value)}
      onKeyDown={(e) => {
        // Enter = bitir ve hızlı ekleme kutusuna geç; Shift+Enter yeni satır.
        if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) {
          e.preventDefault();
          onEnter();
        }
      }}
      className={[
        'block w-full resize-none overflow-hidden rounded-[14px] border bg-transparent px-2 py-1.5',
        'text-[16px] leading-snug text-pn-ink sm:text-[14px]',
        'placeholder:text-[#A3A3A3] hover:border-pn-line hover:bg-white',
        'focus:bg-white focus:outline-none focus:ring-2 focus:ring-pn-accent/50',
        invalid
          ? 'border-[#FCA5A5] focus:border-[#DC2626]'
          : 'border-transparent focus:border-pn-accent',
      ].join(' ')}
    />
  );
}

// ─── Satır ──────────────────────────────────────────────────────────────

/** Uygun cevap: iki seçenekli bölümlü seçici. Seçili olan işaretli ve lime tonunda. */
function AnswerToggle({
  name,
  label,
  value,
  options,
  disabled,
  onChange,
}: {
  name: string;
  label: string;
  value: 0 | 1 | -1;
  options: readonly string[];
  disabled: boolean;
  onChange: (idx: 0 | 1) => void;
}) {
  return (
    <span
      role="radiogroup"
      aria-label={label}
      className="inline-flex rounded-full bg-white p-0.5 max-sm:bg-[#F6F6F6] [[role=dialog]_&]:!bg-white"
    >
      {([0, 1] as const).map((idx) => (
        <label key={idx} className="relative inline-flex">
          <input
            type="radio"
            name={name}
            checked={value === idx}
            disabled={disabled}
            onChange={() => onChange(idx)}
            className="peer sr-only"
          />
          <span className="inline-flex min-h-10 cursor-pointer select-none items-center gap-1 rounded-full px-3 text-[13px] font-medium text-[#737373] transition-colors hover:text-pn-ink peer-checked:bg-pn-accent-soft peer-checked:text-pn-ink peer-focus-visible:outline peer-focus-visible:outline-2 peer-focus-visible:outline-pn-accent peer-disabled:cursor-not-allowed @[620px]/items:min-h-8">
            {value === idx && <Check size={13} strokeWidth={2.4} aria-hidden="true" />}
            {options[idx]}
          </span>
        </label>
      ))}
    </span>
  );
}

interface RowProps {
  q: AuditBuilderQuestion;
  index: number;
  locale: Locale;
  auditLocale: 'tr' | 'en';
  kind: AuditKind;
  locked: boolean;
  error: string | null;
  onPrompt: (key: string, value: string) => void;
  onExpected: (key: string, idx: 0 | 1) => void;
  onDetail: (key: string) => void;
  onRemove: (key: string) => void;
  onEnterPrompt: () => void;
}

const QuestionRow = memo(function QuestionRow({
  q,
  index,
  locale,
  auditLocale,
  kind,
  locked,
  error,
  onPrompt,
  onExpected,
  onDetail,
  onRemove,
  onEnterPrompt,
}: RowProps) {
  const isTr = locale === 'tr';
  const radioName = useId();
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({
    id: q.clientKey,
  });
  const style: React.CSSProperties = {
    transform: CSS.Transform.toString(transform),
    transition,
    ...(isDragging ? { boxShadow: '0 8px 20px -4px rgba(0,0,0,0.18)', zIndex: 20 } : {}),
  };

  const yesNoOptions = getYesNoDefaultOptions(auditLocale);
  const yesNoIdx = yesNoCorrectIndex(q.correctAnswer);
  const isChoice = q.type === 'single' || q.type === 'multi';
  const filledOptions = (q.options ?? []).filter((o) => o.trim().length > 0);
  const choiceNeedsOptions = isChoice && filledOptions.length < 2;
  const noun = kind === 'quiz' ? (isTr ? 'Soru' : 'Question') : isTr ? 'Madde' : 'Item';
  const expected = expectedAnswerLabel(kind, locale);
  const hasCorrect =
    q.correctAnswer !== null &&
    q.correctAnswer !== undefined &&
    !(Array.isArray(q.correctAnswer) && q.correctAnswer.length === 0);
  const unscored =
    (q.type === 'yes_no' && yesNoIdx === -1) || (isChoice && !choiceNeedsOptions && !hasCorrect);

  // Yalnız varsayılandan farklı olanlar yazılır; düz bir maddede bu satır yoktur.
  const notes: Array<{ key: string; node: React.ReactNode }> = [];
  if (isChoice && !choiceNeedsOptions) {
    notes.push({
      key: 'options',
      node: isTr ? `${filledOptions.length} seçenek` : `${filledOptions.length} options`,
    });
    if (hasCorrect) {
      const n = Array.isArray(q.correctAnswer) ? q.correctAnswer.length : 1;
      notes.push({
        key: 'correct',
        node:
          n > 1
            ? isTr
              ? `${n} doğru cevap`
              : `${n} correct answers`
            : `${expected}: ${String(Array.isArray(q.correctAnswer) ? q.correctAnswer[0] : q.correctAnswer)}`,
      });
    }
  }
  if (unscored) {
    notes.push({
      key: 'unscored',
      node: isTr ? `${expected} seçilmedi, puana katılmaz` : `No ${expected.toLowerCase()} set, not scored`,
    });
  }
  if (!q.isRequired) notes.push({ key: 'optional', node: isTr ? 'Boş bırakılabilir' : 'Can be left empty' });
  if (q.weight > 1) {
    notes.push({ key: 'weight', node: isTr ? `Puanda ${q.weight} kat sayılır` : `Counts ${q.weight} times in the score` });
  }
  if (locked) {
    notes.push({
      key: 'locked',
      node: (
        <span
          className="inline-flex items-center gap-1"
          title={
            isTr
              ? 'Bu maddeye yanıt verilmiş; türü ve seçenekleri değişmez.'
              : 'This item has answers; its type and options are fixed.'
          }
        >
          <Lock size={12} aria-hidden="true" />
          {isTr ? 'Yanıt almış' : 'Has answers'}
        </span>
      ),
    });
  }

  const quietButton =
    'inline-flex min-h-11 shrink-0 items-center justify-center rounded-full text-[13px] font-medium transition-colors hover:bg-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-pn-accent @[620px]/items:min-h-9 max-sm:hover:bg-[#F6F6F6]';

  return (
    <li
      ref={setNodeRef}
      style={style}
      data-q-key={q.clientKey}
      className={[
        'scroll-mt-24 rounded-[16px] bg-pn-canvas p-1.5 transition-[background-color,box-shadow] duration-200 [[role=dialog]_&]:bg-[#F6F6F6]',
        isDragging ? 'shadow-[inset_0_0_0_1.5px_var(--color-pn-accent)]' : '',
        error ? 'shadow-[inset_0_0_0_1.5px_#FCA5A5]' : '',
      ].join(' ')}
    >
      <div className="flex items-start">
        <button
          type="button"
          className="flex h-11 w-8 shrink-0 cursor-grab touch-none items-center justify-center rounded-full text-[#9A9A9A] transition-colors hover:bg-white hover:text-pn-ink active:cursor-grabbing focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-pn-accent max-sm:hover:bg-[#F6F6F6] @[620px]/items:h-10"
          aria-label={isTr ? `${noun} ${index + 1}: sırayı değiştir` : `${noun} ${index + 1}: reorder`}
          {...attributes}
          {...listeners}
        >
          <GripVertical size={14} aria-hidden="true" />
        </button>
        <span
          aria-hidden="true"
          className="w-5 shrink-0 text-right text-[13px] leading-[44px] tabular-nums text-[#737373] @[620px]/items:leading-10"
        >
          {index + 1}
        </span>

        <div className="ml-1.5 flex min-w-0 flex-1 flex-col @[620px]/items:flex-row @[620px]/items:items-start @[620px]/items:gap-3">
          <div className="min-w-0 flex-1 py-[5px] @[620px]/items:py-[3px]">
            <AutoTextarea
              value={q.prompt}
              onChange={(v) => onPrompt(q.clientKey, v)}
              onEnter={onEnterPrompt}
              ariaLabel={`${noun} ${index + 1}`}
              invalid={Boolean(error) && !q.prompt.trim()}
              placeholder={isTr ? `${noun} metni` : `${noun} text`}
            />
            {notes.length > 0 && (
              <p className="flex flex-wrap gap-x-3 gap-y-0.5 px-2 pb-1 text-[13px] leading-[1.45] text-[#737373]">
                {notes.map((n) => (
                  <span key={n.key} className="min-w-0 break-words">
                    {n.node}
                  </span>
                ))}
              </p>
            )}
            {(error || choiceNeedsOptions) && (
              <p className="px-2 pb-1 text-[13px] font-medium text-[#B91C1C]" role="alert">
                {error ??
                  (isTr ? 'En az 2 seçenek yazın. "Detay"dan ekleyebilirsiniz.' : 'Write at least 2 options. Add them under "Details".')}
              </p>
            )}
          </div>

          <div className="flex min-h-11 items-center gap-1 @[620px]/items:min-h-10 @[620px]/items:shrink-0">
            <div className="min-w-0 pl-1 @[620px]/items:w-[150px] @[620px]/items:pl-0">
              {q.type === 'yes_no' ? (
                <AnswerToggle
                  name={`${radioName}-ok`}
                  label={`${expected}, ${noun.toLocaleLowerCase(isTr ? 'tr-TR' : 'en-US')} ${index + 1}`}
                  value={yesNoIdx}
                  options={yesNoOptions}
                  disabled={locked}
                  onChange={(idx) => onExpected(q.clientKey, idx)}
                />
              ) : (
                <span className="px-1 text-[13px] text-[#525252]">{humanQuestionType(q.type, locale)}</span>
              )}
            </div>
            <button
              type="button"
              onClick={() => onDetail(q.clientKey)}
              className={`${quietButton} ml-auto px-3 text-pn-ink`}
              aria-label={isTr ? `${noun} ${index + 1}: detay` : `${noun} ${index + 1}: details`}
            >
              {isTr ? 'Detay' : 'Details'}
            </button>
            <button
              type="button"
              onClick={() => onRemove(q.clientKey)}
              disabled={locked}
              title={locked ? (isTr ? 'Yanıt almış madde silinemez.' : 'An item with answers cannot be deleted.') : undefined}
              aria-label={
                locked
                  ? isTr
                    ? `${noun} ${index + 1} silinemez: yanıt almış`
                    : `${noun} ${index + 1} cannot be deleted: it has answers`
                  : isTr
                    ? `${noun} ${index + 1}: sil`
                    : `${noun} ${index + 1}: delete`
              }
              className={`${quietButton} w-11 text-[#737373] hover:text-[#B42318] disabled:cursor-not-allowed disabled:opacity-40 @[620px]/items:w-9`}
            >
              <Trash2 size={15} aria-hidden="true" />
            </button>
          </div>
        </div>
      </div>
    </li>
  );
});

// ─── Liste ──────────────────────────────────────────────────────────────

export default function AuditQuestionList({
  locale,
  auditLocale,
  kind,
  startKind,
  sector,
  questions,
  onChange,
  answeredIds,
  errors,
  inputId,
  max = AUDIT_MAX_QUESTIONS,
}: AuditQuestionListProps) {
  const isTr = locale === 'tr';
  const baseId = useId();
  const dndId = useId();
  const quickInputId = inputId ?? `${baseId}-quick`;
  const quickLabelId = `${baseId}-quick-lbl`;
  const quickTypeLabelId = `${baseId}-quick-type`;
  const inputRef = useRef<HTMLInputElement>(null);

  const [text, setText] = useState('');
  const [quickType, setQuickType] = useState<QuickAddType>(() => defaultQuickAddType(startKind));
  const [editingKey, setEditingKey] = useState<string | null>(null);
  const [announce, setAnnounce] = useState('');

  // Satır callback'leri kararlı kalsın (React.memo) → son listeyi ref'ten oku.
  const qRef = useRef(questions);
  qRef.current = questions;
  const onChangeRef = useRef(onChange);
  onChangeRef.current = onChange;
  const answeredRef = useRef(answeredIds);
  answeredRef.current = answeredIds;

  const atMax = questions.length >= max;
  const noun = kind === 'quiz' ? (isTr ? 'Soru' : 'Question') : isTr ? 'Madde' : 'Item';

  const isLocked = useCallback(
    (q: AuditBuilderQuestion) => Boolean(q.persistedId && answeredRef.current?.has(q.persistedId)),
    [],
  );

  const patch = useCallback((key: string, fn: (q: AuditBuilderQuestion) => AuditBuilderQuestion) => {
    onChangeRef.current(qRef.current.map((q) => (q.clientKey === key ? fn(q) : q)));
  }, []);

  const focusQuickInput = useCallback(() => {
    inputRef.current?.focus();
  }, []);

  const add = useCallback(() => {
    const prompt = text.trim();
    if (!prompt || qRef.current.length >= max) return;
    const created = makeDefaultQuestion(quickType, auditLocale, {
      prompt,
      sortOrder: (qRef.current.length + 1) * 10,
    });
    onChangeRef.current([...qRef.current, created]);
    setText('');
    setAnnounce(
      isTr
        ? `${noun} eklendi. Toplam ${qRef.current.length + 1}.`
        : `${noun} added. ${qRef.current.length + 1} in total.`,
    );
    // Seçenekli soru seçenek ister → editörü hemen aç (odak ilk seçenekte).
    if (quickType === 'single') setEditingKey(created.clientKey);
    else focusQuickInput();
  }, [text, quickType, auditLocale, max, isTr, noun, focusQuickInput]);

  // Hazır maddeler: odak dokunulan satırda kalır, bu yüzden kutuya taşınmaz.
  const addReady = useCallback(
    (items: AuditBuilderQuestion[]) => {
      if (items.length === 0) return;
      const next = [...qRef.current, ...items].slice(0, max);
      onChangeRef.current(next);
      setAnnounce(isTr ? `Eklendi. Toplam ${next.length}.` : `Added. ${next.length} in total.`);
    },
    [isTr, max],
  );
  const dropReady = useCallback(
    (key: string) => {
      const target = qRef.current.find((q) => q.clientKey === key);
      if (!target || isLocked(target)) return;
      onChangeRef.current(qRef.current.filter((q) => q.clientKey !== key));
      setAnnounce(isTr ? `${noun} listeden çıkarıldı.` : `${noun} removed from the list.`);
    },
    [isLocked, isTr, noun],
  );

  const onPrompt = useCallback(
    (key: string, value: string) => patch(key, (q) => ({ ...q, prompt: value })),
    [patch],
  );
  const onExpected = useCallback(
    (key: string, idx: 0 | 1) => {
      const opts = getYesNoDefaultOptions(auditLocale);
      patch(key, (q) => (isLocked(q) ? q : { ...q, options: opts, correctAnswer: opts[idx] }));
    },
    [patch, auditLocale, isLocked],
  );
  const onDetail = useCallback((key: string) => setEditingKey(key), []);
  const onRemove = useCallback(
    (key: string) => {
      const target = qRef.current.find((q) => q.clientKey === key);
      if (!target || isLocked(target)) return;
      onChangeRef.current(qRef.current.filter((q) => q.clientKey !== key));
      setAnnounce(isTr ? `${noun} silindi.` : `${noun} deleted.`);
      focusQuickInput();
    },
    [isLocked, isTr, noun, focusQuickInput],
  );

  // @dnd-kit sensörleri — menü builder'ıyla aynı (CLAUDE.md §12.1).
  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 8 } }),
    useSensor(TouchSensor, { activationConstraint: { delay: 150, tolerance: 5 } }),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates }),
  );

  const handleDragEnd = useCallback((event: DragEndEvent) => {
    const { active, over } = event;
    if (!over || active.id === over.id) return;
    const list = qRef.current;
    const from = list.findIndex((q) => q.clientKey === active.id);
    const to = list.findIndex((q) => q.clientKey === over.id);
    if (from === -1 || to === -1) return;
    onChangeRef.current(
      arrayMove(list, from, to).map((q, i) => ({ ...q, sortOrder: (i + 1) * 10 })),
    );
  }, []);

  const dndAnnouncements = useMemo<Announcements>(() => {
    const pos = (id: string | number) => qRef.current.findIndex((q) => q.clientKey === id) + 1;
    return {
      onDragStart: ({ active }) =>
        isTr ? `${noun} ${pos(active.id)} alındı.` : `Picked up ${noun.toLowerCase()} ${pos(active.id)}.`,
      onDragOver: ({ active, over }) =>
        over
          ? isTr
            ? `${noun} ${pos(active.id)}, ${pos(over.id)}. sıranın üzerinde.`
            : `${noun} ${pos(active.id)} is over position ${pos(over.id)}.`
          : undefined,
      onDragEnd: ({ active, over }) =>
        over
          ? isTr
            ? `${noun} ${pos(active.id)}, ${pos(over.id)}. sıraya bırakıldı.`
            : `${noun} ${pos(active.id)} was dropped at position ${pos(over.id)}.`
          : isTr
            ? `${noun} yerinde bırakıldı.`
            : `${noun} was dropped in place.`,
      onDragCancel: ({ active }) =>
        isTr ? `Taşıma iptal edildi. ${noun} ${pos(active.id)} yerinde.` : `Move cancelled. ${noun} ${pos(active.id)} stays in place.`,
    };
  }, [isTr, noun]);

  const editing = editingKey ? (questions.find((q) => q.clientKey === editingKey) ?? null) : null;
  // Düzenlenen soru dışarıdan silinirse (nadir) editör kendiliğinden kapanır.
  useEffect(() => {
    if (editingKey && !editing) setEditingKey(null);
  }, [editingKey, editing]);

  const hasYesNo = questions.some((q) => q.type === 'yes_no');

  return (
    <div className="@container/items space-y-3">
      {/* Hızlı ekleme */}
      <div className="space-y-3 rounded-[18px] bg-pn-canvas p-3 sm:p-4 [[role=dialog]_&]:bg-[#F6F6F6]">
        <label id={quickLabelId} htmlFor={quickInputId} className="sr-only">
          {isTr
            ? `Yeni ${noun.toLocaleLowerCase('tr-TR')}, Enter ile eklenir`
            : `New ${noun.toLowerCase()}, press Enter to add`}
        </label>
        <div className="flex gap-2">
          <input
            id={quickInputId}
            ref={inputRef}
            type="text"
            className="bz-input min-w-0 flex-1 text-[16px] sm:text-[14px]"
            value={text}
            maxLength={2000}
            disabled={atMax}
            autoComplete="off"
            enterKeyHint="enter"
            placeholder={
              kind === 'quiz'
                ? isTr
                  ? 'Örn. Fıstık alerjisi olan misafire ne sorarsınız?'
                  : 'e.g. What do you ask a guest with a nut allergy?'
                : isTr
                  ? 'Örn. Kahve makinesi temiz mi?'
                  : 'e.g. Is the coffee machine clean?'
            }
            onChange={(e) => setText(e.target.value)}
            onKeyDown={(e) => {
              if (e.key !== 'Enter' || e.nativeEvent.isComposing) return;
              e.preventDefault();
              add();
            }}
          />
          <button
            type="button"
            className="bz-btn-primary min-h-[46px] shrink-0 px-5"
            onClick={add}
            disabled={atMax || text.trim().length === 0}
          >
            <Plus size={14} aria-hidden="true" /> {isTr ? 'Ekle' : 'Add'}
          </button>
        </div>
        <div className="flex flex-wrap items-center gap-x-2 gap-y-1.5">
          <span id={quickTypeLabelId} className="text-[13px] text-[#737373]">
            {isTr ? 'Cevap türü' : 'Answer type'}
          </span>
          <ChipRadioGroup
            name={`${baseId}-quick-type`}
            labelledBy={quickTypeLabelId}
            value={quickType}
            onChange={setQuickType}
            options={QUICK_ADD_TYPES.map((t) => ({ value: t, label: quickAddLabel(t, locale) }))}
          />
          <span aria-hidden="true" className="ml-auto hidden text-[13px] text-[#737373] @[620px]/items:inline">
            {isTr ? 'Enter ile ekleyin' : 'Press Enter to add'}
          </span>
        </div>
        {atMax && (
          <p className="text-[13px] text-[#92400E]">
            {isTr
              ? `En fazla ${max} ${noun.toLocaleLowerCase('tr-TR')} ekleyebilirsiniz.`
              : `You can add up to ${max} ${noun.toLowerCase()}s.`}
          </p>
        )}
      </div>

      {sector && (
        <SuggestedItems
          locale={locale}
          auditLocale={auditLocale}
          sector={sector}
          kind={startKind}
          questions={questions}
          max={max}
          onAdd={addReady}
          onRemove={dropReady}
          isLocked={isLocked}
        />
      )}

      {hasYesNo && (
        <p className="px-1 text-[13px] leading-[1.45] text-[#737373]">
          {kind === 'quiz'
            ? isTr
              ? 'Evet/Hayır sorularında işaretli cevap doğru sayılır.'
              : 'In Yes/No questions the ticked answer counts as correct.'
            : isTr
              ? 'İşaretli cevap uygun sayılır, diğeri sonuçlarda sorun olarak görünür.'
              : 'The ticked answer counts as fine; the other one shows up as a problem in the results.'}
        </p>
      )}

      {questions.length > 0 && (
        <DndContext
          id={dndId}
          sensors={sensors}
          collisionDetection={closestCenter}
          onDragEnd={handleDragEnd}
          accessibility={{
            announcements: dndAnnouncements,
            screenReaderInstructions: {
              draggable: isTr
                ? 'Sıralamak için boşluk tuşuna basın, ok tuşlarıyla taşıyın, bırakmak için tekrar boşluk tuşuna basın.'
                : 'To reorder, press space, move with the arrow keys, and press space again to drop.',
            },
          }}
        >
          <SortableContext
            items={questions.map((q) => q.clientKey)}
            strategy={verticalListSortingStrategy}
          >
            <ol className="space-y-1.5">
              {questions.map((q, i) => (
                <QuestionRow
                  key={q.clientKey}
                  q={q}
                  index={i}
                  locale={locale}
                  auditLocale={auditLocale}
                  kind={kind}
                  locked={Boolean(q.persistedId && answeredIds?.has(q.persistedId))}
                  error={errors?.[q.clientKey] ?? null}
                  onPrompt={onPrompt}
                  onExpected={onExpected}
                  onDetail={onDetail}
                  onRemove={onRemove}
                  onEnterPrompt={focusQuickInput}
                />
              ))}
            </ol>
          </SortableContext>
        </DndContext>
      )}

      <p role="status" aria-live="polite" className="sr-only">
        {announce}
      </p>

      <AuditQuestionEditor
        locale={locale}
        open={editing !== null}
        draft={editing ? questionToDraft(editing) : null}
        auditLocale={auditLocale}
        kind={kind}
        locked={editing ? isLocked(editing) : false}
        onClose={() => setEditingKey(null)}
        onSave={(d) => {
          if (!editingKey) return;
          patch(editingKey, (q) => applyDraftToQuestion(q, d));
          setEditingKey(null);
        }}
      />
    </div>
  );
}
