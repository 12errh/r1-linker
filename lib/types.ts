export interface ModuleFlags {
  mediaDownloader: boolean;
  addressFiller: boolean;
  orderHelper: boolean;
  research: boolean;
  bundleDeal: boolean;
  earlyBird: boolean;
  ebayLister: boolean;
}

export interface AppConfig {
  schemaVersion: 1;
  bundleDealAutoRedirect: boolean;
  modules: ModuleFlags;
}

export type MediaCategory = 'main' | 'variant' | 'description' | 'video';

export interface MediaItem {
  url: string;
  category: MediaCategory;
  label?: string;
  isVideo?: boolean;
}

export interface DownloadItem extends MediaItem {
  index: number;
}

export interface ProductSnapshot {
  url: string;
  itemId: string;
  title: string;
  images: MediaItem[];
  attributes: Array<{ name: string; values: string[] }>;
  variants: Array<{
    skuId: string;
    label: string;
    image?: string;
    price?: number;
    stock?: number;
  }>;
  descriptionHtml: string;
}

export type ListingStage =
  | 'created'
  | 'awaiting_lstng'
  | 'filling'
  | 'awaiting_msku'
  | 'filling_msku'
  | 'msku_done'
  | 'done'
  | 'error'
  | 'cancelled';

export interface ListingJob {
  id: string;
  createdAt: number;
  expiresAt: number;
  tabId?: number;
  stage: ListingStage;
  referenceUrl: string;
  mode: 'single' | 'multi';
  title: string;
  overrideTitle?: boolean;
  quantity: number;
  price: string;
  currency: string;
  mainImages: string[];
  descriptionHtml: string;
  variations?: {
    attributes: Array<{ name: string; values: string[] }>;
    rows: Array<{
      enabled: boolean;
      sku: string;
      price: string;
      qty: number;
      image?: string;
      combo: Record<string, string>;
    }>;
  };
  statusText?: string;
  completed?: boolean;
  cancelled?: boolean;
  error?: string;
}

export interface LatestOrder {
  orderId: string;
  cost: string;
  currency?: string;
  at: number;
}

export interface EarlyBirdParams {
  keyword?: string;
  neededAmount?: number;
  currency?: string;
  country?: string;
  pageOffset?: number;
  forceRefresh?: boolean;
  excludeItemIds?: string[];
}

export interface EarlyBirdScanResult {
  candidates: EarlyBirdCandidate[];
  source: 'html' | 'api' | 'mixed' | 'none';
  notes: string[];
  scannedAt: number;
}

export interface EarlyBirdCandidate {
  itemId: string;
  title: string;
  imageUrl: string;
  price: number;
  currency: string;
  url: string;
  skuId?: string;
  originalPrice?: number;
  sold?: number;
  score?: number;
}

export type ApiResponse<T> =
  | { ok: true; data: T }
  | { ok: false; error: string; code?: string };

export interface PageInfo {
  supported: boolean;
  kind: 'aliexpress-item' | 'aliexpress-search' | 'aliexpress-checkout' | 'ebay' | 'other';
  itemId?: string;
  canonicalUrl?: string;
}
