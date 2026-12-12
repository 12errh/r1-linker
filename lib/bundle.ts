export interface BundleCardContext {
  pathname: string;
  search: string;
  spm?: string;
}

/**
 * Pull an AliExpress product id out of any URL, encoded URL, JSON fragment or
 * card attribute. Bundle/dollar-express pages bury the real id in all of them.
 */
export function extractProductId(raw: string | null | undefined): string | null {
  if (!raw || typeof raw !== 'string') return null;

  const query = raw.match(
    /(?:[?&#]|%3F|%26)(?:productIds?|item_?id|itemId|outBizId|offerId)(?:=|%3D)(\d{10,20})/i,
  );
  if (query?.[1]) return query[1];

  const path = raw.match(/(?:\/item\/|_|\/i\/)(\d{10,20})(?:\.html)?/i);
  if (path?.[1]) return path[1];

  const json = raw.match(/(?:productIds?|item_?id)["%3A:=\s]+["']?(\d{10,20})/i);
  if (json?.[1]) return json[1];

  const bare = raw.match(/\b(100500\d{10})\b/);
  return bare?.[1] ?? null;
}

/** True when a link points at a bundle-deal / dollar-express wrapper, not a product. */
export function isBundleDealHref(rawHref: string | null | undefined): boolean {
  if (!rawHref || typeof rawHref !== 'string') return false;
  try {
    const parsed = new URL(rawHref, 'https://www.aliexpress.com');
    const pathname = parsed.pathname.toLowerCase();
    if (/^\/(?:item|i)\/\d{6,}(?:\.html)?$/i.test(pathname)) return false;
    const lower = parsed.href.toLowerCase();
    return (
      pathname.includes('/ssr/') ||
      pathname.includes('/gcp/') ||
      pathname.includes('bundle-deal') ||
      pathname.includes('dollar-express') ||
      lower.includes('bundledeals') ||
      lower.includes('dollarexpress') ||
      parsed.searchParams.has('productIds') ||
      parsed.searchParams.has('outBizId')
    );
  } catch {
    return false;
  }
}

/** Pages where injecting direct-product shortcuts is safe and useful. */
export function shouldScanProductCards(context: BundleCardContext): boolean {
  const path = String(context.pathname || '/').toLowerCase();
  const search = String(context.search || '').toLowerCase();
  const spm = String(context.spm || '').toLowerCase();

  if (/^\/(?:checkout|p\/trade|p\/order|order|cart|p\/shoppingcart|login|account)/i.test(path)) {
    return false;
  }

  return (
    path === '/' ||
    path === '' ||
    path === '/index.html' ||
    path.includes('/w/') ||
    path.includes('/wholesale') ||
    path.includes('/item/') ||
    path.includes('/i/') ||
    path.includes('/category/') ||
    path.includes('/store/') ||
    search.includes('searchtext') ||
    spm === 'home' ||
    spm === 'productlist' ||
    spm === 'detail' ||
    spm === 'categorymp'
  );
}

/** Build the real product URL on the regional AliExpress origin. */
export function buildProductUrl(
  productId: string,
  hostname = 'www.aliexpress.com',
  origin?: string,
): string | null {
  if (!productId || !/^\d{6,}$/.test(productId)) return null;
  const host = String(hostname || '').toLowerCase();
  let baseOrigin = 'https://www.aliexpress.com';
  if (host.includes('aliexpress.us')) baseOrigin = 'https://www.aliexpress.us';
  else if (host.includes('aliexpress.ru')) baseOrigin = 'https://www.aliexpress.ru';
  else if (origin && /aliexpress\./.test(origin)) baseOrigin = origin;
  return `${baseOrigin}/item/${productId}.html`;
}
