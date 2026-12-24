"use client";

import { createContext, useContext, useEffect, useRef, type ReactNode } from "react";
import { useSearchParams } from "next/navigation";
import { ChevronLeft } from "lucide-react";
import { Tabs, type TabItem } from "@/components/ui";

export interface SettingsTab {
  id: string;
  label: string;
  count?: number | string;
  badge?: ReactNode;
  /** A few words on the phone list, where there is room for them ("2 bilgi eksik"). */
  note?: string;
  disabled?: boolean;
}

interface SettingsLayoutProps {
  tabs: SettingsTab[];
  active: string;
  onChange: (id: string) => void;
  /** Sticky offset for the vertical tab nav (defaults to top-20). */
  stickyTopClass?: string;
  /** Page header rendered above the 2-column grid. */
  header?: ReactNode;
  /** Name of the page, on the phone's way back from a section to the list. */
  backLabel: string;
  children: ReactNode;
  ariaLabel?: string;
}

/** Phones: is a section open (or the list of sections)? */
const PhoneSectionContext = createContext(true);
export const usePhoneSectionOpen = () => useContext(PhoneSectionContext);

/**
 * Settings hub: section list on the left with one section beside it (lg), a
 * tab strip (md), and on phones first the list of sections, then the one that
 * was tapped, with the way back on top.
 *
 * On phones the address says which of the two is on screen: without
 * `?section=` the list, with it the section. Opening one adds a history entry,
 * so the back gesture returns to the list; a deep link opens its section. The
 * switch is pure CSS and the element tree is the same at every width, so the
 * server render hydrates without remounting the sections, and a half-filled
 * form is still there after a look at the list.
 */
export function SettingsLayout({
  tabs,
  active,
  onChange,
  stickyTopClass = "lg:top-20",
  header,
  backLabel,
  children,
  ariaLabel,
}: SettingsLayoutProps) {
  const open = useSearchParams().get("section") !== null;
  const pushed = useRef(false);
  const list = useRef<HTMLUListElement>(null);
  const tabItems: TabItem[] = tabs.map((t) => ({
    id: t.id,
    label: t.label,
    count: t.count,
    badge: t.badge,
    disabled: t.disabled,
  }));

  const openSection = (id: string) => {
    const url = new URL(window.location.href);
    url.searchParams.set("section", id);
    pushed.current = true;
    window.history.pushState(null, "", url.toString());
    onChange(id);
    window.scrollTo(0, 0);
  };

  const backToList = () => {
    if (pushed.current) {
      window.history.back();
      return;
    }
    const url = new URL(window.location.href);
    url.searchParams.delete("section");
    window.history.replaceState(null, "", url.toString());
  };

  // Back on the list: focus the row that was open, for keyboards and readers.
  const wasOpen = useRef(open);
  const lastActive = useRef(active);
  useEffect(() => {
    if (open) lastActive.current = active;
  }, [open, active]);
  useEffect(() => {
    if (wasOpen.current && !open) {
      pushed.current = false;
      list.current?.querySelector<HTMLElement>(`[data-section="${lastActive.current}"]`)?.focus({ preventScroll: true });
    }
    wasOpen.current = open;
  }, [open]);

  return (
    <PhoneSectionContext.Provider value={open}>
      <div className="mx-auto w-full max-w-[1280px] px-4 py-6 sm:px-7 lg:pb-8 lg:pt-4">
        {header && <div className={open ? "max-md:hidden" : ""}>{header}</div>}

        {/* Phones, a section is open: the way back. */}
        <button
          type="button"
          onClick={backToList}
          className={`-ml-1.5 mb-1 inline-flex min-h-[44px] items-center gap-1 rounded-full pr-3 text-[14px] text-pn-muted outline-none focus-visible:ring-2 focus-visible:ring-pn-accent md:hidden ${open ? "" : "max-md:hidden"}`}
        >
          <ChevronLeft size={18} aria-hidden="true" />
          {backLabel}
        </button>

        {/* Phones, nothing open: the list. */}
        <nav aria-label={ariaLabel} className={`md:hidden ${open ? "max-md:hidden" : ""}`}>
          <ul ref={list} className="bz-card pn-list px-5 py-2">
            {tabs.map((tab) => (
              <li key={tab.id}>
                <button
                  type="button"
                  data-section={tab.id}
                  disabled={tab.disabled}
                  onClick={() => openSection(tab.id)}
                  className="pn-list-row !min-h-[56px] w-[calc(100%+24px)] justify-between !py-2 text-left text-[15px] font-medium"
                >
                  {tab.label}
                  {tab.note && <span className="text-[13px] font-normal text-pn-muted">{tab.note}</span>}
                </button>
              </li>
            ))}
          </ul>
        </nav>

        <div className="grid grid-cols-1 gap-6 lg:grid-cols-[212px_minmax(0,1fr)] lg:gap-8">
          {/* Sticky lives on the aside itself: it is a `self-start` grid item
              exactly as tall as its content, so a sticky child inside it had no
              room to stick. md: pinned under the 64px mobile topbar. */}
          <aside className={`hidden self-start md:sticky md:top-16 md:z-20 md:block lg:z-auto ${stickyTopClass}`}>
            <div className="bz-card hidden p-2 lg:block">
              <Tabs items={tabItems} active={active} onChange={onChange} variant="vertical" ariaLabel={ariaLabel} />
            </div>
            {/* Negative margins mirror the page gutter so the strip runs edge to edge. */}
            <div className="no-scrollbar -mx-4 overflow-x-auto px-4 sm:-mx-7 sm:px-7 md:bg-pn-canvas md:py-2 lg:hidden">
              <Tabs items={tabItems} active={active} onChange={onChange} variant="horizontal" ariaLabel={ariaLabel} />
            </div>
          </aside>

          {/* A plain <div>: the dashboard shell already owns the page <main>. */}
          <div className={`min-w-0 max-w-[860px] ${open ? "" : "max-md:hidden"}`} role="region" aria-label={ariaLabel}>
            {children}
          </div>
        </div>
      </div>
    </PhoneSectionContext.Provider>
  );
}

export default SettingsLayout;
