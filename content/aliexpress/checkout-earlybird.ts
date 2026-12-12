import { CONFIG_KEY, normalizeConfig } from '../../lib/config';
import {
  buildMultiProductsCheckoutUrl,
  inferCurrency,
  parseRemainingThreshold,
  parseShippingSummary,
  type CheckoutState,
} from '../../lib/checkout';
import { extractCheapestSkuFromHtml } from '../../lib/earlybird-sku';
import { sendMessage } from '../../lib/messages';
import { escapeHtml, mountUi, spinner } from '../../lib/ui/widget';
import { requestCheckoutState } from '../shared/checkout-bridge';
import type { AppConfig, EarlyBirdCandidate, EarlyBirdScanResult } from '../../lib/types';

function pageGap(): { needed: number | null; currency: string; free: boolean | null } {
  const nodes = [
    ...document.querySelectorAll<HTMLElement>(
      '[class*="shipping" i], [class*="threshold" i], [class*="freight" i], [class*="delivery" i]',
    ),
  ]
    .filter((el) => (el.textContent ?? '').length < 400)
    .slice(0, 40);
  const text = nodes.map((el) => el.textContent ?? '').join('\n');
  const needed = parseRemainingThreshold(text);
  const currency = inferCurrency(text);
  const summary = parseShippingSummary(text);
  const free = summary.shippingStatus === 'free' ? true : summary.shippingStatus === 'paid' ? false : null;
  return { needed, currency, free };
}

export async function mountEarlyBird(): Promise<void> {
  let config: AppConfig = normalizeConfig(undefined);
  try {
    config = await new Promise<AppConfig>((resolve) => {
      chrome.storage.local.get([CONFIG_KEY], (items) => {
        void chrome.runtime.lastError;
        resolve(normalizeConfig(items[CONFIG_KEY] as AppConfig | undefined));
      });
    });
  } catch {
    // Defaults keep the module hidden unless enabled.
  }
  if (!config.modules.earlyBird) return;

  const ui = mountUi('r1-earlybird-ui');
  let state: Partial<CheckoutState> | null = null;
  let candidates: EarlyBirdCandidate[] = [];
  let notes: string[] = [];
  let scanning = false;
  let adding = '';
  let pageOffset = 0;
  let message = '';
  let confirmKey = '';

  const needed = (): number | null => state?.neededAmount ?? pageGap().needed;
  const currency = (): string => state?.currency || pageGap().currency || 'USD';

  const render = (): void => {
    const gap = needed();
    const free = state?.freeShipping ?? pageGap().free ?? null;
    ui.rootEl.innerHTML = `
      <div class="r1-hud">
        <div class="r1-floating">
          <div class="r1-row">
            <div class="r1-brand">R1</div>
            <div class="r1-grow">
              <div class="r1-strong">Early Bird filler</div>
              <div class="r1-small r1-muted">${
                free === true
                  ? 'Shipping is already free.'
                  : gap
                    ? `Add ${escapeHtml(currency())} ${gap.toFixed(2)} for free shipping.`
                    : 'Add a small item to reach free shipping.'
              }</div>
            </div>
            <button type="button" class="r1-iconbtn" data-action="close" aria-label="Close">✕</button>
          </div>
          <div class="r1-actions" style="margin-top:9px">
            <button type="button" class="r1-btn r1-grow" data-action="scan" ${scanning ? 'disabled' : ''}>
              ${scanning ? spinner() : '🔎'} ${candidates.length > 0 ? 'Scan more' : 'Find filler items'}
            </button>
            <button type="button" class="r1-btn r1-btn-secondary" data-action="refresh" ${scanning ? 'disabled' : ''}>↻</button>
          </div>
          ${
            message
              ? `<div class="r1-note" style="margin-top:7px">${escapeHtml(message)}</div>`
              : ''
          }
          ${
            notes.length > 0
              ? `<div class="r1-note" style="margin-top:5px">${notes.map(escapeHtml).join(' ')}</div>`
              : ''
          }
          ${
            candidates.length > 0
              ? `<div class="r1-stack" style="margin-top:9px;max-height:250px;overflow:auto">
                  ${candidates
                    .slice(0, 14)
                    .map(
                      (candidate) => `
                      <div class="r1-candidate">
                        <img src="${escapeHtml(candidate.imageUrl)}" alt="" loading="lazy" />
                        <div class="r1-grow" style="min-width:0">
                          <div class="r1-small r1-truncate" title="${escapeHtml(candidate.title)}">${escapeHtml(candidate.title)}</div>
                          <div class="r1-tiny r1-muted">${escapeHtml(candidate.currency || currency())} ${candidate.price.toFixed(2)}${
                            candidate.sold ? ` · ${candidate.sold} sold` : ''
                          }</div>
                        </div>
                        <div class="r1-actions" style="flex-wrap:nowrap">
                          <button type="button" class="r1-pillbtn" data-add="${escapeHtml(candidate.itemId)}" ${
                            adding ? 'disabled' : ''
                          }>${adding === candidate.itemId ? spinner() : confirmKey === candidate.itemId ? 'Confirm' : 'Add'}</button>
                          <a class="r1-chip" href="${escapeHtml(candidate.url)}" target="_blank" rel="noopener">↗</a>
                        </div>
                      </div>`,
                    )
                    .join('')}
                </div>`
              : ''
          }
          <div class="r1-note" style="margin-top:7px">Filler items are merged into this checkout URL. Nothing is ordered.</div>
        </div>
      </div>
    `;

    ui.rootEl.querySelector('[data-action="close"]')?.addEventListener('click', () => ui.host.remove());
    ui.rootEl.querySelector('[data-action="scan"]')?.addEventListener('click', () => void scan());
    ui.rootEl.querySelector('[data-action="refresh"]')?.addEventListener('click', () => void refreshState());
    ui.rootEl.querySelectorAll<HTMLButtonElement>('[data-add]').forEach((button) => {
      button.addEventListener('click', () => {
        const id = button.dataset.add ?? '';
        if (!id) return;
        if (confirmKey !== id) {
          confirmKey = id;
          render();
          window.setTimeout(() => {
            if (confirmKey === id) {
              confirmKey = '';
              render();
            }
          }, 5000);
          return;
        }
        confirmKey = '';
        void addToCheckout(id);
      });
    });
  };

  const refreshState = async (): Promise<void> => {
    state = await requestCheckoutState().catch(() => null);
    render();
  };

  const scan = async (force = false): Promise<void> => {
    if (scanning) return;
    scanning = true;
    message = '';
    render();
    try {
      const result = await sendMessage<EarlyBirdScanResult>({
        type: 'earlybird.scan',
        params: {
          neededAmount: needed() ?? undefined,
          currency: currency(),
          country: state?.country || undefined,
          pageOffset,
          forceRefresh: force,
          excludeItemIds: (state?.currentItems ?? []).map((item) => item.itemId),
        },
      });
      if (!result.ok) {
        message = result.error;
        return;
      }
      pageOffset += 1;
      const seen = new Set(candidates.map((candidate) => candidate.itemId));
      candidates = [...candidates, ...result.data.candidates.filter((candidate) => !seen.has(candidate.itemId))].slice(
        0,
        28,
      );
      notes = result.data.notes;
      if (candidates.length === 0) message = 'No filler items matched. Try again in a moment.';
    } catch (error) {
      message = error instanceof Error ? error.message : 'The scan failed.';
    } finally {
      scanning = false;
      render();
    }
  };

  const addToCheckout = async (itemId: string): Promise<void> => {
    const candidate = candidates.find((entry) => entry.itemId === itemId);
    if (!candidate || adding) return;
    adding = itemId;
    message = candidate.skuId ? 'Merging the item into checkout…' : 'Reading the item’s cheapest SKU…';
    render();
    try {
      let skuId = candidate.skuId ?? '';
      if (!skuId) {
        const itemUrl = `https://${location.hostname}/item/${itemId}.html`;
        const response = await fetch(itemUrl, { credentials: 'include' });
        if (!response.ok) throw new Error(`The item page returned HTTP ${response.status}.`);
        const html = await response.text();
        const sku = extractCheapestSkuFromHtml(html, needed() ?? undefined);
        if (!sku) throw new Error('No purchasable SKU was found on that item.');
        skuId = sku.skuId;
      }

      const built = buildMultiProductsCheckoutUrl(
        location.href,
        state?.currentItems ?? [],
        [{ itemId, skuId, quantity: 1 }],
        { addressId: state?.addressId },
      );
      if (!built.ok || !built.url) throw new Error(built.error ?? 'Could not build the checkout URL.');

      message = `Merging ${skuId} into checkout…`;
      render();
      window.location.assign(built.url);
    } catch (error) {
      message = error instanceof Error ? error.message : 'Could not add the item.';
    } finally {
      adding = '';
      render();
    }
  };

  render();
  void refreshState();
}
