import { describe, expect, it } from 'vitest';
import {
  canonicalMediaUrl,
  extFromUrl,
  isLikelyProductMediaUrl,
  mediaKey,
  uniqueMedia,
} from './media';

describe('canonicalMediaUrl', () => {
  it('strips AliExpress resize and quality suffixes', () => {
    expect(canonicalMediaUrl('https://ae01.alicdn.com/kf/a.jpg_220x220.jpg')).toBe(
      'https://ae01.alicdn.com/kf/a.jpg',
    );
    expect(canonicalMediaUrl('https://ae01.alicdn.com/kf/a.jpg_q75.jpg')).toBe(
      'https://ae01.alicdn.com/kf/a.jpg',
    );
    expect(canonicalMediaUrl('https://ae01.alicdn.com/kf/a.jpg_.webp')).toBe(
      'https://ae01.alicdn.com/kf/a.jpg',
    );
    expect(canonicalMediaUrl('//ae01.alicdn.com/kf/a.jpg')).toBe('https://ae01.alicdn.com/kf/a.jpg');
  });

  it('strips the modern q75/avif suffix chain', () => {
    const base = 'https://ae-pic-a1.aliexpress-media.com/kf/Sabc.jpg';
    expect(canonicalMediaUrl(`${base}_220x220q75.jpg_.avif`)).toBe(base);
    expect(canonicalMediaUrl(`${base}_960x960q75.jpg_.avif`)).toBe(base);
    expect(canonicalMediaUrl(`${base}_80x80.jpg`)).toBe(base);
    expect(canonicalMediaUrl('https://ae-pic-a1.aliexpress-media.com/kf/Sx.png_960x960.png_.avif')).toBe(
      'https://ae-pic-a1.aliexpress-media.com/kf/Sx.png',
    );
    expect(canonicalMediaUrl(`${base}?hash=1`)).toContain(base);
    expect(canonicalMediaUrl('https://ae01.alicdn.com/kf/real.avif')).toBe(
      'https://ae01.alicdn.com/kf/real.avif',
    );
  });

  it('leaves video URLs intact', () => {
    const url = 'https://video.aliexpress-media.com/play/u/1/p/1/e/6/t/1/abc.mp4';
    expect(canonicalMediaUrl(url, true)).toBe(url);
  });
});

describe('media keys', () => {
  it('dedupes the same asset at different sizes', () => {
    const a = { url: 'https://ae01.alicdn.com/kf/a.jpg_50x50.jpg' };
    const b = { url: 'https://ae01.alicdn.com/kf/a.jpg_640x640.jpg' };
    expect(mediaKey(a.url)).toBe(mediaKey(b.url));
    expect(uniqueMedia([a, b])).toHaveLength(1);
  });
});

describe('extFromUrl', () => {
  it('extracts media extensions with a fallback', () => {
    expect(extFromUrl('https://x.test/a.png')).toBe('png');
    expect(extFromUrl('https://x.test/a.webp?x=1')).toBe('webp');
    expect(extFromUrl('https://x.test/noext')).toBe('jpg');
    expect(extFromUrl('https://x.test/noext', true)).toBe('mp4');
  });
});

describe('isLikelyProductMediaUrl', () => {
  it('accepts product and description images', () => {
    expect(isLikelyProductMediaUrl('https://ae01.alicdn.com/kf/Sabc.jpg')).toBe(true);
    expect(isLikelyProductMediaUrl('//ae04.alicdn.com/kf/Sdef.png')).toBe(true);
    expect(isLikelyProductMediaUrl('https://video.aliexpress-media.com/play/x.mp4')).toBe(true);
    expect(isLikelyProductMediaUrl('https://img.alicdn.com/imgextra/i1/123/O1CN01.jpg')).toBe(true);
  });

  it('rejects UI assets, icons, sprites and placeholders', () => {
    expect(isLikelyProductMediaUrl('https://g.alicdn.com/ui/logo.png')).toBe(false);
    expect(isLikelyProductMediaUrl('https://assets.alicdn.com/app/icon.png')).toBe(false);
    expect(isLikelyProductMediaUrl('https://ae01.alicdn.com/tps/i3/TB1-abc.png')).toBe(false);
    expect(isLikelyProductMediaUrl('https://ae01.alicdn.com/kf/icon-cart.png')).toBe(false);
    expect(isLikelyProductMediaUrl('https://ae01.alicdn.com/kf/spacer.gif')).toBe(false);
    expect(isLikelyProductMediaUrl('https://ae01.alicdn.com/kf/logo.svg')).toBe(false);
    expect(isLikelyProductMediaUrl('data:image/png;base64,abc')).toBe(false);
    expect(isLikelyProductMediaUrl('https://example.com/a.jpg')).toBe(false);
  });
});
