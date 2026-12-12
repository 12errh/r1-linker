import type { ApiResponse } from '../lib/types';
import type { Msg } from '../lib/messages';
import { CONFIG_KEY, normalizeConfig } from '../lib/config';
import { getConfig, saveConfig } from '../lib/storage';
import { downloadMediaBatch, openDownloadsFolder } from './media-download';
import { fetchImageBase64 } from './image';
import { triggerImageSearch } from './image-search';
import {
  getMyListingJob,
  relayToTabFrames,
  startListingJob,
  updateListingJob,
} from './ebay-jobs';
import { scanEarlyBird } from './earlybird';

const MENU_ID = 'r1-image-search';

function ok<T>(data: T): ApiResponse<T> {
  return { ok: true, data };
}

function fail(error: unknown): ApiResponse<never> {
  const message =
    error instanceof Error ? error.message : typeof error === 'string' ? error : 'Something went wrong.';
  return { ok: false, error: message };
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null;
}

function isMessage(value: unknown): value is Msg {
  return isRecord(value) && typeof value.type === 'string';
}

async function handleMessage(message: Msg, sender: chrome.runtime.MessageSender): Promise<ApiResponse<unknown>> {
  switch (message.type) {
    case 'config.get':
      return ok(await getConfig());

    case 'config.save':
      return ok(await saveConfig(message.patch ?? {}));

    case 'image.base64':
      return ok(await fetchImageBase64(message.url));

    case 'media.download':
      return ok(await downloadMediaBatch(message.items ?? [], message.folder));

    case 'downloads.open':
      await openDownloadsFolder();
      return ok(null);

    case 'imageSearch.trigger':
      return ok(
        await triggerImageSearch({
          imageUrl: message.imageUrl,
          dataUrl: message.dataUrl,
          title: message.title,
        }),
      );

    case 'job.start':
      return ok(await startListingJob(message.job));

    case 'job.get': {
      const tabId = sender.tab?.id;
      if (typeof tabId !== 'number') return fail(new Error('Open this from an eBay tab.'));
      return ok(await getMyListingJob(tabId));
    }

    case 'job.update': {
      const tabId = sender.tab?.id;
      return ok(await updateListingJob(message.jobId, message.patch ?? {}, tabId));
    }

    case 'job.relay': {
      const tabId = sender.tab?.id;
      if (typeof tabId !== 'number') return fail(new Error('No active eBay tab.'));
      if (!message.targetWindowName) return fail(new Error('A target frame name is required.'));
      await relayToTabFrames(tabId, message.payload, message.targetWindowName);
      return ok(null);
    }

    case 'earlybird.scan':
      return ok(
        await scanEarlyBird({
          keyword: message.params?.keyword,
          neededAmount: message.params?.neededAmount,
          currency: message.params?.currency,
          country: message.params?.country,
          pageOffset: message.params?.pageOffset,
          forceRefresh: message.params?.forceRefresh,
          excludeItemIds: message.params?.excludeItemIds,
        }),
      );

    case 'ui.openSettings':
      await chrome.runtime.openOptionsPage();
      return ok(null);

    default:
      return fail(new Error('Unknown message type.'));
  }
}

async function ensureDefaults(): Promise<void> {
  const stored = await new Promise<Record<string, unknown>>((resolve) => {
    chrome.storage.local.get([CONFIG_KEY], (items) => {
      void chrome.runtime.lastError;
      resolve(items);
    });
  });
  if (!stored[CONFIG_KEY]) {
    await new Promise<void>((resolve) => {
      chrome.storage.local.set({ [CONFIG_KEY]: normalizeConfig(undefined) }, () => {
        void chrome.runtime.lastError;
        resolve();
      });
    });
  }
}

function setupInstall(): void {
  chrome.runtime.onInstalled.addListener((details) => {
    void ensureDefaults();
    chrome.contextMenus.removeAll(() => {
      chrome.contextMenus.create({
        id: MENU_ID,
        title: 'Search AliExpress by this image',
        contexts: ['image'],
      });
    });
    if (details.reason === 'install') {
      void chrome.tabs.create({ url: chrome.runtime.getURL('/onboarding.html') });
    }
  });
}

function setupContextMenu(): void {
  chrome.contextMenus.onClicked.addListener((info) => {
    if (info.menuItemId !== MENU_ID) return;
    const imageUrl = info.srcUrl;
    if (!imageUrl) return;
    void (async () => {
      let dataUrl: string | undefined;
      try {
        dataUrl = (await fetchImageBase64(imageUrl)).dataUrl;
      } catch {
        // The AliExpress page can still fall back to a paste prompt.
      }
      try {
        await triggerImageSearch({ imageUrl, dataUrl, title: info.pageUrl ?? 'Image search' });
      } catch (error) {
        console.warn('[R1] image search failed', error);
      }
    })();
  });
}

chrome.runtime.onMessage.addListener((message: unknown, sender, sendResponse) => {
  if (!isMessage(message)) {
    sendResponse(fail(new Error('Malformed message.')));
    return false;
  }
  handleMessage(message, sender)
    .then(sendResponse)
    .catch((error: unknown) => sendResponse(fail(error)));
  return true;
});

setupInstall();
setupContextMenu();

console.info('[R1 Linker] background ready');
