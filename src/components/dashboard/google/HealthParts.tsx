'use client';

import { useState } from 'react';
import Link from 'next/link';
import { ArrowUpRight } from 'lucide-react';
import type { RecommendationSeverity } from '@/lib/reputation/health-score';

/** Colour of the score's word ("İyi", "Zayıf"); the number itself stays ink. */
export function scoreTone(score: number): string {
  if (score >= 85) return 'text-pn-positive';
  if (score >= 70) return 'text-pn-ink';
  if (score >= 50) return 'text-pn-warn';
  return 'text-pn-negative';
}

/** "78 / 100  İyi": the one number of a health card. */
export function HealthScore({ score, label, locale }: { score: number; label: string | null; locale: 'tr' | 'en' }) {
  return (
    <p className="flex flex-wrap items-baseline gap-x-2 text-pn-ink">
      <span className="pn-num text-[44px] leading-none">{score.toLocaleString(locale === 'en' ? 'en-US' : 'tr-TR')}</span>
      <span className="text-[15px] text-pn-muted">/ 100</span>
      {label && <span className={`ml-1 text-[15px] font-medium ${scoreTone(score)}`}>{label}</span>}
    </p>
  );
}

/** What the score is made of: name, one grey line, number. */
export function HealthPillarList({
  items,
  className = '',
}: {
  items: Array<{ id: string; label: string; hint?: string; value: number | null }>;
  className?: string;
}) {
  return (
    <ul className={`pn-list ${className}`}>
      {items.map((item) => (
        <li key={item.id} className="flex items-center justify-between gap-4 py-3">
          <span className="min-w-0">
            <span className="block text-[15px] text-pn-ink">{item.label}</span>
            {item.hint && <span className="block text-[13px] leading-[1.45] text-pn-muted">{item.hint}</span>}
          </span>
          <span className="shrink-0 text-[17px] font-medium tabular-nums text-pn-ink">{item.value ?? '–'}</span>
        </li>
      ))}
    </ul>
  );
}

export interface HealthFix {
  id: string;
  title: string;
  body: string;
  severity: RecommendationSeverity;
  href?: string;
  linkLabel?: string;
  external?: boolean;
}

/** Rows shown before "Hepsini göster". */
const FIRST_FIXES = 3;

/**
 * The most useful things to fix, the most important first: the whole row opens
 * the place where it is fixed.
 */
export function HealthFixes({ fixes, locale }: { fixes: HealthFix[]; locale: 'tr' | 'en' }) {
  const tr = locale === 'tr';
  const [all, setAll] = useState(false);
  const shown = all ? fixes : fixes.slice(0, FIRST_FIXES);
  return (
    <>
      <ul className="pn-list">
        {shown.map((fix) => {
          const inner = (
            <>
              <span className="min-w-0 flex-1">
                <span className="block text-[15px] font-medium leading-[1.4] text-pn-ink">
                  {fix.title}
                  {fix.severity === 'critical' && (
                    <span className="ml-2 text-[13px] font-normal text-pn-negative">{tr ? 'Önemli' : 'Important'}</span>
                  )}
                </span>
                <span className="mt-0.5 block text-[14px] leading-[1.5] text-pn-muted">{fix.body}</span>
                {fix.linkLabel && fix.href && <span className="sr-only">. {fix.linkLabel}</span>}
                {fix.external && <span className="sr-only">{tr ? ' (yeni sekmede açılır)' : ' (opens in a new tab)'}</span>}
              </span>
              {fix.href && <ArrowUpRight size={18} aria-hidden="true" className="shrink-0 text-pn-muted" />}
            </>
          );
          return (
            <li key={fix.id}>
              {!fix.href ? (
                <div className="pn-list-row">{inner}</div>
              ) : fix.external ? (
                <a href={fix.href} target="_blank" rel="noopener noreferrer" className="pn-list-row">
                  {inner}
                </a>
              ) : (
                <Link href={fix.href} prefetch={false} className="pn-list-row">
                  {inner}
                </Link>
              )}
            </li>
          );
        })}
      </ul>
      {fixes.length > FIRST_FIXES && !all && (
        <button
          type="button"
          onClick={() => setAll(true)}
          className="mt-1 inline-flex min-h-11 items-center text-[14px] text-pn-ink underline underline-offset-4 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-pn-ink"
        >
          {tr ? `Kalan ${fixes.length - FIRST_FIXES} öneriyi göster` : `Show ${fixes.length - FIRST_FIXES} more`}
        </button>
      )}
    </>
  );
}
