'use client';

// Win-back e-mail settings (CLAUDE.md §61), Program tab of the home
// business. Off by default; turning it on asks once for the owner's
// confirmation that commercial messages are theirs to send.
import { useEffect, useState } from 'react';
import { Loader2 } from 'lucide-react';
import { APSwitch, Field, Segmented } from '@/components/ui';
import { LOYALTY_LIMITS } from '@/lib/loyalty';
import { loyaltyFetch, loyaltyMessage } from './loyalty-client';

interface Settings {
  enabled: boolean;
  days: number;
  message: string | null;
  confirmedAt: string | null;
}
interface Audience {
  reachable: number;
  due: number;
}

export default function WinbackCard({ locale, restaurantId, canManage }: { locale: 'tr' | 'en'; restaurantId: string; canManage: boolean }) {
  const tr = locale === 'tr';
  const api = `/api/restaurants/${restaurantId}/loyalty/winback`;
  const [saved, setSaved] = useState<Settings | null>(null);
  const [draft, setDraft] = useState<{ enabled: boolean; days: number; message: string }>({ enabled: false, days: 30, message: '' });
  const [confirm, setConfirm] = useState(false);
  const [audience, setAudience] = useState<Audience | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  useEffect(() => {
    let alive = true;
    loyaltyFetch<{ settings: Settings; audience: Audience }>(api)
      .then((r) => {
        if (!alive) return;
        setSaved(r.settings);
        setAudience(r.audience);
        setDraft({ enabled: r.settings.enabled, days: r.settings.days, message: r.settings.message ?? '' });
      })
      .catch((err) => alive && setError(loyaltyMessage(err, locale)));
    return () => {
      alive = false;
    };
  }, [api, locale]);

  const needsConfirm = draft.enabled && !saved?.confirmedAt;
  const dirty = Boolean(saved) && (draft.enabled !== saved!.enabled || draft.days !== saved!.days || draft.message.trim() !== (saved!.message ?? ''));

  const save = async () => {
    setBusy(true);
    setError(null);
    setNotice(null);
    try {
      const r = await loyaltyFetch<{ settings: Settings; audience: Audience }>(api, {
        method: 'PUT',
        body: JSON.stringify({ enabled: draft.enabled, days: draft.days, message: draft.message.trim() || null, confirm }),
      });
      setSaved(r.settings);
      setAudience(r.audience);
      setNotice(
        r.settings.enabled
          ? tr
            ? 'E-posta açık, her sabah uygun üyelere gider.'
            : 'The e-mail is on; it goes out every morning.'
          : tr
            ? 'E-posta kapatıldı.'
            : 'The e-mail is off.',
      );
    } catch (err) {
      setError(loyaltyMessage(err, locale));
    } finally {
      setBusy(false);
    }
  };

  const open = draft.enabled || dirty;

  return (
    <section className="bz-card p-5 sm:p-6" aria-labelledby="loyalty-winback">
      <div className="flex items-start justify-between gap-4">
        <div className="min-w-0">
          <h2 id="loyalty-winback" className="pn-card-title text-pn-ink">
            {tr ? 'Gelmeyen üyelere e-posta' : 'E-mail to members who stopped coming'}
          </h2>
          <p className="mt-1 max-w-[60ch] text-[14px] leading-[1.55] text-pn-muted">
            {tr
              ? 'Kartını hatırlatan kısa bir mesaj. Yalnız kampanya izni veren üyelere, en çok 90 günde bir gider.'
              : 'A short reminder of their card. Only to members who agreed to offers, at most once in 90 days.'}
          </p>
        </div>
        <label className="-m-2 flex min-h-[44px] cursor-pointer items-center p-2">
          <APSwitch
            checked={draft.enabled}
            onChange={(v) => {
              setNotice(null);
              setDraft((d) => ({ ...d, enabled: v }));
            }}
            disabled={!canManage || !saved}
            ariaLabel={tr ? 'Gelmeyen üyelere e-posta' : 'E-mail to members who stopped coming'}
            className="flex min-h-[44px] shrink-0 items-center"
          />
        </label>
      </div>

      {saved && open && (
        <div className="mt-6 space-y-6">
          {draft.enabled && (
            <>
              <div role="group" aria-labelledby="winback-days">
                <p id="winback-days" className="mb-2 text-[14px] font-medium text-pn-ink">
                  {tr ? 'Kaç gün gelmeyince' : 'After how many days'}
                </p>
                <Segmented
                  ariaLabel={tr ? 'Kaç gün gelmeyince' : 'After how many days'}
                  value={String(draft.days)}
                  onChange={(v) => setDraft((d) => ({ ...d, days: Number(v) }))}
                  items={[30, 45, 60, 90].map((n) => ({ id: String(n), label: String(n), disabled: !canManage }))}
                />
              </div>
              <Field label={tr ? 'Mesajınız (isteğe bağlı)' : 'Your message (optional)'} htmlFor="winback-message">
                <textarea
                  id="winback-message"
                  value={draft.message}
                  maxLength={LOYALTY_LIMITS.winbackMessageMax}
                  onChange={(e) => setDraft((d) => ({ ...d, message: e.target.value }))}
                  rows={3}
                  disabled={!canManage}
                  className="bz-input w-full"
                  placeholder={
                    tr
                      ? 'Bir süredir uğramadınız. Kartınız ve biriktirdikleriniz duruyor.'
                      : 'It has been a while. Your card and what you collected are still here.'
                  }
                />
              </Field>
              {audience && (
                <p className="text-[13px] leading-[1.5] text-pn-muted">
                  {tr
                    ? `E-postası ve izni olan ${audience.reachable} üye var, ${audience.due} tanesine şimdi gider.`
                    : `${audience.reachable} ${audience.reachable === 1 ? 'member has' : 'members have'} an e-mail and agreed; it would go to ${audience.due} now.`}
                </p>
              )}
            </>
          )}

          {needsConfirm && (
            <div>
              <label className="flex cursor-pointer items-start gap-3 text-[14px] leading-[1.5] text-pn-ink">
                <input
                  id="winback-confirm"
                  type="checkbox"
                  className="mt-0.5 h-[18px] w-[18px] shrink-0 accent-pn-ink"
                  checked={confirm}
                  onChange={(e) => {
                    setConfirm(e.target.checked);
                    setError(null);
                  }}
                />
                <span>
                  {tr
                    ? 'Bu mesajlar işletmem adına gönderilen ticari iletilerdir. Onayları saklamak ve gerekiyorsa İYS’ye yüklemek benim sorumluluğumdadır. Üyeler her mesajdaki bağlantıyla ayrılabilir.'
                    : 'These are commercial messages sent for my business. Keeping the consents and, where required, registering them in İYS is my responsibility. Members can leave with the link in every message.'}
                </span>
              </label>
            </div>
          )}

          {error && (
            <p role="alert" className="text-[14px] text-pn-negative">
              {error}
            </p>
          )}
          {canManage && dirty && (
            <button
              type="button"
              className="bz-btn-primary max-sm:w-full"
              disabled={busy}
              aria-busy={busy || undefined}
              onClick={() => {
                if (needsConfirm && !confirm) {
                  setError(tr ? 'Devam etmek için kutuyu işaretleyin.' : 'Tick the box to go on.');
                  document.getElementById('winback-confirm')?.focus();
                  return;
                }
                void save();
              }}
            >
              {busy && <Loader2 size={16} className="animate-spin" aria-hidden="true" />}
              {draft.enabled ? (saved.enabled ? (tr ? 'E-postayı kaydet' : 'Save the e-mail') : tr ? 'E-postayı aç' : 'Turn the e-mail on') : tr ? 'E-postayı kapat' : 'Turn the e-mail off'}
            </button>
          )}
        </div>
      )}
      {!saved && error && (
        <p role="alert" className="mt-3 text-[14px] text-pn-negative">
          {error}
        </p>
      )}
      {notice && !dirty && (
        <p role="status" className="mt-3 text-[14px] text-pn-positive">
          {notice}
        </p>
      )}
    </section>
  );
}
