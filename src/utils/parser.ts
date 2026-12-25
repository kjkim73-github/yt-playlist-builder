import type { DetectedFormat, InputFormat, ParsedVideoItem, ParseResult } from '../types/playlist';

const VIDEO_ID_REGEX = /^[a-zA-Z0-9_-]{11}$/;
const URL_IN_TEXT_REGEX = /https?:\/\/[^\s<>"')\]]+/i;

let idCounter = 0;
function nextItemId(): string {
  idCounter += 1;
  return `yt-item-${Date.now()}-${idCounter}`;
}

/**
 * Extracts an 11-character YouTube video ID from standard YouTube URLs or a bare ID.
 */
export function extractVideoId(rawUrl: string): string | null {
  if (!rawUrl) return null;
  const trimmed = rawUrl.trim();
  if (!trimmed) return null;

  if (VIDEO_ID_REGEX.test(trimmed)) {
    return trimmed;
  }

  let parsed: URL;
  try {
    parsed = new URL(trimmed);
  } catch {
    return null;
  }

  const host = parsed.hostname.replace(/^www\./, '').toLowerCase();

  if (host === 'youtu.be') {
    const candidate = parsed.pathname.slice(1).split('/')[0];
    return VIDEO_ID_REGEX.test(candidate) ? candidate : null;
  }

  if (host === 'youtube.com' || host === 'm.youtube.com' || host === 'music.youtube.com') {
    if (parsed.pathname === '/watch') {
      const v = parsed.searchParams.get('v');
      return v && VIDEO_ID_REGEX.test(v) ? v : null;
    }

    const pathMatch = parsed.pathname.match(/^\/(shorts|embed|live|v)\/([a-zA-Z0-9_-]{11})(?:[/?#]|$)/);
    if (pathMatch) {
      return pathMatch[2];
    }
  }

  return null;
}

/**
 * Auto-detects whether the input text is JSON, HTML, Markdown, or plain Text.
 */
export function detectFormat(rawText: string): DetectedFormat {
  const trimmed = rawText.trim();
  if (!trimmed) return 'text';

  if (trimmed.startsWith('{') || trimmed.startsWith('[')) {
    try {
      JSON.parse(trimmed);
      return 'json';
    } catch {
      // Fall through if not valid JSON
    }
  }

  if (/<a\s+[^>]*href\s*=/i.test(trimmed) || /<(?:!doctype|html|body|dl|dt|ul|ol|li|table|tr|td)\b/i.test(trimmed)) {
    return 'html';
  }

  if (
    /\[[^\]]+\]\(\s*https?:\/\/[^)]+\)/i.test(trimmed) ||
    /^\[[^\]]+\]:\s*https?:\/\//im.test(trimmed)
  ) {
    return 'markdown';
  }

  return 'text';
}

interface RawExtractedEntry {
  title: string;
  rawUrl: string;
  forceInvalidReason?: string;
}

function parseJsonInput(rawText: string): {
  entries: RawExtractedEntry[];
  suggestedPlaylistName?: string;
  parseError?: string;
} {
  let data: unknown;
  try {
    data = JSON.parse(rawText);
  } catch (err) {
    const message = err instanceof Error ? err.message : '유효하지 않은 JSON 문법입니다.';
    return {
      entries: [],
      parseError: `JSON 파싱 오류: ${message}`,
    };
  }

  let suggestedPlaylistName: string | undefined;
  let list: unknown[] = [];

  if (Array.isArray(data)) {
    list = data;
  } else if (data && typeof data === 'object') {
    const obj = data as Record<string, unknown>;
    const nameCandidate = obj.playlistName ?? obj.playlistTitle ?? obj.title ?? obj.name;
    if (typeof nameCandidate === 'string' && nameCandidate.trim()) {
      suggestedPlaylistName = nameCandidate.trim();
    }
    const itemsCandidate = obj.items ?? obj.videos ?? obj.tracks ?? obj.list ?? obj.entries;
    if (Array.isArray(itemsCandidate)) {
      list = itemsCandidate;
    } else {
      return {
        entries: [],
        suggestedPlaylistName,
        parseError: 'JSON 객체에서 영상 배열(items, videos, tracks 등)을 찾을 수 없습니다.',
      };
    }
  } else {
    return {
      entries: [],
      parseError: 'JSON 최상위는 배열 또는 items 배열을 포함한 객체여야 합니다.',
    };
  }

  const entries: RawExtractedEntry[] = [];
  for (const item of list) {
    if (typeof item === 'string') {
      entries.push({ title: '', rawUrl: item.trim() });
    } else if (item && typeof item === 'object') {
      const rec = item as Record<string, unknown>;
      const titleRaw = rec.name ?? rec.title ?? rec.label ?? rec.text ?? '';
      const urlRaw = rec.url ?? rec.link ?? rec.href ?? rec.videoUrl ?? rec.videoId ?? '';
      const rawUrl = typeof urlRaw === 'string' ? urlRaw.trim() : '';
      const title = typeof titleRaw === 'string' ? titleRaw.trim() : '';
      if (rawUrl || title) {
        entries.push({
          title,
          rawUrl,
          forceInvalidReason: !rawUrl ? 'URL 필드가 비어 있습니다' : undefined,
        });
      }
    }
  }

  return { entries, suggestedPlaylistName };
}

function parseHtmlInput(rawText: string): RawExtractedEntry[] {
  const entries: RawExtractedEntry[] = [];
  const parser = new DOMParser();
  const doc = parser.parseFromString(rawText, 'text/html');

  const anchors = doc.querySelectorAll('a[href]');
  const seenAnchorUrls = new Set<string>();

  anchors.forEach((a) => {
    const href = (a.getAttribute('href') ?? '').trim();
    if (!href || href.startsWith('#') || href.startsWith('javascript:')) return;
    const title = (a.textContent ?? '').replace(/\s+/g, ' ').trim();
    entries.push({ title, rawUrl: href });
    seenAnchorUrls.add(href);
  });

  // Also check plain text lines if no anchor tags were found
  if (entries.length === 0) {
    const textContent = doc.body?.textContent ?? '';
    return parseTextInput(textContent);
  }

  return entries;
}

function parseMarkdownInput(rawText: string): RawExtractedEntry[] {
  const entries: RawExtractedEntry[] = [];

  // 1. Collect reference-style link definitions: [ref]: https://...
  const refMap = new Map<string, string>();
  const refDefRegex = /^\s*\[([^\]]+)\]:\s*(\S+)/gm;
  let refMatch: RegExpExecArray | null;
  while ((refMatch = refDefRegex.exec(rawText)) !== null) {
    refMap.set(refMatch[1].trim().toLowerCase(), refMatch[2].trim());
  }

  const lines = rawText.split(/\r?\n/);
  for (const line of lines) {
    const trimmed = line.trim();
    if (!trimmed) continue;
    // Skip pure reference definition lines
    if (/^\[[^\]]+\]:\s*\S+/.test(trimmed)) continue;

    let matchedInLine = false;

    // Inline markdown links: [title](url)
    const inlineRegex = /\[([^\]]+)\]\(\s*(https?:\/\/[^\s)]+)(?:\s+"[^"]*")?\s*\)/g;
    let m: RegExpExecArray | null;
    while ((m = inlineRegex.exec(trimmed)) !== null) {
      entries.push({ title: m[1].trim(), rawUrl: m[2].trim() });
      matchedInLine = true;
    }

    // Reference-style markdown links: [title][ref]
    const refUseRegex = /\[([^\]]+)\]\[([^\]]*)\]/g;
    while ((m = refUseRegex.exec(trimmed)) !== null) {
      const title = m[1].trim();
      const key = (m[2].trim() || title).toLowerCase();
      const url = refMap.get(key);
      if (url) {
        entries.push({ title, rawUrl: url });
        matchedInLine = true;
      }
    }

    // Fallback: bare URL in a markdown list or table row
    if (!matchedInLine) {
      const bareMatch = trimmed.match(URL_IN_TEXT_REGEX);
      if (bareMatch) {
        const rawUrl = bareMatch[0].replace(/[|,.;]+$/, '');
        const title = cleanTextTitle(trimmed.replace(bareMatch[0], ''));
        entries.push({ title, rawUrl });
      }
    }
  }

  return entries;
}

function cleanTextTitle(raw: string): string {
  return raw
    .replace(/^\s*(?:[-*•+]|\d+[.)])\s*/, '')
    .replace(/^\s*\[[ xX]\]\s*/, '')
    .replace(/[\s\-|:,/\t]+$/, '')
    .replace(/^[\s\-|:,/\t]+/, '')
    .trim();
}

function parseTextInput(rawText: string): RawExtractedEntry[] {
  const entries: RawExtractedEntry[] = [];
  const lines = rawText.split(/\r?\n/);
  let pendingTitle = '';

  for (const line of lines) {
    const trimmed = line.trim();
    if (!trimmed) {
      pendingTitle = '';
      continue;
    }

    const urlMatch = trimmed.match(URL_IN_TEXT_REGEX);
    if (urlMatch) {
      const rawUrl = urlMatch[0].replace(/[|,.;]+$/, '');
      const inlineTitle = cleanTextTitle(trimmed.replace(urlMatch[0], ''));
      const title = inlineTitle || pendingTitle;
      entries.push({ title, rawUrl });
      pendingTitle = '';
    } else {
      // Might be a title line followed by a URL on the next line (2-line pair)
      pendingTitle = cleanTextTitle(trimmed);
    }
  }

  return entries;
}

/**
 * Recomputes valid / duplicate / invalid status across a list of items in order.
 */
export function recomputeItemStatuses(items: ParsedVideoItem[]): ParsedVideoItem[] {
  const seen = new Set<string>();
  return items.map((item) => {
    if (!item.videoId) {
      return {
        ...item,
        status: 'invalid',
        errorReason: item.errorReason || '유효한 YouTube 영상 URL이 아닙니다',
      };
    }

    if (item.verified && item.isAvailable === false) {
      return {
        ...item,
        status: 'invalid',
        errorReason: item.errorReason || '삭제되었거나 비공개된 영상입니다',
      };
    }

    if (seen.has(item.videoId)) {
      return {
        ...item,
        status: 'duplicate',
        errorReason: '입력 목록 내 중복된 영상입니다',
      };
    }

    seen.add(item.videoId);
    return {
      ...item,
      status: 'valid',
      errorReason: undefined,
    };
  });
}

/**
 * Parses raw user input in Text, Markdown, HTML, or JSON format into normalized ParsedVideoItem list.
 */
export function parsePlaylistInput(rawText: string, format: InputFormat = 'auto'): ParseResult {
  const detectedFormat: DetectedFormat = format === 'auto' ? detectFormat(rawText) : format;

  if (!rawText.trim()) {
    return { detectedFormat, items: [] };
  }

  let rawEntries: RawExtractedEntry[] = [];
  let suggestedPlaylistName: string | undefined;
  let parseError: string | undefined;

  switch (detectedFormat) {
    case 'json': {
      const res = parseJsonInput(rawText);
      rawEntries = res.entries;
      suggestedPlaylistName = res.suggestedPlaylistName;
      parseError = res.parseError;
      break;
    }
    case 'html':
      rawEntries = parseHtmlInput(rawText);
      break;
    case 'markdown':
      rawEntries = parseMarkdownInput(rawText);
      break;
    case 'text':
    default:
      rawEntries = parseTextInput(rawText);
      break;
  }

  const normalized: ParsedVideoItem[] = rawEntries.map((entry) => {
    if (entry.forceInvalidReason) {
      return {
        id: nextItemId(),
        inputTitle: entry.title || '(제목 없음)',
        rawUrl: entry.rawUrl,
        videoId: null,
        status: 'invalid',
        errorReason: entry.forceInvalidReason,
      };
    }

    const videoId = extractVideoId(entry.rawUrl);
    return {
      id: nextItemId(),
      inputTitle: entry.title || '(제목 없음)',
      rawUrl: entry.rawUrl,
      videoId,
      status: videoId ? 'valid' : 'invalid',
      errorReason: videoId ? undefined : 'YouTube 영상 URL 아님',
    };
  });

  return {
    detectedFormat,
    items: recomputeItemStatuses(normalized),
    suggestedPlaylistName,
    parseError,
  };
}
