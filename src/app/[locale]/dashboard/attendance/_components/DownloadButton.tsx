'use client';

import { useState } from 'react';
import { Download, Loader2 } from 'lucide-react';
import type { ReportPeriod } from '@/lib/attendance';
import type { PanelLocale } from '@/lib/attendance-panel';
import { attendanceErrorText, downloadTable } from './attendance-client';
import { COPY } from './attendance-copy';
import { exportHref } from './attendance-url';

/** "Tabloyu indir" of a period; `onError` gets the text of a refusal, or null when it starts. */
export function DownloadButton({
  locale,
  restaurantId,
  view,
  onError,
  className = '',
}: {
  locale: PanelLocale;
  restaurantId: string;
  view: { period: ReportPeriod; from: string };
  onError: (text: string | null) => void;
  className?: string;
}) {
  const [busy, setBusy] = useState(false);
  const download = async () => {
    setBusy(true);
    onError(null);
    try {
      await downloadTable(exportHref(restaurantId, view.period, view.from, locale));
    } catch (err) {
      onError(attendanceErrorText(err, locale));
    } finally {
      setBusy(false);
    }
  };
  return (
    <button type="button" className={`bz-btn ${className}`} disabled={busy} aria-busy={busy || undefined} onClick={() => void download()}>
      {busy ? <Loader2 size={16} className="animate-spin" aria-hidden="true" /> : <Download size={16} aria-hidden="true" />}
      {COPY[locale].download}
    </button>
  );
}
