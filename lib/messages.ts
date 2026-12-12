import type {
  AppConfig,
  DownloadItem,
  EarlyBirdParams,
  EarlyBirdScanResult,
  ListingJob,
  ApiResponse,
} from './types';

export type Msg =
  | { type: 'config.get' }
  | { type: 'config.save'; patch: Partial<AppConfig> }
  | { type: 'image.base64'; url: string }
  | { type: 'media.download'; items: DownloadItem[]; folder: string }
  | { type: 'downloads.open' }
  | { type: 'imageSearch.trigger'; imageUrl: string; dataUrl?: string; title?: string }
  | { type: 'job.start'; job: ListingJob }
  | { type: 'job.get' }
  | { type: 'job.update'; jobId: string; patch: Partial<ListingJob> }
  | { type: 'job.relay'; payload: unknown; targetWindowName: string }
  | { type: 'earlybird.scan'; params: EarlyBirdParams }
  | { type: 'ui.openSettings' };

export type BackgroundMsg =
  | { type: 'job.progress'; job: ListingJob }
  | { type: 'job.frame'; payload: unknown; targetWindowName: string };

export type BackgroundResponseMap = {
  'config.get': AppConfig;
  'config.save': AppConfig;
  'image.base64': { dataUrl: string; mimeType: string };
  'media.download': { started: number; failed: number; folder: string };
  'downloads.open': null;
  'imageSearch.trigger': { tabId: number };
  'job.start': { tabId: number; jobId: string };
  'job.get': { active: boolean; job?: ListingJob };
  'job.update': { job: ListingJob };
  'job.relay': unknown;
  'earlybird.scan': EarlyBirdScanResult;
  'ui.openSettings': null;
};

export type MsgType = Msg['type'];

export function sendMessage<T = unknown>(msg: Msg): Promise<ApiResponse<T>> {
  return new Promise((resolve) => {
    try {
      chrome.runtime.sendMessage(msg, (response: ApiResponse<T> | undefined) => {
        const err = chrome.runtime.lastError;
        if (err) {
          resolve({ ok: false, error: err.message ?? 'Extension messaging failed.' });
          return;
        }
        if (response === undefined) {
          resolve({ ok: false, error: 'The background worker did not respond.' });
          return;
        }
        resolve(response);
      });
    } catch (error) {
      resolve({ ok: false, error: error instanceof Error ? error.message : String(error) });
    }
  });
}

export async function sendOrThrow<T = unknown>(msg: Msg): Promise<T> {
  const response = await sendMessage<T>(msg);
  if (!response.ok) throw new Error(response.error);
  return response.data;
}
