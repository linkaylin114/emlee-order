import crypto from 'crypto';
import type { Request } from 'express';

/**
 * Server-only Google OAuth 2.0 (Authorization Code + PKCE S256) manager
 * for Emlee Order live catalog preview.
 *
 * Security invariants:
 * - Scope is strictly https://www.googleapis.com/auth/spreadsheets.readonly (no Drive, no write).
 * - Fixed redirect URI read strictly from process.env.GOOGLE_OAUTH_REDIRECT_URI.
 * - Authorization initiation protected by separate high-entropy CATALOG_OAUTH_SETUP_TOKEN
 *   verified via constant-time comparison, strict same-origin POST, and rate limiting.
 * - Tokens live strictly in process memory (never written to disk, cookies, logs, or responses).
 *   Restarting the server clears tokens and requires reauthorization.
 */

export const GOOGLE_SHEETS_READONLY_SCOPE =
  'https://www.googleapis.com/auth/spreadsheets.readonly';
export const GOOGLE_OAUTH_AUTH_ENDPOINT = 'https://accounts.google.com/o/oauth2/v2/auth';
export const GOOGLE_OAUTH_TOKEN_ENDPOINT = 'https://oauth2.googleapis.com/token';
export const OAUTH_CALLBACK_PATH = '/api/catalog/oauth/callback';
export const OAUTH_SETUP_PATH = '/api/catalog/oauth/setup';
export const EMBEDDED_OAUTH_SETUP_PATH = '/catalog-oauth-setup';

const MIN_SETUP_TOKEN_LENGTH = 32;
const STATE_TTL_MS = 5 * 60 * 1000; // 5 minutes
const MAX_PENDING_STATES = 50;
const TOKEN_EXPIRY_BUFFER_MS = 60 * 1000; // Refresh 60s before expiry
const GOOGLE_FETCH_TIMEOUT_MS = 10_000;

// Rate limiter for POST /api/catalog/oauth/setup
const RATE_LIMIT_WINDOW_MS = 15 * 60 * 1000; // 15 minutes
const RATE_LIMIT_MAX_PER_IP = 10;
const RATE_LIMIT_MAX_GLOBAL = 60;

export class CatalogLiveUnavailableError extends Error {
  readonly statusCode: number;
  readonly code: string;
  readonly reauthorizationRequired: boolean;

  constructor(
    message: string,
    options: { statusCode?: number; code?: string; reauthorizationRequired?: boolean } = {}
  ) {
    super(message);
    this.name = 'CatalogLiveUnavailableError';
    this.statusCode = options.statusCode ?? 503;
    this.code = options.code ?? 'CATALOG_LIVE_UNAVAILABLE';
    this.reauthorizationRequired = options.reauthorizationRequired ?? false;
  }
}

export interface OAuthTokenBundle {
  accessToken: string;
  refreshToken: string | null;
  expiresAtMs: number;
  scope: string;
}

interface PendingAuthState {
  codeVerifier: string;
  createdAtMs: number;
  expiresAtMs: number;
}

interface LiveSessionState {
  livePreviewActive: boolean;
  tokens: OAuthTokenBundle | null;
  authorizedAt: string | null;
  lastValidatedAt: string | null;
  lastRefreshedAt: string | null;
  reauthorizationRequired: boolean;
  lastErrorCode: string | null;
}

export interface OAuthConfigSummary {
  hasClientId: boolean;
  hasClientSecret: boolean;
  hasRedirectUri: boolean;
  redirectUriValid: boolean;
  hasSetupToken: boolean;
  setupTokenStrong: boolean;
  readyForSetup: boolean;
}

export interface OAuthStatusSnapshot {
  config: OAuthConfigSummary;
  configuredDataSource: 'demo' | 'google_sheets';
  activePreviewSource: 'demo' | 'google_sheets';
  hasInMemorySession: boolean;
  hasRefreshToken: boolean;
  authorizedAt: string | null;
  lastValidatedAt: string | null;
  lastRefreshedAt: string | null;
  reauthorizationRequired: boolean;
  lastErrorCode: string | null;
  restartRequiresReauth: true;
}

// Process-memory-only stores (cleared automatically on server restart)
const pendingStates = new Map<string, PendingAuthState>();
const ipRateBuckets = new Map<string, number[]>();
let globalRateHits: number[] = [];

const sessionState: LiveSessionState = {
  livePreviewActive: false,
  tokens: null,
  authorizedAt: null,
  lastValidatedAt: null,
  lastRefreshedAt: null,
  reauthorizationRequired: false,
  lastErrorCode: null,
};

let refreshInFlight: Promise<string> | null = null;

function base64UrlEncode(buffer: Buffer): string {
  return buffer
    .toString('base64')
    .replace(/\+/g, '-')
    .replace(/\//g, '_')
    .replace(/=+$/g, '');
}

function sha256Buffer(input: string): Buffer {
  return crypto.createHash('sha256').update(input, 'utf8').digest();
}

function isValidRedirectUri(raw: string): boolean {
  if (!raw) return false;
  try {
    const parsed = new URL(raw);
    const isHttps = parsed.protocol === 'https:';
    const isLocalHttp =
      parsed.protocol === 'http:' &&
      (parsed.hostname === 'localhost' || parsed.hostname === '127.0.0.1');
    if (!isHttps && !isLocalHttp) return false;
    const normalizedPath = parsed.pathname.replace(/\/+$/, '');
    return normalizedPath === OAUTH_CALLBACK_PATH;
  } catch {
    return false;
  }
}

export function getConfiguredDataSource(): 'demo' | 'google_sheets' {
  return (process.env.CATALOG_DATA_SOURCE || 'demo').trim().toLowerCase() === 'google_sheets'
    ? 'google_sheets'
    : 'demo';
}

export function getActivePreviewSource(): 'demo' | 'google_sheets' {
  if (sessionState.livePreviewActive) return 'google_sheets';
  return getConfiguredDataSource();
}

export function getOAuthConfigSummary(): OAuthConfigSummary {
  const clientId = (process.env.GOOGLE_OAUTH_CLIENT_ID || '').trim();
  const clientSecret = (process.env.GOOGLE_OAUTH_CLIENT_SECRET || '').trim();
  const redirectUri = (process.env.GOOGLE_OAUTH_REDIRECT_URI || '').trim();
  const setupToken = (process.env.CATALOG_OAUTH_SETUP_TOKEN || '').trim();

  const hasClientId = clientId.length > 0;
  const hasClientSecret = clientSecret.length > 0;
  const hasRedirectUri = redirectUri.length > 0;
  const redirectUriValid = isValidRedirectUri(redirectUri);
  const hasSetupToken = setupToken.length > 0;
  const setupTokenStrong = setupToken.length >= MIN_SETUP_TOKEN_LENGTH;

  return {
    hasClientId,
    hasClientSecret,
    hasRedirectUri,
    redirectUriValid,
    hasSetupToken,
    setupTokenStrong,
    readyForSetup:
      hasClientId && hasClientSecret && hasRedirectUri && redirectUriValid && setupTokenStrong,
  };
}

export function getOAuthStatusSnapshot(): OAuthStatusSnapshot {
  return {
    config: getOAuthConfigSummary(),
    configuredDataSource: getConfiguredDataSource(),
    activePreviewSource: getActivePreviewSource(),
    hasInMemorySession: Boolean(sessionState.tokens),
    hasRefreshToken: Boolean(sessionState.tokens?.refreshToken),
    authorizedAt: sessionState.authorizedAt,
    lastValidatedAt: sessionState.lastValidatedAt,
    lastRefreshedAt: sessionState.lastRefreshedAt,
    reauthorizationRequired: sessionState.reauthorizationRequired,
    lastErrorCode: sessionState.lastErrorCode,
    restartRequiresReauth: true,
  };
}

/**
 * Constant-time comparison for CATALOG_OAUTH_SETUP_TOKEN.
 * Compares SHA-256 digests so buffer lengths are always equal (32 bytes)
 * and timing cannot leak expected token length or prefix characters.
 */
export function verifySetupToken(provided: unknown): { ok: boolean; reason?: string } {
  const expected = (process.env.CATALOG_OAUTH_SETUP_TOKEN || '').trim();
  if (!expected) {
    return { ok: false, reason: 'SETUP_TOKEN_NOT_CONFIGURED' };
  }
  if (expected.length < MIN_SETUP_TOKEN_LENGTH) {
    return { ok: false, reason: 'SETUP_TOKEN_TOO_SHORT' };
  }
  if (typeof provided !== 'string') {
    return { ok: false, reason: 'INVALID_TOKEN' };
  }

  const trimmed = provided.trim();
  if (trimmed.length === 0) {
    return { ok: false, reason: 'INVALID_TOKEN' };
  }

  const expectedDigest = sha256Buffer(expected);
  const providedDigest = sha256Buffer(trimmed);
  const equal = crypto.timingSafeEqual(expectedDigest, providedDigest);

  return equal ? { ok: true } : { ok: false, reason: 'INVALID_TOKEN' };
}

/**
 * In-memory sliding-window rate limiter for POST /api/catalog/oauth/setup.
 */
export function checkSetupRateLimit(req: Request): { allowed: boolean; retryAfterSec?: number } {
  const now = Date.now();
  const cutoff = now - RATE_LIMIT_WINDOW_MS;

  // Prune global window
  globalRateHits = globalRateHits.filter((ts) => ts > cutoff);
  if (globalRateHits.length >= RATE_LIMIT_MAX_GLOBAL) {
    const oldest = globalRateHits[0] ?? now;
    return {
      allowed: false,
      retryAfterSec: Math.max(1, Math.ceil((oldest + RATE_LIMIT_WINDOW_MS - now) / 1000)),
    };
  }

  const forwardedFor = req.headers['x-forwarded-for'];
  const rawIp =
    (typeof forwardedFor === 'string' ? forwardedFor.split(',')[0]?.trim() : '') ||
    req.ip ||
    req.socket.remoteAddress ||
    'unknown';

  const existing = (ipRateBuckets.get(rawIp) || []).filter((ts) => ts > cutoff);
  if (existing.length >= RATE_LIMIT_MAX_PER_IP) {
    ipRateBuckets.set(rawIp, existing);
    const oldest = existing[0] ?? now;
    return {
      allowed: false,
      retryAfterSec: Math.max(1, Math.ceil((oldest + RATE_LIMIT_WINDOW_MS - now) / 1000)),
    };
  }

  existing.push(now);
  ipRateBuckets.set(rawIp, existing);
  globalRateHits.push(now);

  // Bounded map cleanup
  if (ipRateBuckets.size > 500) {
    for (const [key, timestamps] of ipRateBuckets.entries()) {
      const fresh = timestamps.filter((ts) => ts > cutoff);
      if (fresh.length === 0) ipRateBuckets.delete(key);
      else ipRateBuckets.set(key, fresh);
    }
  }

  return { allowed: true };
}

function extractOrigin(urlString: string | undefined): string | null {
  if (!urlString) return null;
  const trimmed = urlString.trim();
  if (!trimmed || trimmed === 'null' || trimmed === '*' || trimmed.includes('*')) {
    return null;
  }
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') return null;
    if (!parsed.origin || parsed.origin === 'null') return null;
    return parsed.origin;
  } catch {
    return null;
  }
}

function isExactLoopbackOrigin(origin: string, port: number): boolean {
  const allowed = new Set<string>([
    `http://127.0.0.1:${port}`,
    `http://localhost:${port}`,
  ]);
  if (port === 80) {
    allowed.add('http://127.0.0.1');
    allowed.add('http://localhost');
  }
  return allowed.has(origin);
}

function getConfiguredTrustedOrigins(): Set<string> {
  const origins = new Set<string>();

  const candidates = [
    process.env.APP_URL,
    process.env.GOOGLE_OAUTH_REDIRECT_URI,
    ...(process.env.CATALOG_OAUTH_TRUSTED_ORIGINS || '').split(','),
  ];

  for (const candidate of candidates) {
    const origin = extractOrigin(candidate);
    if (origin) {
      origins.add(origin);
    }
  }

  return origins;
}

/**
 * Strict same-origin verification for POST /api/catalog/oauth/setup.
 * - Rejects cross-site/none/same-site Sec-Fetch-Site when present.
 * - Never accepts missing Origin, Origin: null, or wildcard *.
 * - Requires exact match against BOTH the served request origin AND configured trusted exact origin(s)
 *   (APP_URL, GOOGLE_OAUTH_REDIRECT_URI, optional CATALOG_OAUTH_TRUSTED_ORIGINS), allowing exact
 *   loopback (http://127.0.0.1:<PORT> / http://localhost:<PORT>) only for actual loopback requests.
 */
export function verifyStrictSameOrigin(req: Request): boolean {
  const secFetchSite = req.headers['sec-fetch-site'];
  if (typeof secFetchSite === 'string' && secFetchSite !== 'same-origin') {
    return false;
  }

  const originHeader = req.headers.origin;
  if (typeof originHeader !== 'string') {
    return false;
  }

  const rawOrigin = originHeader.trim();
  if (!rawOrigin || rawOrigin === 'null' || rawOrigin === '*' || rawOrigin.includes('*')) {
    return false;
  }

  const requestOrigin = extractOrigin(rawOrigin);
  // Require strict exact origin formatting (no trailing path/slash/credentials)
  if (!requestOrigin || requestOrigin !== rawOrigin) {
    return false;
  }

  const forwardedHost = req.headers['x-forwarded-host'];
  const host =
    (typeof forwardedHost === 'string' ? forwardedHost.split(',')[0]?.trim() : '') ||
    (typeof req.headers.host === 'string' ? req.headers.host.trim() : '');
  const forwardedProto = req.headers['x-forwarded-proto'];
  const proto =
    (typeof forwardedProto === 'string' ? forwardedProto.split(',')[0]?.trim() : '') ||
    req.protocol ||
    'http';

  const servedOrigin = host ? extractOrigin(`${proto}://${host}`) : null;
  if (!servedOrigin || requestOrigin !== servedOrigin) {
    return false;
  }

  const trustedOrigins = getConfiguredTrustedOrigins();
  if (trustedOrigins.has(requestOrigin)) {
    return true;
  }

  // Permit exact local loopback origin strictly when the request itself arrived on loopback
  const port = Number(process.env.PORT) || 3000;
  return isExactLoopbackOrigin(servedOrigin, port) && requestOrigin === servedOrigin;
}

function pruneExpiredStates(nowMs: number) {
  for (const [stateKey, entry] of pendingStates.entries()) {
    if (entry.expiresAtMs <= nowMs) {
      pendingStates.delete(stateKey);
    }
  }
}

/**
 * Verifies that an authorization URL targets the exact Google OAuth 2.0 endpoint
 * with the exact read-only Sheets scope, PKCE S256, fixed redirect URI, and no leaked secrets.
 */
export function isVerifiedGoogleAuthUrl(rawUrl: string): boolean {
  if (!rawUrl) return false;
  try {
    const parsed = new URL(rawUrl);
    if (parsed.protocol !== 'https:') return false;
    if (parsed.hostname !== 'accounts.google.com') return false;
    if (parsed.pathname !== '/o/oauth2/v2/auth') return false;
    if (parsed.searchParams.get('response_type') !== 'code') return false;
    if (parsed.searchParams.get('scope') !== GOOGLE_SHEETS_READONLY_SCOPE) return false;
    if (parsed.searchParams.get('code_challenge_method') !== 'S256') return false;
    if (!parsed.searchParams.get('state') || !parsed.searchParams.get('code_challenge')) return false;
    const expectedRedirectUri = (process.env.GOOGLE_OAUTH_REDIRECT_URI || '').trim();
    if (!expectedRedirectUri || parsed.searchParams.get('redirect_uri') !== expectedRedirectUri) {
      return false;
    }
    if (
      parsed.searchParams.has('client_secret') ||
      parsed.searchParams.has('setupToken') ||
      parsed.searchParams.has('CATALOG_OAUTH_SETUP_TOKEN')
    ) {
      return false;
    }
    return true;
  } catch {
    return false;
  }
}

/**
 * Creates a single-use short-lived state + PKCE S256 challenge and returns
 * the verified Google OAuth authorization URL.
 */
export function createAuthorizationRedirectUrl(): string {
  const summary = getOAuthConfigSummary();
  if (!summary.hasClientId || !summary.hasClientSecret || !summary.redirectUriValid) {
    throw new Error('OAUTH_CONFIG_INCOMPLETE');
  }

  const clientId = process.env.GOOGLE_OAUTH_CLIENT_ID!.trim();
  const redirectUri = process.env.GOOGLE_OAUTH_REDIRECT_URI!.trim();

  const nowMs = Date.now();
  pruneExpiredStates(nowMs);

  // Bound pending states map so memory stays bounded under repeated setup runs
  if (pendingStates.size >= MAX_PENDING_STATES) {
    const oldestKey = pendingStates.keys().next().value;
    if (oldestKey) pendingStates.delete(oldestKey);
  }

  const state = base64UrlEncode(crypto.randomBytes(32));
  const codeVerifier = base64UrlEncode(crypto.randomBytes(64));
  const codeChallenge = base64UrlEncode(sha256Buffer(codeVerifier));

  pendingStates.set(state, {
    codeVerifier,
    createdAtMs: nowMs,
    expiresAtMs: nowMs + STATE_TTL_MS,
  });

  const params = new URLSearchParams({
    client_id: clientId,
    redirect_uri: redirectUri,
    response_type: 'code',
    scope: GOOGLE_SHEETS_READONLY_SCOPE,
    access_type: 'offline',
    prompt: 'consent select_account',
    state,
    code_challenge: codeChallenge,
    code_challenge_method: 'S256',
  });

  const authUrl = `${GOOGLE_OAUTH_AUTH_ENDPOINT}?${params.toString()}`;
  if (!isVerifiedGoogleAuthUrl(authUrl)) {
    pendingStates.delete(state);
    throw new Error('INVALID_AUTH_URL_GENERATED');
  }

  return authUrl;
}

/**
 * Atomically looks up and deletes a pending OAuth state (single-use, TTL-checked).
 */
export function consumeAuthorizationState(state: string): { codeVerifier: string } | null {
  const nowMs = Date.now();
  pruneExpiredStates(nowMs);

  if (!state || state.length > 256) return null;
  const entry = pendingStates.get(state);
  if (!entry) return null;

  // Always delete immediately so state can never be replayed
  pendingStates.delete(state);

  if (entry.expiresAtMs <= nowMs) {
    return null;
  }

  return { codeVerifier: entry.codeVerifier };
}

interface GoogleTokenResponse {
  access_token?: string;
  refresh_token?: string;
  expires_in?: number;
  scope?: string;
  token_type?: string;
  error?: string;
}

function hasExactSheetsReadonlyScope(scopeValue: string | undefined): boolean {
  if (!scopeValue) return true; // Some refresh responses omit scope when unchanged
  const scopes = scopeValue
    .split(/\s+/)
    .map((s) => s.trim())
    .filter(Boolean);
  return scopes.length === 1 && scopes[0] === GOOGLE_SHEETS_READONLY_SCOPE;
}

/**
 * Exchanges an authorization code + PKCE code_verifier for OAuth tokens server-side.
 * Never logs or returns raw tokens to callers outside the server.
 */
export async function exchangeAuthorizationCode(
  code: string,
  codeVerifier: string
): Promise<OAuthTokenBundle> {
  const clientId = (process.env.GOOGLE_OAUTH_CLIENT_ID || '').trim();
  const clientSecret = (process.env.GOOGLE_OAUTH_CLIENT_SECRET || '').trim();
  const redirectUri = (process.env.GOOGLE_OAUTH_REDIRECT_URI || '').trim();

  if (!clientId || !clientSecret || !isValidRedirectUri(redirectUri)) {
    throw new Error('OAUTH_CONFIG_INCOMPLETE');
  }

  const body = new URLSearchParams({
    grant_type: 'authorization_code',
    code,
    client_id: clientId,
    client_secret: clientSecret,
    redirect_uri: redirectUri,
    code_verifier: codeVerifier,
  });

  const response = await fetch(GOOGLE_OAUTH_TOKEN_ENDPOINT, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/x-www-form-urlencoded',
      Accept: 'application/json',
    },
    body: body.toString(),
    signal: AbortSignal.timeout(GOOGLE_FETCH_TIMEOUT_MS),
  });

  let data: GoogleTokenResponse = {};
  try {
    data = (await response.json()) as GoogleTokenResponse;
  } catch {
    // Non-JSON upstream error
  }

  if (!response.ok || !data.access_token) {
    const errorCode = typeof data.error === 'string' ? data.error : `http_${response.status}`;
    throw new Error(`TOKEN_EXCHANGE_FAILED:${errorCode}`);
  }

  if (data.scope && !hasExactSheetsReadonlyScope(data.scope)) {
    throw new Error('UNEXPECTED_OAUTH_SCOPE');
  }

  const expiresInSec =
    typeof data.expires_in === 'number' && Number.isFinite(data.expires_in) && data.expires_in > 0
      ? data.expires_in
      : 3600;

  return {
    accessToken: data.access_token,
    refreshToken: typeof data.refresh_token === 'string' && data.refresh_token ? data.refresh_token : null,
    expiresAtMs: Date.now() + expiresInSec * 1000,
    scope: data.scope || GOOGLE_SHEETS_READONLY_SCOPE,
  };
}

/**
 * Commits a validated OAuth session into process memory and switches preview source to live.
 * Called ONLY after a successful validation read of the fixed Product Master spreadsheet.
 */
export function commitValidatedLiveSession(tokens: OAuthTokenBundle): void {
  const nowIso = new Date().toISOString();
  // Preserve existing refresh token if Google did not re-issue one on repeat consent
  const refreshToken = tokens.refreshToken || sessionState.tokens?.refreshToken || null;

  sessionState.tokens = {
    accessToken: tokens.accessToken,
    refreshToken,
    expiresAtMs: tokens.expiresAtMs,
    scope: tokens.scope,
  };
  sessionState.livePreviewActive = true;
  sessionState.authorizedAt = nowIso;
  sessionState.lastValidatedAt = nowIso;
  sessionState.lastRefreshedAt = null;
  sessionState.reauthorizationRequired = false;
  sessionState.lastErrorCode = null;
}

/**
 * Clears in-memory OAuth tokens and reverts preview source back to explicit demo mode.
 */
export function revertToDemoMode(): void {
  sessionState.livePreviewActive = false;
  sessionState.tokens = null;
  sessionState.authorizedAt = null;
  sessionState.lastValidatedAt = null;
  sessionState.lastRefreshedAt = null;
  sessionState.reauthorizationRequired = false;
  sessionState.lastErrorCode = null;
}

/**
 * Marks the current live session as requiring reauthorization without silently claiming sync.
 */
export function markLiveSessionUnavailable(errorCode: string, clearTokens = false): void {
  sessionState.reauthorizationRequired = true;
  sessionState.lastErrorCode = errorCode;
  if (clearTokens) {
    sessionState.tokens = null;
  } else if (sessionState.tokens) {
    sessionState.tokens.accessToken = '';
    sessionState.tokens.expiresAtMs = 0;
  }
}

async function performServerTokenRefresh(): Promise<string> {
  const clientId = (process.env.GOOGLE_OAUTH_CLIENT_ID || '').trim();
  const clientSecret = (process.env.GOOGLE_OAUTH_CLIENT_SECRET || '').trim();
  const currentRefreshToken = sessionState.tokens?.refreshToken;

  if (!clientId || !clientSecret) {
    markLiveSessionUnavailable('OAUTH_CONFIG_MISSING', false);
    throw new CatalogLiveUnavailableError(
      'Danh mục trực tiếp tạm thời chưa sẵn sàng do thiếu cấu hình OAuth máy chủ.',
      { code: 'OAUTH_CONFIG_MISSING', reauthorizationRequired: true }
    );
  }

  if (!currentRefreshToken) {
    markLiveSessionUnavailable('MISSING_REFRESH_TOKEN', true);
    throw new CatalogLiveUnavailableError(
      'Phiên đồng bộ Google Sheets đã hết hạn. Vui lòng xác thực lại tại trang cài đặt OAuth.',
      { code: 'MISSING_REFRESH_TOKEN', reauthorizationRequired: true }
    );
  }

  const body = new URLSearchParams({
    grant_type: 'refresh_token',
    refresh_token: currentRefreshToken,
    client_id: clientId,
    client_secret: clientSecret,
  });

  let response: Response;
  try {
    response = await fetch(GOOGLE_OAUTH_TOKEN_ENDPOINT, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/x-www-form-urlencoded',
        Accept: 'application/json',
      },
      body: body.toString(),
      signal: AbortSignal.timeout(GOOGLE_FETCH_TIMEOUT_MS),
    });
  } catch {
    markLiveSessionUnavailable('TOKEN_REFRESH_NETWORK_ERROR', false);
    throw new CatalogLiveUnavailableError(
      'Không thể làm mới phiên Google Sheets lúc này. Danh mục trực tiếp tạm thời không khả dụng.',
      { code: 'TOKEN_REFRESH_NETWORK_ERROR', reauthorizationRequired: false }
    );
  }

  let data: GoogleTokenResponse = {};
  try {
    data = (await response.json()) as GoogleTokenResponse;
  } catch {
    // Non-JSON response
  }

  if (!response.ok || !data.access_token) {
    const errCode = typeof data.error === 'string' ? data.error : `http_${response.status}`;
    const revoked = errCode === 'invalid_grant' || response.status === 400 || response.status === 401;
    markLiveSessionUnavailable(`TOKEN_REFRESH_${errCode}`, revoked);
    throw new CatalogLiveUnavailableError(
      'Làm mới phiên Google Sheets thất bại. Vui lòng xác thực lại để khôi phục danh mục trực tiếp.',
      { code: 'TOKEN_REFRESH_FAILED', reauthorizationRequired: true }
    );
  }

  const expiresInSec =
    typeof data.expires_in === 'number' && Number.isFinite(data.expires_in) && data.expires_in > 0
      ? data.expires_in
      : 3600;

  sessionState.tokens = {
    accessToken: data.access_token,
    refreshToken:
      typeof data.refresh_token === 'string' && data.refresh_token
        ? data.refresh_token
        : currentRefreshToken,
    expiresAtMs: Date.now() + expiresInSec * 1000,
    scope: data.scope || sessionState.tokens?.scope || GOOGLE_SHEETS_READONLY_SCOPE,
  };
  sessionState.lastRefreshedAt = new Date().toISOString();
  sessionState.reauthorizationRequired = false;
  sessionState.lastErrorCode = null;

  return sessionState.tokens.accessToken;
}

/**
 * Returns a valid in-memory access token for live Google Sheets reads,
 * refreshing server-side automatically if expired or nearing expiry.
 */
export async function getValidLiveAccessToken(forceRefreshToken = false): Promise<string> {
  if (!sessionState.tokens) {
    sessionState.reauthorizationRequired = true;
    throw new CatalogLiveUnavailableError(
      'Chế độ dữ liệu trực tiếp cần được xác thực OAuth trên máy chủ (khởi động lại máy chủ sẽ cần xác thực lại).',
      { code: 'OAUTH_NOT_AUTHORIZED', reauthorizationRequired: true }
    );
  }

  const now = Date.now();
  const isAccessTokenFresh =
    !forceRefreshToken &&
    Boolean(sessionState.tokens.accessToken) &&
    sessionState.tokens.expiresAtMs - TOKEN_EXPIRY_BUFFER_MS > now;

  if (isAccessTokenFresh) {
    return sessionState.tokens.accessToken;
  }

  // Deduplicate concurrent refresh calls
  if (!refreshInFlight) {
    refreshInFlight = performServerTokenRefresh().finally(() => {
      refreshInFlight = null;
    });
  }

  return refreshInFlight;
}
