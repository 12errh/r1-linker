const MAX_IMAGE_BYTES = 12 * 1024 * 1024;

export interface Base64Image {
  dataUrl: string;
  mimeType: string;
}

function toBase64(buffer: ArrayBuffer): string {
  const bytes = new Uint8Array(buffer);
  let binary = '';
  const chunk = 0x8000;
  for (let i = 0; i < bytes.length; i += chunk) {
    binary += String.fromCharCode(...bytes.subarray(i, i + chunk));
  }
  return btoa(binary);
}

export async function fetchImageBase64(url: string, fetchImpl: FetchLike = fetch): Promise<Base64Image> {
  if (!/^https?:\/\//i.test(url)) throw new Error('The image URL is not valid.');

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 20_000);
  try {
    const response = await fetchImpl(url, {
      headers: { accept: 'image/avif,image/webp,image/*,*/*;q=0.8' },
      signal: controller.signal,
    });
    if (!response.ok) throw new Error(`Image request failed with HTTP ${response.status}.`);

    const mimeType = (response.headers.get('content-type') ?? '').split(';')[0]?.trim() || 'image/jpeg';
    if (!mimeType.startsWith('image/')) throw new Error('The URL did not return an image.');

    const buffer = await response.arrayBuffer();
    if (buffer.byteLength > MAX_IMAGE_BYTES) throw new Error('The image is too large (12 MB limit).');
    return { dataUrl: `data:${mimeType};base64,${toBase64(buffer)}`, mimeType };
  } finally {
    clearTimeout(timeout);
  }
}

type FetchLike = (input: string, init?: RequestInit) => Promise<Response>;
