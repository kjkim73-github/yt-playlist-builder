const CLIENT_ID_STORAGE_KEY = 'yt_playlist_builder_client_id';
export const YOUTUBE_SCOPE = 'https://www.googleapis.com/auth/youtube';

interface GoogleTokenResponse {
  access_token?: string;
  expires_in?: number;
  error?: string;
  error_description?: string;
}

interface GoogleTokenClient {
  requestAccessToken: (overrideConfig?: { prompt?: string }) => void;
}

interface GoogleOAuth2Api {
  initTokenClient: (config: {
    client_id: string;
    scope: string;
    callback: (response: GoogleTokenResponse) => void;
    error_callback?: (error: { type?: string; message?: string }) => void;
  }) => GoogleTokenClient;
  revoke: (token: string, done?: () => void) => void;
}

declare global {
  interface Window {
    google?: {
      accounts?: {
        oauth2?: GoogleOAuth2Api;
      };
    };
  }
}

export function getSavedClientId(): string {
  try {
    const custom = window.localStorage.getItem(CLIENT_ID_STORAGE_KEY)?.trim();
    if (custom) return custom;
  } catch {
    // Ignore storage errors
  }
  const envId = (import.meta.env.VITE_GOOGLE_CLIENT_ID as string | undefined)?.trim() ?? '';
  if (envId && envId !== 'your-client-id.apps.googleusercontent.com') {
    return envId;
  }
  return '';
}

export function saveCustomClientId(clientId: string): void {
  const trimmed = clientId.trim();
  if (trimmed) {
    window.localStorage.setItem(CLIENT_ID_STORAGE_KEY, trimmed);
  } else {
    window.localStorage.removeItem(CLIENT_ID_STORAGE_KEY);
  }
}

export function requestGoogleAccessToken(
  clientId: string,
  prompt: '' | 'consent' | 'select_account' = 'consent',
): Promise<{ accessToken: string; expiresAt: number }> {
  return new Promise((resolve, reject) => {
    const oauth2 = window.google?.accounts?.oauth2;
    if (!oauth2) {
      reject(
        new Error(
          'Google Identity Services 스크립트가 아직 로드되지 않았습니다. 네트워크 연결을 확인하고 잠시 후 다시 시도해 주세요.',
        ),
      );
      return;
    }

    if (!clientId.trim()) {
      reject(new Error('Google OAuth Client ID가 설정되지 않았습니다. 우측 상단 [OAuth 설정]에서 Client ID를 입력해 주세요.'));
      return;
    }

    const tokenClient = oauth2.initTokenClient({
      client_id: clientId.trim(),
      scope: YOUTUBE_SCOPE,
      callback: (response) => {
        if (response.error || !response.access_token) {
          reject(new Error(response.error_description || response.error || 'Google 로그인에 실패했습니다.'));
          return;
        }
        const expiresInSec = Number(response.expires_in ?? 3600);
        resolve({
          accessToken: response.access_token,
          expiresAt: Date.now() + expiresInSec * 1000,
        });
      },
      error_callback: (err) => {
        if (err.type === 'popup_closed') {
          reject(new Error('로그인 팝업이 닫혔습니다.'));
        } else if (err.type === 'popup_failed_to_open') {
          reject(new Error('브라우저에서 로그인 팝업이 차단되었습니다. 팝업 차단을 해제해 주세요.'));
        } else {
          reject(new Error(err.message || 'OAuth 인증 중 오류가 발생했습니다.'));
        }
      },
    });

    tokenClient.requestAccessToken({ prompt });
  });
}

export function revokeGoogleAccessToken(accessToken: string): Promise<void> {
  return new Promise((resolve) => {
    const oauth2 = window.google?.accounts?.oauth2;
    if (!oauth2 || !accessToken) {
      resolve();
      return;
    }
    oauth2.revoke(accessToken, () => resolve());
  });
}
