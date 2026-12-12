import { describe, expect, it } from 'vitest';
import {
  ProductExtractor,
  emptyProduct,
  extractProductFromPayloads,
  mergeProductData,
  variationAttributes,
} from './product';

const MAIN = 'https://ae01.alicdn.com/kf/main.jpg';
const RED = 'https://ae01.alicdn.com/kf/red.jpg';

const payload = {
  productTitle: 'Cotton Widget',
  salePriceString: 'US $12.99',
  imageList: [{ img: `${MAIN}_220x220.jpg` }],
  skuProperties: [
    {
      propId: '14',
      propName: 'Color',
      propertyValueDefinitionList: [
        { propertyValueId: '193', propertyValueDisplayName: 'Red', skuPropertyImagePath: RED },
        { propertyValueId: '194', propertyValueDisplayName: 'Blue' },
      ],
    },
  ],
  skuPaths: [
    {
      skuIdStr: 's1',
      skuVal: { skuAttr: '14:193', salePrice: { value: 10 }, availQuantity: 5 },
    },
  ],
  showedProps: [{ attrName: 'Material', attrValue: 'Cotton' }],
  detailDesc: '<div>Hello<script>bad()</script></div>',
};

describe('product extraction', () => {
  it('reads title, price, currency, attributes, SKUs, specs and description', () => {
    const product = extractProductFromPayloads([payload]);
    expect(product.title).toBe('Cotton Widget');
    expect(product.price).toBe(12.99);
    expect(product.currency).toBe('USD');
    expect(product.images).toEqual([MAIN]);
    expect(product.attributes).toEqual([{ name: 'Color', values: ['Red', 'Blue'] }]);
    expect(product.variants[0]).toMatchObject({
      skuId: 's1',
      label: 'Red',
      price: 10,
      stock: 5,
      image: RED,
    });
    expect(product.specs).toEqual([{ name: 'Material', values: ['Cotton'] }]);
    expect(product.descriptionHtml).toContain('Hello');
    expect(product.descriptionHtml).not.toContain('<script');
  });

  it('ignores unrelated and hostile payloads', () => {
    expect(extractProductFromPayloads([{ foo: 'bar' }, null, 42])).toEqual(emptyProduct());
    const extractor = new ProductExtractor().ingest({ imageList: ['https://evil.example/x.jpg'] });
    expect(extractor.result().images).toEqual([]);
  });

  it('keeps recommendation, review and SKU images out of the main gallery', () => {
    const product = extractProductFromPayloads([
      {
        imageList: [MAIN],
        recommendModule: { imageList: ['https://ae01.alicdn.com/kf/rec.jpg'] },
        feedback: { imageList: ['https://ae01.alicdn.com/kf/review.jpg'] },
        sku: { imageList: ['https://ae01.alicdn.com/kf/sku.jpg'] },
      },
    ]);
    expect(product.images).toEqual([MAIN]);
  });

  it('records the description document URL without treating it as an image', () => {
    const descUrl =
      'https://pdp.aliexpress-media.com/product/description/pc/v2/en_US/desc.htm?productId=1';
    const product = extractProductFromPayloads([{ data: { result: { DESC: { pcDescUrl: descUrl } } } }]);
    expect(product.descriptionUrl).toBe(descUrl);
    expect(product.images).toEqual([]);
  });

  it('handles deeply repeated objects without looping', () => {
    const node: Record<string, unknown> = { productTitle: 'Loop' };
    node.self = node;
    expect(extractProductFromPayloads([node]).title).toBe('Loop');
  });
});

describe('mergeProductData', () => {
  it('keeps structured values and fills gaps from the DOM', () => {
    const base = { ...emptyProduct(), title: 'Widget', images: [MAIN], attributes: [{ name: 'Color', values: ['Red'] }] };
    const merged = mergeProductData(base, {
      title: 'Other',
      price: 3,
      currency: 'GBP',
      images: [MAIN, 'https://ae01.alicdn.com/kf/extra.jpg'],
      attributes: [{ name: 'Wrong', values: ['x'] }],
      specs: [{ name: 'Color', values: ['Red'] }, { name: 'Material', values: ['Cotton'] }],
      descriptionHtml: '<p>dom</p>',
    });
    expect(merged.title).toBe('Widget');
    expect(merged.price).toBe(3);
    expect(merged.currency).toBe('GBP');
    expect(merged.images).toHaveLength(2);
    expect(merged.attributes).toEqual([{ name: 'Color', values: ['Red'] }]);
    expect(merged.specs).toEqual([{ name: 'Material', values: ['Cotton'] }]);
    expect(merged.descriptionHtml).toBe('<p>dom</p>');
  });

  it('defaults the currency to USD', () => {
    expect(mergeProductData(emptyProduct(), {}).currency).toBe('USD');
  });
});

describe('variationAttributes', () => {
  it('keeps only attributes with more than one value', () => {
    expect(
      variationAttributes({
        ...emptyProduct(),
        attributes: [
          { name: 'Color', values: ['Red', 'Blue'] },
          { name: 'Style', values: ['One'] },
        ],
      }),
    ).toEqual([{ name: 'Color', values: ['Red', 'Blue'] }]);
  });
});
