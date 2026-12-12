import { CONFIG_KEY, normalizeConfig } from '../../lib/config';
import { copyText } from '../../lib/dom';
import { extractEbayNet, findEbayOrderId } from '../../lib/orders';
import type { AppConfig } from '../../lib/types';

interface EbayOrderInfo {
  card: HTMLElement;
  orderId: string;
  net: string;
  currency: string;
}

const CARD_SELECTORS = [
  '[class*="order" i]',
  '[data-testid*="order" i]',
  'article',
  'section',
];

function showToast(message: string): void {
  let toast = document.getElementById('r1-ebay-order-toast');
  if (!toast) {
    toast = document.createElement('div');
    toast.id = 'r1-ebay-order-toast';
    toast.setAttribute(
      'style',
      'position:fixed;left:50%;bottom:26px;transform:translateX(-50%);z-index:2147483002;background:rgba(28,28,30,.95);color:#fff;border-radius:11px;padding:8px 14px;font:500 12px/1.4 -apple-system,BlinkMacSystemFont,"Segoe UI",Arial,sans-serif;box-shadow:0 10px 30px rgba(0,0,0,.3);transition:opacity .2s ease;pointer-events:none',
    );
    document.body.appendChild(toast);
  }
  toast.textContent = message;
  toast.style.opacity = '1';
  window.setTimeout(() => {
    toast.style.opacity = '0';
  }, 2200);
}

function readOrder(card: HTMLElement): EbayOrderInfo | null {
  if (card.dataset.r1EbayOrderReady === '1') return null;
  const text = card.textContent ?? '';
  const orderId = findEbayOrderId(text);
  if (!orderId) return null;
  const net = extractEbayNet(text);
  return {
    card,
    orderId,
    net: net ? net.value.toFixed(2) : '',
    currency: net?.currency ?? '',
  };
}

function insertPill(info: EbayOrderInfo): void {
  const group = document.createElement('span');
  group.className = 'r1-ebay-order-pill';
  group.style.cssText = 'display:inline-flex;align-items:center;gap:5px;margin-left:8px;vertical-align:middle;';

  const button = document.createElement('button');
  button.type = 'button';
  button.dataset.stage = 'id';
  button.style.cssText =
    'display:inline-flex;align-items:center;gap:4px;border:0;border-radius:8px;padding:4px 8px;font:650 10px/1.4 -apple-system,BlinkMacSystemFont,"Segoe UI",Arial,sans-serif;background:rgba(10,132,255,.12);color:#0a6cd6;cursor:pointer;white-space:nowrap';
  button.textContent = '📋 Copy ID';

  const reset = (): void => {
    button.dataset.stage = 'id';
    button.textContent = '📋 Copy ID';
    button.style.background = 'rgba(10,132,255,.12)';
    button.style.color = '#0a6cd6';
  };

  button.addEventListener('click', (event) => {
    event.preventDefault();
    event.stopPropagation();
    if (button.dataset.stage === 'id') {
      void copyText(info.orderId).then((ok) => {
        if (!ok) {
          showToast('Could not copy the eBay order number.');
          return;
        }
        button.dataset.stage = 'net';
        button.textContent = info.net ? `✓ ID · Copy net ${info.currency} ${info.net}` : '✓ ID copied';
        button.style.background = 'rgba(52,199,89,.16)';
        button.style.color = '#248a3d';
        showToast('eBay order number copied.');
        if (!info.net) window.setTimeout(reset, 3000);
      });
      return;
    }
    if (!info.net) {
      reset();
      return;
    }
    void copyText(info.net).then((ok) => {
      showToast(ok ? 'Net earnings copied.' : 'Could not copy the net amount.');
      button.textContent = '✓ Net copied';
      window.setTimeout(reset, 3000);
    });
  });

  group.appendChild(button);

  const idEl = [...info.card.querySelectorAll<HTMLElement>('span, div, p, b, strong, td')].find(
    (el) => el.children.length <= 1 && (el.textContent ?? '').includes(info.orderId),
  );
  const host = idEl?.parentElement ?? info.card;
  host.appendChild(group);
  info.card.dataset.r1EbayOrderReady = '1';
}

export function mountEbayOrders(): void {
  let config: AppConfig = normalizeConfig(undefined);
  const enabled = (): boolean => config.modules.orderHelper;
  let timer: number | null = null;

  const scan = (): void => {
    if (!enabled()) return;
    const candidates = new Set<HTMLElement>();
    for (const selector of CARD_SELECTORS) {
      for (const el of document.querySelectorAll<HTMLElement>(selector)) {
        if (!findEbayOrderId(el.textContent ?? '')) continue;
        candidates.add(el);
      }
    }
    // Keep only the deepest card per order id.
    const byId = new Map<string, HTMLElement>();
    for (const card of candidates) {
      const id = findEbayOrderId(card.textContent ?? '');
      if (!id) continue;
      const existing = byId.get(id);
      if (!existing || existing.contains(card)) byId.set(id, card);
    }
    for (const card of byId.values()) {
      const info = readOrder(card);
      if (info) insertPill(info);
    }
  };

  const schedule = (): void => {
    if (timer !== null) return;
    timer = window.setTimeout(() => {
      timer = null;
      scan();
    }, 500);
  };

  const start = (): void => {
    scan();
    const observer = new MutationObserver(schedule);
    observer.observe(document.documentElement, { childList: true, subtree: true });
    window.addEventListener('pagehide', () => observer.disconnect(), { once: true });
  };

  try {
    chrome.storage.local.get([CONFIG_KEY], (items) => {
      void chrome.runtime.lastError;
      config = normalizeConfig(items[CONFIG_KEY] as AppConfig | undefined);
      if (enabled()) start();
    });
    chrome.storage.onChanged.addListener((changes, area) => {
      if (area !== 'local' || !changes[CONFIG_KEY]) return;
      config = normalizeConfig(changes[CONFIG_KEY].newValue as AppConfig);
    });
  } catch {
    start();
  }
}
