'use client';

import { useState } from 'react';
import { clockText } from '@/lib/attendance';
import { readClock } from './setup-text';

/**
 * A time of day, always on the 24-hour clock. The browser's own time field
 * follows the language of the browser and shows "09:00 AM" to many people
 * who use the panel in Turkish. "8", "830", "8.30" and "08:30" all work;
 * the field writes it out when it is left.
 */
export function ClockField({
  value,
  onChange,
  label,
  invalid = false,
  placeholder = '09:00',
  wide = false,
  live = false,
}: {
  value: string;
  onChange: (value: string) => void;
  label: string;
  invalid?: boolean;
  placeholder?: string;
  /** Fills its box; otherwise just wide enough for the time. */
  wide?: boolean;
  /** Hand on every keystroke, for a form whose save button waits for a change. */
  live?: boolean;
}) {
  // What is being typed; null = show the stored value.
  const [typing, setTyping] = useState<string | null>(null);
  const settle = (text: string) => {
    const minutes = readClock(text);
    onChange(minutes === null ? text.trim() : clockText(minutes));
  };
  return (
    <input
      type="text"
      inputMode="numeric"
      autoComplete="off"
      maxLength={5}
      value={typing ?? value}
      placeholder={placeholder}
      aria-label={label}
      aria-invalid={invalid || undefined}
      onFocus={(event) => event.currentTarget.select()}
      onChange={(event) => {
        const text = event.target.value.replace(/[^\d:.]/g, '');
        setTyping(text);
        // Finished times count at once, half-typed ones when the field is left.
        if (/^\d{4}$|^\d{1,2}[:.]\d{2}$/.test(text)) settle(text);
        else if (live) onChange(text);
      }}
      onBlur={() => {
        if (typing !== null) settle(typing);
        setTyping(null);
      }}
      className={`bz-input !h-11 !min-h-0 !px-0 text-center tabular-nums ${wide ? '!w-full' : '!w-[66px] sm:!w-[74px]'} ${invalid ? '!border-pn-negative' : ''}`}
    />
  );
}
