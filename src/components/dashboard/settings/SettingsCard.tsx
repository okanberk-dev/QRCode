import type { ReactNode } from "react";

interface SettingsCardProps {
  title?: ReactNode;
  description?: ReactNode;
  /** Right-aligned slot in the card header (a word, one small action). */
  actions?: ReactNode;
  children?: ReactNode;
  className?: string;
  /** Footer slot rendered after children (used for inline form actions). */
  footer?: ReactNode;
}

/** One group of controls inside a `<SettingsSection>`: title, one line, the controls. */
export function SettingsCard({ title, description, actions, children, className = "", footer }: SettingsCardProps) {
  const hasHeader = Boolean(title || description || actions);
  return (
    <div className={`bz-card p-5 sm:p-6 ${className}`}>
      {hasHeader && (
        <header className={`flex items-start justify-between gap-4 ${children ? "mb-5" : ""}`}>
          <div className="min-w-0 flex-1">
            {title && <h3 className="pn-card-title text-pn-ink">{title}</h3>}
            {description && <p className="mt-1 max-w-[62ch] text-[14px] leading-[1.5] text-pn-muted">{description}</p>}
          </div>
          {actions && <div className="shrink-0">{actions}</div>}
        </header>
      )}
      {children}
      {footer && <footer className="mt-5">{footer}</footer>}
    </div>
  );
}

export default SettingsCard;
