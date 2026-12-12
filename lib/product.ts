import { canonicalMediaUrl, isLikelyProductMediaUrl, isVideoUrl } from './media';
import { parsePrice } from './format';

export interface ProductAttribute {
  name: string;
  values: string[];
}

export interface ProductVariant {
  skuId: string;
  label: string;
  image?: string;
  price?: number;
  stock?: number;
}

export interface ExtractedProduct {
  title: string;
  price?: number;
  originalPrice?: number;
  currency: string;
  images: string[];
  attributes: ProductAttribute[];
  variants: ProductVariant[];
  specs: ProductAttribute[];
  descriptionHtml: string;
  descriptionUrl?: string;
}

export function emptyProduct(): ExtractedProduct {
  return {
    title: '',
    currency: '',
    images: [],
    attributes: [],
    variants: [],
    specs: [],
    descriptionHtml: '',
    descriptionUrl: '',
  };
}

const MAX_VISITS = 40_000;
const MAX_IMAGES = 80;

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null;
}

function text(value: unknown, depth = 0): string {
  if (typeof value === 'string') return value.trim();
  if (typeof value === 'number') return String(value);
  if (!isRecord(value) || depth > 3) return '';
  for (const key of ['text', 'name', 'title', 'displayName', 'value', 'formattedPrice']) {
    const found = text(value[key], depth + 1);
    if (found) return found;
  }
  return '';
}

function imageFrom(value: unknown): string {
  if (typeof value === 'string') {
    const trimmed = value.trim();
    if (!/^(https?:)?\/\//.test(trimmed)) return '';
    if (!isLikelyProductMediaUrl(trimmed)) return '';
    if (isVideoUrl(trimmed)) return '';
    return canonicalMediaUrl(trimmed.startsWith('//') ? `https:${trimmed}` : trimmed);
  }
  if (Array.isArray(value)) {
    for (const item of value) {
      const found = imageFrom(item);
      if (found) return found;
    }
  }
  if (!isRecord(value)) return '';
  for (const key of ['image', 'img', 'url', 'src', 'imageUrl', 'imgUrl', 'mainImage', 'bigImage']) {
    const found = imageFrom(value[key]);
    if (found) return found;
  }
  return '';
}

function parseNumber(value: unknown, depth = 0): number | undefined {
  if (typeof value === 'number') return Number.isFinite(value) && value > 0 ? value : undefined;
  if (typeof value === 'string') {
    const parsed = parsePrice(value);
    return parsed && parsed.value > 0 ? parsed.value : undefined;
  }
  if (!isRecord(value) || depth > 4) return undefined;
  for (const key of [
    'value',
    'amount',
    'salePrice',
    'minPrice',
    'price',
    'formattedPrice',
    'formatedActivityPrice',
    'formatedPrice',
  ]) {
    const found = parseNumber(value[key], depth + 1);
    if (found !== undefined) return found;
  }
  return undefined;
}

function currencyFrom(raw: unknown): string {
  if (typeof raw !== 'string') return '';
  if (/A\$|AUD/i.test(raw)) return 'AUD';
  if (/C\$|CAD/i.test(raw)) return 'CAD';
  if (/£|GBP/i.test(raw)) return 'GBP';
  if (/€|EUR/i.test(raw)) return 'EUR';
  if (/¥|CNY|RMB/i.test(raw)) return 'CNY';
  if (/US\$|USD|\$/i.test(raw)) return 'USD';
  return '';
}

function formatLabel(value: unknown): string {
  const obj = isRecord(value) ? value : {};
  return (
    text(obj.propertyValueDisplayName) ||
    text(obj.displayName) ||
    text(obj.name) ||
    text(obj.propertyValueName) ||
    text(obj.value) ||
    text(obj)
  )
    .replace(/^[^:]{1,30}:/, '')
    .trim();
}

function sanitizeHtml(value: string): string {
  return value
    .replace(/<(script|style|iframe|object|embed)\b[\s\S]*?<\/\1>/gi, '')
    .replace(/\son[a-z]+\s*=\s*("[^"]*"|'[^']*'|[^\s>]+)/gi, '')
    .replace(/javascript:/gi, '');
}

const NON_MAIN_IMAGE_HINT =
  /recommend|more.?to.?love|review|feedback|evaluation|sku|variant|desc|detail|seller|shop|store|avatar|coupon|qa|crosslink|bundle/i;

function isMainImageHint(hint: string): boolean {
  if (hint && NON_MAIN_IMAGE_HINT.test(hint)) return false;
  return hint === '' || /gallery|main|header|image|product|media|pdp|item|data/i.test(hint);
}

interface RawAttribute {
  propId: string;
  name: string;
  values: Map<string, { label: string; image: string }>;
}

export class ProductExtractor {
  private readonly product: ExtractedProduct = emptyProduct();
  private readonly seen = new Set<unknown>();
  private readonly imageSeen = new Set<string>();
  private visits = 0;
  private readonly rawAttributes = new Map<string, RawAttribute>();
  private readonly valueLookup = new Map<string, { name: string; label: string; image: string }>();
  private readonly skus = new Map<string, { skuId: string; pairs: string[]; price?: number; stock?: number; image?: string }>();
  private readonly specs = new Map<string, Set<string>>();
  private descriptionUrl = '';

  ingest(value: unknown, hint = ''): this {
    this.walk(value, hint, 0);
    return this;
  }

  private addImage(raw: unknown): void {
    const url = imageFrom(raw);
    if (!url) return;
    const key = url.toLowerCase().replace(/^https?:\/\//, '');
    if (this.imageSeen.has(key) || this.product.images.length >= MAX_IMAGES) return;
    this.imageSeen.add(key);
    this.product.images.push(url);
  }

  private ensureAttribute(propId: string, name: string): RawAttribute | null {
    const cleanName = name.replace(/\s+/g, ' ').trim().slice(0, 60);
    if (!cleanName) return null;
    const key = propId || cleanName.toLowerCase();
    const existing = this.rawAttributes.get(key);
    if (existing) return existing;
    const attr: RawAttribute = { propId, name: cleanName, values: new Map() };
    this.rawAttributes.set(key, attr);
    return attr;
  }

  private ingestSkuProperties(list: unknown): void {
    if (!Array.isArray(list)) return;
    for (const item of list) {
      if (!isRecord(item)) continue;
      const propId = String(item.propId ?? item.propertyId ?? item.id ?? '');
      const name = text(item.propName) || text(item.name) || text(item.propertyName);
      const attr = this.ensureAttribute(propId, name);
      if (!attr) continue;

      const rawValues = Array.isArray(item.propertyValueDefinitionList)
        ? item.propertyValueDefinitionList
        : Array.isArray(item.skuPropertyValues)
          ? item.skuPropertyValues
          : Array.isArray(item.values)
            ? item.values
            : [];
      for (const rawValue of rawValues) {
        if (!isRecord(rawValue)) continue;
        const valueId = String(rawValue.propertyValueId ?? rawValue.valueId ?? rawValue.id ?? '');
        const label = formatLabel(rawValue);
        if (!label) continue;
        const image = imageFrom(
          rawValue.skuPropertyImagePath ??
            rawValue.skuPropertyImage ??
            rawValue.image ??
            rawValue.imageUrl,
        );
        if (!attr.values.has(valueId || label)) {
          attr.values.set(valueId || label, { label, image });
        }
        if (valueId) {
          this.valueLookup.set(`${propId}:${valueId}`, { name: attr.name, label, image });
          this.valueLookup.set(valueId, { name: attr.name, label, image });
        }
      }
    }
  }

  private ingestSkuNode(item: unknown): void {
    if (!isRecord(item)) return;
    const skuVal = isRecord(item.skuVal) ? item.skuVal : {};
    const skuId = String(item.skuIdStr ?? item.skuId ?? skuVal.skuId ?? '');
    const pairText = String(item.skuAttr ?? skuVal.skuAttr ?? '');
    const pairs = [...pairText.matchAll(/(-?\d+):(-?\d+)/g)].map((match) => `${match[1]}:${match[2]}`);
    if (skuId === '' && pairs.length === 0) return;

    const price =
      parseNumber(skuVal.salePrice) ??
      parseNumber(skuVal.skuActivityAmount) ??
      parseNumber(skuVal.skuAmount) ??
      parseNumber(skuVal.actSkuMultiCurrencyDisplayPrice) ??
      parseNumber(item.price) ??
      parseNumber(item.skuPrice);

    const stockRaw =
      skuVal.availQuantity ?? skuVal.inventory ?? item.availQuantity ?? item.inventory ?? undefined;
    const stock =
      stockRaw !== undefined && stockRaw !== null && Number.isFinite(Number(stockRaw))
        ? Number(stockRaw)
        : undefined;

    const image = imageFrom(skuVal.skuPropertyImagePath ?? skuVal.image ?? item.image);

    const key = skuId || pairs.join('|');
    const existing = this.skus.get(key);
    if (existing) {
      if (existing.pairs.length === 0) existing.pairs = pairs;
      if (!existing.price && price) existing.price = price;
      if (existing.stock === undefined && stock !== undefined) existing.stock = stock;
      if (!existing.image && image) existing.image = image;
    } else {
      this.skus.set(key, { skuId: key, pairs, price, stock, image });
    }
  }

  private addSpec(name: unknown, value: unknown): void {
    const cleanName = String(name ?? '').replace(/\s+/g, ' ').trim().slice(0, 60);
    const cleanValue = String(value ?? '').replace(/\s+/g, ' ').trim().slice(0, 240);
    if (!cleanName || !cleanValue) return;
    const bucket = this.specs.get(cleanName) ?? new Set<string>();
    bucket.add(cleanValue);
    this.specs.set(cleanName, bucket);
  }

  private walk(node: unknown, hint: string, depth: number): void {
    if (node === null || node === undefined || depth > 18) return;
    if (typeof node === 'string') {
      if (node.length > 20 && (node.trim().startsWith('{') || node.trim().startsWith('['))) {
        if (/skuProperties|skuPriceList|skuPaths|showedProps|detailDesc|imageList/i.test(node)) {
          try {
            this.walk(JSON.parse(node), hint, depth + 1);
          } catch {
            // Stringified payload with JS syntax; skip.
          }
        }
      }
      return;
    }
    if (typeof node !== 'object') return;
    if (this.seen.has(node)) return;
    this.visits += 1;
    if (this.visits > MAX_VISITS) return;
    this.seen.add(node);

    if (Array.isArray(node)) {
      for (const item of node) this.walk(item, hint, depth + 1);
      return;
    }

    const obj = node as Record<string, unknown>;

    if (!this.product.title) {
      const candidate =
        (typeof obj.subject === 'string' && obj.subject) ||
        (typeof obj.productTitle === 'string' && obj.productTitle) ||
        (isRecord(obj.PRODUCT_TITLE) && text(obj.PRODUCT_TITLE.text)) ||
        (isRecord(obj.metaDataComponent) && text(obj.metaDataComponent.title)) ||
        '';
      if (candidate.trim().length > 3) this.product.title = candidate.trim();
    }

    if (!this.product.price) {
      const candidates = [
        obj.targetSkuPriceInfo,
        obj.formatedActivityPrice,
        obj.formatedPrice,
        obj.salePriceString,
        obj.skuDisplayPrice,
        obj.actSkuDisplayPrice,
        obj.actSkuMultiCurrencyDisplayPrice,
        obj.skuActivityAmount,
        obj.skuAmount,
        obj.minActivityAmount,
        obj.minAmount,
        obj.discountPrice,
      ];
      for (const candidate of candidates) {
        const parsed = parseNumber(candidate);
        if (parsed !== undefined) {
          this.product.price = parsed;
          const raw = text(candidate);
          const currency = currencyFrom(raw) || (isRecord(candidate) && currencyFrom(text(candidate.currency)));
          if (currency) this.product.currency = currency;
          break;
        }
      }
    }

    if (!this.product.originalPrice) {
      const original = parseNumber(obj.origPrice) ?? parseNumber(obj.originalPrice) ?? parseNumber(obj.listPrice);
      if (original !== undefined && (!this.product.price || original >= this.product.price)) {
        this.product.originalPrice = original;
      }
    }

    if (typeof obj.priceLocalConfig === 'string' && obj.priceLocalConfig.trim().startsWith('{')) {
      try {
        const config = JSON.parse(obj.priceLocalConfig);
        const symbol =
          config?.single?.currencySymbol ??
          config?.from?.currencySymbol ??
          config?.currencySymbol ??
          '';
        const currency = currencyFrom(String(symbol));
        if (currency) this.product.currency = currency;
      } catch {
        // Ignore malformed currency config.
      }
    }

    if (Array.isArray(obj.skuProperties)) this.ingestSkuProperties(obj.skuProperties);
    if (Array.isArray(obj.productSKUPropertyList)) this.ingestSkuProperties(obj.productSKUPropertyList);
    if (Array.isArray(obj.skuProps)) this.ingestSkuProperties(obj.skuProps);

    if (Array.isArray(obj.skuPaths)) for (const item of obj.skuPaths) this.ingestSkuNode(item);
    if (Array.isArray(obj.skuPriceList)) for (const item of obj.skuPriceList) this.ingestSkuNode(item);
    if (Array.isArray(obj.skuInfos)) for (const item of obj.skuInfos) this.ingestSkuNode(item);

    if (Array.isArray(obj.showedProps)) {
      for (const prop of obj.showedProps) {
        if (!isRecord(prop)) continue;
        this.addSpec(prop.attrName ?? prop.name, prop.attrValue ?? prop.value);
      }
    }
    if (Array.isArray(obj.props) && /prop|spec|feature|detail/i.test(hint)) {
      for (const prop of obj.props) {
        if (!isRecord(prop)) continue;
        this.addSpec(prop.attrName ?? prop.name, prop.attrValue ?? prop.value);
      }
    }

    for (const key of ['detailDesc', 'descriptionHtml', 'moduleDesc', 'descHtml']) {
      const value = obj[key];
      if (typeof value === 'string' && /<[a-z][\s\S]*>/i.test(value) && value.length > 30) {
        this.product.descriptionHtml = sanitizeHtml(value);
      }
    }
    const descriptionUrl = obj.pcDescUrl ?? obj.descriptionUrl ?? obj.detailDescUrl ?? obj.descUrl;
    if (typeof descriptionUrl === 'string' && /alicdn\.com|aliexpress/i.test(descriptionUrl)) {
      // The description URL is an HTML document, not an image. Media extraction
      // reads its <img> tags when the document is available.
      this.descriptionUrl = descriptionUrl;
    }

    if (isMainImageHint(hint)) {
      for (const key of ['imageList', 'images', 'gallery', 'productMainImage', 'mainImage', 'bigImage']) {
        if (key in obj) {
          const value = obj[key];
          if (typeof value === 'string') this.addImage(value);
          else if (Array.isArray(value)) {
            for (const item of value) {
              if (typeof item === 'string') this.addImage(item);
              else if (isRecord(item)) {
                this.addImage(item.img ?? item.url ?? item.src ?? item.image ?? item.mainImage);
              }
            }
          } else if (isRecord(value)) {
            this.addImage(value);
          }
        }
      }

      const ownImage = imageFrom(obj.imageUrl ?? obj.imgUrl ?? obj.productImage);
      if (ownImage) this.addImage(ownImage);
    }

    for (const [key, value] of Object.entries(obj)) {
      if (value && typeof value === 'object') {
        this.walk(value, hint ? `${hint}.${key}` : key, depth + 1);
      }
    }
  }

  result(): ExtractedProduct {
    const attributes: ProductAttribute[] = [];
    for (const attr of this.rawAttributes.values()) {
      const labels = [...new Set([...attr.values.values()].map((entry) => entry.label).filter(Boolean))];
      if (labels.length > 0) attributes.push({ name: attr.name, values: labels });
    }

    const variants: ProductVariant[] = [];
    for (const sku of this.skus.values()) {
      const resolved = sku.pairs
        .map((pair) => this.valueLookup.get(pair) ?? this.valueLookup.get(pair.split(':')[1] ?? ''))
        .filter((entry): entry is { name: string; label: string; image: string } => Boolean(entry));
      const label = resolved.map((entry) => entry.label).join(' / ');
      variants.push({
        skuId: sku.skuId,
        label,
        image: sku.image || resolved.find((entry) => entry.image)?.image,
        price: sku.price,
        stock: sku.stock,
      });
    }

    const specs: ProductAttribute[] = [...this.specs.entries()]
      .map(([name, values]) => ({ name, values: [...values] }))
      .slice(0, 40);

    if (!this.product.currency) {
      this.product.currency = currencyFrom(this.product.title) || '';
    }

    return {
      ...this.product,
      images: [...this.product.images],
      attributes,
      variants,
      specs,
      descriptionHtml: sanitizeHtml(this.product.descriptionHtml),
      descriptionUrl: this.descriptionUrl,
    };
  }
}

/** Pull a product out of any number of decoded AliExpress payloads. */
export function extractProductFromPayloads(payloads: unknown[]): ExtractedProduct {
  const extractor = new ProductExtractor();
  for (const payload of payloads) extractor.ingest(payload);
  return extractor.result();
}

/** Fill gaps in structured payload data with values that were visible in the DOM. */
export function mergeProductData(
  base: ExtractedProduct,
  fallback: Partial<ExtractedProduct>,
): ExtractedProduct {
  const images = [...base.images];
  const seen = new Set(images.map((url) => url.toLowerCase().replace(/^https?:\/\//, '')));
  for (const url of fallback.images ?? []) {
    const key = url.toLowerCase().replace(/^https?:\/\//, '');
    if (!seen.has(key)) {
      seen.add(key);
      images.push(url);
    }
  }

  const attributes = base.attributes.length > 0 ? base.attributes : (fallback.attributes ?? []);
  const specs =
    base.specs.length > 0
      ? base.specs
      : (fallback.specs ?? []).filter(
          (spec) => !attributes.some((attribute) => attribute.name.toLowerCase() === spec.name.toLowerCase()),
        );

  return {
    title: base.title || fallback.title || '',
    price: base.price ?? fallback.price,
    originalPrice: base.originalPrice ?? fallback.originalPrice,
    currency: base.currency || fallback.currency || 'USD',
    images,
    attributes,
    variants: base.variants.length > 0 ? base.variants : (fallback.variants ?? []),
    specs,
    descriptionHtml: base.descriptionHtml || fallback.descriptionHtml || '',
    descriptionUrl: base.descriptionUrl || fallback.descriptionUrl,
  };
}

/**
 * Split the visible specification list so single-value entries are not sent to
 * eBay as variation axes. Warehouse attributes are intentionally excluded from
 * variation candidates by the variation planner.
 */
export function variationAttributes(product: ExtractedProduct): ProductAttribute[] {
  return product.attributes.filter((attribute) => attribute.values.length > 1);
}
