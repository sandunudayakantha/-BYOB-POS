/**
 * Unified Access Token Store (Single source of truth)
 * Stores short-lived access JWTs strictly in JS closure memory (never in localStorage or sessionStorage)
 * to prevent token exfiltration via XSS or browser storage inspection.
 * Tab reloads silently re-hydrate via the backend HttpOnly refresh_token cookie.
 */
const LEGACY_SESSION_ACCESS_TOKEN_KEY = 'byob_pos_access_token';

let _accessToken: string | null = null;

if (typeof window !== 'undefined') {
  try {
    window.sessionStorage.removeItem(LEGACY_SESSION_ACCESS_TOKEN_KEY);
  } catch {
    // Ignore storage access errors in restricted browsing modes
  }
}

export const setAccessToken = (token: string | null): void => {
  _accessToken = token;
};

export const getAccessToken = (): string | null => {
  return _accessToken;
};

export const clearAccessToken = (): void => {
  _accessToken = null;
  if (typeof window !== 'undefined') {
    try {
      window.sessionStorage.removeItem(LEGACY_SESSION_ACCESS_TOKEN_KEY);
    } catch {
      // Ignore storage errors
    }
  }
};
