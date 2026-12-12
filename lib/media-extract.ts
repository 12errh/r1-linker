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
const MAIN_KEY =
  /^(imagelist|imagepathlist|summimagepathlist|images|gallery|mainimage|bigimage|productmainimage|headerimage|imageurl|imgurl|image)$/i;
const MAIN_BRANCH = /gallery|main|header|media|pdp|image/i;
const NOT_MAIN_BRANCH = /seller|shop|store|user|avatar|brand|logo|icon|review|feedback|i18n|banner/i;

const VARIANT_TOKEN = /sku|variant|swatch|propertyvalue/i;
const DESCRIPTION_TOKEN = /desc|detail/i;
const MEDIA_TOKEN = /image|img|thumb|photo|picture|(?:^|[._])pic(?:$|[._])/i;
/** Keys that look like media but never describe the product itself. */
const HARD_EXCLUDE = /i18n|icon|sprite|logo|banner|coupon|badge|avatar|flag/i;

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

function isVariantMedia(path: string): boolean {
  return VARIANT_TOKEN.test(path) && MEDIA_TOKEN.test(path) && !HARD_EXCLUDE.test(path);
}

function isDescriptionMedia(path: string): boolean {
  return DESCRIPTION_TOKEN.test(path) && (MEDIA_TOKEN.test(path) || /html/i.test(path)) && !HARD_EXCLUDE.test(path);
}

function mainCategoryFor(key: string, branch: string): MediaCategory | null {
  if (VIDEO_KEY.test(key)) return 'video';
  const tail = branchTail(branch);
  if (NOT_MAIN_BRANCH.test(tail)) return null;

  const lowered = key.toLowerCase();
  if (lowered === 'imagepathlist' || lowered === 'summimagepathlist') return 'main';
  if (MAIN_KEY.test(key) && (branch === '' || MAIN_BRANCH.test(tail))) return 'main';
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

    // `summImagePathList` is only a thumbnail fallback; prefer the full list.
    if (
      key.toLowerCase() === 'summimagepathlist' &&
      Array.isArray(obj.imagePathList) &&
      obj.imagePathList.length > 0
    ) {
      continue;
    }

    if (typeof child === 'string') {
      if (isVideoUrl(child) || VIDEO_KEY.test(key)) {
        add(acc, child, 'video');
      } else if (isVariantMedia(nextBranch)) {
        add(acc, child, 'variant');
      } else if (isDescriptionMedia(nextBranch)) {
        if (/<img\b/i.test(child)) {
          for (const image of imagesFromHtml(child)) add(acc, image, 'description');
        } else {
          add(acc, child, 'description');
        }
      } else {
        const main = mainCategoryFor(key, branch);
        if (main) add(acc, child, main);
      }
      continue;
    }

    if (Array.isArray(child)) {
      let category: MediaCategory | null = null;
      if (isVariantMedia(nextBranch)) category = 'variant';
      else if (isDescriptionMedia(nextBranch)) category = 'description';
      else category = mainCategoryFor(key, branch);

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
