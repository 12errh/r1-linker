import { describe, expect, it } from 'vitest';
import {
  applyMarkup,
  clampQuantity,
  clampTitle,
  currencySymbol,
  formatMoney,
  parseMarkup,
  parsePrice,
  roundMoney,
  titleCleanup,
} from './format';

describe('price parsing', () => {
  it('reads common marketplace formats', () => {
    expect(parsePrice('US $12.99')).toMatchObject({ value: 12.99, currency: 'USD' });
    expect(parsePrice('£ 9.38')).toMatchObject({ value: 9.38, currency: 'GBP' });
    expect(parsePrice('€8,38')).toMatchObject({ value: 8.38, currency: 'EUR' });
    expect(parsePrice('1,234.56')).toMatchObject({ value: 1234.56 });
    expect(parsePrice(42)).toMatchObject({ value: 42 });
  });

  it('rejects empty or zero-only input', () => {
    expect(parsePrice('')).toBeNull();
    expect(parsePrice(null)).toBeNull();
    expect(parsePrice('no numbers')).toBeNull();
    expect(parsePrice(0)).toBeNull();
  });
});

describe('money formatting', () => {
  it('formats with the right symbol and grouping', () => {
    expect(formatMoney(1234.5, 'USD')).toBe('$1,234.50');
    expect(formatMoney(9, 'GBP')).toBe('£9');
    expect(formatMoney(1000, 'AUD')).toBe('A$1,000');
    expect(currencySymbol('EUR')).toBe('€');
  });

  it('rounds to cents', () => {
    expect(roundMoney(1.005)).toBe(1.01);
    expect(roundMoney(2.344)).toBe(2.34);
  });
});

describe('markup', () => {
  it('applies percent and fixed markup to cost', () => {
    expect(applyMarkup(10, { mode: 'percent', value: 30 })).toBe(13);
    expect(applyMarkup(10, { mode: 'fixed', value: 4.5 })).toBe(14.5);
    expect(applyMarkup(0, { mode: 'percent', value: 30 })).toBe(0);
  });

  it('parses loose input safely', () => {
    expect(parseMarkup('fixed', '2.5')).toEqual({ mode: 'fixed', value: 2.5 });
    expect(parseMarkup(undefined, 'abc')).toEqual({ mode: 'percent', value: 0 });
  });
});

describe('listing text helpers', () => {
  it('clamps quantity and title', () => {
    expect(clampQuantity('3')).toBe(3);
    expect(clampQuantity(0)).toBe(1);
    expect(clampQuantity('1000')).toBe(999);
    expect(clampQuantity('abc')).toBe(1);
    expect(clampTitle('  a   b  ', 3)).toBe('a b');
  });

  it('cleans separators and zero-width characters', () => {
    expect(titleCleanup('Phone\u200b Case | Shockproof · Clear')).toBe('Phone Case Shockproof Clear');
  });
});
