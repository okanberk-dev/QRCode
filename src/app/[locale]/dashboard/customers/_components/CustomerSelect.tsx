'use client';

import { useState, type ReactNode } from 'react';

/**
 * Frame of the customer list: how many there are and, on a phone, "Seç", which
 * brings out the tick boxes. Wide screens always show them. The rows come from
 * the server as children; the boxes are read by CustomersBulkBar.
 */
export function CustomerSelect({
  isTr,
  countLabel,
  selectAll,
  children,
}: {
  isTr: boolean;
  countLabel: string;
  selectAll: ReactNode;
  children: ReactNode;
}) {
  const [selecting, setSelecting] = useState(false);
  const toggle = () => {
    // A real click, so the selection bar hears that the ticks are gone.
    if (selecting) {
      document
        .querySelectorAll<HTMLInputElement>('input[data-customer-key]:checked')
        .forEach((box) => box.click());
    }
    setSelecting(!selecting);
  };
  return (
    <section
      id="customer-list"
      data-selecting={selecting}
      className="group/customers bz-card @container/list overflow-hidden p-0 transition-opacity peer-aria-busy/bar:opacity-50"
      aria-label={isTr ? 'Müşteri listesi' : 'Customer list'}
    >
      <div className="flex min-h-[52px] items-center justify-between gap-3 px-5 sm:px-6">
        {selectAll}
        <span className="text-[14px] text-pn-muted group-data-[selecting=true]/customers:hidden @3xl/list:!inline">{countLabel}</span>
        <button
          type="button"
          onClick={toggle}
          aria-pressed={selecting}
          className="-mr-2 min-h-11 min-w-11 px-2 text-[14px] text-pn-ink underline underline-offset-4 @3xl/list:hidden"
        >
          {selecting ? (isTr ? 'Vazgeç' : 'Cancel') : isTr ? 'Seç' : 'Select'}
        </button>
      </div>
      {children}
    </section>
  );
}
