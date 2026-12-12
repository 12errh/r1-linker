import { clampQuantity } from '../format';

export const MAX_VARIATION_COMBINATIONS = 120;
export const MAX_VARIATION_VALUES = 20;
export const MAX_ATTRIBUTE_NAME = 40;
export const MAX_ATTRIBUTE_VALUE = 50;

export interface SourceAttribute {
  name: string;
  values: string[];
}

export interface SourceVariant {
  skuId: string;
  label: string;
  image?: string;
  price?: number;
  stock?: number;
}

export interface VariationRow {
  enabled: boolean;
  sku: string;
  price: number;
  qty: number;
  image?: string;
  combo: Record<string, string>;
  skuId?: string;
  stock?: number;
}

export interface VariationPlan {
  attributes: Array<{ name: string; values: string[] }>;
  rows: VariationRow[];
  truncated: boolean;
  notes: string[];
}

/** eBay's variations UI rejects overlong names; normalize whitespace and full-width chars. */
export function normalizeAttributeName(raw: string): string {
  return raw
    .normalize('NFKC')
    .replace(/[|\\/:*?"<>#]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, MAX_ATTRIBUTE_NAME);
}

export function normalizeAttributeValue(raw: string): string {
  return raw
    .normalize('NFKC')
    .replace(/[|\\/:*?"<>#]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, MAX_ATTRIBUTE_VALUE);
}

export function skuFor(combo: Record<string, string>, prefix = 'R1'): string {
  const parts = Object.values(combo)
    .map((value) =>
      value
        .normalize('NFKD')
        .replace(/[^a-zA-Z0-9]+/g, '-')
        .replace(/^-|-$/g, '')
        .slice(0, 14)
        .toUpperCase(),
    )
    .filter(Boolean);
  return [prefix, ...parts].join('-').slice(0, 50);
}

function cartesian<T>(groups: T[][]): T[][] {
  return groups.reduce<T[][]>(
    (acc, group) => acc.flatMap((prefix) => group.map((value) => [...prefix, value])),
    [[]],
  );
}

/**
 * Turn the scraped AliExpress SKU matrix into an eBay variation plan.
 * Keeps only the attributes that actually have two or more distinct values,
 * matching how eBay models variation axes.
 */
export function buildVariationPlan(
  attributes: SourceAttribute[],
  variants: SourceVariant[] = [],
  options: { defaultPrice?: number; defaultQty?: number; maxRows?: number } = {},
): VariationPlan {
  const notes: string[] = [];
  const bySku = new Map<string, SourceVariant>();
  for (const variant of variants) {
    if (variant.skuId) bySku.set(variant.skuId, variant);
  }

  const cleaned = attributes
    .map((attribute) => {
      const name = normalizeAttributeName(attribute.name);
      const values = [...new Set(attribute.values.map(normalizeAttributeValue).filter(Boolean))];
      return { name, values };
    })
    .filter((attribute) => attribute.name && attribute.values.length > 0)
    .map((attribute) => ({ ...attribute, values: attribute.values.slice(0, MAX_VARIATION_VALUES) }))
    .filter((attribute) => attribute.values.length > 1);

  if (cleaned.length === 0) {
    notes.push('No multi-value attributes were found; this product will be listed as a single item.');
  }
  if (cleaned.length > 3) notes.push('Only the first three attributes are used so the grid stays editable.');

  const active = cleaned.slice(0, 3);
  const maxRows = options.maxRows ?? MAX_VARIATION_COMBINATIONS;
  const combinations = cartesian(active.map((attribute) => attribute.values));
  const truncated = combinations.length > maxRows;
  if (truncated) {
    notes.push(
      `This product has ${combinations.length} combinations; only the first ${maxRows} rows were created.`,
    );
  }

  const rows = combinations.slice(0, maxRows).map((values) => {
    const combo: Record<string, string> = {};
    active.forEach((attribute, index) => {
      combo[attribute.name] = values[index] ?? '';
    });

    const variant = variants.find((candidate) => {
      if (!candidate.label) return false;
      const label = candidate.label.toLowerCase();
      return values.every((value) => {
        const escaped = value.toLowerCase().replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
        return new RegExp(`(^|[^a-z0-9])${escaped}([^a-z0-9]|$)`, 'i').test(label);
      });
    });

    return {
      enabled: true,
      sku: skuFor(combo),
      price: variant?.price && variant.price > 0 ? variant.price : (options.defaultPrice ?? 0),
      qty: clampQuantity(options.defaultQty ?? 2, 1, 999),
      image: variant?.image,
      combo,
      skuId: variant?.skuId,
      stock: variant?.stock,
    };
  });

  void bySku;
  return { attributes: active, rows, truncated, notes };
}

export function activeAttributes(rows: VariationRow[]): Array<{ name: string; values: string[] }> {
  const enabled = rows.filter((row) => row.enabled);
  const names = new Set<string>();
  for (const row of enabled) {
    for (const name of Object.keys(row.combo)) names.add(name);
  }

  return [...names].map((name) => ({
    name,
    values: [...new Set(enabled.map((row) => row.combo[name]).filter((value): value is string => Boolean(value)))],
  }));
}

/** Price suggestion for a multi-variation listing: median of supplier variant prices. */
export function medianVariantPrice(variants: SourceVariant[], fallback = 0): number {
  const prices = variants
    .map((variant) => variant.price ?? 0)
    .filter((price) => price > 0)
    .sort((a, b) => a - b);
  if (prices.length === 0) return fallback;
  const middle = Math.floor(prices.length / 2);
  return prices.length % 2 === 0
    ? (prices[middle - 1]! + prices[middle]!) / 2
    : prices[middle]!;
}
