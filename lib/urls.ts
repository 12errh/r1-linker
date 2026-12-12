export type AliFamily = 'com' | 'us' | 'ru';

export interface AliProductRef {
  itemId: string;
  host: string;
  family: AliFamily;
  canonicalUrl: string;
  sourceUrl: string;
}

export function parseAliProductUrl(raw: string, base = 'https://www.aliexpress.com'): AliProductRef | null {
  if (!raw || typeof raw !== 'string') return null;
  let url: URL;
  try {
    url = new URL(raw, base);
  } catch {
    return null;
  }

  const host = url.hostname.toLowerCase();
  if (!/(^|\.)aliexpress\.(com|us|ru)$/.test(host)) return null;

  let itemId: string | null = null;
  const pathMatch = url.pathname.match(/\/(?:item|i)\/(\d{6,})(?:\.html)?/i);
  if (pathMatch) itemId = pathMatch[1] ?? null;

  if (!itemId) {
    for (const param of ['productIds', 'itemId', 'productId']) {
      const value = (url.searchParams.get(param) ?? '').trim();
      if (/^\d{6,}$/.test(value)) {
        itemId = value;
        break;
      }
    }
  }

  if (!itemId) return null;

  const family: AliFamily = host.endsWith('.us') ? 'us' : host.endsWith('.ru') ? 'ru' : 'com';
  return {
    itemId,
    host,
    family,
    canonicalUrl: `https://${host}/item/${itemId}.html`,
    sourceUrl: url.href,
  };
}

export function domainFamily(host: string): AliFamily | string {
  const lower = host.toLowerCase();
  if (/(^|\.)aliexpress\.us$/.test(lower)) return 'us';
  if (/(^|\.)aliexpress\.ru$/.test(lower)) return 'ru';
  if (/(^|\.)aliexpress\.com$/.test(lower)) return 'com';
  return lower;
}

export function isCheckoutPath(pathname: string): boolean {
  return /^\/(checkout|cart|p\/trade|p\/order|order|login|account)/i.test(pathname);
}

export const EBAY_HOST_RE = /^(?:www\.|m\.)?(ebay\.(?:com|co\.uk|de|fr|it|es|ca|com\.au|ie|nl|pl|at|ch|be|com\.sg|com\.my))$/i;

export interface EbayItemRef {
  itemId: string;
  host: string;
  site: string;
  canonicalUrl: string;
}

export function parseEbayItemUrl(raw: string): EbayItemRef | null {
  if (!raw || typeof raw !== 'string') return null;
  let normalized = raw.trim();
  if (!/^https?:\/\//i.test(normalized)) normalized = `https://${normalized}`;

  let url: URL;
  try {
    url = new URL(normalized);
  } catch {
    return null;
  }

  const host = url.hostname.toLowerCase();
  if (!EBAY_HOST_RE.test(host)) return null;

  const match =
    url.pathname.match(/\/itm\/(?:[^/]+\/)?(\d{8,16})(?:[/?#]|$)/i) ??
    url.searchParams.get('item')?.match(/^(\d{8,16})$/) ??
    url.searchParams.get('itemId')?.match(/^(\d{8,16})$/);

  if (!match) return null;
  const itemId = match[1] ?? '';
  if (!itemId) return null;

  return {
    itemId,
    host,
    site: host.replace(/^www\./, ''),
    canonicalUrl: `https://${host}/itm/${itemId}`,
  };
}

export function isEbayHost(host: string): boolean {
  return EBAY_HOST_RE.test(host.toLowerCase());
}

export function sanitizeSegment(value: string, max = 55): string {
  return (
    value
      .replace(/[<>:"/\\|?*\u0000-\u001f]/g, ' ')
      .replace(/\.{2,}/g, '.')
      .replace(/\s+/g, ' ')
      .replace(/^[.\s]+|[.\s]+$/g, '')
      .trim()
      .slice(0, max)
      .replace(/^[.\s]+|[.\s]+$/g, '')
      .trim() || 'item'
  );
}

export function mediaExtension(url: string, isVideo = false): string {
  try {
    const path = new URL(url).pathname;
    const match = path.match(/\.(jpg|jpeg|png|webp|gif|avif|mp4|webm|mov)(?:$|\?)/i);
    if (match) return (match[1] ?? '').toLowerCase();
  } catch {
    /* ignore */
  }
  return isVideo ? 'mp4' : 'jpg';
}

export function productFolderName(itemId: string, title: string): string {
  const safeTitle = sanitizeSegment(title, 45);
  return sanitizeSegment(`${itemId}_${safeTitle}`, 60);
}
