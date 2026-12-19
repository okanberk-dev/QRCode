'use client';

import { ArrowRight, Info } from 'lucide-react';
import type { ResolvedMenuDesign } from '@/lib/menu-design';
import { useMenuCopy } from '../kit/useMenuCopy';

/**
 * Tells the owner when the menu uses a different shade of their colour: shown
 * when the design adjusted it to stay readable. A two-dot pair shows "your
 * pick → on the menu". Nothing is changed on the owner's colour itself.
 */
export function ContrastNote({ resolved }: { resolved: ResolvedMenuDesign }) {
  const copy = useMenuCopy();
  if (!resolved.accentAdjusted) return null;
  const picked = resolved.accent;
  const used = resolved.accentText !== picked ? resolved.accentText : resolved.themeColor;

  const dot = (hex: string) => (
    <span className="inline-block h-3.5 w-3.5 shrink-0 rounded-full ring-1 ring-black/10" style={{ backgroundColor: hex }} aria-hidden="true" />
  );

  return (
    <div role="note" className="flex gap-2.5 rounded-[20px] border border-pn-line-strong bg-pn-canvas p-3">
      <Info size={15} strokeWidth={2} className="mt-0.5 shrink-0 text-[#525252]" aria-hidden="true" />
      <div className="min-w-0 space-y-2">
        <p className="text-[13px] leading-relaxed text-[#404040]">{copy.design.contrastText}</p>
        <p className="flex flex-wrap items-center gap-x-2 gap-y-1 text-[12px] text-[#525252]">
          <span className="inline-flex items-center gap-1.5">
            {dot(picked)}
            {copy.design.contrastPicked}
            <span className="font-mono text-[12px] text-[#737373]">{picked}</span>
          </span>
          <ArrowRight size={12} strokeWidth={2} className="text-[#A3A3A3]" aria-hidden="true" />
          <span className="inline-flex items-center gap-1.5">
            {dot(used)}
            {copy.design.contrastUsed}
            <span className="font-mono text-[12px] text-[#737373]">{used}</span>
          </span>
        </p>
      </div>
    </div>
  );
}
