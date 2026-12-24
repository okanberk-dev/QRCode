'use client';

import { useId, useState } from 'react';
import { Eye, EyeOff } from 'lucide-react';

/** One password field: it can be shown, pasted into and filled by the phone. */
export default function PasswordField({
  name,
  label,
  hint,
  value,
  onChange,
  fresh = false,
  words,
  autoFocus = false,
}: {
  /** Only in a form that posts: a field with a name in any other form ends up in the address. */
  name?: string;
  label: string;
  hint?: string;
  value: string;
  onChange: (value: string) => void;
  /** A password that is being chosen, not one that is known. */
  fresh?: boolean;
  words: { show: string; hide: string };
  autoFocus?: boolean;
}) {
  const id = useId();
  const [shown, setShown] = useState(false);
  return (
    <div>
      <label htmlFor={id} className="mb-1.5 block text-[14px] font-medium">
        {label}
      </label>
      <div className="relative">
        <input
          id={id}
          name={name}
          type={shown ? 'text' : 'password'}
          className="sp-field !pr-14"
          autoComplete={fresh ? 'new-password' : 'current-password'}
          autoCapitalize="none"
          autoCorrect="off"
          spellCheck={false}
          maxLength={200}
          value={value}
          onChange={(event) => onChange(event.target.value)}
          aria-describedby={hint ? `${id}-hint` : undefined}
          autoFocus={autoFocus}
        />
        <button type="button" className="absolute right-1.5 top-1/2 grid h-11 w-11 -translate-y-1/2 place-items-center rounded-full" onClick={() => setShown(!shown)} aria-label={shown ? words.hide : words.show}>
          {shown ? <EyeOff size={19} aria-hidden="true" /> : <Eye size={19} aria-hidden="true" />}
        </button>
      </div>
      {hint && (
        <p id={`${id}-hint`} className="mt-1.5 text-[13px] leading-[1.45] text-[var(--ms-muted)]">
          {hint}
        </p>
      )}
    </div>
  );
}
