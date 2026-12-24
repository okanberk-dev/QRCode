'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import type { Locale } from '@/lib/translations';
import { AlertBanner, APSwitch } from '@/components/ui';
import { SkBox } from '@/components/ui/skeletons/PageSkeleton';
import { PanelPushCard } from '@/components/dashboard/notifications/PanelPushControls';

// Wave A5/A7 (CLAUDE.md §38.A) — dailyDigestEmail removed (orphan toggle);
// receiveTrialReminders added. UI keeps every toggle in POSITIVE semantics
// ("ON = receive the mail") for cognitive uniformity, but the API still uses
// `disableTrialReminders` (mirrors the DB schema). The form translates at
// the API boundary: `disableTrialReminders = !receiveTrialReminders`.
interface Prefs {
  lowRatingEmail: boolean;
  weeklyReport: boolean;
  receiveTrialReminders: boolean;
}

const DEFAULT_PREFS: Prefs = {
  lowRatingEmail: true,
  weeklyReport: true,
  receiveTrialReminders: true,
};

interface ApiPrefs {
  lowRatingEmail?: boolean;
  weeklyReport?: boolean;
  disableTrialReminders?: boolean;
}

type Notice = { kind: 'success' | 'danger'; text: string } | null;

/**
 * Owner notification preferences — workspace-level (User scope).
 *
 * Mounted inside `<SettingsSection id="notifications">` of /dashboard/account.
 * SettingsSection zaten kendi PageHeader'ı taşıyor, burada eklemiyoruz
 * (önceki implementasyon duplicate header üretiyordu, design bug).
 *
 * Optimistic toggle: state önce güncellenir, save fail'de eski değere
 * revert edilir + AlertBanner. Eski versiyonda revert yoktu — UI
 * server'la sync dışında kalıyordu (CLAUDE.md §34.x toggle sync bug).
 */
export default function OwnerNotificationsForm({ locale }: { locale: Locale }) {
  const isTr = locale === 'tr';
  const [prefs, setPrefs] = useState<Prefs>(DEFAULT_PREFS);
  const [loading, setLoading] = useState(true);
  const [pendingKey, setPendingKey] = useState<keyof Prefs | null>(null);
  const [notice, setNotice] = useState<Notice>(null);
  // Real prefs never arrived (4xx/5xx/network). Toggles stay disabled: the
  // PUT sends all three fields, so toggling on top of DEFAULT_PREFS would
  // overwrite the owner's saved choices with defaults.
  const [loadFailed, setLoadFailed] = useState(false);
  const [reloadTick, setReloadTick] = useState(0);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const res = await fetch('/api/notifications');
        if (cancelled) return;
        if (!res.ok) {
          setLoadFailed(true);
          return;
        }
        const json = (await res.json()) as ApiPrefs;
        if (cancelled) return;
        setPrefs({
          lowRatingEmail: json.lowRatingEmail ?? DEFAULT_PREFS.lowRatingEmail,
          weeklyReport: json.weeklyReport ?? DEFAULT_PREFS.weeklyReport,
          // API uses `disableTrialReminders` (DB schema); UI inverts to
          // `receiveTrialReminders` so every toggle is positive-semantic.
          receiveTrialReminders: !(json.disableTrialReminders ?? false),
        });
        setLoadFailed(false);
      } catch {
        if (!cancelled) setLoadFailed(true);
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [reloadTick]);

  const flash = (kind: 'success' | 'danger', text: string) => {
    setNotice({ kind, text });
    if (kind === 'success') setTimeout(() => setNotice(null), 2200);
  };

  const toggle = async (key: keyof Prefs) => {
    if (pendingKey || loadFailed) return; // tek istek aynı anda; veri yoksa yazma
    const previous = prefs;
    const next = { ...prefs, [key]: !prefs[key] };
    setPrefs(next); // optimistic
    setPendingKey(key);
    try {
      // Translate UI semantics → API semantics. `receiveTrialReminders=true`
      // means the owner WANTS the mail, so DB needs `disableTrialReminders=false`.
      const payload: ApiPrefs = {
        lowRatingEmail: next.lowRatingEmail,
        weeklyReport: next.weeklyReport,
        disableTrialReminders: !next.receiveTrialReminders,
      };
      const res = await fetch('/api/notifications', {
        method: 'PUT',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify(payload),
      });
      if (res.ok) {
        const saved = (await res.json()) as ApiPrefs;
        setPrefs({
          lowRatingEmail: saved.lowRatingEmail ?? DEFAULT_PREFS.lowRatingEmail,
          weeklyReport: saved.weeklyReport ?? DEFAULT_PREFS.weeklyReport,
          receiveTrialReminders: !(saved.disableTrialReminders ?? false),
        });
        flash('success', isTr ? 'Tercih güncellendi' : 'Preference updated');
      } else {
        // Revert — optimistic UI ile server arasında drift'i kapat.
        setPrefs(previous);
        const body = (await res.json().catch(() => ({}))) as { error?: string };
        flash(
          'danger',
          body.error && !/^[a-z0-9_]+$/.test(body.error)
            ? body.error
            : isTr
              ? 'Tercih güncellenemedi. Lütfen tekrar deneyin.'
              : 'Could not update the preference. Please try again.',
        );
      }
    } catch {
      setPrefs(previous);
      flash('danger', isTr ? 'Ağ hatası, değişiklik geri alındı' : 'Network error, change reverted');
    } finally {
      setPendingKey(null);
    }
  };

  const rows: Array<{
    key: keyof Prefs;
    label: { tr: string; en: string };
    desc: { tr: string; en: string };
  }> = [
    {
      key: 'lowRatingEmail',
      label: { tr: 'Düşük puan uyarısı', en: 'Low rating alert' },
      desc: {
        tr: '1–3 yıldızlı puan gelince hemen gönderilir.',
        en: 'Sent as soon as a 1–3 star rating arrives.',
      },
    },
    {
      key: 'weeklyReport',
      label: { tr: 'Haftalık rapor', en: 'Weekly report' },
      desc: {
        // Cron `0 9 * * 1` UTC → Monday ~12:00 Istanbul, not "morning".
        tr: 'Pazartesi öğlen: haftanın puanları ve öne çıkan yorumlar.',
        en: 'Monday around noon: the week’s ratings and standout reviews.',
      },
    },
    {
      // ON = receive (D-3 + D-1 reminders); OFF = silence the trial mails.
      key: 'receiveTrialReminders',
      label: { tr: 'Deneme süresi hatırlatması', en: 'Trial reminder' },
      desc: {
        tr: 'Denemenin bitmesine 3 gün ve 1 gün kala.',
        en: '3 days and 1 day before the trial ends.',
      },
    },
  ];

  return (
    <>
      {/* Device notifications (CLAUDE.md §66) do not depend on the e-mail
          preferences, so the card shows while those are still loading. */}
      <PanelPushCard locale={isTr ? 'tr' : 'en'} />

      {notice?.kind === 'danger' && (
        <AlertBanner kind="danger" onDismiss={() => setNotice(null)}>
          {notice.text}
        </AlertBanner>
      )}

      <section className="bz-card p-5 sm:p-6" aria-labelledby="mail-prefs-title" aria-busy={loading || undefined}>
        <h3 id="mail-prefs-title" className="pn-card-title text-pn-ink">
          {isTr ? 'E-postalar' : 'Emails'}
        </h3>
        {loadFailed ? (
          <div className="mt-3">
            <p className="text-[14px] leading-[1.5] text-pn-muted">
              {isTr ? 'Tercihleriniz yüklenemedi.' : 'Your preferences could not be loaded.'}
            </p>
            <button
              type="button"
              onClick={() => {
                setLoading(true);
                setLoadFailed(false);
                setReloadTick((n) => n + 1);
              }}
              className="bz-btn mt-4"
            >
              {isTr ? 'Yeniden dene' : 'Try again'}
            </button>
          </div>
        ) : (
          <ul className="pn-list -mb-3 mt-2">
            {rows.map((row) => {
              const label = row.label[isTr ? 'tr' : 'en'];
              return (
                <li key={row.key} className="flex items-center justify-between gap-4 py-3.5">
                  <div className="min-w-0">
                    <p className="text-[15px] font-medium leading-[1.35] text-pn-ink">{label}</p>
                    <p className="mt-0.5 text-[13px] leading-[1.45] text-pn-muted">{row.desc[isTr ? 'tr' : 'en']}</p>
                  </div>
                  {loading ? (
                    <SkBox className="h-7 w-12 shrink-0 rounded-full" />
                  ) : (
                    <APSwitch
                      checked={Boolean(prefs[row.key])}
                      onChange={() => toggle(row.key)}
                      loading={pendingKey === row.key}
                      disabled={Boolean(pendingKey && pendingKey !== row.key)}
                      ariaLabel={label}
                      className="shrink-0"
                    />
                  )}
                </li>
              );
            })}
          </ul>
        )}
        <p role="status" className="sr-only">
          {notice?.kind === 'success' ? notice.text : ''}
        </p>
      </section>

      <p className="px-1 pt-1 text-[13px] leading-[1.5] text-pn-muted">
        {isTr ? 'Uyarı her işletmenin kendi bildirim adresine de gider: ' : 'Alerts also go to each business’s own address: '}
        <Link href={`/${locale}/dashboard/restaurants`} className="text-pn-ink underline underline-offset-4">
          {isTr ? 'İşletme ayarlarını açın' : 'open the business settings'}
        </Link>
        {'.'}
      </p>
    </>
  );
}
