'use client';

// Denetim sihirbazının ilk adımı: tek dokunuşluk seçim, doldurulacak alan yok.
//
//   • Hazır şablonlar — işletmenin sektörü önce; her kartta şablonun ilk üç
//     maddesi durur, seçim içeriğe bakarak yapılır. Kart `?from=` bağlantısıdır:
//     sihirbaz şablonun maddeleriyle ikinci adımda açılır.
//   • Boş başlangıç — kontrol listesi ya da test. Tür kaydedilmez, yalnız ilk
//     maddenin cevap türünü belirler (denetimin türü maddelerden türetilir).

import { useState } from 'react';
import Link from 'next/link';
import { Check, ListChecks, Loader2 } from 'lucide-react';
import type { Locale } from '@/lib/translations';
import type { AuditKind } from '@/lib/audits/kind';
import type { BuilderStarterTemplate } from './builder-state';
import { itemsCount, kindLabel } from './audit-ui';

/** Telefonda en çok bu kadar kart; gerisi "Tüm şablonlar"da. */
const PHONE_CARDS = 3;

const FOCUS =
  'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-pn-accent focus-visible:ring-offset-2';

function TemplateCard({
  template,
  href,
  locale,
  pending,
  onOpen,
}: {
  template: BuilderStarterTemplate;
  href: string;
  locale: Locale;
  pending: boolean;
  onOpen: () => void;
}) {
  const isTr = locale === 'tr';
  return (
    <Link
      href={href}
      onClick={(e) => {
        // Yeni sekmede açılıyorsa bu sayfadaki kart beklemeye geçmez.
        if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
        onOpen();
      }}
      aria-busy={pending || undefined}
      className={`group flex h-full w-full flex-col gap-3 rounded-[24px] bg-white p-4 text-left transition-[box-shadow,transform] duration-200 hover:shadow-[inset_0_0_0_1.5px_var(--color-pn-accent)] active:scale-[0.98] max-sm:bg-[#F6F6F6] sm:p-5 ${FOCUS}`}
    >
      <span className="text-[16px] font-medium leading-[1.3] text-pn-ink">{template.title}</span>
      {template.items.length > 0 && (
        <span className="flex flex-col gap-1.5">
          {template.items.map((item, i) => (
            <span key={i} className="block truncate text-[13px] leading-[1.45] text-[#525252]">
              {item}
            </span>
          ))}
        </span>
      )}
      <span className="mt-auto flex items-center justify-between gap-2 pt-1">
        <span className="min-w-0 text-[13px] text-[#737373]">
          {kindLabel(template.kind, locale)}, {itemsCount(template.itemCount, locale, template.kind)}
        </span>
        <span
          aria-hidden="true"
          className="inline-flex h-9 shrink-0 items-center gap-1.5 rounded-full bg-[#F6F6F6] px-4 text-[13px] font-medium text-pn-ink transition-colors group-hover:bg-pn-accent group-hover:text-white max-sm:bg-white"
        >
          {pending && <Loader2 size={13} className="animate-spin" />}
          {isTr ? 'Kullan' : 'Use'}
        </span>
      </span>
    </Link>
  );
}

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
  /** "Restoran & Kafe için önerilenler" ya da "Hazır şablonlar". */
  templatesTitle: string;
  templateHref: (id: string) => string;
  allTemplatesHref: string;
  onBlank: (kind: AuditKind) => void;
}) {
  const isTr = locale === 'tr';
  const [openingId, setOpeningId] = useState<string | null>(null);
  const hasTemplates = templates.length > 0;

  const blanks: Array<{ kind: AuditKind; title: string; body: string; icon: React.ReactNode }> = [
    {
      kind: 'checklist',
      title: isTr ? 'Kontrol listesi' : 'Checklist',
      body: isTr
        ? 'Evet/Hayır maddeleri. Açılış, kapanış, hijyen gibi günlük kontroller için.'
        : 'Yes/No items. For daily checks like opening, closing or hygiene.',
      icon: <ListChecks size={18} strokeWidth={1.8} />,
    },
    {
      kind: 'quiz',
      title: 'Test',
      body: isTr
        ? 'Doğru cevabı olan sorular, puanı hesaplanır. Eğitim ve aday değerlendirme için.'
        : 'Questions with a right answer, scored for you. For training and candidates.',
      icon: <Check size={18} strokeWidth={1.8} />,
    },
  ];

  const blankTitle = isTr ? 'Boş başlayın' : 'Start from blank';
  const allTemplates = isTr ? 'Tüm şablonlar' : 'All templates';

  return (
    <div className="space-y-6">
      {hasTemplates && (
        <div className="space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-2">
            <h2 id={headingId} ref={headingRef} tabIndex={-1} className="pn-card-title outline-none">
              {templatesTitle}
            </h2>
            <Link href={allTemplatesHref} className="bz-btn bz-btn-sm min-h-9 max-sm:hidden">
              {allTemplates}
            </Link>
          </div>
          <ul className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-3">
            {templates.map((tpl, i) => (
              <li key={tpl.id} className={i >= PHONE_CARDS ? 'max-sm:hidden' : undefined}>
                <TemplateCard
                  template={tpl}
                  href={templateHref(tpl.id)}
                  locale={locale}
                  pending={openingId === tpl.id}
                  onOpen={() => setOpeningId(tpl.id)}
                />
              </li>
            ))}
          </ul>
          <Link href={allTemplatesHref} className="bz-btn min-h-11 w-full justify-center sm:hidden">
            {allTemplates}
          </Link>
        </div>
      )}

      <div className="space-y-3">
        <h2
          id={hasTemplates ? undefined : headingId}
          ref={hasTemplates ? undefined : headingRef}
          tabIndex={hasTemplates ? undefined : -1}
          className="pn-card-title outline-none"
        >
          {blankTitle}
        </h2>
        <ul className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
          {blanks.map((b) => (
            <li key={b.kind}>
              <button
                type="button"
                id={`audit-builder-blank-${b.kind}`}
                onClick={() => onBlank(b.kind)}
                className={`group flex h-full w-full items-start gap-3 rounded-[24px] border border-dashed border-pn-line-strong p-4 text-left transition-[background-color,border-color,transform] duration-200 hover:border-pn-accent hover:bg-pn-accent-soft active:scale-[0.98] sm:p-5 ${FOCUS}`}
              >
                <span
                  aria-hidden="true"
                  className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-white text-pn-ink transition-colors group-hover:bg-pn-accent group-hover:text-white max-sm:bg-[#F6F6F6]"
                >
                  {b.icon}
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block text-[16px] font-medium leading-tight text-pn-ink">{b.title}</span>
                  <span className="mt-1 block text-[13px] leading-[1.45] text-[#737373]">{b.body}</span>
                </span>
              </button>
            </li>
          ))}
        </ul>
      </div>
    </div>
  );
}
