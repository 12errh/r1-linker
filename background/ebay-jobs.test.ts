import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { ListingJob } from '../lib/types';
import {
  clearListingJob,
  getMyListingJob,
  isJobActive,
  startListingJob,
  updateListingJob,
} from './ebay-jobs';

const store: Record<string, unknown> = {};
const sent: Array<{ tabId: number; message: unknown }> = [];
let createdTabId = 42;

beforeEach(() => {
  for (const key of Object.keys(store)) delete store[key];
  sent.length = 0;
  createdTabId = 42;
  (globalThis as { chrome?: unknown }).chrome = {
    runtime: { lastError: undefined },
    storage: {
      local: {
        get: (keys: string[], callback: (items: Record<string, unknown>) => void) => {
          const out: Record<string, unknown> = {};
          for (const key of keys) if (key in store) out[key] = store[key];
          callback(out);
        },
        set: (items: Record<string, unknown>, callback: () => void) => {
          Object.assign(store, items);
          callback();
        },
        remove: (keys: string[], callback: () => void) => {
          for (const key of keys) delete store[key];
          callback();
        },
      },
    },
    tabs: {
      create: (_options: unknown, callback: (tab: { id: number }) => void) => callback({ id: createdTabId }),
      sendMessage: (tabId: number, message: unknown) => {
        sent.push({ tabId, message });
      },
    },
  };
});

function makeJob(overrides: Partial<ListingJob> = {}): ListingJob {
  return {
    id: 'job-1',
    createdAt: Date.now(),
    expiresAt: Date.now() + 60_000,
    stage: 'created',
    referenceUrl: 'https://www.ebay.com/itm/123456789012',
    mode: 'single',
    title: 'Test title',
    quantity: 1,
    price: '9.99',
    currency: 'USD',
    mainImages: [],
    descriptionHtml: '<p>x</p>',
    ...overrides,
  };
}

describe('isJobActive', () => {
  const now = 1_000_000;
  const base = makeJob({ expiresAt: now + 1000, tabId: 7 });

  it('requires a live, unexpired job on the right tab', () => {
    expect(isJobActive(base, 7, now)).toBe(true);
    expect(isJobActive(base, 8, now)).toBe(false);
    expect(isJobActive({ ...base, cancelled: true }, 7, now)).toBe(false);
    expect(isJobActive({ ...base, stage: 'done' }, 7, now)).toBe(false);
    expect(isJobActive({ ...base, expiresAt: now }, 7, now)).toBe(false);
    expect(isJobActive(undefined, 7, now)).toBe(false);
  });
});

describe('listing job broker', () => {
  it('rejects non-eBay reference URLs', async () => {
    await expect(startListingJob(makeJob({ referenceUrl: 'https://example.com/itm/1' }))).rejects.toThrow(
      /eBay item listing URL/i,
    );
  });

  it('opens the reference listing and binds the job to that tab', async () => {
    const result = await startListingJob(makeJob());
    expect(result).toEqual({ tabId: 42, jobId: 'job-1' });
    expect(store['r1.listingJob']).toMatchObject({ tabId: 42, stage: 'created', cancelled: false });
    const mine = await getMyListingJob(42);
    expect(mine.active).toBe(true);
    expect((await getMyListingJob(7)).active).toBe(false);
  });

  it('updates only from the owning tab and notifies it', async () => {
    await startListingJob(makeJob());
    await expect(updateListingJob('job-1', { stage: 'filling' }, 7)).rejects.toThrow(/another tab/i);
    const next = await updateListingJob('job-1', { stage: 'filling', statusText: 'Filling' }, 42);
    expect(next.stage).toBe('filling');
    expect(sent[0]?.tabId).toBe(42);
    expect(sent[0]?.message).toMatchObject({ type: 'job.progress' });
    await expect(updateListingJob('missing', {}, 42)).rejects.toThrow(/no longer exists/i);
  });

  it('expires and cancels stale jobs when read', async () => {
    const job = makeJob({ expiresAt: Date.now() - 1 });
    await new Promise<void>((resolve) => {
      chrome.storage.local.set({ 'r1.listingJob': { ...job, tabId: 42 } }, () => resolve());
    });
    const mine = await getMyListingJob(42);
    expect(mine.active).toBe(false);
    expect(store['r1.listingJob']).toMatchObject({ stage: 'cancelled', cancelled: true });
  });

  it('clears the stored job', async () => {
    await startListingJob(makeJob());
    await clearListingJob();
    expect(store['r1.listingJob']).toBeUndefined();
    expect((await getMyListingJob(42)).active).toBe(false);
  });

  it('ignores a tab that fails to open', async () => {
    createdTabId = 0;
    await expect(startListingJob(makeJob())).rejects.toThrow(/Could not open/i);
    expect(store['r1.listingJob']).toBeUndefined();
  });
});
