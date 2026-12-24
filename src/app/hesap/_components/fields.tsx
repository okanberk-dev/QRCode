'use client';

// Fields shared by the sign-in forms (look: auth-ui, also on /auth/login) and
// the sheets of the account page (look: customer.css). `field` is the class
// of the input, so each place keeps its own look.
import { useState, type InputHTMLAttributes } from 'react';
import { ChevronDown, Eye, EyeOff } from 'lucide-react';
import type { AccountCopy } from '../account-copy';

/** A password that can be looked at while it is typed. */
export function PasswordInput({ c, field, ...input }: { c: AccountCopy; field: string } & Omit<InputHTMLAttributes<HTMLInputElement>, 'type' | 'className'>) {
  const [shown, setShown] = useState(false);
  return (
    <span className="relative block">
      <input {...input} type={shown ? 'text' : 'password'} className={`${field} !pr-14`} autoCapitalize="off" autoCorrect="off" spellCheck={false} maxLength={200} required />
      <button
        type="button"
        className="absolute right-1.5 top-1/2 grid h-11 w-11 -translate-y-1/2 place-items-center rounded-full"
        onClick={() => setShown(!shown)}
        aria-label={shown ? c.hidePassword : c.showPassword}
      >
        {shown ? <EyeOff size={19} aria-hidden="true" /> : <Eye size={19} aria-hidden="true" />}
      </button>
    </span>
  );
}

export interface BirthdayValue {
  day: string;
  month: string;
}

/** Day and month as the API wants them; null when nothing (or only one half) was filled in. */
export function readBirthday({ day, month }: BirthdayValue): { birthMonth: number; birthDay: number } | null {
  return day && month ? { birthMonth: Number(month), birthDay: Number(day) } : null;
}

export function BirthdayInput({ c, field, id, value, onChange }: { c: AccountCopy; field: string; id: string; value: BirthdayValue; onChange: (value: BirthdayValue) => void }) {
  return (
    <span className="flex gap-2">
      <input
        id={id}
        value={value.day}
        onChange={(e) => onChange({ ...value, day: e.target.value.replace(/\D/g, '').slice(0, 2) })}
        className={`${field} !w-24 text-center`}
        inputMode="numeric"
        placeholder={c.day}
        aria-label={c.day}
      />
      <span className="relative min-w-0 flex-1">
        <select value={value.month} onChange={(e) => onChange({ ...value, month: e.target.value })} className={`${field} cursor-pointer appearance-none !pr-10`} aria-label={c.month}>
          <option value="">{c.month}</option>
          {c.months.map((month, i) => (
            <option key={month} value={i + 1}>
              {month}
            </option>
          ))}
        </select>
        {/* iOS draws no chevron once `appearance` is off. */}
        <ChevronDown size={16} aria-hidden="true" className="pointer-events-none absolute right-4 top-1/2 -translate-y-1/2 text-[#6B6B6B]" />
      </span>
    </span>
  );
}
