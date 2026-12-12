import type { LatestOrder } from './types';

export const LATEST_ORDER_KEY = 'latestAliOrder';

const ORDER_ID_RE = /\b([0-9]{15,20})\b/;
const EBAY_ORDER_ID_RE = /\b(\d{2}-\d{5}-\d{5})\b/;

export interface ParsedOrderMoney {
  raw: string;
  value: number;
  currency: string;
}

const MONEY_RE = /([£$€¥]|US\s*\$|A\$|C\$)?\s*(\d{1,3}(?:,\d{3})*(?:\.\d{2})|\d+(?:\.\d{2}))(?:\s*(USD|GBP|EUR|AUD|CAD|CNY))?/gi;

function currencyFrom(text: string, symbol?: string, code?: string): string {
  if (code) return code.toUpperCase();
  if (!symbol) return '';
  if (/A\$/.test(symbol)) return 'AUD';
  if (/C\$/.test(symbol)) return 'CAD';
  if (/[£]/.test(symbol)) return 'GBP';
  if (/[€]/.test(symbol)) return 'EUR';
  if (/[¥]/.test(symbol)) return 'CNY';
  return 'USD';
}

export function findOrderId(text: string): string | null {
  return text.match(ORDER_ID_RE)?.[1] ?? null;
}

export function findEbayOrderId(text: string): string | null {
  return text.match(EBAY_ORDER_ID_RE)?.[1] ?? null;
}

/**
 * Extract money candidates in page order. Callers choose the label they need
 * (order total vs item price vs shipping) rather than assuming the first number.
 */
export function moneyCandidates(text: string): ParsedOrderMoney[] {
  const out: ParsedOrderMoney[] = [];
  for (const match of text.matchAll(MONEY_RE)) {
    const symbol = match[1]?.replace(/\s/g, '');
    const value = Number.parseFloat((match[2] ?? '').replace(/,/g, ''));
    if (!Number.isFinite(value)) continue;
    out.push({
      raw: match[0].trim(),
      value,
      currency: currencyFrom(text, symbol, match[3]),
    });
  }
  return out;
}

export interface OrderCostResult {
  numeric: string;
  raw: string;
  currency: string;
}

/**
 * Find the order total on an AliExpress order card/detail page.
 * Prefers an explicitly labelled total; falls back to the largest amount.
 */
export function extractOrderCost(text: string): OrderCostResult | null {
  const normalized = text.replace(/\u00a0/g, ' ');
  const labelled =
    /(?:order\s+total|total\s+(?:price|amount|cost)?|grand\s+total|total)\s*[:\-]?\s*([^\n]{0,60})/gi;
  const labelledAmounts: ParsedOrderMoney[] = [];
  for (const match of normalized.matchAll(labelled)) {
    labelledAmounts.push(...moneyCandidates(match[1] ?? ''));
  }
  if (labelledAmounts.length > 0) {
    const chosen = labelledAmounts.reduce((best, candidate) =>
      candidate.value > best.value ? candidate : best,
    );
    return {
      numeric: chosen.value.toFixed(2),
      raw: chosen.raw,
      currency: chosen.currency || 'USD',
    };
  }

  const amounts = moneyCandidates(normalized);
  if (amounts.length === 0) return null;
  const chosen = amounts.reduce((best, candidate) => (candidate.value > best.value ? candidate : best));
  return {
    numeric: chosen.value.toFixed(2),
    raw: chosen.raw,
    currency: chosen.currency || 'USD',
  };
}

export function latestOrderFrom(
  orderId: string,
  cost: OrderCostResult | null,
  now = Date.now(),
): LatestOrder {
  return {
    orderId,
    cost: cost?.numeric ?? '',
    currency: cost?.currency || undefined,
    at: now,
  };
}

/**
 * eBay order details: net earnings are the number the seller books.
 * Prefer label proximity, then fall back to the largest plausible value.
 */
export function extractEbayNet(text: string): ParsedOrderMoney | null {
  const normalized = text.replace(/\u00a0/g, ' ');
  const patterns = [
    /(?:net\s+(?:earnings|proceeds|amount)|you\s+earn(?:ed)?|payout)\s*[:\-]?\s*([^\n]{0,80})/i,
    /(?:order\s+total|total)\s*[:\-]?\s*([^\n]{0,80})/i,
  ];
  for (const pattern of patterns) {
    const match = normalized.match(pattern);
    if (!match?.[1]) continue;
    const money = moneyCandidates(match[1])[0];
    if (money) return money;
  }
  const all = moneyCandidates(normalized);
  if (all.length === 0) return null;
  return all.reduce((best, candidate) => (candidate.value > best.value ? candidate : best));
}

export function formatOrderForCopy(order: LatestOrder): string {
  return order.cost ? `${order.orderId}\t${order.cost}` : order.orderId;
}

export function sheetsUrls(): { blank: string; newSheet: string } {
  return {
    blank: 'https://docs.google.com/spreadsheets/u/0/create',
    newSheet: 'https://docs.google.com/spreadsheets/u/0/',
  };
}
