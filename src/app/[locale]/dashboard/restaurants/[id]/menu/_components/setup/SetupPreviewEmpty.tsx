'use client';

import { useMenuCopy } from '../kit/useMenuCopy';

/**
 * Right column (≥1024) while the menu is still empty and the setup has
 * nothing to show yet (spec §10): where the customer's phone will appear.
 */
export function SetupPreviewEmpty() {
  const copy = useMenuCopy();
  return (
    <div className="flex min-h-[320px] flex-1 flex-col items-center justify-center px-6 py-10 text-center">
      <p className="max-w-[240px] text-[14px] leading-relaxed text-pn-muted">{copy.setup.previewEmpty}</p>
    </div>
  );
}
