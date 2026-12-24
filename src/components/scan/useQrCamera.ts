'use client';

/**
 * Reads QR codes with the device camera. The browser's own reader where there
 * is one (Chrome, Edge, Android), jsQR elsewhere (iPhone, Firefox), loaded
 * only when a camera opens. The caller says whether a code is the right one:
 * a wrong one does not end the scan.
 */
import { useEffect, useRef, useState, type RefObject } from 'react';

interface BarcodeDetectorLike {
  detect(source: HTMLVideoElement): Promise<{ rawValue: string }[]>;
}
type BarcodeDetectorCtor = new (options: { formats: string[] }) => BarcodeDetectorLike;

export type CameraState = 'opening' | 'ready' | 'found' | 'denied' | 'none';

/** Longest side of the frame handed to jsQR: enough for a QR code, light on the processor. */
const FALLBACK_SIZE = 640;
/** Time between two jsQR passes; the native reader sees every frame. */
const FALLBACK_INTERVAL_MS = 140;

/** The browser can open the camera from the page (every modern phone). */
export function cameraScanSupported(): boolean {
  return typeof navigator !== 'undefined' && Boolean(navigator.mediaDevices?.getUserMedia);
}

type ReadFrame = (video: HTMLVideoElement) => Promise<string | null>;

function nativeReader(): ReadFrame | null {
  const Detector = (window as unknown as { BarcodeDetector?: BarcodeDetectorCtor }).BarcodeDetector;
  if (!Detector) return null;
  const detector = new Detector({ formats: ['qr_code'] });
  return async (video) => (await detector.detect(video))[0]?.rawValue ?? null;
}

async function ownReader(): Promise<ReadFrame> {
  const { default: jsQR } = await import('jsqr');
  const canvas = document.createElement('canvas');
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  return async (video) => {
    const [w, h] = [video.videoWidth, video.videoHeight];
    if (!ctx || !w || !h) return null;
    const scale = Math.min(1, FALLBACK_SIZE / Math.max(w, h));
    canvas.width = Math.round(w * scale);
    canvas.height = Math.round(h * scale);
    ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
    const frame = ctx.getImageData(0, 0, canvas.width, canvas.height);
    return jsQR(frame.data, frame.width, frame.height, { inversionAttempts: 'dontInvert' })?.data || null;
  };
}

/** Mounted = the camera is on. `accept` returns true for the code that was looked for. */
export function useQrCamera(accept: (value: string) => boolean): { videoRef: RefObject<HTMLVideoElement | null>; state: CameraState } {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const acceptRef = useRef(accept);
  acceptRef.current = accept;
  const [state, setState] = useState<CameraState>(() => (cameraScanSupported() ? 'opening' : 'none'));

  useEffect(() => {
    if (!cameraScanSupported()) return;
    let stream: MediaStream | null = null;
    let stopped = false;
    let raf = 0;
    let timer = 0;

    (async () => {
      try {
        const native = nativeReader();
        const readFrame = native ?? (await ownReader());
        const opened = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'environment' }, audio: false });
        stream = opened;
        const video = videoRef.current;
        // Closed while the browser was asking for the camera.
        if (!video || stopped) return opened.getTracks().forEach((track) => track.stop());
        video.srcObject = opened;
        await video.play();
        setState('ready');
        const next = () => {
          if (stopped) return;
          if (native) raf = window.requestAnimationFrame(() => void look());
          else timer = window.setTimeout(() => void look(), FALLBACK_INTERVAL_MS);
        };
        const look = async () => {
          if (stopped || !videoRef.current) return;
          // A frame that is not ready yet throws: the next one is.
          const value = await readFrame(videoRef.current).catch(() => null);
          if (value && !stopped && acceptRef.current(value)) {
            stopped = true;
            videoRef.current?.pause();
            return setState('found');
          }
          next();
        };
        void look();
      } catch {
        if (!stopped) setState('denied');
      }
    })();

    return () => {
      stopped = true;
      window.cancelAnimationFrame(raf);
      window.clearTimeout(timer);
      stream?.getTracks().forEach((track) => track.stop());
    };
  }, []);

  return { videoRef, state };
}
