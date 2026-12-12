import { describe, expect, it } from 'vitest';
import {
  absolutizeHtml,
  decodeEntities,
  escapeHtml,
  keywordsFromTitle,
  sanitizeDescriptionHtml,
  stripTags,
} from './html';

describe('HTML text helpers', () => {
  it('escapes and decodes entities', () => {
    expect(escapeHtml(`<a href="x">'&'</a>`)).toBe(
      '&lt;a href=&quot;x&quot;&gt;&#39;&amp;&#39;&lt;/a&gt;',
    );
    expect(decodeEntities('A &amp; B &lt;3 &#35; &#x41; &unknown;')).toBe('A & B <3 # A &unknown;');
  });

  it('strips tags and scripts into readable text', () => {
    const text = stripTags('<div>Hello<br>world<script>alert(1)</script><p>Bye</p></div>');
    expect(text).toContain('Hello');
    expect(text).toContain('world');
    expect(text).toContain('Bye');
    expect(text).not.toContain('alert');
  });
});

describe('description sanitizing', () => {
  it('removes scripts, event handlers and javascript URLs', () => {
    const dirty =
      '<div onclick="steal()">Hi<script>evil()</script><img src="javascript:bad()" onerror="x()"><a href="javascript:y()">go</a></div>';
    const clean = sanitizeDescriptionHtml(dirty);
    expect(clean).not.toMatch(/<script|onclick|onerror|javascript:/i);
    expect(clean).toContain('Hi');
  });

  it('drops expression styles but keeps normal styles', () => {
    expect(sanitizeDescriptionHtml('<p style="color:red">ok</p>')).toContain('style="color:red"');
    expect(sanitizeDescriptionHtml('<p style="width:expression(alert(1))">x</p>')).not.toContain('expression');
  });

  it('makes relative URLs absolute against the product page', () => {
    const html = '<img src="/img/a.jpg"><a href="detail.html">x</a><img src="https://cdn/b.jpg">';
    const absolute = absolutizeHtml(html, 'https://www.aliexpress.com/item/1.html');
    expect(absolute).toContain('src="https://www.aliexpress.com/img/a.jpg"');
    expect(absolute).toContain('href="https://www.aliexpress.com/item/detail.html"');
    expect(absolute).toContain('src="https://cdn/b.jpg"');
  });
});

describe('keyword extraction', () => {
  it('drops filler words and counts', () => {
    expect(keywordsFromTitle('New Hot Sale 2pcs Phone Case for iPhone 15 Pro | Free Shipping')).toBe(
      'Phone Case iPhone 15 Pro',
    );
    expect(keywordsFromTitle('2024 Lot of 3 USB Cables wholesale')).toBe('USB Cables');
  });
});
