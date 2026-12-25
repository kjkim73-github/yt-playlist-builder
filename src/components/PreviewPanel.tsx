import { ArrowDown, ArrowUp, CheckCircle2, ListPlus, ShieldCheck, Trash2, X } from 'lucide-react';
import type { ParsedVideoItem, TargetMode } from '../types/playlist';

interface PreviewPanelProps {
  items: ParsedVideoItem[];
  mode: TargetMode;
  targetTitle: string;
  skipExistingDuplicates: boolean;
  isLoggedIn: boolean;
  canExecute: boolean;
  verifyingVideos: boolean;
  verifyNotice: string | null;
  onVerifyVideos: () => void;
  onMoveItem: (index: number, direction: -1 | 1) => void;
  onDeleteItem: (index: number) => void;
  onRemoveDuplicates: () => void;
  onRemoveInvalid: () => void;
  onClearAll: () => void;
  onExecute: () => void;
}

const DAILY_QUOTA = 10000;

export function PreviewPanel({
  items,
  mode,
  targetTitle,
  skipExistingDuplicates,
  isLoggedIn,
  canExecute,
  verifyingVideos,
  verifyNotice,
  onVerifyVideos,
  onMoveItem,
  onDeleteItem,
  onRemoveDuplicates,
  onRemoveInvalid,
  onClearAll,
  onExecute,
}: PreviewPanelProps) {
  const totalCount = items.length;
  const validCount = items.filter((i) => i.status === 'valid').length;
  const duplicateCount = items.filter((i) => i.status === 'duplicate').length;
  const invalidCount = items.filter((i) => i.status === 'invalid').length;

  const verifiableCount = items.filter((i) => i.status === 'valid' && Boolean(i.videoId)).length;
  const verifyBatchCost = verifiableCount > 0 ? Math.ceil(verifiableCount / 50) : 0;

  const baseCost = mode === 'create' ? 50 : skipExistingDuplicates ? 1 : 0;
  const estimatedUnits = validCount > 0 ? baseCost + validCount * 50 : 0;
  const quotaPct = Math.min(100, (estimatedUnits / DAILY_QUOTA) * 100);

  let ctaLabel = '';
  if (!isLoggedIn) {
    ctaLabel = '상단에서 Google 로그인 후 실행할 수 있습니다';
  } else if (mode === 'create') {
    ctaLabel = `새 재생목록 생성 및 ${validCount}개 영상 추가하기`;
  } else {
    ctaLabel = targetTitle
      ? `'${targetTitle}'에 ${validCount}개 영상 이어 붙이기`
      : '기존 재생목록을 먼저 선택해 주세요';
  }

  return (
    <section className="card">
      <div className="preview-header">
        <div className="card-header" style={{ marginBottom: 0 }}>
          <h2 className="section-title">3. 파싱 결과 미리보기 및 편집</h2>
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
            <button
              id="btn-verify-videos"
              type="button"
              className="btn btn-secondary btn-xs"
              disabled={!isLoggedIn || verifiableCount === 0 || verifyingVideos}
              onClick={onVerifyVideos}
              title={
                isLoggedIn
                  ? `videos.list API로 썸네일·실제 제목·삭제 여부를 사전 확인합니다 (예상 ${verifyBatchCost} unit)`
                  : 'Google 로그인 후 사용할 수 있습니다'
              }
            >
              <ShieldCheck size={13} />
              <span>
                {verifyingVideos
                  ? '영상 확인 중...'
                  : `영상 사전 확인 (${verifyBatchCost || 1}u)`}
              </span>
            </button>
            <button
              id="btn-remove-duplicates"
              type="button"
              className="btn btn-secondary btn-xs"
              disabled={duplicateCount === 0}
              onClick={onRemoveDuplicates}
            >
              중복 제거 ({duplicateCount})
            </button>
            <button
              id="btn-remove-invalid"
              type="button"
              className="btn btn-secondary btn-xs"
              disabled={invalidCount === 0}
              onClick={onRemoveInvalid}
            >
              오류 제외 ({invalidCount})
            </button>
            <button
              id="btn-clear-all"
              type="button"
              className="btn btn-ghost btn-xs"
              disabled={totalCount === 0}
              onClick={onClearAll}
            >
              <Trash2 size={13} />
              <span>비우기</span>
            </button>
          </div>
        </div>

        <div className="kpi-grid">
          <div className="kpi-box">
            <div className="kpi-label">전체 추출</div>
            <div className="kpi-value">{totalCount}</div>
          </div>
          <div className="kpi-box">
            <div className="kpi-label">유효 영상</div>
            <div className="kpi-value" style={{ color: 'var(--status-success)' }}>
              {validCount}
            </div>
          </div>
          <div className="kpi-box">
            <div className="kpi-label">입력 내 중복</div>
            <div className="kpi-value" style={{ color: 'var(--status-warning)' }}>
              {duplicateCount}
            </div>
          </div>
          <div className="kpi-box">
            <div className="kpi-label">오류 / 제외</div>
            <div className="kpi-value" style={{ color: 'var(--status-error)' }}>
              {invalidCount}
            </div>
          </div>
        </div>

        {verifyNotice && (
          <div className="alert-banner alert-info" role="status">
            <span>{verifyNotice}</span>
          </div>
        )}
      </div>

      <div className="preview-list">
        {items.length === 0 ? (
          <div className="empty-state">
            좌측 입력 영역에 영상 목록을 붙여넣거나 <strong>샘플 불러오기</strong> 버튼을 눌러보세요.
          </div>
        ) : (
          items.map((item, idx) => {
            const displayTitle = item.youtubeTitle || item.inputTitle;
            return (
              <div key={item.id} className="preview-row">
                <span className="preview-index">{idx + 1}</span>
                {item.thumbnailUrl && (
                  <img
                    src={item.thumbnailUrl}
                    alt={displayTitle}
                    className="preview-thumb"
                    loading="lazy"
                  />
                )}
                <div className="preview-main">
                  <div className="preview-title-row">
                    <span className="preview-title" title={displayTitle}>
                      {displayTitle}
                    </span>
                    {item.status === 'valid' && item.verified ? (
                      <span className="badge badge-success">
                        <CheckCircle2 size={11} />
                        <span>확인됨</span>
                      </span>
                    ) : item.status === 'valid' ? (
                      <span className="badge badge-success">정상</span>
                    ) : item.status === 'duplicate' ? (
                      <span className="badge badge-warning">중복</span>
                    ) : item.verified && item.isAvailable === false ? (
                      <span className="badge badge-error">삭제/비공개</span>
                    ) : (
                      <span className="badge badge-error">오류</span>
                    )}
                    {item.videoId && <code className="video-id-chip">{item.videoId}</code>}
                  </div>
                  {item.channelTitle && (
                    <div className="preview-channel">채널: {item.channelTitle}</div>
                  )}
                  <div className="preview-url" title={item.rawUrl}>
                    {item.errorReason && (
                      <span style={{ color: 'var(--status-error)', fontWeight: 500 }}>
                        {item.errorReason} ·{' '}
                      </span>
                    )}
                    {item.rawUrl}
                  </div>
                </div>
                <div className="preview-actions">
                  <button
                    type="button"
                    className="btn-icon"
                    disabled={idx === 0}
                    onClick={() => onMoveItem(idx, -1)}
                    title="위로 이동"
                    aria-label="위로 이동"
                  >
                    <ArrowUp size={13} />
                  </button>
                  <button
                    type="button"
                    className="btn-icon"
                    disabled={idx === items.length - 1}
                    onClick={() => onMoveItem(idx, 1)}
                    title="아래로 이동"
                    aria-label="아래로 이동"
                  >
                    <ArrowDown size={13} />
                  </button>
                  <button
                    type="button"
                    className="btn-icon btn-icon-danger"
                    onClick={() => onDeleteItem(idx)}
                    title="항목 삭제"
                    aria-label="항목 삭제"
                  >
                    <X size={13} />
                  </button>
                </div>
              </div>
            );
          })
        )}
      </div>

      <div className="preview-footer">
        <div>
          <div className="quota-row">
            <span>예상 YouTube API 일일 쿼터 소모 (기본 10,000 units/day)</span>
            <span style={{ fontFamily: 'var(--font-mono)', fontWeight: 600 }}>
              {estimatedUnits.toLocaleString()} / {DAILY_QUOTA.toLocaleString()} units (
              {quotaPct.toFixed(1)}%)
            </span>
          </div>
          <div className="progress-track" style={{ marginTop: 6 }}>
            <div
              className={`progress-fill ${quotaPct >= 80 ? 'warning' : ''}`}
              style={{ width: `${quotaPct}%` }}
            />
          </div>
        </div>

        <button
          id="btn-execute-playlist"
          type="button"
          className="btn btn-primary cta-button"
          disabled={!canExecute}
          onClick={onExecute}
        >
          <ListPlus size={17} />
          <span>{ctaLabel}</span>
        </button>
      </div>
    </section>
  );
}
