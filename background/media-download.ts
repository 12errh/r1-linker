import type { DownloadItem, MediaCategory } from '../lib/types';
import { extFromUrl, isVideoUrl } from '../lib/media';
import { sanitizeSegment } from '../lib/urls';
import { sleep } from '../lib/dom';

const PREFIX: Record<MediaCategory, string> = {
  main: 'Main',
  variant: 'Variant',
  description: 'Desc',
  video: 'Video',
};

const ROOT_FOLDER = 'R1 Linker';

export function buildDownloadFilename(item: DownloadItem, folderName: string): string {
  const prefix = PREFIX[item.category] ?? 'Media';
  const index = Number.isFinite(item.index) && item.index > 0 ? item.index : 1;
  const padded = String(index).padStart(2, '0');
  const label = item.label ? `_${sanitizeSegment(item.label, 28)}` : '';
  const isVideo = item.isVideo ?? isVideoUrl(item.url);
  const ext = extFromUrl(item.url, isVideo);
  return `${ROOT_FOLDER}/${sanitizeSegment(folderName, 60)}/${prefix}_${padded}${label}.${ext}`;
}

export interface DownloadResult {
  started: number;
  failed: number;
  folder: string;
  errors: string[];
}

function downloadOne(url: string, filename: string): Promise<void> {
  return new Promise((resolve, reject) => {
    try {
      chrome.downloads.download(
        {
          url,
          filename,
          conflictAction: 'uniquify',
          saveAs: false,
        },
        (downloadId) => {
          const error = chrome.runtime.lastError;
          if (error) reject(new Error(error.message ?? 'Download failed.'));
          else if (downloadId === undefined) reject(new Error('Chrome refused the download.'));
          else resolve();
        },
      );
    } catch (error) {
      reject(error instanceof Error ? error : new Error(String(error)));
    }
  });
}

export async function downloadMediaBatch(
  items: DownloadItem[],
  folderName: string,
): Promise<DownloadResult> {
  const folder = sanitizeSegment(folderName, 60);
  const errors: string[] = [];
  let started = 0;
  let failed = 0;

  for (const item of items.slice(0, 120)) {
    if (!/^https?:\/\//i.test(item.url)) {
      failed += 1;
      errors.push('Skipped a non-http media URL.');
      continue;
    }
    const filename = buildDownloadFilename(item, folder);
    try {
      await downloadOne(item.url, filename);
      started += 1;
    } catch (error) {
      failed += 1;
      if (errors.length < 6) {
        errors.push(error instanceof Error ? error.message : 'Download failed.');
      }
    }
    await sleep(80);
  }

  return { started, failed, folder, errors };
}

export async function openDownloadsFolder(): Promise<void> {
  try {
    chrome.downloads.showDefaultFolder();
  } catch {
    // Not available on every platform.
  }
}
