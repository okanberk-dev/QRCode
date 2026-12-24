'use client';

// Franchise helper on a contact-channel platform page (Instagram, Facebook,
// WhatsApp): branches of one brand usually share the same profile, so the
// saved link can be copied to the other businesses in one go.
//
// Review platforms are excluded on purpose — every branch has its own Google
// / Yemeksepeti page, copying one would send customers to the wrong place.
// Each business is saved with its own PUT /api/restaurants/[id] (same
// validation, permission check and audit log as a single save), one after
// the other; per-business results are listed.

import { useMemo, useState } from 'react';
import { APCheckbox } from '@/components/ui';
import { PlatformCard } from './PlatformCard';
import type { PlatformUrlField } from '@/lib/platform-management';

interface ApplyBusiness {
  id: string;
  name: string;
  url: string | null;
}

interface ApplyLinkToBusinessesProps {
  locale: 'tr' | 'en';
  platformName: string;
  urlField: PlatformUrlField;
  /** Saved link of the business being edited. */
  url: string;
  sourceRestaurantId: string;
  businesses: ApplyBusiness[];
  /** Called with the ids that were saved, so the page can update its rows. */
  onApplied: (ids: string[], url: string) => void;
}

type RowResult = { ok: true } | { ok: false; message: string };

export function ApplyLinkToBusinesses({
  locale,
  platformName,
  urlField,
  url,
  sourceRestaurantId,
  businesses,
  onApplied,
}: ApplyLinkToBusinessesProps) {
  const isTr = locale === 'tr';
  const others = useMemo(
    () => businesses.filter((business) => business.id !== sourceRestaurantId),
    [businesses, sourceRestaurantId],
  );
  const candidates = others.filter((business) => (business.url ?? '').trim() !== url.trim());
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [running, setRunning] = useState(false);
  const [results, setResults] = useState<Record<string, RowResult>>({});
  // One line until asked for: most owners never need the list.
  const [open, setOpen] = useState(false);

  // Nothing to offer once every business has the link (a finished run keeps
  // its result on screen).
  if (others.length === 0 || (candidates.length === 0 && Object.keys(results).length === 0)) return null;

  const toggle = (id: string, next: boolean) => {
    setSelected((current) => {
      const copy = new Set(current);
      if (next) copy.add(id);
      else copy.delete(id);
      return copy;
    });
  };
  const allSelected = candidates.length > 0 && candidates.every((business) => selected.has(business.id));

  const apply = async () => {
    if (running || selected.size === 0) return;
    setRunning(true);
    setResults({});
    const saved: string[] = [];
    for (const business of candidates) {
      if (!selected.has(business.id)) continue;
      try {
        const response = await fetch(`/api/restaurants/${business.id}`, {
          method: 'PUT',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ [urlField]: url.trim() }),
        });
        const data = await response.json().catch(() => ({}));
        if (!response.ok) {
          throw new Error(
            typeof data?.error === 'string' && data.error
              ? data.error
              : isTr
                ? 'Kaydedilemedi.'
                : 'Could not save.',
          );
        }
        saved.push(business.id);
        setResults((current) => ({ ...current, [business.id]: { ok: true } }));
      } catch (err) {
        const message = err instanceof Error && err.message ? err.message : isTr ? 'Kaydedilemedi.' : 'Could not save.';
        setResults((current) => ({ ...current, [business.id]: { ok: false, message } }));
      }
    }
    if (saved.length > 0) onApplied(saved, url.trim());
    setSelected(new Set());
    setRunning(false);
  };

  const savedCount = Object.values(results).filter((result) => result.ok).length;
  const failedCount = Object.values(results).filter((result) => !result.ok).length;

  return (
    <PlatformCard
      titleId="pl-apply-title"
      title={isTr ? 'Diğer işletmelere kopyala' : 'Copy to your other businesses'}
      description={
        isTr
          ? `Şubeleriniz aynı ${platformName} hesabını kullanıyorsa işinize yarar.`
          : `Useful when your branches share one ${platformName} account.`
      }
      actions={
        open ? undefined : (
          <button
            type="button"
            onClick={() => setOpen(true)}
            aria-expanded={false}
            className="bz-btn"
          >
            {isTr ? 'İşletme seç' : 'Choose businesses'}
          </button>
        )
      }
    >
      {open ? (
        <div>
          {candidates.length > 1 && (
            <div className="flex min-h-[44px] items-center">
              <APCheckbox
                checked={allSelected}
                indeterminate={!allSelected && selected.size > 0}
                onChange={(next) => setSelected(next ? new Set(candidates.map((business) => business.id)) : new Set())}
                label={isTr ? 'Hepsini seç' : 'Select all'}
                disabled={running}
              />
            </div>
          )}
          <ul className="pn-list" role="list">
            {others.map((business) => {
              const same = (business.url ?? '').trim() === url.trim();
              const result = results[business.id];
              return (
                <li key={business.id} className="flex min-h-[60px] items-center gap-3 py-2.5">
                  <APCheckbox
                    checked={same || selected.has(business.id)}
                    onChange={(next) => toggle(business.id, next)}
                    disabled={same || running}
                    ariaLabel={business.name}
                  />
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-[14px] font-medium text-pn-ink">{business.name}</p>
                    <p className="truncate text-[13px] text-pn-muted">
                      {same
                        ? isTr
                          ? 'Aynı bağlantı kayıtlı'
                          : 'Already uses it'
                        : business.url?.trim() || (isTr ? 'Bağlantı yok' : 'No link')}
                    </p>
                  </div>
                  {result?.ok && (
                    <span className="shrink-0 text-[13px] text-pn-positive">
                      {isTr ? 'Kaydedildi' : 'Saved'}
                    </span>
                  )}
                  {result && !result.ok && (
                    <span className="shrink-0 text-[13px] text-pn-negative" title={result.message}>
                      {isTr ? 'Kaydedilemedi' : 'Not saved'}
                    </span>
                  )}
                </li>
              );
            })}
          </ul>
          {candidates.length > 0 && (
            <div className="mt-4 flex flex-col gap-2 sm:flex-row">
              <button
                type="button"
                onClick={apply}
                disabled={selected.size === 0 || running}
                aria-busy={running || undefined}
                className="bz-btn-primary disabled:cursor-not-allowed"
              >
                {running
                  ? isTr
                    ? 'Kaydediliyor'
                    : 'Saving'
                  : selected.size === 0
                    ? isTr
                      ? 'Kopyala'
                      : 'Copy'
                    : isTr
                      ? `${selected.size} işletmeye kopyala`
                      : `Copy to ${selected.size} ${selected.size === 1 ? 'business' : 'businesses'}`}
              </button>
              <button
                type="button"
                onClick={() => {
                  setOpen(false);
                  setSelected(new Set());
                }}
                disabled={running}
                className="bz-btn"
              >
                {isTr ? 'Kapat' : 'Close'}
              </button>
            </div>
          )}
          <p role="status" aria-live="polite" className="text-[14px] text-pn-muted [&:not(:empty)]:mt-3">
            {savedCount + failedCount > 0
              ? isTr
                ? `${savedCount} işletmeye kaydedildi${failedCount ? `, ${failedCount} işletmede kaydedilemedi` : ''}.`
                : `Saved to ${savedCount} ${savedCount === 1 ? 'business' : 'businesses'}${failedCount ? `, ${failedCount} not saved` : ''}.`
              : ''}
          </p>
        </div>
      ) : undefined}
    </PlatformCard>
  );
}

export default ApplyLinkToBusinesses;
