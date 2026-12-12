import { describe, expect, it } from 'vitest';
import { buildListingDescription } from './description';

describe('eBay listing description', () => {
  const html = buildListingDescription({
    title: '<b>Fun</b> & "Cool"',
    productUrl: 'https://www.aliexpress.com/item/1005006123456789.html',
    descriptionHtml:
      '<p>Hello from the supplier</p><img src="/relative/photo.jpg"><script>steal()</script>',
    attributes: [
      { name: 'Color', values: ['Red', ' Blue '] },
      { name: '   ', values: ['ignored'] },
    ],
    images: ['https://ae01.alicdn.com/kf/a.jpg', 'https://ae01.alicdn.com/kf/a.jpg', 'not-a-url'],
    note: 'Review <before> publishing.',
  });

  it('escapes the title and the note', () => {
    expect(html).toContain('&lt;b&gt;Fun&lt;/b&gt; &amp; &quot;Cool&quot;');
    expect(html).not.toContain('<b>Fun</b>');
    expect(html).toContain('Review &lt;before&gt; publishing.');
  });

  it('keeps one gallery image per unique URL', () => {
    const count = (html.match(/ae01\.alicdn\.com\/kf\/a\.jpg/g) ?? []).length;
    expect(count).toBe(1);
    expect(html).not.toContain('not-a-url');
  });

  it('renders attribute rows and skips empty attribute names', () => {
    expect(html).toContain('Color');
    expect(html).toContain('Red, Blue');
    expect(html).not.toContain('ignored');
  });

  it('sanitizes the description and makes its URLs absolute', () => {
    expect(html).not.toContain('<script');
    expect(html).not.toContain('steal()');
    expect(html).toContain('src="https://www.aliexpress.com/relative/photo.jpg"');
    expect(html).toContain('Hello from the supplier');
  });

  it('works with only a title', () => {
    const minimal = buildListingDescription({ title: 'Plain', productUrl: 'https://example.com' });
    expect(minimal).toContain('Plain');
    expect(minimal).toContain('max-width:100%');
  });
});
