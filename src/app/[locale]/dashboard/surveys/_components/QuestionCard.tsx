'use client';

// Surveys editor — one question as a row of the questions card.
//
// The question itself comes first: its text (auto-growing textarea) and the
// choice rows. One quiet line under it: the type (a menu; plain text with a lock
// when the question has answers), the "required" switch and a "..." menu (move
// up / down, duplicate, delete). Every touch target is 44 px; the textarea and
// inputs are 16 px on phones (bz-input) so iOS does not zoom.
//
// Locks mirror the server (rules R1 / R2 in lib/surveys.ts):
//   - an answered question keeps its type;
//   - in an answered choice question only options that were actually picked are
//     read-only and cannot be removed — unpicked ones stay free, new ones too.
// Rewording an answered question is allowed but warned about (old answers read
// under the new wording).

import { useCallback, useEffect, useId, useImperativeHandle, useLayoutEffect, useRef } from 'react';
import {
  AlignLeft,
  ArrowDown,
  ArrowUp,
  ChevronDown,
  Copy,
  Gauge,
  ListChecks,
  Lock,
  MoreHorizontal,
  Star,
  Trash2,
  Type,
  X,
  type LucideIcon,
} from 'lucide-react';
import { APSwitch, PulseMenu, PulseMenuItem } from '@/components/ui';
import { MENU_TOUCH } from './menu-touch';
import type { SurveyQuestionType } from '@/lib/surveys';
import {
  OPTIONS_MAX,
  OPTIONS_MIN,
  OPTION_TEXT_MAX,
  QUESTION_TEXT_MAX,
  QUESTION_TYPE_LABELS,
  QUESTION_TYPE_MENU_ORDER,
  changeQuestionType,
  isAnsweredTextChanged,
  isTypeLocked,
  optionRow,
  type EditorLocale,
  type EditorQuestion,
  type QuestionErrors,
} from './survey-editor-state';

export const QUESTION_TYPE_ICONS: Record<SurveyQuestionType, LucideIcon> = {
  rating: Star,
  nps: Gauge,
  multiple_choice: ListChecks,
  short_text: Type,
  long_text: AlignLeft,
};

export interface QuestionCardHandle {
  focusText: () => void;
  focusOption: (index: number) => void;
}

interface QuestionCardProps {
  ref?: React.Ref<QuestionCardHandle>;
  locale: EditorLocale;
  question: EditorQuestion;
  index: number;
  total: number;
  errors?: QuestionErrors;
  /** The 30-question cap is reached: duplicating is not possible. */
  maxReached: boolean;
  onChange: (next: EditorQuestion) => void;
  onMove: (direction: -1 | 1) => void;
  onDuplicate: () => void;
  onDelete: () => void;
}

export default function QuestionCard({
  ref,
  locale,
  question,
  index,
  total,
  errors,
  maxReached,
  onChange,
  onMove,
  onDuplicate,
  onDelete,
}: QuestionCardProps) {
  const isTr = locale === 'tr';
  const uid = useId();
  const textId = `${uid}-text`;
  const textHintId = `${uid}-text-hint`;
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const optionRefs = useRef<Array<HTMLInputElement | null>>([]);
  const pendingOptionFocus = useRef<number | null>(null);

  useImperativeHandle(
    ref,
    () => ({
      // Plain focus() scrolls the field into view; the scroll-margin classes on
      // the fields keep it clear of the sticky action bar and the bottom nav.
      focusText: () => textareaRef.current?.focus(),
      focusOption: (i: number) => optionRefs.current[i]?.focus(),
    }),
    [],
  );

  // Grow the textarea with its content (never a scrollbar inside the card).
  const growTextarea = useCallback(() => {
    const el = textareaRef.current;
    if (!el) return;
    el.style.height = 'auto';
    el.style.height = `${el.scrollHeight + 2}px`;
  }, []);
  useLayoutEffect(() => {
    growTextarea();
  }, [question.text, growTextarea]);
  useEffect(() => {
    // Fonts / width settle after the first paint; measure once more.
    const raf = window.requestAnimationFrame(growTextarea);
    return () => window.cancelAnimationFrame(raf);
  }, [growTextarea]);

  // Focus a row that "Add option" / Enter just created.
  useEffect(() => {
    const target = pendingOptionFocus.current;
    if (target === null) return;
    pendingOptionFocus.current = null;
    optionRefs.current[target]?.focus();
  }, [question.options.length]);

  const typeLocked = isTypeLocked(question);
  const TypeIcon = QUESTION_TYPE_ICONS[question.type];
  const typeLabel = QUESTION_TYPE_LABELS[question.type][locale];
  const isChoice = question.type === 'multiple_choice';
  const hasLockedOption = isChoice && question.options.some((o) => o.locked);
  const canDelete = total > 1;
  const textLength = question.text.length;
  const textErr = errors?.text ?? null;
  const answeredTextChanged = isAnsweredTextChanged(question);

  function setOptionText(optionIndex: number, text: string) {
    onChange({
      ...question,
      options: question.options.map((o, i) => (i === optionIndex ? { ...o, text } : o)),
    });
  }

  function addOption(at: number = question.options.length) {
    if (question.options.length >= OPTIONS_MAX) return;
    const next = [...question.options];
    next.splice(at, 0, optionRow(''));
    pendingOptionFocus.current = at;
    onChange({ ...question, options: next });
  }

  function removeOption(optionIndex: number) {
    if (question.options.length <= OPTIONS_MIN) return;
    const row = question.options[optionIndex];
    if (!row || row.locked) return;
    onChange({ ...question, options: question.options.filter((_, i) => i !== optionIndex) });
  }

  const number = isTr ? `Soru ${index + 1}` : `Question ${index + 1}`;
  const lockedType = isTr ? 'Bu sorunun yanıtları olduğu için tipi değiştirilemez.' : "The type can't change because this question has responses.";
  const lockedOption = isTr ? 'Bu seçenek yanıt aldığı için değiştirilemez.' : "This option has responses and can't change.";

  return (
    <li className="py-5 last:pb-3">
      <label htmlFor={textId} className="mb-2 block text-[13px] text-pn-muted">
        {number}
      </label>
      <textarea
        ref={textareaRef}
        id={textId}
        className="bz-input block w-full resize-none overflow-hidden scroll-mt-24 scroll-mb-[calc(var(--dash-bottom-nav-h,0px)+120px)]"
        style={{ minHeight: 46 }}
        rows={1}
        maxLength={QUESTION_TEXT_MAX}
        value={question.text}
        placeholder={isTr ? 'Sorunuzu yazın' : 'Write your question'}
        aria-invalid={textErr ? true : undefined}
        aria-describedby={textErr || answeredTextChanged ? textHintId : undefined}
        onChange={(e) => onChange({ ...question, text: e.target.value })}
      />
      {(textErr || answeredTextChanged || textLength >= 240) && (
        <div className="mt-1.5 flex items-start justify-between gap-3 text-[13px] leading-[1.45]">
          <div id={textHintId} className="min-w-0 flex-1 space-y-1">
            {textErr && (
              <p role="alert" className="text-pn-negative">
                {textErr}
              </p>
            )}
            {answeredTextChanged && (
              <p className="text-pn-warn">
                {isTr
                  ? `Bu sorunun ${question.answerCount} yanıtı var; metni değiştirirseniz eski yanıtlar yeni metinle görünür.`
                  : `This question has ${question.answerCount} responses; if you change the text, old answers will appear under the new wording.`}
              </p>
            )}
          </div>
          {textLength >= 240 && (
            <span className="shrink-0 tabular-nums text-pn-muted" aria-hidden="true">
              {textLength}/{QUESTION_TEXT_MAX}
            </span>
          )}
        </div>
      )}

      {/* Choice rows */}
      {isChoice && (
        <div className="mt-2 sm:pl-6">
          <ul className="space-y-2" aria-label={isTr ? 'Seçenekler' : 'Options'}>
            {question.options.map((option, i) => {
              const dupe = errors?.duplicateRows.includes(i) ?? false;
              const rowErrorId = `${uid}-opt-${i}-err`;
              return (
                <li key={option.key}>
                  <div className="flex items-center gap-1">
                    <input
                      ref={(el) => {
                        optionRefs.current[i] = el;
                      }}
                      className="bz-input min-w-0 flex-1 scroll-mt-24 scroll-mb-[calc(var(--dash-bottom-nav-h,0px)+120px)] read-only:text-pn-muted"
                      value={option.text}
                      readOnly={option.locked}
                      maxLength={OPTION_TEXT_MAX}
                      autoComplete="off"
                      enterKeyHint="next"
                      placeholder={isTr ? `${i + 1}. seçenek` : `Option ${i + 1}`}
                      aria-label={isTr ? `Seçenek ${i + 1}` : `Option ${i + 1}`}
                      aria-invalid={dupe ? true : undefined}
                      aria-describedby={dupe ? rowErrorId : undefined}
                      onChange={(e) => setOptionText(i, e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter' && !e.nativeEvent.isComposing) {
                          e.preventDefault();
                          addOption(i + 1);
                        }
                      }}
                    />
                    {option.locked ? (
                      <span role="img" aria-label={lockedOption} title={lockedOption} className="inline-flex h-11 w-11 shrink-0 items-center justify-center text-pn-muted">
                        <Lock size={16} aria-hidden="true" />
                      </span>
                    ) : (
                      <button
                        type="button"
                        className="pn-quiet-btn disabled:opacity-40"
                        disabled={question.options.length <= OPTIONS_MIN}
                        aria-label={isTr ? `Seçenek ${i + 1} sil` : `Remove option ${i + 1}`}
                        onClick={() => removeOption(i)}
                      >
                        <X size={17} aria-hidden="true" />
                      </button>
                    )}
                  </div>
                  {dupe && (
                    <p id={rowErrorId} role="alert" className="mt-1 text-[13px] leading-[1.45] text-pn-negative">
                      {isTr ? 'Aynı seçeneği iki kez yazmışsınız.' : 'You entered the same option twice.'}
                    </p>
                  )}
                </li>
              );
            })}
          </ul>

          {errors?.options && (
            <p role="alert" className="mt-1.5 text-[13px] leading-[1.45] text-pn-negative">
              {errors.options}
            </p>
          )}
          {question.options.length < OPTIONS_MAX && (
            <button
              type="button"
              className="inline-flex min-h-[44px] items-center text-[14px] text-pn-ink underline underline-offset-4 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-pn-accent"
              onClick={() => addOption()}
            >
              {isTr ? 'Seçenek ekle' : 'Add an option'}
            </button>
          )}
          {hasLockedOption && (
            <p className="text-[13px] leading-[1.45] text-pn-muted">
              {isTr ? 'Kilitli seçenekler yanıt aldığı için değişmez.' : "Locked options have responses and can't change."}
            </p>
          )}
        </div>
      )}

      <div className="mt-1 flex flex-wrap items-center gap-x-4">
        {typeLocked ? (
          <span className="inline-flex min-h-[44px] items-center gap-2 text-[14px] text-pn-muted" title={lockedType}>
            <TypeIcon size={16} aria-hidden="true" />
            {typeLabel}
            <Lock size={13} aria-hidden="true" />
            <span className="sr-only">{lockedType}</span>
          </span>
        ) : (
          <PulseMenu
            align="start"
            className={`min-w-[230px] ${MENU_TOUCH}`}
            trigger={
              <button
                type="button"
                className="inline-flex min-h-[44px] items-center gap-2 rounded-full text-[14px] text-pn-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-pn-accent"
                aria-label={`${number}, ${isTr ? 'tipi' : 'type'}: ${typeLabel}`}
              >
                <TypeIcon size={16} aria-hidden="true" />
                {typeLabel}
                <ChevronDown size={15} className="text-pn-muted" aria-hidden="true" />
              </button>
            }
          >
            {QUESTION_TYPE_MENU_ORDER.map((type) => {
              const Icon = QUESTION_TYPE_ICONS[type];
              return (
                <PulseMenuItem
                  key={type}
                  icon={<Icon size={16} />}
                  selected={type === question.type}
                  onSelect={() => onChange(changeQuestionType(question, type))}
                >
                  {QUESTION_TYPE_LABELS[type][locale]}
                </PulseMenuItem>
              );
            })}
          </PulseMenu>
        )}

        <div className="ml-auto flex items-center gap-1">
          {/* The whole label is the 44 px target. */}
          <label className="flex min-h-[44px] cursor-pointer items-center gap-2 text-[13px] text-pn-muted">
            {isTr ? 'Zorunlu' : 'Required'}
            <APSwitch
              size="sm"
              checked={question.required}
              onChange={(next) => onChange({ ...question, required: next })}
              ariaLabel={isTr ? `${number}: cevaplamak zorunlu` : `${number}: an answer is required`}
            />
          </label>
          <PulseMenu
            align="end"
            className={`min-w-[210px] ${MENU_TOUCH}`}
            trigger={
              <button type="button" className="pn-quiet-btn -mr-2.5" aria-label={isTr ? `Soru ${index + 1} işlemleri` : `Question ${index + 1} actions`}>
                <MoreHorizontal size={19} aria-hidden="true" />
              </button>
            }
          >
            <PulseMenuItem icon={<ArrowUp size={16} />} disabled={index === 0} onSelect={() => onMove(-1)}>
              {isTr ? 'Yukarı taşı' : 'Move up'}
            </PulseMenuItem>
            <PulseMenuItem icon={<ArrowDown size={16} />} disabled={index === total - 1} onSelect={() => onMove(1)}>
              {isTr ? 'Aşağı taşı' : 'Move down'}
            </PulseMenuItem>
            <PulseMenuItem icon={<Copy size={16} />} disabled={maxReached} onSelect={onDuplicate}>
              {isTr ? 'Çoğalt' : 'Duplicate'}
            </PulseMenuItem>
            <PulseMenuItem icon={<Trash2 size={16} />} danger disabled={!canDelete} onSelect={onDelete}>
              {canDelete ? (isTr ? 'Sil' : 'Delete') : isTr ? 'Sil (en az 1 soru olmalı)' : 'Delete (at least 1 question)'}
            </PulseMenuItem>
          </PulseMenu>
        </div>
      </div>
    </li>
  );
}
