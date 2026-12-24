import type { MouseEvent, ReactNode } from "react";
import { PanelBreadcrumb, type PageTrailItem } from "@/components/panel/pano/PanelBreadcrumb";
import { HeaderMore, type HeaderMoreItem } from "./HeaderMore";

interface PageHeaderProps {
  eyebrow?: ReactNode;
  eyebrowColor?: string;
  eyebrowPulse?: boolean;
  title: ReactNode;
  /** Status next to the title ("Aktif", "Bağlı"), outside the heading. */
  badge?: ReactNode;
  /** What the page is for. Left out on phones: somebody who opens it there
   *  knows, and the first row of content matters more. */
  description?: ReactNode;
  /** The state of things in one line ("Bugün 4 puan geldi."), on every screen. */
  subtitle?: ReactNode;
  /** The one main action of the page. */
  actions?: ReactNode;
  /** Secondary jobs (download, print, archive): quiet buttons beside the main
   *  one from `md` up, one "…" button next to the title on phones. */
  more?: HeaderMoreItem[];
  moreLabel?: string;
  /** Extra classes on the h1. */
  titleClassName?: string;
  /** Parent pages of a nested page, outermost first ("Anketler" → its list).
   *  Shows the breadcrumb over the title; pages the menu links to directly
   *  leave it out. Replaces separate "← … dön" links. */
  trail?: PageTrailItem[];
  /** Runs before a breadcrumb link navigates (unsaved-changes guard). */
  onTrailNavigate?: (event: MouseEvent<HTMLAnchorElement>) => void;
  /** Last breadcrumb step. Defaults to `title` when it is plain text; pass
   *  a string when the title is not (or reads differently). */
  crumb?: string | false;
  className?: string;
}

/** The one page-title size of the panel; also for pages that draw their own h1. */
export const PAGE_TITLE_CLASS =
  'text-[26px] font-medium leading-[1.2] tracking-[-0.02em] text-pn-ink sm:text-[28px] lg:text-[30px]';

/**
 * Head of a panel page (docs/design/DASHBOARD_DESIGN.md §5.2): the title and,
 * on the same line, the one main action. A long title or a wide button moves
 * the action under it by itself. Nested pages get a breadcrumb to their
 * parents. Eyebrows are not shown (the design has no label above headings); the
 * props stay for callers.
 */
export function PageHeader({
  eyebrow: _eyebrow,
  eyebrowColor: _eyebrowColor,
  eyebrowPulse: _eyebrowPulse,
  title,
  badge,
  description,
  subtitle,
  actions,
  more,
  moreLabel,
  titleClassName = "",
  trail,
  onTrailNavigate,
  crumb,
  className = "",
}: PageHeaderProps) {
  const crumbText = crumb === false ? undefined : crumb ?? (typeof title === 'string' ? title : undefined);
  const hasMore = !!more && more.length > 0;
  return (
    <div className={`mb-4 lg:mb-6 ${className}`}>
      {trail && trail.length > 0 && <PanelBreadcrumb trail={trail} current={crumbText} onNavigate={onTrailNavigate} />}
      <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-3">
        <div className="flex min-w-0 flex-1 basis-[150px] flex-wrap items-center gap-x-3 gap-y-2">
          <h1
            // min-w-0 + break-words: long single-word business names overflowed at 375px.
            className={`${PAGE_TITLE_CLASS} min-w-0 break-words ${titleClassName}`}
          >
            {title}
          </h1>
          {badge}
        </div>
        {(actions || hasMore) && (
          <div className="flex max-w-full shrink-0 flex-wrap items-center gap-2">
            {hasMore && <HeaderMore items={more} label={moreLabel} />}
            {actions}
          </div>
        )}
      </div>
      {subtitle && <p className="mt-1.5 text-[14px] leading-[1.5] text-pn-muted">{subtitle}</p>}
      {description && (
        <p className="mt-1.5 max-w-[68ch] text-[14px] leading-[1.55] text-pn-muted max-sm:hidden">{description}</p>
      )}
    </div>
  );
}

export type { HeaderMoreItem };
export default PageHeader;
