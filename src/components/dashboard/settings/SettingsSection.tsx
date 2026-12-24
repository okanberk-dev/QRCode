"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";
import { usePhoneSectionOpen } from "./SettingsLayout";
import { useCompactSettingsNav } from "./useCompactSettingsNav";

interface SettingsSectionProps {
  /** Anchor id used for `?section=` deep-links. */
  id: string;
  /** Whether this section is the active one. */
  active: boolean;
  title: string;
  description?: ReactNode;
  children: ReactNode;
  /** Optional right-aligned actions in section header (e.g. status badge). */
  actions?: ReactNode;
  /**
   * Keep the content mounted after it was first shown (default true).
   * Form sections need this: unmounting on tab switch silently threw away
   * unsaved edits. Read-only list sections (team, billing, activity…) can
   * pass `false` so they refetch fresh data every time they are reopened.
   */
  keepMounted?: boolean;
}

/**
 * One section of a `<SettingsLayout>`. Inactive ones are hidden with CSS, not
 * unmounted, so a half-filled form survives a switch. Content is mounted the
 * first time the section is shown, so opening the hub does not fire every
 * section's fetch at once.
 */
export function SettingsSection({
  id,
  active,
  title,
  description,
  children,
  actions,
  keepMounted = true,
}: SettingsSectionProps) {
  const compact = useCompactSettingsNav();
  const phoneOpen = usePhoneSectionOpen();
  const showing = active && (!compact || phoneOpen);
  const [everShown, setEverShown] = useState(showing);
  if (showing && !everShown) setEverShown(true);
  const mounted = keepMounted ? everShown : showing;

  const titleId = `section-${id}-title`;
  const heading = useRef<HTMLHeadingElement>(null);

  // Phones: opening a section is a new screen, so its title gets the focus.
  const before = useRef(showing);
  useEffect(() => {
    if (compact && showing && !before.current) heading.current?.focus({ preventScroll: true });
    before.current = showing;
  }, [compact, showing]);

  return (
    <section id={`section-${id}`} aria-labelledby={titleId} className={active ? "" : "hidden"}>
      <header className="mb-4 flex items-start justify-between gap-4">
        <div className="min-w-0">
          <h2
            ref={heading}
            id={titleId}
            tabIndex={-1}
            className="text-[26px] font-medium leading-[1.2] tracking-[-0.02em] text-pn-ink outline-none md:text-[22px]"
          >
            {title}
          </h2>
          {description && <p className="mt-1 max-w-[62ch] text-[14px] leading-[1.5] text-pn-muted max-sm:hidden">{description}</p>}
        </div>
        {actions && <div className="shrink-0">{actions}</div>}
      </header>
      <div className="space-y-3">{mounted ? children : null}</div>
    </section>
  );
}

export default SettingsSection;
