import { AlertTriangle, Check, Lock, Plus, PowerOff, type LucideIcon } from 'lucide-react';
import type { PlatformLinkState } from '@/lib/platform-link-status';

type Tone = 'ok' | 'danger' | 'neutral' | 'muted';

const STATE_META: Record<PlatformLinkState, { tone: Tone; Icon: LucideIcon; tr: string; en: string }> = {
  connected: { tone: 'ok', Icon: Check, tr: 'Bağlı', en: 'Connected' },
  issue: { tone: 'danger', Icon: AlertTriangle, tr: 'Açılmıyor', en: 'Does not open' },
  missing: { tone: 'neutral', Icon: Plus, tr: 'Eklenmedi', en: 'Not added' },
  off: { tone: 'muted', Icon: PowerOff, tr: 'Kapalı', en: 'Off' },
  locked: { tone: 'muted', Icon: Lock, tr: 'Kapalı', en: 'Off' },
};

const TONE_CLASS: Record<Tone, string> = {
  ok: 'bg-pn-positive-soft text-pn-positive',
  danger: 'bg-pn-negative-soft text-pn-negative',
  neutral: 'bg-white text-pn-muted max-sm:bg-pn-canvas',
  muted: 'bg-white text-pn-muted max-sm:bg-pn-canvas',
};

export function platformStateLabel(state: PlatformLinkState, locale: 'tr' | 'en'): string {
  const meta = STATE_META[state];
  return locale === 'tr' ? meta.tr : meta.en;
}

export function PlatformStateIcon({ state, size = 12 }: { state: PlatformLinkState; size?: number }) {
  const { Icon } = STATE_META[state];
  return <Icon size={size} strokeWidth={2.2} aria-hidden="true" />;
}

/**
 * Link status pill beside a platform's name, always a word.
 * The visually hidden "Durum:" prefix gives screen readers context when the
 * pill is read on its own (e.g. inside a list row).
 */
export function PlatformStatusPill({
  state,
  locale,
  className = '',
}: {
  state: PlatformLinkState;
  locale: 'tr' | 'en';
  className?: string;
}) {
  const meta = STATE_META[state];
  const isTr = locale === 'tr';
  return (
    <span
      className={`inline-flex h-7 shrink-0 items-center whitespace-nowrap rounded-full px-3 text-[13px] font-medium leading-none ${TONE_CLASS[meta.tone]} ${className}`}
    >
      <span className="sr-only">{isTr ? 'Durum: ' : 'Status: '}</span>
      {isTr ? meta.tr : meta.en}
    </span>
  );
}

export default PlatformStatusPill;
