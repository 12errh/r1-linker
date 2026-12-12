import { isVisible, setNativeValue, sleep, waitFor } from '../../lib/dom';
import { sendMessage } from '../../lib/messages';
import { escapeHtml, mountUi } from '../../lib/ui/widget';
import type { ListingJob } from '../../lib/types';

/**
 * eBay listing assistant.
 *
 * Runs only in a tab that belongs to an R1 listing job. It fills the eBay
 * listing UI and stops: it never presses "List it" or any publish button.
 */

type FrameRole = 'item' | 'sell-like' | 'lstng' | 'msku' | 'picupload' | 'other';

function frameRole(): FrameRole {
  const path = location.pathname.toLowerCase();
  const host = location.hostname.toLowerCase();
  const top = window.top === window;
  if (path.includes('/picupload')) return 'picupload';
  if (host.startsWith('bulkedit.') || path.startsWith('/msku')) return 'msku';
  if (path.startsWith('/lstng') && top) return 'lstng';
  if (/^\/itm\//.test(path) && top) return 'item';
  if (path.startsWith('/sl/list') && top) return 'sell-like';
  return 'other';
}

const role = frameRole();
let job: ListingJob | null = null;
let ui: ReturnType<typeof mountUi> | null = null;
let hudDismissed = false;
let filledJobId = '';

function hudAvailable(): boolean {
  return window.top === window && role !== 'msku' && role !== 'picupload';
}

function renderHud(): void {
  if (!hudAvailable()) return;
  if (!ui) ui = mountUi('r1-ebay-ui');
  if (!job || hudDismissed) {
    ui.rootEl.innerHTML = '';
    return;
  }
  const done = Boolean(job.completed);
  const error = Boolean(job.error);
  const mode = job.mode === 'multi' ? `Multi · ${job.variations?.rows.length ?? 0} rows` : 'Single item';
  ui.rootEl.innerHTML = `
    <div class="r1-hud">
      <div class="r1-floating">
        <div class="r1-row">
          <div class="r1-brand" style="background:${
            error ? 'linear-gradient(160deg,#ff6961,#d70015)' : done ? 'linear-gradient(160deg,#30d158,#248a3d)' : 'linear-gradient(160deg,#2c2c2e,#0c0c0d)'
          }">R1</div>
          <div class="r1-grow">
            <div class="r1-strong">eBay draft · ${escapeHtml(mode)}</div>
            <div class="r1-small r1-muted">${escapeHtml(job.error || job.statusText || 'Working…')}</div>
          </div>
          <button type="button" class="r1-iconbtn" data-action="hide" aria-label="Hide">✕</button>
        </div>
        <div class="r1-actions" style="margin-top:9px">
          <span class="r1-badge ${error ? 'r1-bad' : done ? 'r1-ok' : 'r1-warn'}">${escapeHtml(job.stage)}</span>
          ${
            job.cancelled || done || error
              ? ''
              : `<button type="button" class="r1-btn r1-btn-danger r1-btn-sm" data-action="stop">Stop</button>`
          }
          <button type="button" class="r1-btn r1-btn-secondary r1-btn-sm" data-action="hide">Hide</button>
        </div>
        <div class="r1-note" style="margin-top:7px">R1 never publishes. Review every field, then press “List it” yourself.</div>
      </div>
    </div>
  `;
  ui.rootEl.querySelectorAll('[data-action="hide"]').forEach((button) =>
    button.addEventListener('click', () => {
      hudDismissed = true;
      renderHud();
    }),
  );
  ui.rootEl.querySelector('[data-action="stop"]')?.addEventListener('click', () => {
    void updateJob({ cancelled: true, stage: 'cancelled', statusText: 'Stopped by user.' });
  });
}

async function getJob(): Promise<ListingJob | null> {
  const response = await sendMessage<{ active: boolean; job?: ListingJob }>({ type: 'job.get' });
  if (!response.ok || !response.data.active || !response.data.job) return null;
  return response.data.job;
}

async function updateJob(patch: Partial<ListingJob>): Promise<void> {
  if (!job) return;
  const response = await sendMessage<ListingJob>({ type: 'job.update', jobId: job.id, patch });
  if (response.ok) {
    job = response.data;
    renderHud();
  }
}

async function fail(message: string): Promise<void> {
  await updateJob({ stage: 'error', error: message, statusText: message });
}

function alive(): boolean {
  return Boolean(job && !job.cancelled && !job.completed && job.stage !== 'error' && job.stage !== 'cancelled');
}

function findClickable(patterns: RegExp[]): HTMLElement | null {
  const candidates = [
    ...document.querySelectorAll<HTMLElement>('a[href], button, [role="button"], input[type="submit"]'),
  ].filter(isVisible);
  for (const pattern of patterns) {
    const match = candidates.find((el) => pattern.test((el.textContent ?? el.getAttribute('value') ?? '').trim()));
    if (match) return match;
  }
  return null;
}

async function runItemPage(): Promise<void> {
  if (!alive() || filledJobId === job?.id) return;
  await updateJob({ stage: 'awaiting_lstng', statusText: 'Looking for “Sell similar”…' });
  const target =
    (await waitFor(
      () => findClickable([/^sell\s+similar$/i, /sell\s+one\s+like\s+this/i, /^sell$/i]),
      20_000,
      400,
    )) ?? null;
  if (!target) {
    await fail('“Sell similar” was not found on this listing. Open your own active listing and retry.');
    return;
  }
  filledJobId = job?.id ?? '';
  target.click();
}

async function imageFiles(urls: string[], limit = 8): Promise<File[]> {
  const files: File[] = [];
  for (const [index, url] of urls.slice(0, limit).entries()) {
    const response = await sendMessage<{ dataUrl: string; mimeType: string }>({ type: 'image.base64', url });
    if (!response.ok) continue;
    try {
      const blob = await (await fetch(response.data.dataUrl)).blob();
      const mime = blob.type || response.data.mimeType || 'image/jpeg';
      const ext = mime.includes('png') ? 'png' : mime.includes('webp') ? 'webp' : 'jpg';
      files.push(new File([blob], `photo-${index + 1}.${ext}`, { type: mime }));
    } catch {
      // Skip a broken image; the rest still upload.
    }
  }
  return files;
}

async function uploadPhotos(files: File[]): Promise<number> {
  if (files.length === 0) return 0;
  const input =
    (await waitFor(
      () =>
        document.querySelector<HTMLInputElement>(
          'input#fehelix-uploader[type="file"], .summary__photos input[type="file"], input[type="file"][accept*="image"]',
        ),
      15_000,
      300,
    )) ?? null;
  const dt = new DataTransfer();
  for (const file of files) dt.items.add(file);

  if (input) {
    try {
      input.files = dt.files;
      input.dispatchEvent(new Event('change', { bubbles: true }));
      input.dispatchEvent(new Event('input', { bubbles: true }));
      return files.length;
    } catch {
      // Fall through to the dropzone.
    }
  }

  const dropzone = document.querySelector<HTMLElement>('.summary__photos, [class*="photo" i] [class*="drop" i]');
  if (dropzone) {
    for (const type of ['dragenter', 'dragover', 'drop'] as const) {
      dropzone.dispatchEvent(new DragEvent(type, { bubbles: true, cancelable: true, dataTransfer: dt }));
    }
    return files.length;
  }
  return 0;
}

function fillRichDescription(html: string): boolean {
  const iframe = document.querySelector<HTMLIFrameElement>('iframe#se-rte-frame__summary');
  if (iframe?.contentDocument?.body) {
    iframe.contentDocument.body.innerHTML = html;
    iframe.contentDocument.body.dispatchEvent(new Event('input', { bubbles: true }));
    return true;
  }
  const textarea = document.querySelector<HTMLTextAreaElement>(
    'textarea[name="description"][data-testid="richEditor"], textarea[name="description"]',
  );
  if (textarea) {
    setNativeValue(textarea, html);
    return true;
  }
  return false;
}

function setInput(selector: string, value: string): boolean {
  const el = document.querySelector<HTMLInputElement | HTMLTextAreaElement>(selector);
  if (!el) return false;
  setNativeValue(el, value);
  return true;
}

async function runSellLikePage(): Promise<void> {
  if (!job || !alive() || filledJobId === job.id) return;
  filledJobId = job.id;
  try {
    await updateJob({ stage: 'filling', statusText: 'Waiting for the listing form…' });
    const title = await waitFor(() => document.querySelector('input[name="title"]'), 20_000, 300);
    if (!title) {
      await fail('The eBay listing form did not load. Retry from the product panel.');
      return;
    }

    await updateJob({ statusText: 'Filling photos…' });
    const files = await imageFiles(job.mainImages);
    const uploaded = await uploadPhotos(files);

    await updateJob({ statusText: 'Filling title, price and quantity…' });
    setInput('input[name="title"]', job.title);
    setInput('input[name="price"]', job.price);
    setInput('input[name="quantity"]', String(job.quantity));

    await updateJob({ statusText: 'Filling the description…' });
    const descriptionMode = document.querySelector<HTMLInputElement>('input[name="descriptionEditorMode"]');
    if (descriptionMode && descriptionMode.value !== '1') setNativeValue(descriptionMode, '1');
    await sleep(250);
    const descriptionFilled = fillRichDescription(job.descriptionHtml);
    if (!descriptionFilled) {
      const textarea = document.querySelector<HTMLTextAreaElement>('textarea[name="description"]');
      if (textarea) setNativeValue(textarea, job.descriptionHtml);
    }

    await updateJob({
      stage: job.mode === 'multi' ? 'awaiting_msku' : 'filling',
      statusText:
        job.mode === 'multi'
          ? `Form filled (${uploaded} photos). Save and continue to the variation grid.`
          : `Form filled (${uploaded} photos). Review and press “List it” when ready.`,
    });
  } catch (error) {
    await fail(error instanceof Error ? error.message : 'Filling the listing failed.');
  }
}

async function runLstngPage(): Promise<void> {
  if (!job || !alive()) return;
  if (job.mode !== 'multi' || filledJobId === job.id) {
    if (job.mode !== 'multi' && job.stage !== 'filling') {
      await updateJob({ stage: 'filling', statusText: 'Review the listing, then publish it yourself.' });
    }
    return;
  }
  filledJobId = job.id;
  await updateJob({ stage: 'awaiting_msku', statusText: 'Waiting for the variation grid…' });
  await waitFor(
    () => document.querySelector('#msku-gridcontainer') || document.querySelector('iframe[src*="msku" i]'),
    25_000,
    500,
  );
  await updateJob({
    stage: 'awaiting_msku',
    statusText: 'Variation grid ready. Open the grid to review the generated rows.',
  });
}

function rowComboText(row: Element): string {
  return (row.textContent ?? '').replace(/\s+/g, ' ').toLowerCase();
}

async function runMskuFrame(): Promise<void> {
  if (!job || job.mode !== 'multi' || !job.variations || !alive()) return;
  if (filledJobId === `${job.id}:msku`) return;
  filledJobId = `${job.id}:msku`;

  const grid = await waitFor(() => document.querySelector('#msku-gridcontainer'), 25_000, 500);
  if (!grid) {
    await fail('The variation grid was not found in the MSKU frame.');
    return;
  }

  await updateJob({ stage: 'filling_msku', statusText: 'Filling variation rows…' });
  const rows = [...grid.querySelectorAll<HTMLElement>('[role="row"], tr, [class*="row" i]')].filter(
    (row) => row.querySelectorAll('input').length >= 2,
  );
  const enabledRows = job.variations.rows.filter((row) => row.enabled);
  const usedRows = new Set<HTMLElement>();
  let filled = 0;

  for (const planned of enabledRows) {
    const comboValues = Object.values(planned.combo).map((value) => value.toLowerCase());
    const row =
      rows.find((candidate) => {
        if (usedRows.has(candidate)) return false;
        const text = rowComboText(candidate);
        return comboValues.length > 0 && comboValues.every((value) => text.includes(value));
      }) ?? rows.find((candidate) => !usedRows.has(candidate));
    if (!row) continue;
    usedRows.add(row);

    for (const input of row.querySelectorAll<HTMLInputElement>('input')) {
      const hint = `${input.name} ${input.placeholder} ${input.getAttribute('aria-label') ?? ''}`.toLowerCase();
      if (/sku/.test(hint)) setNativeValue(input, planned.sku);
      else if (/price/.test(hint)) setNativeValue(input, planned.price);
      else if (/qty|quantity/.test(hint)) setNativeValue(input, String(planned.qty));
    }
    filled += 1;
  }

  await updateJob({
    stage: 'msku_done',
    statusText: `Filled ${filled}/${enabledRows.length} variation rows. Review, then save and close the grid.`,
  });

  const save = document.querySelector<HTMLElement>('#msku-saveAndCloseBtn');
  if (save && enabledRows.length > 0 && filled === enabledRows.length) {
    save.click();
  }
}

async function injectRelayedFiles(payload: unknown): Promise<void> {
  const files = (payload as { files?: Array<{ dataUrl: string; name?: string; type?: string }> })?.files;
  if (!Array.isArray(files) || files.length === 0) return;
  const input = document.querySelector<HTMLInputElement>('input[type="file"]');
  if (!input) return;
  const dt = new DataTransfer();
  for (const entry of files) {
    try {
      const blob = await (await fetch(entry.dataUrl)).blob();
      dt.items.add(new File([blob], entry.name || 'photo.jpg', { type: entry.type || blob.type || 'image/jpeg' }));
    } catch {
      // Skip a broken relayed file.
    }
  }
  try {
    input.files = dt.files;
    input.dispatchEvent(new Event('change', { bubbles: true }));
  } catch {
    // Ignore.
  }
}

async function main(): Promise<void> {
  if (role === 'other' || role === 'picupload') {
    // Relayed frames still listen for file payloads.
  }

  job = await getJob();
  if (!job) return;
  renderHud();

  chrome.runtime.onMessage.addListener((message: { type?: string; job?: ListingJob; payload?: unknown }) => {
    if (message?.type === 'job.progress' && message.job) {
      job = message.job;
      renderHud();
    }
    if (message?.type === 'job.frame' && role === 'picupload') {
      void injectRelayedFiles(message.payload);
    }
  });

  if (role === 'item') await runItemPage();
  if (role === 'sell-like') await runSellLikePage();
  if (role === 'lstng') await runLstngPage();
  if (role === 'msku') await runMskuFrame();
}

void main();
