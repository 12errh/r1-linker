import { describe, expect, it } from 'vitest';
import {
  extractEbayNet,
  extractOrderCost,
  findEbayOrderId,
  findOrderId,
  formatOrderForCopy,
  latestOrderFrom,
  moneyCandidates,
  sheetsUrls,
} from './orders';

describe('order IDs', () => {
  it('finds AliExpress and eBay order numbers', () => {
    expect(findOrderId('Order 8216447594085266 shipped')).toBe('8216447594085266');
    expect(findOrderId('no id here')).toBeNull();
    expect(findEbayOrderId('Order 12-12345-67890 delivered')).toBe('12-12345-67890');
    expect(findEbayOrderId('nothing')).toBeNull();
  });
});

describe('money extraction', () => {
  it('lists amounts in page order with currencies', () => {
    const amounts = moneyCandidates('Subtotal $10.00, shipping £2.50, total US $12.50');
    expect(amounts.map((amount) => amount.value)).toEqual([10, 2.5, 12.5]);
    expect(amounts[1]?.currency).toBe('GBP');
    expect(amounts[2]?.currency).toBe('USD');
  });

  it('prefers a labelled total over larger unlabelled numbers', () => {
    const cost = extractOrderCost('Item price $99.00\nShipping $1.00\nOrder total: $100.00');
    expect(cost).toMatchObject({ numeric: '100.00', currency: 'USD' });
  });

  it('falls back to the largest amount when nothing is labelled', () => {
    const cost = extractOrderCost('Paid $4.20 · coupon -$1.00 · $3.20');
    expect(cost?.numeric).toBe('4.20');
  });

  it('returns null when the card has no money', () => {
    expect(extractOrderCost('Order 8216447594085266')).toBeNull();
  });

  it('reads eBay net earnings with label proximity', () => {
    const net = extractEbayNet('Item $50.00\nShipping $5.00\nNet earnings: $42.10');
    expect(net).toMatchObject({ value: 42.1, currency: 'USD' });
  });

  it('formats the latest order for a two-column paste', () => {
    const order = latestOrderFrom('8216447594085266', { numeric: '1.90', raw: '£1.90', currency: 'GBP' }, 123);
    expect(order).toEqual({ orderId: '8216447594085266', cost: '1.90', currency: 'GBP', at: 123 });
    expect(formatOrderForCopy(order)).toBe('8216447594085266\t1.90');
    expect(formatOrderForCopy({ orderId: '1', cost: '', at: 0 })).toBe('1');
  });

  it('offers both Google Sheets entry points', () => {
    expect(sheetsUrls().blank).toContain('spreadsheets/u/0/create');
    expect(sheetsUrls().newSheet).toContain('docs.google.com/spreadsheets');
  });
});
