const MEDIA_HOST_RE =
  /(alicdn\.com|aliexpress-media\.com|aliexpress\.com\/kf|ebayimg\.com|taobao\.com|tbcdn\.cn|youtube\.com|ytimg\.com|vimeo\.com)/i;

const NOISE_HOST_RE = /(^|\.)(?:g|assets|at|istatic)\.alicdn\.com$/i;
const NOISE_PATH_RE = /\/(?:tps|tfs|assets|sprite|sprites|icon|icons|logo|logos|font|fonts)\//i;
const NOISE_NAME_RE =
  /(?:^|[-_./])(?:spacer|blank|1x1|pixel|transparent|loading|placeholder|no[-_]?image|default[-_]?(?:avatar|image)|sprite|logo|icon|favicon|flag)(?:[-_./\d]|$)/i;

/**
 * Whether a URL can plausibly be product media (not a UI icon, sprite or
 * placeholder). AliExpress mixes both kinds of URLs on the same CDNs, so this
 * checks host, path and filename markers.
 */
export function isLikelyProductMediaUrl(raw: string): boolean {
  if (!raw || !/^(?:https?:)?\/\//i.test(raw)) return false;
  if (/\.svg(?:[?#]|$)/i.test(raw)) return false;
  let url: URL;
  try {
    url = new URL(raw.startsWith('//') ? `https:${raw}` : raw);
  } catch {
    return false;
  }
  if (!MEDIA_HOST_RE.test(url.hostname)) return false;
  const hasMediaExtension = /\.(?:jpe?g|png|webp|avif|gif|mp4|mov|webm|m3u8)$/i.test(url.pathname);
  const isVideoHost = /^video\.(?:aliexpress-media|alicdn)\./i.test(url.hostname);
  if (!hasMediaExtension && !isVideoHost) return false;
  if (NOISE_HOST_RE.test(url.hostname)) return false;
  const path = decodeURIComponent(url.pathname);
  if (NOISE_PATH_RE.test(path)) return false;
  if (NOISE_NAME_RE.test(path)) return false;
  return true;
}

export function isLikelyMediaUrl(raw: string): boolean {
  if (!raw || !/^https?:\/\//i.test(raw)) return false;
  return MEDIA_HOST_RE.test(raw);
}

export function isVideoUrl(raw: string): boolean {
  return /\.(mp4|webm|mov|m3u8)(?:[?#]|$)/i.test(raw) || /video\.aliexpress-media\.com/i.test(raw);
}

/**
 * Recover the original asset from AliExpress CDN resize/quality suffixes.
 * `img.jpg_220x220.jpg`, `img.jpg_q75.jpg`, `img.jpg_.webp`, and the modern
 * `img.jpg_220x220q75.jpg_.avif` all collapse to `img.jpg`.
 */
const IMAGE_SUFFIX_RE =
  /(\.(?:jpe?g|png|webp|gif))(?:_\d+x\d+)?(?:_?q\d+)?(?:\.(?:jpe?g|png|webp|gif))?(?:_\.(?:webp|avif))?$/i;

function stripImageSuffix(path: string): string {
  let current = path;
  for (let i = 0; i < 6; i += 1) {
    const next = current.replace(IMAGE_SUFFIX_RE, '$1');
    if (next === current) break;
    current = next;
  }
  return current;
}

export function canonicalMediaUrl(raw: string, video = false): string {
  let url = raw.trim();
  if (url.startsWith('//')) url = `https:${url}`;
  if (video) return url;

  try {
    const parsed = new URL(url);
    parsed.pathname = stripImageSuffix(parsed.pathname);
    return parsed.toString();
  } catch {
    return stripImageSuffix(url);
  }
}

export function mediaKey(raw: string, video = false): string {
  const canonical = canonicalMediaUrl(raw, video);
  try {
    const url = new URL(canonical);
    return `${url.hostname.toLowerCase()}${url.pathname}`.toLowerCase();
  } catch {
    return canonical.toLowerCase();
  }
}

export function extFromUrl(raw: string, video = false): string {
  try {
    const path = new URL(raw).pathname;
    const match = path.match(/\.(jpg|jpeg|png|webp|gif|avif|mp4|webm|mov|m3u8)(?:$|\?)/i);
    if (match?.[1]) return match[1].toLowerCase();
  } catch {
    /* ignore */
  }
  return video ? 'mp4' : 'jpg';
}

export function uniqueMedia<T extends { url: string }>(items: T[], video = false): T[] {
  const seen = new Set<string>();
  const out: T[] = [];
  for (const item of items) {
    const key = mediaKey(item.url, video);
    if (seen.has(key)) continue;
    seen.add(key);
    out.push({ ...item, url: canonicalMediaUrl(item.url, video) });
  }
  return out;
}
