import type { EarlyBirdCandidate, EarlyBirdParams, EarlyBirdScanResult } from '../lib/types';
import {
  buildChoiceSearchUrl,
  extractProductsFromHtml,
  keywordsForCategory,
  EARLY_BIRD_CATEGORIES,
  rankCandidates,
} from '../lib/earlybird';
import { sleep } from '../lib/dom';

export type FetchLike = (input: string, init?: RequestInit) => Promise<Response>;

const SCAN_TTL_MS = 8 * 60_000;
const SHELL_TTL_MS = 30 * 60_000;

interface ScanCacheEntry {
  at: number;
  products: EarlyBirdCandidate[];
  source: 'html' | 'none';
  notes: string[];
}

const scanCache = new Map<string, ScanCacheEntry>();
const shellUntil = new Map<string, number>();

function rotationFor(pageOffset: number): string[] {
  const firsts = EARLY_BIRD_CATEGORIES.map((category) => keywordsForCategory(category)[0] ?? '').filter(
    Boolean,
  );
  const start = ((pageOffset % firsts.length) + firsts.length) % firsts.length;
  return [...firsts.slice(start), ...firsts.slice(0, start)];
}

function cacheKey(keywords: string[], pageOffset: number, country?: string): string {
  return `${keywords.join('|')}:${pageOffset}:${country ?? ''}`;
}

async function scanHtml(
  keyword: string,
  options: { pageOffset: number },
  fetchImpl: FetchLike,
  notes: string[],
): Promise<EarlyBirdCandidate[]> {
  const origin = 'www.aliexpress.com';
  const shellExpiry = shellUntil.get(origin) ?? 0;
  if (shellExpiry > Date.now()) {
    notes.push('AliExpress is serving a client-rendered page; try again in a few minutes.');
    return [];
  }

  const url = buildChoiceSearchUrl(keyword, {
    page: options.pageOffset > 0 ? options.pageOffset + 1 : 1,
    sort: 'create_desc',
  });

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 20_000);
  try {
    const response = await fetchImpl(url, {
      headers: { accept: 'text/html,application/xhtml+xml' },
      credentials: 'include',
      signal: controller.signal,
    });
    if (!response.ok) {
      notes.push(`Choice search returned HTTP ${response.status}.`);
      return [];
    }
    const html = await response.text();
    const extraction = extractProductsFromHtml(html);
    if (extraction.shell || (extraction.products.length === 0 && !extraction.parsed)) {
      shellUntil.set(origin, Date.now() + SHELL_TTL_MS);
      notes.push('AliExpress returned a dynamic search shell; try again in a few minutes.');
      return [];
    }
    return extraction.products;
  } catch (error) {
    notes.push(error instanceof Error ? error.message : 'Could not read the Choice search page.');
    return [];
  } finally {
    clearTimeout(timeout);
  }
}

export async function scanEarlyBird(
  params: EarlyBirdParams,
  fetchImpl: FetchLike = fetch,
  now = Date.now(),
): Promise<EarlyBirdScanResult> {
  const pageOffset = Math.max(0, Math.floor(params.pageOffset ?? 0));
  const keywords = params.keyword?.trim()
    ? [params.keyword.trim().slice(0, 100)]
    : rotationFor(pageOffset);
  const key = cacheKey(keywords, pageOffset, params.country);

  let entry = scanCache.get(key);
  if (!entry || params.forceRefresh || now - entry.at > SCAN_TTL_MS) {
    const notes: string[] = [];
    const found = new Map<string, EarlyBirdCandidate>();

    for (let i = 0; i < keywords.length; i += 2) {
      const batch = keywords.slice(i, i + 2);
      const results = await Promise.all(
        batch.map((keyword) => scanHtml(keyword, { pageOffset }, fetchImpl, notes)),
      );
      for (const products of results) {
        for (const product of products) {
          if (!found.has(product.itemId)) found.set(product.itemId, product);
        }
      }
      if (i + 2 < keywords.length) await sleep(180);
    }

    if (found.size === 0 && notes.length === 0) {
      notes.push('No filler candidates were found. Try again later or use a keyword.');
    }

    entry = {
      at: now,
      products: [...found.values()],
      source: found.size > 0 ? 'html' : 'none',
      notes: [...new Set(notes)].slice(0, 4),
    };
    scanCache.set(key, entry);
  }

  const ranked = rankCandidates(entry.products, {
    neededAmount: params.neededAmount,
    currency: params.currency,
    excludeItemIds: params.excludeItemIds,
    limit: 24,
  });

  return {
    candidates: ranked,
    source: entry.source,
    notes: entry.notes,
    scannedAt: entry.at,
  };
}
