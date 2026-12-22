import type { MouseEvent, ReactNode } from "react";
import { PanelBreadcrumb, type PageTrailItem } from "@/components/panel/pano/PanelBreadcrumb";

interface PageHeaderProps {
  eyebrow?: ReactNode;
  eyebrowColor?: string;
  /** Phase 8c+ §38.27 — eyebrow yanında lime pulse-dot ("canlı" indicator).
   *  Tasarım `.design-owner-2026/page-dashboard.jsx` "PANEL / GENEL BAKIŞ ●"
   *  paterni. */
  eyebrowPulse?: boolean;
  title: ReactNode;
  /** Status next to the title ("Aktif", "Bağlı"), outside the heading. */
  badge?: ReactNode;
  description?: ReactNode;
  /** Phase 8c+ §38.27 — title altında kompakt subtitle ("Restoran · Tarih ·
   *  Son güncelleme" gibi). description'dan farklı: subtitle inline meta,
   *  description daha uzun açıklama. İkisi birlikte verilebilir. */
  subtitle?: ReactNode;
  actions?: ReactNode;
  /** Extra classes on the h1 (e.g. `hidden sm:block` when a page shows its
   *  title inside a mobile hero card instead). */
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

export function PageHeader({
  eyebrow: _eyebrow,
  eyebrowColor: _eyebrowColor,
  eyebrowPulse: _eyebrowPulse,
  title,
  badge,
  description,
  subtitle,
  actions,
  titleClassName = "",
  trail,
  onTrailNavigate,
  crumb,
  className = "",
}: PageHeaderProps) {
  // Pano page header (docs/design/DASHBOARD_DESIGN.md §5.2): a medium title
  // with the actions on the right on the same baseline; nested pages also
  // get a breadcrumb to their parents. Eyebrows are not shown (the design has
  // no label above headings); the props stay for callers.
  const crumbText = crumb === false ? undefined : crumb ?? (typeof title === 'string' ? title : undefined);
  return (
    <div
      className={`mb-5 flex flex-col justify-between gap-4 md:flex-row md:items-end lg:mb-6 ${className}`}
    >
      <div className="min-w-0 flex-1">
        {trail && trail.length > 0 && (
          <PanelBreadcrumb trail={trail} current={crumbText} onNavigate={onTrailNavigate} />
        )}
        <div className="min-w-0">
          <div className={badge ? 'flex flex-wrap items-center gap-x-3 gap-y-2' : undefined}>
            <h1
              // min-w-0 + break-words: long single-word business names overflowed at 375px.
              className={`${PAGE_TITLE_CLASS} min-w-0 break-words ${titleClassName}`}
            >
              {title}
            </h1>
            {badge}
          </div>
          {subtitle && (
            <p className="mt-2 text-[14px] leading-[1.5] text-[#9A9A9A]">{subtitle}</p>
          )}
          {description && (
            <p className="mt-2 max-w-2xl text-[14px] leading-[1.55] text-[#737373]">{description}</p>
          )}
        </div>
      </div>
      {actions && (
        <div className="flex shrink-0 flex-wrap items-center gap-2">{actions}</div>
      )}
    </div>
  );
}

export default PageHeader;
