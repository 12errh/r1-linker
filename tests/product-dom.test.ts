// @vitest-environment happy-dom
import { beforeEach, describe, expect, it } from 'vitest';
import { extractDomMainImages, extractDomMedia } from '../content/aliexpress/product-dom';

const MAIN = 'https://ae01.alicdn.com/kf/main1.jpg';
const SKU = 'https://ae01.alicdn.com/kf/sku-red.jpg';
const DESC = 'https://ae01.alicdn.com/kf/desc1.jpg';
const VIDEO = 'https://video.aliexpress-media.com/play/x.mp4';

beforeEach(() => {
  document.body.innerHTML = '';
});

describe('DOM media extraction', () => {
  it('keeps gallery, variant, description and video; drops icons and recommendations', () => {
    document.body.innerHTML = `
      <header><img src="https://g.alicdn.com/ui/logo.png"></header>
      <div class="product-gallery">
        <img src="${MAIN}_220x220.jpg">
        <img src="${MAIN}">
        <img src="https://ae01.alicdn.com/kf/main2.jpg">
      </div>
      <div class="sku-item"><img src="${SKU}" alt="Red"></div>
      <div id="product-description">
        <img src="${DESC}">
        <img src="https://ae01.alicdn.com/kf/spacer.gif">
      </div>
      <div class="recommend"><img src="https://ae01.alicdn.com/kf/recommend.jpg"></div>
      <video src="${VIDEO}"></video>
    `;
    const items = extractDomMedia();
    const urls = items.map((item) => item.url);
    expect(urls).toContain(MAIN);
    expect(urls).toContain('https://ae01.alicdn.com/kf/main2.jpg');
    expect(urls).toContain(SKU);
    expect(urls).toContain(DESC);
    expect(urls).toContain(VIDEO);
    expect(urls).not.toContain('https://g.alicdn.com/ui/logo.png');
    expect(urls).not.toContain('https://ae01.alicdn.com/kf/spacer.gif');
    expect(urls).not.toContain('https://ae01.alicdn.com/kf/recommend.jpg');
    expect(urls.filter((url) => url === MAIN)).toHaveLength(1);
  });

  it('categorizes each container', () => {
    document.body.innerHTML = `
      <div class="product-gallery"><img src="${MAIN}"></div>
      <div class="sku-item"><img src="${SKU}"></div>
      <div id="product-description"><img src="${DESC}"></div>
      <video src="${VIDEO}"></video>
    `;
    const byUrl = new Map(extractDomMedia().map((item) => [item.url, item.category]));
    expect(byUrl.get(MAIN)).toBe('main');
    expect(byUrl.get(SKU)).toBe('variant');
    expect(byUrl.get(DESC)).toBe('description');
    expect(byUrl.get(VIDEO)).toBe('video');
  });

  it('keeps the main-gallery shortcut clean', () => {
    document.body.innerHTML = `
      <header><img src="https://g.alicdn.com/ui/logo.png"></header>
      <div class="product-gallery">
        <img src="${MAIN}_220x220.jpg">
        <img src="${MAIN}">
        <img src="https://ae01.alicdn.com/kf/main2.jpg">
      </div>
      <div class="recommend"><img src="https://ae01.alicdn.com/kf/recommend.jpg"></div>
    `;
    expect(extractDomMainImages()).toEqual([MAIN, 'https://ae01.alicdn.com/kf/main2.jpg']);
  });
});
