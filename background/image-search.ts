import { PENDING_IMAGE_SEARCH_KEY, type PendingImageSearch } from '../lib/image-search';

export { PENDING_IMAGE_SEARCH_KEY, type PendingImageSearch };

export async function triggerImageSearch(input: {
  imageUrl: string;
  dataUrl?: string;
  title?: string;
}): Promise<{ tabId: number }> {
  const payload: PendingImageSearch = {
    imageUrl: input.imageUrl,
    dataUrl: input.dataUrl,
    title: input.title,
    at: Date.now(),
  };

  await new Promise<void>((resolve, reject) => {
    chrome.storage.local.set({ [PENDING_IMAGE_SEARCH_KEY]: payload }, () => {
      const error = chrome.runtime.lastError;
      if (error) reject(new Error(error.message ?? 'Could not prepare the image search.'));
      else resolve();
    });
  });

  const tabId = await new Promise<number>((resolve, reject) => {
    chrome.tabs.create({ url: 'https://www.aliexpress.com/', active: true }, (tab) => {
      const error = chrome.runtime.lastError;
      if (error || !tab?.id) {
        reject(new Error(error?.message ?? 'Could not open AliExpress.'));
        return;
      }
      resolve(tab.id);
    });
  });

  return { tabId };
}

export async function readPendingImageSearch(): Promise<PendingImageSearch | null> {
  const payload = await new Promise<PendingImageSearch | undefined>((resolve) => {
    chrome.storage.local.get([PENDING_IMAGE_SEARCH_KEY], (items) => {
      void chrome.runtime.lastError;
      resolve(items[PENDING_IMAGE_SEARCH_KEY] as PendingImageSearch | undefined);
    });
  });
  if (!payload) return null;
  if (Date.now() - payload.at > 10 * 60_000) {
    await chrome.storage.local.remove(PENDING_IMAGE_SEARCH_KEY);
    return null;
  }
  return payload;
}

export async function clearPendingImageSearch(): Promise<void> {
  await chrome.storage.local.remove(PENDING_IMAGE_SEARCH_KEY);
}
