'use client';

import { useCallback, useEffect, useState } from 'react';

/**
 * Panel notifications for this browser (CLAUDE.md §66). Registers
 * /panel-sw.js with scope /<locale>/dashboard, subscribes with the server's
 * VAPID key and saves the subscription for the signed-in panel user.
 *
 * States:
 *   checking     – reading browser + server state
 *   unsupported  – no service worker / push in this browser
 *   ios_install  – iPhone / iPad Safari: add the panel to the home screen first
 *   unavailable  – server has no push key, or an admin session (not a panel user)
 *   denied       – the browser blocks notifications for this site
 *   off / on     – this browser is not / is subscribed for this user
 *   busy         – a request is running
 *   error        – the last action failed
 */
export type PanelPushState =
  | 'checking'
  | 'unsupported'
  | 'ios_install'
  | 'unavailable'
  | 'denied'
  | 'off'
  | 'on'
  | 'busy'
  | 'error';

export type PanelPushTestResult = 'sent' | 'none' | 'limit' | 'error';

function applicationServerKey(base64url: string): Uint8Array {
  const pad = '='.repeat((4 - (base64url.length % 4)) % 4);
  const raw = atob((base64url + pad).replace(/-/g, '+').replace(/_/g, '/'));
  const out = new Uint8Array(raw.length);
  for (let i = 0; i < raw.length; i++) out[i] = raw.charCodeAt(i);
  return out;
}

function isIosBrowser(): boolean {
  const ua = navigator.userAgent;
  const iPadOs = navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1;
  return /iPhone|iPad|iPod/i.test(ua) || iPadOs;
}

function isStandalone(): boolean {
  return (
    (navigator as Navigator & { standalone?: boolean }).standalone === true ||
    window.matchMedia?.('(display-mode: standalone)').matches === true
  );
}

export function panelPushScope(locale: 'tr' | 'en'): string {
  return `/${locale}/dashboard`;
}

export function usePanelPush(locale: 'tr' | 'en') {
  const [state, setState] = useState<PanelPushState>('checking');
  const [publicKey, setPublicKey] = useState<string | null>(null);
  const scope = panelPushScope(locale);

  useEffect(() => {
    let cancelled = false;
    const supported =
      typeof window !== 'undefined' &&
      'serviceWorker' in navigator &&
      'PushManager' in window &&
      'Notification' in window;
    if (!supported) {
      setState(typeof window !== 'undefined' && isIosBrowser() && !isStandalone() ? 'ios_install' : 'unsupported');
      return;
    }
    (async () => {
      try {
        const res = await fetch('/api/notifications/push', { cache: 'no-store' });
        if (!res.ok) throw new Error('status');
        const body = (await res.json()) as { available?: boolean; publicKey?: string | null; userOnly?: boolean };
        if (cancelled) return;
        if (!body.available || !body.publicKey || body.userOnly) {
          setState('unavailable');
          return;
        }
        setPublicKey(body.publicKey);
        if (Notification.permission === 'denied') {
          setState('denied');
          return;
        }
        const reg = await navigator.serviceWorker.getRegistration(scope);
        const sub = await reg?.pushManager.getSubscription();
        if (!sub || Notification.permission !== 'granted') {
          if (!cancelled) setState('off');
          return;
        }
        // The browser may be subscribed for another panel user: ask the server.
        const check = await fetch('/api/notifications/push', {
          method: 'PUT',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ endpoint: sub.endpoint }),
        });
        const saved = check.ok ? ((await check.json()) as { subscribed?: boolean }).subscribed === true : false;
        if (!cancelled) setState(saved ? 'on' : 'off');
      } catch {
        if (!cancelled) setState('off');
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [scope]);

  const enable = useCallback(async (): Promise<boolean> => {
    if (!publicKey) return false;
    setState('busy');
    try {
      // First await inside the tap (iOS asks for it this way).
      const permission = await Notification.requestPermission();
      if (permission !== 'granted') {
        setState(permission === 'denied' ? 'denied' : 'off');
        return false;
      }
      await navigator.serviceWorker.register('/panel-sw.js', { scope });
      const reg = await navigator.serviceWorker.ready;
      const key = applicationServerKey(publicKey) as BufferSource;
      let sub = await reg.pushManager.getSubscription();
      if (!sub) {
        sub = await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: key });
      }
      const json = sub.toJSON();
      let res = await fetch('/api/notifications/push', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ endpoint: json.endpoint, keys: { p256dh: json.keys?.p256dh, auth: json.keys?.auth }, locale }),
      });
      if (res.status === 400) {
        // An old subscription made with another key: start over once.
        await sub.unsubscribe().catch(() => undefined);
        sub = await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: key });
        const fresh = sub.toJSON();
        res = await fetch('/api/notifications/push', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ endpoint: fresh.endpoint, keys: { p256dh: fresh.keys?.p256dh, auth: fresh.keys?.auth }, locale }),
        });
      }
      if (!res.ok) throw new Error('subscribe');
      setState('on');
      return true;
    } catch {
      setState('error');
      return false;
    }
  }, [publicKey, scope, locale]);

  const disable = useCallback(async () => {
    setState('busy');
    try {
      const reg = await navigator.serviceWorker.getRegistration(scope);
      const sub = await reg?.pushManager.getSubscription();
      if (sub) {
        await fetch('/api/notifications/push', {
          method: 'DELETE',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ endpoint: sub.endpoint }),
        });
        await sub.unsubscribe().catch(() => undefined);
      }
      setState('off');
    } catch {
      setState('error');
    }
  }, [scope]);

  const sendTest = useCallback(async (): Promise<PanelPushTestResult> => {
    try {
      const res = await fetch('/api/notifications/push/test', { method: 'POST' });
      if (res.status === 429) return 'limit';
      if (!res.ok) return 'error';
      const body = (await res.json()) as { sent?: number };
      return (body.sent ?? 0) > 0 ? 'sent' : 'none';
    } catch {
      return 'error';
    }
  }, []);

  return { state, enable, disable, sendTest };
}

/**
 * Sign-out helper: removes this browser's subscription for the signed-in
 * user and unsubscribes the browser. Best effort, at most ~1.5 s, never
 * throws — sign-out must not wait on push services.
 */
export async function forgetPanelPushOnThisDevice(locale: 'tr' | 'en'): Promise<void> {
  if (typeof navigator === 'undefined' || !('serviceWorker' in navigator)) return;
  const work = (async () => {
    const reg = await navigator.serviceWorker.getRegistration(panelPushScope(locale));
    const sub = await reg?.pushManager.getSubscription();
    if (!sub) return;
    await fetch('/api/notifications/push', {
      method: 'DELETE',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ endpoint: sub.endpoint }),
    }).catch(() => undefined);
    await sub.unsubscribe().catch(() => undefined);
  })().catch(() => undefined);
  await Promise.race([work, new Promise((resolve) => setTimeout(resolve, 1500))]);
}
