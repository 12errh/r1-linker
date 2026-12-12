import { describe, expect, it } from 'vitest';
import {
  parseAliProductUrl,
  parseEbayItemUrl,
  productFolderName,
  sanitizeSegment,
} from './urls';

describe('parseAliProductUrl', () => {
  it('parses /item/ URLs on all families', () => {
    const com = parseAliProductUrl('https://www.aliexpress.com/item/1005001234567890.html');
    expect(com?.itemId).toBe('1005001234567890');
    expect(com?.family).toBe('com');

    const us = parseAliProductUrl('https://www.aliexpress.us/item/3256801234567890.html');
    expect(us?.family).toBe('us');

    const ru = parseAliProductUrl('https://aliexpress.ru/item/1005001234567890.html');
    expect(ru?.family).toBe('ru');
  });

  it('parses short /i/ URLs and deal params', () => {
    expect(parseAliProductUrl('https://www.aliexpress.com/i/1005009999999999.html')?.itemId).toBe(
      '1005009999999999',
    );
    expect(
      parseAliProductUrl('https://www.aliexpress.com/ssr/300000?productIds=1005001111111111')?.itemId,
    ).toBe('1005001111111111');
  });

  it('rejects non-AliExpress hosts and unrelated pages', () => {
    expect(parseAliProductUrl('https://example.com/item/1005001234567890.html')).toBeNull();
    expect(parseAliProductUrl('https://www.aliexpress.com/w/wholesale-shoes.html')).toBeNull();
  });
});

describe('eBay URL parsing', () => {
  it('parses marketplace URLs and query params', () => {
    expect(parseEbayItemUrl('https://www.ebay.com/itm/123456789012')?.itemId).toBe('123456789012');
    expect(parseEbayItemUrl('https://www.ebay.co.uk/itm/Some-Title/123456789012')?.itemId).toBe(
      '123456789012',
    );
    expect(parseEbayItemUrl('https://www.ebay.de/itm/123456789012?hash=x')?.site).toBe('ebay.de');
    expect(parseEbayItemUrl('https://www.ebay.com/itm?item=123456789012')?.itemId).toBe(
      '123456789012',
    );
  });

  it('rejects non-eBay hosts', () => {
    expect(parseEbayItemUrl('https://example.com/itm/123456789012')).toBeNull();
  });
});

describe('filename helpers', () => {
  it('sanitizes reserved characters and caps length', () => {
    expect(sanitizeSegment('a/b:c*?"<>|', 20)).toBe('a b c');
    expect(productFolderName('1005001234567890', 'A very long product title that should be cut')).toMatch(
      /^1005001234567890_/,
    );
    expect(productFolderName('1', '').length).toBeGreaterThan(0);
  });
});
