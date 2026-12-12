import { CONFIG_KEY, normalizeConfig } from '../../lib/config';
import { copyText } from '../../lib/dom';
import { LATEST_ORDER_KEY } from '../../lib/orders';
import { escapeHtml, mountUi } from '../../lib/ui/widget';
import type { AppConfig, LatestOrder } from '../../lib/types';

interface StoredOrder extends Partial<LatestOrder> {
  time?: number;
  rawCost?: string;
}

function orderAt(order: StoredOrder): number {
  return typeof order.at === 'number' ? order.at : typeof order.time === 'number' ? order.time : 0;
}

function formatWhen(at: number): string {
  if (!at) return 'just now';
  const seconds = Math.max(0, Math.round((Date.now() - at) / 1000));
  if (seconds < 60) return `${seconds}s ago`;
  const minutes = Math.round(seconds / 60);
  if (minutes < 60) return `${minutes}m ago`;
  return `${Math.round(minutes / 60)}h ago`;
}

export function mountSheetsHud(): void {
  let config: AppConfig = normalizeConfig(undefined);
  let order: StoredOrder | null = null;
  let dismissedAt = 0;
  const ui = mountUi('r1-sheets-ui');

  const render = (): void => {
    if (!config.modules.orderHelper || !order?.orderId || orderAt(order) <= dismissedAt) {
      ui.rootEl.innerHTML = '';
      return;
    }
    const at = orderAt(order);
    ui.rootEl.innerHTML = `
      <div class="r1-hud">
        <div class="r1-floating">
          <div class="r1-row">
            <div class="r1-brand">R1</div>
            <div class="r1-grow">
              <div class="r1-strong">Latest AliExpress order</div>
              <div class="r1-small r1-muted">${escapeHtml(formatWhen(at))} · Columns E and I only</div>
            </div>
            <button type="button" class="r1-iconbtn" data-action="dismiss" aria-label="Hide">✕</button>
          </div>
          <div class="r1-card" style="margin:8px 0 0">
            <div class="r1-row r1-between">
              <span class="r1-tiny r1-muted">Order ID</span>
              <span class="r1-mono">${escapeHtml(order.orderId)}</span>
            </div>
            <div class="r1-row r1-between" style="margin-top:5px">
              <span class="r1-tiny r1-muted">Cost</span>
              <span class="r1-mono">${escapeHtml(order.currency || '')} ${escapeHtml(order.cost || 'not found')}</span>
            </div>
          </div>
          <div class="r1-actions" style="margin-top:8px">
            <button type="button" class="r1-btn r1-btn-sm" data-action="copy-id">Copy ID</button>
            <button type="button" class="r1-btn r1-btn-secondary r1-btn-sm" data-action="copy-cost" ${
              order.cost ? '' : 'disabled'
            }>Copy cost</button>
            <button type="button" class="r1-btn r1-btn-ghost r1-btn-sm" data-action="clear">Clear</button>
          </div>
          <div class="r1-note" style="margin-top:6px">R1 never writes to your sheet. Paste into E (ID) and I (cost); F, G and H stay untouched.</div>
        </div>
      </div>
    `;

    ui.rootEl.querySelector('[data-action="dismiss"]')?.addEventListener('click', () => {
      dismissedAt = Date.now();
      render();
    });
    ui.rootEl.querySelector('[data-action="copy-id"]')?.addEventListener('click', () => {
      if (!order?.orderId) return;
      void copyText(order.orderId).then((ok) => ui.toast(ok ? 'Order ID copied.' : 'Copy failed.'));
    });
    ui.rootEl.querySelector('[data-action="copy-cost"]')?.addEventListener('click', () => {
      if (!order?.cost) return;
      void copyText(order.cost).then((ok) => ui.toast(ok ? 'Cost copied.' : 'Copy failed.'));
    });
    ui.rootEl.querySelector('[data-action="clear"]')?.addEventListener('click', () => {
      try {
        chrome.storage.local.remove([LATEST_ORDER_KEY]);
      } catch {
        // Ignore.
      }
      order = null;
      render();
    });
  };

  try {
    chrome.storage.local.get([CONFIG_KEY, LATEST_ORDER_KEY], (items) => {
      void chrome.runtime.lastError;
      config = normalizeConfig(items[CONFIG_KEY] as AppConfig | undefined);
      order = (items[LATEST_ORDER_KEY] as StoredOrder | undefined) ?? null;
      render();
    });
    chrome.storage.onChanged.addListener((changes, area) => {
      if (area !== 'local') return;
      if (changes[CONFIG_KEY]) {
        config = normalizeConfig(changes[CONFIG_KEY].newValue as AppConfig);
        render();
      }
      if (changes[LATEST_ORDER_KEY]) {
        order = (changes[LATEST_ORDER_KEY].newValue as StoredOrder | undefined) ?? null;
        dismissedAt = 0;
        render();
      }
    });
  } catch {
    render();
  }
}
