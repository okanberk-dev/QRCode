'use client';

// Denetim Merkezi — hazır maddeler (boş listede açık, dolu listede kapalı gelir).
// Bir maddeye dokunmak onu listeye ekler, yeniden dokunmak çıkarır. Satır yerinde
// kalır: odak kaybolmaz, neyin eklendiği görünür.

import { useId, useState } from 'react';
import { Check, Plus } from 'lucide-react';
import type { Locale } from '@/lib/translations';
import type { AuditKind } from '@/lib/audits/kind';
import type { AuditSector } from '@/lib/audits/types';
import type { AuditBuilderQuestion } from '@/lib/audits/question-normalize';
import { findSuggestion, questionFromSuggestion, suggestedGroups, type SuggestedItem } from '@/lib/audits/suggested-items';
import { Segmented } from '@/components/ui';
import Disclosure from './Disclosure';

export default function SuggestedItems({
  locale,
  auditLocale,
  sector,
  kind,
  questions,
  max,
  onAdd,
  onRemove,
  isLocked,
}: {
  locale: Locale;
  auditLocale: 'tr' | 'en';
  sector: AuditSector;
  kind: AuditKind;
  questions: AuditBuilderQuestion[];
  max: number;
  onAdd: (items: AuditBuilderQuestion[]) => void;
  onRemove: (clientKey: string) => void;
  /** Yanıt almış madde listeden çıkarılamaz. */
  isLocked: (q: AuditBuilderQuestion) => boolean;
}) {
  const isTr = locale === 'tr';
  const baseId = useId();
  const [open, setOpen] = useState(questions.length === 0);
  const [groupId, setGroupId] = useState('');

  const groups = suggestedGroups(sector, kind);
  const group = groups.find((g) => g.id === groupId) ?? groups[0];
  const missing = group.items.filter((item) => !findSuggestion(item, questions));
  const room = Math.max(0, max - questions.length);

  const add = (items: SuggestedItem[]) =>
    onAdd(
      items
        .slice(0, room)
        .map((item, i) => questionFromSuggestion(item, auditLocale, (questions.length + i + 1) * 10)),
    );

  return (
    <div className="border-t border-pn-line pt-2">
      <Disclosure open={open} onToggle={() => setOpen((v) => !v)} controls={`${baseId}-panel`}>
        {kind === 'quiz'
          ? isTr
            ? 'Hazır sorulardan ekleyin'
            : 'Add from ready questions'
          : isTr
            ? 'Hazır maddelerden ekleyin'
            : 'Add from ready items'}
      </Disclosure>

      <div id={`${baseId}-panel`} hidden={!open} className="pb-2 pt-2">
        <Segmented
          ariaLabel={isTr ? 'Konu' : 'Topic'}
          value={group.id}
          onChange={setGroupId}
          items={groups.map((g) => ({ id: g.id, label: g.label[locale] }))}
        />

        <ul className="mt-2 grid gap-x-8 @[620px]/items:grid-cols-2">
          {group.items.map((item) => {
            const existing = findSuggestion(item, questions);
            return (
              <li key={item.id} className="border-b border-pn-line">
                <button
                  type="button"
                  aria-pressed={Boolean(existing)}
                  disabled={existing ? isLocked(existing) : room === 0}
                  onClick={() => (existing ? onRemove(existing.clientKey) : add([item]))}
                  className="flex min-h-11 w-full items-start gap-3 rounded-[12px] py-3 text-left text-[14px] leading-[1.45] text-pn-ink focus-visible:outline focus-visible:outline-2 focus-visible:outline-pn-ink disabled:cursor-not-allowed disabled:opacity-50"
                >
                  <span
                    aria-hidden="true"
                    className={`flex h-5 w-5 shrink-0 items-center justify-center rounded-full ${
                      existing ? 'bg-pn-accent text-white' : 'text-pn-muted'
                    }`}
                  >
                    {existing ? <Check size={12} strokeWidth={3} /> : <Plus size={17} />}
                  </span>
                  <span className="min-w-0">{item.text[auditLocale]}</span>
                </button>
              </li>
            );
          })}
        </ul>

        {missing.length > 1 && room > 0 && (
          <button type="button" className="bz-btn mt-3" onClick={() => add(missing)}>
            {isTr
              ? missing.length === group.items.length
                ? 'Bu konunun hepsini ekle'
                : 'Kalanları ekle'
              : missing.length === group.items.length
                ? 'Add all in this topic'
                : 'Add the rest'}
          </button>
        )}
      </div>
    </div>
  );
}
