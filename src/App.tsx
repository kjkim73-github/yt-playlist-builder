import { useEffect, useRef, useState } from 'react';
import { ExecutionModal } from './components/ExecutionModal';
import { Header } from './components/Header';
import { PreviewPanel } from './components/PreviewPanel';
import { SettingsModal } from './components/SettingsModal';
import { TargetPlaylistCard } from './components/TargetPlaylistCard';
import { VideoInputCard } from './components/VideoInputCard';
import {
  getSavedClientId,
  requestGoogleAccessToken,
  revokeGoogleAccessToken,
  saveCustomClientId,
} from './services/googleAuth';
import {
  addVideoToPlaylist,
  createPlaylist,
  fetchMyChannel,
  fetchMyPlaylists,
  fetchPlaylistVideoIds,
  fetchVideosMetadata,
  YouTubeApiError,
} from './services/youtubeApi';
import type {
  DetectedFormat,
  ExecutionLogEntry,
  ExecutionSummary,
  ExistingPlaylist,
  InputFormat,
  ParsedVideoItem,
  PrivacyStatus,
  TargetMode,
  YouTubeChannel,
} from './types/playlist';
import { parsePlaylistInput, recomputeItemStatuses } from './utils/parser';
import { FORMAT_SAMPLES } from './utils/samples';

const DRAFT_STORAGE_KEY = 'yt_playlist_builder_draft_v1';

interface DraftState {
  mode: TargetMode;
  title: string;
  description: string;
  privacyStatus: PrivacyStatus;
  format: InputFormat;
  rawInput: string;
}

function loadDraft(): DraftState {
  try {
    const raw = window.sessionStorage.getItem(DRAFT_STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as Partial<DraftState>;
      return {
        mode: parsed.mode === 'append' ? 'append' : 'create',
        title: typeof parsed.title === 'string' ? parsed.title : '',
        description: typeof parsed.description === 'string' ? parsed.description : '',
        privacyStatus:
          parsed.privacyStatus === 'public' || parsed.privacyStatus === 'unlisted'
            ? parsed.privacyStatus
            : 'private',
        format: parsed.format || 'auto',
        rawInput: typeof parsed.rawInput === 'string' ? parsed.rawInput : FORMAT_SAMPLES.markdown,
      };
    }
  } catch {
    // Ignore storage errors
  }

  return {
    mode: 'create',
    title: '프론트엔드 핵심 강의 모음',
    description: '',
    privacyStatus: 'private',
    format: 'auto',
    rawInput: FORMAT_SAMPLES.markdown,
  };
}

export default function App() {
  const initialDraft = loadDraft();

  // OAuth & YouTube Account State (accessToken kept in memory only)
  const [clientId, setClientId] = useState<string>(() => getSavedClientId());
  const [accessToken, setAccessToken] = useState<string | null>(null);
  const [channel, setChannel] = useState<YouTubeChannel | null>(null);
  const [authLoading, setAuthLoading] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);
  const [settingsOpen, setSettingsOpen] = useState(false);

  // Target Playlist State
  const [mode, setMode] = useState<TargetMode>(initialDraft.mode);
  const [title, setTitle] = useState<string>(initialDraft.title);
  const [description, setDescription] = useState<string>(initialDraft.description);
  const [privacyStatus, setPrivacyStatus] = useState<PrivacyStatus>(initialDraft.privacyStatus);
  const [existingPlaylists, setExistingPlaylists] = useState<ExistingPlaylist[]>([]);
  const [loadingPlaylists, setLoadingPlaylists] = useState(false);
  const [selectedPlaylistId, setSelectedPlaylistId] = useState<string>('');
  const [skipExistingDuplicates, setSkipExistingDuplicates] = useState<boolean>(true);

  // Input & Parsed Items State
  const [format, setFormat] = useState<InputFormat>(initialDraft.format);
  const [rawInput, setRawInput] = useState<string>(initialDraft.rawInput);
  const initialParse = parsePlaylistInput(initialDraft.rawInput, initialDraft.format);
  const [detectedFormat, setDetectedFormat] = useState<DetectedFormat>(initialParse.detectedFormat);
  const [parseError, setParseError] = useState<string | undefined>(initialParse.parseError);
  const [suggestedPlaylistName, setSuggestedPlaylistName] = useState<string | undefined>(
    initialParse.suggestedPlaylistName,
  );
  const [items, setItems] = useState<ParsedVideoItem[]>(initialParse.items);
  const [verifyingVideos, setVerifyingVideos] = useState(false);
  const [verifyNotice, setVerifyNotice] = useState<string | null>(null);

  // Execution Modal State
  const [execOpen, setExecOpen] = useState(false);
  const [execRunning, setExecRunning] = useState(false);
  const [execStatus, setExecStatus] = useState('');
  const [execProcessed, setExecProcessed] = useState(0);
  const [execTotal, setExecTotal] = useState(0);
  const [execLogs, setExecLogs] = useState<ExecutionLogEntry[]>([]);
  const [execSummary, setExecSummary] = useState<ExecutionSummary | null>(null);
  const cancelRef = useRef(false);

  // Persist draft in sessionStorage
  useEffect(() => {
    try {
      const draft: DraftState = { mode, title, description, privacyStatus, format, rawInput };
      window.sessionStorage.setItem(DRAFT_STORAGE_KEY, JSON.stringify(draft));
    } catch {
      // Ignore storage quota errors
    }
  }, [mode, title, description, privacyStatus, format, rawInput]);

  const applyParsedInput = (nextRaw: string, nextFormat: InputFormat) => {
    const result = parsePlaylistInput(nextRaw, nextFormat);
    setDetectedFormat(result.detectedFormat);
    setParseError(result.parseError);
    setSuggestedPlaylistName(result.suggestedPlaylistName);
    setItems(result.items);
    setVerifyNotice(null);
  };

  const handleRawInputChange = (nextRaw: string) => {
    setRawInput(nextRaw);
    applyParsedInput(nextRaw, format);
  };

  const handleFormatChange = (nextFormat: InputFormat) => {
    setFormat(nextFormat);
    applyParsedInput(rawInput, nextFormat);
  };

  const loadPlaylists = async (token: string) => {
    setLoadingPlaylists(true);
    try {
      const list = await fetchMyPlaylists(token);
      setExistingPlaylists(list);
      setSelectedPlaylistId((prev) => {
        if (prev && list.some((p) => p.id === prev)) return prev;
        return list[0]?.id ?? '';
      });
    } catch (err) {
      if (err instanceof YouTubeApiError && err.isUnauthorized) {
        setAccessToken(null);
        setChannel(null);
        setAuthError('Google 인증 토큰이 만료되었습니다. 다시 로그인해 주세요.');
      } else {
        setAuthError(err instanceof Error ? err.message : '재생목록을 불러오지 못했습니다.');
      }
    } finally {
      setLoadingPlaylists(false);
    }
  };

  const handleLogin = async () => {
    setAuthError(null);
    if (!clientId.trim()) {
      setSettingsOpen(true);
      setAuthError('먼저 Google OAuth Client ID를 입력해 주세요.');
      return;
    }

    setAuthLoading(true);
    try {
      const { accessToken: token } = await requestGoogleAccessToken(clientId, 'consent');
      setAccessToken(token);
      const [ch] = await Promise.all([fetchMyChannel(token), loadPlaylists(token)]);
      setChannel(ch);
    } catch (err) {
      setAuthError(err instanceof Error ? err.message : 'Google 로그인에 실패했습니다.');
    } finally {
      setAuthLoading(false);
    }
  };

  const handleLogout = async () => {
    if (accessToken) {
      await revokeGoogleAccessToken(accessToken);
    }
    setAccessToken(null);
    setChannel(null);
    setExistingPlaylists([]);
    setSelectedPlaylistId('');
  };

  const handleSaveClientId = (newId: string) => {
    saveCustomClientId(newId);
    setClientId(getSavedClientId());
    setAuthError(null);
  };

  const handleMoveItem = (index: number, direction: -1 | 1) => {
    setItems((prev) => {
      const nextIndex = index + direction;
      if (nextIndex < 0 || nextIndex >= prev.length) return prev;
      const copy = [...prev];
      [copy[index], copy[nextIndex]] = [copy[nextIndex], copy[index]];
      return recomputeItemStatuses(copy);
    });
  };

  const handleDeleteItem = (index: number) => {
    setItems((prev) => {
      const copy = prev.filter((_, i) => i !== index);
      return recomputeItemStatuses(copy);
    });
  };

  const handleRemoveDuplicates = () => {
    setItems((prev) => recomputeItemStatuses(prev.filter((i) => i.status !== 'duplicate')));
  };

  const handleRemoveInvalid = () => {
    setItems((prev) => recomputeItemStatuses(prev.filter((i) => i.status !== 'invalid')));
  };

  const handleClearAll = () => {
    handleRawInputChange('');
  };

  const handleVerifyVideos = async () => {
    if (!accessToken) {
      setAuthError('영상 정보를 사전 확인하려면 먼저 Google 로그인을 진행해 주세요.');
      return;
    }

    const targetIds = items
      .filter((i) => i.status === 'valid' && Boolean(i.videoId))
      .map((i) => i.videoId!);

    if (targetIds.length === 0) return;

    setVerifyingVideos(true);
    setVerifyNotice(null);
    setAuthError(null);

    try {
      const { metadata, batchesCalled } = await fetchVideosMetadata(accessToken, targetIds);
      let availableCount = 0;
      let unavailableCount = 0;

      const enriched = items.map((item) => {
        if (!item.videoId || item.status !== 'valid') return item;
        const info = metadata.get(item.videoId);
        if (!info || !info.isAvailable) {
          unavailableCount += 1;
          return {
            ...item,
            verified: true,
            isAvailable: false,
            errorReason: info?.unavailableReason || '삭제되었거나 비공개된 영상입니다',
          };
        }
        availableCount += 1;
        return {
          ...item,
          verified: true,
          isAvailable: true,
          youtubeTitle: info.title || item.inputTitle,
          channelTitle: info.channelTitle,
          thumbnailUrl: info.thumbnailUrl,
        };
      });

      setItems(recomputeItemStatuses(enriched));
      setVerifyNotice(
        `사전 확인 완료: 정상 ${availableCount}개 · 삭제/비공개 ${unavailableCount}개 (소모 쿼터 ${batchesCalled} unit)`,
      );
    } catch (err) {
      if (err instanceof YouTubeApiError && err.isUnauthorized) {
        setAccessToken(null);
        setChannel(null);
        setAuthError('Google 인증 토큰이 만료되었습니다. 다시 로그인해 주세요.');
      } else {
        setAuthError(err instanceof Error ? err.message : '영상 정보를 불러오지 못했습니다.');
      }
    } finally {
      setVerifyingVideos(false);
    }
  };

  const appendLog = (
    type: ExecutionLogEntry['type'],
    message: string,
    extra?: { videoId?: string | null; item?: ParsedVideoItem },
  ) => {
    setExecLogs((prev) => [
      ...prev,
      {
        id: `log-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
        type,
        message,
        ...extra,
      },
    ]);
  };

  const runBatchInsert = async (
    targetPlaylistId: string,
    targetPlaylistTitle: string,
    validItems: ParsedVideoItem[],
    existingVideoIds: Set<string>,
  ) => {
    if (!accessToken) return;

    let successCount = 0;
    let skippedCount = 0;
    const failedItems: Array<{ item: ParsedVideoItem; reason: string }> = [];
    let remainingItems: ParsedVideoItem[] = [];
    let quotaExceeded = false;

    for (let i = 0; i < validItems.length; i += 1) {
      if (cancelRef.current) {
        remainingItems = validItems.slice(i);
        appendLog('warning', `! 사용자가 작업을 중단했습니다. (미처리 ${remainingItems.length}개)`);
        break;
      }

      const item = validItems[i];
      const videoId = item.videoId!;
      setExecStatus(`추가 중 (${i + 1}/${validItems.length}): ${item.inputTitle}`);

      if (existingVideoIds.has(videoId)) {
        skippedCount += 1;
        appendLog('skip', `↷ [스킵] ${item.inputTitle} (${videoId}) — 이미 재생목록에 존재함`);
        setExecProcessed(i + 1);
        continue;
      }

      try {
        await addVideoToPlaylist(accessToken, targetPlaylistId, videoId);
        successCount += 1;
        existingVideoIds.add(videoId);
        appendLog('success', `✓ [추가] ${item.inputTitle} (${videoId})`);
      } catch (err) {
        if (err instanceof YouTubeApiError && err.isQuotaExceeded) {
          quotaExceeded = true;
          remainingItems = validItems.slice(i);
          appendLog(
            'error',
            `✕ [쿼터 초과] 일일 YouTube API 할당량(10,000 units)이 소진되었습니다. 미처리 ${remainingItems.length}개는 JSON으로 복사해 내일 이어서 추가할 수 있습니다.`,
          );
          break;
        }

        if (err instanceof YouTubeApiError && err.isUnauthorized) {
          remainingItems = validItems.slice(i);
          setAccessToken(null);
          setChannel(null);
          appendLog('error', '✕ [인증 만료] Access Token이 만료되었습니다. 다시 로그인해 주세요.');
          break;
        }

        const reason = err instanceof Error ? err.message : '알 수 없는 오류';
        failedItems.push({ item, reason });
        appendLog('error', `✕ [실패] ${item.inputTitle} (${videoId}) — ${reason}`);
      }

      setExecProcessed(i + 1);
    }

    const cancelled = cancelRef.current;
    setExecRunning(false);
    setExecStatus(
      quotaExceeded
        ? '일일 쿼터 초과로 중단됨'
        : cancelled
          ? '사용자 요청으로 중단됨'
          : '재생목록 반영 완료',
    );
    setExecSummary({
      playlistId: targetPlaylistId,
      playlistTitle: targetPlaylistTitle,
      totalAttempted: validItems.length,
      successCount,
      skippedCount,
      failedItems,
      remainingItems,
      cancelled,
      quotaExceeded,
    });

    if (accessToken && !quotaExceeded) {
      void loadPlaylists(accessToken);
    }
  };

  const handleExecute = async () => {
    if (!accessToken) {
      setAuthError('먼저 Google 로그인을 진행해 주세요.');
      return;
    }

    const validItems = items.filter((i) => i.status === 'valid' && i.videoId);
    if (validItems.length === 0) return;

    cancelRef.current = false;
    setExecOpen(true);
    setExecRunning(true);
    setExecLogs([]);
    setExecSummary(null);
    setExecProcessed(0);
    setExecTotal(validItems.length);

    try {
      let targetPlaylistId = selectedPlaylistId;
      let targetPlaylistTitle =
        existingPlaylists.find((p) => p.id === selectedPlaylistId)?.title ?? title.trim();
      let existingVideoIds = new Set<string>();

      if (mode === 'create') {
        setExecStatus('새 재생목록 생성 중...');
        appendLog('info', `[POST] playlists.insert → "${title.trim()}" (${privacyStatus})`);
        const created = await createPlaylist(accessToken, {
          title: title.trim(),
          description,
          privacyStatus,
        });
        targetPlaylistId = created.id;
        targetPlaylistTitle = created.title;
        appendLog('success', `✓ 새 재생목록 생성 완료 (ID: ${created.id})`);
      } else {
        if (!targetPlaylistId) {
          throw new Error('대상 기존 재생목록을 선택해 주세요.');
        }
        if (skipExistingDuplicates) {
          setExecStatus('기존 재생목록 항목 조회 중...');
          appendLog('info', `[GET] playlistItems.list → "${targetPlaylistTitle}" 중복 검사 중...`);
          existingVideoIds = await fetchPlaylistVideoIds(accessToken, targetPlaylistId);
          appendLog('info', `✓ 기존 항목 ${existingVideoIds.size}개 확인 완료`);
        }
      }

      await runBatchInsert(targetPlaylistId, targetPlaylistTitle, validItems, existingVideoIds);
    } catch (err) {
      const msg = err instanceof Error ? err.message : '재생목록 생성 중 오류가 발생했습니다.';
      const quotaExceeded = err instanceof YouTubeApiError && err.isQuotaExceeded;
      if (err instanceof YouTubeApiError && err.isUnauthorized) {
        setAccessToken(null);
        setChannel(null);
      }
      appendLog('error', `✕ ${msg}`);
      setExecRunning(false);
      setExecStatus('오류로 인해 중단됨');
      setExecSummary({
        playlistId: mode === 'append' ? selectedPlaylistId : null,
        playlistTitle: title.trim(),
        totalAttempted: validItems.length,
        successCount: 0,
        skippedCount: 0,
        failedItems: [],
        remainingItems: validItems,
        cancelled: false,
        quotaExceeded,
      });
    }
  };

  const handleRetryFailed = async () => {
    if (!accessToken || !execSummary?.playlistId || execSummary.failedItems.length === 0) return;

    const retryItems = execSummary.failedItems.map((f) => f.item);
    cancelRef.current = false;
    setExecRunning(true);
    setExecProcessed(0);
    setExecTotal(retryItems.length);
    appendLog('info', `--- 실패 항목 ${retryItems.length}개 재시도 시작 ---`);

    await runBatchInsert(
      execSummary.playlistId,
      execSummary.playlistTitle,
      retryItems,
      new Set<string>(),
    );
  };

  const selectedExistingPlaylist = existingPlaylists.find((p) => p.id === selectedPlaylistId);
  const validCount = items.filter((i) => i.status === 'valid').length;
  const canExecute =
    Boolean(accessToken) &&
    validCount > 0 &&
    (mode === 'create' ? title.trim().length > 0 : Boolean(selectedPlaylistId));

  return (
    <div>
      <Header
        channel={channel}
        isLoggedIn={Boolean(accessToken)}
        authLoading={authLoading}
        onLogin={handleLogin}
        onLogout={handleLogout}
        onOpenSettings={() => setSettingsOpen(true)}
      />

      {authError && (
        <div style={{ maxWidth: 1280, margin: '12px auto 0', padding: '0 20px' }}>
          <div className="alert-banner alert-error" role="alert" style={{ marginTop: 0 }}>
            <span>{authError}</span>
            <button
              type="button"
              className="btn btn-ghost btn-xs"
              onClick={() => setAuthError(null)}
            >
              닫기
            </button>
          </div>
        </div>
      )}

      <main className="workspace">
        <div className="column-stack">
          <TargetPlaylistCard
            mode={mode}
            onModeChange={setMode}
            title={title}
            onTitleChange={setTitle}
            description={description}
            onDescriptionChange={setDescription}
            privacyStatus={privacyStatus}
            onPrivacyChange={setPrivacyStatus}
            isLoggedIn={Boolean(accessToken)}
            existingPlaylists={existingPlaylists}
            loadingPlaylists={loadingPlaylists}
            selectedPlaylistId={selectedPlaylistId}
            onSelectPlaylist={setSelectedPlaylistId}
            onRefreshPlaylists={() => accessToken && loadPlaylists(accessToken)}
            skipExistingDuplicates={skipExistingDuplicates}
            onSkipExistingChange={setSkipExistingDuplicates}
          />

          <VideoInputCard
            rawInput={rawInput}
            onRawInputChange={handleRawInputChange}
            format={format}
            onFormatChange={handleFormatChange}
            detectedFormat={detectedFormat}
            parseError={parseError}
            suggestedPlaylistName={suggestedPlaylistName}
            canApplySuggestedName={mode === 'create' && suggestedPlaylistName !== title.trim()}
            onApplySuggestedName={(name) => setTitle(name.slice(0, 150))}
          />
        </div>

        <PreviewPanel
          items={items}
          mode={mode}
          targetTitle={selectedExistingPlaylist?.title ?? ''}
          skipExistingDuplicates={skipExistingDuplicates}
          isLoggedIn={Boolean(accessToken)}
          canExecute={canExecute}
          verifyingVideos={verifyingVideos}
          verifyNotice={verifyNotice}
          onVerifyVideos={handleVerifyVideos}
          onMoveItem={handleMoveItem}
          onDeleteItem={handleDeleteItem}
          onRemoveDuplicates={handleRemoveDuplicates}
          onRemoveInvalid={handleRemoveInvalid}
          onClearAll={handleClearAll}
          onExecute={handleExecute}
        />
      </main>

      <ExecutionModal
        open={execOpen}
        running={execRunning}
        statusText={execStatus}
        processedCount={execProcessed}
        totalCount={execTotal}
        logs={execLogs}
        summary={execSummary}
        onCancel={() => {
          cancelRef.current = true;
        }}
        onClose={() => setExecOpen(false)}
        onRetryFailed={handleRetryFailed}
      />

      <SettingsModal
        open={settingsOpen}
        currentClientId={clientId}
        onSave={handleSaveClientId}
        onClose={() => setSettingsOpen(false)}
      />
    </div>
  );
}
