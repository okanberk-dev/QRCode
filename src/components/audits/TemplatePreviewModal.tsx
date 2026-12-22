'use client';

// Denetim Merkezi — hazır şablon önizlemesi (spec §3.1).
//
// Sunucudan gelen katalog payload'ından çizilir (ek istek / iskelet yok):
// madde metinleri + insan okunur tür + zorunluluk. Payload `correctAnswer` ya da
// seçenek taşımaz; bu yüzden burada da gösterilmez.

import Link from 'next/link';
import { Loader2 } from 'lucide-react';
import { Modal } from '@/components/ui';
import type { CatalogTemplateRow } from '@/lib/audits/queries';
import { humanQuestionType } from '@/lib/audits/kind';
import { getTranslations, type Locale } from '@/lib/translations';
import { itemsCount, itemsHeading, kindLabel } from './audit-ui';

export interface TemplatePreviewModalProps {
  locale: Locale;
  template: CatalogTemplateRow;
  /** Salt-okunur üyelerde "Kullan" / "Kopyala ve düzenle" yok. */
  canWrite: boolean;
  /** "Kullan" çalışıyor (çift tıklamaya karşı kapalı). */
  busy: boolean;
  copyEditHref: string;
  onUse: () => void;
  onClose: () => void;
}

export default function TemplatePreviewModal({
  locale,
  template,
  canWrite,
  busy,
  copyEditHref,
  onUse,
  onClose,
}: TemplatePreviewModalProps) {
  const isTr = locale === 'tr';
  const t = getTranslations(locale);
  const total = template._count.questions;
  const shown = template.questions.length;
  const hidden = Math.max(0, total - shown);

  return (
    <Modal
      title={template.title}
      onClose={onClose}
      size={600}
      footer={
        canWrite ? (
          <>
            <Link href={copyEditHref} className="bz-btn min-h-11 sm:min-h-10">
              {isTr ? 'Kopyala ve düzenle' : 'Copy and edit'}
            </Link>
            <button
              type="button"
              className="bz-btn-primary min-h-11 sm:min-h-10"
              onClick={onUse}
              disabled={busy}
            >
              {busy && <Loader2 size={14} className="animate-spin" aria-hidden="true" />}
              {isTr ? 'Kullan' : 'Use'}
            </button>
          </>
        ) : undefined
      }
    >
      <p className="text-[13px] text-[#737373]">
        {[
          kindLabel(template.kind, locale),
          t[`audits_sector_${template.sector}` as 'audits_sector_food'],
          itemsCount(total, locale, template.kind),
        ].join(', ')}
      </p>
      {template.description && (
        <p className="mt-2 text-[14px] leading-relaxed text-[#525252]">{template.description}</p>
      )}

      <section aria-label={itemsHeading(template.kind, locale)} className="mt-4">
        <ol className="pn-list border-t border-pn-line">
          {template.questions.map((q, i) => (
            <li key={`${q.sortOrder}-${i}`} className="pn-list-row !items-start">
              <span className="pn-num w-5 shrink-0 pt-px text-[14px] text-[#9A9A9A]" aria-hidden="true">
                {i + 1}
              </span>
              <div className="min-w-0 flex-1">
                <p className="break-words text-[14px] leading-snug text-pn-ink">{q.prompt}</p>
                <p className="mt-1 text-[13px] text-[#737373]">
                  {humanQuestionType(q.type, locale)}
                  {!q.isRequired && (isTr ? ', zorunlu değil' : ', not required')}
                </p>
              </div>
            </li>
          ))}
        </ol>
        {hidden > 0 && (
          <p className="mt-2 text-[13px] text-[#737373]">
            {isTr ? `ve ${hidden} madde daha` : `and ${hidden} more`}
          </p>
        )}
      </section>
    </Modal>
  );
}
