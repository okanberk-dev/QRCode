'use client';

import { useEffect, useState, type ReactNode } from 'react';
import { useRouter } from 'next/navigation';
import { PageHeader, type HeaderMoreItem } from '@/components/ui';
import type { MenuReadiness } from '@/lib/menu-readiness';
import { useMenuCopy } from '../kit/useMenuCopy';
import { afterMenuCloses } from '../menu-ui';

export type MenuLockReason = 'locked' | 'viewer' | null;

/** Focus goes back to "Görünüm" when the design panel closes, or to "…" where it lives on phones. */
export function focusDesignOpener(): void {
  const button =
    document.getElementById('menu-design-toggle') ??
    document.querySelector<HTMLElement>('#menu-studio-header button[aria-haspopup="menu"]');
  button?.focus({ preventScroll: true });
}

/** Openings of the live menu today, from the menu report (null: not known, nothing is said). */
function useOpenedToday(restaurantId: string, active: boolean): number | null {
  const [opened, setOpened] = useState<number | null>(null);
  useEffect(() => {
    if (!active) return;
    const controller = new AbortController();
    fetch(`/api/restaurants/${restaurantId}/analytics/menu?range=7d`, { signal: controller.signal })
      .then((r) => (r.ok ? r.json() : null))
      .then((body: { trend?: { menuViews?: number }[] } | null) => {
        const today = body?.trend?.at(-1)?.menuViews;
        if (typeof today === 'number') setOpened(today);
      })
      .catch(() => undefined);
    return () => controller.abort();
  }, [restaurantId, active]);
  return active ? opened : null;
}

/**
 * Head of the studio: the title, whether customers can see the menu (one
 * line), and one black button for the next step: "Yayına al" while the menu
 * is ready but not live, "Ürün ekle" otherwise. Görünüm and Paylaş stand beside it on a wide
 * screen; everything else (and those two on phones) is behind "…".
 */
export function StudioHeader({
  restaurantId, readiness, published, lockReason, wide, onView, canDesign, canShare, canEdit, designActive, publishBusy,
  onOpenDesign, onOpenShare, onPublish, onUnpublish, onAddItem, analyticsHref, fullPreview, organise, onShortcuts,
  designDisabledReason, titleOnly = false,
}: {
  restaurantId: string;
  readiness: MenuReadiness;
  published: boolean;
  lockReason: MenuLockReason;
  /** ≥1024: room for Görünüm and Paylaş as buttons. */
  wide: boolean;
  /** Below 1024: "Önizle" and "Servis görünümü" (missing on an empty menu). */
  onView?: (view: 'preview' | 'service') => void;
  canDesign: boolean;
  canShare: boolean;
  canEdit: boolean;
  designActive: boolean;
  publishBusy: boolean;
  onOpenDesign: () => void;
  onOpenShare: () => void;
  onPublish: () => void;
  onUnpublish: () => void;
  onAddItem: () => void;
  analyticsHref: string;
  fullPreview: { href: string; external: boolean };
  /** Missing on an empty menu. */
  organise?: {
    onAddCategory: () => void;
    onPhotoImport: () => void;
    onPasteList: () => void;
    onSortCategories: () => void;
    /** Touch only: rows are dragged with a mouse. */
    onSortItems?: () => void;
    onSelect: () => void;
    allCollapsed: boolean;
    onCollapseAll: (collapsed: boolean) => void;
  };
  onShortcuts?: () => void;
  designDisabledReason?: string | null;
  /** Setting up an empty menu: nothing to design, share or organise yet, so the title stands alone. */
  titleOnly?: boolean;
}) {
  const copy = useMenuCopy();
  const router = useRouter();
  const live = published && lockReason !== 'locked';
  const openedToday = useOpenedToday(restaurantId, live && readiness.publishableItems > 0);
  if (titleOnly) return <PageHeader title={copy.header.title} />;

  const publishNext = canEdit && !published && readiness.canPublish;
  const items = copy.fmt.itemCount(readiness.items);
  let state: ReactNode;
  if (lockReason === 'locked') state = `${copy.status.locked}.`;
  else {
    state = (
      <>
        <span className={live ? 'text-pn-positive' : 'text-pn-ink'}>{live ? copy.status.live : copy.status.draft}</span>, {items}.{' '}
        {lockReason === 'viewer' ? (
          copy.status.viewer
        ) : live && readiness.publishableItems === 0 ? (
          <span className="text-pn-warn">{copy.status.liveEmpty}</span>
        ) : !live && !readiness.canPublish ? (
          copy.status.publishNeedsItem
        ) : (
          openedToday !== null && copy.fmt.openedToday(openedToday)
        )}
      </>
    );
  }

  const openFullPreview = () => {
    if (fullPreview.external) window.open(fullPreview.href, '_blank', 'noopener,noreferrer');
    else router.push(fullPreview.href);
  };
  const organiseOff = !canEdit;
  // Panels and dialogs open after the menu has given the focus back.
  const later = (fn: () => void) => () => afterMenuCloses(fn);
  const more: HeaderMoreItem[] = [
    ...(publishNext ? [{ id: 'add', label: copy.header.addItem, onSelect: later(onAddItem) }] : []),
    ...(wide
      ? []
      : [
          ...(onView
            ? [
                { id: 'preview', label: copy.view.preview, onSelect: later(() => onView('preview')) },
                { id: 'service', label: copy.view.serviceView, onSelect: later(() => onView('service')) },
              ]
            : []),
          { id: 'share', label: copy.header.share, onSelect: later(onOpenShare), disabled: !canShare },
          { id: 'design', label: copy.header.design, onSelect: later(onOpenDesign), disabled: !canDesign },
        ]),
    { id: 'analytics', label: copy.header.analytics, href: analyticsHref },
    { id: 'open', label: fullPreview.external ? copy.preview.openLive : copy.header.fullPreview, onSelect: openFullPreview },
    ...(organise
      ? [
          { id: 'category', label: copy.header.addCategory, onSelect: later(organise.onAddCategory), disabled: organiseOff },
          { id: 'photo', label: copy.photoImport.addFromPhoto, onSelect: later(organise.onPhotoImport), disabled: organiseOff },
          { id: 'paste', label: copy.header.pasteList, onSelect: later(organise.onPasteList), disabled: organiseOff },
          { id: 'sort', label: copy.header.sortCategories, onSelect: later(organise.onSortCategories), disabled: organiseOff },
          ...(organise.onSortItems
            ? [{ id: 'sort-items', label: copy.header.sortItems, onSelect: later(organise.onSortItems), disabled: organiseOff }]
            : []),
          { id: 'select', label: copy.header.selectItems, onSelect: later(organise.onSelect), disabled: organiseOff },
          {
            id: 'collapse',
            label: organise.allCollapsed ? copy.header.expandAll : copy.header.collapseAll,
            onSelect: () => organise.onCollapseAll(!organise.allCollapsed),
          },
        ]
      : []),
    ...(onShortcuts ? [{ id: 'shortcuts', label: copy.header.shortcuts, onSelect: later(onShortcuts) }] : []),
    ...(published && canEdit
      ? [{ id: 'unpublish', label: copy.status.unpublish, onSelect: later(onUnpublish), busy: publishBusy, danger: true }]
      : []),
  ];

  return (
    <div id="menu-studio-header">
      <PageHeader
        className="!mb-0"
        title={copy.header.title}
        subtitle={state}
        more={more}
        moreLabel={copy.header.moreActions}
        actions={
          <>
            {wide && (
              <>
                <button
                  id="menu-design-toggle"
                  type="button"
                  aria-pressed={designActive}
                  aria-disabled={!canDesign || undefined}
                  aria-describedby={!canDesign && designDisabledReason ? 'menu-design-reason' : undefined}
                  title={!canDesign ? (designDisabledReason ?? undefined) : undefined}
                  onClick={() => canDesign && onOpenDesign()}
                  className={`bz-btn ${canDesign ? '' : 'cursor-not-allowed opacity-50'}`}
                >
                  {copy.header.design}
                </button>
                {!canDesign && designDisabledReason && (
                  <span id="menu-design-reason" className="sr-only">
                    {designDisabledReason}
                  </span>
                )}
                <button
                  type="button"
                  disabled={!canShare}
                  onClick={onOpenShare}
                  title={!canShare ? copy.header.shareLockedReason : undefined}
                  className="bz-btn"
                >
                  {copy.header.share}
                </button>
              </>
            )}
            {publishNext ? (
              <button
                type="button"
                onClick={onPublish}
                disabled={publishBusy}
                aria-busy={publishBusy || undefined}
                className="bz-btn-primary"
              >
                {copy.status.publish}
              </button>
            ) : (
              canEdit && (
                <button type="button" onClick={onAddItem} className="bz-btn-primary">
                  {copy.header.addItem}
                </button>
              )
            )}
          </>
        }
      />
    </div>
  );
}
