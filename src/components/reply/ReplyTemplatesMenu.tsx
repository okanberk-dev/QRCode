'use client';

import { useCallback, useState } from 'react';
import { BookmarkPlus, FileText, Settings2, Trash2 } from 'lucide-react';
import { Modal } from '@/components/ui';
import { PulseMenu, PulseMenuDivider, PulseMenuItem, PulseMenuLabel } from '@/components/ui/PulseMenu';
import { blockedReplyMessage, issuesFromBody } from './ReplyRiskNotice';

interface Template {
  id: string;
  title: string;
  body: string;
}

interface Props {
  locale: 'tr' | 'en';
  /** Current composer text — offered as "save as template". */
  draft: string;
  /** Puts the template into the composer. */
  onInsert: (text: string) => void;
  /** Extra classes for the trigger (e.g. a 44px touch target on phones). */
  triggerClassName?: string;
}

/**
 * Saved reply templates of the workspace (owner + team), next to the reply
 * box. Loaded on first open; every save passes the reply risk gate on the
 * server (§48), so an inserted template can always be sent.
 */
export function ReplyTemplatesMenu({ locale, draft, onInsert, triggerClassName = '' }: Props) {
  const isTr = locale === 'tr';
  const [templates, setTemplates] = useState<Template[] | null>(null);
  const [loadError, setLoadError] = useState(false);
  const [manageOpen, setManageOpen] = useState(false);
  const [title, setTitle] = useState('');
  const [body, setBody] = useState('');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoadError(false);
    try {
      const res = await fetch('/api/reply-templates');
      if (!res.ok) throw new Error(String(res.status));
      const data = await res.json();
      setTemplates(Array.isArray(data?.data) ? data.data : []);
    } catch {
      setLoadError(true);
    }
  }, []);

  const openManage = (prefill: string) => {
    setTitle('');
    setBody(prefill);
    setError(null);
    setManageOpen(true);
    if (templates === null) void load();
  };

  const save = async () => {
    if (saving) return;
    if (!title.trim() || !body.trim()) {
      setError(isTr ? 'Şablonun adını ve metnini yazın.' : 'Write the name and the text of the template.');
      return;
    }
    setSaving(true);
    setError(null);
    try {
      const res = await fetch('/api/reply-templates', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ title: title.trim(), body: body.trim() }),
      });
      const data = await res.json().catch(() => null);
      if (res.ok && data?.data) {
        setTemplates((list) => [data.data as Template, ...(list ?? [])]);
        setTitle('');
        setBody('');
      } else if (data?.error === 'content_blocked') {
        setError(blockedReplyMessage(issuesFromBody(data), locale));
      } else if (data?.error === 'limit_reached') {
        setError(isTr ? 'En fazla 50 şablon kaydedebilirsiniz.' : 'You can save up to 50 templates.');
      } else if (res.status === 403) {
        setError(isTr ? 'Şablon kaydetme yetkiniz yok.' : 'You are not allowed to save templates.');
      } else {
        setError(isTr ? 'Şablon kaydedilemedi.' : 'The template could not be saved.');
      }
    } catch {
      setError(isTr ? 'Bağlantı kurulamadı. Yeniden deneyin.' : 'Could not connect. Try again.');
    } finally {
      setSaving(false);
    }
  };

  const remove = async (id: string) => {
    const before = templates;
    setTemplates((list) => (list ?? []).filter((t) => t.id !== id));
    const res = await fetch(`/api/reply-templates/${id}`, { method: 'DELETE' }).catch(() => null);
    if (!res?.ok) {
      setTemplates(before);
      setError(isTr ? 'Şablon silinemedi.' : 'The template could not be deleted.');
    }
  };

  // Fintora grey pill on a white surface; a caller on a grey row passes its
  // own `bg-*` (e.g. `bg-white`) through `triggerClassName`.
  const triggerBg = /(^|\s)bg-/.test(triggerClassName) ? '' : 'bg-pn-canvas hover:bg-pn-line';
  const triggerHeight = /(^|\s)min-h-/.test(triggerClassName) ? '' : 'min-h-11 sm:min-h-9';

  return (
    <>
      <PulseMenu
        className="min-w-[240px] max-w-[320px]"
        onOpenChange={(open) => {
          if (open && templates === null) void load();
        }}
        trigger={
          <button
            type="button"
            // Plain pill (not bz-btn): on phones the panel forces every bz-btn
            // inside a card to white, which would vanish on a white row.
            className={`inline-flex items-center gap-1.5 rounded-full text-[13px] font-medium text-pn-ink transition-colors duration-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-pn-accent active:scale-[.97] ${
              /(^|\s)px-/.test(triggerClassName) ? '' : 'px-3.5'
            } ${triggerHeight} ${triggerBg} ${triggerClassName}`}
          >
            <FileText size={14} aria-hidden="true" />
            {isTr ? 'Şablonlar' : 'Templates'}
          </button>
        }
      >
        <PulseMenuLabel>{isTr ? 'Kayıtlı yanıtlar' : 'Saved replies'}</PulseMenuLabel>
        {templates === null && !loadError && (
          <PulseMenuItem disabled>{isTr ? 'Yükleniyor' : 'Loading'}</PulseMenuItem>
        )}
        {loadError && (
          <PulseMenuItem onSelect={() => void load()}>
            {isTr ? 'Okunamadı, yeniden dene' : 'Could not load, try again'}
          </PulseMenuItem>
        )}
        {templates?.length === 0 && (
          <PulseMenuItem disabled>{isTr ? 'Henüz şablon yok' : 'No templates yet'}</PulseMenuItem>
        )}
        {templates?.map((t) => (
          <PulseMenuItem key={t.id} onSelect={() => onInsert(t.body)}>
            <span className="truncate">{t.title}</span>
          </PulseMenuItem>
        ))}
        <PulseMenuDivider />
        <PulseMenuItem
          icon={<BookmarkPlus size={14} />}
          disabled={!draft.trim()}
          onSelect={() => openManage(draft.trim())}
        >
          {isTr ? 'Bu yanıtı şablon yap' : 'Save this reply as a template'}
        </PulseMenuItem>
        <PulseMenuItem icon={<Settings2 size={14} />} onSelect={() => openManage('')}>
          {isTr ? 'Şablonları yönet' : 'Manage templates'}
        </PulseMenuItem>
      </PulseMenu>

      {manageOpen && (
        <Modal
          title={isTr ? 'Yanıt şablonları' : 'Reply templates'}
          onClose={() => setManageOpen(false)}
          size={560}
        >
          <div className="space-y-3">
            <label className="block text-[14px] text-pn-ink">
              {isTr ? 'Şablon adı' : 'Template name'}
              <input
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                maxLength={80}
                className="bz-input mt-1.5 w-full"
                placeholder={isTr ? 'örn. Gecikme özrü' : 'e.g. Delay apology'}
              />
            </label>
            <label className="block text-[14px] text-pn-ink">
              {isTr ? 'Metin' : 'Text'}
              <textarea
                value={body}
                onChange={(e) => setBody(e.target.value)}
                maxLength={2000}
                rows={4}
                className="bz-input mt-1.5 w-full"
              />
            </label>
            {error && <p className="text-[14px] text-pn-negative" role="alert">{error}</p>}
            <div className="flex justify-end">
              <button
                type="button"
                onClick={() => void save()}
                disabled={saving}
                aria-busy={saving || undefined}
                className="bz-btn-primary"
              >
                {isTr ? 'Şablonu kaydet' : 'Save template'}
              </button>
            </div>
            <ul className="divide-y divide-pn-line border-t border-pn-line">
              {(templates ?? []).map((t) => (
                <li key={t.id} className="flex items-start justify-between gap-3 py-2.5">
                  <div className="min-w-0">
                    <p className="truncate text-[15px] font-medium text-pn-ink">{t.title}</p>
                    <p className="line-clamp-2 text-[14px] text-pn-muted">{t.body}</p>
                  </div>
                  <button
                    type="button"
                    onClick={() => void remove(t.id)}
                    className="pn-quiet-btn -mr-3 !text-pn-negative"
                    aria-label={isTr ? `${t.title} şablonunu sil` : `Delete ${t.title}`}
                  >
                    <Trash2 size={17} aria-hidden="true" />
                  </button>
                </li>
              ))}
            </ul>
          </div>
        </Modal>
      )}
    </>
  );
}
