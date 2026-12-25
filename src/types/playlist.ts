export type InputFormat = 'auto' | 'text' | 'html' | 'json' | 'markdown';
export type DetectedFormat = Exclude<InputFormat, 'auto'>;
export type TargetMode = 'create' | 'append';
export type PrivacyStatus = 'private' | 'unlisted' | 'public';

export interface YouTubeChannel {
  id: string;
  title: string;
  thumbnailUrl?: string;
}

export interface ExistingPlaylist {
  id: string;
  title: string;
  description: string;
  privacyStatus: PrivacyStatus;
  itemCount: number;
  thumbnailUrl?: string;
}

export interface VideoMetadata {
  id: string;
  title: string;
  channelTitle: string;
  thumbnailUrl?: string;
  isAvailable: boolean;
  unavailableReason?: string;
}

export interface ParsedVideoItem {
  id: string;
  inputTitle: string;
  rawUrl: string;
  videoId: string | null;
  status: 'valid' | 'duplicate' | 'invalid';
  errorReason?: string;
  verified?: boolean;
  isAvailable?: boolean;
  youtubeTitle?: string;
  channelTitle?: string;
  thumbnailUrl?: string;
}

export interface ParseResult {
  detectedFormat: DetectedFormat;
  items: ParsedVideoItem[];
  suggestedPlaylistName?: string;
  parseError?: string;
}

export interface ExecutionLogEntry {
  id: string;
  type: 'info' | 'success' | 'skip' | 'error' | 'warning';
  message: string;
  videoId?: string | null;
  item?: ParsedVideoItem;
}

export interface ExecutionSummary {
  playlistId: string | null;
  playlistTitle: string;
  totalAttempted: number;
  successCount: number;
  skippedCount: number;
  failedItems: Array<{ item: ParsedVideoItem; reason: string }>;
  remainingItems: ParsedVideoItem[];
  cancelled: boolean;
  quotaExceeded: boolean;
}
