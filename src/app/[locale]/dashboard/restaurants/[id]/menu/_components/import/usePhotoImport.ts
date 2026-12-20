'use client';

import { createElement, useCallback, useEffect, useRef, useState, type ChangeEvent, type ReactElement } from 'react';
import { compressImage } from '@/lib/client-image';
import { mapMenuApiError } from '@/lib/menu-api-error';
import {
  IMPORT_IMAGE_MAX_EDGE,
  IMPORT_MAX_IMAGES,
  IMPORT_MAX_IMAGE_BYTES,
  IMPORT_MAX_PDF_BYTES,
  type MenuImportErrorCode,
} from '@/lib/menu-photo-import';

/** What `POST …/menu/import` answers on success. */
export interface PhotoImportResult {
  text: string;
  categories: number;
  items: number;
  unpriced: string[];
  unpricedCount: number;
  truncated: boolean;
  foreignCurrency: string | null;
}

export type PhotoImportState =
  | { phase: 'idle' }
  | { phase: 'reading'; files: number; isPdf: boolean }
  | { phase: 'error'; message: string };

const ACCEPT = 'image/*,application/pdf';

function isPdf(file: File): boolean {
  return file.type === 'application/pdf' || /\.pdf$/i.test(file.name);
}

/**
 * "Fotoğraftan menü": a hidden file input + the read request.
 *
 * `open()` clicks the input synchronously, so call it straight from a click
 * handler (iOS Safari only opens the picker inside the user's own tap).
 * Photos are shrunk in the browser first (longest edge 2576 px), then sent
 * with the menu's locale; the answer is handed to `onResult`. Nothing is
 * stored. The request can be cancelled; leaving the page cancels it too.
 */
export function usePhotoImport({
  restaurantId,
  isTr,
  onResult,
}: {
  restaurantId: string;
  isTr: boolean;
  onResult: (result: PhotoImportResult) => void;
}): {
  input: ReactElement;
  open: () => void;
  cancel: () => void;
  clearError: () => void;
  state: PhotoImportState;
} {
  const inputRef = useRef<HTMLInputElement | null>(null);
  const abortRef = useRef<AbortController | null>(null);
  const onResultRef = useRef(onResult);
  onResultRef.current = onResult;
  const [state, setState] = useState<PhotoImportState>({ phase: 'idle' });

  useEffect(() => () => abortRef.current?.abort(), []);

  const fail = useCallback(
    (code: MenuImportErrorCode | null, status = 400) =>
      setState({ phase: 'error', message: mapMenuApiError({ status, code }, isTr) }),
    [isTr],
  );

  const run = useCallback(
    async (picked: File[]) => {
      if (picked.length === 0) return;
      const pdfs = picked.filter(isPdf);
      if (pdfs.length > 0 && picked.length > 1) return fail('IMPORT_TOO_MANY_FILES');
      if (picked.length > IMPORT_MAX_IMAGES) return fail('IMPORT_TOO_MANY_FILES');
      if (pdfs.length === 1 && pdfs[0].size > IMPORT_MAX_PDF_BYTES) return fail('IMPORT_FILE_TOO_LARGE', 413);
      if (pdfs.length === 0 && picked.some((f) => !f.type.startsWith('image/') && f.type !== '')) {
        return fail('IMPORT_FILE_TYPE');
      }

      const controller = new AbortController();
      abortRef.current?.abort();
      abortRef.current = controller;
      setState({ phase: 'reading', files: picked.length, isPdf: pdfs.length === 1 });

      try {
        const prepared =
          pdfs.length === 1
            ? picked
            : await Promise.all(picked.map((f) => compressImage(f, { maxDim: IMPORT_IMAGE_MAX_EDGE, quality: 0.88 })));
        if (controller.signal.aborted) return;
        if (pdfs.length === 0 && prepared.some((f) => f.size > IMPORT_MAX_IMAGE_BYTES)) {
          return fail('IMPORT_FILE_TOO_LARGE', 413);
        }
        const body = new FormData();
        prepared.forEach((f) => body.append('files', f, f.name));
        body.append('locale', isTr ? 'tr' : 'en');
        const res = await fetch(`/api/restaurants/${restaurantId}/menu/import`, {
          method: 'POST',
          body,
          signal: controller.signal,
        });
        const data = (await res.json().catch(() => null)) as (Partial<PhotoImportResult> & { code?: string; error?: string }) | null;
        if (controller.signal.aborted) return;
        if (!res.ok || !data || typeof data.text !== 'string') {
          setState({
            phase: 'error',
            message: mapMenuApiError({ status: res.status, code: data?.code ?? null, error: data?.error ?? null }, isTr),
          });
          return;
        }
        setState({ phase: 'idle' });
        onResultRef.current({
          text: data.text,
          categories: data.categories ?? 0,
          items: data.items ?? 0,
          unpriced: Array.isArray(data.unpriced) ? data.unpriced : [],
          unpricedCount: data.unpricedCount ?? 0,
          truncated: data.truncated === true,
          foreignCurrency: typeof data.foreignCurrency === 'string' ? data.foreignCurrency : null,
        });
      } catch (err) {
        if (controller.signal.aborted) return;
        setState({ phase: 'error', message: mapMenuApiError(err as Error, isTr) });
      } finally {
        if (abortRef.current === controller) abortRef.current = null;
      }
    },
    [fail, isTr, restaurantId],
  );

  const open = useCallback(() => {
    if (abortRef.current) return;
    inputRef.current?.click();
  }, []);

  const cancel = useCallback(() => {
    abortRef.current?.abort();
    abortRef.current = null;
    setState({ phase: 'idle' });
  }, []);

  const clearError = useCallback(() => setState((s) => (s.phase === 'error' ? { phase: 'idle' } : s)), []);

  const input = createElement('input', {
    ref: inputRef,
    type: 'file',
    accept: ACCEPT,
    multiple: true,
    hidden: true,
    tabIndex: -1,
    'aria-hidden': true,
    onChange: (e: ChangeEvent<HTMLInputElement>) => {
      const files = Array.from(e.target.files ?? []);
      e.target.value = ''; // the same file can be picked again
      void run(files);
    },
  });

  return { input, open, cancel, clearError, state };
}
