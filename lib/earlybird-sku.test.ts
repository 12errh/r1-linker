import { describe, expect, it } from 'vitest';
import { extractCheapestSkuFromHtml } from './earlybird-sku';

const HTML = `<html><script>
window.__INIT_DATA__ = {
  "SKU": {
    "skuPaths": [
      { "skuIdStr": "1200000000000001", "skuStock": 0 },
      { "skuIdStr": "1200000000000002", "skuStock": 12 },
      { "skuIdStr": "1200000000000003", "skuStock": 4 },
      { "skuIdStr": "1200000000000004", "skuStock": 9 }
    ]
  },
  "PRICE": {
    "skuIdStrPriceInfoMap": {
      "1200000000000001": { "salePrice": { "value": 0.5, "currency": "USD" } },
      "1200000000000002": { "salePrice": { "value": 1.2, "currency": "USD" } },
      "1200000000000003": { "salePrice": { "value": 3.4, "currency": "USD" } },
      "1200000000000004": { "salePrice": { "value": 6.5, "currency": "USD" } }
    }
  }
};
</script></html>`;

describe('early bird SKU resolution', () => {
  it('ignores out-of-stock SKUs and picks the cheapest salable one', () => {
    const sku = extractCheapestSkuFromHtml(HTML);
    expect(sku?.skuId).toBe('1200000000000002');
    expect(sku?.price).toBe(1.2);
    expect(sku?.currency).toBe('USD');
  });

  it('prefers a SKU that covers the free-shipping gap without overshooting', () => {
    expect(extractCheapestSkuFromHtml(HTML, 3)?.skuId).toBe('1200000000000003');
    expect(extractCheapestSkuFromHtml(HTML, 5)?.skuId).toBe('1200000000000004');
  });

  it('falls back to the highest sub-threshold SKU when nothing covers the gap', () => {
    expect(extractCheapestSkuFromHtml(HTML, 20)?.skuId).toBe('1200000000000004');
  });

  it('falls back to a bare sku id when skuPaths is missing', () => {
    const sku = extractCheapestSkuFromHtml('<script>{"skuId":"1200000000000099"}</script>');
    expect(sku?.skuId).toBe('1200000000000099');
  });

  it('returns null when the page has no SKU data', () => {
    expect(extractCheapestSkuFromHtml('<html>nothing</html>')).toBeNull();
    expect(extractCheapestSkuFromHtml('')).toBeNull();
  });
});
