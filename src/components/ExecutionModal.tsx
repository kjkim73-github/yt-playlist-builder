import { Copy, ExternalLink, RotateCcw, X } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import type { ExecutionLogEntry, ExecutionSummary } from '../types/playlist';

interface ExecutionModalProps {
  open: boolean;
  running: boolean;
  statusText: string;
  processedCount: number;
  totalCount: number;
  logs: ExecutionLogEntry[];
  summary: ExecutionSummary | null;
  onCancel: () => void;
  onClose: () => void;
  onRetryFailed: () => void;
}

export function ExecutionModal({
  open,
  running,
  statusText,
  processedCount,
  totalCount,
  logs,
  summary,
  onCancel,
  onClose,
  onRetryFailed,
}: ExecutionModalProps) {
  const logRef = useRef<HTMLDivElement | null>(null);
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    if (logRef.current) {
      logRef.current.scrollTop = logRef.current.scrollHeight;
    }
  }, [logs]);

  if (!open) return null;

  const pct = totalCount > 0 ? Math.min(100, (processedCount / totalCount) * 100) : 0;
  const unresolvedItems = summary
    ? [
        ...summary.failedItems.map((f) => ({
          name: f.item.inputTitle,
          url: f.item.rawUrl,
          videoId: f.item.videoId,
          reason: f.reason,
        })),
        ...summary.remainingItems.map((item) => ({
          name: item.inputTitle,
          url: item.rawUrl,
          videoId: item.videoId,
          reason: summary.quotaExceeded ? '일일 쿼터 초과로 미처리' : '작업 중단으로 미처리',
        })),
      ]
    : [];

  const handleCopyUnresolved = async () => {
    if (unresolvedItems.length === 0) return;
    try {
      await navigator.clipboard.writeText(JSON.stringify({ items: unresolvedItems }, null, 2));
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      // Clipboard fallback ignored
    }
  };

  return (
    <div className="modal-backdrop" role="dialog" aria-modal="true" aria-labelledby="exec-modal-title">
      <div className="modal-card">
        <div className="modal-header">
          <h3 id="exec-modal-title" className="section-title">
            {running ? 'YouTube 재생목록 반영 중...' : '재생목록 반영 결과'}
          </h3>
          {!running && (
            <button
              type="button"
              className="btn-icon"
              onClick={onClose}
              aria-label="닫기"
            >
              <X size={14} />
            </button>
          )}
        </div>

        <div className="modal-body">
          <div>
            <div className="quota-row" style={{ marginBottom: 6 }}>
              <span>{statusText}</span>
              <span style={{ fontFamily: 'var(--font-mono)', fontWeight: 600 }}>
                {processedCount} / {totalCount}
              </span>
            </div>
            <div className="progress-track">
              <div className="progress-fill" style={{ width: `${pct}%` }} />
            </div>
          </div>

          <div ref={logRef} className="log-box">
            {logs.map((entry) => (
              <div key={entry.id} className={`log-${entry.type}`}>
                {entry.message}
              </div>
            ))}
          </div>

          {!running && summary && (
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
              <span className="badge badge-success">성공 {summary.successCount}개</span>
              {summary.skippedCount > 0 && (
                <span className="badge badge-warning">기존 중복 스킵 {summary.skippedCount}개</span>
              )}
              {summary.failedItems.length > 0 && (
                <span className="badge badge-error">실패 {summary.failedItems.length}개</span>
              )}
              {summary.remainingItems.length > 0 && (
                <span className="badge">미처리 {summary.remainingItems.length}개</span>
              )}
            </div>
          )}
        </div>

        <div className="modal-footer">
          {running ? (
            <button
              id="btn-cancel-execution"
              type="button"
              className="btn btn-danger-outline btn-xs"
              onClick={onCancel}
            >
              작업 중단
            </button>
          ) : (
            <>
              {unresolvedItems.length > 0 && (
                <button
                  type="button"
                  className="btn btn-secondary btn-xs"
                  onClick={handleCopyUnresolved}
                >
                  <Copy size={13} />
                  <span>{copied ? 'JSON 복사됨!' : `실패/미처리 JSON 복사 (${unresolvedItems.length})`}</span>
                </button>
              )}

              {summary && summary.failedItems.length > 0 && summary.playlistId && !summary.quotaExceeded && (
                <button
                  type="button"
                  className="btn btn-secondary btn-xs"
                  onClick={onRetryFailed}
                >
                  <RotateCcw size={13} />
                  <span>실패 항목 재시도</span>
                </button>
              )}

              {summary?.playlistId && (
                <a
                  href={`https://www.youtube.com/playlist?list=${summary.playlistId}`}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="btn btn-primary btn-xs"
                  style={{ textDecoration: 'none' }}
                >
                  <ExternalLink size={13} />
                  <span>YouTube에서 재생목록 열기</span>
                </a>
              )}

              <button type="button" className="btn btn-ghost btn-xs" onClick={onClose}>
                닫기
              </button>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
