import { describe, expect, it } from 'vitest';
import { buildDownloadFilename } from './media-download';

describe('media download filenames', () => {
  it('groups files under R1 Linker/<product>/ with category and index', () => {
    expect(
      buildDownloadFilename(
        {
          url: 'https://ae01.alicdn.com/kf/a.jpg_220x220.jpg',
          category: 'main',
          index: 1,
          label: 'Color: Red',
        },
        '1005006123456789_Phone Case',
      ),
    ).toBe('R1 Linker/1005006123456789_Phone Case/Main_01_Color Red.jpg');
  });

  it('pads indexes and infers video extensions', () => {
    expect(
      buildDownloadFilename(
        { url: 'https://video.aliexpress-media.com/play/x.m3u8', category: 'video', index: 12 },
        'item',
      ),
    ).toBe('R1 Linker/item/Video_12.m3u8');
    expect(
      buildDownloadFilename(
        { url: 'https://video.aliexpress-media.com/play/x', category: 'video', index: 2, isVideo: true },
        'item',
      ),
    ).toBe('R1 Linker/item/Video_02.mp4');
  });

  it('sanitizes hostile folder names and missing indexes', () => {
    const filename = buildDownloadFilename(
      { url: 'https://ae01.alicdn.com/kf/b.png', category: 'description', index: Number.NaN },
      '../../etc/passwd',
    );
    expect(filename).not.toContain('..');
    expect(filename).not.toContain('/etc/');
    expect(filename).toContain('Desc_01');
    expect(filename.endsWith('.png')).toBe(true);
  });
});
