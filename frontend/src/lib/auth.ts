const TOKEN_KEY = "token";
const TOKEN_COOKIE_KEY = "token";
const TOKEN_MAX_AGE_SECONDS = 60 * 60 * 24 * 7; // 7 days
const AUTH_EVENT = "agentos-auth-changed";

function emitAuthChangeEvent(): void {
  if (typeof window === "undefined") return;
  window.dispatchEvent(new Event(AUTH_EVENT));
}

function readTokenFromCookie(): string | null {
  if (typeof document === "undefined") return null;

  const raw = document.cookie
    .split(";")
    .map((part) => part.trim())
    .find((part) => part.startsWith(`${TOKEN_COOKIE_KEY}=`));

  if (!raw) return null;
  const value = raw.substring(TOKEN_COOKIE_KEY.length + 1);
  return decodeURIComponent(value);
}

function writeTokenCookie(token: string): void {
  if (typeof document === "undefined") return;

  document.cookie = `${TOKEN_COOKIE_KEY}=${encodeURIComponent(token)}; Path=/; Max-Age=${TOKEN_MAX_AGE_SECONDS}; SameSite=Lax`;
}

function clearTokenCookie(): void {
  if (typeof document === "undefined") return;

  document.cookie = `${TOKEN_COOKIE_KEY}=; Path=/; Max-Age=0; SameSite=Lax`;
}

export function getToken(): string | null {
  if (typeof window === "undefined") return null;

  const localToken = localStorage.getItem(TOKEN_KEY);
  if (localToken) return localToken;

  const cookieToken = readTokenFromCookie();
  if (cookieToken) {
    localStorage.setItem(TOKEN_KEY, cookieToken);
  }

  return cookieToken;
}

export function setToken(token: string): void {
  localStorage.setItem(TOKEN_KEY, token);
  writeTokenCookie(token);
  emitAuthChangeEvent();
}

export function clearToken(): void {
  localStorage.removeItem(TOKEN_KEY);
  clearTokenCookie();
  emitAuthChangeEvent();
}

export function isAuthenticated(): boolean {
  return !!getToken();
}
