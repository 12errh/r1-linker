import { collectMediaFromValue, imagesFromHtml } from '../../lib/media-extract';
import { extractProductFromPayloads } from '../../lib/product';
import type { MediaItem } from '../../lib/types';

/**
 * MAIN-world bridge for AliExpress product pages.
 *
 * Runs in the page's JavaScript context so it can read SSR globals and observe
 * media/product requests. It only reads and forwards URLs and compact product
 * data; it never mutates page state. The isolated content script asks for a
 * snapshot over window.postMessage.
 */

const REQUEST = 'R1_MEDIA_REQUEST';
const RESPONSE = 'R1_MEDIA_SNAPSHOT';
const HLS_REQUEST = 'R1_HLS_DOWNLOAD';

interface BridgeWindow extends Window {
  __R1_MEDIA_BRIDGE__?: boolean;
  __INIT_DATA_CALLBACK__?: unknown;
  __INIT_DATA__?: unknown;
  _d_c_?: { DCData?: unknown };
  runParams?: { data?: unknown } | unknown;
  lib?: { mtop?: unknown };
}

const seenVideoUrls = new Set<string>();
const capturedPayloads: unknown[] = [];
const fetchedDescriptionUrls = new Set<string>();
let initDataPayload: unknown = null;
let initDataCallbackSeen = false;

function subscribeInitData(): void {
  let attempts = 0;
  const trySubscribe = (): boolean => {
    if (initDataPayload) return true;
    const callback = (window as BridgeWindow).__INIT_DATA_CALLBACK__;
    if (typeof callback !== 'function') return false;
    initDataCallbackSeen = true;
    try {
      (callback as (onSuccess: (data: unknown) => void, onError: () => void) => void)(
        (data) => {
          if (data) initDataPayload = data;
        },
        () => {},
      );
    } catch {
      // Some pages expose a callback that is already consumed.
    }
    return true;
  };
  if (trySubscribe()) return;
  const timer = setInterval(() => {
    attempts += 1;
    if (trySubscribe() || attempts > 80) clearInterval(timer);
  }, 120);
}

async function waitForInitData(timeoutMs: number): Promise<void> {
  if (initDataPayload || !initDataCallbackSeen) return;
  const start = Date.now();
  while (!initDataPayload && Date.now() - start < timeoutMs) {
    await new Promise((resolve) => setTimeout(resolve, 120));
  }
}

function isVideoMediaUrl(url: string): boolean {
  return /\.(?:mp4|m3u8|mov|webm)(?:[?#]|$)/i.test(url) || /video\.(?:aliexpress-media|alicdn)\./i.test(url);
}

function payloadValues(): unknown[] {
  const w = window as BridgeWindow;
  const values: unknown[] = [];
  try {
    if (w._d_c_?.DCData) values.push(w._d_c_.DCData);
  } catch {
    // Ignore inaccessible getters.
  }
  try {
    if (w.__INIT_DATA__) values.push(w.__INIT_DATA__);
  } catch {
    // Ignore.
  }
  if (initDataPayload) values.push(initDataPayload);
  try {
    const runParams = w.runParams as { data?: unknown } | undefined;
    if (runParams) values.push(runParams.data ?? runParams);
  } catch {
    // Ignore.
  }
  values.push(...capturedPayloads);
  return values;
}

function collectGlobals(): MediaItem[] {
  const items: MediaItem[] = [];
  const seen = new Set<string>();
  for (const value of payloadValues()) {
    try {
      for (const item of collectMediaFromValue(value).items) {
        const key = `${item.category}:${item.url}`;
        if (seen.has(key)) continue;
        seen.add(key);
        items.push(item);
      }
    } catch {
      // One malformed payload should not break the snapshot.
    }
  }
  return items;
}

function collectVideoResources(): MediaItem[] {
  const items: MediaItem[] = [];
  const addVideo = (url: string): void => {
    if (!isVideoMediaUrl(url)) return;
    if (items.some((item) => item.url === url)) return;
    items.push({ url, category: 'video', isVideo: true });
  };
  for (const url of seenVideoUrls) addVideo(url);
  try {
    for (const entry of performance.getEntriesByType('resource')) {
      addVideo((entry as PerformanceResourceTiming).name);
    }
  } catch {
    // Resource timing is optional.
  }
  return items;
}

async function fetchDescriptionMedia(url: string): Promise<void> {
  if (!url || fetchedDescriptionUrls.has(url)) return;
  fetchedDescriptionUrls.add(url);
  const target = window.location.origin === 'null' ? '*' : window.location.origin;
  try {
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 15_000);
    const response = await fetch(url, { credentials: 'omit', signal: controller.signal });
    clearTimeout(timeout);
    if (!response.ok) return;
    const html = await response.text();
    const media: MediaItem[] = imagesFromHtml(html).map((image) => ({
      url: image,
      category: 'description',
    }));
    if (media.length > 0) {
      window.postMessage({ source: RESPONSE, kind: 'DESCRIPTION', media }, target);
    }
  } catch {
    // Description HTML is optional; the DOM images still work.
  }
}

function maybeCapturePayload(text: string, url = ''): void {
  if (text.length > 2_500_000) return;
  if (url && !/(pdp|product|detail|mtop|aeg)/i.test(url)) return;
  if (/(recommend|review|feedback|related|similar|search|list)/i.test(url)) return;
  if (!/"(?:skuProperties|productSKUPropertyList|skuPaths|skuPriceList|skuIdStrPriceInfoMap|showedProps|imagePathList|descriptionUrl|productTitle)"/.test(text)) {
    return;
  }
  const itemId = window.location.pathname.match(/\/(?:item|i)\/(\d{6,})/)?.[1];
  if (itemId && !text.includes(itemId)) return;
  try {
    const parsed: unknown = JSON.parse(text);
    capturedPayloads.push(parsed);
    if (capturedPayloads.length > 4) capturedPayloads.shift();
  } catch {
    // Not JSON, or a partial streamed body.
  }
}

function hookFetch(): void {
  try {
    const original = window.fetch;
    if (!original || (original as { __r1Hooked?: boolean }).__r1Hooked) return;
    const wrapped = function (input: RequestInfo | URL, init?: RequestInit): Promise<Response> {
      const url = typeof input === 'string' ? input : input instanceof URL ? input.href : input.url;
      if (isVideoMediaUrl(url)) seenVideoUrls.add(url);
      return original.call(window, input, init).then((response) => {
        try {
          const contentType = response.headers.get('content-type') ?? '';
          if (/json|text/i.test(contentType)) {
            const clone = response.clone();
            void clone
              .text()
              .then((text) => {
                if (text.length > 2_500_000) return;
                for (const match of text.matchAll(
                  /https?:\/\/[^\s"'<>\\]+?\.(?:mp4|m3u8)(?:\?[^\s"'<>\\]*)?/gi,
                )) {
                  seenVideoUrls.add(match[0]);
                }
                maybeCapturePayload(text, url);
              })
              .catch(() => {});
          }
        } catch {
          // Cloning can fail on opaque responses.
        }
        return response;
      });
    };
    (wrapped as unknown as { __r1Hooked: boolean }).__r1Hooked = true;
    window.fetch = wrapped;
  } catch {
    // A CSP-protected page may prevent this; DOM collection still works.
  }
}

function hookXhr(): void {
  try {
    const proto = XMLHttpRequest.prototype;
    if ((proto as { __r1Hooked?: boolean }).__r1Hooked) return;
    const originalOpen = proto.open;
    const originalSend = proto.send;
    proto.open = function (
      this: XMLHttpRequest,
      method: string,
      url: string | URL,
      ...rest: unknown[]
    ): void {
      (this as XMLHttpRequest & { __r1Url?: string }).__r1Url = String(url);
      return (originalOpen as (...args: unknown[]) => void).call(this, method, url, ...rest);
    } as typeof proto.open;
    proto.send = function (this: XMLHttpRequest, ...args: unknown[]): void {
      this.addEventListener('load', () => {
        try {
          const url = (this as XMLHttpRequest & { __r1Url?: string }).__r1Url ?? '';
          if (isVideoMediaUrl(url)) seenVideoUrls.add(url);
          const text = this.responseText ?? '';
          if (text.length > 2_500_000) return;
          for (const match of text.matchAll(
            /https?:\/\/[^\s"'<>\\]+?\.(?:mp4|m3u8)(?:\?[^\s"'<>\\]*)?/gi,
          )) {
            seenVideoUrls.add(match[0]);
          }
          maybeCapturePayload(text, url);
        } catch {
          // Ignore non-text responses.
        }
      });
      return (originalSend as (...sendArgs: unknown[]) => void).apply(this, args);
    } as typeof proto.send;
    (proto as unknown as { __r1Hooked: boolean }).__r1Hooked = true;
  } catch {
    // XHR interception is optional.
  }
}

async function downloadHls(url: string): Promise<void> {
  const response = await fetch(url);
  if (!response.ok) throw new Error(`Playlist HTTP ${response.status}`);
  const master = await response.text();
  let playlistUrl = url;
  let playlist = master;

  if (master.includes('#EXT-X-STREAM-INF')) {
    const lines = master.split(/\r?\n/);
    let bestBandwidth = -1;
    let bestUri = '';
    for (let i = 0; i < lines.length; i += 1) {
      const line = lines[i] ?? '';
      if (!line.startsWith('#EXT-X-STREAM-INF')) continue;
      const bandwidth = Number(line.match(/BANDWIDTH=(\d+)/)?.[1] ?? 0);
      const next = lines.slice(i + 1).find((candidate) => candidate && !candidate.startsWith('#'));
      if (next && bandwidth >= bestBandwidth) {
        bestBandwidth = bandwidth;
        bestUri = next.trim();
      }
    }
    if (bestUri) {
      playlistUrl = new URL(bestUri, url).toString();
      const variant = await fetch(playlistUrl);
      playlist = await variant.text();
    }
  }

  const lines = playlist.split(/\r?\n/).filter(Boolean);
  const chunks: BlobPart[] = [];
  const initLine = lines.find((line) => line.startsWith('#EXT-X-MAP'));
  if (initLine) {
    const uri = initLine.match(/URI="([^"]+)"/)?.[1];
    if (uri) {
      const initResponse = await fetch(new URL(uri, playlistUrl));
      chunks.push(await initResponse.arrayBuffer());
    }
  }

  let count = 0;
  for (const line of lines) {
    if (line.startsWith('#')) continue;
    if (count >= 3000) break;
    const segmentUrl = new URL(line, playlistUrl).toString();
    const segmentResponse = await fetch(segmentUrl);
    if (!segmentResponse.ok) continue;
    chunks.push(await segmentResponse.arrayBuffer());
    count += 1;
  }

  if (chunks.length === 0) throw new Error('No video segments were found.');
  const blob = new Blob(chunks, { type: 'video/mp4' });
  const objectUrl = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = objectUrl;
  anchor.download = `R1_video_${Date.now()}.mp4`;
  document.documentElement.appendChild(anchor);
  anchor.click();
  anchor.remove();
  setTimeout(() => URL.revokeObjectURL(objectUrl), 60_000);
}

function onMessage(event: MessageEvent): void {
  if (event.source !== window) return;
  const data = event.data as { source?: string; kind?: string; url?: string } | null;
  if (!data || data.source !== REQUEST) return;
  const target = window.location.origin === 'null' ? '*' : window.location.origin;

  if (data.kind === 'SNAPSHOT') {
    void (async () => {
      await waitForInitData(1400);
      const values = payloadValues();
      let product = null;
      try {
        product = extractProductFromPayloads(values);
      } catch {
        product = null;
      }
      const media = [...collectGlobals(), ...collectVideoResources()];
      window.postMessage({ source: RESPONSE, kind: 'SNAPSHOT', media, product }, target);
      if (product?.descriptionUrl) void fetchDescriptionMedia(product.descriptionUrl);
    })();
  } else if (data.kind === 'HLS' && data.url) {
    void downloadHls(data.url).catch((error: unknown) => {
      window.postMessage(
        {
          source: RESPONSE,
          kind: 'HLS_ERROR',
          error: error instanceof Error ? error.message : 'HLS download failed.',
        },
        target,
      );
    });
  }
}

const bridgeWindow = window as BridgeWindow;
if (!bridgeWindow.__R1_MEDIA_BRIDGE__) {
  bridgeWindow.__R1_MEDIA_BRIDGE__ = true;
  hookFetch();
  hookXhr();
  subscribeInitData();
  window.addEventListener('message', onMessage);
  window.postMessage(
    { source: RESPONSE, kind: 'READY' },
    window.location.origin === 'null' ? '*' : window.location.origin,
  );
}

export {};
