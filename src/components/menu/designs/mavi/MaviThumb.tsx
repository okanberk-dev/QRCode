import type { CSSProperties } from 'react';
import type { MenuThumbProps } from '../../shared/types';

/**
 * Studio gallery card: a static miniature of the opening and the first list,
 * drawn from the resolved design (owner colour, paper, name style, case).
 */
export default function MaviThumb({ d, name, locale }: MenuThumbProps) {
  const tr = locale === 'tr';
  const rows = tr ? ['espresso', 'filtre kahve', 'çay'] : ['espresso', 'filter coffee', 'tea'];
  return (
    <div
      aria-hidden
      style={d.style as unknown as CSSProperties}
      className="flex h-full w-full flex-col overflow-hidden bg-(--m-bg) [font-family:var(--m-font-body)] text-(--m-ink)"
    >
      <div className="flex flex-[1.15] flex-col bg-(--m-fill) px-2.5 pt-2 pb-2 text-(--m-on-fill)">
        <div className="flex justify-between text-[6px] leading-none">
          <span className="mv-case">{tr ? 'kafe' : 'café'}</span>
          <span className="mv-case">{tr ? 'iletişim' : 'contact'}</span>
        </div>
        <p className="mv-word mv-case mt-2 truncate text-center text-[22px] leading-none">{name}</p>
        <div className="mt-auto flex justify-between text-[6.5px] leading-none">
          <span className="mv-case">{tr ? 'kahve' : 'coffee'}</span>
          <span className="mv-case">{tr ? 'tatlı' : 'dessert'}</span>
          <span className="mv-case">{tr ? 'kahvaltı' : 'brunch'}</span>
        </div>
      </div>
      <div className="flex-1 px-2.5 pt-2">
        <p className="mv-case text-[13px] leading-none tracking-[-0.03em]">{tr ? 'kahve' : 'coffee'}</p>
        <ul className="mt-1.5 space-y-1">
          {rows.map((r) => (
            <li key={r} className="flex justify-between text-[5.5px] leading-none font-semibold uppercase">
              <span>{r}</span>
              <span className="font-normal">90</span>
            </li>
          ))}
        </ul>
      </div>
    </div>
  );
}
