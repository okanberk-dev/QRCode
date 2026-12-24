'use client';

import type { ReactNode } from 'react';
import Link from 'next/link';
import { PanelRightClose, X } from 'lucide-react';
import { useMenuCopy } from '../kit/useMenuCopy';
import { ariaKeysFor } from '../menu-keys';

/**
 * The right column from 1024 px (spec §7.9, G5): "Müşterinin gördüğü" preview,
 * or — while an item is open — `[Önizleme | Ürün]` tabs, so the outline stays
 * visible and clickable next to the item form (the column keeps its width). The item form stays mounted
 * (hidden) on the preview tab so nothing typed is lost; the preview is
 * unmounted on the item tab (one preview at a time).
 *
 * Sticky under the toolbar: 1024–1599 two rows (top 128 = 112 + 16); ≥1600 one
 * row, the category rail holds the chips (top 72 = 56 + 16). Without the
 * toolbar (design mode, setup) it sticks to the top of the page column
 * (`stickyTop="page"`) and cannot be collapsed (no `onCollapse`).
 */
export function RightPanel({
  itemOpen, itemTitle, tab, onTab, onCloseItem, onCollapse, preview, item, published, openLink, stickyTop = 'toolbar',
}: {
  itemOpen: boolean;
  itemTitle: string | null;
  tab: 'preview' | 'item';
  onTab: (tab: 'preview' | 'item') => void;
  onCloseItem: () => void;
  onCollapse?: () => void;
  stickyTop?: 'toolbar' | 'page';
  preview: ReactNode;
  item: ReactNode;
  published: boolean;
  openLink: { href: string; external: boolean };
}) {
  const copy = useMenuCopy();
  return (
    <>
      {/* Positioned against the page wrapper (not the top of the page), so `.bz-skip-link`'s
          top: -40px would leave it on screen: hidden until it has focus. */}
      <a href="#menu-items-pane" className="bz-skip-link pointer-events-none opacity-0 focus:pointer-events-auto focus:opacity-100">
        {copy.preview.skip}
      </a>
      <aside
        aria-labelledby="right-panel-title"
        className={`bz-card sticky hidden flex-col self-start overflow-hidden p-0 lg:flex ${
          stickyTop === 'page'
            ? 'top-[16px] max-h-[calc(100dvh-118px)]'
            : 'top-[128px] max-h-[calc(100dvh-230px)] min-[1600px]:top-[72px] min-[1600px]:max-h-[calc(100dvh-174px)]'
        }`}
      >
        <div className="flex h-12 shrink-0 items-center gap-2 border-b border-pn-line pl-4 pr-2">
          {itemOpen ? (
            <>
              <h2 id="right-panel-title" className="sr-only">
                {copy.preview.title}
              </h2>
              <div role="tablist" aria-label={copy.view.label} className="pn-seg">
                {(['preview', 'item'] as const).map((t) => (
                  <button
                    key={t}
                    type="button"
                    role="tab"
                    aria-selected={tab === t}
                    onClick={() => onTab(t)}
                    className="pn-seg-item !h-8"
                  >
                    {t === 'preview' ? copy.preview.tabPreview : copy.preview.tabItem}
                    {t === 'item' && itemTitle && <span className="sr-only">: {itemTitle}</span>}
                  </button>
                ))}
              </div>
              <span className="flex-1" />
              <button type="button" onClick={onCloseItem} aria-label={copy.preview.closeItem} className="pn-quiet-btn pointer-fine:!h-9 pointer-fine:!w-9">
                <X size={17} strokeWidth={1.9} aria-hidden="true" />
              </button>
            </>
          ) : (
            <>
              <h2 id="right-panel-title" className="min-w-0 flex-1 truncate">
                <span className="font-body text-[14px] font-medium tracking-normal text-pn-ink">{copy.preview.title}</span>
              </h2>
              {openLink.external ? (
                <a href={openLink.href} target="_blank" rel="noopener noreferrer" aria-label={copy.preview.openLiveAria} className="inline-flex min-h-9 shrink-0 items-center px-1 text-[13px] text-pn-ink underline underline-offset-4">
                  {copy.preview.openLive}
                </a>
              ) : (
                <Link href={openLink.href} aria-label={copy.preview.fullScreenAria} className="inline-flex min-h-9 shrink-0 items-center px-1 text-[13px] text-pn-ink underline underline-offset-4">
                  {copy.preview.fullScreen}
                </Link>
              )}
              {onCollapse && (
                <button type="button" onClick={onCollapse} aria-label={copy.preview.collapse} title={copy.preview.collapse} aria-keyshortcuts={ariaKeysFor('togglePreview')} className="pn-quiet-btn pointer-fine:!h-9 pointer-fine:!w-9">
                  <PanelRightClose size={17} strokeWidth={1.8} aria-hidden="true" />
                </button>
              )}
            </>
          )}
        </div>
        <div className="flex min-h-0 flex-1 flex-col">
          {(!itemOpen || tab === 'preview') && preview}
          {itemOpen && (
            <div className="flex min-h-0 flex-1 flex-col" hidden={tab !== 'item'}>
              {item}
            </div>
          )}
        </div>
        <span className="sr-only">{published ? copy.save.live : copy.save.draft}</span>
      </aside>
    </>
  );
}
