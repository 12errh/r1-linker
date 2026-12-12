/** Upgrade an eBay thumbnail URL to the largest standard image. */
export function upgradeEbayImageUrl(url: string): string {
  if (!url) return '';
  let upgraded = url.replace(/\/s-l\d+(?=[./])/i, '/s-l1600');
  upgraded = upgraded.replace(/\/(?:thumbs\/images\/g\/[^/]+\/)\$_?\d+\.[a-z]+$/i, (match) =>
    match.replace(/\$_?\d+\.[a-z]+$/i, '$_57.JPG'),
  );
  return upgraded;
}
