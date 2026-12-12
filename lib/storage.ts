import { CONFIG_KEY, mergeConfig, normalizeConfig } from './config';
import type { AppConfig } from './types';

function getLocal<T>(key: string): Promise<T | undefined> {
  return new Promise((resolve) => {
    chrome.storage.local.get([key], (items) => {
      void chrome.runtime.lastError;
      resolve(items[key] as T | undefined);
    });
  });
}

function setLocal(items: Record<string, unknown>): Promise<void> {
  return new Promise((resolve, reject) => {
    chrome.storage.local.set(items, () => {
      const err = chrome.runtime.lastError;
      if (err) reject(new Error(err.message));
      else resolve();
    });
  });
}

export async function getConfig(): Promise<AppConfig> {
  const stored = await getLocal<Partial<AppConfig>>(CONFIG_KEY);
  return normalizeConfig(stored);
}

export async function saveConfig(patch: Partial<AppConfig>): Promise<AppConfig> {
  const current = await getConfig();
  const next = mergeConfig(current, patch);
  await setLocal({ [CONFIG_KEY]: next });
  return next;
}
