'use client';

import { useEffect, useState } from 'react';
import { ChevronDown } from 'lucide-react';
import { AlertBanner, EmptyState } from '@/components/ui';
import { SkBox } from '@/components/ui/skeletons/PageSkeleton';
import { ACTION_LABELS } from '@/lib/audit-log-labels';
import { resolveDisplayTimeZone } from '@/lib/timezone';
import type { Locale } from '@/lib/translations';

// Stage A3 §38.95 — owner KVKK transparency surface.
// /dashboard/account?section=activity altında render edilir. Owner kendi
// audit log'unu (max 100 kayıt, last 2 years) görür: kendi yaptığı
// aksiyonlar + admin tarafından kendisine yapılan aksiyonlar.

interface AuditEntry {
  id: string;
  action: string;
  actorSource: 'admin' | 'user';
  actorLabel: string;
  payload: unknown;
  createdAt: string;
}

interface Props {
  locale: Locale;
  /** Owner's businesses — resolves `restaurantId` in a row's details to a name. */
  restaurants?: Array<{ id: string; name: string }>;
}

const PAGE_SIZE = 20;

// Package switches an admin can flip (`admin.restaurants.feature_access`).
const FEATURE_LABELS: Record<string, { tr: string; en: string }> = {
  googleReviewManagementEnabled: { tr: 'Google yorum yönetimi', en: 'Google review management' },
  pulseAiEnabled: { tr: 'Pulse AI', en: 'Pulse AI' },
  aiAnalyticsEnabled: { tr: 'AI analitik', en: 'AI analytics' },
  externalPlatformsEnabled: { tr: 'Google dışı platformlar', en: 'Non-Google platforms' },
  menuEnabled: { tr: 'Menü', en: 'Menu' },
  menuPublished: { tr: 'Menü yayını', en: 'Menu publishing' },
  surveysEnabled: { tr: 'Anketler', en: 'Surveys' },
};

/** Readable title; unknown action codes get a neutral label, never the raw code. */
function entryTitle(action: string, isTr: boolean): string {
  const known = ACTION_LABELS[action];
  if (known) return isTr ? known.tr : known.en;
  return isTr ? 'Hesap işlemi' : 'Account change';
}

/** The API builds actor labels in Turkish ("Sen", "admin (Yönetici)"). */
function actorText(entry: AuditEntry, isTr: boolean): string {
  if (entry.actorSource === 'user') return isTr ? 'siz' : 'you';
  const match = /^(.*) \(Yönetici\)$/.exec(entry.actorLabel);
  const base = isTr ? 'Buaze yöneticisi' : 'Buaze admin';
  return match ? `${base} (${match[1]})` : base;
}

/** Plain-language summary of a row's payload (no raw JSON / field codes). */
function detailLines(
  payload: unknown,
  isTr: boolean,
  restaurantName: (id: string) => string | null,
): string[] {
  if (!payload || typeof payload !== 'object' || Array.isArray(payload)) return [];
  const p = payload as Record<string, unknown>;
  const lines: string[] = [];
  if (typeof p.restaurantId === 'string') {
    const name = restaurantName(p.restaurantId);
    if (name) lines.push(`${isTr ? 'İşletme' : 'Business'}: ${name}`);
  }
  if (p.changed && typeof p.changed === 'object' && !Array.isArray(p.changed)) {
    for (const [key, value] of Object.entries(p.changed as Record<string, unknown>)) {
      const label = FEATURE_LABELS[key];
      const to = value && typeof value === 'object' ? (value as { to?: unknown }).to : undefined;
      if (label && typeof to === 'boolean') {
        lines.push(
          `${isTr ? label.tr : label.en}: ${to ? (isTr ? 'açıldı' : 'turned on') : isTr ? 'kapatıldı' : 'turned off'}`,
        );
      }
    }
    if (lines.length === 0 || (lines.length === 1 && typeof p.restaurantId === 'string')) {
      const n = Object.keys(p.changed as Record<string, unknown>).length;
      if (n > 0) lines.push(isTr ? `${n} ayar değişti` : `${n} setting(s) changed`);
    }
  }
  if (Array.isArray(p.fields) && p.fields.length > 0) {
    lines.push(isTr ? `${p.fields.length} alan güncellendi` : `${p.fields.length} field(s) updated`);
  }
  if (p.impersonation && typeof p.impersonation === 'object') {
    lines.push(
      isTr
        ? 'Bir Buaze yöneticisi sizin hesabınız üzerinden yaptı.'
        : 'A Buaze admin made this while viewing your account.',
    );
  }
  return lines;
}

function relativeTime(iso: string, isTr: boolean): string {
  const ms = Date.now() - new Date(iso).getTime();
  const min = Math.floor(ms / 60000);
  if (min < 1) return isTr ? 'şimdi' : 'just now';
  if (min < 60) return isTr ? `${min} dk önce` : `${min} min ago`;
  const h = Math.floor(min / 60);
  if (h < 24) return isTr ? `${h} sa önce` : `${h}h ago`;
  const d = Math.floor(h / 24);
  if (d < 30) return isTr ? `${d} gün önce` : `${d}d ago`;
  return new Date(iso).toLocaleDateString(isTr ? 'tr-TR' : 'en-US', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    timeZone: resolveDisplayTimeZone(),
  });
}

export function BusinessActivityLogSettings({ locale, restaurants = [] }: Props) {
  const isTr = locale === 'tr';
  const [data, setData] = useState<AuditEntry[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [expandedId, setExpandedId] = useState<string | null>(null);
  const [visible, setVisible] = useState(PAGE_SIZE);
  const restaurantName = (id: string) => restaurants.find((r) => r.id === id)?.name ?? null;

  useEffect(() => {
    let cancelled = false;
    fetch('/api/account/audit-log')
      .then(async (res) => {
        if (!res.ok) {
          throw new Error(isTr ? 'Geçmiş yüklenemedi' : 'Failed to load history');
        }
        return res.json();
      })
      .then((j: { data: AuditEntry[] }) => {
        if (!cancelled) setData(j.data || []);
      })
      .catch((err: Error) => {
        if (!cancelled) setError(err.message);
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [isTr]);

  return (
    <>
      {error && (
        <AlertBanner kind="danger" onDismiss={() => setError(null)}>
          {error}
        </AlertBanner>
      )}

      {loading ? (
        <div className="bz-card space-y-5 p-5 sm:p-6" aria-busy="true">
          {Array.from({ length: 4 }).map((_, i) => (
            <div key={i} className="space-y-2">
              <SkBox className="h-4 w-44" />
              <SkBox className="h-3.5 w-32" />
            </div>
          ))}
        </div>
      ) : data.length === 0 && !error ? (
        <EmptyState
          title={isTr ? 'Henüz kayıt yok' : 'Nothing recorded yet'}
          body={
            isTr
              ? 'Şifre, profil ve ayar değişiklikleri burada görünür.'
              : 'Password, profile and settings changes appear here.'
          }
        />
      ) : data.length > 0 ? (
        <div className="bz-card px-5 py-2 sm:px-6">
          <ol className="pn-list">
            {data.slice(0, visible).map((entry) => {
              const isExpanded = expandedId === entry.id;
              const details = detailLines(entry.payload, isTr, restaurantName);
              const detailsId = `activity-details-${entry.id}`;
              const text = (
                <span className="min-w-0 flex-1 text-left">
                  <span className="block text-[15px] font-medium leading-[1.35] text-pn-ink">{entryTitle(entry.action, isTr)}</span>
                  <span className="mt-0.5 block text-[13px] leading-[1.45] text-pn-muted">
                    {relativeTime(entry.createdAt, isTr)}, {actorText(entry, isTr)}
                  </span>
                </span>
              );
              return (
                <li key={entry.id}>
                  {details.length > 0 ? (
                    <button
                      type="button"
                      onClick={() => setExpandedId(isExpanded ? null : entry.id)}
                      aria-expanded={isExpanded}
                      aria-controls={detailsId}
                      className="pn-list-row w-[calc(100%+24px)] !py-3"
                    >
                      {text}
                      <ChevronDown
                        size={18}
                        aria-hidden="true"
                        className={`shrink-0 text-pn-muted transition-transform duration-150 ${isExpanded ? 'rotate-180' : ''}`}
                      />
                    </button>
                  ) : (
                    <div className="py-3">{text}</div>
                  )}
                  {isExpanded && details.length > 0 && (
                    <ul id={detailsId} className="space-y-1 pb-4 text-[14px] leading-[1.5] text-pn-muted">
                      {details.map((line) => (
                        <li key={line}>{line}</li>
                      ))}
                    </ul>
                  )}
                </li>
              );
            })}
          </ol>
        </div>
      ) : null}

      {data.length > visible && (
        <button type="button" onClick={() => setVisible((v) => v + PAGE_SIZE)} className="bz-btn w-full">
          {isTr ? `${data.length - visible} kayıt daha göster` : `Show ${data.length - visible} more`}
        </button>
      )}

      <p className="px-1 pt-1 text-[13px] leading-[1.5] text-pn-muted">
        {isTr
          ? 'Son 2 yılın kaydı tutulur. E-posta ve telefonlar gizlenerek gösterilir.'
          : 'The last 2 years are kept. Emails and phone numbers are shown masked.'}
      </p>
    </>
  );
}
