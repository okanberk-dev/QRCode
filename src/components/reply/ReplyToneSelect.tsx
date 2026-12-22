'use client';

import { PulseSelect } from '@/components/ui';

export type ReplyToneValue = 'warm' | 'formal' | 'apologetic';

const OPTIONS: Record<'tr' | 'en', { value: ReplyToneValue; label: string }[]> = {
  tr: [
    { value: 'warm', label: 'Samimi ton' },
    { value: 'formal', label: 'Resmi ton' },
    { value: 'apologetic', label: 'Özür tonu' },
  ],
  en: [
    { value: 'warm', label: 'Warm tone' },
    { value: 'formal', label: 'Formal tone' },
    { value: 'apologetic', label: 'Apologetic tone' },
  ],
};

/** Tone picker of the Pulse AI draft (owner + admin reply cards). */
export function ReplyToneSelect({
  value,
  onChange,
  disabled = false,
  isTr,
}: {
  value: ReplyToneValue;
  onChange: (tone: ReplyToneValue) => void;
  disabled?: boolean;
  isTr: boolean;
}) {
  return (
    <PulseSelect
      value={value}
      onChange={(v) => onChange(v as ReplyToneValue)}
      options={OPTIONS[isTr ? 'tr' : 'en']}
      ariaLabel={isTr ? 'Pulse AI yanıt tonu' : 'Pulse AI reply tone'}
      disabled={disabled}
      className="w-full sm:w-[150px]"
    />
  );
}

export default ReplyToneSelect;
