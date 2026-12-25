import { RefreshCw, Search } from 'lucide-react';
import { useMemo, useState } from 'react';
import type { ExistingPlaylist, PrivacyStatus, TargetMode } from '../types/playlist';

interface TargetPlaylistCardProps {
  mode: TargetMode;
  onModeChange: (mode: TargetMode) => void;
  title: string;
  onTitleChange: (title: string) => void;
  description: string;
  onDescriptionChange: (desc: string) => void;
  privacyStatus: PrivacyStatus;
  onPrivacyChange: (status: PrivacyStatus) => void;
  isLoggedIn: boolean;
  existingPlaylists: ExistingPlaylist[];
  loadingPlaylists: boolean;
  selectedPlaylistId: string;
  onSelectPlaylist: (id: string) => void;
  onRefreshPlaylists: () => void;
  skipExistingDuplicates: boolean;
  onSkipExistingChange: (skip: boolean) => void;
}

const PRIVACY_LABELS: Array<{ value: PrivacyStatus; label: string }> = [
  { value: 'private', label: '비공개' },
  { value: 'unlisted', label: '일부 공개' },
  { value: 'public', label: '공개' },
];

export function TargetPlaylistCard({
  mode,
  onModeChange,
  title,
  onTitleChange,
  description,
  onDescriptionChange,
  privacyStatus,
  onPrivacyChange,
  isLoggedIn,
  existingPlaylists,
  loadingPlaylists,
  selectedPlaylistId,
  onSelectPlaylist,
  onRefreshPlaylists,
  skipExistingDuplicates,
  onSkipExistingChange,
}: TargetPlaylistCardProps) {
  const [search, setSearch] = useState('');

  const filteredPlaylists = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return existingPlaylists;
    return existingPlaylists.filter((p) => p.title.toLowerCase().includes(q));
  }, [existingPlaylists, search]);

  return (
    <section className="card">
      <div className="card-body">
        <div className="card-header">
          <h2 className="section-title">1. 대상 재생목록 설정</h2>
          <span className="badge">YouTube Data API v3</span>
        </div>

        <div className="segmented-control" role="tablist" aria-label="재생목록 작업 모드">
          <button
            id="tab-mode-create"
            type="button"
            role="tab"
            aria-selected={mode === 'create'}
            className={`segmented-btn ${mode === 'create' ? 'active' : ''}`}
            onClick={() => onModeChange('create')}
          >
            새 재생목록 생성
          </button>
          <button
            id="tab-mode-append"
            type="button"
            role="tab"
            aria-selected={mode === 'append'}
            className={`segmented-btn ${mode === 'append' ? 'active' : ''}`}
            onClick={() => onModeChange('append')}
          >
            기존 재생목록에 추가
          </button>
        </div>

        {mode === 'create' ? (
          <div>
            <div className="field-group">
              <div className="field-label-row">
                <label htmlFor="playlist-title-input" className="field-label">
                  재생목록 이름 <span style={{ color: 'var(--status-error)' }}>*</span>
                </label>
                <span className="field-meta">{title.length} / 150</span>
              </div>
              <input
                id="playlist-title-input"
                type="text"
                maxLength={150}
                value={title}
                onChange={(e) => onTitleChange(e.target.value)}
                placeholder="예: 프론트엔드 핵심 강의 모음"
                className="input"
              />
            </div>

            <div className="field-group">
              <label htmlFor="playlist-desc-input" className="field-label">
                설명 <span style={{ color: 'var(--text-muted)', fontWeight: 400 }}>(선택)</span>
              </label>
              <textarea
                id="playlist-desc-input"
                rows={2}
                maxLength={5000}
                value={description}
                onChange={(e) => onDescriptionChange(e.target.value)}
                placeholder="재생목록에 대한 간단한 설명을 입력하세요."
                className="textarea"
              />
            </div>

            <div className="field-group">
              <span className="field-label">공개 설정</span>
              <div className="privacy-grid">
                {PRIVACY_LABELS.map((opt) => (
                  <button
                    key={opt.value}
                    type="button"
                    className={`privacy-option ${privacyStatus === opt.value ? 'active' : ''}`}
                    onClick={() => onPrivacyChange(opt.value)}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
            </div>
          </div>
        ) : (
          <div>
            {!isLoggedIn ? (
              <div className="empty-state" style={{ padding: '24px 12px' }}>
                기존 재생목록을 불러오려면 상단에서 <strong>Google 로그인</strong>을 진행해 주세요.
              </div>
            ) : (
              <>
                <div className="field-group">
                  <div className="field-label-row">
                    <label htmlFor="existing-playlist-search" className="field-label">
                      내 재생목록 선택 ({existingPlaylists.length}개)
                    </label>
                    <button
                      id="btn-refresh-playlists"
                      type="button"
                      className="btn btn-ghost btn-xs"
                      onClick={onRefreshPlaylists}
                      disabled={loadingPlaylists}
                    >
                      <RefreshCw size={12} />
                      <span>{loadingPlaylists ? '불러오는 중...' : '새로고침'}</span>
                    </button>
                  </div>
                  <div style={{ position: 'relative' }}>
                    <Search
                      size={14}
                      style={{
                        position: 'absolute',
                        left: 10,
                        top: '50%',
                        transform: 'translateY(-50%)',
                        color: 'var(--text-muted)',
                      }}
                    />
                    <input
                      id="existing-playlist-search"
                      type="text"
                      value={search}
                      onChange={(e) => setSearch(e.target.value)}
                      placeholder="재생목록 이름 검색..."
                      className="input"
                      style={{ paddingLeft: 30 }}
                    />
                  </div>
                </div>

                {loadingPlaylists ? (
                  <div className="empty-state" style={{ padding: '20px' }}>
                    재생목록 목록을 불러오는 중입니다...
                  </div>
                ) : filteredPlaylists.length === 0 ? (
                  <div className="empty-state" style={{ padding: '20px' }}>
                    표시할 재생목록이 없습니다.
                  </div>
                ) : (
                  <div className="playlist-list">
                    {filteredPlaylists.map((pl) => {
                      const active = pl.id === selectedPlaylistId;
                      const privacyLabel =
                        pl.privacyStatus === 'private'
                          ? '비공개'
                          : pl.privacyStatus === 'unlisted'
                            ? '일부 공개'
                            : '공개';
                      return (
                        <button
                          key={pl.id}
                          type="button"
                          className={`playlist-option ${active ? 'active' : ''}`}
                          onClick={() => onSelectPlaylist(pl.id)}
                        >
                          <div style={{ minWidth: 0 }}>
                            <div
                              style={{
                                fontSize: 13,
                                fontWeight: 600,
                                overflow: 'hidden',
                                textOverflow: 'ellipsis',
                                whiteSpace: 'nowrap',
                              }}
                            >
                              {pl.title}
                            </div>
                            <div style={{ fontSize: 12, color: 'var(--text-muted)', marginTop: 2 }}>
                              {pl.itemCount}개 영상 · {privacyLabel}
                            </div>
                          </div>
                          {active && (
                            <span
                              style={{
                                fontSize: 12,
                                fontWeight: 600,
                                color: 'var(--brand-primary)',
                                flexShrink: 0,
                              }}
                            >
                              선택됨
                            </span>
                          )}
                        </button>
                      );
                    })}
                  </div>
                )}

                <label className="checkbox-row">
                  <input
                    id="chk-skip-existing"
                    type="checkbox"
                    checked={skipExistingDuplicates}
                    onChange={(e) => onSkipExistingChange(e.target.checked)}
                  />
                  <span>이미 재생목록에 포함된 영상 자동 건너뛰기 (중복 방지)</span>
                </label>
              </>
            )}
          </div>
        )}
      </div>
    </section>
  );
}
