import type { ReactNode } from 'react';
import type { MenuRenderContext } from '../../shared/types';
import { wordmarkClass } from './MaviBits';

/**
 * Address / contact / hours, the "Powered by Buaze" line, and the business
 * name once more as a giant wordmark on the bottom edge (cut by the page
 * like a printed menu's foot).
 */
export default function MaviFooter({ ctx }: { ctx: MenuRenderContext }) {
  const { restaurant, copy } = ctx;
  const address = restaurant.address?.trim() || null;
  const phone = restaurant.phone?.trim() || null;
  const hours = restaurant.workingHours?.trim() || null;
  const blocks = [
    address && { label: copy.address, body: <p className="[overflow-wrap:anywhere]">{address}</p> },
    phone && {
      label: copy.contact,
      body: (
        <a href={`tel:${phone.replace(/[^\d+]/g, '')}`} className="underline-offset-4 hover:underline focus-visible:outline-2 focus-visible:outline-(--m-focus)">
          {phone}
        </a>
      ),
    },
    hours && { label: copy.hours, body: <p className="whitespace-pre-line">{hours}</p> },
  ].filter(Boolean) as { label: string; body: ReactNode }[];

  return (
    <footer className="mt-24 text-(--m-ink)">
      {blocks.length > 0 && (
        <div className="grid gap-6 px-5 text-[14px] leading-5 @xl/menu:grid-cols-3 @3xl/menu:px-8">
          {blocks.map((b) => (
            <div key={b.label}>
              <p className="mv-label">{b.label}</p>
              <div className="mt-1.5">{b.body}</div>
            </div>
          ))}
        </div>
      )}
      <p className="mt-10 px-5 text-[12px] leading-4 tracking-[0.04em] text-(--m-muted) @3xl/menu:px-8">{copy.footer}</p>
      <div aria-hidden className="mt-4 overflow-hidden px-3 pb-[max(4px,env(safe-area-inset-bottom))] @3xl/menu:px-6">
        <p className={`mv-word mv-case translate-y-[16%] text-right leading-[0.82] [text-wrap:balance] ${wordmarkClass(restaurant.name, 'footer')}`}>
          {restaurant.name}
        </p>
      </div>
    </footer>
  );
}
