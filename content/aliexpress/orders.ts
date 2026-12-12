import { CONFIG_KEY, normalizeConfig } from '../../lib/config';
import { copyText } from '../../lib/dom';
import { extractOrderCost, findOrderId, LATEST_ORDER_KEY } from '../../lib/orders';
import type { AppConfig, LatestOrder } from '../../lib/types';

interface OrderCardInfo {
  card: HTMLElement;
  orderId: string;
  cost: string;
  currency: string;
}

const CARD_SELECTORS = [
  '[class*="order-item" i]',
  '[data-pl*="order_item" i]',
  '[class*="order-card" i]',
  '[class*="orderCard" i]',
  '[class*="order-list-item" i]',
];

function showToast(message: string): void {
  let toast = document.getElementById('r1-order-toast');
  if (!toast) {
    toast = document.createElement('div');
    toast.id = 'r1-order-toast';
    toast.setAttribute(
      'style',
      [
        'position:fixed',
        'left:50%',
        'bottom:26px',
        'transform:translateX(-50%)',
        'z-index:2147483002',
        'background:rgba(28,28,30,.95)',
        'color:#fff',
        'border-radius:11px',
        'padding:8px 14px',
        'font:500 12px/1.4 -apple-system,BlinkMacSystemFont,"Segoe UI",Arial,sans-serif',
        'box-shadow:0 10px 30px rgba(0,0,0,.3)',
        'transition:opacity .2s ease',
        'pointer-events:none',
      ].join(';'),
    );
    document.body.appendChild(toast);
  }
  toast.textContent = message;
  toast.style.opacity = '1';
  window.setTimeout(() => {
    toast.style.opacity = '0';
  }, 2200);
}

function saveLatestOrder(info: OrderCardInfo): void {
  const order: LatestOrder = {
    orderId: info.orderId,
    cost: info.cost,
    currency: info.currency || undefined,
    at: Date.now(),
  };
  try {
    chrome.storage.local.set({ [LATEST_ORDER_KEY]: order });
  } catch {
    // The Sheets HUD is optional; copying still works.
  }
}

function readCard(card: HTMLElement): OrderCardInfo | null {
  if (card.dataset.r1OrderReady === '1') return null;

  let orderId = '';
  const link = card.querySelector<HTMLAnchorElement>('a[href*="orderId=" i], a[href*="order_id=" i]');
  if (link) {
    try {
      const url = new URL(link.href, location.href);
      for (const key of ['orderId', 'order_id']) {
        const value = url.searchParams.get(key) ?? '';
        if (/^\d{12,22}$/.test(value)) {
          orderId = value;
          break;
        }
      }
    } catch {
      // Ignore malformed links.
    }
  }

  if (!orderId) {
    const text = card.textContent ?? '';
    const labelled = text.match(/(?:order\s*(?:id|number)|ref\.?\s*number)\s*[:#]?\s*(\d{12,22})/i);
    if (labelled?.[1]) orderId = labelled[1];
  }
  if (!orderId) orderId = findOrderId(card.textContent ?? '') ?? '';
  if (!orderId) return null;

  const costInfo = extractOrderCost(card.textContent ?? '');
  return {
    card,
    orderId,
    cost: costInfo?.numeric ?? '',
    currency: costInfo?.currency ?? '',
  };
}

function insertPill(info: OrderCardInfo): void {
  const group = document.createElement('span');
  group.className = 'r1-order-pill';
  group.style.cssText = 'display:inline-flex;align-items:center;gap:5px;margin-left:8px;vertical-align:middle;';

  const button = document.createElement('button');
  button.type = 'button';
  button.dataset.stage = 'id';
  button.style.cssText = [
    'display:inline-flex',
    'align-items:center',
    'gap:4px',
    'border:0',
    'border-radius:8px',
    'padding:4px 8px',
    'font:650 10px/1.4 -apple-system,BlinkMacSystemFont,"Segoe UI",Arial,sans-serif',
    'background:rgba(10,132,255,.12)',
    'color:#0a6cd6',
    'cursor:pointer',
    'white-space:nowrap',
  ].join(';');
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
          showToast('Could not copy the order ID.');
          return;
        }
        saveLatestOrder(info);
        button.dataset.stage = 'cost';
        button.textContent = info.cost ? `✓ ID · Copy cost ${info.currency} ${info.cost}` : '✓ ID copied';
        button.style.background = 'rgba(52,199,89,.16)';
        button.style.color = '#248a3d';
        showToast('Order ID copied (Column E).');
        if (!info.cost) window.setTimeout(reset, 3000);
      });
      return;
    }
    void copyText(info.cost).then((ok) => {
      if (!ok || !info.cost) {
        showToast('No numeric order total was found.');
        return;
      }
      saveLatestOrder(info);
      button.textContent = '✓ Cost copied';
      showToast('Order cost copied (Column I).');
      window.setTimeout(reset, 3000);
    });
  });

  group.appendChild(button);

  const anchor = [...info.card.querySelectorAll<HTMLElement>('span, div, p, a, b, strong')].find(
    (el) => el.children.length <= 1 && (el.textContent ?? '').includes(info.orderId),
  );
  const host = anchor?.parentElement ?? info.card.querySelector('header, [class*="header" i]') ?? info.card;
  host.appendChild(group);
  info.card.dataset.r1OrderReady = '1';
}

function scan(enabled: () => boolean): void {
  if (!enabled()) return;
  const candidates = new Set<HTMLElement>();
  for (const selector of CARD_SELECTORS) {
    for (const el of document.querySelectorAll<HTMLElement>(selector)) candidates.add(el);
  }
  for (const card of candidates) {
    if ([...candidates].some((other) => other !== card && other.contains(card))) continue;
    const info = readCard(card);
    if (info) insertPill(info);
  }
}

export function mountOrdersHelper(): void {
  let config: AppConfig = normalizeConfig(undefined);
  const enabled = (): boolean => config.modules.orderHelper;
  let timer: number | null = null;

  const schedule = (): void => {
    if (timer !== null) return;
    timer = window.setTimeout(() => {
      timer = null;
      scan(enabled);
    }, 500);
  };

  const start = (): void => {
    scan(enabled);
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
