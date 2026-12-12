const CURRENCY_BY_SYMBOL: Array<[RegExp, string]> = [
  [/A\$|AUD/i, 'AUD'],
  [/C\$|CAD/i, 'CAD'],
  [/US\$|USD/i, 'USD'],
  [/£|GBP/i, 'GBP'],
  [/€|EUR/i, 'EUR'],
  [/¥|CNY|RMB/i, 'CNY'],
  [/\$/, 'USD'],
];

const SYMBOL_BY_CURRENCY: Record<string, string> = {
  USD: '$',
  GBP: '£',
  EUR: '€',
  AUD: 'A$',
  CAD: 'C$',
  CNY: '¥',
  JPY: '¥',
};

export interface ParsedPrice {
  value: number;
  currency: string;
  raw: string;
}

/** Pull the first sensible price out of marketplace text. */
export function parsePrice(input: string | number | null | undefined): ParsedPrice | null {
  if (typeof input === 'number') {
    return Number.isFinite(input) && input > 0
      ? { value: input, currency: '', raw: String(input) }
      : null;
  }
  if (!input) return null;

  const raw = String(input).replace(/\u00a0/g, ' ').trim();
  if (!raw) return null;

  const currency = CURRENCY_BY_SYMBOL.find(([re]) => re.test(raw))?.[1] ?? '';
  const matches = raw.match(/\d{1,3}(?:[,\s]\d{3})*(?:[.,]\d{1,2})?|\d+(?:[.,]\d{1,2})?/g);
  if (!matches?.length) return null;

  for (const match of matches) {
    let normalized = match.replace(/\s/g, '');
    const lastComma = normalized.lastIndexOf(',');
    const lastDot = normalized.lastIndexOf('.');
    if (lastComma > lastDot) {
      normalized = normalized.replace(/\./g, '').replace(',', '.');
    } else if (lastDot >= 0) {
      normalized = normalized.replace(/,/g, '');
    }
    const value = Number.parseFloat(normalized);
    if (Number.isFinite(value) && value > 0) return { value, currency, raw };
  }
  return null;
}

export function currencySymbol(currency: string): string {
  return SYMBOL_BY_CURRENCY[currency.toUpperCase()] ?? `${currency.toUpperCase()} `;
}

export function formatMoney(
  value: number,
  currency = 'USD',
  options: { decimals?: boolean } = {},
): string {
  const decimals = options.decimals ?? !Number.isInteger(value);
  const rounded = decimals ? Math.round(value * 100) / 100 : Math.round(value);
  const fixed = decimals ? rounded.toFixed(2) : String(rounded);
  const [whole, fraction] = fixed.split('.');
  const grouped = (whole ?? '0').replace(/\B(?=(\d{3})+(?!\d))/g, ',');
  return `${currencySymbol(currency)}${grouped}${fraction ? `.${fraction}` : ''}`;
}

export function roundMoney(value: number): number {
  return Math.round((value + Number.EPSILON) * 100) / 100;
}

export type MarkupMode = 'percent' | 'fixed';

export interface Markup {
  mode: MarkupMode;
  value: number;
}

/**
 * Apply a resale markup to a supplier price.
 * Percent markup is on cost (cost * (1 + p/100)), fixed adds a flat amount.
 */
export function applyMarkup(base: number, markup: Markup): number {
  if (!Number.isFinite(base) || base <= 0) return 0;
  const value = Number.isFinite(markup.value) ? markup.value : 0;
  const raw = markup.mode === 'percent' ? base * (1 + value / 100) : base + value;
  return roundMoney(Math.max(0, raw));
}

export function parseMarkup(
  modeRaw: string | undefined,
  valueRaw: string | number | undefined,
): Markup {
  const mode: MarkupMode = modeRaw === 'fixed' ? 'fixed' : 'percent';
  const value = typeof valueRaw === 'number' ? valueRaw : Number.parseFloat(String(valueRaw ?? ''));
  return { mode, value: Number.isFinite(value) ? value : 0 };
}

export function clampQuantity(raw: unknown, min = 1, max = 999): number {
  const value = typeof raw === 'number' ? raw : Number.parseInt(String(raw ?? ''), 10);
  if (!Number.isFinite(value)) return min;
  return Math.min(max, Math.max(min, Math.floor(value)));
}

/** eBay marketing titles are capped at 80 characters. */
export function clampTitle(raw: string, max = 80): string {
  return raw.replace(/\s+/g, ' ').trim().slice(0, max).trim();
}

export function titleCleanup(raw: string): string {
  return raw
    .replace(/[\u200b-\u200d\ufeff]/g, '')
    .replace(/[|•·]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}
