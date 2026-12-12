import { canonicalMediaUrl, isLikelyProductMediaUrl, isVideoUrl, mediaKey } from './media';
import type { MediaCategory, MediaItem } from './types';

export interface CollectedMedia {
  items: MediaItem[];
  counts: Record<MediaCategory, number>;
}

interface MediaAccumulator {
  byKey: Map<string, MediaItem>;
}

/** Branches that never describe the product being viewed. */
const IGNORED_BRANCH =
  /(^|[._-])(recommend|more.?to.?love|feedback|evaluation|review|rating|qa|question|crosslink|coupon|seller.?other|related|similar|also.?viewed|bundle.?recommend)/i;

const VIDEO_KEY = /video|m3u8|playaddress|playurl|\.mp4/i;
const DESCRIPTION_KEY = /desc|detail/i;
const VARIANT_KEY = /sku|variant|property/i;
const MAIN_KEY =
  /^(imagelist|imagepathlist|summimagepathlist|images|gallery|mainimage|bigimage|productmainimage|headerimage|imageurl|imgurl|image)$/i;
const MAIN_BRANCH = /gallery|main|header|media|pdp|image/i;
const NOT_MAIN_BRANCH = /seller|shop|store|user|avatar|brand|logo|icon|review|feedback/i;

const IMAGE_ATTR_RE =
  /(?:src|data-src|data-ks-lazyload|data-lazy-src)\s*=\s*["']([^"'\s>]+)["']/gi;

function record(value: unknown): Record<string, unknown> | null {
  return typeof value === 'object' && value !== null ? (value as Record<string, unknown>) : null;
}

function branchIsIgnored(branch: string): boolean {
  return IGNORED_BRANCH.test(branch);
}

function branchTail(branch: string, segments = 2): string {
  return branch.split('.').slice(-segments).join('.');
}

function categoryFor(key: string, branch: string): MediaCategory | null {
  if (VIDEO_KEY.test(key)) return 'video';
  if (DESCRIPTION_KEY.test(key) || DESCRIPTION_KEY.test(branch)) return 'description';
  if (VARIANT_KEY.test(key) || VARIANT_KEY.test(branch)) return 'variant';

  const tail = branchTail(branch);
  if (NOT_MAIN_BRANCH.test(tail)) return null;

  const lowered = key.toLowerCase();
  if (lowered === 'imagepathlist' || lowered === 'summimagepathlist') return 'main';
  if (MAIN_KEY.test(key)) {
    if (branch === '' || MAIN_BRANCH.test(tail)) return 'main';
  }
  return null;
}

function labelFrom(value: unknown): string {
  const obj = record(value);
  if (!obj) return '';
  for (const key of [
    'propertyValueDisplayName',
    'skuPropertyValueTips',
    'propertyValueName',
    'skuAttr',
    'name',
    'label',
    'value',
  ]) {
    if (typeof obj[key] === 'string') return (obj[key] as string).replace(/^[^:]+:/, '').trim();
  }
  return '';
}

/** Pull `<img>` sources out of a description HTML fragment. */
export function imagesFromHtml(html: string): string[] {
  if (!html || !/<img\b/i.test(html)) return [];
  const out: string[] = [];
  for (const match of String(html).matchAll(IMAGE_ATTR_RE)) {
    const raw = match[1] ?? '';
    if (!raw || raw.startsWith('data:')) continue;
    const url = raw.startsWith('//') ? `https:${raw}` : raw;
    if (!isLikelyProductMediaUrl(url)) continue;
    out.push(canonicalMediaUrl(url));
  }
  return out;
}

function add(
  acc: MediaAccumulator,
  url: unknown,
  category: MediaCategory,
  label?: string,
): void {
  if (typeof url !== 'string') return;
  const trimmed = url.trim();
  if (!isLikelyProductMediaUrl(trimmed)) return;

  const isVideo = isVideoUrl(trimmed);
  const finalCategory: MediaCategory = isVideo ? 'video' : category;
  const canonical = canonicalMediaUrl(trimmed, isVideo);
  const key = `${finalCategory}:${mediaKey(canonical, isVideo)}`;
  if (!key) return;

  const existing = acc.byKey.get(key);
  if (existing) {
    if (label && !existing.label) existing.label = label.replace(/\s+/g, ' ').trim().slice(0, 30);
    return;
  }
  acc.byKey.set(key, {
    url: canonical,
    category: finalCategory,
    label: label ? label.replace(/\s+/g, ' ').trim().slice(0, 30) : undefined,
    isVideo,
  });
}

function urlFromRecord(obj: Record<string, unknown>): string {
  for (const key of [
    'url',
    'src',
    'imageUrl',
    'imgUrl',
    'image',
    'img',
    'mainImage',
    'bigImage',
    'videoUrl',
    'playUrl',
    'mainVideo',
  ]) {
    const value = obj[key];
    if (typeof value === 'string' && value.trim()) return value.trim();
  }
  return '';
}

function walk(value: unknown, acc: MediaAccumulator, branch: string, depth: number): void {
  if (depth > 16 || value === null || value === undefined) return;

  if (Array.isArray(value)) {
    for (const item of value) walk(item, acc, branch, depth + 1);
    return;
  }

  const obj = record(value);
  if (!obj) return;

  for (const [key, child] of Object.entries(obj)) {
    const nextBranch = branch ? `${branch}.${key}` : key;
    if (branchIsIgnored(nextBranch)) continue;

    if (typeof child === 'string') {
      const category = categoryFor(key, branch);
      if (category === 'description' && /<img\b/i.test(child)) {
        for (const image of imagesFromHtml(child)) add(acc, image, 'description');
      } else if (category) {
        add(acc, child, category);
      }
      continue;
    }

    if (Array.isArray(child)) {
      const category = categoryFor(key, branch);
      if (category) {
        for (const item of child) {
          if (typeof item === 'string') {
            add(acc, item, category);
          } else {
            const itemObj = record(item);
            if (!itemObj) continue;
            const url = urlFromRecord(itemObj);
            if (url) add(acc, url, category, labelFrom(itemObj));
            walk(itemObj, acc, nextBranch, depth + 1);
          }
        }
      } else {
        walk(child, acc, nextBranch, depth + 1);
      }
      continue;
    }

    walk(child, acc, nextBranch, depth + 1);
  }
}

/** Pull product media out of an already-parsed page payload. */
export function collectMediaFromValue(value: unknown): CollectedMedia {
  const acc: MediaAccumulator = { byKey: new Map() };
  walk(value, acc, '', 0);
  return summarize([...acc.byKey.values()]);
}

export function addMediaItem(
  media: CollectedMedia,
  url: string,
  category: MediaCategory,
  label?: string,
): CollectedMedia {
  const acc: MediaAccumulator = { byKey: new Map() };
  for (const item of media.items) {
    acc.byKey.set(`${item.category}:${mediaKey(item.url, item.isVideo)}`, item);
  }
  add(acc, url, category, label);
  return summarize([...acc.byKey.values()]);
}

export function mergeCollectedMedia(...collections: CollectedMedia[]): CollectedMedia {
  return summarize(collections.flatMap((collection) => collection.items));
}

/**
 * Collapse the same asset across categories for the combined "All" view.
 * Priority order is Main > Variant > Description > Video, matching the
 * category that best explains the asset.
 */
export function allMediaItems(items: MediaItem[]): MediaItem[] {
  const order: MediaCategory[] = ['main', 'variant', 'description', 'video'];
  const sorted = [...items].sort((a, b) => order.indexOf(a.category) - order.indexOf(b.category));
  const seen = new Set<string>();
  const out: MediaItem[] = [];
  for (const item of sorted) {
    const key = mediaKey(item.url, item.isVideo);
    if (seen.has(key)) continue;
    seen.add(key);
    out.push(item);
  }
  return out;
}

export function summarize(items: MediaItem[]): CollectedMedia {
  const counts: Record<MediaCategory, number> = {
    main: 0,
    variant: 0,
    description: 0,
    video: 0,
  };
  const seen = new Set<string>();
  const unique: MediaItem[] = [];
  for (const item of items) {
    const key = `${item.category}:${mediaKey(item.url, item.isVideo)}`;
    if (seen.has(key)) continue;
    seen.add(key);
    unique.push(item);
    counts[item.category] += 1;
  }
  return { items: unique, counts };
}

export function sortMedia(items: MediaItem[]): MediaItem[] {
  const order: MediaCategory[] = ['main', 'variant', 'description', 'video'];
  return [...items].sort((a, b) => order.indexOf(a.category) - order.indexOf(b.category));
}
