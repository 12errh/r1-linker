import { CONFIG_KEY, normalizeConfig } from '../../lib/config';
import { sendMessage } from '../../lib/messages';
import { escapeHtml, mountUi } from '../../lib/ui/widget';
import { upgradeEbayImageUrl } from '../../lib/ebay/images';
import type { AppConfig } from '../../lib/types';

function rowFor(img: HTMLImageElement): HTMLElement | null {
  return (
    img.closest<HTMLElement>('tr, [role="row"], li, [class*="card" i], [class*="result" i]') ??
    img.parentElement?.parentElement ??
    null
  );
}

function titleFor(row: HTMLElement, img: HTMLImageElement): string {
  const text = (row.textContent ?? '').replace(/\s+/g, ' ').trim();
  return (img.alt || text).slice(0, 120) || 'eBay research item';
}

function stylePill(button: HTMLButtonElement): void {
  button.type = 'button';
  button.setAttribute(
    'style',
    [
      'display:inline-flex',
      'align-items:center',
      'gap:3px',
      'border:0',
      'border-radius:6px',
      'padding:3px 7px',
      'margin:3px',
      'font:650 9px/1.4 -apple-system,BlinkMacSystemFont,"Segoe UI",Arial,sans-serif',
      'background:rgba(10,132,255,.14)',
      'color:#0a6cd6',
      'cursor:pointer',
      'white-space:nowrap',
      'vertical-align:middle',
    ].join(';'),
  );
}

export function mountEbayResearch(): void {
  let config: AppConfig = normalizeConfig(undefined);
  let busy = false;
  const ui = mountUi('r1-research-ui');
  let lastImage = '';
  let status = 'Click 📷 on a research row to open AliExpress visual search.';

  const renderPanel = (): void => {
    if (!config.modules.research) {
      ui.rootEl.innerHTML = '';
      return;
    }
    ui.rootEl.innerHTML = `
      <div class="r1-hud" style="bottom:74px">
        <div class="r1-floating">
          <div class="r1-row">
            <div class="r1-brand">R1</div>
            <div class="r1-grow">
              <div class="r1-strong">Sourcing inspector</div>
              <div class="r1-small r1-muted">${escapeHtml(status)}</div>
            </div>
            <button type="button" class="r1-iconbtn" data-action="close" aria-label="Hide">✕</button>
          </div>
          ${
            lastImage
              ? `<div class="r1-row" style="margin-top:8px;gap:8px">
                  <img src="${escapeHtml(lastImage)}" alt="" style="width:44px;height:44px;border-radius:9px;object-fit:cover;background:var(--r1-line)" />
                  <div class="r1-grow r1-actions">
                    <button type="button" class="r1-btn r1-btn-sm" data-action="retry">Search again</button>
                    <a class="r1-chip" href="https://www.aliexpress.com/" target="_blank" rel="noopener">Open AliExpress ↗</a>
                  </div>
                </div>`
              : ''
          }
        </div>
      </div>
    `;
    ui.rootEl.querySelector('[data-action="close"]')?.addEventListener('click', () => {
      ui.host.style.display = 'none';
    });
    ui.rootEl.querySelector('[data-action="retry"]')?.addEventListener('click', () => {
      if (lastImage) void search(lastImage, 'eBay research item');
    });
  };

  const search = async (imageUrl: string, title: string): Promise<void> => {
    if (busy) return;
    busy = true;
    lastImage = imageUrl;
    status = 'Opening AliExpress visual search…';
    renderPanel();
    try {
      const response = await sendMessage<{ tabId: number }>({
        type: 'imageSearch.trigger',
        imageUrl,
        title,
      });
      status = response.ok
        ? 'AliExpress opened in a new tab. The camera receives the photo automatically.'
        : response.error;
    } catch (error) {
      status = error instanceof Error ? error.message : 'Could not open image search.';
    } finally {
      busy = false;
      renderPanel();
    }
  };

  const scan = (): void => {
    if (!config.modules.research) return;
    const images = [...document.querySelectorAll<HTMLImageElement>('img[src*="ebayimg"]')].slice(0, 120);
    for (const img of images) {
      const row = rowFor(img);
      if (!row || row.querySelector('.r1-research-pill')) continue;
      const source = img.currentSrc || img.src;
      if (!source) continue;
      const upgraded = upgradeEbayImageUrl(source);
      const button = document.createElement('button');
      stylePill(button);
      button.className = 'r1-research-pill';
      button.textContent = '📷 Ali';
      button.title = 'Search AliExpress by this photo';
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
        void search(upgraded, titleFor(row, img));
      });
      const anchor = img.closest('a') ?? img;
      anchor.insertAdjacentElement('afterend', button);
    }
  };

  let timer: number | null = null;
  const schedule = (): void => {
    if (timer !== null) return;
    timer = window.setTimeout(() => {
      timer = null;
      scan();
    }, 600);
  };

  try {
    chrome.storage.local.get([CONFIG_KEY], (items) => {
      void chrome.runtime.lastError;
      config = normalizeConfig(items[CONFIG_KEY] as AppConfig | undefined);
      renderPanel();
      if (config.modules.research) {
        scan();
        const observer = new MutationObserver(schedule);
        observer.observe(document.documentElement, { childList: true, subtree: true });
        window.addEventListener('pagehide', () => observer.disconnect(), { once: true });
      }
    });
    chrome.storage.onChanged.addListener((changes, area) => {
      if (area !== 'local' || !changes[CONFIG_KEY]) return;
      config = normalizeConfig(changes[CONFIG_KEY].newValue as AppConfig);
      renderPanel();
      if (config.modules.research) schedule();
      else document.querySelectorAll('.r1-research-pill').forEach((el) => el.remove());
    });
  } catch {
    renderPanel();
    scan();
  }
}
