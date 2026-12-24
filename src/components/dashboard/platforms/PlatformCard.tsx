import type { ReactNode } from 'react';

/**
 * Card of the platform-links screens: title, one grey line, at most one thing
 * beside the title (it drops under it on phones unless `actionsInline`).
 */
export function PlatformCard({
  title,
  titleId,
  description,
  actions,
  actionsInline = false,
  children,
  as: Tag = 'section',
  headingLevel = 2,
  className = '',
}: {
  title?: ReactNode;
  /** Id on the heading; also wires `aria-labelledby` on a `<section>`. */
  titleId?: string;
  description?: ReactNode;
  actions?: ReactNode;
  /** A switch: stays beside the title on phones instead of going under it. */
  actionsInline?: boolean;
  children?: ReactNode;
  as?: 'section' | 'div';
  headingLevel?: 2 | 3;
  className?: string;
}) {
  const Heading = headingLevel === 3 ? 'h3' : 'h2';
  const hasHeader = Boolean(title || description || actions);
  return (
    <Tag
      aria-labelledby={Tag === 'section' && title && titleId ? titleId : undefined}
      className={`bz-card min-w-0 p-5 sm:p-6 ${className}`}
    >
      {hasHeader && (
        <div className={`flex gap-3 sm:gap-4 ${actionsInline ? 'items-start' : 'flex-col sm:flex-row sm:items-start'} ${children ? 'mb-4' : ''}`}>
          <div className="min-w-0 flex-1">
            {title && (
              <Heading id={titleId} className="pn-card-title text-pn-ink">
                {title}
              </Heading>
            )}
            {description && <p className="mt-1 max-w-[62ch] text-[14px] leading-[1.5] text-pn-muted">{description}</p>}
          </div>
          {actions && <div className="flex shrink-0 flex-wrap items-center gap-2">{actions}</div>}
        </div>
      )}
      {children}
    </Tag>
  );
}

export default PlatformCard;
