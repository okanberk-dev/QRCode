'use client';

import { useId, useRef, useState, type KeyboardEvent } from 'react';
import { Plus, X } from 'lucide-react';
import { useWizardDraft } from '@/components/ui/useWizardDraft';
import { WizardDraftNote } from '@/components/ui/WizardSteps';
import { ATTENDANCE_LIMITS } from '@/lib/attendance';
import type { PanelLocale, PanelStaff } from '@/lib/attendance-panel';
import { AttendanceRequestError, attendanceErrorText, attendanceRequest } from './attendance-client';
import type { HandOverWay } from './HandOver';
import { Choices } from './setup-kit';
import { setupCopy } from './setup-copy';
import { checkPeople, emptyPeople, emptyRow, listToRows, readPeopleDraft, type PeopleDraft, type PersonRow, type RowIssue } from './setup-text';

/**
 * Names in rows (Enter goes to the next one, and adds it when it is missing)
 * or as a pasted list. The caller keeps the draft, so nothing typed is lost
 * when the form is left and opened again.
 */
export function PeopleForm({
  locale,
  value,
  onChange,
  issues,
  onRestart,
}: {
  locale: PanelLocale;
  value: PeopleDraft;
  onChange: (next: PeopleDraft) => void;
  /** There are names here from last time; this empties the form. */
  onRestart?: () => void;
  /** Rows to correct, by row id; shown after a first try to save. */
  issues: ReadonlyMap<number, RowIssue>;
}) {
  const t = setupCopy(locale).people;
  const box = useRef<HTMLDivElement>(null);
  const listId = useId();
  const change = (id: number, patch: Partial<PersonRow>) => onChange({ ...value, rows: value.rows.map((row) => (row.id === id ? { ...row, ...patch } : row)) });
  const canAdd = value.rows.length < ATTENDANCE_LIMITS.bulkMax;

  const focusName = (index: number) =>
    // After React has drawn a row that was just added.
    window.requestAnimationFrame(() => box.current?.querySelectorAll<HTMLInputElement>('[data-field="name"]')[index]?.focus());
  const add = () => {
    if (!canAdd) return;
    onChange({ ...value, rows: [...value.rows, emptyRow()] });
    focusName(value.rows.length);
  };
  const next = (index: number) => (index + 1 < value.rows.length ? focusName(index + 1) : add());

  const listed = value.mode === 'list' ? checkPeople(value) : null;

  return (
    <div ref={box}>
      {onRestart && <WizardDraftNote locale={locale} onRestart={onRestart} />}
      <Choices
        label={t.how}
        value={value.mode}
        onChange={(mode) => onChange(mode === 'rows' ? listToRows(value) : { ...value, mode })}
        options={[
          { value: 'rows', label: t.asRows },
          { value: 'list', label: t.asList },
        ]}
      />

      {value.mode === 'list' ? (
        <div className="mt-4">
          <label htmlFor={listId} className="block text-[14px] leading-[1.5] text-pn-muted">
            {t.listHint}
          </label>
          <textarea
            id={listId}
            className="bz-input mt-2 min-h-[200px] w-full"
            value={value.list}
            onChange={(event) => onChange({ ...value, list: event.target.value })}
            placeholder={t.listExample}
            autoCorrect="off"
            spellCheck={false}
          />
          <p role="status" className={`mt-2 text-[13px] ${listed?.tooMany ? 'text-pn-negative' : 'text-pn-muted'}`}>
            {listed?.tooMany ? t.tooMany : listed && listed.people.length > 0 ? t.listCount(listed.people.length) : ''}
          </p>
        </div>
      ) : (
        <>
          <div aria-hidden="true" className="mt-4 hidden gap-2 pb-1.5 pr-[52px] text-[13px] text-pn-muted sm:grid sm:grid-cols-[1.2fr_1.3fr_0.9fr]">
            <span>{t.name}</span>
            <span>{t.contactOptional}</span>
            <span>{t.titleOptional}</span>
          </div>
          <p className="mt-3 pb-2 text-[13px] leading-[1.5] text-pn-muted sm:hidden">{t.optional}</p>
          <ul className="space-y-2">
            {value.rows.map((row, index) => {
              const issue = issues.get(row.id) ?? null;
              const wrong = issue === 'taken' ? 'contact' : issue;
              const field = (key: 'name' | 'title' | 'contact') => ({
                value: row[key],
                onChange: (event: { target: { value: string } }) => change(row.id, { [key]: event.target.value }),
                onKeyDown: (event: KeyboardEvent) => {
                  if (event.key !== 'Enter' || event.nativeEvent.isComposing) return;
                  event.preventDefault();
                  next(index);
                },
                'aria-label': `${t[key]}, ${t.row(index + 1)}`,
                'aria-invalid': wrong === key || undefined,
                autoComplete: 'off',
                className: `bz-input w-full min-w-0 max-sm:!px-3.5 sm:placeholder:text-transparent ${wrong === key ? '!border-pn-negative' : ''}`,
              });
              return (
                <li key={row.id} className="rounded-[18px] max-sm:bg-pn-canvas max-sm:p-2">
                  {/* Phones: the name with the remove button, contact and job under them. */}
                  <div className="grid grid-cols-[minmax(0,1fr)_60px_44px] items-center gap-2 sm:grid-cols-[1.2fr_1.3fr_0.9fr_44px]">
                    <div className="max-sm:col-span-2">
                      <input {...field('name')} data-field="name" maxLength={ATTENDANCE_LIMITS.nameMax} placeholder={t.name} autoCapitalize="words" enterKeyHint="next" />
                    </div>
                    <div className="max-[359px]:col-span-3">
                      {/* The keyboard of an address: it has the digits too. */}
                      <input {...field('contact')} type="text" inputMode="email" maxLength={300} placeholder={t.contactShort} autoCapitalize="none" autoCorrect="off" spellCheck={false} enterKeyHint="next" />
                    </div>
                    <div className="max-sm:col-span-2 max-[359px]:col-span-3">
                      <input {...field('title')} maxLength={ATTENDANCE_LIMITS.titleMax} placeholder={t.title} enterKeyHint="next" />
                    </div>
                    <button
                      type="button"
                      className="bz-btn-icon-lg max-sm:col-start-3 max-sm:row-start-1"
                      aria-label={t.removeRow(index + 1)}
                      disabled={value.rows.length === 1}
                      style={value.rows.length === 1 ? { visibility: 'hidden' } : undefined}
                      onClick={() => onChange({ ...value, rows: value.rows.filter((other) => other.id !== row.id) })}
                    >
                      <X size={16} aria-hidden="true" />
                    </button>
                  </div>
                  {issue && (
                    <p role="alert" className="px-2 pt-1.5 text-[13px] text-pn-negative">
                      {t.issues[issue]}
                    </p>
                  )}
                </li>
              );
            })}
          </ul>
          {canAdd && (
            <button type="button" className="bz-btn mt-2 inline-flex items-center" onClick={add}>
              <Plus size={16} aria-hidden="true" />
              {t.addRow}
            </button>
          )}
        </>
      )}
    </div>
  );
}

/** What the server says about one row. */
const ROW_ISSUES: Record<string, RowIssue | undefined> = { INVALID_PHONE: 'contact', INVALID_EMAIL: 'contact', EMAIL_TAKEN: 'taken' };

/** The form's draft and its save, for the dialog and the setup wizard. */
export function usePeopleForm(locale: PanelLocale, restaurantId: string) {
  const t = setupCopy(locale).people;
  const [draft, setDraft] = useState<PeopleDraft>(emptyPeople);
  const [way, setWay] = useState<HandOverWay>('invite');
  const [tried, setTried] = useState(false);
  const [refused, setRefused] = useState<ReadonlyMap<number, RowIssue>>(new Map());
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const check = checkPeople(draft);
  const dirty = check.people.length > 0 || check.issues.size > 0;
  // A list of twelve names survives a phone call and a closed tab.
  const kept = useWizardDraft({
    name: `staff:${restaurantId}`,
    version: 1,
    value: draft,
    active: dirty,
    restore: (value) => {
      const read = readPeopleDraft(value);
      if (read) setDraft(read);
      return read !== null;
    },
  });

  /** Saves everyone in the form; null when something has to be corrected first. Without `startedOn` they start now. */
  const submit = async (startedOn?: string): Promise<PanelStaff[] | null> => {
    setTried(true);
    setError(null);
    setRefused(new Map());
    if (check.issues.size > 0) {
      // The row to correct has to be in sight.
      setDraft(listToRows(draft));
      return null;
    }
    if (check.people.length === 0) {
      setError(t.nobody);
      return null;
    }
    if (check.tooMany) {
      setError(t.tooMany);
      return null;
    }
    setBusy(true);
    try {
      const { staff } = await attendanceRequest<{ staff: PanelStaff[] }>(restaurantId, 'staff', { method: 'POST', body: { people: check.people, startedOn } });
      kept.clear();
      setDraft(emptyPeople());
      setTried(false);
      return staff;
    } catch (err) {
      const issue = err instanceof AttendanceRequestError ? ROW_ISSUES[err.code] : undefined;
      const index = err instanceof AttendanceRequestError ? err.data.index : null;
      const row = typeof index === 'number' ? check.rowIds[index] : undefined;
      if (issue && row !== undefined) setRefused(new Map([[row, issue]]));
      else setError(attendanceErrorText(err, locale));
      return null;
    } finally {
      setBusy(false);
    }
  };

  const change = (next: PeopleDraft) => {
    setDraft(next);
    setError(null);
    if (refused.size > 0) setRefused(new Map());
  };
  const startOver = () => {
    kept.clear();
    setTried(false);
    change(emptyPeople());
  };
  return {
    form: { value: draft, onChange: change, issues: tried ? new Map([...check.issues, ...refused]) : refused, onRestart: kept.restored ? startOver : undefined },
    /** How they get into their panel. */
    way,
    setWay,
    count: check.people.length,
    /** Something is typed that has not been saved. */
    dirty,
    /** The owner chose to leave without saving. */
    forget: kept.clear,
    busy,
    error,
    submit,
  };
}
