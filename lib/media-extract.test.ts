import { describe, expect, it } from 'vitest';
import {
  addMediaItem,
  allMediaItems,
  collectMediaFromValue,
  imagesFromHtml,
  mergeCollectedMedia,
  sortMedia,
  summarize,
} from './media-extract';

const IMG = 'https://ae01.alicdn.com/kf/Sabc123.jpg';
const IMG_RESIZED = 'https://ae01.alicdn.com/kf/Sabc123.jpg_220x220.jpg';
const SKU_IMG = 'https://ae01.alicdn.com/kf/Sdef456.jpg';
const DESC_IMG = 'https://ae01.alicdn.com/kf/Sghi789.jpg';
const VIDEO = 'https://video.aliexpress-media.com/play/xyz.m3u8';

describe('collectMediaFromValue', () => {
  it('walks nested payloads, categorizes and dedupes resized URLs', () => {
    const payload = {
      gallery: { imageList: [IMG, IMG_RESIZED] },
      sku: { skuImages: [{ image: SKU_IMG, skuAttr: 'Color:Red' }] },
      descriptionModule: { descriptionImages: [DESC_IMG] },
      video: { videoUrl: VIDEO },
      unrelated: 'https://ae01.alicdn.com/kf/not-a-gallery.jpg',
    };
    const collected = collectMediaFromValue(payload);
    const urls = collected.items.map((item) => item.url);
    expect(urls).toContain(IMG);
    expect(urls).not.toContain(IMG_RESIZED);
    expect(urls).toContain(SKU_IMG);
    expect(urls).toContain(DESC_IMG);
    expect(urls).toContain(VIDEO);
    expect(urls).not.toContain('https://ae01.alicdn.com/kf/not-a-gallery.jpg');
    expect(collected.counts).toEqual({ main: 1, variant: 1, description: 1, video: 1 });
    expect(collected.items.find((item) => item.url === SKU_IMG)?.category).toBe('variant');
    expect(collected.items.find((item) => item.url === DESC_IMG)?.category).toBe('description');
  });

  it('ignores recommendation, review and seller branches', () => {
    const payload = {
      imageList: [IMG],
      recommendModule: { imageList: ['https://ae01.alicdn.com/kf/recommend.jpg'] },
      moreToLove: { productList: [{ imageUrl: 'https://ae01.alicdn.com/kf/other.jpg' }] },
      feedback: { imageList: ['https://ae01.alicdn.com/kf/review.jpg'] },
      sellerInfo: { imageUrl: 'https://ae01.alicdn.com/kf/avatar.jpg' },
      sku: { skuPropertyImagePath: SKU_IMG },
      description: { descriptionImages: [DESC_IMG] },
    };
    const urls = collectMediaFromValue(payload).items.map((item) => item.url);
    expect(urls).toEqual([IMG, SKU_IMG, DESC_IMG]);
    expect(urls).not.toContain('https://ae01.alicdn.com/kf/recommend.jpg');
    expect(urls).not.toContain('https://ae01.alicdn.com/kf/other.jpg');
    expect(urls).not.toContain('https://ae01.alicdn.com/kf/review.jpg');
    expect(urls).not.toContain('https://ae01.alicdn.com/kf/avatar.jpg');
  });

  it('skips icons, sprites, placeholders and data URLs', () => {
    const payload = {
      gallery: {
        imageList: [
          'https://g.alicdn.com/ui/logo.png',
          'https://ae01.alicdn.com/kf/icon-cart.png',
          'https://ae01.alicdn.com/kf/spacer.gif',
          'data:image/png;base64,aaa',
          IMG,
        ],
      },
    };
    expect(collectMediaFromValue(payload).items.map((item) => item.url)).toEqual([IMG]);
  });

  it('reads description HTML images under description keys', () => {
    const payload = {
      descriptionModule: {
        descriptionHtml: `<p><img src="${DESC_IMG}_100x100.jpg"><img src="https://g.alicdn.com/icon.png"></p>`,
      },
    };
    expect(collectMediaFromValue(payload).items).toEqual([
      { url: DESC_IMG, category: 'description', label: undefined, isVideo: false },
    ]);
  });

  it('keeps a realistic PDP payload clean and categorized', () => {    const main2 = 'https://ae04.alicdn.com/kf/Smain2.jpg';
    const sku2 = 'https://ae04.alicdn.com/kf/Ssku2.jpg';
    const desc2 = 'https://ae04.alicdn.com/kf/Sdesc2.jpg';
    const payload = {
      data: {
        productInfoComponent: { subject: 'Test product' },
        imageComponent: { imagePathList: [IMG, main2] },
        skuComponent: {
          skuProperties: [
            {
              propName: 'Color',
              propertyValueDefinitionList: [
                { propertyValueDisplayName: 'Red', skuPropertyImagePath: SKU_IMG },
                { propertyValueDisplayName: 'Blue', skuPropertyImagePath: sku2 },
              ],
            },
          ],
        },
        descriptionComponent: {
          descriptionHtml: `<p><img src="${DESC_IMG}"><img src="${desc2}"></p>`,
          pcDescUrl: 'https://ae01.alicdn.com/kf/desc-page.html',
        },
        videoComponent: { videoUrl: VIDEO },
        recommendComponent: { imageList: ['https://ae01.alicdn.com/kf/rec.jpg'] },
        reviewComponent: { imageList: ['https://ae01.alicdn.com/kf/review.jpg'] },
      },
    };
    const collected = collectMediaFromValue(payload);
    expect(collected.counts).toEqual({ main: 2, variant: 2, description: 2, video: 1 });
    expect(collected.items.map((item) => item.url)).not.toContain('https://ae01.alicdn.com/kf/rec.jpg');
    expect(collected.items.map((item) => item.url)).not.toContain('https://ae01.alicdn.com/kf/review.jpg');
    expect(collected.items.map((item) => item.url)).not.toContain(
      'https://ae01.alicdn.com/kf/desc-page.html',
    );
  });

  it('matches the live AliExpress PDP shape (header gallery, SKU swatches, DESC url)', () => {
    const host = 'https://ae-pic-a1.aliexpress-media.com/kf';
    const main = ['Sa', 'Sb', 'Sc', 'Sd', 'Se', 'Sf'].map((id) => `${host}/${id}.jpg`);
    const variants = ['V1', 'V2', 'V3', 'V4', 'V5', 'V6', 'V7', 'V8'].map((id) => `${host}/${id}.jpg`);
    const descUrl =
      'https://pdp.aliexpress-media.com/product/description/pc/v2/en_US/desc.htm?productId=1005013170421619';

    const payload = {
      data: {
        result: {
          HEADER_IMAGE_PC: { imagePathList: main },
          SKU: {
            skuProperties: [
              {
                skuPropertyValues: variants.map((url) => ({ skuPropertyImagePath: url })),
              },
            ],
          },
          DESC: { pcDescUrl: descUrl },
        },
      },
    };

    const collected = collectMediaFromValue(payload);
    expect(collected.counts).toEqual({ main: 6, variant: 8, description: 0, video: 0 });
    expect(collected.items.filter((item) => item.category === 'variant')).toHaveLength(8);
  });

  it('ignores SKU banners, i18n icons and size icons', () => {
    const variant = 'https://ae-pic-a1.aliexpress-media.com/kf/Svariant.jpg';
    const payload = {
      data: {
        result: {
          PRICE_BANNER: {
            skuBannerMap: {
              '1': {
                background: 'https://ae-pic-a1.aliexpress-media.com/kf/Sbanner.png',
                slogan: 'https://ae-pic-a1.aliexpress-media.com/kf/Sslogan.png',
              },
            },
          },
          GLOBAL_DATA: {
            globalData: {
              i18n: { SKUModule: { SKU_HOT_IMAGE: 'https://gw.alicdn.com/x-tps-24-24.png' } },
            },
          },
          SKU: {
            skuProperties: [
              {
                sizeInfo: { icon: 'https://ae-pic-a1.aliexpress-media.com/kf/Sicon/36x36.png' },
                skuPropertyValues: [{ skuPropertyImagePath: variant }],
              },
            ],
          },
        },
      },
    };
    const collected = collectMediaFromValue(payload);
    expect(collected.counts).toEqual({ main: 0, variant: 1, description: 0, video: 0 });
    expect(collected.items[0]?.url).toBe(variant);
  });

  it('drops summImagePathList when the full imagePathList exists', () => {
    const full = 'https://ae-pic-a1.aliexpress-media.com/kf/Smain.jpg';
    const thumb = 'https://ae-pic-a1.aliexpress-media.com/kf/Smain/title.jpg_80x80.jpg';
    const collected = collectMediaFromValue({ imagePathList: [full], summImagePathList: [thumb] });
    expect(collected.counts).toEqual({ main: 1, variant: 0, description: 0, video: 0 });
    expect(collected.items[0]?.url).toBe(full);
  });
});

describe('imagesFromHtml', () => {
  it('extracts lazy and normal image attributes, filtering noise', () => {
    const html = `
      <img src="https://ae01.alicdn.com/kf/a.jpg_50x50.jpg">
      <img data-src="//ae01.alicdn.com/kf/b.jpg">
      <img data-ks-lazyload="https://ae01.alicdn.com/kf/c.png">
      <img src="https://g.alicdn.com/assets/icon.png">
      <img src="data:image/gif;base64,abc">
    `;
    expect(imagesFromHtml(html)).toEqual([
      'https://ae01.alicdn.com/kf/a.jpg',
      'https://ae01.alicdn.com/kf/b.jpg',
      'https://ae01.alicdn.com/kf/c.png',
    ]);
    expect(imagesFromHtml('no images')).toEqual([]);
  });
});

describe('media collection helpers', () => {
  it('counts categories independently but collapses duplicates in the All view', () => {
    const items = [
      { url: IMG, category: 'main' as const },
      { url: IMG_RESIZED, category: 'variant' as const },
      { url: SKU_IMG, category: 'variant' as const },
    ];
    const summary = summarize(items);
    expect(summary.counts).toEqual({ main: 1, variant: 2, description: 0, video: 0 });
    expect(summary.items).toHaveLength(3);
    expect(allMediaItems(items).map((item) => `${item.category}:${item.url}`)).toEqual([
      `main:${IMG}`,
      `variant:${SKU_IMG}`,
    ]);
  });

  it('adds, merges and sorts without duplicates', () => {
    const base = summarize([{ url: IMG, category: 'main' }]);
    const withSku = addMediaItem(base, SKU_IMG, 'variant');
    expect(withSku.counts).toMatchObject({ main: 1, variant: 1 });

    const merged = mergeCollectedMedia(withSku, summarize([{ url: IMG_RESIZED, category: 'main' }]));
    expect(merged.items).toHaveLength(2);

    const sorted = sortMedia([
      { url: VIDEO, category: 'video', isVideo: true },
      { url: SKU_IMG, category: 'variant' },
      { url: IMG, category: 'main' },
    ]);
    expect(sorted.map((item) => item.category)).toEqual(['main', 'variant', 'video']);
  });
});
