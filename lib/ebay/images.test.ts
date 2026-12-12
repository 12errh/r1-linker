import { describe, expect, it } from 'vitest';
import { upgradeEbayImageUrl } from './images';

describe('eBay image URLs', () => {
  it('upgrades thumbnail sizes to s-l1600', () => {
    expect(upgradeEbayImageUrl('https://i.ebayimg.com/images/g/abc/s-l225.jpg')).toBe(
      'https://i.ebayimg.com/images/g/abc/s-l1600.jpg',
    );
    expect(upgradeEbayImageUrl('https://i.ebayimg.com/images/g/abc/s-l64.webp')).toBe(
      'https://i.ebayimg.com/images/g/abc/s-l1600.webp',
    );
    expect(upgradeEbayImageUrl('https://i.ebayimg.com/thumbs/images/g/abc/s-l300.jpg')).toBe(
      'https://i.ebayimg.com/thumbs/images/g/abc/s-l1600.jpg',
    );
  });

  it('leaves already-large or unknown URLs alone', () => {
    expect(upgradeEbayImageUrl('https://i.ebayimg.com/images/g/abc/s-l1600.jpg')).toBe(
      'https://i.ebayimg.com/images/g/abc/s-l1600.jpg',
    );
    expect(upgradeEbayImageUrl('')).toBe('');
    expect(upgradeEbayImageUrl('https://example.com/photo.jpg')).toBe('https://example.com/photo.jpg');
  });
});
