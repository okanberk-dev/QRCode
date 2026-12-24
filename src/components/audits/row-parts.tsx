import type { UiLocale } from './audit-ui';

/** Yanıt satırlarının sağ ucu (sonuç listesi + denetim sayfası). */

/** Geçme puanına göre sonuç, sözle; yalnız kalan renk taşır. */
export function Outcome({ passed, locale }: { passed: boolean; locale: UiLocale }) {
  const isTr = locale === 'tr';
  return (
    <span className={`shrink-0 text-[13px] ${passed ? 'text-pn-muted' : 'text-pn-negative'}`}>
      {passed ? (isTr ? 'Geçti' : 'Passed') : isTr ? 'Kaldı' : 'Failed'}
    </span>
  );
}

/** 0-100 puan. */
export function RowScore({ score }: { score: number }) {
  return (
    <span className="pn-num shrink-0 text-[20px] leading-none text-pn-ink">
      {Math.round(score)}
      <span className="text-[13px] text-pn-muted">/100</span>
    </span>
  );
}
