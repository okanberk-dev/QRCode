'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { readMenuDesign, type MenuDesignId } from '@/lib/menu-design';
import {
  beginThemeSave, createThemeSync, isThemeDirty, rebaseThemeDraft, settleThemeSave, themeDiff,
  withDesign, withDesignRestored, withOption, withoutOptions, withTagline,
  type ThemeSyncState, type ThemeValues,
} from '../menu-theme';
import type { MenuData, RestaurantShape } from '../menu-types';
import { menuApi } from './menu-api';
import type { UndoRun } from './useMenuActions';
import type { PhotoUploadResult } from './usePhotoUpload';
import { useSerialQueue } from './useSerialQueue';

const ACCESS_CODES = new Set(['forbidden_role', 'MENU_MODULE_DISABLED']);

export type ApplyResult = { ok: true; undo?: UndoRun } | { ok: false; message: string };

export interface ThemeDraft {
  /** What customers see now (the restaurant row). */
  applied: ThemeValues;
  /** What the preview shows: `applied` plus the owner's unapplied choices. */
  draft: ThemeValues;
  /** `Uygula` would send something. */
  dirty: boolean;
  /** Pick a design; its options start at their defaults, the tagline stays. Returns whether options were dropped. */
  setDesign: (id: MenuDesignId) => boolean;
  /** Bring back the design from before the last option-dropping `setDesign` (local only). */
  restoreDesign: () => void;
  setOption: (key: string, value: string) => void;
  /** Every option back to the design default; the tagline stays. */
  resetOptions: () => void;
  /** Raw tagline as typed (sanitised here; empty removes it). */
  setTagline: (text: string) => void;
  /** Swatch, custom colour (rAF-throttled: the native picker fires on every pixel) or `null` = default. */
  setAccent: (hex: string | null) => void;
  /** Upload → the draft holds the stored image; nothing is saved to the menu yet. */
  setLogoFile: (file: File) => Promise<void>;
  removeLogo: () => void;
  logoUploading: boolean;
  /** Upload → the draft holds the stored cover; nothing is saved to the menu yet. */
  setCoverFile: (file: File) => Promise<void>;
  removeCover: () => void;
  coverUploading: boolean;
  /** A logo or cover upload is running (Apply waits for it). */
  uploading: boolean;
  error: string | null;
  clearError: () => void;
  /** One PATCH with only the changed keys. The caller toasts `themeApplied` with the returned undo. */
  apply: () => Promise<ApplyResult>;
  /** Back to the applied values. */
  discard: () => void;
  applying: boolean;
  /** Theme requests queued or in flight (leave guard). */
  pending: number;
}

const appliedOf = (r: RestaurantShape): ThemeValues => ({
  menuAccentColor: r.menuAccentColor,
  menuLogoUrl: r.menuLogoUrl,
  menuDesign: readMenuDesign(r.menuDesign),
  menuCoverUrl: r.menuCoverUrl ?? null,
});

/**
 * What the server answered for a successful PATCH, as the values ThemeSync
 * confirms: the sent patch, with `menuAccentColor` and `menuDesign`
 * replaced by the response's canonical values (normalised hex,
 * normalised design). Only keys that were sent are confirmed.
 */
function canonicalPatch(patch: Partial<ThemeValues>, data: Record<string, unknown> | null): Partial<ThemeValues> {
  const out: Partial<ThemeValues> = { ...patch };
  if (!data) return out;
  if ('menuAccentColor' in patch && 'menuAccentColor' in data) {
    out.menuAccentColor = typeof data.menuAccentColor === 'string' ? data.menuAccentColor : null;
  }
  if ('menuDesign' in patch && 'menuDesign' in data) out.menuDesign = readMenuDesign(data.menuDesign);
  return out;
}

/**
 * Local design draft (spec §7.11, fixed decision 3; menu-design-final §11):
 * design, options, tagline, accent colour, logo and cover change only the
 * preview until "Uygula". Browsing sends no PATCH; Apply
 * sends one PATCH with exactly the changed fields; its undo PATCHes the
 * previous applied values back. Both go through the `theme` queue key and the
 * `ThemeSync` bookkeeping (`menu-theme.ts`), so an old answer can never write
 * an old value over a newer one. The draft follows the applied values while it
 * is clean (an undo, a refetch); a dirty draft is never overwritten.
 */
export function useThemeDraft({
  restaurantId, isTr, restaurant, menu, upload, onAccessLost,
}: {
  restaurantId: string;
  isTr: boolean;
  restaurant: RestaurantShape;
  menu: { setMenu: (fn: (m: MenuData) => MenuData) => void; touchLocal: () => void };
  upload: (file: File, kind: 'item' | 'logo' | 'cover') => Promise<PhotoUploadResult>;
  onAccessLost: () => void;
}): ThemeDraft {
  const { menuAccentColor, menuLogoUrl, menuDesign, menuCoverUrl } = restaurant;
  const applied = useMemo<ThemeValues>(
    () => ({
      menuAccentColor,
      menuLogoUrl,
      menuDesign: readMenuDesign(menuDesign),
      menuCoverUrl: menuCoverUrl ?? null,
    }),
    [menuAccentColor, menuLogoUrl, menuDesign, menuCoverUrl],
  );
  const [draft, setDraft] = useState<ThemeValues>(() => appliedOf(restaurant));
  const [logoUploading, setLogoUploading] = useState(false);
  const [coverUploading, setCoverUploading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [applying, setApplying] = useState(false);
  const { enqueue, pending } = useSerialQueue();

  const latest = useRef({ applied, draft });
  latest.current = { applied, draft };
  const env = useRef({ restaurantId, isTr, menu, upload, onAccessLost });
  env.current = { restaurantId, isTr, menu, upload, onAccessLost };

  // The draft follows the applied values (undo of Apply, refetch) key by key:
  // what the owner did not touch follows, what they edited stays.
  const prevApplied = useRef(applied);
  useEffect(() => {
    const before = prevApplied.current;
    prevApplied.current = applied;
    if (before === applied) return;
    setDraft((d) => rebaseThemeDraft(before, applied, d));
  }, [applied]);

  // ── accent: one state update per frame while the native picker is dragged ──
  const accentFrame = useRef(0);
  const accentNext = useRef<string | null>(null);
  useEffect(() => () => cancelAnimationFrame(accentFrame.current), []);
  const setAccent = useCallback((hex: string | null) => {
    accentNext.current = hex;
    if (accentFrame.current) return;
    accentFrame.current = requestAnimationFrame(() => {
      accentFrame.current = 0;
      const value = accentNext.current;
      setDraft((d) => (d.menuAccentColor === value ? d : { ...d, menuAccentColor: value }));
    });
  }, []);

  // ── design + options + tagline ──
  const beforeDesign = useRef<Pick<ThemeValues, 'menuDesign'> | null>(null);
  const setDesign = useCallback((id: MenuDesignId) => {
    const current = latest.current.draft;
    const r = withDesign(current, id);
    if (r.values === current) return false;
    beforeDesign.current = r.dropped ? { menuDesign: current.menuDesign } : null;
    setDraft((d) => ({ ...d, menuDesign: r.values.menuDesign }));
    return r.dropped;
  }, []);
  const restoreDesign = useCallback(() => {
    const before = beforeDesign.current;
    beforeDesign.current = null;
    if (before) setDraft((d) => withDesignRestored(d, before));
  }, []);
  const setOption = useCallback((key: string, value: string) => {
    beforeDesign.current = null;
    setDraft((d) => withOption(d, key, value));
  }, []);
  const resetOptions = useCallback(() => {
    beforeDesign.current = null;
    setDraft((d) => withoutOptions(d));
  }, []);
  const setTagline = useCallback((text: string) => {
    setDraft((d) => withTagline(d, text));
  }, []);

  // ── logo: upload only; the latest pick wins ──
  const logoSeq = useRef(0);
  const setLogoFile = useCallback(async (file: File) => {
    const seq = ++logoSeq.current;
    setLogoUploading(true);
    setError(null);
    const r = await env.current.upload(file, 'logo');
    if (seq !== logoSeq.current) return;
    setLogoUploading(false);
    if (!r.ok) {
      setError(r.message);
      return;
    }
    setDraft((d) => ({ ...d, menuLogoUrl: r.url }));
  }, []);
  const removeLogo = useCallback(() => {
    logoSeq.current += 1;
    setLogoUploading(false);
    setDraft((d) => (d.menuLogoUrl === null ? d : { ...d, menuLogoUrl: null }));
  }, []);

  // ── cover: its own sequence guard; remove cancels an in-flight upload ──
  const coverSeq = useRef(0);
  const setCoverFile = useCallback(async (file: File) => {
    const seq = ++coverSeq.current;
    setCoverUploading(true);
    setError(null);
    const r = await env.current.upload(file, 'cover');
    if (seq !== coverSeq.current) return;
    setCoverUploading(false);
    if (!r.ok) {
      setError(r.message);
      return;
    }
    setDraft((d) => ({ ...d, menuCoverUrl: r.url }));
  }, []);
  const removeCover = useCallback(() => {
    coverSeq.current += 1;
    setCoverUploading(false);
    setDraft((d) => (d.menuCoverUrl === null ? d : { ...d, menuCoverUrl: null }));
  }, []);

  // ── Apply / undo of Apply ──
  const sync = useRef<ThemeSyncState | null>(null);
  const runPatch = useCallback(
    async (patch: Partial<ThemeValues>): Promise<{ ok: true } | { ok: false; message: string }> => {
      if (!sync.current || sync.current.inFlight === 0) sync.current = createThemeSync(latest.current.applied);
      const begun = beginThemeSave(sync.current);
      sync.current = begun.state;
      const { restaurantId: id, isTr: tr } = env.current;
      const r = await enqueue('theme', () => menuApi(id, tr).patchTheme(patch));
      const confirmedPatch = r.ok ? canonicalPatch(patch, r.data as Record<string, unknown> | null) : patch;
      const settled = settleThemeSave(sync.current ?? begun.state, begun.seq, confirmedPatch, r.ok);
      sync.current = settled.state;
      const confirmed = settled.ui;
      if (confirmed) {
        env.current.menu.setMenu((m) => ({ ...m, restaurant: { ...m.restaurant, ...confirmed } }));
      }
      if (r.ok) {
        // The theme route stamps `menu_updated_at` but does not return it.
        env.current.menu.touchLocal();
        return { ok: true };
      }
      if (r.code && ACCESS_CODES.has(r.code)) env.current.onAccessLost();
      return { ok: false, message: r.message };
    },
    [enqueue],
  );

  const apply = useCallback(async (): Promise<ApplyResult> => {
    const before = latest.current.applied;
    const diff = themeDiff(before, latest.current.draft);
    const keys = Object.keys(diff) as (keyof ThemeValues)[];
    if (keys.length === 0) return { ok: true };
    setApplying(true);
    setError(null);
    const r = await runPatch(diff);
    setApplying(false);
    if (!r.ok) {
      setError(r.message);
      return r;
    }
    const previous: Partial<ThemeValues> = {};
    for (const key of keys) (previous as Record<string, unknown>)[key] = before[key];
    const undo: UndoRun = async () => {
      const u = await runPatch(previous);
      return u.ok ? { ok: true } : { ok: false, message: u.message };
    };
    return { ok: true, undo };
  }, [runPatch]);

  const discard = useCallback(() => {
    logoSeq.current += 1;
    coverSeq.current += 1;
    beforeDesign.current = null;
    setLogoUploading(false);
    setCoverUploading(false);
    setError(null);
    setDraft(latest.current.applied);
  }, []);

  const clearError = useCallback(() => setError(null), []);

  return {
    applied,
    draft,
    dirty: isThemeDirty(applied, draft),
    setDesign,
    restoreDesign,
    setOption,
    resetOptions,
    setTagline,
    setAccent,
    setLogoFile,
    removeLogo,
    logoUploading,
    setCoverFile,
    removeCover,
    coverUploading,
    uploading: logoUploading || coverUploading,
    error,
    clearError,
    apply,
    discard,
    applying,
    pending,
  };
}
