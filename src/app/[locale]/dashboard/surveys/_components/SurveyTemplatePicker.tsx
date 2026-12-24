'use client';

// "Yeni anket", first screen: ready surveys to choose from. Every one shows all
// its questions, because that is what the choice is made on, and has two ways
// on: publish it as it is, or edit it first. The business's sector decides which
// ones come first; the rest is behind one line, an empty survey comes last.

import { ChevronDown, Loader2 } from 'lucide-react';
import type { SectorKey } from '@/lib/sector-platforms';
import { estimateSurveySeconds, formatSurveyDuration } from '@/lib/surveys';
import { otherTemplatesForSector, templatesForSector, type SurveyTemplate, type SurveyTemplateId } from '@/lib/survey-templates';
import type { EditorLocale } from './survey-editor-state';

export type TemplatePick = SurveyTemplateId | 'blank';

interface Props {
  locale: EditorLocale;
  sector: SectorKey;
  onEdit: (pick: TemplatePick) => void;
  onPublish: (pick: SurveyTemplateId) => void;
  /** The one being published now. */
  publishing: SurveyTemplateId | null;
  /** Why publishing did not work, under the survey it was asked for. */
  error: { pick: SurveyTemplateId; message: string } | null;
}

export default function SurveyTemplatePicker({ locale, sector, onEdit, onPublish, publishing, error }: Props) {
  const isTr = locale === 'tr';
  const recommended = templatesForSector(sector);
  const others = otherTemplatesForSector(sector);
  const card = (template: SurveyTemplate, first: boolean) => (
    <ReadySurvey
      key={template.id}
      template={template}
      first={first}
      locale={locale}
      busy={publishing === template.id}
      disabled={publishing !== null}
      error={error?.pick === template.id ? error.message : null}
      onEdit={() => onEdit(template.id)}
      onPublish={() => onPublish(template.id)}
    />
  );

  return (
    <div>
      <ul className="grid gap-3 md:grid-cols-2">{recommended.map((t, i) => card(t, i === 0))}</ul>

      {others.length > 0 && (
        <details className="group mt-3">
          <summary className="inline-flex min-h-[48px] cursor-pointer list-none items-center gap-2 rounded-full px-1 text-[15px] text-pn-ink underline underline-offset-4 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-pn-accent [&::-webkit-details-marker]:hidden">
            {isTr ? `${others.length} hazır anket daha` : `${others.length} more ready surveys`}
            <ChevronDown size={17} aria-hidden="true" className="text-pn-muted transition-transform duration-150 group-open:rotate-180" />
          </summary>
          <ul className="mt-2 grid gap-3 md:grid-cols-2">{others.map((t) => card(t, false))}</ul>
        </details>
      )}

      <section className="bz-card mt-3 flex flex-wrap items-center justify-between gap-x-6 gap-y-3 p-5 sm:p-6" aria-labelledby="survey-blank">
        <div>
          <h2 id="survey-blank" className="pn-card-title text-pn-ink">
            {isTr ? 'Boş anket' : 'Empty survey'}
          </h2>
          <p className="mt-0.5 text-[14px] text-pn-muted">{isTr ? 'Soruları kendiniz yazın.' : 'Write the questions yourself.'}</p>
        </div>
        <button type="button" className="bz-btn max-sm:w-full" disabled={publishing !== null} onClick={() => onEdit('blank')}>
          {isTr ? 'Boş başla' : 'Start empty'}
        </button>
      </section>
    </div>
  );
}

function ReadySurvey({
  template,
  first,
  locale,
  busy,
  disabled,
  error,
  onEdit,
  onPublish,
}: {
  template: SurveyTemplate;
  /** The one that fits best carries the black button. */
  first: boolean;
  locale: EditorLocale;
  busy: boolean;
  disabled: boolean;
  error: string | null;
  onEdit: () => void;
  onPublish: () => void;
}) {
  const isTr = locale === 'tr';
  const count = template.questions.length;
  const duration = formatSurveyDuration(estimateSurveySeconds(count), locale);
  const title = template.title[locale];
  return (
    <li className="bz-card flex min-w-0 flex-col p-5 sm:p-6">
      <h2 className="pn-card-title text-pn-ink">{title}</h2>
      <p className="mt-0.5 text-[13px] text-pn-muted">
        {isTr ? `${count} soru, ${duration}` : `${count} ${count === 1 ? 'question' : 'questions'}, ${duration}`}
      </p>
      <ol className="pn-list mb-5 mt-3 flex-1">
        {template.questions.map((q) => (
          <li key={q.text[locale]} className="py-2.5 text-[14px] leading-[1.45] text-pn-ink">
            {q.text[locale]}
          </li>
        ))}
      </ol>
      {error && (
        <p role="alert" className="mb-3 text-[13px] leading-[1.45] text-pn-negative">
          {error}
        </p>
      )}
      <div className="flex flex-wrap gap-2">
        <button
          type="button"
          className={`${first ? 'bz-btn-primary' : 'bz-btn'} flex-1 whitespace-nowrap`}
          disabled={disabled}
          aria-busy={busy || undefined}
          aria-label={isTr ? `${title}: olduğu gibi yayınla` : `${title}: publish as it is`}
          onClick={onPublish}
        >
          {busy && <Loader2 size={16} className="animate-spin" aria-hidden="true" />}
          {isTr ? 'Olduğu gibi yayınla' : 'Publish as it is'}
        </button>
        <button type="button" className="bz-btn" disabled={disabled} aria-label={isTr ? `${title}: düzenle` : `${title}: edit`} onClick={onEdit}>
          {isTr ? 'Düzenle' : 'Edit'}
        </button>
      </div>
    </li>
  );
}
