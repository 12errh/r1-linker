import { sendMessage } from '../../lib/messages';
import { PENDING_IMAGE_SEARCH_KEY, isPendingImageSearchFresh, type PendingImageSearch } from '../../lib/image-search';
import { sleep, waitFor } from '../../lib/dom';
import { escapeHtml, mountUi, spinner } from '../../lib/ui/widget';

function readPending(): Promise<PendingImageSearch | null> {
  return new Promise((resolve) => {
    try {
      chrome.storage.local.get([PENDING_IMAGE_SEARCH_KEY], (items) => {
        void chrome.runtime.lastError;
        resolve((items[PENDING_IMAGE_SEARCH_KEY] as PendingImageSearch | undefined) ?? null);
      });
    } catch {
      resolve(null);
    }
  });
}

function clearPending(): Promise<void> {
  return new Promise((resolve) => {
    try {
      chrome.storage.local.remove([PENDING_IMAGE_SEARCH_KEY], () => {
        void chrome.runtime.lastError;
        resolve();
      });
    } catch {
      resolve();
    }
  });
}

async function blobFor(payload: PendingImageSearch): Promise<Blob | null> {
  try {
    const source = payload.dataUrl || payload.imageUrl;
    if (payload.dataUrl) {
      const response = await fetch(payload.dataUrl);
      return await response.blob();
    }
    const response = await sendMessage<{ dataUrl: string; mimeType: string }>({
      type: 'image.base64',
      url: source,
    });
    if (!response.ok) return null;
    const fetched = await fetch(response.data.dataUrl);
    return await fetched.blob();
  } catch {
    return null;
  }
}

function searchInput(): HTMLInputElement | null {
  return document.querySelector<HTMLInputElement>(
    '#search-words, input[name="SearchText"], input.search-key, input[type="text"][class*="search"], input[type="search"]',
  );
}

async function injectImage(blob: Blob): Promise<boolean> {
  const mime = blob.type || 'image/png';
  const ext = mime.includes('png') ? 'png' : mime.includes('webp') ? 'webp' : 'jpg';
  const file = new File([blob], `r1-visual-search.${ext}`, { type: mime });
  const dt = new DataTransfer();
  dt.items.add(file);

  let input = document.querySelector<HTMLInputElement>('input[type="file"][accept*="image"], input[type="file"]');
  if (!input) {
    const camera = document.querySelector<HTMLElement>(
      '[class*="camera"], .search-key-box svg, form[action*="wholesale"] svg, div[class*="search"] button[class*="camera"], .image-search-btn',
    );
    camera?.dispatchEvent(new MouseEvent('mouseenter', { bubbles: true }));
    camera?.dispatchEvent(new MouseEvent('click', { bubbles: true }));
    input = await waitFor(
      () => document.querySelector<HTMLInputElement>('input[type="file"][accept*="image"], input[type="file"]'),
      2500,
      150,
    );
  }

  let delivered = false;
  if (input) {
    try {
      input.files = dt.files;
      input.dispatchEvent(new Event('change', { bubbles: true }));
      input.dispatchEvent(new Event('input', { bubbles: true }));
      delivered = true;
    } catch {
      // Some inputs reject programmatic assignment; paste still works.
    }
  }

  const box = searchInput();
  if (box) {
    try {
      box.focus();
      box.dispatchEvent(new ClipboardEvent('paste', { bubbles: true, cancelable: true, clipboardData: dt }));
      delivered = true;
    } catch {
      // ClipboardEvent construction is best-effort.
    }
  }
  try {
    document.dispatchEvent(new ClipboardEvent('paste', { bubbles: true, cancelable: true, clipboardData: dt }));
  } catch {
    // Ignore.
  }

  return delivered;
}

export async function mountSearchHelper(): Promise<void> {
  const pending = await readPending();
  if (!isPendingImageSearchFresh(pending)) {
    if (pending) await clearPending();
    return;
  }
  await clearPending();

  const ui = mountUi('r1-search-ui');
  const render = (status: string, tone: 'info' | 'ok' | 'bad' = 'info', busy = false): void => {
    ui.rootEl.innerHTML = `
      <div class="r1-top">
        <div class="r1-floating">
          <div class="r1-row">
            <div class="r1-brand">R1</div>
            <div class="r1-grow">
              <div class="r1-strong">Visual search</div>
              <div class="r1-small r1-muted">${escapeHtml(pending.title || 'eBay product photo')}</div>
            </div>
            <button type="button" class="r1-iconbtn" data-action="close" aria-label="Dismiss">✕</button>
          </div>
          <div class="r1-note" style="margin-top:8px">${
            busy ? `${spinner()} ` : tone === 'ok' ? '✓ ' : tone === 'bad' ? '⚠ ' : ''
          }${status}</div>
          <div class="r1-actions" style="margin-top:9px">
            <button type="button" class="r1-btn r1-btn-sm" data-action="retry">${busy ? spinner() : 'Try again'}</button>
            <span class="r1-tiny r1-muted">If the camera does not open, paste the photo with Ctrl+V in the search box.</span>
          </div>
        </div>
      </div>
    `;
    ui.rootEl.querySelector('[data-action="close"]')?.addEventListener('click', () => ui.host.remove());
    ui.rootEl.querySelector('[data-action="retry"]')?.addEventListener('click', () => void run());
  };

  const run = async (): Promise<void> => {
    render('Preparing the product photo…', 'info', true);
    const blob = await blobFor(pending);
    if (!blob) {
      render('The photo could not be loaded. Open the item page again and retry.', 'bad');
      return;
    }
    render('Opening the AliExpress camera…', 'info', true);
    await sleep(350);
    const delivered = await injectImage(blob);
    render(
      delivered
        ? 'Photo handed to the AliExpress camera. Adjust the crop and confirm the search.'
        : 'The camera did not accept the photo. Paste it with Ctrl+V in the search box.',
      delivered ? 'ok' : 'bad',
    );
    window.setTimeout(() => {
      if (delivered) ui.host.remove();
    }, 12_000);
  };

  void run();
}
