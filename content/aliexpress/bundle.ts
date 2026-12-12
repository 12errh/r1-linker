import { CONFIG_KEY, normalizeConfig } from '../../lib/config';
import {
  buildProductUrl,
  extractProductId,
  isBundleDealHref,
  shouldScanProductCards,
} from '../../lib/bundle';
import { copyText } from '../../lib/dom';
import { escapeHtml, mountUi } from '../../lib/ui/widget';
import type { AppConfig } from '../../lib/types';

const REDIRECT_GUARD = 'r1.bundle.redirected';
const MAX_PILLS = 160;

interface CardRef {
  card: Element;
  url: string;
  id: string;
}

function directUrlFor(href: string): { id: string; url: string } | null {
  if (!isBundleDealHref(href)) return null;
  const id = extractProductId(href);
  if (!id) return null;
  const url = buildProductUrl(id, location.hostname, location.origin);
  return url ? { id, url } : null;
}

function cardContainerFor(anchor: HTMLAnchorElement): Element | null {
  let current: Element | null = anchor;
  for (let depth = 0; depth < 6 && current; depth += 1) {
    const anchors = current.querySelectorAll('a[href]').length;
    if (anchors > 1 && anchors <= 4) return current;
    current = current.parentElement;
  }
  return anchor.parentElement;
}

function pillStyle(): string {
  return [
    'display:inline-flex',
    'align-items:center',
    'gap:3px',
    'border:0',
    'border-radius:6px',
    'padding:2px 6px',
    'margin:3px',
    'font:600 9px/1.4 -apple-system,BlinkMacSystemFont,"Segoe UI",Arial,sans-serif',
    'background:rgba(10,132,255,.14)',
    'color:#0a6cd6',
    'cursor:pointer',
    'vertical-align:middle',
  ].join(';');
}

function makePill(label: string, url: string): HTMLButtonElement {
  const button = document.createElement('button');
  button.type = 'button';
  button.textContent = label;
  button.setAttribute('style', pillStyle());
  button.addEventListener(
    'pointerdown',
    (event) => {
      event.stopPropagation();
    },
    true,
  );
  button.addEventListener('click', (event) => {
    event.preventDefault();
    event.stopPropagation();
    window.open(url, '_blank', 'noopener');
  });
  return button;
}

export function mountBundleHelper(): void {
  let config: AppConfig = normalizeConfig(undefined);
  let bannerProduct: { id: string; url: string } | null = null;
  let scanTimer: number | null = null;

  const ui = mountUi('r1-bundle-ui');

  const enabled = (): boolean => config.modules.bundleDeal;

  const renderBanner = (): void => {
    if (!bannerProduct || !enabled()) {
      ui.rootEl.innerHTML = '';
      return;
    }
    ui.rootEl.innerHTML = `
      <div class="r1-top">
        <div class="r1-floating">
          <div class="r1-row">
            <div class="r1-brand">R1</div>
            <div class="r1-grow">
              <div class="r1-strong">Bundle deal bypass</div>
              <div class="r1-small r1-muted">This wrapper hides the real product page.</div>
            </div>
            <button type="button" class="r1-iconbtn" data-action="close" aria-label="Dismiss">✕</button>
          </div>
          <div class="r1-actions" style="margin-top:9px">
            <button type="button" class="r1-btn r1-btn-sm" data-action="open">Open product page</button>
            <button type="button" class="r1-btn r1-btn-secondary r1-btn-sm" data-action="copy">Copy link</button>
            <span class="r1-mono r1-muted">${escapeHtml(bannerProduct.id)}</span>
          </div>
        </div>
      </div>
    `;
    ui.rootEl.querySelector('[data-action="close"]')?.addEventListener('click', () => {
      ui.rootEl.innerHTML = '';
      bannerProduct = null;
    });
    ui.rootEl.querySelector('[data-action="open"]')?.addEventListener('click', () => {
      if (bannerProduct) window.open(bannerProduct.url, '_blank', 'noopener');
    });
    ui.rootEl.querySelector('[data-action="copy"]')?.addEventListener('click', () => {
      if (!bannerProduct) return;
      void copyText(bannerProduct.url).then((ok) => ui.toast(ok ? 'Product link copied.' : 'Copy failed.'));
    });
  };

  const maybeAutoRedirect = (product: { id: string; url: string }): void => {
    if (!config.bundleDealAutoRedirect || !enabled()) return;
    try {
      if (sessionStorage.getItem(`${REDIRECT_GUARD}.${product.id}`) === '1') return;
      sessionStorage.setItem(`${REDIRECT_GUARD}.${product.id}`, '1');
    } catch {
      // Without storage, still avoid a loop by checking the current URL.
      if (location.href === product.url) return;
    }
    location.replace(product.url);
  };

  const checkLanding = (): void => {
    const path = location.pathname.toLowerCase();
    const isDealPage =
      path.includes('/ssr/') ||
      path.includes('/gcp/') ||
      path.includes('bundle-deal') ||
      path.includes('dollar-express');
    if (!isDealPage) {
      if (bannerProduct) {
        bannerProduct = null;
        renderBanner();
      }
      return;
    }
    const id = extractProductId(location.href);
    if (!id) return;
    if (bannerProduct?.id === id) return;
    const url = buildProductUrl(id, location.hostname, location.origin);
    if (!url) return;
    bannerProduct = { id, url };
    renderBanner();
    maybeAutoRedirect(bannerProduct);
  };

  const scanCards = (): void => {
    if (!enabled()) return;
    if (!shouldScanProductCards({ pathname: location.pathname, search: location.search })) return;
    if (document.querySelectorAll('.r1-direct-pill').length >= MAX_PILLS) return;

    const refs: CardRef[] = [];
    for (const anchor of document.querySelectorAll<HTMLAnchorElement>('a[href]')) {
      const direct = directUrlFor(anchor.href);
      if (!direct) continue;
      const card = cardContainerFor(anchor);
      if (!card || card.querySelector('.r1-direct-pill')) continue;
      refs.push({ card, url: direct.url, id: direct.id });
      if (refs.length >= 40) break;
    }
    for (const ref of refs) {
      const pill = makePill('⚡ Direct', ref.url);
      pill.className = 'r1-direct-pill';
      pill.title = `Open the real product page (${ref.id})`;
      ref.card.appendChild(pill);
    }
  };

  const scanModal = (): void => {
    if (!enabled()) return;
    for (const modal of document.querySelectorAll<HTMLElement>(
      '[role="dialog"], .comet-modal, [class*="modal" i], [class*="drawer" i]',
    )) {
      if (modal.querySelector('.r1-direct-pill')) continue;
      const anchor = [...modal.querySelectorAll<HTMLAnchorElement>('a[href]')].find((candidate) =>
        directUrlFor(candidate.href),
      );
      if (!anchor) continue;
      const direct = directUrlFor(anchor.href);
      if (!direct) continue;
      const pill = makePill('⚡ Open product page', direct.url);
      pill.className = 'r1-direct-pill';
      const host = modal.querySelector('[class*="action" i], [class*="header" i]') ?? modal;
      host.appendChild(pill);
    }
  };

  const scan = (): void => {
    scanTimer = null;
    checkLanding();
    scanCards();
    scanModal();
  };

  const scheduleScan = (): void => {
    if (scanTimer !== null) return;
    scanTimer = window.setTimeout(scan, 420);
  };

  const start = (): void => {
    scan();
    const observer = new MutationObserver(() => scheduleScan());
    observer.observe(document.documentElement, { childList: true, subtree: true });
    window.addEventListener('popstate', scheduleScan);
    window.addEventListener('pagehide', () => observer.disconnect(), { once: true });
  };

  try {
    chrome.storage.local.get([CONFIG_KEY], (items) => {
      void chrome.runtime.lastError;
      config = normalizeConfig(items[CONFIG_KEY] as AppConfig | undefined);
      if (config.modules.bundleDeal) start();
    });
    chrome.storage.onChanged.addListener((changes, area) => {
      if (area !== 'local' || !changes[CONFIG_KEY]) return;
      config = normalizeConfig(changes[CONFIG_KEY].newValue as AppConfig);
      if (!enabled()) {
        document.querySelectorAll('.r1-direct-pill').forEach((el) => el.remove());
        ui.rootEl.innerHTML = '';
        bannerProduct = null;
      } else {
        scheduleScan();
      }
    });
  } catch {
    start();
  }
}
