import { describe, expect, it } from 'vitest';
import {
  buildMultiProductsCheckoutUrl,
  inferCurrency,
  parseCheckoutItemsFromUrl,
  parseMoneyAmount,
  parseRemainingThreshold,
  parseShippingSummary,
} from './checkout';

const CONFIRM =
  'https://www.aliexpress.com/p/trade/confirm.html?from=aliexpress&countryCode=US&currency=USD&addressId=123456789';

describe('checkout URL parsing', () => {
  it('reads multiProducts lines', () => {
    const items = parseCheckoutItemsFromUrl(
      `${CONFIRM}&multiProducts=1005006123456789:1200000000000001:2,1005006123456790:1200000000000002:1`,
    );
    expect(items).toEqual([
      { itemId: '1005006123456789', skuId: '1200000000000001', quantity: 2 },
      { itemId: '1005006123456790', skuId: '1200000000000002', quantity: 1 },
    ]);
  });

  it('reads single objectId/skuId lines', () => {
    const items = parseCheckoutItemsFromUrl(`${CONFIRM}&objectId=1005006123456789&skuId=1200000000000001&quantity=3`);
    expect(items).toEqual([{ itemId: '1005006123456789', skuId: '1200000000000001', quantity: 3 }]);
  });

  it('returns nothing for invalid or unrelated URLs', () => {
    expect(parseCheckoutItemsFromUrl('not a url')).toEqual([]);
    expect(parseCheckoutItemsFromUrl(CONFIRM)).toEqual([]);
  });
});

describe('checkout URL building', () => {
  it('merges the current order with filler items and dedupes', () => {
    const current = parseCheckoutItemsFromUrl(`${CONFIRM}&multiProducts=1005006123456789:1200000000000001:2`);
    const built = buildMultiProductsCheckoutUrl(
      `${CONFIRM}&multiProducts=1005006123456789:1200000000000001:2`,
      current,
      [
        { itemId: '1005006123456790', skuId: '1200000000000002', quantity: 1 },
        { itemId: '1005006123456789', skuId: '1200000000000001', quantity: 5 },
      ],
      { addressId: '999' },
    );
    expect(built.ok).toBe(true);
    expect(built.combinedItems).toEqual([
      { itemId: '1005006123456789', skuId: '1200000000000001', quantity: 2 },
      { itemId: '1005006123456790', skuId: '1200000000000002', quantity: 1 },
    ]);
    expect(built.url).toContain(
      'multiProducts=1005006123456789:1200000000000001:2,1005006123456790:1200000000000002:1',
    );
    expect(built.url).toContain('addressId=999');
    expect(built.url).toContain('orderFrom=BUY_NOW');
    expect(built.url).not.toContain('objectId=');
  });

  it('fails clearly when nothing can be merged', () => {
    const built = buildMultiProductsCheckoutUrl('https://www.aliexpress.com/p/trade/confirm.html', [], []);
    expect(built.ok).toBe(false);
    expect(built.error).toMatch(/detect/i);
    expect(buildMultiProductsCheckoutUrl('nope', [], [{ itemId: '1', skuId: '2' }]).ok).toBe(false);
  });
});

describe('money and shipping text', () => {
  it('parses localized amounts', () => {
    expect(parseMoneyAmount('US $12.99')).toBe(12.99);
    expect(parseMoneyAmount('1.234,56')).toBe(1234.56);
    expect(parseMoneyAmount('8,38')).toBe(8.38);
    expect(parseMoneyAmount(null)).toBeNull();
  });

  it('reads the free-shipping gap from banners', () => {
    expect(parseRemainingThreshold('Add $3.19 more for free shipping')).toBe(3.19);
    expect(parseRemainingThreshold('Spend £12.00 for free shipping')).toBe(12);
    expect(parseRemainingThreshold('Add 2 more items')).toBeNull();
    expect(parseRemainingThreshold(null)).toBeNull();
  });

  it('infers currencies from symbols', () => {
    expect(inferCurrency('A$10')).toBe('AUD');
    expect(inferCurrency('£10')).toBe('GBP');
    expect(inferCurrency('€10')).toBe('EUR');
    expect(inferCurrency('$10')).toBe('USD');
    expect(inferCurrency('10')).toBe('');
  });

  it('summarizes shipping rows', () => {
    expect(parseShippingSummary('Shipping: Free')).toMatchObject({ shippingStatus: 'free', fee: 0 });
    expect(parseShippingSummary('Shipping fee: $2.99')).toMatchObject({ shippingStatus: 'paid', fee: 2.99 });
    expect(parseShippingSummary('Delivery estimate: 5 days')).toMatchObject({ shippingStatus: 'unknown' });
  });
});
