'use client';

import { useMenuCopy } from '../kit/useMenuCopy';
import type { MenuFilter } from '../menu-filter';

/**
 * Line above the outline (spec §7.6). Shows only when there is something to
 * say:
 * - search / filter: how many rows match, "Temizle", one-tap "Hepsini satışa
 *   aç" on Tükendi, the completion hint on Fotoğrafsız / Açıklamasız, and why
 *   dragging is off meanwhile;
 * - selection: "n seçili" (+ how many are outside the filter), "Tümünü seç
 *   (görünen m)", "Seçimi temizle", "Bitti";
 * - touch reorder mode: the hint and "Bitti".
 */
export function ContextBar({
  query, filter, total, onClear, onRestockAll, canEdit, soldOutIds, dragNote, selection, reorder,
}: {
  query: string;
  filter: MenuFilter;
  total: number;
  onClear: () => void;
  onRestockAll: (ids: string[]) => void;
  canEdit: boolean;
  soldOutIds: string[];
  /** Fine pointer, edit mode: say that drag is off while searching / filtering. */
  dragNote: boolean;
  selection: {
    onDone: () => void;
    count: number;
    outsideFilter: number;
    visible: number;
    allVisibleSelected: boolean;
    onSelectVisible: () => void;
    onClear: () => void;
  } | null;
  reorder: { onDone: () => void } | null;
}) {
  const copy = useMenuCopy();
  const filtering = filter !== 'all';
  const searching = query.trim() !== '' || filtering;
  if (!searching && !selection && !reorder) return null;
  const summary = filtering ? copy.fmt.filterSummary(copy.outline.filters[filter], total) : copy.fmt.resultsCount(total);
  const link =
    'min-h-11 text-pn-muted underline underline-offset-4 hover:text-pn-ink disabled:text-pn-muted disabled:no-underline pointer-fine:min-h-9';

  return (
    <div className="space-y-1 text-[14px]">
      {selection && (
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
          <p role="status" className="text-pn-ink">
            {copy.selection.count(selection.count)}
            {selection.outsideFilter > 0 && (
              <span className="font-normal text-pn-muted">, {copy.selection.outsideFilter(selection.outsideFilter)}</span>
            )}
          </p>
          <button type="button" onClick={selection.onSelectVisible} disabled={selection.allVisibleSelected || selection.visible === 0} className={link}>
            {copy.selection.selectVisible(selection.visible)}
          </button>
          {/* On phones the bar at the bottom already clears it with its ✕. */}
          {selection.count > 0 && (
            <button type="button" onClick={selection.onClear} className={`${link} max-sm:hidden`}>
              {copy.selection.clear}
            </button>
          )}
          <button type="button" onClick={selection.onDone} className={`${link} ml-auto`}>
            {copy.context.done}
          </button>
        </div>
      )}
      {reorder && (
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
          <p role="status" className="text-pn-muted">{copy.context.reorderHint}</p>
          <button type="button" onClick={reorder.onDone} className="bz-btn ml-auto">
            {copy.context.done}
          </button>
        </div>
      )}
      {searching && (
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
          <p role="status" className="py-1 text-pn-muted">
            {summary}
          </p>
          {/* The search field has its own ✕. */}
          {filtering && (
            <button type="button" onClick={onClear} className={link}>
              {copy.context.clear}
            </button>
          )}
          {filter === 'soldOut' && canEdit && soldOutIds.length > 0 && (
            <button type="button" onClick={() => onRestockAll(soldOutIds)} className="bz-btn">
              {copy.context.restockAll}
            </button>
          )}
          {(filter === 'noPhoto' || filter === 'noDescription') && <p className="text-[13px] text-pn-muted">{copy.context.completionHint}</p>}
          {dragNote && <p className="text-[13px] text-pn-muted">{copy.context.dragDisabledWhileFiltering}</p>}
        </div>
      )}
    </div>
  );
}
