'use client';

import { useEffect, useState } from 'react';
import { APSwitch, Modal, PulseSelect } from '@/components/ui';
import {
  DEFAULT_GOOGLE_REPLY_SETTINGS,
  MAX_BANNED_PHRASES,
  MAX_SIGNATURE_LENGTH,
  type GoogleReplySettings,
} from '@/lib/google-reply-settings';

/** Per-business Google reply settings (CLAUDE.md §54). */
export function ReplySettingsDialog({
  restaurantId,
  locale,
  canWrite,
  onClose,
  onSaved,
}: {
  restaurantId: string;
  locale: 'tr' | 'en';
  canWrite: boolean;
  onClose: () => void;
  onSaved: (settings: GoogleReplySettings) => void;
}) {
  const isTr = locale === 'tr';
  const [settings, setSettings] = useState<GoogleReplySettings | null>(null);
  const [banned, setBanned] = useState('');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [dirty, setDirty] = useState(false);

  useEffect(() => {
    let cancelled = false;
    fetch(`/api/restaurants/${restaurantId}/google/business/reply-settings`)
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (cancelled) return;
        const s: GoogleReplySettings = data?.settings ?? DEFAULT_GOOGLE_REPLY_SETTINGS;
        setSettings(s);
        setBanned(s.bannedPhrases.join('\n'));
      })
      .catch(() => {
        if (!cancelled) {
          setSettings(DEFAULT_GOOGLE_REPLY_SETTINGS);
          setError(isTr ? 'Ayarlar yüklenemedi; varsayılanlar gösteriliyor.' : 'Settings could not be loaded; showing defaults.');
        }
      });
    return () => {
      cancelled = true;
    };
  }, [restaurantId, isTr]);

  const update = <K extends keyof GoogleReplySettings>(key: K, value: GoogleReplySettings[K]) => {
    setSettings((s) => (s ? { ...s, [key]: value } : s));
    setDirty(true);
  };

  const save = async () => {
    if (!settings || saving) return;
    setSaving(true);
    setError(null);
    const payload: GoogleReplySettings = {
      ...settings,
      bannedPhrases: banned
        .split(/\n|,/)
        .map((p) => p.trim())
        .filter(Boolean)
        .slice(0, MAX_BANNED_PHRASES),
    };
    try {
      const res = await fetch(`/api/restaurants/${restaurantId}/google/business/reply-settings`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      const data = await res.json().catch(() => null);
      if (!res.ok || !data?.settings) {
        setError(isTr ? 'Ayarlar kaydedilemedi. Alanları kontrol edip yeniden deneyin.' : 'Settings could not be saved. Check the fields and try again.');
        return;
      }
      onSaved(data.settings);
      onClose();
    } catch {
      setError(isTr ? 'Bağlantı kurulamadı. Yeniden deneyin.' : 'Connection error. Try again.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <Modal
      title={isTr ? 'Yanıt ayarları' : 'Reply settings'}
      onClose={onClose}
      size={560}
      closeGuard={() => dirty}
      closeConfirm={
        isTr
          ? undefined
          : { title: 'Discard changes?', body: 'Your changes will not be saved.', confirm: 'Discard', cancel: 'Keep editing' }
      }
      footer={
        <div className="w-full space-y-3">
          {error && (
            <p role="alert" className="text-[14px] text-pn-negative">
              {error}
            </p>
          )}
          <div className="flex justify-end">
            <button
              type="button"
              onClick={() => void save()}
              disabled={!settings || saving || !canWrite}
              aria-busy={saving || undefined}
              className="bz-btn-primary max-sm:w-full"
            >
              {isTr ? 'Ayarları kaydet' : 'Save settings'}
            </button>
          </div>
        </div>
      }
    >
      {!settings ? (
        !error && <p className="py-6 text-[14px] text-pn-muted">{isTr ? 'Yükleniyor' : 'Loading'}</p>
      ) : (
        <div className="space-y-4">
          <p className="text-[14px] leading-[1.55] text-pn-muted">
            {isTr
              ? 'AI taslakları bu ayarlarla ve yorumun dilinde yazılır.'
              : "AI drafts follow these settings and use the review's language."}
          </p>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            <label className="block">
              <span className="mb-1.5 block text-[14px] text-pn-ink">{isTr ? 'Ton' : 'Tone'}</span>
              <PulseSelect
                value={settings.tone}
                onChange={(v) => update('tone', v as GoogleReplySettings['tone'])}
                options={[
                  { value: 'warm', label: isTr ? 'Samimi' : 'Warm' },
                  { value: 'formal', label: isTr ? 'Resmi' : 'Formal' },
                ]}
                ariaLabel={isTr ? 'Ton' : 'Tone'}
                disabled={!canWrite}
                className="w-full"
              />
            </label>
            <label className="block">
              <span className="mb-1.5 block text-[14px] text-pn-ink">{isTr ? 'Uzunluk' : 'Length'}</span>
              <PulseSelect
                value={settings.length}
                onChange={(v) => update('length', v as GoogleReplySettings['length'])}
                options={[
                  { value: 'short', label: isTr ? 'Kısa' : 'Short' },
                  { value: 'medium', label: isTr ? 'Orta' : 'Medium' },
                  { value: 'long', label: isTr ? 'Uzun' : 'Long' },
                ]}
                ariaLabel={isTr ? 'Uzunluk' : 'Length'}
                disabled={!canWrite}
                className="w-full"
              />
            </label>
            <label className="block">
              <span className="mb-1.5 block text-[14px] text-pn-ink">{isTr ? 'Hitap (Türkçe)' : 'Address (Turkish)'}</span>
              <PulseSelect
                value={settings.addressForm}
                onChange={(v) => update('addressForm', v as GoogleReplySettings['addressForm'])}
                options={[
                  { value: 'siz', label: isTr ? 'Siz' : 'Siz (formal)' },
                  { value: 'sen', label: isTr ? 'Sen' : 'Sen (informal)' },
                ]}
                ariaLabel={isTr ? 'Hitap şekli' : 'Address form'}
                disabled={!canWrite}
                className="w-full"
              />
            </label>
          </div>

          <APSwitch
            checked={settings.useName}
            onChange={(v) => update('useName', v)}
            disabled={!canWrite}
            label={isTr ? 'Müşteriye adıyla hitap et' : 'Greet the customer by first name'}
            sublabel={isTr ? 'Google’da görünen ilk ad kullanılır, soyadı asla.' : 'Uses the first name shown on Google, never the surname.'}
          />

          <label className="block">
            <span className="mb-1.5 block text-[14px] text-pn-ink">{isTr ? 'İmza (isteğe bağlı)' : 'Signature (optional)'}</span>
            <input
              className="bz-input w-full"
              value={settings.signature}
              maxLength={MAX_SIGNATURE_LENGTH}
              onChange={(e) => update('signature', e.target.value)}
              placeholder={isTr ? 'Örnek: Moda Kahve ekibi' : 'Example: The Moda Kahve team'}
              disabled={!canWrite}
            />
          </label>

          <label className="block">
            <span className="mb-1.5 block text-[14px] text-pn-ink">{isTr ? 'Yasaklı ifadeler (isteğe bağlı)' : 'Banned phrases (optional)'}</span>
            <textarea
              className="bz-input min-h-[88px] w-full"
              value={banned}
              onChange={(e) => {
                setBanned(e.target.value);
                setDirty(true);
              }}
              placeholder={isTr ? 'Her satıra bir ifade' : 'One phrase per line'}
              disabled={!canWrite}
            />
            <span className="mt-1.5 block text-[13px] text-pn-muted">
              {isTr
                ? `En çok ${MAX_BANNED_PHRASES} ifade. Bu ifadeleri içeren yanıt gönderilmez; AI da kullanmaz.`
                : `Up to ${MAX_BANNED_PHRASES} phrases. A reply containing them cannot be sent; the AI avoids them too.`}
            </span>
          </label>

          <p className="border-t border-pn-line pt-4 text-[13px] leading-[1.55] text-pn-muted">
            {isTr
              ? 'Şablonlarınızda {ad} ve {işletme} yazarsanız yerine müşterinin ve işletmenizin adı gelir.'
              : 'In your templates, {ad} becomes the customer’s first name and {işletme} your business name.'}
          </p>
        </div>
      )}
    </Modal>
  );
}
