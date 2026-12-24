'use client';

import { Eye } from 'lucide-react';
import type { MenuItemView } from '@/components/menu/PublicMenuView';
import { APSwitch } from '@/components/ui';
import { useStudio } from '../studio/studio-context';
import { ONLY_FULL, ONLY_MEDIUM } from './row-layout';

/**
 * One-tap availability in a row (G2): the switch is Satışta ⇄ Tükendi
 * (`isOutOfStock` only). A hidden item shows "Göster" instead, which sends
 * `{ isAvailable: true }` only (spec §0.2). The 3-state control lives in the
 * item panel. "Satışta" is what the switch already shows, so only "Tükendi" is
 * written out: beside the switch in the full tier and in Servis, beside the
 * price or the name elsewhere. In the medium tier "Göster" is an eye icon.
 */
export function StatusCell({
  item, disabled, service = false,
}: {
  item: MenuItemView;
  disabled: boolean;
  /** Kept for callers; the switch stays tappable while saving so quick on → off → on lands in order (serial queue). */
  saving?: boolean;
  /** Servis rows: always the narrow look (visible label). */
  service?: boolean;
}) {
  const { copy, finePointer, actions } = useStudio();

  if (!item.isAvailable) {
    const show = () => void actions.showItem(item.id);
    return (
      <>
        <button
          type="button"
          disabled={disabled}
          onClick={show}
          aria-label={copy.item.showAria(item.name)}
          className={`bz-btn ${finePointer ? 'bz-btn-sm' : ''} ${service ? '' : 'pointer-fine:@min-[480px]/outline:hidden pointer-fine:@2xl/outline:inline-flex'}`}
        >
          {copy.item.show}
        </button>
        {!service && (
          <button
            type="button"
            disabled={disabled}
            onClick={show}
            aria-label={copy.item.showAria(item.name)}
            title={copy.item.show}
            className={`pn-quiet-btn !h-9 !w-9 ${ONLY_MEDIUM}`}
          >
            <Eye size={14} strokeWidth={2} />
          </button>
        )}
      </>
    );
  }

  const soldOut = item.isOutOfStock;
  return (
    // The label makes the whole height of the row's cell the switch's target.
    <label className="inline-flex min-h-11 cursor-pointer items-center gap-2.5 pointer-fine:min-h-8">
      <APSwitch
        checked={!soldOut}
        size={service && !finePointer ? 'lg' : 'md'}
        disabled={disabled}
        onChange={() => void actions.toggleSoldOut(item.id)}
        ariaLabel={copy.item.switchAria(item.name)}
      />
      {soldOut && (
        <span aria-hidden="true" className={`text-[13px] text-pn-warn ${service ? 'order-first' : ONLY_FULL}`}>
          {copy.item.soldOut}
        </span>
      )}
    </label>
  );
}
