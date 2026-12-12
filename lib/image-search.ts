export const PENDING_IMAGE_SEARCH_KEY = 'r1.pendingImageSearch';

export interface PendingImageSearch {
  dataUrl?: string;
  imageUrl: string;
  title?: string;
  at: number;
}

/** A pending image search is only meaningful for a short window after the click. */
export function isPendingImageSearchFresh(
  payload: PendingImageSearch | null | undefined,
  now = Date.now(),
  maxAgeMs = 10 * 60_000,
): payload is PendingImageSearch {
  return Boolean(payload && payload.at && now - payload.at <= maxAgeMs && (payload.dataUrl || payload.imageUrl));
}
