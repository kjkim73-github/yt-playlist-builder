import { X } from 'lucide-react';
import { useState } from 'react';

interface SettingsModalProps {
  open: boolean;
  currentClientId: string;
  onSave: (clientId: string) => void;
  onClose: () => void;
}

export function SettingsModal({ open, currentClientId, onSave, onClose }: SettingsModalProps) {
  const [value, setValue] = useState(currentClientId);

  if (!open) return null;

  return (
    <div className="modal-backdrop" role="dialog" aria-modal="true" aria-labelledby="settings-modal-title">
      <div className="modal-card" style={{ maxWidth: 480 }}>
        <div className="modal-header">
          <h3 id="settings-modal-title" className="section-title">
            Google OAuth 설정 (테스트 모드)
          </h3>
          <button type="button" className="btn-icon" onClick={onClose} aria-label="닫기">
            <X size={14} />
          </button>
        </div>

        <div className="modal-body">
          <div className="field-group">
            <label htmlFor="oauth-client-id-input" className="field-label">
              Google OAuth 2.0 Client ID
            </label>
            <input
              id="oauth-client-id-input"
              type="text"
              value={value}
              onChange={(e) => setValue(e.target.value)}
              placeholder="1234567890-xxxx.apps.googleusercontent.com"
              className="input"
              style={{ fontFamily: 'var(--font-mono)', fontSize: 12 }}
            />
            <span style={{ fontSize: 12, color: 'var(--text-muted)' }}>
              브라우저의 <code>localStorage</code>에만 저장되며, 비워두면 <code>.env</code>의{' '}
              <code>VITE_GOOGLE_CLIENT_ID</code>를 사용합니다.
            </span>
          </div>

          <div
            style={{
              background: 'var(--bg-subtle)',
              border: '1px solid var(--border-default)',
              borderRadius: 'var(--radius-sm)',
              padding: '12px 14px',
            }}
          >
            <div style={{ fontSize: 12, fontWeight: 600, marginBottom: 6 }}>
              Google Cloud Console 빠른 체크리스트
            </div>
            <ol className="checklist">
              <li>YouTube Data API v3 활성화</li>
              <li>OAuth 동의 화면 → 테스트(Testing) 상태 유지 및 본인 이메일 테스트 사용자 등록</li>
              <li>
                웹 애플리케이션 클라이언트 ID 생성 후 승인된 JavaScript 원본에 현재 주소(예:{' '}
                <code>{window.location.origin}</code>) 추가
              </li>
            </ol>
          </div>
        </div>

        <div className="modal-footer">
          <button type="button" className="btn btn-ghost btn-xs" onClick={onClose}>
            취소
          </button>
          <button
            id="btn-save-client-id"
            type="button"
            className="btn btn-primary btn-xs"
            onClick={() => {
              onSave(value);
              onClose();
            }}
          >
            저장
          </button>
        </div>
      </div>
    </div>
  );
}
