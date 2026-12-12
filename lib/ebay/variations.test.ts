import { describe, expect, it } from 'vitest';
import {
  MAX_VARIATION_COMBINATIONS,
  activeAttributes,
  buildVariationPlan,
  medianVariantPrice,
  normalizeAttributeName,
  normalizeAttributeValue,
  skuFor,
} from './variations';

describe('variation plan', () => {
  const attributes = [
    { name: 'Color', values: ['Red', 'Blue'] },
    { name: 'Size', values: ['S', 'M', 'L'] },
    { name: 'Style', values: ['Only one'] },
  ];
  const variants = [
    { skuId: 'a', label: 'Red S', price: 9.5, image: 'https://ae01.alicdn.com/kf/red.jpg', stock: 4 },
    { skuId: 'b', label: 'Blue M', price: 11 },
  ];

  it('keeps only multi-value attributes and builds the cartesian grid', () => {
    const plan = buildVariationPlan(attributes, variants, { defaultPrice: 10, defaultQty: 2 });
    expect(plan.attributes.map((attribute) => attribute.name)).toEqual(['Color', 'Size']);
    expect(plan.rows).toHaveLength(6);
    expect(plan.rows[0]).toMatchObject({
      combo: { Color: 'Red', Size: 'S' },
      price: 9.5,
      qty: 2,
      image: 'https://ae01.alicdn.com/kf/red.jpg',
      skuId: 'a',
    });
    expect(plan.rows.find((row) => row.combo.Color === 'Blue' && row.combo.Size === 'M')?.price).toBe(11);
    expect(plan.rows.find((row) => row.combo.Color === 'Blue' && row.combo.Size === 'L')?.price).toBe(10);
    expect(plan.truncated).toBe(false);
  });

  it('caps huge matrices and explains the truncation', () => {
    const wide = [
      { name: 'A', values: Array.from({ length: 20 }, (_, i) => `a${i}`) },
      { name: 'B', values: Array.from({ length: 20 }, (_, i) => `b${i}`) },
      { name: 'C', values: Array.from({ length: 20 }, (_, i) => `c${i}`) },
    ];
    const plan = buildVariationPlan(wide);
    expect(plan.rows).toHaveLength(MAX_VARIATION_COMBINATIONS);
    expect(plan.truncated).toBe(true);
    expect(plan.notes.join(' ')).toMatch(/combinations/);
  });

  it('falls back to a single item when no attribute repeats', () => {
    const plan = buildVariationPlan([{ name: 'Color', values: ['Red'] }]);
    expect(plan.rows).toHaveLength(1);
    expect(plan.attributes).toEqual([]);
    expect(plan.notes.join(' ')).toMatch(/single item/i);
  });

  it('derives active attributes from enabled rows', () => {
    const plan = buildVariationPlan(attributes, variants);
    plan.rows[0]!.enabled = false;
    const active = activeAttributes(plan.rows);
    expect(active.find((attribute) => attribute.name === 'Color')?.values).toEqual(['Red', 'Blue']);
  });
});

describe('variation field normalization', () => {
  it('strips characters eBay rejects and caps length', () => {
    expect(normalizeAttributeName('  Color | / Red  ')).toBe('Color Red');
    expect(normalizeAttributeValue('A'.repeat(80))).toHaveLength(50);
    expect(normalizeAttributeName('ＡＢＣ')).toBe('ABC');
  });

  it('builds a stable SKU from the combination', () => {
    expect(skuFor({ Color: 'Dark Red', Size: 'XL' })).toBe('R1-DARK-RED-XL');
    expect(skuFor({ Color: 'Red', Size: 'L' }, 'SKU')).toBe('SKU-RED-L');
  });

  it('takes the median of variant prices', () => {
    expect(medianVariantPrice([{ skuId: 'a', label: '', price: 3 }, { skuId: 'b', label: '', price: 1 }])).toBe(2);
    expect(medianVariantPrice([{ skuId: 'a', label: '', price: 5 }])).toBe(5);
    expect(medianVariantPrice([], 7)).toBe(7);
  });
});
