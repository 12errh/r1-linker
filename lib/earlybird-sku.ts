import { parseMoneyAmount } from './checkout';

export interface ResolvedSku {
  skuId: string;
  price: number | null;
  currency: string;
  stock: number | null;
  inStock: boolean;
}

function extractBalanced(text: string, start: number): string | null {
  const open = text[start];
  if (open !== '{' && open !== '[') return null;
  const close = open === '{' ? '}' : ']';
  let depth = 0;
  let inString = false;
  let escaped = false;
  for (let i = start; i < text.length && i - start < 8_000_000; i += 1) {
    const char = text[i];
    if (inString) {
      if (escaped) escaped = false;
      else if (char === '\\') escaped = true;
      else if (char === '"') inString = false;
      continue;
    }
    if (char === '"') {
      inString = true;
    } else if (char === open) {
      depth += 1;
    } else if (char === close) {
      depth -= 1;
      if (depth === 0) return text.slice(start, i + 1);
    }
  }
  return null;
}

function parseAssignedJson(text: string, key: string): unknown {
  const index = text.indexOf(`"${key}"`);
  if (index < 0) return null;
  const colon = text.indexOf(':', index + key.length + 2);
  if (colon < 0) return null;
  let start = colon + 1;
  while (start < text.length && /\s/.test(text[start] ?? '')) start += 1;
  const blob = extractBalanced(text, start);
  if (!blob) return null;
  try {
    return JSON.parse(blob);
  } catch {
    return null;
  }
}

function record(value: unknown): Record<string, unknown> | null {
  return typeof value === 'object' && value !== null ? (value as Record<string, unknown>) : null;
}

function priceFromInfo(info: unknown): { price: number | null; currency: string } {
  const obj = record(info);
  if (!obj) return { price: null, currency: '' };
  const sale = record(obj.salePrice);
  const original = record(obj.originalPrice);
  const currency = String(original?.currency ?? sale?.currency ?? '').toUpperCase();
  const direct = typeof sale?.value === 'number' && sale.value > 0 ? sale.value : null;
  if (direct) return { price: direct, currency };
  const fromString =
    parseMoneyAmount(
      typeof obj.salePriceString === 'string'
        ? obj.salePriceString
        : typeof sale?.formatedAmount === 'string'
          ? sale.formatedAmount
          : typeof original?.formatedAmount === 'string'
            ? original.formatedAmount
            : '',
    ) ?? null;
  return { price: fromString, currency };
}

/**
 * Read the cheapest salable SKU out of an AliExpress product page.
 * Prefers a SKU that covers `neededAmount` without overshooting it wildly.
 */
export function extractCheapestSkuFromHtml(html: string, neededAmount?: number): ResolvedSku | null {
  if (!html) return null;

  const priceMap =
    record(parseAssignedJson(html, 'skuIdStrPriceInfoMap')) ??
    record(parseAssignedJson(html, 'skuPriceInfoMap')) ??
    {};
  const skuPathsRaw = parseAssignedJson(html, 'skuPaths');
  const skuPaths = Array.isArray(skuPathsRaw) ? skuPathsRaw : [];

  const entries: ResolvedSku[] = [];
  for (const raw of skuPaths) {
    const path = record(raw);
    if (!path) continue;
    const skuId = String(path.skuIdStr ?? path.skuId ?? '').trim();
    if (!/^\d{8,25}$/.test(skuId)) continue;
    const stock = path.skuStock !== undefined ? Number(path.skuStock) : null;
    const salable = path.salable !== false && (stock === null || stock > 0);
    if (!salable) continue;
    const info = priceFromInfo(priceMap[skuId]);
    entries.push({
      skuId,
      price: info.price,
      currency: info.currency,
      stock,
      inStock: true,
    });
  }

  if (entries.length === 0) {
    // Fallback: any well-formed sku id on the page, priced through the map.
    const matches = [...html.matchAll(/"skuId(?:Str)?"\s*:\s*"(\d{8,25})"/g)];
    for (const match of matches) {
      const skuId = match[1];
      if (!skuId || entries.some((entry) => entry.skuId === skuId)) continue;
      const info = priceFromInfo(priceMap[skuId]);
      entries.push({ skuId, price: info.price, currency: info.currency, stock: null, inStock: true });
    }
  }

  if (entries.length === 0) return null;

  const priced = entries.filter((entry): entry is ResolvedSku & { price: number } => entry.price !== null && entry.price > 0);
  if (priced.length === 0) return entries[0] ?? null;

  const ascending = [...priced].sort((a, b) => a.price - b.price);
  if (!neededAmount || neededAmount <= 0) return ascending[0] ?? null;

  const covering = ascending.filter(
    (entry) => entry.price >= neededAmount && entry.price <= Math.max(neededAmount * 1.55, neededAmount + 4),
  );
  if (covering.length > 0) return covering[0] ?? null;

  const below = ascending.filter((entry) => entry.price < neededAmount);
  if (below.length > 0) return below[below.length - 1] ?? null;
  return ascending[0] ?? null;
}
