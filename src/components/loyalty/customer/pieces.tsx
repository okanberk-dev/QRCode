// Shared pieces of the customer pages (/hesap, /l; CLAUDE.md §61). Look:
// customer.css. No hooks: they work on the server and in the browser.
import { useId, type ButtonHTMLAttributes, type InputHTMLAttributes, type ReactNode } from 'react';
import { ChevronRight, Loader2, type LucideIcon } from 'lucide-react';

/** The frame of a page: a slim head, one column, and (optional) an action that stays above the thumb. */
export function CustomerPage({
  start,
  end,
  wide = false,
  dock,
  children,
}: {
  /** Head, left: BusinessRow on a card, the Buaze mark on /hesap. */
  start: ReactNode;
  /** Head, right: a `cp-round` button or link. */
  end?: ReactNode;
  wide?: boolean;
  dock?: ReactNode;
  children: ReactNode;
}) {
  const width = wide || undefined;
  return (
    <div className="cp-page">
      <header className="cp-column cp-head" data-wide={width}>
        {start}
        {end}
      </header>
      <main className="cp-column cp-main" data-wide={width}>
        {children}
      </main>
      {dock && (
        <div className="cp-dock">
          <div className="cp-column">{dock}</div>
        </div>
      )}
    </div>
  );
}

type ButtonLook = {
  /** Black by default; `quiet` on a white surface, `canvas` on the grey page. */
  kind?: 'quiet' | 'canvas' | 'danger';
  /** The main action of a page: full width, 60 px. */
  big?: boolean;
  /** Shows it is working and takes no second tap. */
  busy?: boolean;
};

export function Button({ kind, big, busy = false, children, className = '', disabled, ...rest }: ButtonLook & ButtonHTMLAttributes<HTMLButtonElement>) {
  return (
    <button
      type="button"
      {...rest}
      className={`cp-button ${className}`}
      data-kind={kind}
      data-size={big ? 'big' : undefined}
      disabled={disabled || busy}
      aria-busy={busy || undefined}
    >
      {busy && <Loader2 size={18} className="animate-spin" aria-hidden="true" />}
      {children}
    </button>
  );
}

/**
 * One line of a list (`<div className="cp-rows">` around them): opens a
 * sheet (`onClick`), a page (`href`), or only says something (neither).
 */
export function Row({
  icon: Icon,
  label,
  value,
  end,
  href,
  external = false,
  onClick,
  danger = false,
}: {
  icon?: LucideIcon;
  label: ReactNode;
  /** Quiet second line: what is set now. */
  value?: ReactNode;
  /** Right side; a chevron when the row leads somewhere. */
  end?: ReactNode;
  href?: string;
  /** `href` leaves Buaze: a new tab, so the card stays open. */
  external?: boolean;
  onClick?: () => void;
  danger?: boolean;
}) {
  const body = (
    <>
      {Icon && <Icon size={20} strokeWidth={1.8} className="shrink-0" aria-hidden="true" />}
      <span className="min-w-0 flex-1">
        <span className="block text-[16px] font-medium leading-[1.35] tracking-[-0.01em]">{label}</span>
        {value && <span className="block truncate text-[14px] leading-[1.4] text-[color:var(--cp-muted)]">{value}</span>}
      </span>
      {end ?? ((href || onClick) && <ChevronRight size={18} className="shrink-0 text-[color:var(--cp-muted)]" aria-hidden="true" />)}
    </>
  );
  const look = { className: 'cp-row', 'data-danger': danger || undefined };
  if (href) {
    return (
      <a {...look} href={href} {...(external ? { target: '_blank', rel: 'noopener noreferrer' } : null)}>
        {body}
      </a>
    );
  }
  if (onClick) return <button {...look} type="button" onClick={onClick}>{body}</button>;
  return <div {...look}>{body}</div>;
}

/** Label, input, hint or error. Pass `children` for anything but a plain input (use `cp-input` on it). */
export function Field({
  label,
  hint,
  error,
  children,
  ...input
}: { label: string; hint?: ReactNode; error?: string | null; children?: ReactNode } & InputHTMLAttributes<HTMLInputElement>) {
  const made = useId();
  const id = input.id ?? made;
  const note = error || hint;
  return (
    <div>
      <label htmlFor={id} className="mb-2 block text-[15px] font-semibold tracking-[-0.01em]">
        {label}
      </label>
      {children ?? (
        <input {...input} id={id} className={`cp-input ${input.className ?? ''}`} aria-invalid={error ? true : undefined} aria-describedby={note ? `${id}-note` : undefined} />
      )}
      {note && (
        <p id={`${id}-note`} role={error ? 'alert' : undefined} className="mt-2 text-[14px] leading-[1.45]" style={{ color: error ? 'var(--cp-red)' : 'var(--cp-muted)' }}>
          {note}
        </p>
      )}
    </div>
  );
}
