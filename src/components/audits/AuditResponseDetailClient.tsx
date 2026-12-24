'use client';

// Denetim Merkezi — yanıt incelemesi (spec §3.7).
//
// Sunucudan gelir (tek başına dönen yükleniyor simgesi yok). Önce puan ve sorunlu
// maddeler, sonra diğer cevaplar (madde numaraları denetimdeki sıradır). Uygun
// cevap yalnız sorunlu maddede yazılır. 0-100 "manuel puan"
// girişleri bir uzman aracıdır: kapalı bir bölümün içinde durur.
//
// KRİTİK (spec §6.6): yalnız not kaydedilince `overrides` GÖNDERİLMEZ → sunucu
// puanı yeniden hesaplamaz. Puan yalnız elle düzeltilen maddeler değiştirilince
// (ve yalnız değişenler gönderilerek) güncellenir.

import { useId, useMemo, useRef, useState } from 'react';
import { Loader2 } from 'lucide-react';
import { AlertBanner, PageHeader } from '@/components/ui';
import type { Locale } from '@/lib/translations';
import type { AuditResponseDetail } from '@/lib/audits/queries';
import { formatFullDateTimeInTimeZone } from '@/lib/timezone';
import { countIssues, isEmptyAnswerValue, isIssueAnswer } from '@/lib/audits/misses';
import { hasUsableCorrectAnswer } from '@/lib/audits/score';
import type { AuditQuestionType } from '@/lib/audits/types';
import { parseAuditErrorResponse, summarizeAuditError } from '@/lib/audits/error-humanizer';
import { expectedAnswerLabel, formatResponseStamp } from './audit-ui';
import Disclosure from './Disclosure';

interface Props {
  locale: Locale;
  detail: AuditResponseDetail;
  /** Salt-okunur (viewer) ekip üyeleri not / puan kaydedemez. */
  canWrite: boolean;
}

/** PATCH yanıtı: `{ data: { score, scorePercentage, passed, reviewedAt, reviewNote } }`. */
interface PatchResult {
  score: number | null;
  passed: boolean | null;
  reviewedAt: string | null;
}

function formatValue(value: unknown, type: AuditQuestionType): string {
  if (isEmptyAnswerValue(value)) return '';
  if (Array.isArray(value)) return value.map((v) => String(v)).join(', ');
  if (type === 'scale' && typeof value === 'number') return `${value} / 5`;
  if (typeof value === 'string') return value;
  if (typeof value === 'number' || typeof value === 'boolean') return String(value);
  return JSON.stringify(value);
}

// Chromium ust duzey gezinmede data: adresleri engeller; once blob'a cevirip aciyoruz.
function openPhotoInNewTab(dataUrl: string): void {
  fetch(dataUrl)
    .then((r) => r.blob())
    .then((blob) => {
      const url = URL.createObjectURL(blob);
      window.open(url, '_blank', 'noopener,noreferrer');
      window.setTimeout(() => URL.revokeObjectURL(url), 60_000);
    })
    .catch(() => {
      /* sessizce vazgec: kucuk onizleme zaten ekranda */
    });
}

function formatExpected(correct: unknown): string {
  if (Array.isArray(correct)) return correct.map((v) => String(v)).join(', ');
  if (typeof correct === 'string') return correct;
  return '';
}

export default function AuditResponseDetailClient({ locale, detail, canWrite }: Props) {
  const isTr = locale === 'tr';
  const ui = isTr ? 'tr' : 'en';
  const idBase = useId();
  const { template, answers } = detail;
  const base = `/${locale}/dashboard/audits`;
  const apiUrl = `/api/restaurants/${detail.restaurantId}/audits/responses/${detail.id}`;

  const [score, setScore] = useState<number | null>(detail.score);
  const [passed, setPassed] = useState<boolean | null>(detail.passed);
  const [reviewedAt, setReviewedAt] = useState<string | null>(detail.reviewedAt);

  const savedNoteRef = useRef(detail.reviewNote ?? '');
  const [note, setNote] = useState(detail.reviewNote ?? '');
  const [savingNote, setSavingNote] = useState(false);

  // Elle düzeltme: soru id → girilen metin; "kayıtlı" değerler ayrı tutulur ki yalnız
  // DEĞİŞENLER gönderilsin.
  const [manual, setManual] = useState<Record<string, string>>(() => {
    const init: Record<string, string> = {};
    for (const a of answers) if (a.manualScore !== null) init[a.questionId] = String(a.manualScore);
    return init;
  });
  const [savedManual, setSavedManual] = useState<Record<string, string>>(manual);
  const [manualOpen, setManualOpen] = useState(false);
  const [savingScore, setSavingScore] = useState(false);

  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const answerByQid = useMemo(() => new Map(answers.map((a) => [a.questionId, a])), [answers]);
  const hasPassMark = template.passingScore !== null;
  const issueCount = useMemo(
    () =>
      countIssues(
        template.questions.map((q) => ({ id: q.id, type: q.type, correctAnswer: q.correctAnswer })),
        answers.map((a) => ({ questionId: a.questionId, value: a.value })),
      ),
    [template.questions, answers],
  );

  const changedOverrides = useMemo(() => {
    const out: Record<string, number | null> = {};
    for (const q of template.questions) {
      if (!answerByQid.has(q.id)) continue;
      const now = (manual[q.id] ?? '').trim();
      const before = (savedManual[q.id] ?? '').trim();
      if (now === before) continue;
      if (now === '') {
        out[q.id] = null;
        continue;
      }
      const n = Number(now);
      if (Number.isFinite(n)) out[q.id] = Math.max(0, Math.min(100, Math.round(n)));
    }
    return out;
  }, [manual, savedManual, template.questions, answerByQid]);
  const changedCount = Object.keys(changedOverrides).length;

  function flash(message: string) {
    setNotice(message);
    window.setTimeout(() => setNotice((cur) => (cur === message ? null : cur)), 3500);
  }

  async function patch(body: Record<string, unknown>): Promise<PatchResult | null> {
    setError(null);
    try {
      const res = await fetch(apiUrl, {
        method: 'PATCH',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify(body),
      });
      if (!res.ok) {
        setError(summarizeAuditError(await parseAuditErrorResponse(res, locale)));
        return null;
      }
      const json = (await res.json()) as { data: PatchResult };
      return json.data;
    } catch {
      setError(isTr ? 'Bağlantı hatası' : 'Connection error');
      return null;
    }
  }

  async function saveNote() {
    if (!canWrite || savingNote) return;
    setSavingNote(true);
    // `overrides` YOK → puan değişmez.
    const result = await patch({ reviewNote: note.trim() || null });
    setSavingNote(false);
    if (!result) return;
    savedNoteRef.current = note.trim();
    setNote(note.trim());
    setReviewedAt(result.reviewedAt);
    flash(isTr ? 'Not kaydedildi.' : 'Note saved.');
  }

  async function saveScore() {
    if (!canWrite || savingScore || changedCount === 0) return;
    setSavingScore(true);
    const result = await patch({ overrides: changedOverrides });
    setSavingScore(false);
    if (!result) return;
    setScore(result.score);
    setPassed(result.passed);
    setReviewedAt(result.reviewedAt);
    setSavedManual({ ...manual });
    flash(isTr ? 'Puan güncellendi.' : 'Score updated.');
  }

  const noteDirty = note.trim() !== savedNoteRef.current.trim();

  // Sorunlu maddeler önce; numara denetimdeki yeridir.
  const numbered = template.questions.map((q, i) => ({ q, i }));
  const hasIssue = ({ q }: { q: (typeof template.questions)[number] }) => {
    const answer = answerByQid.get(q.id);
    return !!answer && isIssueAnswer({ id: q.id, type: q.type, correctAnswer: q.correctAnswer }, answer.value ?? null) === true;
  };
  const issues = numbered.filter(hasIssue);
  const rest = numbered.filter((entry) => !hasIssue(entry));

  const answerRow = ({ q, i }: (typeof numbered)[number]) => {
      const answer = answerByQid.get(q.id);
      const value = answer?.value ?? null;
      const empty = isEmptyAnswerValue(value);
      const verdict = answer ? isIssueAnswer({ id: q.id, type: q.type, correctAnswer: q.correctAnswer }, value) : null;
      const photo =
        q.type === 'file' && typeof value === 'string' && value.startsWith('data:image/') ? value : null;
      // Kısa cevap ("Evet", "4 / 5") sorunun yanında, uzun cevap altında durur.
      const text = answer && !photo && !empty ? formatValue(value, q.type) : '';
      const beside = text.length > 0 && text.length <= 14 && !text.includes('\n');
      const showExpected =
        verdict === true &&
        q.type !== 'scale' &&
        hasUsableCorrectAnswer({ type: q.type, correctAnswer: q.correctAnswer });
      return (
        <li key={q.id} className="flex items-start gap-3 py-3 last:pb-0">
          <span className="w-5 shrink-0 text-[14px] tabular-nums leading-snug text-pn-muted" aria-hidden="true">
            {i + 1}
          </span>
          <div className="min-w-0 flex-1">
            <div className="flex items-start justify-between gap-4">
              <p className="min-w-0 break-words text-[14px] leading-snug text-pn-ink">
                <span className="sr-only">{`${i + 1}. `}</span>
                {q.prompt}
              </p>
              {beside && <p className="shrink-0 text-[14px] font-medium leading-snug text-pn-ink">{text}</p>}
            </div>
            {!beside && <div className="mt-1 text-[14px] leading-snug">
              {!answer ? (
                <span className="text-pn-muted">
                  {isTr ? 'Madde sonradan eklendi' : 'Item added later'}
                </span>
              ) : photo ? (
                <button
                  type="button"
                  onClick={() => openPhotoInNewTab(photo)}
                  className="mt-1 inline-block rounded-[14px] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-pn-accent"
                >
                  <img
                    src={photo}
                    alt={isTr ? 'Yüklenen fotoğraf (büyütmek için açın)' : 'Uploaded photo (open to enlarge)'}
                    loading="lazy"
                    decoding="async"
                    className="max-h-[200px] w-auto rounded-[14px] border border-pn-line object-contain"
                  />
                </button>
              ) : empty ? (
                <span className="text-pn-muted">
                  {q.type === 'file'
                    ? isTr
                      ? 'Fotoğraf eklenmedi'
                      : 'No photo added'
                    : isTr
                      ? 'Boş bırakıldı'
                      : 'Left blank'}
                </span>
              ) : (
                <span className="whitespace-pre-wrap break-words font-medium text-pn-ink">{text}</span>
              )}
            </div>}
            {showExpected && (
              <p className="mt-1 break-words text-[13px] text-pn-muted">
                {expectedAnswerLabel(template.kind, ui)}: {formatExpected(q.correctAnswer)}
              </p>
            )}
          </div>
        </li>
      );
  };

  const metaParts = [
    detail.respondentEmail,
    detail.respondentPhone,
    detail.completedAt ? formatFullDateTimeInTimeZone(detail.completedAt, ui) : null,
  ].filter(Boolean);

  return (
    <div className="mx-auto max-w-[920px] space-y-3 px-4 py-6 sm:px-7 lg:pb-8 lg:pt-4">
      <PageHeader
        trail={[
          { label: isTr ? 'Denetim Merkezi' : 'Audit Center', href: base },
          { label: template.title, href: `${base}/${template.id}` },
          { label: isTr ? 'Sonuçlar' : 'Results', href: `${base}/${template.id}/results` },
        ]}
        title={detail.respondentName || (isTr ? 'İsimsiz' : 'No name')}
        subtitle={metaParts.length > 0 ? metaParts.join(', ') : undefined}
      />

      {error && (
        <AlertBanner kind="danger" onDismiss={() => setError(null)}>
          {error}
        </AlertBanner>
      )}
      {notice && (
        <AlertBanner kind="success" onDismiss={() => setNotice(null)}>
          {notice}
        </AlertBanner>
      )}

      {/* Puan + önce sorunlu maddeler, sonra diğer cevaplar */}
      <section className="bz-card p-5 sm:p-6" aria-label={isTr ? 'Cevaplar' : 'Answers'}>
        <p className="flex flex-wrap items-baseline gap-x-4 gap-y-1">
          {score !== null && (
            <span className="pn-num text-[32px] leading-none text-pn-ink">
              {score}
              <span className="text-[16px] text-pn-muted">/100</span>
            </span>
          )}
          <span className="text-[14px] leading-[1.5] text-pn-muted">
            {[
              score === null ? (isTr ? 'Puanlanmıyor' : 'Not scored') : null,
              hasPassMark && passed !== null
                ? passed
                  ? isTr
                    ? `Geçti, geçme puanı ${template.passingScore}`
                    : `Passed, pass mark ${template.passingScore}`
                  : isTr
                    ? `Kaldı, geçme puanı ${template.passingScore}`
                    : `Failed, pass mark ${template.passingScore}`
                : null,
              issueCount === 0 ? (isTr ? 'Sorunlu madde yok' : 'No item needs attention') : null,
            ]
              .filter(Boolean)
              .join('. ')}
          </span>
        </p>

        {issues.length > 0 && (
          <div className="mt-6">
            <h2 className="pn-card-title">
              {isTr ? 'Sorunlu maddeler' : 'Needs attention'} <span className="ml-1 text-pn-muted">{issues.length}</span>
            </h2>
            <ol className="pn-list mt-1">{issues.map(answerRow)}</ol>
          </div>
        )}
        {rest.length > 0 && (
          <div className={issues.length > 0 ? 'mt-8' : 'mt-6'}>
            <h2 className="pn-card-title">
              {issues.length > 0 ? (isTr ? 'Diğer cevaplar' : 'Other answers') : isTr ? 'Cevaplar' : 'Answers'}
            </h2>
            <ol className="pn-list mt-1">{rest.map(answerRow)}</ol>
          </div>
        )}
      </section>

      {/* İnceleme notu */}
      {canWrite ? (
        <section className="bz-card space-y-3 p-5 sm:p-6">
          <div>
            <label htmlFor={`${idBase}-note`} className="pn-card-title block">
              {isTr ? 'Notunuz' : 'Your note'}
            </label>
            <p id={`${idBase}-note-hint`} className="mt-1 text-[13px] text-pn-muted">
              {isTr
                ? 'Yalnız siz ve ekibiniz görür. Not kaydetmek puanı değiştirmez.'
                : 'Only you and your team see it. Saving a note does not change the score.'}
            </p>
            <textarea
              id={`${idBase}-note`}
              aria-describedby={`${idBase}-note-hint`}
              className="bz-input mt-3 min-h-[88px]"
              value={note}
              onChange={(e) => setNote(e.target.value)}
              maxLength={2000}
            />
          </div>
          <div className="flex items-center justify-between gap-3">
            <p className="text-[13px] text-pn-muted">
              {reviewedAt
                ? isTr
                  ? `Son inceleme: ${formatResponseStamp(reviewedAt, ui)}`
                  : `Last reviewed: ${formatResponseStamp(reviewedAt, ui)}`
                : ''}
            </p>
            {noteDirty && (
              <button type="button" className="bz-btn-primary shrink-0" onClick={saveNote} disabled={savingNote}>
                {savingNote && <Loader2 size={14} className="animate-spin" aria-hidden="true" />}
                {isTr ? 'Notu kaydet' : 'Save note'}
              </button>
            )}
          </div>
        </section>
      ) : (
        savedNoteRef.current.trim() && (
          <section className="bz-card p-5 sm:p-6">
            <h2 className="pn-card-title">{isTr ? 'İnceleme notu' : 'Review note'}</h2>
            <p className="mt-2 whitespace-pre-wrap break-words text-[14px] text-pn-ink">
              {savedNoteRef.current}
            </p>
          </section>
        )
      )}

      {/* Puanı elle düzelt (uzman aracı: kapalı) */}
      {canWrite && answers.length > 0 && (
        <section className="bz-card px-5 py-2 sm:px-6">
          <Disclosure
            open={manualOpen}
            onToggle={() => setManualOpen((v) => !v)}
            controls={`${idBase}-manual`}
          >
            {isTr ? 'Puanı elle düzelt' : 'Adjust score manually'}
          </Disclosure>
          {manualOpen && (
            <div id={`${idBase}-manual`} className="space-y-3 pb-4 pt-1">
              <p className="text-[13px] leading-relaxed text-pn-muted">
                {isTr
                  ? 'Bir maddeye 0-100 arası kendi puanınızı yazabilirsiniz. Boş bırakırsanız otomatik puan kullanılır. Kaydedince toplam puan yeniden hesaplanır.'
                  : 'Write your own 0-100 score for an item. Leave it empty to use the automatic score. The total score is recalculated when you save.'}
              </p>
              <ul className="pn-list">
                {template.questions.map((q, i) => {
                  const answer = answerByQid.get(q.id);
                  if (!answer) return null;
                  const inputId = `${idBase}-m-${q.id}`;
                  return (
                    <li key={q.id} className="pn-list-row">
                      <label htmlFor={inputId} className="min-w-0 flex-1 text-[14px] text-pn-ink">
                        <span className="mr-1.5 text-pn-muted">{i + 1}.</span>
                        <span className="break-words">{q.prompt}</span>
                        <span className="mt-0.5 block text-[13px] text-pn-muted">
                          {answer.autoScore !== null
                            ? isTr
                              ? `Otomatik puan ${answer.autoScore}`
                              : `Automatic score ${answer.autoScore}`
                            : isTr
                              ? 'Otomatik puanı yok'
                              : 'No automatic score'}
                        </span>
                      </label>
                      <input
                        id={inputId}
                        className="bz-input !w-24 shrink-0 text-center"
                        type="number"
                        inputMode="numeric"
                        min={0}
                        max={100}
                        value={manual[q.id] ?? ''}
                        onChange={(e) => setManual((prev) => ({ ...prev, [q.id]: e.target.value }))}
                        placeholder="0-100"
                      />
                    </li>
                  );
                })}
              </ul>
              <div className="flex justify-end">
                {changedCount > 0 && (
                  <button type="button" className="bz-btn-primary" onClick={saveScore} disabled={savingScore}>
                    {savingScore && <Loader2 size={14} className="animate-spin" aria-hidden="true" />}
                    {isTr ? 'Puanı kaydet' : 'Save score'}
                  </button>
                )}
              </div>
            </div>
          )}
        </section>
      )}
    </div>
  );
}
