import type { ListingJob } from '../lib/types';
import { parseEbayItemUrl } from '../lib/urls';

const JOB_KEY = 'r1.listingJob';
const JOB_TTL_MS = 30 * 60_000;

function getStoredJob(): Promise<ListingJob | undefined> {
  return new Promise((resolve) => {
    chrome.storage.local.get([JOB_KEY], (items) => {
      void chrome.runtime.lastError;
      const job = items[JOB_KEY] as ListingJob | undefined;
      resolve(job);
    });
  });
}

function setStoredJob(job: ListingJob | null): Promise<void> {
  return new Promise((resolve, reject) => {
    const callback = () => {
      const error = chrome.runtime.lastError;
      if (error) reject(new Error(error.message ?? 'Could not save the listing job.'));
      else resolve();
    };
    if (job) chrome.storage.local.set({ [JOB_KEY]: job }, callback);
    else chrome.storage.local.remove([JOB_KEY], callback);
  });
}

function isExpired(job: ListingJob, now = Date.now()): boolean {
  return !job.expiresAt || job.expiresAt <= now;
}

export function isJobActive(job: ListingJob | undefined, tabId?: number, now = Date.now()): boolean {
  if (!job) return false;
  if (job.cancelled || job.completed) return false;
  if (job.stage === 'cancelled' || job.stage === 'done' || job.stage === 'error') return false;
  if (isExpired(job, now)) return false;
  if (typeof tabId === 'number' && job.tabId !== tabId) return false;
  return true;
}

export async function startListingJob(
  job: ListingJob,
): Promise<{ tabId: number; jobId: string }> {
  if (!parseEbayItemUrl(job.referenceUrl)) {
    throw new Error('Paste a full eBay item listing URL (https://www.ebay.com/itm/…).');
  }

  const prepared: ListingJob = {
    ...job,
    stage: 'created',
    createdAt: Date.now(),
    expiresAt: Date.now() + JOB_TTL_MS,
    cancelled: false,
    completed: false,
  };
  await setStoredJob(prepared);

  const tabId = await new Promise<number>((resolve, reject) => {
    chrome.tabs.create({ url: prepared.referenceUrl, active: true }, (tab) => {
      const error = chrome.runtime.lastError;
      if (error || !tab?.id) {
        reject(new Error(error?.message ?? 'Could not open the eBay listing tab.'));
        return;
      }
      resolve(tab.id);
    });
  }).catch(async (error: unknown) => {
    await setStoredJob(null);
    throw error;
  });

  const withTab = { ...prepared, tabId };
  await setStoredJob(withTab);
  return { tabId, jobId: prepared.id };
}

export async function getMyListingJob(tabId: number): Promise<{ active: boolean; job?: ListingJob }> {
  const job = await getStoredJob();
  if (!job) return { active: false };
  if (job.tabId !== tabId) return { active: false };
  if (isExpired(job)) {
    await setStoredJob({ ...job, cancelled: true, stage: 'cancelled' });
    return { active: false };
  }
  return { active: isJobActive(job, tabId), job };
}

export async function updateListingJob(
  jobId: string,
  patch: Partial<ListingJob>,
  senderTabId?: number,
): Promise<ListingJob> {
  const job = await getStoredJob();
  if (!job || job.id !== jobId) throw new Error('The listing job no longer exists.');
  if (typeof job.tabId === 'number' && typeof senderTabId === 'number' && job.tabId !== senderTabId) {
    throw new Error('This listing job belongs to another tab.');
  }

  const next: ListingJob = {
    ...job,
    ...patch,
    id: job.id,
    tabId: job.tabId,
    createdAt: job.createdAt,
    expiresAt: job.expiresAt ?? Date.now() + JOB_TTL_MS,
  };
  await setStoredJob(next);

  if (typeof next.tabId === 'number') {
    try {
      chrome.tabs.sendMessage(next.tabId, { type: 'job.progress', job: next }, () => {
        void chrome.runtime.lastError;
      });
    } catch {
      // The tab may have closed; the job still updates in storage.
    }
  }
  return next;
}

export async function relayToTabFrames(
  tabId: number,
  payload: unknown,
  targetWindowName: string,
): Promise<void> {
  await new Promise<void>((resolve) => {
    try {
      chrome.tabs.sendMessage(
        tabId,
        { type: 'job.frame', payload, targetWindowName },
        () => {
          void chrome.runtime.lastError;
          resolve();
        },
      );
    } catch {
      resolve();
    }
  });
}

export async function clearListingJob(): Promise<void> {
  await setStoredJob(null);
}
