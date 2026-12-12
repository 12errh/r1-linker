import { canonicalMediaUrl, isLikelyProductMediaUrl, isVideoUrl } from '../../lib/media';
import { parsePrice } from '../../lib/format';
import type { ExtractedProduct, ProductAttribute } from '../../lib/product';
import type { MediaItem } from '../../lib/types';

function textOf(el: Element | null | undefined): string {
  return (el?.textContent ?? '').replace(/\s+/g, ' ').trim();
}

function absolute(raw: string | null | undefined): string {
  if (!raw) return '';
  try {
    const url = new URL(raw, location.href);
    return url.href;
  } catch {
    return raw;
  }
}

function aliImage(raw: string | null | undefined): string {
  const value = absolute(raw);
  if (!value || !isLikelyProductMediaUrl(value)) return '';
  if (isVideoUrl(value)) return '';
  return canonicalMediaUrl(value);
}

function metaContent(...selectors: string[]): string {
  for (const selector of selectors) {
    const el = document.querySelector<HTMLMetaElement>(selector);
    const content = el?.content?.trim();
    if (content) return content;
  }
  return '';
}

export function extractDomTitle(): string {
  const candidates = [
    textOf(document.querySelector('[data-pl="product-title"]')),
    textOf(document.querySelector('h1.product-title-text')),
    textOf(document.querySelector('h1[class*="title"]')),
    textOf(document.querySelector('h1')),
    metaContent('meta[property="og:title"]', 'meta[name="twitter:title"]'),
    document.title,
  ];
  return candidates.find((candidate) => candidate.length > 3) ?? '';
}

export function extractDomPrice(): { price?: number; currency?: string } {
  const metaPrice =
    metaContent(
      'meta[property="product:price:amount"]',
      'meta[property="og:price:amount"]',
      'meta[name="twitter:data1"]',
    ) || '';
  const metaCurrency = metaContent(
    'meta[property="product:price:currency"]',
    'meta[property="og:price:currency"]',
  );

  const selectors = [
    '[class*="price--currentPriceText"]',
    '[class*="currentPriceText"]',
    '.product-price-value',
    '[data-pl="product-price"]',
    '[class*="price--priceText"]',
    '[class*="product-price"]',
  ];
  const visible = selectors
    .map((selector) => textOf(document.querySelector(selector)))
    .find((candidate) => /\d/.test(candidate));

  const raw = metaPrice || visible || '';
  const parsed = parsePrice(raw);
  return {
    price: parsed?.value,
    currency: parsed?.currency || metaCurrency.toUpperCase() || '',
  };
}

export function extractDomMainImages(limit = 12): string[] {
  const urls: string[] = [];
  const seen = new Set<string>();
  const push = (raw: string | null | undefined): void => {
    const url = aliImage(raw);
    if (!url) return;
    const key = url.toLowerCase();
    if (seen.has(key)) return;
    seen.add(key);
    urls.push(url);
  };

  push(metaContent('meta[property="og:image"]', 'meta[name="twitter:image"]'));

  const gallerySelectors = [
    '[data-pl="product-image"] img',
    '[class*="main-image"] img',
    '[class*="image-viewer"] img',
    '[class*="gallery"] img',
    '[class*="detail-gallery"] img',
  ];
  for (const selector of gallerySelectors) {
    for (const img of document.querySelectorAll<HTMLImageElement>(selector)) {
      if (urls.length >= limit) return urls;
      if (inExcludedZone(img) || !bigEnough(img, 80)) continue;
      push(domImageUrl(img));
    }
  }
  return urls;
}

export function extractDomDescription(): string {
  const selectors = [
    '#product-description',
    '[data-pl="product-description"]',
    '.detail-desc-decorate-richtext',
    '.detail-desc-decorate-richtext-content',
    '[class*="detail-desc-decorate"]',
    '[class*="product-description"]',
    '#description',
  ];
  for (const selector of selectors) {
    const el = document.querySelector(selector);
    if (el && el.innerHTML.trim().length > 20) return el.innerHTML;
  }
  return '';
}

export function extractDomSpecs(): ProductAttribute[] {
  const specs: ProductAttribute[] = [];
  const seen = new Set<string>();
  const push = (name: string, value: string): void => {
    const cleanName = name.replace(/\s+/g, ' ').trim().slice(0, 60);
    const cleanValue = value.replace(/\s+/g, ' ').trim().slice(0, 240);
    if (!cleanName || !cleanValue) return;
    const key = `${cleanName}:${cleanValue}`.toLowerCase();
    if (seen.has(key)) return;
    seen.add(key);
    const existing = specs.find((spec) => spec.name.toLowerCase() === cleanName.toLowerCase());
    if (existing) existing.values.push(cleanValue);
    else specs.push({ name: cleanName, values: [cleanValue] });
  };

  for (const row of document.querySelectorAll(
    '#product-overview tr, [class*="product-overview"] tr, [class*="specification"] tr, [class*="product-prop"] li',
  )) {
    const name = textOf(row.querySelector('th, td:first-child, [class*="name"], [class*="label"]'));
    const value = textOf(row.querySelector('td:last-child, [class*="value"]'));
    if (name && value && name !== value) push(name, value);
  }

  for (const item of document.querySelectorAll(
    '[class*="product-attr"] [class*="item"], [class*="attributes"] [class*="item"]',
  )) {
    const text = textOf(item);
    const match = text.match(/^([^:]{2,40}):\s*(.+)$/);
    if (match?.[1] && match[2]) push(match[1], match[2]);
  }
  return specs.slice(0, 40);
}

export function extractDomAttributes(): ProductAttribute[] {
  const attributes: ProductAttribute[] = [];
  for (const block of document.querySelectorAll(
    '[class*="sku-item"], [class*="sku-module"] [class*="item"], [class*="SkuProperty"]',
  )) {
    const name = textOf(
      block.querySelector('[class*="sku-title"], [class*="title"], [class*="name"]'),
    ).replace(/[:：]\s*$/, '');
    if (!name || name.length > 60) continue;
    const values = [...block.querySelectorAll('[class*="sku-property-item"], [class*="value-item"], li')]
      .map((el) => textOf(el))
      .filter((value) => value && value.length <= 60);
    if (values.length > 1) {
      const existing = attributes.find((attribute) => attribute.name === name);
      if (existing) {
        for (const value of values) if (!existing.values.includes(value)) existing.values.push(value);
      } else {
        attributes.push({ name, values: [...new Set(values)] });
      }
    }
  }
  return attributes.slice(0, 6);
}

const EXCLUDED_ZONE =
  'header, footer, nav, aside, [class*="recommend" i], [class*="more-to-love" i], [class*="review" i], [class*="feedback" i], [class*="related" i], [class*="seller-other" i]';

function inExcludedZone(el: Element | null): boolean {
  return Boolean(el?.closest(EXCLUDED_ZONE));
}

function domImageUrl(img: HTMLImageElement): string {
  return aliImage(
    img.getAttribute('data-src') ||
      img.getAttribute('data-ks-lazyload') ||
      img.getAttribute('data-lazy-src') ||
      img.currentSrc ||
      img.src,
  );
}

function bigEnough(img: HTMLImageElement, min: number): boolean {
  const width = img.naturalWidth || img.getBoundingClientRect().width;
  return !width || width >= min;
}

export function extractDomMedia(): MediaItem[] {
  const items: MediaItem[] = [];
  const seen = new Set<string>();
  const push = (url: string, category: MediaItem['category'], label?: string, isVideo = false): void => {
    if (!url) return;
    const key = url.toLowerCase();
    if (seen.has(key)) return;
    seen.add(key);
    items.push({ url, category, label, isVideo: isVideo || undefined });
  };

  push(aliImage(metaContent('meta[property="og:image"]', 'meta[name="twitter:image"]')), 'main');

  const mainSelectors = [
    '[class*="gallery"] img',
    '[class*="main-image"] img',
    '[class*="image-viewer"] img',
    '[data-pl="product-image"] img',
    '[class*="product-image"] img',
  ];
  for (const selector of mainSelectors) {
    for (const img of document.querySelectorAll<HTMLImageElement>(selector)) {
      if (inExcludedZone(img) || !bigEnough(img, 80)) continue;
      push(domImageUrl(img), 'main');
    }
  }

  for (const img of document.querySelectorAll<HTMLImageElement>(
    '[class*="sku"] img, [class*="sku-item"] img, [class*="sku-property"] img, img[class*="sku"]',
  )) {
    if (inExcludedZone(img) || !bigEnough(img, 20)) continue;
    push(
      domImageUrl(img),
      'variant',
      img.closest<HTMLElement>('[class*="sku"]')?.getAttribute('title') ?? img.alt ?? undefined,
    );
  }

  const descSelectors = [
    '#product-description',
    '[data-pl="product-description"]',
    '.detail-desc-decorate-richtext',
    '[class*="detail-desc"]',
    '[class*="description--wrap"]',
    '#nav-description',
  ];
  for (const selector of descSelectors) {
    for (const container of document.querySelectorAll(selector)) {
      for (const img of container.querySelectorAll<HTMLImageElement>('img')) {
        if (!bigEnough(img, 40)) continue;
        push(domImageUrl(img), 'description');
      }
      for (const iframe of container.querySelectorAll<HTMLIFrameElement>('iframe')) {
        try {
          const doc = iframe.contentDocument;
          if (!doc) continue;
          for (const img of doc.querySelectorAll<HTMLImageElement>('img')) {
            if (!bigEnough(img, 40)) continue;
            push(domImageUrl(img), 'description');
          }
        } catch {
          // Cross-origin description iframe.
        }
      }
    }
  }

  for (const video of document.querySelectorAll<HTMLElement>('video, video source')) {
    if (inExcludedZone(video)) continue;
    const src =
      (video as HTMLVideoElement).src ||
      video.getAttribute('src') ||
      video.getAttribute('data-src') ||
      '';
    if (!src || src.startsWith('blob:')) continue;
    const url = absolute(src);
    if (isVideoUrl(url) || /\.(mp4|m3u8|mov|webm)(?:[?#]|$)/i.test(url)) {
      push(url, 'video', 'Product video', true);
    }
  }

  return items;
}

export function extractDomProduct(): Partial<ExtractedProduct> {
  const price = extractDomPrice();
  return {
    title: extractDomTitle(),
    price: price.price,
    currency: price.currency,
    images: extractDomMainImages(),
    attributes: extractDomAttributes(),
    specs: extractDomSpecs(),
    descriptionHtml: extractDomDescription(),
  };
}
