'use client';

import { useRef, useState, type ReactElement } from 'react';
import * as Tooltip from '@radix-ui/react-tooltip';

/**
 * The name of a button in the folded menu: beside it under the mouse and on
 * keyboard focus, gone with Esc. Drawn in the body, because the icon list
 * scrolls and cuts off anything that leaves its 76 px. Says nothing while the
 * menu is open: the name is written there.
 */
export function RailTip({ label, children }: { label: string; children: ReactElement }) {
  const trigger = useRef<HTMLButtonElement>(null);
  const [open, setOpen] = useState(false);

  const change = (next: boolean) => {
    const el = trigger.current;
    // Focus that comes back after a mouse click (a menu closing) is not a question.
    const asked = el?.matches(':hover, :focus-visible') && el.getAttribute('aria-expanded') !== 'true';
    const menu = el?.closest<HTMLElement>('.pn-side');
    setOpen(next && Boolean(asked) && Boolean(menu && menu.offsetWidth < 120));
  };

  return (
    <Tooltip.Provider delayDuration={120} skipDelayDuration={300}>
      <Tooltip.Root open={open} onOpenChange={change} disableHoverableContent>
        <Tooltip.Trigger asChild ref={trigger}>
          {children}
        </Tooltip.Trigger>
        <Tooltip.Portal>
          <Tooltip.Content side="right" sideOffset={12} collisionPadding={8} className="pn-tip">
            {label}
          </Tooltip.Content>
        </Tooltip.Portal>
      </Tooltip.Root>
    </Tooltip.Provider>
  );
}

export default RailTip;
