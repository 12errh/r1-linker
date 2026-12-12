const ENTITIES: Record<string, string> = {
  amp: '&',
  lt: '<',
  gt: '>',
  quot: '"',
  apos: "'",
  nbsp: ' ',
  ndash: '–',
  mdash: '—',
  hellip: '…',
  copy: '©',
  reg: '®',
  trade: '™',
  pound: '£',
  euro: '€',
  yen: '¥',
  cent: '¢',
};

export function escapeHtml(input: string): string {
  return String(input)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export function decodeEntities(input: string): string {
  return String(input).replace(/&(#x?[0-9a-f]+|[a-z]+);/gi, (match, code: string) => {
    if (code.startsWith('#x') || code.startsWith('#X')) {
      const value = Number.parseInt(code.slice(2), 16);
      return Number.isFinite(value) ? String.fromCodePoint(value) : match;
    }
    if (code.startsWith('#')) {
      const value = Number.parseInt(code.slice(1), 10);
      return Number.isFinite(value) ? String.fromCodePoint(value) : match;
    }
    return ENTITIES[code.toLowerCase()] ?? match;
  });
}

/** Strip tags and collapse whitespace. Safe for using as plain text. */
export function stripTags(html: string): string {
  return decodeEntities(
    String(html)
      .replace(/<(script|style)[\s\S]*?<\/\1>/gi, ' ')
      .replace(/<br\s*\/?>/gi, '\n')
      .replace(/<\/(p|div|li|tr|h[1-6])>/gi, '\n')
      .replace(/<[^>]+>/g, ' '),
  )
    .replace(/[ \t]+/g, ' ')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

const BLOCKED_TAGS = /<(script|style|iframe|object|embed|form|input|button|textarea|select|link|meta)\b[\s\S]*?<\/\1>|<(script|style|iframe|object|embed|form|input|button|textarea|select|link|meta)\b[^>]*\/?>/gi;

/**
 * Conservative HTML sanitizer for listing descriptions.
 * Removes scripts, frames, forms and event handlers; keeps presentational tags.
 */
export function sanitizeDescriptionHtml(html: string): string {
  return String(html)
    .replace(/<!--[\s\S]*?-->/g, '')
    .replace(BLOCKED_TAGS, '')
    .replace(/\son[a-z]+\s*=\s*("([^"]*)"|'([^']*)'|[^\s>]+)/gi, '')
    .replace(/\sstyle\s*=\s*("([^"]*)"|'([^']*)')/gi, (match, _all, double: string, single: string) => {
      const value = double ?? single ?? '';
      // Drop expression()/javascript: payloads inside style attributes.
      if (/expression|javascript:|behavior:|@import/i.test(value)) return '';
      return match;
    })
    .replace(/(href|src)\s*=\s*("|')\s*javascript:[^"']*\2/gi, '$1="#"')
    .replace(/(href|src)\s*=\s*javascript:[^\s>]+/gi, '$1="#"');
}

/** Make relative and protocol-relative URLs absolute against the product page. */
export function absolutizeHtml(html: string, baseUrl: string): string {
  let base: URL;
  try {
    base = new URL(baseUrl);
  } catch {
    return html;
  }
  return String(html).replace(
    /\s(src|href)\s*=\s*("|')([^"']+)\2/gi,
    (match, attr: string, quote: string, value: string) => {
      const trimmed = value.trim();
      if (!trimmed || /^(data:|https?:|mailto:|#)/i.test(trimmed)) return match;
      try {
        return ` ${attr}=${quote}${new URL(trimmed, base).toString()}${quote}`;
      } catch {
        return match;
      }
    },
  );
}

const STOP_WORDS = new Set([
  'new',
  'sealed',
  'free',
  'shipping',
  'hot',
  'sale',
  'sales',
  'dropshipping',
  'dropship',
  'wholesale',
  'high',
  'quality',
  'best',
  'top',
  'the',
  'and',
  'for',
  'with',
  'from',
  'this',
  'that',
  'you',
  'your',
  'our',
  'a',
  'an',
  'of',
  'to',
  'in',
  'on',
  'by',
  'x',
  'pcs',
  'piece',
  'pieces',
  'set',
  'lot',
  'pack',
]);

/** Turn a marketplace listing title into a short keyword query. */
export function keywordsFromTitle(title: string, maxWords = 6): string {
  const cleaned = titleCleanupForKeywords(title);
  const words = cleaned
    .split(/\s+/)
    .map((word) => word.replace(/^[-–—_*/]+|[-–—_*/]+$/g, ''))
    .filter((word) => word.length > 1 && !STOP_WORDS.has(word.toLowerCase()))
    .filter((word) => !/^\d{4}$/.test(word))
    .filter((word) => !/^\(?\d+\)?(?:x|pcs|pack|lot)$/i.test(word));

  return words.slice(0, maxWords).join(' ');
}

function titleCleanupForKeywords(title: string): string {
  return title
    .replace(/\b(lot\s+of|pack\s+of)\s+\d+\b/gi, ' ')
    .replace(/\b(19|20)\d{2}\b/g, ' ')
    .replace(/[|/,•·]+/g, ' ')
    .replace(/[^\p{L}\p{N}\s-]+/gu, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}
