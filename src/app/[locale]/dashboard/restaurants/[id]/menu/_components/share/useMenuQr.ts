'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { mapMenuApiError } from '@/lib/menu-api-error';
import { SITE_URL } from '@/lib/site';
import { menuApi } from '../data/menu-api';

export type MenuQrPreview =
  | { state: 'loading' }
  | { state: 'ready'; imageUrl: string; menuUrl: string | null; adjusted: boolean }
  | { state: 'error'; message: string };

async function describeFailure(res: Response, isTr: boolean): Promise<string> {
  const body = (await res.json().catch(() => null)) as { error?: unknown; code?: unknown } | null;
  return mapMenuApiError(
    {
      status: res.status,
      code: typeof body?.code === 'string' ? body.code : null,
      error: typeof body?.error === 'string' ? body.error : null,
    },
    isTr,
  );
}

/**
 * The menu's QR code for the share dialog and the end of the setup: an SVG
 * preview, the exact address it encodes (`X-Menu-Url`, else
 * `SITE_URL/menu/<slug>`, never `window.location.origin`) and the PNG / SVG
 * 1200 downloads named `menu-qr-<slug>.<ext>`.
 */
export function useMenuQr({
  restaurantId, slug, isTr, active = true,
}: {
  restaurantId: string;
  slug: string;
  isTr: boolean;
  /** False: nothing is requested yet. */
  active?: boolean;
}) {
  const [preview, setPreview] = useState<MenuQrPreview>({ state: 'loading' });
  const [attempt, setAttempt] = useState(0);
  const [downloading, setDownloading] = useState<'png' | 'svg' | null>(null);
  const [downloaded, setDownloaded] = useState<'png' | 'svg' | null>(null);
  const [downloadError, setDownloadError] = useState<string | null>(null);
  const timers = useRef<number[]>([]);

  useEffect(() => {
    const pending = timers.current;
    return () => pending.forEach((t) => window.clearTimeout(t));
  }, []);

  useEffect(() => {
    if (!active) return;
    const controller = new AbortController();
    let objectUrl: string | null = null;
    setPreview({ state: 'loading' });
    (async () => {
      try {
        const res = await fetch(menuApi(restaurantId, isTr).qrUrl({ format: 'svg', width: 400 }), { signal: controller.signal });
        if (!res.ok) {
          setPreview({ state: 'error', message: await describeFailure(res, isTr) });
          return;
        }
        const svg = await res.text();
        objectUrl = URL.createObjectURL(new Blob([svg], { type: 'image/svg+xml' }));
        setPreview({
          state: 'ready',
          imageUrl: objectUrl,
          menuUrl: res.headers.get('X-Menu-Url'),
          adjusted: res.headers.get('X-Qr-Color-Adjusted') === '1',
        });
      } catch (e) {
        if ((e as Error).name === 'AbortError') return;
        setPreview({ state: 'error', message: mapMenuApiError(e as Error, isTr) });
      }
    })();
    return () => {
      controller.abort();
      if (objectUrl) URL.revokeObjectURL(objectUrl);
    };
  }, [restaurantId, isTr, attempt, active]);

  const later = useCallback((fn: () => void, ms: number) => {
    timers.current.push(window.setTimeout(fn, ms));
  }, []);

  const download = useCallback(
    async (format: 'png' | 'svg') => {
      setDownloading(format);
      setDownloadError(null);
      try {
        const res = await fetch(menuApi(restaurantId, isTr).qrUrl({ format, width: 1200 }));
        if (!res.ok) {
          setDownloadError(await describeFailure(res, isTr));
          return;
        }
        const url = URL.createObjectURL(await res.blob());
        const link = document.createElement('a');
        link.href = url;
        link.download = `menu-qr-${slug}.${format}`;
        document.body.appendChild(link);
        link.click();
        link.remove();
        // Revoking at once can cancel the download in some browsers.
        window.setTimeout(() => URL.revokeObjectURL(url), 2000);
        setDownloaded(format);
        later(() => setDownloaded(null), 2500);
      } catch (e) {
        setDownloadError(mapMenuApiError(e as Error, isTr));
      } finally {
        setDownloading(null);
      }
    },
    [restaurantId, slug, isTr, later],
  );

  return {
    preview,
    menuUrl: (preview.state === 'ready' && preview.menuUrl) || `${SITE_URL}/menu/${slug}`,
    retry: () => setAttempt((n) => n + 1),
    download,
    downloading,
    downloaded,
    downloadError,
    dismissDownloadError: () => setDownloadError(null),
  };
}
