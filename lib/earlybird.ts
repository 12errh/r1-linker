import type { EarlyBirdCandidate } from './types';

export const EB_US_GLOBAL_OFFSET = 2n ** 51n;

export function normalizeItemId(raw: string, family: 'com' | 'us' | 'ru' = 'com'): string {
  const clean = raw.replace(/\D/g, '');
  if (!clean) return '';
  if (family !== 'us') return clean;

  try {
    const value = BigInt(clean);
    return (value >= EB_US_GLOBAL_OFFSET ? value - EB_US_GLOBAL_OFFSET : value).toString();
  } catch {
    return clean;
  }
}

export function toUsGlobalItemId(raw: string): string {
  const clean = raw.replace(/\D/g, '');
  if (!clean) return '';
  try {
    return (BigInt(clean) + EB_US_GLOBAL_OFFSET).toString();
  } catch {
    return clean;
  }
}

const CURRENCY_HINTS: Array<[RegExp, string]> = [
  [/A\$|\bAUD\b/i, 'AUD'],
  [/C\$|\bCAD\b/i, 'CAD'],
  [/£|\bGBP\b/i, 'GBP'],
  [/€|\bEUR\b/i, 'EUR'],
  [/¥|\bCNY\b|\bRMB\b/i, 'CNY'],
  [/\bJPY\b/i, 'JPY'],
  [/\bPKR\b|Rs\.?/i, 'PKR'],
  [/\bBRL\b/i, 'BRL'],
  [/\bINR\b/i, 'INR'],
  [/\bMXN\b/i, 'MXN'],
  [/\bTRY\b/i, 'TRY'],
  [/\bPLN\b/i, 'PLN'],
  [/\bSEK\b/i, 'SEK'],
  [/\bAED\b/i, 'AED'],
  [/\bSAR\b/i, 'SAR'],
  [/\$|\bUSD\b/i, 'USD'],
];

function currencyFromText(raw: string): string {
  for (const [pattern, code] of CURRENCY_HINTS) {
    if (pattern.test(raw)) return code;
  }
  return '';
}

const CATEGORY_KEYWORDS: Record<string, string[]> = {
  'phone-accessories': ['phone case', 'phone holder', 'usb cable', 'screen protector', 'phone ring'],
  jewelry: ['earrings', 'necklace', 'bracelet', 'hair clip', 'rings'],
  stationery: ['gel pen', 'sticker sheet', 'notebook', 'washi tape', 'bookmark'],
  'kitchen-gadgets': ['peeler', 'spice jar', 'silicone spatula', 'kitchen clip', 'egg separator'],
  'car-accessories': ['car hook', 'car dustbin', 'phone mount', 'seat gap filler', 'car sticker'],
  'pet-supplies': ['pet brush', 'cat toy', 'dog leash', 'pet bowl', 'lint roller'],
  'beauty-tools': ['eyelash curler', 'makeup brush', 'face roller', 'hair tie', 'nail file'],
  'home-storage': ['cable organizer', 'storage box', 'drawer divider', 'wall hook', 'laundry bag'],
};

export const EARLY_BIRD_CATEGORIES = Object.keys(CATEGORY_KEYWORDS);

export function keywordsForCategory(category: string): string[] {
  return CATEGORY_KEYWORDS[category] ?? [];
}

export function allEarlyBirdKeywords(): string[] {
  return Object.values(CATEGORY_KEYWORDS).flat();
}

export interface SearchUrlOptions {
  page?: number;
  minPrice?: number;
  maxPrice?: number;
  sort?: 'create_desc' | 'price_asc' | 'total_tranpro_desc' | '';
}

export function buildChoiceSearchUrl(
  keyword: string,
  options: SearchUrlOptions = {},
  host = 'www.aliexpress.com',
): string {
  const slug = keyword
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '');
  const url = new URL(`https://${host}/w/wholesale-${slug}.html`);
  url.searchParams.set('g', 'y');
  url.searchParams.set('SearchText', keyword);
  url.searchParams.set('selectedSwitches', 'choice');
  if (options.sort !== undefined) {
    if (options.sort) url.searchParams.set('SortType', options.sort);
  }
  if (options.page && options.page > 1) url.searchParams.set('page', String(options.page));
  if (options.minPrice !== undefined) url.searchParams.set('minPrice', String(options.minPrice));
  if (options.maxPrice !== undefined) url.searchParams.set('maxPrice', String(options.maxPrice));
  return url.toString();
}

function record(value: unknown): Record<string, unknown> | null {
  return typeof value === 'object' && value !== null ? (value as Record<string, unknown>) : null;
}

function scalarText(value: unknown, depth = 0): string {
  if (typeof value === 'string') return value.trim();
  if (typeof value === 'number') return String(value);
  if (depth > 3) return '';
  const obj = record(value);
  if (!obj) return '';
  for (const key of [
    'displayTitle',
    'title',
    'text',
    'name',
    'formattedPrice',
    'price',
    'value',
    'amount',
    'url',
    'imgUrl',
    'imageUrl',
  ]) {
    const text = scalarText(obj[key], depth + 1);
    if (text) return text;
  }
  return '';
}

function priceNumber(value: unknown, depth = 0): { amount: number; currency: string } {
  if (typeof value === 'number' && Number.isFinite(value)) return { amount: value, currency: '' };
  if (typeof value === 'string') {
    const currency = currencyFromText(value);
    const normalized = value.replace(/[^\d.,]/g, '').replace(/,(?=\d{3}\b)/g, '').replace(',', '.');
    const amount = Number.parseFloat(normalized);
    return { amount: Number.isFinite(amount) ? amount : 0, currency };
  }
  if (depth > 3) return { amount: 0, currency: '' };
  const obj = record(value);
  if (!obj) return { amount: 0, currency: '' };
  for (const key of ['salePrice', 'minPrice', 'price', 'formattedPrice', 'value', 'amount']) {
    if (obj[key] !== undefined) {
      const parsed = priceNumber(obj[key], depth + 1);
      if (parsed.amount > 0) {
        if (parsed.currency) return parsed;
        const code = scalarText(obj.currencyCode ?? obj.currency);
        const currency =
          (/^[A-Z]{3}$/.test(code) ? code : '') || currencyFromText(scalarText(obj.currencySymbol));
        return { amount: parsed.amount, currency };
      }
    }
  }
  const currency = scalarText(obj.currencyCode || obj.currency || obj.currencySymbol);
  return { amount: 0, currency: /^[A-Z]{3}$/.test(currency) ? currency : currencyFromText(currency) };
}

function imageUrl(value: unknown, depth = 0): string {
  if (typeof value === 'string') {
    const trimmed = value.trim();
    if (!trimmed) return '';
    const absolute = trimmed.startsWith('//') ? `https:${trimmed}` : trimmed;
    return /^https?:\/\//.test(absolute) ? absolute : '';
  }
  if (Array.isArray(value)) {
    for (const item of value) {
      const result = imageUrl(item, depth + 1);
      if (result) return result;
    }
  }
  if (depth > 3) return '';
  const obj = record(value);
  if (!obj) return '';
  for (const key of ['imgUrl', 'imageUrl', 'url', 'src', 'image', 'img']) {
    const result = imageUrl(obj[key], depth + 1);
    if (result) return result;
  }
  return '';
}

function numericId(value: unknown): string {
  const text = scalarText(value);
  return /^\d{8,}$/.test(text) ? text : '';
}

interface ExtractedProduct extends EarlyBirdCandidate {
  createdAt?: number;
}

function productFromObject(obj: Record<string, unknown>): ExtractedProduct | null {
  const itemId =
    numericId(obj.itemId) ||
    numericId(obj.productId) ||
    numericId(obj.id) ||
    numericId(record(obj.product)?.itemId);
  if (!itemId) return null;

  const title =
    scalarText(obj.title) ||
    scalarText(obj.productTitle) ||
    scalarText(obj.name) ||
    scalarText(record(obj.product)?.title);
  const image =
    imageUrl(obj.image) ||
    imageUrl(obj.img) ||
    imageUrl(obj.imageUrl) ||
    imageUrl(obj.productMainImageUrl) ||
    imageUrl(obj.images) ||
    imageUrl(record(obj.product)?.image);
  const sale = priceNumber(obj.salePrice ?? obj.price ?? obj.prices ?? obj.productPrice);
  const original = priceNumber(obj.originalPrice ?? obj.originalPriceObj ?? obj.listPrice);
  const prices = record(obj.prices);
  const trade = record(obj.trade);
  const skuId = String(prices?.skuId ?? obj.skuId ?? '')
    .replace(/\D/g, '')
    .slice(0, 25);

  if (!title || sale.amount <= 0) return null;

  const createdRaw = obj.createTime ?? obj.createdAt ?? obj.gmtCreate ?? obj.lastestVolume;
  const createdAt =
    typeof createdRaw === 'number' && createdRaw > 0
      ? createdRaw
      : typeof createdRaw === 'string' && /^\d{10,13}$/.test(createdRaw)
        ? Number(createdRaw)
        : undefined;

  return {
    itemId,
    title: title.slice(0, 240),
    imageUrl: image,
    price: sale.amount,
    originalPrice: original.amount > sale.amount ? original.amount : undefined,
    currency: sale.currency || original.currency || 'USD',
    sold:
      Number(scalarText(obj.lastestVolume ?? obj.sold ?? obj.tradeCount ?? trade?.realTradeCount ?? trade?.tradeDesc)) ||
      undefined,
    skuId: skuId || undefined,
    url: `https://www.aliexpress.com/item/${itemId}.html`,
    createdAt,
  };
}

function extractBalanced(text: string, start: number): string | null {
  const open = text[start];
  if (open !== '{' && open !== '[') return null;
  const close = open === '{' ? '}' : ']';
  let depth = 0;
  let inString = false;
  let escaped = false;

  for (let i = start; i < text.length && i - start < 4_000_000; i += 1) {
    const char = text[i];
    if (inString) {
      if (escaped) escaped = false;
      else if (char === '\\') escaped = true;
      else if (char === '"') inString = false;
      continue;
    }
    if (char === '"') {
      inString = true;
      continue;
    }
    if (char === open) depth += 1;
    else if (char === close) {
      depth -= 1;
      if (depth === 0) return text.slice(start, i + 1);
    }
  }
  return null;
}

/**
 * AliExpress assigns JS object literals in some payloads, for example
 * `window._dida_config_._init_data_ = { data: {...} }`. Strict JSON is tried
 * first; otherwise the value assigned to `data` is parsed.
 */
function parseAssignedBlob(blob: string): unknown {
  try {
    return JSON.parse(blob);
  } catch {
    // Not strict JSON; look for a `data` property below.
  }
  const head = blob.slice(0, 300);
  const match = /["']?data["']?\s*[:=]\s*/.exec(head);
  if (!match) return undefined;
  let index = match.index + match[0].length;
  while (index < blob.length && /\s/.test(blob[index] ?? '')) index += 1;
  const inner = extractBalanced(blob, index);
  if (!inner) return undefined;
  try {
    return JSON.parse(inner);
  } catch {
    return undefined;
  }
}

export interface HtmlExtraction {
  products: EarlyBirdCandidate[];
  parsed: boolean;
  shell: boolean;
}

/**
 * Pull product records out of an AliExpress search page. SSR payloads vary, so
 * this walks any JSON assigned to common state globals rather than depending on
 * one fragile shape.
 */
export function extractProductsFromHtml(html: string): HtmlExtraction {
  const seen = new Map<string, ExtractedProduct>();
  const values: unknown[] = [];
  let parsed = false;

  const scriptRe = /<script\b[^>]*type=["']application\/ld\+json["'][^>]*>([\s\S]*?)<\/script>/gi;
  for (let match = scriptRe.exec(html); match; match = scriptRe.exec(html)) {
    try {
      values.push(JSON.parse(match[1] ?? ''));
      parsed = true;
    } catch {
      // Ignore malformed structured data.
    }
  }

  const markers =
    /(?:window\.)?(?:__INIT_DATA_CALLBACK__|__INIT_DATA__|_init_data_|_d_c_\.DCData|DCData|__APOLLO_STATE__|__NUXT__)\s*(?:=|:)?/g;
  for (let match = markers.exec(html); match; match = markers.exec(html)) {
    const windowStart = match.index;
    const braceStart = html.indexOf('{', windowStart);
    const bracketStart = html.indexOf('[', windowStart);
    const starts = [braceStart, bracketStart].filter((value) => value >= 0 && value - windowStart < 600);
    if (starts.length === 0) continue;
    const start = Math.min(...starts);
    const blob = extractBalanced(html, start);
    if (!blob) continue;
    const payload = parseAssignedBlob(blob);
    if (payload !== undefined) {
      values.push(payload);
      parsed = true;
    }
  }

  const visited = new Set<unknown>();
  const walk = (value: unknown, depth: number): void => {
    if (depth > 24 || visited.has(value)) return;
    if (Array.isArray(value)) {
      visited.add(value);
      for (const item of value) walk(item, depth + 1);
      return;
    }
    const obj = record(value);
    if (!obj) return;
    visited.add(obj);

    const product = productFromObject(obj);
    if (product) {
      const existing = seen.get(product.itemId);
      if (
        !existing ||
        (product.price > 0 && existing.price <= 0) ||
        (product.title.length > existing.title.length && product.price > 0)
      ) {
        seen.set(product.itemId, product);
      }
    }

    for (const child of Object.values(obj)) {
      if (typeof child === 'object' && child !== null) walk(child, depth + 1);
    }
  };

  for (const value of values) walk(value, 0);

  const products = [...seen.values()]
    .sort((a, b) => b.title.length - a.title.length)
    .slice(0, 80);

  const shell = products.length === 0 && !parsed && /id=["']root["']/.test(html);

  return { products, parsed, shell };
}

export interface RankOptions {
  neededAmount?: number;
  currency?: string;
  excludeItemIds?: Iterable<string>;
  limit?: number;
}

/**
 * Rank filler candidates: prefer items that fit the free-shipping gap, then
 * discount, then social proof. Final authority stays with the checkout page.
 */
export function rankCandidates<T extends EarlyBirdCandidate>(
  candidates: T[],
  options: RankOptions = {},
): T[] {
  const excluded = new Set<string>();
  for (const id of options.excludeItemIds ?? []) excluded.add(normalizeItemId(String(id)));

  const scored = candidates
    .filter((candidate) => candidate.itemId && candidate.price > 0 && !excluded.has(normalizeItemId(candidate.itemId)))
    .map((candidate) => {
      let score = 20;
      const sameCurrency =
        !options.currency ||
        !candidate.currency ||
        candidate.currency.toUpperCase() === options.currency.toUpperCase();
      if (sameCurrency && options.neededAmount && options.neededAmount > 0) {
        const gap = options.neededAmount;
        if (candidate.price <= gap) {
          score += 30 + (1 - candidate.price / gap) * 25;
        } else {
          score -= Math.min(35, ((candidate.price - gap) / gap) * 30);
        }
      }
      if (candidate.originalPrice && candidate.originalPrice > candidate.price) {
        const ratio = 1 - candidate.price / candidate.originalPrice;
        score += Math.min(25, ratio * 100 * 0.55);
      }
      if (candidate.sold && candidate.sold > 0) {
        score += Math.min(15, Math.log10(candidate.sold + 1) * 4);
      }
      return { ...candidate, score: Math.round(score * 10) / 10 };
    })
    .sort((a, b) => (b.score ?? 0) - (a.score ?? 0));

  return scored.slice(0, options.limit ?? 24);
}
