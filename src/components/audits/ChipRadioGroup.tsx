'use client';

// Denetim Merkezi — çip biçiminde radyo grubu (hızlı eklemede cevap türü).
// Yerel `<input type="radio">` görsel olarak gizli ama odaklanabilir → ok
// tuşları, grup semantiği ve ekran okuyucu ücretsiz.

export default function ChipRadioGroup<T extends string>({
  name,
  label,
  labelledBy,
  value,
  options,
  onChange,
  disabled = false,
}: {
  /** Aynı gruptaki radyoların ortak `name`'i (sayfada benzersiz olmalı). */
  name: string;
  /** Görünür başlık yoksa erişilebilir ad. */
  label?: string;
  /** Görünür başlığın id'si. */
  labelledBy?: string;
  /** Seçili değer; hiçbiri seçili değilse ''. */
  value: T | '';
  options: ReadonlyArray<{ value: T; label: string }>;
  onChange: (v: T) => void;
  disabled?: boolean;
}) {
  // The chosen chip is a black pill with white text; the hover rule repeats the pair, otherwise
  // the idle hover grey wins and the white label disappears under the pointer.
  const checkedCls =
    'peer-checked:border-pn-accent peer-checked:bg-pn-accent peer-checked:text-white peer-checked:hover:bg-pn-accent-hover';
  return (
    <div
      role="radiogroup"
      aria-label={labelledBy ? undefined : label}
      aria-labelledby={labelledBy}
      className="flex flex-wrap gap-1.5"
    >
      {options.map((o) => (
        <label key={o.value} className="relative inline-flex">
          <input
            type="radio"
            name={name}
            value={o.value}
            checked={value === o.value}
            disabled={disabled}
            onChange={() => onChange(o.value)}
            className="peer sr-only"
          />
          <span
            className={[
              'inline-flex min-h-11 cursor-pointer select-none items-center rounded-full border px-3',
              'text-[13px] font-medium transition-colors sm:min-h-8',
              'border-pn-line bg-white text-pn-ink hover:bg-[#EDEDED]',
              checkedCls,
              'peer-focus-visible:outline peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-pn-accent',
              'peer-disabled:cursor-not-allowed peer-disabled:opacity-50',
            ].join(' ')}
          >
            {o.label}
          </span>
        </label>
      ))}
    </div>
  );
}
