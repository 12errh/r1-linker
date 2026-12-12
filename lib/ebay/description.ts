import { escapeHtml, absolutizeHtml, sanitizeDescriptionHtml, stripTags } from '../html';

export interface DescriptionAttribute {
  name: string;
  values: string[];
}

export interface DescriptionInput {
  title: string;
  productUrl: string;
  descriptionHtml?: string;
  attributes?: DescriptionAttribute[];
  images?: string[];
  note?: string;
}

const INLINE = 'font-family:-apple-system,BlinkMacSystemFont,\'Segoe UI\',Arial,sans-serif;';
const WRAPPER = `${INLINE}max-width:100%;margin:0;padding:0;color:#1d1d1f;font-size:15px;line-height:1.55;`;

function attributeRows(attributes: DescriptionAttribute[]): string {
  const rows = attributes
    .map((attribute) => {
      const values = attribute.values.map((value) => value.trim()).filter(Boolean);
      if (!attribute.name.trim() || values.length === 0) return '';
      return `<tr><td style="padding:7px 12px;border-bottom:1px solid #e8e8ed;color:#6e6e73;font-size:13px;vertical-align:top;width:34%;">${escapeHtml(
        attribute.name,
      )}</td><td style="padding:7px 12px;border-bottom:1px solid #e8e8ed;font-size:13px;">${escapeHtml(
        values.join(', '),
      )}</td></tr>`;
    })
    .filter(Boolean)
    .join('');

  if (!rows) return '';
  return `<table cellspacing="0" cellpadding="0" style="${INLINE}width:100%;border-collapse:collapse;margin:0 0 20px;background:#fbfbfd;border:1px solid #e8e8ed;border-radius:12px;overflow:hidden;"><tbody>${rows}</tbody></table>`;
}

function descriptionBody(input: DescriptionInput): string {
  const html = (input.descriptionHtml ?? '').trim();
  if (!html) return '';
  const safe = absolutizeHtml(sanitizeDescriptionHtml(html), input.productUrl);

  // AliExpress descriptions are frequently image-only. Strip empty scaffolding
  // so eBay's editor does not inherit broken fixed-width wrappers.
  const plain = stripTags(safe);
  if (!plain && !/<img\b/i.test(safe)) return '';

  return `<div style="${INLINE}margin:0 0 22px;overflow-wrap:anywhere;">${safe
    .replace(/<img\b/gi, '<img style="max-width:100%;height:auto;display:block;margin:10px auto;border:0;"')
    .replace(/<table\b/gi, '<table style="max-width:100%;border-collapse:collapse;"')}</div>`;
}

function gallery(images: string[], title: string): string {
  const unique = [...new Set(images.map((url) => url.trim()).filter((url) => /^https?:\/\//i.test(url)))].slice(
    0,
    12,
  );
  if (unique.length === 0) return '';
  return `<div style="${INLINE}display:flex;flex-wrap:wrap;gap:8px;margin:0 0 22px;justify-content:center;">${unique
    .map(
      (src, index) =>
        `<img src="${escapeHtml(src)}" alt="${escapeHtml(`${title} photo ${index + 1}`)}" style="width:31%;min-width:120px;max-width:240px;height:auto;border-radius:10px;border:1px solid #e8e8ed;object-fit:contain;background:#fff;" />`,
    )
    .join('')}</div>`;
}

/**
 * Build an eBay-compatible listing description.
 * Pure function: no network, no DOM, no scripts. All user content is escaped.
 */
export function buildListingDescription(input: DescriptionInput): string {
  const title = input.title.trim();
  const galleryHtml = gallery(input.images ?? [], title);
  const specs = attributeRows(input.attributes ?? []);
  const body = descriptionBody(input);
  const note = input.note?.trim()
    ? `<p style="${INLINE}margin:22px 0 0;color:#6e6e73;font-size:12px;">${escapeHtml(input.note.trim())}</p>`
    : '';

  return `<div style="${WRAPPER}">
  <h1 style="${INLINE}margin:0 0 6px;font-size:22px;line-height:1.25;font-weight:650;letter-spacing:-0.02em;">${escapeHtml(
    title,
  )}</h1>
  <p style="${INLINE}margin:0 0 18px;color:#6e6e73;font-size:12px;">Ships from our supplier · check the delivery estimate at checkout.</p>
  ${galleryHtml}
  ${specs}
  ${body}
  ${note}
</div>`;
}
