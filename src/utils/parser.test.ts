// @vitest-environment jsdom
import { describe, expect, it } from 'vitest';
import { detectFormat, extractVideoId, parsePlaylistInput, recomputeItemStatuses } from './parser';

describe('extractVideoId', () => {
  it('extracts 11-char IDs from all supported YouTube URL formats', () => {
    expect(extractVideoId('https://www.youtube.com/watch?v=dQw4w9WgXcQ')).toBe('dQw4w9WgXcQ');
    expect(extractVideoId('https://www.youtube.com/watch?v=M7lc1UVf-VE&t=42s&list=PL123')).toBe('M7lc1UVf-VE');
    expect(extractVideoId('https://youtu.be/aqz-KE-bpKQ?si=abc')).toBe('aqz-KE-bpKQ');
    expect(extractVideoId('https://www.youtube.com/shorts/aqz-KE-bpKQ')).toBe('aqz-KE-bpKQ');
    expect(extractVideoId('https://www.youtube.com/embed/M7lc1UVf-VE')).toBe('M7lc1UVf-VE');
    expect(extractVideoId('https://music.youtube.com/watch?v=dQw4w9WgXcQ')).toBe('dQw4w9WgXcQ');
    expect(extractVideoId('https://m.youtube.com/watch?v=dQw4w9WgXcQ')).toBe('dQw4w9WgXcQ');
    expect(extractVideoId('dQw4w9WgXcQ')).toBe('dQw4w9WgXcQ');
  });

  it('returns null for non-video or non-YouTube URLs', () => {
    expect(extractVideoId('https://www.youtube.com/playlist?list=PL123456')).toBeNull();
    expect(extractVideoId('https://www.youtube.com/@GoogleDevelopers')).toBeNull();
    expect(extractVideoId('https://vimeo.com/123456789')).toBeNull();
    expect(extractVideoId('not-a-url')).toBeNull();
  });
});

describe('detectFormat', () => {
  it('auto-detects json, html, markdown, and text', () => {
    expect(detectFormat('[{"url":"https://youtu.be/dQw4w9WgXcQ"}]')).toBe('json');
    expect(detectFormat('<a href="https://youtu.be/dQw4w9WgXcQ">Test</a>')).toBe('html');
    expect(detectFormat('- [Demo](https://youtu.be/dQw4w9WgXcQ)')).toBe('markdown');
    expect(detectFormat('Demo - https://youtu.be/dQw4w9WgXcQ')).toBe('text');
  });
});

describe('parsePlaylistInput', () => {
  it('parses Markdown inline and reference links and flags duplicates & invalid links', () => {
    const md = `
- [First](https://www.youtube.com/watch?v=dQw4w9WgXcQ)
- [Second][ref1]
- [Duplicate](https://youtu.be/dQw4w9WgXcQ)
- [Other Site](https://example.com)

[ref1]: https://youtu.be/M7lc1UVf-VE
`;
    const res = parsePlaylistInput(md, 'auto');
    expect(res.detectedFormat).toBe('markdown');
    expect(res.items).toHaveLength(4);
    expect(res.items[0]).toMatchObject({ inputTitle: 'First', videoId: 'dQw4w9WgXcQ', status: 'valid' });
    expect(res.items[1]).toMatchObject({ inputTitle: 'Second', videoId: 'M7lc1UVf-VE', status: 'valid' });
    expect(res.items[2]).toMatchObject({ inputTitle: 'Duplicate', videoId: 'dQw4w9WgXcQ', status: 'duplicate' });
    expect(res.items[3]).toMatchObject({ inputTitle: 'Other Site', videoId: null, status: 'invalid' });
  });

  it('parses HTML bookmark files safely via DOMParser', () => {
    const html = `
      <DL>
        <DT><A HREF="https://www.youtube.com/watch?v=dQw4w9WgXcQ">Video One</A>
        <DT><A HREF="https://youtu.be/M7lc1UVf-VE">Video Two</A>
      </DL>
    `;
    const res = parsePlaylistInput(html, 'auto');
    expect(res.detectedFormat).toBe('html');
    expect(res.items).toHaveLength(2);
    expect(res.items[0].inputTitle).toBe('Video One');
    expect(res.items[1].videoId).toBe('M7lc1UVf-VE');
  });

  it('parses JSON wrapper objects with flexible keys and suggested playlist name', () => {
    const json = JSON.stringify({
      playlistName: 'My Dev List',
      items: [
        { title: 'Talk 1', link: 'https://youtu.be/dQw4w9WgXcQ' },
        { name: 'Talk 2', videoId: 'M7lc1UVf-VE' },
      ],
    });
    const res = parsePlaylistInput(json, 'auto');
    expect(res.detectedFormat).toBe('json');
    expect(res.suggestedPlaylistName).toBe('My Dev List');
    expect(res.items).toHaveLength(2);
    expect(res.items[1]).toMatchObject({ inputTitle: 'Talk 2', videoId: 'M7lc1UVf-VE', status: 'valid' });
  });

  it('parses plain text including 2-line title+url pairs', () => {
    const txt = `
Song One - https://youtu.be/dQw4w9WgXcQ
Song Two Title
https://www.youtube.com/watch?v=M7lc1UVf-VE
`;
    const res = parsePlaylistInput(txt, 'text');
    expect(res.items).toHaveLength(2);
    expect(res.items[0].inputTitle).toBe('Song One');
    expect(res.items[1].inputTitle).toBe('Song Two Title');
    expect(res.items[1].videoId).toBe('M7lc1UVf-VE');
  });

  it('recomputes duplicate status when the first occurrence is removed', () => {
    const res = parsePlaylistInput(
      'A - https://youtu.be/dQw4w9WgXcQ\nB - https://youtu.be/dQw4w9WgXcQ',
      'text',
    );
    expect(res.items[1].status).toBe('duplicate');
    const updated = recomputeItemStatuses([res.items[1]]);
    expect(updated[0].status).toBe('valid');
  });

  it('keeps verified unavailable videos marked as invalid when recomputing statuses', () => {
    const res = parsePlaylistInput('Deleted - https://youtu.be/dQw4w9WgXcQ', 'text');
    const marked = recomputeItemStatuses([
      {
        ...res.items[0],
        verified: true,
        isAvailable: false,
        errorReason: '삭제되었거나 비공개된 영상입니다',
      },
    ]);
    expect(marked[0].status).toBe('invalid');
    expect(marked[0].errorReason).toBe('삭제되었거나 비공개된 영상입니다');
  });
});
