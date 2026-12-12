import { describe, expect, it } from 'vitest';
import { buildProductUrl, extractProductId, isBundleDealHref, shouldScanProductCards } from './bundle';

describe('bundle helpers', () => {
  it('extracts product ids from queries, paths, encoded URLs and JSON', () => {
    expect(extractProductId('https://www.aliexpress.com/ssr/300000?productIds=1005006123456789')).toBe(
      '1005006123456789',
    );
    expect(extractProductId('https://www.aliexpress.com/item/1005006123456789.html')).toBe(
      '1005006123456789',
    );
    expect(
      extractProductId('https%3A%2F%2Fwww.aliexpress.com%2Fssr%2F300000%3FproductIds%3D1005006123456789'),
    ).toBe('1005006123456789');
    expect(extractProductId('{"productId":"1005006123456789"}')).toBe('1005006123456789');
    expect(extractProductId('nothing here')).toBeNull();
  });

  it('classifies deal wrappers but not direct product pages', () => {
    expect(isBundleDealHref('https://www.aliexpress.com/ssr/300000?productIds=1')).toBe(true);
    expect(isBundleDealHref('https://www.aliexpress.com/p/bundle-deals/index.html')).toBe(true);
    expect(isBundleDealHref('https://www.aliexpress.com/gcp/300000?outBizId=1')).toBe(true);
    expect(isBundleDealHref('https://www.aliexpress.com/item/1005006123456789.html')).toBe(false);
    expect(isBundleDealHref('not a url')).toBe(false);
  });

  it('scans storefronts but never checkout, cart or account pages', () => {
    expect(shouldScanProductCards({ pathname: '/', search: '' })).toBe(true);
    expect(shouldScanProductCards({ pathname: '/w/wholesale-shoes.html', search: '?SearchText=shoes' })).toBe(
      true,
    );
    expect(shouldScanProductCards({ pathname: '/item/1005006123456789.html', search: '' })).toBe(true);
    expect(shouldScanProductCards({ pathname: '/p/trade/confirm.html', search: '' })).toBe(false);
    expect(shouldScanProductCards({ pathname: '/p/shoppingcart', search: '' })).toBe(false);
    expect(shouldScanProductCards({ pathname: '/login', search: '' })).toBe(false);
  });

  it('keeps the regional origin when building product URLs', () => {
    expect(buildProductUrl('1005006123456789')).toBe(
      'https://www.aliexpress.com/item/1005006123456789.html',
    );
    expect(buildProductUrl('1005006123456789', 'www.aliexpress.us')).toBe(
      'https://www.aliexpress.us/item/1005006123456789.html',
    );
    expect(buildProductUrl('1005006123456789', 'www.aliexpress.ru')).toBe(
      'https://www.aliexpress.ru/item/1005006123456789.html',
    );
    expect(buildProductUrl('abc')).toBeNull();
  });
});
