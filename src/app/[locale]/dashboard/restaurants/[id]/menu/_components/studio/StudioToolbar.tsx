'use client';

import { useEffect, useRef, useState, type ReactNode } from 'react';
import { PanelRightOpen, Undo2 } from 'lucide-react';
import { useMenuCopy } from '../kit/useMenuCopy';
import type { MenuFilter } from '../menu-filter';
import { ariaKeysFor } from '../menu-keys';
import { FilterMenu } from '../outline/FilterMenu';
import { SearchField } from '../outline/SearchField';
import { ModeSwitch } from './ModeSwitch';
import { ViewSwitch, type StudioView } from './ViewSwitch';

/**
 * The studio toolbar.
 * - ≥1024: sticky at the top of the page column. Search, filter, Düzenle |
 *   Servis, then what was saved and Undo. Below 1600 the category chips are a
 *   second row; from 1600 the category rail replaces them.
 * - <1024: only Düzenle | Servis | Önizle; search, filter and the chips are
 *   the sticky bar under it (`CategoryChips` `sticky-mobile`). On a phone the
 *   switch is there while Servis or Önizle is on (to see it and to go back);
 *   from Düzenle both are in the header's "…", so the list starts higher.
 * Adding, sorting and selecting are in the page header.
 */
export function StudioToolbar({
  query, onQuery, filter, onFilter, counts, saveIndicator, canUndo, onUndo, mode, onMode, view, onView,
  previewCollapsed, onShowPreview, categoryChips,
}: {
  query: string;
  onQuery: (q: string) => void;
  filter: MenuFilter;
  onFilter: (f: MenuFilter) => void;
  counts: Record<Exclude<MenuFilter, 'all'>, number>;
  saveIndicator: ReactNode;
  canUndo: boolean;
  onUndo: () => void;
  mode: 'edit' | 'service';
  onMode: (m: 'edit' | 'service') => void;
  view: StudioView;
  onView: (v: StudioView) => void;
  previewCollapsed: boolean;
  onShowPreview: () => void;
  categoryChips: ReactNode;
}) {
  const copy = useMenuCopy();
  const sentinel = useRef<HTMLDivElement | null>(null);
  const [stuck, setStuck] = useState(false);
  const [isMac, setIsMac] = useState(true);

  useEffect(() => {
    setIsMac(/Mac|iPhone|iPad/.test(navigator.platform || navigator.userAgent));
    const el = sentinel.current;
    if (!el || typeof IntersectionObserver === 'undefined') return;
    const io = new IntersectionObserver(([entry]) => setStuck(!entry.isIntersecting));
    io.observe(el);
    return () => io.disconnect();
  }, []);

  return (
    <>
      {/* ≥1024 */}
      <div ref={sentinel} className="!mt-0 hidden h-px lg:block" aria-hidden="true" />
      <div
        data-stuck={stuck}
        className="-mx-4 hidden bg-pn-canvas/95 px-4 backdrop-blur data-[stuck=true]:border-b data-[stuck=true]:border-pn-line sm:-mx-7 sm:px-7 lg:sticky lg:top-0 lg:z-20 lg:!mt-0 lg:block"
      >
        <div className="flex h-14 items-center gap-2">
          <SearchField id="menu-search" query={query} onQuery={onQuery} className="w-[260px] shrink-0 xl:w-[320px]" />
          <FilterMenu value={filter} onChange={onFilter} counts={counts} />
          <ModeSwitch value={mode} onChange={onMode} />
          <div className="ml-auto flex min-w-0 shrink-0 items-center gap-1">
            {saveIndicator}
            <button
              type="button"
              onClick={onUndo}
              disabled={!canUndo}
              aria-label={isMac ? copy.toolbar.undoTip : copy.toolbar.undoTipCtrl}
              title={isMac ? copy.toolbar.undoTip : copy.toolbar.undoTipCtrl}
              aria-keyshortcuts="Meta+Z Control+Z"
              className="pn-icon-btn disabled:opacity-30"
            >
              <Undo2 size={17} strokeWidth={1.9} aria-hidden="true" />
            </button>
            {previewCollapsed && (
              <button type="button" onClick={onShowPreview} aria-keyshortcuts={ariaKeysFor('togglePreview')} className="bz-btn shrink-0">
                <PanelRightOpen size={16} aria-hidden="true" />
                {copy.toolbar.showPreview}
              </button>
            )}
          </div>
        </div>
        <div className="flex h-14 items-center min-[1600px]:hidden">{categoryChips}</div>
      </div>

      {/* <1024 */}
      <div id="menu-view-anchor" className={view === 'edit' ? 'max-sm:hidden lg:hidden' : 'lg:hidden'}>
        <ViewSwitch value={view} onChange={onView} />
      </div>
    </>
  );
}
