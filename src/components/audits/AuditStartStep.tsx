'use client';

// Denetim sihirbazının ilk adımı: tek dokunuşluk seçim, doldurulacak alan yok.
//
//   • Hazır şablonlar — işletmenin sektörü önce. Satır `?from=` bağlantısıdır:
//     sihirbaz şablonun maddeleriyle ikinci adımda açılır.
//   • Boş başlangıç — kontrol listesi ya da test. Tür kaydedilmez, yalnız ilk
//     maddenin cevap türünü belirler (denetimin türü maddelerden türetilir).

import { useState } from 'react';
import Link from 'next/link';
import { Loader2 } from 'lucide-react';
import type { Locale } from '@/lib/translations';
import type { AuditKind } from '@/lib/audits/kind';
import type { BuilderStarterTemplate } from './builder-state';
import { itemsCount, kindLabel } from './audit-ui';

/** Bütün satır basılabilir; yazı kartın kenarında kalır. */
const ROW =
  'group -mx-3 flex w-[calc(100%+1.5rem)] items-center gap-4 rounded-[16px] px-3 py-3 text-left transition-colors duration-200 hover:bg-[var(--pn-list-hover,#F6F6F6)] focus-visible:outline focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-pn-ink';
const TITLE = 'block text-[15px] font-medium leading-snug text-pn-ink';
const SUB = 'mt-0.5 block text-[13px] leading-[1.5] text-pn-muted';

export default function AuditStartStep({
  locale,
  headingId,
  headingRef,
  templates,
  templatesTitle,
  templateHref,
  allTemplatesHref,
  onBlank,
}: {
  locale: Locale;
  headingId: string;
  headingRef: (el: HTMLHeadingElement | null) => void;
  templates: readonly BuilderStarterTemplate[];
  /** "Yeme & İçme için önerilenler" ya da "Hazır şablonlar". */
  templatesTitle: string;
  templateHref: (id: string) => string;
  allTemplatesHref: string;
  onBlank: (kind: AuditKind) => void;
}) {
  const isTr = locale === 'tr';
  const [openingId, setOpeningId] = useState<string | null>(null);
  const hasTemplates = templates.length > 0;

  const blanks: Array<{ kind: AuditKind; title: string; body: string }> = [
    {
      kind: 'checklist',
      title: isTr ? 'Kontrol listesi' : 'Checklist',
      body: isTr ? 'Evet/Hayır maddeleri. Açılış, kapanış, hijyen için.' : 'Yes/No items. For opening, closing or hygiene.',
    },
    {
      kind: 'quiz',
      title: 'Test',
      body: isTr ? 'Doğru cevabı olan sorular. Eğitim ve aday değerlendirme için.' : 'Questions with a right answer. For training and candidates.',
    },
  ];

  return (
    <div className="space-y-3">
      {hasTemplates && (
        <div className="bz-card p-5 sm:p-6">
          <header className="pn-card-head">
            <h2 id={headingId} ref={headingRef} tabIndex={-1} className="pn-card-title outline-none [text-wrap:balance]">
              {templatesTitle}
            </h2>
            <Link
              href={allTemplatesHref}
              className="-my-2 -mr-1.5 inline-flex min-h-11 px-1.5 shrink-0 items-center text-[14px] text-pn-ink underline underline-offset-4"
            >
              {isTr ? 'Tümü' : 'All'}
              <span className="sr-only">{isTr ? ' (hazır şablonlar)' : ' (ready-made templates)'}</span>
            </Link>
          </header>
          <ul className="pn-list -my-1">
            {templates.map((tpl) => (
              <li key={tpl.id}>
                <Link
                  href={templateHref(tpl.id)}
                  onClick={(e) => {
                    // Yeni sekmede açılıyorsa bu sayfadaki satır beklemeye geçmez.
                    if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
                    setOpeningId(tpl.id);
                  }}
                  aria-busy={openingId === tpl.id || undefined}
                  className={ROW}
                >
                  <span className="min-w-0 flex-1">
                    <span className={TITLE}>{tpl.title}</span>
                    <span className={SUB}>
                      {kindLabel(tpl.kind, locale)}, {itemsCount(tpl.itemCount, locale, tpl.kind)}
                    </span>
                  </span>
                  {openingId === tpl.id && <Loader2 size={16} className="shrink-0 animate-spin text-pn-muted" aria-hidden="true" />}
                </Link>
              </li>
            ))}
          </ul>
        </div>
      )}

      <div className="bz-card p-5 sm:p-6">
        <h2
          id={hasTemplates ? undefined : headingId}
          ref={hasTemplates ? undefined : headingRef}
          tabIndex={hasTemplates ? undefined : -1}
          className="pn-card-title mb-2 outline-none"
        >
          {isTr ? 'Boş başlayın' : 'Start from blank'}
        </h2>
        <ul className="pn-list -mb-1">
          {blanks.map((b) => (
            <li key={b.kind}>
              <button type="button" id={`audit-builder-blank-${b.kind}`} onClick={() => onBlank(b.kind)} className={ROW}>
                <span className="min-w-0 flex-1">
                  <span className={TITLE}>{b.title}</span>
                  <span className={SUB}>{b.body}</span>
                </span>
              </button>
            </li>
          ))}
        </ul>
      </div>
    </div>
  );
}
