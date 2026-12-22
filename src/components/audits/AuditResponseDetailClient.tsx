'use client';

// Denetim Merkezi — yanıt incelemesi (spec §3.7).
//
// Sunucudan gelir (tek başına dönen yükleniyor simgesi yok). Tek kart: üstte puan
// ve kaç maddenin sorunlu olduğu, altında madde madde cevap. Rozet yalnız sorunlu
// maddede vardır; uygun cevap da yalnız orada yazılır. 0-100 "manuel puan"
// girişleri bir uzman aracıdır: kapalı bir bölümün içinde durur.
//
// KRİTİK (spec §6.6): yalnız not kaydedilince `overrides` GÖNDERİLMEZ → sunucu
// puanı yeniden hesaplamaz. Puan yalnız elle düzeltilen maddeler değiştirilince
// (ve yalnız değişenler gönderilerek) güncellenir.

import { useId, useMemo, useRef, useState } from 'react';
import { Check, Loader2, Save } from 'lucide-react';
import { AlertBanner, Badge, PageHeader } from '@/components/ui';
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
  const passLabel = isTr ? 'Geçti' : 'Passed';
  const failLabel = isTr ? 'Kaldı' : 'Failed';

  const metaParts = [
    detail.respondentEmail,
    detail.respondentPhone,
    detail.completedAt ? formatFullDateTimeInTimeZone(detail.completedAt, ui) : null,
  ].filter(Boolean);

  return (
    <div className="mx-auto max-w-[920px] space-y-4 px-4 py-6 sm:px-7 lg:pb-8 lg:pt-4">
      <PageHeader
        trail={[
          { label: isTr ? 'Denetim Merkezi' : 'Audit Center', href: base },
          { label: template.title, href: `${base}/${template.id}` },
          { label: isTr ? 'Sonuçlar' : 'Results', href: `${base}/${template.id}/results` },
        ]}
        title={detail.respondentName || (isTr ? 'İsimsiz' : 'No name')}
        badge={
          hasPassMark && passed !== null ? (
            <Badge kind={passed ? 'ok' : 'danger'} dot={false}>
              {passed ? passLabel : failLabel}
            </Badge>
          ) : undefined
        }
        description={metaParts.length > 0 ? metaParts.join(', ') : undefined}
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

      {/* Puan + madde madde cevaplar, tek kart */}
      <section className="bz-card p-5 sm:p-6" aria-labelledby={`${idBase}-answers`}>
        <div className="flex flex-wrap items-end justify-between gap-x-8 gap-y-3">
          <div className="min-w-0">
            <h2 id={`${idBase}-answers`} className="pn-card-title">
              {isTr ? 'Cevaplar' : 'Answers'}
            </h2>
            <p className={`mt-1 text-[14px] ${issueCount > 0 ? 'text-[#B42318]' : 'text-[#737373]'}`}>
              {issueCount > 0
                ? isTr
                  ? `${template.questions.length} maddenin ${issueCount} tanesi sorunlu`
                  : `${issueCount} of ${template.questions.length} items need attention`
                : isTr
                  ? 'Sorunlu madde yok'
                  : 'No item needs attention'}
              {hasPassMark && (
                <span className="text-[#737373]">
                  {isTr ? `, geçme puanı ${template.passingScore}` : `, pass mark ${template.passingScore}`}
                </span>
              )}
            </p>
          </div>
          {score !== null ? (
            <p className="pn-num text-[40px] leading-none text-pn-ink">
              {score}
              <span className="text-[18px] text-[#9A9A9A]">/100</span>
            </p>
          ) : (
            <p className="text-[14px] text-[#737373]">{isTr ? 'Puanlanmıyor' : 'Not scored'}</p>
          )}
        </div>

        <ol className="pn-list mt-4 border-t border-pn-line">
          {template.questions.map((q, i) => {
            const answer = answerByQid.get(q.id);
            const value = answer?.value ?? null;
            const empty = isEmptyAnswerValue(value);
            const verdict = answer ? isIssueAnswer({ id: q.id, type: q.type, correctAnswer: q.correctAnswer }, value) : null;
            const isChoiceType = q.type === 'single' || q.type === 'multi' || q.type === 'text';
            const photo =
              q.type === 'file' && typeof value === 'string' && value.startsWith('data:image/') ? value : null;
            const showExpected =
              verdict === true &&
              q.type !== 'scale' &&
              hasUsableCorrectAnswer({ type: q.type, correctAnswer: q.correctAnswer });
            return (
              <li key={q.id} className="pn-list-row !items-start">
                <span className="pn-num w-5 shrink-0 pt-px text-[14px] text-[#9A9A9A]" aria-hidden="true">
                  {i + 1}
                </span>
                <div className="min-w-0 flex-1">
                  <p className="break-words text-[14px] leading-snug text-[#525252]">
                    <span className="sr-only">{`${i + 1}. `}</span>
                    {q.prompt}
                  </p>
                  <div className="mt-1 text-[15px] leading-snug">
                    {!answer ? (
                      <span className="text-[#9A9A9A]">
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
                      <span className="text-[#9A9A9A]">
                        {q.type === 'file'
                          ? isTr
                            ? 'Fotoğraf eklenmedi'
                            : 'No photo added'
                          : isTr
                            ? 'Boş bırakıldı'
                            : 'Left blank'}
                      </span>
                    ) : (
                      <span className="whitespace-pre-wrap break-words font-medium text-pn-ink">
                        {formatValue(value, q.type)}
                      </span>
                    )}
                  </div>
                  {showExpected && (
                    <p className="mt-1 break-words text-[13px] text-[#737373]">
                      {expectedAnswerLabel(template.kind, ui)}: {formatExpected(q.correctAnswer)}
                    </p>
                  )}
                </div>
                {verdict === true && (
                  <Badge kind="danger" dot={false} className="shrink-0">
                    {isChoiceType ? (isTr ? 'Yanlış' : 'Wrong') : isTr ? 'Sorunlu' : 'Needs attention'}
                  </Badge>
                )}
                {verdict === false && (
                  <Check
                    size={18}
                    className="mt-0.5 shrink-0 text-[#23863A]"
                    role="img"
                    aria-label={isChoiceType ? (isTr ? 'Doğru' : 'Correct') : isTr ? 'Uygun' : 'OK'}
                  />
                )}
              </li>
            );
          })}
        </ol>
      </section>

      {/* İnceleme notu */}
      {canWrite ? (
        <section className="bz-card space-y-3 p-5 sm:p-6">
          <div>
            <label htmlFor={`${idBase}-note`} className="pn-card-title block">
              {isTr ? 'Notunuz' : 'Your note'}
            </label>
            <p id={`${idBase}-note-hint`} className="mt-1 text-[13px] text-[#737373]">
              {isTr
                ? 'Yalnızca siz ve ekibiniz görür. Not kaydetmek puanı değiştirmez.'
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
            <p className="text-[13px] text-[#737373]">
              {reviewedAt
                ? isTr
                  ? `Son inceleme: ${formatResponseStamp(reviewedAt, ui)}`
                  : `Last reviewed: ${formatResponseStamp(reviewedAt, ui)}`
                : ''}
            </p>
            <button
              type="button"
              className="bz-btn-primary min-h-11 shrink-0 sm:min-h-10"
              onClick={saveNote}
              disabled={savingNote || !noteDirty}
            >
              {savingNote ? (
                <Loader2 size={14} className="animate-spin" aria-hidden="true" />
              ) : (
                <Save size={14} aria-hidden="true" />
              )}
              {isTr ? 'Kaydet' : 'Save'}
            </button>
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
              <p className="text-[13px] leading-relaxed text-[#525252]">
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
                        <span className="mr-1.5 text-[#9A9A9A]">{i + 1}.</span>
                        <span className="break-words">{q.prompt}</span>
                        <span className="mt-0.5 block text-[13px] text-[#737373]">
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
                <button
                  type="button"
                  className="bz-btn-primary min-h-11 sm:min-h-10"
                  onClick={saveScore}
                  disabled={savingScore || changedCount === 0}
                >
                  {savingScore ? (
                    <Loader2 size={14} className="animate-spin" aria-hidden="true" />
                  ) : (
                    <Save size={14} aria-hidden="true" />
                  )}
                  {isTr ? 'Puanı kaydet' : 'Save score'}
                </button>
              </div>
            </div>
          )}
        </section>
      )}
    </div>
  );
}
