'use client';

// What a customer can set up for their card on this phone (CLAUDE.md §61):
// the home screen, notifications, their Buaze account. State and actions
// only; the page and its option sheets show them.
import { useCallback, useEffect, useRef, useState } from 'react';
import { haptic } from '@/lib/loyalty-sound';

function isIos(): boolean {
  const ua = navigator.userAgent;
  return /iPhone|iPad|iPod/i.test(ua) || (/Macintosh/.test(ua) && navigator.maxTouchPoints > 1);
}

function onHomeScreen(): boolean {
  return window.matchMedia('(display-mode: standalone)').matches || (navigator as Navigator & { standalone?: boolean }).standalone === true;
}

// ─── home screen ─────────────────────────────────────────────────────────

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>;
}

/** `prompt`: the browser asks by itself; `steps`: the customer does it by hand (iPhone); null: already there or not possible. */
export function useHomeScreen(): { way: 'prompt' | 'steps' | null; ask: () => Promise<void> } {
  const [way, setWay] = useState<'prompt' | 'steps' | null>(null);
  const event = useRef<BeforeInstallPromptEvent | null>(null);

  useEffect(() => {
    if (onHomeScreen()) return;
    if (isIos()) setWay('steps');
    const onPrompt = (e: Event) => {
      e.preventDefault();
      event.current = e as BeforeInstallPromptEvent;
      setWay('prompt');
    };
    const onInstalled = () => setWay(null);
    window.addEventListener('beforeinstallprompt', onPrompt);
    window.addEventListener('appinstalled', onInstalled);
    return () => {
      window.removeEventListener('beforeinstallprompt', onPrompt);
      window.removeEventListener('appinstalled', onInstalled);
    };
  }, []);

  const ask = useCallback(async () => {
    await event.current?.prompt();
    // The browser lets one event be used once, whatever the answer was.
    setWay(null);
  }, []);

  return { way, ask };
}

// ─── notifications ───────────────────────────────────────────────────────

const PUSH_FLAG = 'buaze:push:';

function applicationServerKey(base64url: string): Uint8Array {
  const pad = '='.repeat((4 - (base64url.length % 4)) % 4);
  const raw = atob((base64url + pad).replace(/-/g, '+').replace(/_/g, '/'));
  return Uint8Array.from(raw, (c) => c.charCodeAt(0));
}

/** `install-first`: an iPhone allows notifications only for a card on the home screen. */
export type PushState = 'unsupported' | 'install-first' | 'blocked' | 'off' | 'on';

/**
 * Web Push through the /l/ service worker. Two kinds of message only
 * (reward ready, birthday gift). One browser subscription serves every card
 * on the phone, so turning it off removes only this card.
 */
export function useCardPush(token: string, pushKey: string | null) {
  const [state, setState] = useState<PushState>('unsupported');
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);
  const api = `/api/public/loyalty/card/${token}/push`;

  useEffect(() => {
    if (!pushKey) return;
    if (!('serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window)) {
      if (isIos() && !onHomeScreen()) setState('install-first');
      return;
    }
    if (Notification.permission === 'denied') {
      setState('blocked');
      return;
    }
    const read = async () => {
      const reg = await navigator.serviceWorker.getRegistration('/l/');
      const sub = await reg?.pushManager.getSubscription();
      const mine = window.localStorage.getItem(PUSH_FLAG + token) === '1';
      return sub && mine && Notification.permission === 'granted' ? 'on' : 'off';
    };
    read().then(setState, () => setState('off'));
  }, [pushKey, token]);

  const run = async (work: () => Promise<PushState>) => {
    setBusy(true);
    setFailed(false);
    try {
      setState(await work());
    } catch {
      setFailed(true);
    }
    setBusy(false);
  };

  const turnOn = () =>
    run(async () => {
      // First call inside the tap: iPhones ask only then.
      const permission = await Notification.requestPermission();
      if (permission !== 'granted') return permission === 'denied' ? 'blocked' : 'off';
      await navigator.serviceWorker.register('/l/sw.js', { scope: '/l/' });
      const reg = await navigator.serviceWorker.ready;
      const sub =
        (await reg.pushManager.getSubscription()) ??
        (await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: applicationServerKey(pushKey!) as BufferSource }));
      const { endpoint, keys } = sub.toJSON();
      const res = await fetch(api, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ endpoint, keys: { p256dh: keys?.p256dh, auth: keys?.auth } }),
      });
      if (!res.ok) throw new Error('subscribe');
      window.localStorage.setItem(PUSH_FLAG + token, '1');
      haptic(12);
      return 'on';
    });

  const turnOff = () =>
    run(async () => {
      const reg = await navigator.serviceWorker.getRegistration('/l/');
      const sub = await reg?.pushManager.getSubscription();
      if (sub) {
        await fetch(api, { method: 'DELETE', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ endpoint: sub.endpoint }) });
      }
      window.localStorage.removeItem(PUSH_FLAG + token);
      return 'off';
    });

  return { state, busy, failed, turnOn, turnOff };
}

// ─── Buaze account ───────────────────────────────────────────────────────

export type LinkResult = 'done' | 'verify' | 'wrong-digits' | 'taken' | 'too-many' | 'error';

/** Puts the card into the signed-in customer's account; a card with a phone asks for its last 4 digits first. */
export async function linkCard(token: string, last4?: string): Promise<LinkResult> {
  try {
    const res = await fetch('/api/customer/cards/link', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ token, last4 }),
    });
    if (res.ok) return 'done';
    const { code } = (await res.json()) as { code?: string };
    if (code === 'CARD_VERIFY_REQUIRED') return 'verify';
    if (code === 'WRONG_DIGITS') return 'wrong-digits';
    if (code === 'CARD_IN_OTHER_ACCOUNT' || code === 'ACCOUNT_HAS_CARD') return 'taken';
    return code === 'RATE_LIMIT' ? 'too-many' : 'error';
  } catch {
    return 'error';
  }
}
