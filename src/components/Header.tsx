import { LogIn, LogOut, Play, Settings } from 'lucide-react';
import type { YouTubeChannel } from '../types/playlist';

interface HeaderProps {
  channel: YouTubeChannel | null;
  isLoggedIn: boolean;
  authLoading: boolean;
  onLogin: () => void;
  onLogout: () => void;
  onOpenSettings: () => void;
}

export function Header({
  channel,
  isLoggedIn,
  authLoading,
  onLogin,
  onLogout,
  onOpenSettings,
}: HeaderProps) {
  return (
    <header className="app-header">
      <div className="header-inner">
        <div className="brand-group">
          <div className="brand-icon" aria-hidden="true">
            <Play size={16} fill="currentColor" />
          </div>
          <div>
            <h1 className="brand-title">YT Playlist Builder</h1>
            <p className="brand-subtitle">
              Text · Markdown · HTML · JSON → YouTube 재생목록 일괄 생성 및 추가
            </p>
          </div>
        </div>

        <div className="header-actions">
          <button
            id="btn-oauth-settings"
            type="button"
            className="btn btn-secondary btn-xs"
            onClick={onOpenSettings}
          >
            <Settings size={14} />
            <span>OAuth 설정</span>
          </button>

          {isLoggedIn ? (
            <>
              <div className="channel-pill" title="연결된 YouTube 채널">
                {channel?.thumbnailUrl ? (
                  <img
                    src={channel.thumbnailUrl}
                    alt={channel.title}
                    className="channel-avatar"
                  />
                ) : (
                  <span className="status-dot" />
                )}
                <span>{channel?.title || 'YouTube 연결됨'}</span>
              </div>
              <button
                id="btn-logout"
                type="button"
                className="btn btn-ghost btn-xs"
                onClick={onLogout}
              >
                <LogOut size={14} />
                <span>로그아웃</span>
              </button>
            </>
          ) : (
            <button
              id="btn-google-login"
              type="button"
              className="btn btn-primary btn-xs"
              onClick={onLogin}
              disabled={authLoading}
            >
              <LogIn size={14} />
              <span>{authLoading ? '로그인 중...' : 'Google 로그인'}</span>
            </button>
          )}
        </div>
      </div>
    </header>
  );
}
