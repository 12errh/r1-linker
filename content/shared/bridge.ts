import type { MediaItem } from '../../lib/types';
import type { ExtractedProduct } from '../../lib/product';

export interface BridgeSnapshot {
  media: MediaItem[];
  product: ExtractedProduct | null;
}

const REQUEST = 'R1_MEDIA_REQUEST';
const RESPONSE = 'R1_MEDIA_SNAPSHOT';

function targetOrigin(): string {
  return window.location.origin === 'null' ? '*' : window.location.origin;
}

/** Ask the MAIN-world bridge for SSR media and product state. */
export function requestBridgeSnapshot(timeout = 4000): Promise<BridgeSnapshot> {
  return new Promise((resolve) => {
    let settled = false;
    const finish = (snapshot: BridgeSnapshot): void => {
      if (settled) return;
      settled = true;
      window.removeEventListener('message', onMessage);
      resolve(snapshot);
    };

    const onMessage = (event: MessageEvent): void => {
      if (event.source !== window) return;
      const data = event.data as {
        source?: string;
        kind?: string;
        media?: MediaItem[];
        product?: ExtractedProduct | null;
      } | null;
      if (!data || data.source !== RESPONSE || data.kind !== 'SNAPSHOT') return;
      finish({
        media: Array.isArray(data.media) ? data.media : [],
        product: data.product ?? null,
      });
    };

    window.addEventListener('message', onMessage);
    window.postMessage({ source: REQUEST, kind: 'SNAPSHOT' }, targetOrigin());
    window.setTimeout(() => finish({ media: [], product: null }), timeout);
  });
}

/** Ask the page bridge to stitch an HLS playlist and download the MP4. */
export function requestHlsDownload(url: string): void {
  window.postMessage({ source: REQUEST, kind: 'HLS', url }, targetOrigin());
}

export function bridgeReady(timeout = 2500): Promise<boolean> {
  return new Promise((resolve) => {
    let settled = false;
    const finish = (ready: boolean): void => {
      if (settled) return;
      settled = true;
      window.removeEventListener('message', onMessage);
      resolve(ready);
    };
    const onMessage = (event: MessageEvent): void => {
      if (event.source !== window) return;
      const data = event.data as { source?: string; kind?: string } | null;
      if (data?.source === RESPONSE && data.kind === 'READY') finish(true);
    };
    window.addEventListener('message', onMessage);
    window.setTimeout(() => finish(false), timeout);
  });
}

/**
 * Listen for description images that the MAIN bridge fetches after the initial
 * snapshot. Returns an unsubscribe function.
 */
export function onBridgeDescription(
  handler: (media: MediaItem[]) => void,
  timeout = 20_000,
): () => void {
  let stopped = false;
  const onMessage = (event: MessageEvent): void => {
    if (event.source !== window) return;
    const data = event.data as { source?: string; kind?: string; media?: MediaItem[] } | null;
    if (!data || data.source !== RESPONSE || data.kind !== 'DESCRIPTION') return;
    if (Array.isArray(data.media) && data.media.length > 0) handler(data.media);
  };
  window.addEventListener('message', onMessage);
  const timer = window.setTimeout(() => stop(), timeout);
  const stop = (): void => {
    if (stopped) return;
    stopped = true;
    window.clearTimeout(timer);
    window.removeEventListener('message', onMessage);
  };
  return stop;
}
