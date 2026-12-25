import type {
  ExistingPlaylist,
  PrivacyStatus,
  VideoMetadata,
  YouTubeChannel,
} from '../types/playlist';

const YT_API_BASE = 'https://www.googleapis.com/youtube/v3';

export class YouTubeApiError extends Error {
  status: number;
  reason?: string;
  isQuotaExceeded: boolean;
  isUnauthorized: boolean;

  constructor(message: string, status: number, reason?: string) {
    super(message);
    this.name = 'YouTubeApiError';
    this.status = status;
    this.reason = reason;
    this.isQuotaExceeded =
      status === 403 && (reason === 'quotaExceeded' || reason === 'dailyLimitExceeded');
    this.isUnauthorized = status === 401;
  }
}

interface RawYouTubeErrorBody {
  error?: {
    message?: string;
    errors?: Array<{ reason?: string; message?: string }>;
  };
}

async function ytFetch<T>(
  path: string,
  accessToken: string,
  init: RequestInit = {},
): Promise<T> {
  const res = await fetch(`${YT_API_BASE}${path}`, {
    ...init,
    headers: {
      Authorization: `Bearer ${accessToken}`,
      'Content-Type': 'application/json',
      ...(init.headers ?? {}),
    },
  });

  if (!res.ok) {
    let reason: string | undefined;
    let message = `YouTube API 오류 (HTTP ${res.status})`;
    try {
      const body = (await res.json()) as RawYouTubeErrorBody;
      reason = body.error?.errors?.[0]?.reason;
      message = body.error?.message || message;
    } catch {
      // Non-JSON error body
    }
    throw new YouTubeApiError(message, res.status, reason);
  }

  return (await res.json()) as T;
}

export async function fetchMyChannel(accessToken: string): Promise<YouTubeChannel | null> {
  interface ChannelResponse {
    items?: Array<{
      id: string;
      snippet?: {
        title?: string;
        thumbnails?: { default?: { url?: string } };
      };
    }>;
  }

  const data = await ytFetch<ChannelResponse>(
    '/channels?part=snippet&mine=true',
    accessToken,
  );
  const first = data.items?.[0];
  if (!first) return null;

  return {
    id: first.id,
    title: first.snippet?.title || '내 YouTube 채널',
    thumbnailUrl: first.snippet?.thumbnails?.default?.url,
  };
}

export async function fetchMyPlaylists(accessToken: string): Promise<ExistingPlaylist[]> {
  interface PlaylistsResponse {
    nextPageToken?: string;
    items?: Array<{
      id: string;
      snippet?: {
        title?: string;
        description?: string;
        thumbnails?: { default?: { url?: string } };
      };
      status?: { privacyStatus?: PrivacyStatus };
      contentDetails?: { itemCount?: number };
    }>;
  }

  const playlists: ExistingPlaylist[] = [];
  let pageToken: string | undefined;

  // Fetch up to 200 playlists (4 pages) to keep quota usage minimal
  for (let page = 0; page < 4; page += 1) {
    const query = new URLSearchParams({
      part: 'snippet,contentDetails,status',
      mine: 'true',
      maxResults: '50',
    });
    if (pageToken) query.set('pageToken', pageToken);

    const data = await ytFetch<PlaylistsResponse>(`/playlists?${query.toString()}`, accessToken);
    for (const item of data.items ?? []) {
      playlists.push({
        id: item.id,
        title: item.snippet?.title || '(제목 없는 재생목록)',
        description: item.snippet?.description || '',
        privacyStatus: item.status?.privacyStatus || 'private',
        itemCount: item.contentDetails?.itemCount ?? 0,
        thumbnailUrl: item.snippet?.thumbnails?.default?.url,
      });
    }

    if (!data.nextPageToken) break;
    pageToken = data.nextPageToken;
  }

  return playlists;
}

export async function fetchPlaylistVideoIds(
  accessToken: string,
  playlistId: string,
): Promise<Set<string>> {
  interface PlaylistItemsResponse {
    nextPageToken?: string;
    items?: Array<{
      contentDetails?: { videoId?: string };
    }>;
  }

  const ids = new Set<string>();
  let pageToken: string | undefined;

  // Cap at 10 pages (500 items) to avoid runaway quota consumption
  for (let page = 0; page < 10; page += 1) {
    const query = new URLSearchParams({
      part: 'contentDetails',
      playlistId,
      maxResults: '50',
    });
    if (pageToken) query.set('pageToken', pageToken);

    const data = await ytFetch<PlaylistItemsResponse>(
      `/playlistItems?${query.toString()}`,
      accessToken,
    );
    for (const item of data.items ?? []) {
      const vid = item.contentDetails?.videoId;
      if (vid) ids.add(vid);
    }

    if (!data.nextPageToken) break;
    pageToken = data.nextPageToken;
  }

  return ids;
}

export async function createPlaylist(
  accessToken: string,
  payload: { title: string; description: string; privacyStatus: PrivacyStatus },
): Promise<{ id: string; title: string }> {
  interface InsertPlaylistResponse {
    id: string;
    snippet?: { title?: string };
  }

  const data = await ytFetch<InsertPlaylistResponse>(
    '/playlists?part=snippet,status',
    accessToken,
    {
      method: 'POST',
      body: JSON.stringify({
        snippet: {
          title: payload.title.trim(),
          description: payload.description.trim(),
        },
        status: {
          privacyStatus: payload.privacyStatus,
        },
      }),
    },
  );

  return {
    id: data.id,
    title: data.snippet?.title || payload.title.trim(),
  };
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

export async function addVideoToPlaylist(
  accessToken: string,
  playlistId: string,
  videoId: string,
  maxRetries = 2,
): Promise<void> {
  let attempt = 0;
  while (true) {
    try {
      await ytFetch('/playlistItems?part=snippet', accessToken, {
        method: 'POST',
        body: JSON.stringify({
          snippet: {
            playlistId,
            resourceId: {
              kind: 'youtube#video',
              videoId,
            },
          },
        }),
      });
      return;
    } catch (err) {
      const isRetryable =
        err instanceof YouTubeApiError &&
        (err.status === 409 || err.status === 500 || err.status === 503);

      if (isRetryable && attempt < maxRetries) {
        attempt += 1;
        await sleep(500 * Math.pow(2, attempt - 1));
        continue;
      }
      throw err;
    }
  }
}

/**
 * Fetches title, channel, thumbnail, and availability for up to 50 video IDs per request (1 unit / batch).
 */
export async function fetchVideosMetadata(
  accessToken: string,
  videoIds: string[],
): Promise<{ metadata: Map<string, VideoMetadata>; batchesCalled: number }> {
  interface VideosListResponse {
    items?: Array<{
      id: string;
      snippet?: {
        title?: string;
        channelTitle?: string;
        thumbnails?: {
          default?: { url?: string };
          medium?: { url?: string };
        };
      };
      status?: {
        uploadStatus?: string;
        privacyStatus?: string;
      };
    }>;
  }

  const uniqueIds = Array.from(new Set(videoIds.filter(Boolean)));
  const metadata = new Map<string, VideoMetadata>();
  let batchesCalled = 0;

  for (let i = 0; i < uniqueIds.length; i += 50) {
    const chunk = uniqueIds.slice(i, i + 50);
    const query = new URLSearchParams({
      part: 'snippet,status',
      id: chunk.join(','),
      maxResults: '50',
    });

    const data = await ytFetch<VideosListResponse>(`/videos?${query.toString()}`, accessToken);
    batchesCalled += 1;

    for (const item of data.items ?? []) {
      const uploadStatus = item.status?.uploadStatus;
      const isDeletedOrRejected = uploadStatus === 'deleted' || uploadStatus === 'rejected';
      metadata.set(item.id, {
        id: item.id,
        title: item.snippet?.title || '',
        channelTitle: item.snippet?.channelTitle || '',
        thumbnailUrl: item.snippet?.thumbnails?.medium?.url || item.snippet?.thumbnails?.default?.url,
        isAvailable: !isDeletedOrRejected,
        unavailableReason: isDeletedOrRejected ? '삭제되거나 차단된 영상입니다' : undefined,
      });
    }
  }

  return { metadata, batchesCalled };
}
