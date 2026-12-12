import { normalizeConfig } from '../../lib/config';
import { sendOrThrow } from '../../lib/messages';
import type { AppConfig, DownloadItem, ListingJob, MediaCategory, MediaItem } from '../../lib/types';
import { allMediaItems, imagesFromHtml, sortMedia, summarize } from '../../lib/media-extract';
import { buildListingDescription } from '../../lib/ebay/description';
import { buildVariationPlan, medianVariantPrice } from '../../lib/ebay/variations';
import { applyMarkup, clampQuantity, clampTitle, parseMarkup, parsePrice, titleCleanup } from '../../lib/format';
import { canonicalMediaUrl, mediaKey } from '../../lib/media';
import type { ExtractedProduct } from '../../lib/product';
import { mergeProductData } from '../../lib/product';
import { parseAliProductUrl, productFolderName, sanitizeSegment } from '../../lib/urls';
import { escapeHtml, mountUi, spinner, type MountedUi } from '../../lib/ui/widget';
import { onBridgeDescription, requestBridgeSnapshot, requestHlsDownload } from '../shared/bridge';
import { extractDomMedia, extractDomProduct } from './product-dom';

type Tab = 'media' | 'ebay';
type MediaFilter = MediaCategory | 'all';

interface PdpState {
  tab: Tab;
  filter: MediaFilter;
  product: ExtractedProduct;
  media: MediaItem[];
  bridgeMedia: MediaItem[];
  deselected: Set<string>;
  downloading: boolean;
  referenceUrl: string;
  markupMode: 'percent' | 'fixed';
  markupValue: string;
  quantity: string;
  mode: 'single' | 'multi';
  includeSpecs: boolean;
  overrideTitle: boolean;
  title: string;
}

const CATEGORY_LABELS: Record<MediaCategory, string> = {
  main: 'Main',
  variant: 'Variant',
  description: 'Description',
  video: 'Video',
};

function categoryIcon(category: MediaCategory): string {
  if (category === 'video') return '▶';
  if (category === 'description') return 'IMG';
  if (category === 'variant') return 'SW';
  return '★';
}

export async function mountPdp(): Promise<void> {
  const parsed = parseAliProductUrl(location.href);
  if (!parsed) return;
  const ref = parsed;

  const ui = mountUi('r1-pdp-ui');
  let config: AppConfig = normalizeConfig(undefined);
  try {
    config = await sendOrThrow<AppConfig>({ type: 'config.get' });
  } catch {
    // Keep defaults; the panel will explain the disconnected state.
  }
  if (!config.modules.mediaDownloader && !config.modules.ebayLister) return;

  const state: PdpState = {
    tab: 'media',
    filter: 'all',
    product: {
      title: '',
      currency: 'USD',
      images: [],
      attributes: [],
      variants: [],
      specs: [],
      descriptionHtml: '',
    },
    media: [],
    bridgeMedia: [],
    deselected: new Set(),
    downloading: false,
    referenceUrl: '',
    markupMode: 'percent',
    markupValue: '30',
    quantity: '2',
    mode: 'single',
    includeSpecs: true,
    overrideTitle: false,
    title: '',
  };

  ui.rootEl.innerHTML = panelHtml(ref.itemId);
  const panel = ui.rootEl.querySelector<HTMLElement>('.r1-panel');
  const fab = ui.rootEl.querySelector<HTMLButtonElement>('.r1-fab');
  const fabDot = ui.rootEl.querySelector<HTMLElement>('.r1-fab-dot');
  if (!panel || !fab) return;

  const setOpen = (open: boolean): void => {
    panel.classList.toggle('r1-open', open);
    fab.classList.toggle('r1-hidden', open);
    if (open) void refreshProduct();
  };

  fab.addEventListener('click', () => setOpen(true));
  panel.querySelector('.r1-close')?.addEventListener('click', () => setOpen(false));
  panel.addEventListener('keydown', (event) => {
    if ((event as KeyboardEvent).key === 'Escape') setOpen(false);
  });

  ui.rootEl.querySelectorAll<HTMLButtonElement>('.r1-tab').forEach((button) => {
    button.addEventListener('click', () => {
      const tab = (button.dataset.tab ?? 'media') as Tab;
      state.tab = tab;
      renderTabs();
      renderViews();
      if (tab === 'ebay' && !state.title) void refreshProduct();
    });
  });

  state.media = extractDomMedia();
  state.media = summarize(state.media).items;
  renderAll();
  fab.classList.add('r1-in');
  if (fabDot) {
    fabDot.style.background = config.modules.mediaDownloader ? '#34c759' : '#8e8e93';
  }

  let loaded = false;
  let stopDescription: (() => void) | null = null;
  window.addEventListener('pagehide', () => stopDescription?.(), { once: true });

  async function refreshProduct(): Promise<void> {
    if (loaded) return;
    loaded = true;
    try {
      stopDescription?.();
      stopDescription = onBridgeDescription((media) => {
        state.bridgeMedia = summarize([...state.bridgeMedia, ...media]).items;
        rebuildMedia();
        renderMedia();
      }, 45_000);
      const [snapshot] = await Promise.all([requestBridgeSnapshot(), Promise.resolve()]);
      const domProduct = extractDomProduct();
      state.product = mergeProductData(
        snapshot.product ?? {
          title: '',
          currency: 'USD',
          images: [],
          attributes: [],
          variants: [],
          specs: [],
          descriptionHtml: '',
        },
        domProduct,
      );
      if (!state.product.title) state.product.title = document.title;
      if (!state.title) state.title = clampTitle(titleCleanup(state.product.title));
      if (snapshot.media.length > 0) state.bridgeMedia = snapshot.media;
      rebuildMedia();
      renderAll();
    } catch {
      // Keep the DOM-only snapshot.
      renderAll();
    }
  }

  function countsFor(items: MediaItem[]): Record<MediaCategory, number> {
    const counts: Record<MediaCategory, number> = { main: 0, variant: 0, description: 0, video: 0 };
    for (const item of items) counts[item.category] += 1;
    return counts;
  }

  /**
   * Rebuild the media list from every structured source, in category priority
   * order. Icons and recommendation images are filtered at the source.
   */
  function rebuildMedia(): void {
    const items: MediaItem[] = [];
    for (const url of state.product.images) items.push({ url, category: 'main' });
    for (const variant of state.product.variants) {
      if (variant.image) items.push({ url: variant.image, category: 'variant', label: variant.label });
    }
    for (const url of imagesFromHtml(state.product.descriptionHtml)) {
      items.push({ url, category: 'description' });
    }
    for (const item of state.bridgeMedia) items.push(item);
    for (const item of extractDomMedia()) items.push(item);

    const seen = new Set<string>();
    const unique: MediaItem[] = [];
    for (const item of sortMedia(items)) {
      const key = itemSelectionKey(item);
      if (seen.has(key)) continue;
      seen.add(key);
      unique.push(item);
      if (unique.length >= 240) break;
    }
    state.media = unique;
  }

  function renderAll(): void {
    renderTabs();
    renderMedia();
    renderEbay();
    const sub = ui.rootEl.querySelector<HTMLElement>('.r1-sub');
    if (sub) {
      sub.textContent = `${ref.itemId} · ${allMedia().length} media · ${
        state.product.variants.length > 0 ? `${state.product.attributes.length} options` : 'single item'
      }`;
    }
  }

  function renderTabs(): void {
    ui.rootEl.querySelectorAll<HTMLButtonElement>('.r1-tab').forEach((button) => {
      button.classList.toggle('r1-active', button.dataset.tab === state.tab);
    });
    ui.rootEl.querySelectorAll<HTMLElement>('.r1-view').forEach((view) => {
      view.classList.toggle('r1-active', view.dataset.view === state.tab);
    });
  }

  function renderViews(): void {
    if (state.tab === 'media') renderMedia();
    if (state.tab === 'ebay') renderEbay();
  }

  function itemSelectionKey(item: MediaItem): string {
    return `${item.category}:${mediaKey(item.url, item.isVideo)}`;
  }

  function isItemSelected(item: MediaItem): boolean {
    return !state.deselected.has(itemSelectionKey(item));
  }

  /** One entry per asset, category priority Main > Variant > Description > Video. */
  function allMedia(): MediaItem[] {
    return allMediaItems(state.media);
  }

  /** Selected assets, deduplicated by URL so a file is never downloaded twice. */
  function selectedUniqueItems(): MediaItem[] {
    const seen = new Set<string>();
    const out: MediaItem[] = [];
    for (const item of allMedia()) {
      const key = mediaKey(item.url, item.isVideo);
      if (seen.has(key) || !isItemSelected(item)) continue;
      seen.add(key);
      out.push(item);
    }
    return out;
  }

  function selectedCount(): number {
    return selectedUniqueItems().length;
  }

  function renderMedia(): void {
    const view = ui.rootEl.querySelector<HTMLElement>('[data-view="media"]');
    if (!view) return;
    const counts = countsFor(state.media);
    const total = allMedia().length;
    const filters: Array<MediaFilter> = ['all', 'main', 'variant', 'description', 'video'];
    const visible =
      state.filter === 'all' ? allMedia() : state.media.filter((item) => item.category === state.filter);

    view.innerHTML = `
      <div class="r1-card">
        <div class="r1-row r1-between">
          <div>
            <div class="r1-strong">Product media</div>
            <div class="r1-small r1-muted">${total} assets at original resolution</div>
          </div>
          <span class="r1-badge r1-ok">${selectedCount()} selected</span>
        </div>
        <div class="r1-divider"></div>
        <div class="r1-counts">
          ${filters
            .map((filter) => {
              const label =
                filter === 'all' ? `All ${total}` : `${CATEGORY_LABELS[filter]} ${counts[filter]}`;
              return `<button type="button" class="r1-count ${state.filter === filter ? 'r1-active' : ''}" data-filter="${filter}" style="${state.filter === filter ? 'background:var(--r1-accent);color:#fff' : ''}">${label}</button>`;
            })
            .join('')}
        </div>
        <div class="r1-media-grid" style="margin-top:10px">
          ${visible
            .map((item) => {
              const selected = isItemSelected(item);
              return `<button type="button" class="r1-thumb ${selected ? 'r1-selected' : ''}" data-key="${escapeHtml(
                itemSelectionKey(item),
              )}" data-url="${escapeHtml(item.url)}" title="${escapeHtml(item.label ?? item.category)}">
                ${
                  item.isVideo
                    ? `<span style="display:grid;place-items:center;height:100%;font-size:18px;color:var(--r1-ink-2)">▶</span>`
                    : `<img loading="lazy" src="${escapeHtml(item.url)}" alt="" />`
                }
                <span class="r1-thumb-check">✓</span>
                <span class="r1-thumb-label">${categoryIcon(item.category)} ${CATEGORY_LABELS[item.category]}${
                  item.label ? ` · ${escapeHtml(item.label.slice(0, 14))}` : ''
                }</span>
              </button>`;
            })
            .join('')}
        </div>
        ${
          visible.length === 0
            ? `<div class="r1-empty">No ${state.filter === 'all' ? '' : CATEGORY_LABELS[state.filter].toLowerCase()} media found on this page yet.</div>`
            : ''
        }
      </div>
      <div class="r1-row" style="gap:7px">
        <button class="r1-btn r1-grow" data-action="download" ${state.downloading || selectedCount() === 0 ? 'disabled' : ''}>
          ${state.downloading ? spinner() : '↓'} Download ${selectedCount()}
        </button>
        <button class="r1-btn r1-btn-secondary" data-action="select-all">Select all</button>
        <button class="r1-btn r1-btn-secondary" data-action="open-downloads" title="Open the downloads folder">Folder</button>
      </div>
      <div class="r1-note" style="margin-top:7px">Images are saved at full size. Videos are saved as MP4 when available; HLS playlists are stitched in the page.</div>
    `;

    view.querySelectorAll<HTMLButtonElement>('[data-filter]').forEach((button) => {
      button.addEventListener('click', () => {
        state.filter = (button.dataset.filter ?? 'all') as MediaFilter;
        renderMedia();
      });
    });
    view.querySelectorAll<HTMLButtonElement>('.r1-thumb').forEach((button) => {
      button.addEventListener('click', () => {
        const key = button.dataset.key ?? '';
        if (!key) return;
        if (state.deselected.has(key)) state.deselected.delete(key);
        else state.deselected.add(key);
        renderMedia();
      });
    });
    view.querySelector('[data-action="select-all"]')?.addEventListener('click', () => {
      const allSelected = state.media.every(isItemSelected);
      state.deselected.clear();
      if (allSelected) for (const item of state.media) state.deselected.add(itemSelectionKey(item));
      renderMedia();
    });
    view.querySelector('[data-action="download"]')?.addEventListener('click', () => void downloadMedia());
    view.querySelector('[data-action="open-downloads"]')?.addEventListener('click', () => {
      void sendOrThrow({ type: 'downloads.open' }).catch((error: unknown) => {
        ui.toast(error instanceof Error ? error.message : 'Could not open Downloads.');
      });
    });
  }

  async function downloadMedia(): Promise<void> {
    if (state.downloading) return;
    const counters: Record<MediaCategory, number> = { main: 0, variant: 0, description: 0, video: 0 };
    const byUrl = new Map<string, DownloadItem>();
    for (const item of sortMedia(state.media)) {
      if (!isItemSelected(item)) continue;
      const key = mediaKey(item.url, item.isVideo);
      if (byUrl.has(key)) continue;
      counters[item.category] += 1;
      byUrl.set(key, { ...item, index: counters[item.category] });
    }
    const items = [...byUrl.values()];
    if (items.length === 0) {
      ui.toast('Select at least one asset.');
      return;
    }
    state.downloading = true;
    renderMedia();
    try {
      const hls = items.filter((item) => /\.m3u8(?:[?#]|$)/i.test(item.url));
      for (const item of hls) requestHlsDownload(item.url);
      const direct = items.filter((item) => !hls.includes(item));
      let started = 0;
      let failed = 0;
      let folder = '';
      if (direct.length > 0) {
        const result = await sendOrThrow<{ started: number; failed: number; folder: string }>({
          type: 'media.download',
          items: direct,
          folder: productFolderName(ref.itemId, state.product.title || 'product'),
        });
        started = result.started;
        failed = result.failed;
        folder = result.folder;
      }
      const parts: string[] = [];
      if (hls.length > 0) parts.push(`${hls.length} video${hls.length === 1 ? '' : 's'} stitching in the page`);
      if (started > 0) parts.push(`${started} files to R1 Linker/${folder}`);
      if (failed > 0) parts.push(`${failed} need a retry`);
      ui.toast(parts.join(' · ') || 'Nothing could be downloaded.');
    } catch (error) {
      ui.toast(error instanceof Error ? error.message : 'Downloads could not start.');
    } finally {
      state.downloading = false;
      renderMedia();
    }
  }

  function ebayPrice(): { single: number; plan: ReturnType<typeof buildVariationPlan>; currency: string } {
    const markup = parseMarkup(state.markupMode, state.markupValue);
    const base = state.product.price ?? 0;
    const plan = buildVariationPlan(state.product.attributes, state.product.variants, {
      defaultPrice: medianVariantPrice(state.product.variants, base) || base,
      defaultQty: clampQuantity(state.quantity, 1, 999),
    });
    const single = applyMarkup(base, markup);
    return {
      single,
      plan: {
        ...plan,
        rows: plan.rows.map((row) => ({
          ...row,
          price: applyMarkup(row.price || base, markup),
        })),
      },
      currency: state.product.currency || 'USD',
    };
  }

  function renderEbay(): void {
    const view = ui.rootEl.querySelector<HTMLElement>('[data-view="ebay"]');
    if (!view) return;
    const { single, plan, currency } = ebayPrice();
    const preview = state.mode === 'multi' ? plan.rows[0]?.price ?? single : single;
    const canStart = Boolean(state.referenceUrl.trim() && state.product.title && preview > 0);
    view.innerHTML = `
      <div class="r1-card">
        <div class="r1-row r1-between">
          <div class="r1-strong">eBay draft</div>
          <span class="r1-badge ${state.product.title ? 'r1-ok' : 'r1-warn'}">${
            state.product.title ? 'Product ready' : 'Reading page'
          }</span>
        </div>
        <div class="r1-note" style="margin-top:4px">R1 fills the listing and stops before “List it”. You review every field.</div>
        <label class="r1-field" style="margin-top:10px">
          <span class="r1-label">Reference eBay listing URL</span>
          <input class="r1-input" data-field="reference" type="url" placeholder="https://www.ebay.com/itm/…" value="${escapeHtml(
            state.referenceUrl,
          )}" />
          <span class="r1-tiny r1-muted">eBay needs a category and item specifics. R1 opens this listing and clicks “Sell one like this”.</span>
        </label>
        <div class="r1-row" style="gap:7px;align-items:flex-end">
          <label class="r1-field r1-grow" style="margin:0">
            <span class="r1-label">Markup</span>
            <input class="r1-input" data-field="markup" type="number" min="0" step="0.5" value="${escapeHtml(
              state.markupValue,
            )}" />
          </label>
          <div class="r1-seg" style="margin:0;width:120px">
            <button type="button" data-markup="percent" class="${state.markupMode === 'percent' ? 'r1-active' : ''}">%</button>
            <button type="button" data-markup="fixed" class="${state.markupMode === 'fixed' ? 'r1-active' : ''}">fixed</button>
          </div>
          <label class="r1-field" style="margin:0;width:78px">
            <span class="r1-label">Qty</span>
            <input class="r1-input" data-field="quantity" type="number" min="1" max="999" value="${escapeHtml(
              state.quantity,
            )}" />
          </label>
        </div>
        <div class="r1-seg" style="margin-top:10px">
          <button type="button" data-mode="single" class="${state.mode === 'single' ? 'r1-active' : ''}">Single listing</button>
          <button type="button" data-mode="multi" class="${state.mode === 'multi' ? 'r1-active' : ''}" ${
            plan.attributes.length > 1 ? '' : 'disabled'
          }>Variations (${plan.rows.length})</button>
        </div>
        <label class="r1-field">
          <span class="r1-label">eBay title</span>
          <input class="r1-input" data-field="title" maxlength="80" value="${escapeHtml(state.title)}" />
        </label>
        <label class="r1-row" style="gap:7px;cursor:pointer;margin-top:2px">
          <input type="checkbox" data-field="include-specs" ${state.includeSpecs ? 'checked' : ''} />
          <span class="r1-small">Include item specifics in the description</span>
        </label>
        ${
          plan.notes.length > 0
            ? `<div class="r1-note" style="margin-top:8px">${plan.notes.map(escapeHtml).join('<br />')}</div>`
            : ''
        }
      </div>
      <div class="r1-card">
        <div class="r1-row r1-between">
          <span class="r1-small r1-muted">${plan.rows.length > 0 ? `${plan.rows.length} variation rows` : 'Single item'}</span>
          <span class="r1-strong">${currency} ${preview.toFixed(2)}</span>
        </div>
        <button class="r1-btn r1-btn-block" style="margin-top:10px" data-action="start" ${canStart ? '' : 'disabled'}>
          ${canStart ? '↗ Start eBay draft' : 'Add a reference listing URL'}
        </button>
        <div class="r1-note" style="margin-top:7px;text-align:center">Nothing is published until you press “List it” on eBay.</div>
      </div>
    `;

    view.querySelector<HTMLInputElement>('[data-field="reference"]')?.addEventListener('input', (event) => {
      state.referenceUrl = (event.target as HTMLInputElement).value.trim();
    });
    view.querySelector<HTMLInputElement>('[data-field="markup"]')?.addEventListener('input', (event) => {
      state.markupValue = (event.target as HTMLInputElement).value;
      renderEbay();
    });
    view.querySelector<HTMLInputElement>('[data-field="quantity"]')?.addEventListener('input', (event) => {
      state.quantity = (event.target as HTMLInputElement).value;
    });
    view.querySelector<HTMLInputElement>('[data-field="title"]')?.addEventListener('input', (event) => {
      state.title = (event.target as HTMLInputElement).value;
    });
    view.querySelector<HTMLInputElement>('[data-field="include-specs"]')?.addEventListener('change', (event) => {
      state.includeSpecs = (event.target as HTMLInputElement).checked;
    });
    view.querySelectorAll<HTMLButtonElement>('[data-markup]').forEach((button) => {
      button.addEventListener('click', () => {
        state.markupMode = button.dataset.markup === 'fixed' ? 'fixed' : 'percent';
        renderEbay();
      });
    });
    view.querySelectorAll<HTMLButtonElement>('[data-mode]').forEach((button) => {
      button.addEventListener('click', () => {
        state.mode = button.dataset.mode === 'multi' ? 'multi' : 'single';
        renderEbay();
      });
    });
    view.querySelector('[data-action="start"]')?.addEventListener('click', () => void startEbayDraft());
  }

  async function startEbayDraft(): Promise<void> {
    if (!/^https:\/\/(?:www\.)?ebay\./i.test(state.referenceUrl)) {
      ui.toast('Paste a full eBay listing URL (https://www.ebay.com/itm/…).');
      return;
    }
    const { single, plan, currency } = ebayPrice();
    if (!state.product.title || (state.mode === 'single' ? single <= 0 : plan.rows.length === 0)) {
      ui.toast('The product price or variation grid is not ready yet.');
      return;
    }

    const title = clampTitle(titleCleanup(state.title || state.product.title), 80);
    const descriptionHtml = buildListingDescription({
      title,
      productUrl: ref.canonicalUrl,
      descriptionHtml: state.product.descriptionHtml,
      attributes: state.includeSpecs ? state.product.specs : [],
      images: state.product.images.slice(0, 8),
      note: 'Draft prepared with R1 Linker. Review shipping, returns and item specifics before publishing.',
    });

    const job: ListingJob = {
      id: `r1-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
      createdAt: Date.now(),
      expiresAt: Date.now() + 30 * 60_000,
      stage: 'created',
      referenceUrl: state.referenceUrl,
      mode: state.mode,
      title,
      overrideTitle: state.overrideTitle,
      quantity: clampQuantity(state.quantity, 1, 999),
      price: single.toFixed(2),
      currency,
      mainImages: state.product.images.slice(0, 12),
      descriptionHtml,
      variations:
        state.mode === 'multi' && plan.attributes.length > 1
          ? {
              attributes: plan.attributes,
              rows: plan.rows.map((row) => ({
                enabled: row.enabled,
                sku: row.sku,
                price: row.price.toFixed(2),
                qty: row.qty,
                image: row.image,
                combo: row.combo,
              })),
            }
          : undefined,
      statusText: 'Opening the reference listing…',
    };

    try {
      await sendOrThrow({ type: 'job.start', job });
      ui.toast('eBay draft started in a new tab. Review before listing.');
      setOpen(false);
    } catch (error) {
      ui.toast(error instanceof Error ? error.message : 'Could not start the eBay draft.');
    }
  }

  // Ensure DOM media gets a chance to hydrate after product cards render.
  setTimeout(() => {
    if (state.media.length === 0) {
      rebuildMedia();
      renderMedia();
    }
  }, 2000);
}

function panelHtml(itemId: string): string {
  return `
    <button class="r1-fab" type="button" aria-label="Open R1 Linker product tools" title="R1 Linker">
      <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 2.5l1.7 5.1 5.1 1.7-5.1 1.7L12 16.1l-1.7-5.1L5.2 9.3l5.1-1.7L12 2.5zm6.4 11.1l.8 2.3 2.3.8-2.3.8-.8 2.3-.8-2.3-2.3-.8 2.3-.8.8-2.3z" fill="currentColor"/></svg>
      <span class="r1-fab-dot"></span>
    </button>
    <section class="r1-panel" role="dialog" aria-label="R1 Linker product tools">
      <header class="r1-header">
        <div class="r1-brand" aria-hidden="true">R1</div>
        <div class="r1-grow">
          <div class="r1-title">Product tools</div>
          <div class="r1-sub">${escapeHtml(itemId)}</div>
        </div>
        <button class="r1-iconbtn r1-close" type="button" aria-label="Close">✕</button>
      </header>
      <nav class="r1-tabs" aria-label="Tools">
        <button class="r1-tab r1-active" type="button" data-tab="media">Media</button>
        <button class="r1-tab" type="button" data-tab="ebay">eBay</button>
      </nav>
      <div class="r1-body">
        <div class="r1-view r1-active" data-view="media"></div>
        <div class="r1-view" data-view="ebay"></div>
      </div>
      <div class="r1-credit">R1 Linker · Made by Rehan Mazhar</div>
    </section>
  `;
}
