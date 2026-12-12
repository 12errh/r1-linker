import { describe, expect, it } from 'vitest';
import type { EarlyBirdCandidate } from './types';
import {
  EB_US_GLOBAL_OFFSET,
  buildChoiceSearchUrl,
  extractProductsFromHtml,
  normalizeItemId,
  rankCandidates,
  toUsGlobalItemId,
} from './earlybird';

describe('item id families', () => {
  it('round-trips the AliExpress US offset', () => {
    const local = '1005006123456789';
    const global = (BigInt(local) + EB_US_GLOBAL_OFFSET).toString();
    expect(toUsGlobalItemId(local)).toBe(global);
    expect(normalizeItemId(global, 'us')).toBe(local);
    expect(normalizeItemId(local, 'us')).toBe(local);
    expect(normalizeItemId('12ab34', 'com')).toBe('1234');
  });
});

describe('Choice search URL', () => {
  it('builds a choice-filtered search with paging and price bounds', () => {
    const url = new URL(
      buildChoiceSearchUrl('phone case', { page: 2, minPrice: 1, maxPrice: 5, sort: 'price_asc' }),
    );
    expect(url.hostname).toBe('www.aliexpress.com');
    expect(url.pathname).toBe('/w/wholesale-phone-case.html');
    expect(url.searchParams.get('g')).toBe('y');
    expect(url.searchParams.get('SearchText')).toBe('phone case');
    expect(url.searchParams.get('selectedSwitches')).toBe('choice');
    expect(url.searchParams.get('page')).toBe('2');
    expect(url.searchParams.get('minPrice')).toBe('1');
    expect(url.searchParams.get('SortType')).toBe('price_asc');
  });

  it('omits page 1 and empty sort', () => {
    const url = new URL(buildChoiceSearchUrl('shoes', { page: 1, sort: '' }));
    expect(url.searchParams.has('page')).toBe(false);
    expect(url.searchParams.has('SortType')).toBe(false);
  });
});

describe('search HTML extraction', () => {
  it('reads structured data and SSR globals, then dedupes by item id', () => {
    const html = `
      <script type="application/ld+json">
        {"@type":"Product","name":"Ceramic Mug","image":"https://ae01.alicdn.com/kf/mug.jpg","offers":{"price":"3.50","priceCurrency":"USD"},"sku":"1005006123456789"}
      </script>
      <script>
        window.__INIT_DATA__ = {"items":[
          {"itemId":"1005006123456789","title":"Ceramic Mug","image":"https://ae01.alicdn.com/kf/mug.jpg","price":{"salePrice":{"value":3.5,"currency":"USD"}}},
          {"productId":"1005006123456790","title":"Glass Cup","imgUrl":"https://ae01.alicdn.com/kf/cup.jpg","salePrice":{"amount":2.25,"formattedPrice":"US $2.25"}}
        ]};
      </script>`;
    const extraction = extractProductsFromHtml(html);
    expect(extraction.parsed).toBe(true);
    expect(extraction.shell).toBe(false);
    const ids = extraction.products.map((product) => product.itemId);
    expect(ids).toContain('1005006123456789');
    expect(ids).toContain('1005006123456790');
    expect(ids.filter((id) => id === '1005006123456789')).toHaveLength(1);
    const cup = extraction.products.find((product) => product.itemId === '1005006123456790');
    expect(cup?.price).toBe(2.25);
    expect(cup?.url).toContain('/item/1005006123456790.html');
  });

  it('detects an empty shell page', () => {
    const extraction = extractProductsFromHtml('<html><body><div id="root"></div></body></html>');
    expect(extraction.products).toEqual([]);
    expect(extraction.shell).toBe(true);
  });

  it('ignores JS bundle strings when detecting a shell page', () => {
    const extraction = extractProductsFromHtml(
      '<html><body><div id="root"></div><script>var a = "itemId"; var b = "productTitle";</script></body></html>',
    );
    expect(extraction.products).toEqual([]);
    expect(extraction.shell).toBe(true);
  });

  it('reads the _dida_config_ init payload assigned as a JS object literal', () => {
    const item = {
      productId: '1005006123456791',
      title: { seoTitle: 'Long SEO title', displayTitle: 'Phone Case' },
      image: { imgUrl: '//ae-pic-a1.aliexpress-media.com/kf/case.jpg' },
      prices: {
        skuId: '12000060762210199',
        currencySymbol: '£',
        salePrice: { minPrice: 3.5, currencyCode: 'GBP' },
      },
      trade: { tradeDesc: '982 sold', realTradeCount: '982' },
    };
    const html = `<script>window._dida_config_ = {"pageName":"search-pc"};window._dida_config_._init_data_= { data: ${JSON.stringify(
      { itemList: { content: [item] } },
    )} };</script><div id="root"></div>`;
    const extraction = extractProductsFromHtml(html);
    expect(extraction.parsed).toBe(true);
    expect(extraction.shell).toBe(false);
    const product = extraction.products.find((entry) => entry.itemId === '1005006123456791');
    expect(product).toBeDefined();
    expect(product?.price).toBe(3.5);
    expect(product?.currency).toBe('GBP');
    expect(product?.imageUrl).toBe('https://ae-pic-a1.aliexpress-media.com/kf/case.jpg');
    expect(product?.skuId).toBe('12000060762210199');
    expect(product?.sold).toBe(982);
  });
});

describe('candidate ranking', () => {
  const base = {
    title: 'x',
    imageUrl: '',
    currency: 'USD',
    url: '',
    sold: 0,
  };
  const candidates: EarlyBirdCandidate[] = [
    { ...base, itemId: '1', price: 1, sold: 100 },
    { ...base, itemId: '2', price: 3.1, sold: 10 },
    { ...base, itemId: '3', price: 9, sold: 5000 },
    { ...base, itemId: '4', price: 2, sold: 0, originalPrice: 8 },
  ];

  it('prefers items that fit the free-shipping gap', () => {
    const ranked = rankCandidates(candidates, { neededAmount: 3 });
    // The $9 item cannot help the gap and must rank below every affordable one.
    expect(ranked[ranked.length - 1]?.itemId).toBe('3');
    expect(ranked.slice(0, 3).map((candidate) => candidate.itemId)).not.toContain('3');
  });

  it('excludes ids and honours the limit', () => {
    const ranked = rankCandidates(candidates, { excludeItemIds: ['2'], limit: 2 });
    expect(ranked).toHaveLength(2);
    expect(ranked.map((candidate) => candidate.itemId)).not.toContain('2');
    expect(ranked.every((candidate) => typeof candidate.score === 'number')).toBe(true);
  });

  it('drops candidates without an id or price', () => {
    const ranked = rankCandidates([
      { ...base, itemId: '', price: 5 },
      { ...base, itemId: '5', price: 0 },
      { ...base, itemId: '6', price: 5 },
    ]);
    expect(ranked.map((candidate) => candidate.itemId)).toEqual(['6']);
  });
});
