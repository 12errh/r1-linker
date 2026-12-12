import { normalizeItemId } from './earlybird';

export interface CheckoutItem {
  itemId: string;
  skuId: string;
  quantity: number;
}

export interface CheckoutState {
  currentItems: CheckoutItem[];
  freeShipping: boolean;
  shippingStatus: 'free' | 'paid' | 'unknown';
  neededAmount: number | null;
  currency: string;
  country: string;
  locale: string;
  addressId: string;
}

export interface CheckoutBridgeState extends Partial<CheckoutState> {
  addonTitle?: string;
  addonItems?: Array<{
    productId?: string;
    globalItemId?: string;
    skuId?: string;
    title?: string;
    image?: string;
    price?: number;
  }>;
}

/**
 * Parse the current checkout URL into order lines. AliExpress supports both a
 * single objectId/skuId pair and a `multiProducts=id:sku:qty,...` list.
 */
export function parseCheckoutItemsFromUrl(rawUrl: string): CheckoutItem[] {
  try {
    const url = new URL(rawUrl);
    const params = url.searchParams;
    const multi = params.get('multiProducts');
    if (multi) {
      const items: CheckoutItem[] = [];
      for (const entry of multi.split(',')) {
        const [itemId, skuId, quantity] = entry.trim().split(':');
        if (!itemId || !skuId) continue;
        items.push({
          itemId: normalizeItemId(itemId),
          skuId: skuId.replace(/\D/g, ''),
          quantity: Math.max(1, Number.parseInt(quantity ?? '1', 10) || 1),
        });
      }
      return items;
    }

    const itemId = params.get('objectId') || params.get('productId');
    const skuId = params.get('skuId');
    if (itemId && skuId) {
      return [
        {
          itemId: normalizeItemId(itemId),
          skuId: skuId.replace(/\D/g, ''),
          quantity: Math.max(1, Number.parseInt(params.get('quantity') ?? '1', 10) || 1),
        },
      ];
    }
  } catch {
    // Invalid URL: no checkout lines.
  }
  return [];
}

export interface BuiltCheckoutUrl {
  ok: boolean;
  url?: string;
  combinedItems?: CheckoutItem[];
  error?: string;
}

/**
 * Build a confirm.html URL that combines the current checkout lines with the
 * filler item(s). Ordering and dedupe mirror AliExpress: existing lines win,
 * and an item already in the order is never added twice.
 */
export function buildMultiProductsCheckoutUrl(
  currentUrl: string,
  currentItems: CheckoutItem[],
  addedItems: Array<Partial<CheckoutItem> & { globalItemId?: string; productId?: string }>,
  options: { addressId?: string; orderFrom?: string } = {},
): BuiltCheckoutUrl {
  let parsed: URL;
  try {
    parsed = new URL(currentUrl);
  } catch {
    return { ok: false, error: 'Invalid checkout URL.' };
  }

  const base = currentItems.length > 0 ? currentItems : parseCheckoutItemsFromUrl(currentUrl);
  const merged: CheckoutItem[] = [];
  const byKey = new Map<string, CheckoutItem>();

  const push = (raw: Partial<CheckoutItem> & { globalItemId?: string; productId?: string }, addition: boolean): void => {
    const itemId = normalizeItemId(String(raw.globalItemId || raw.itemId || raw.productId || ''));
    const skuId = String(raw.skuId || '').replace(/\D/g, '');
    const quantity = Math.max(1, Number.parseInt(String(raw.quantity ?? '1'), 10) || 1);
    if (!itemId || !skuId) return;

    const key = `${itemId}:${skuId}`;
    const existing = byKey.get(key);
    if (existing) {
      if (!addition) existing.quantity = quantity;
      return;
    }

    const entry = { itemId, skuId, quantity };
    byKey.set(key, entry);
    merged.push(entry);
  };

  for (const item of base) push(item, false);
  for (const item of addedItems) push(item, true);

  if (merged.length === 0) {
    return { ok: false, error: 'Could not detect the current checkout item and SKU.' };
  }

  const next = new URL(`${parsed.origin}/p/trade/confirm.html`);
  for (const key of ['from', 'countryCode', 'currency', 'addressId', 'provinceCode', 'cityCode']) {
    const value = parsed.searchParams.get(key);
    if (value) next.searchParams.set(key, value);
  }
  if (!next.searchParams.get('from')) next.searchParams.set('from', 'aliexpress');
  if (options.addressId) next.searchParams.set('addressId', String(options.addressId));
  next.searchParams.set('orderFrom', options.orderFrom || 'BUY_NOW');

  // confirm.html splits multiProducts on raw ',' and ':' without decoding it.
  const multiRaw = merged.map((item) => `${item.itemId}:${item.skuId}:${item.quantity}`).join(',');
  const query = next.searchParams.toString();
  return {
    ok: true,
    url: `${next.origin}${next.pathname}?${query ? `${query}&` : ''}multiProducts=${multiRaw}`,
    combinedItems: merged,
  };
}

/** Parse "Add $3.19 more for free shipping" style banners. */
export function parseRemainingThreshold(text: string | null | undefined): number | null {
  if (!text) return null;
  const clean = String(text)
    .replace(/<[^>]+>/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  const match = clean.match(
    /(?:add|spend|buy|reach|get)?\s*(?:[A-Za-z]{1,4}\s*)?(?:[^\d\s]{1,4}\s*)?(\d[\d.,]*)(?:\s*[^\d\s]{1,4})?\s*(?:more\s+)?(?:for|to\s+(?:get|unlock|enjoy))\s+free\s+shipping/i,
  );
  if (!match?.[1]) return null;
  return parseMoneyAmount(match[1]);
}

export function parseMoneyAmount(raw: string | number | null | undefined): number | null {
  if (typeof raw === 'number') return Number.isFinite(raw) ? raw : null;
  if (!raw) return null;
  const match = String(raw).match(/(\d[\d.,]*)/);
  if (!match?.[1]) return null;

  let value = match[1];
  if (/,\d{1,2}$/.test(value)) value = value.replace(/\./g, '').replace(',', '.');
  else value = value.replace(/,/g, '');
  const parsed = Number.parseFloat(value);
  return Number.isFinite(parsed) ? parsed : null;
}

export function inferCurrency(text: string | null | undefined): string {
  const value = String(text ?? '');
  if (/\bA\s*[$＄]|\bAUD\b/i.test(value)) return 'AUD';
  if (/\bC\s*[$＄]|\bCAD\b/i.test(value)) return 'CAD';
  if (/[£￡]|\bGBP\b/i.test(value)) return 'GBP';
  if (/€|\bEUR\b/i.test(value)) return 'EUR';
  if (/\bPKR\b/i.test(value)) return 'PKR';
  if (/\bJPY\b|¥/i.test(value)) return 'JPY';
  if (/\bUS\s*[$＄]|[$＄]|\bUSD\b/i.test(value)) return 'USD';
  return '';
}

export interface ShippingSummary {
  freeShipping: boolean;
  shippingStatus: 'free' | 'paid' | 'unknown';
  fee: number | null;
}

/** Read a checkout summary row or group block for its shipping fee. */
export function parseShippingSummary(text: string | null | undefined): ShippingSummary {
  const value = String(text ?? '').replace(/\u00a0/g, ' ');
  const shippingMatch = value.match(/shipping(?:\s+fee)?\s*[:：]?\s*([^\n]{0,60})/i);
  const region = shippingMatch?.[1] ?? '';
  if (/\bfree\b/i.test(region)) return { freeShipping: true, shippingStatus: 'free', fee: 0 };
  const fee = parseMoneyAmount(region);
  if (fee !== null) return { freeShipping: fee <= 0, shippingStatus: fee <= 0 ? 'free' : 'paid', fee };
  return { freeShipping: false, shippingStatus: 'unknown', fee: null };
}
