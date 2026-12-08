import crypto from 'crypto';
import type { Request } from 'express';
import {
  GOOGLE_OAUTH_AUTH_ENDPOINT,
  GOOGLE_OAUTH_TOKEN_ENDPOINT,
  OAUTH_CALLBACK_PATH,
  getOAuthConfigSummary,
} from './googleOAuth';

/**
 * Server-only Google OAuth 2.0 (Authorization Code + PKCE S256 + HMAC-SHA256 Signed State)
 * manager exclusively for private Google Drive image sync.
 *
 * Security invariants:
 * - Strictly separate from Google Sheets OAuth tokens and session state.
 * - Scopes: `openid email https://www.googleapis.com/auth/drive.readonly` (no write, no Sheets).
 * - Owner-only identity gate: verifies via Google OIDC UserInfo (and id_token if present)
 *   that `email_verified === true` AND `email === 'kaylinn114@gmail.com'`.
 * - Verifies read access to restricted root folder `1SA1NXvubygojHa6F3FxJaVp51TxrRiV4`
 *   before committing tokens.
 * - Tokens live strictly in server process memory (never written to disk, cookies, logs, or responses).
 */

export const RESTRICTED_DRIVE_ROOT_FOLDER_ID = '1SA1NXvubygojHa6F3FxJaVp51TxrRiV4';
export const DRIVE_OWNER_EMAIL = 'kaylinn114@gmail.com';

export const GOOGLE_DRIVE_READONLY_SCOPE = 'https://www.googleapis.com/auth/drive.readonly';
export const GOOGLE_DRIVE_OAUTH_SCOPES = ['openid', 'email', GOOGLE_DRIVE_READONLY_SCOPE] as const;
export const GOOGLE_DRIVE_OAUTH_SCOPE_STRING = GOOGLE_DRIVE_OAUTH_SCOPES.join(' ');

const GOOGLE_USERINFO_EMAIL_SCOPE = 'https://www.googleapis.com/auth/userinfo.email';
const GOOGLE_USERINFO_ENDPOINT = 'https://openidconnect.googleapis.com/v1/userinfo';
const GOOGLE_DRIVE_FILES_API = 'https://www.googleapis.com/drive/v3/files';

export const DRIVE_OAUTH_SETUP_PATH = '/api/catalog/drive/oauth/setup';
export const DRIVE_OAUTH_CALLBACK_PATH = '/api/catalog/drive/oauth/callback';
export const EMBEDDED_DRIVE_OAUTH_SETUP_PATH = '/catalog-drive-oauth-setup';

const STATE_TTL_MS = 5 * 60 * 1000; // 5 minutes
const MAX_PENDING_DRIVE_STATES = 50;
const TOKEN_EXPIRY_BUFFER_MS = 60 * 1000;
const GOOGLE_FETCH_TIMEOUT_MS = 10_000;

// Ephemeral in-memory HMAC key for signing Drive OAuth state tokens
const DRIVE_STATE_SIGNING_KEY = crypto.randomBytes(32);

export class DriveMediaUnavailableError extends Error {
  readonly statusCode: number;
  readonly code: string;
  readonly reauthorizationRequired: boolean;

  constructor(
    message: string,
    options: { statusCode?: number; code?: string; reauthorizationRequired?: boolean } = {}
  ) {
    super(message);
    this.name = 'DriveMediaUnavailableError';
    this.statusCode = options.statusCode ?? 503;
    this.code = options.code ?? 'DRIVE_MEDIA_UNAVAILABLE';
    this.reauthorizationRequired = options.reauthorizationRequired ?? false;
  }
}

export interface DriveTokenBundle {
  accessToken: string;
  refreshToken: string | null;
  expiresAtMs: number;
  scope: string;
  idToken?: string;
}

interface PendingDriveAuthState {
  jti: string;
  codeVerifier: string;
  redirectUri: string;
  createdAtMs: number;
  expiresAtMs: number;
}

interface DriveSessionState {
  tokens: DriveTokenBundle | null;
  ownerEmail: string | null;
  authorizedAt: string | null;
  lastValidatedAt: string | null;
  lastRefreshedAt: string | null;
  reauthorizationRequired: boolean;
  lastErrorCode: string | null;
}

export interface DriveOAuthConfigSummary {
  hasClientId: boolean;
  hasClientSecret: boolean;
  hasSetupToken: boolean;
  setupTokenStrong: boolean;
  hasDedicatedRedirectUri: boolean;
  redirectUriValid: boolean;
  usingSharedSheetsCallback: boolean;
  readyForSetup: boolean;
}

export interface DriveOAuthStatusSnapshot {
  config: DriveOAuthConfigSummary;
  hasInMemorySession: boolean;
  hasRefreshToken: boolean;
  ownerEmail: string | null;
  restrictedRootFolderId: string;
  authorizedAt: string | null;
  lastValidatedAt: string | null;
  lastRefreshedAt: string | null;
  reauthorizationRequired: boolean;
  lastErrorCode: string | null;
  restartRequiresReauth: true;
}

const pendingDriveStates = new Map<string, PendingDriveAuthState>();

const driveSessionState: DriveSessionState = {
  tokens: null,
  ownerEmail: null,
  authorizedAt: null,
  lastValidatedAt: null,
  lastRefreshedAt: null,
  reauthorizationRequired: false,
  lastErrorCode: null,
};

let driveRefreshInFlight: Promise<string> | null = null;

function base64UrlEncode(buffer: Buffer): string {
  return buffer
    .toString('base64')
    .replace(/\+/g, '-')
    .replace(/\//g, '_')
    .replace(/=+$/g, '');
}

function base64UrlDecode(encoded: string): Buffer | null {
  if (!encoded || !/^[A-Za-z0-9_-]+$/.test(encoded)) return null;
  const padLen = (4 - (encoded.length % 4)) % 4;
  const padded = encoded.replace(/-/g, '+').replace(/_/g, '/') + '='.repeat(padLen);
  try {
    return Buffer.from(padded, 'base64');
  } catch {
    return null;
  }
}

function sha256Buffer(input: string): Buffer {
  return crypto.createHash('sha256').update(input, 'utf8').digest();
}

function isValidCallbackUrl(raw: string, expectedPath: string): boolean {
  if (!raw) return false;
  try {
    const parsed = new URL(raw);
    const isHttps = parsed.protocol === 'https:';
    const isLocalHttp =
      parsed.protocol === 'http:' &&
      (parsed.hostname === 'localhost' || parsed.hostname === '127.0.0.1');
    if (!isHttps && !isLocalHttp) return false;
    const normalizedPath = parsed.pathname.replace(/\/+$/, '');
    return normalizedPath === expectedPath;
  } catch {
    return false;
  }
}

function resolveDriveRedirectUri(): {
  redirectUri: string;
  valid: boolean;
  hasDedicated: boolean;
  usingSharedSheetsCallback: boolean;
} {
  const dedicated = (process.env.GOOGLE_DRIVE_OAUTH_REDIRECT_URI || '').trim();
  if (dedicated) {
    return {
      redirectUri: dedicated,
      valid: isValidCallbackUrl(dedicated, DRIVE_OAUTH_CALLBACK_PATH),
      hasDedicated: true,
      usingSharedSheetsCallback: false,
    };
  }

  const sharedSheetsUri = (process.env.GOOGLE_OAUTH_REDIRECT_URI || '').trim();
  if (sharedSheetsUri) {
    return {
      redirectUri: sharedSheetsUri,
      valid: isValidCallbackUrl(sharedSheetsUri, OAUTH_CALLBACK_PATH),
      hasDedicated: false,
      usingSharedSheetsCallback: true,
    };
  }

  return {
    redirectUri: '',
    valid: false,
    hasDedicated: false,
    usingSharedSheetsCallback: false,
  };
}

export function getDriveOAuthConfigSummary(): DriveOAuthConfigSummary {
  const sheetsCfg = getOAuthConfigSummary();
  const redirectInfo = resolveDriveRedirectUri();

  return {
    hasClientId: sheetsCfg.hasClientId,
    hasClientSecret: sheetsCfg.hasClientSecret,
    hasSetupToken: sheetsCfg.hasSetupToken,
    setupTokenStrong: sheetsCfg.setupTokenStrong,
    hasDedicatedRedirectUri: redirectInfo.hasDedicated,
    redirectUriValid: redirectInfo.valid,
    usingSharedSheetsCallback: redirectInfo.usingSharedSheetsCallback,
    readyForSetup:
      sheetsCfg.hasClientId &&
      sheetsCfg.hasClientSecret &&
      sheetsCfg.setupTokenStrong &&
      redirectInfo.valid,
  };
}

export function getDriveOAuthStatusSnapshot(): DriveOAuthStatusSnapshot {
  return {
    config: getDriveOAuthConfigSummary(),
    hasInMemorySession: Boolean(driveSessionState.tokens),
    hasRefreshToken: Boolean(driveSessionState.tokens?.refreshToken),
    ownerEmail: driveSessionState.ownerEmail,
    restrictedRootFolderId: RESTRICTED_DRIVE_ROOT_FOLDER_ID,
    authorizedAt: driveSessionState.authorizedAt,
    lastValidatedAt: driveSessionState.lastValidatedAt,
    lastRefreshedAt: driveSessionState.lastRefreshedAt,
    reauthorizationRequired: driveSessionState.reauthorizationRequired,
    lastErrorCode: driveSessionState.lastErrorCode,
    restartRequiresReauth: true,
  };
}

function pruneExpiredDriveStates(nowMs: number): void {
  for (const [key, entry] of pendingDriveStates.entries()) {
    if (entry.expiresAtMs <= nowMs) {
      pendingDriveStates.delete(key);
    }
  }
}

interface SignedDriveStatePayload {
  jti: string;
  flow: 'drive';
  iat: number;
  exp: number;
}

function signDriveState(payload: SignedDriveStatePayload): string {
  const payloadB64 = base64UrlEncode(Buffer.from(JSON.stringify(payload), 'utf8'));
  const sig = crypto
    .createHmac('sha256', DRIVE_STATE_SIGNING_KEY)
    .update(payloadB64, 'utf8')
    .digest();
  return `${payloadB64}.${base64UrlEncode(sig)}`;
}

function verifyDriveStateSignature(rawState: string): SignedDriveStatePayload | null {
  if (!rawState || rawState.length > 512) return null;
  const parts = rawState.split('.');
  if (parts.length !== 2) return null;
  const [payloadB64, sigB64] = parts;
  if (!payloadB64 || !sigB64) return null;

  const providedSig = base64UrlDecode(sigB64);
  if (!providedSig) return null;

  const expectedSig = crypto
    .createHmac('sha256', DRIVE_STATE_SIGNING_KEY)
    .update(payloadB64, 'utf8')
    .digest();

  if (providedSig.length !== expectedSig.length) return null;
  if (!crypto.timingSafeEqual(providedSig, expectedSig)) return null;

  const payloadBuf = base64UrlDecode(payloadB64);
  if (!payloadBuf) return null;

  try {
    const parsed = JSON.parse(payloadBuf.toString('utf8')) as Partial<SignedDriveStatePayload>;
    if (
      parsed.flow !== 'drive' ||
      typeof parsed.jti !== 'string' ||
      !parsed.jti ||
      typeof parsed.iat !== 'number' ||
      typeof parsed.exp !== 'number'
    ) {
      return null;
    }
    return parsed as SignedDriveStatePayload;
  } catch {
    return null;
  }
}

/**
 * Checks whether an incoming OAuth state string is a valid HMAC-signed Drive state token.
 * Used when the shared callback path dispatches Drive vs Sheets flows safely.
 */
export function isSignedDriveState(rawState: string): boolean {
  return verifyDriveStateSignature(rawState) !== null;
}

export function isVerifiedDriveGoogleAuthUrl(rawUrl: string): boolean {
  if (!rawUrl) return false;
  try {
    const parsed = new URL(rawUrl);
    if (parsed.protocol !== 'https:') return false;
    if (parsed.hostname !== 'accounts.google.com') return false;
    if (parsed.pathname !== '/o/oauth2/v2/auth') return false;
    if (parsed.searchParams.get('response_type') !== 'code') return false;
    if (parsed.searchParams.get('scope') !== GOOGLE_DRIVE_OAUTH_SCOPE_STRING) return false;
    if (parsed.searchParams.get('code_challenge_method') !== 'S256') return false;
    if (!parsed.searchParams.get('state') || !parsed.searchParams.get('code_challenge')) return false;

    const redirectInfo = resolveDriveRedirectUri();
    if (!redirectInfo.valid || parsed.searchParams.get('redirect_uri') !== redirectInfo.redirectUri) {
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

export function createDriveAuthorizationRedirectUrl(): string {
  const summary = getDriveOAuthConfigSummary();
  const redirectInfo = resolveDriveRedirectUri();
  if (!summary.hasClientId || !summary.hasClientSecret || !redirectInfo.valid) {
    throw new Error('DRIVE_OAUTH_CONFIG_INCOMPLETE');
  }

  const clientId = process.env.GOOGLE_OAUTH_CLIENT_ID!.trim();
  const nowMs = Date.now();
  pruneExpiredDriveStates(nowMs);

  if (pendingDriveStates.size >= MAX_PENDING_DRIVE_STATES) {
    const oldestKey = pendingDriveStates.keys().next().value;
    if (oldestKey) pendingDriveStates.delete(oldestKey);
  }

  const jti = base64UrlEncode(crypto.randomBytes(24));
  const codeVerifier = base64UrlEncode(crypto.randomBytes(64));
  const codeChallenge = base64UrlEncode(sha256Buffer(codeVerifier));
  const expiresAtMs = nowMs + STATE_TTL_MS;

  const signedState = signDriveState({
    jti,
    flow: 'drive',
    iat: nowMs,
    exp: expiresAtMs,
  });

  pendingDriveStates.set(jti, {
    jti,
    codeVerifier,
    redirectUri: redirectInfo.redirectUri,
    createdAtMs: nowMs,
    expiresAtMs,
  });

  const params = new URLSearchParams({
    client_id: clientId,
    redirect_uri: redirectInfo.redirectUri,
    response_type: 'code',
    scope: GOOGLE_DRIVE_OAUTH_SCOPE_STRING,
    access_type: 'offline',
    prompt: 'consent select_account',
    login_hint: DRIVE_OWNER_EMAIL,
    state: signedState,
    code_challenge: codeChallenge,
    code_challenge_method: 'S256',
  });

  const authUrl = `${GOOGLE_OAUTH_AUTH_ENDPOINT}?${params.toString()}`;
  if (!isVerifiedDriveGoogleAuthUrl(authUrl)) {
    pendingDriveStates.delete(jti);
    throw new Error('INVALID_DRIVE_AUTH_URL_GENERATED');
  }

  return authUrl;
}

export function consumeDriveAuthorizationState(
  rawState: string
): { codeVerifier: string; redirectUri: string } | null {
  const nowMs = Date.now();
  pruneExpiredDriveStates(nowMs);

  const verifiedPayload = verifyDriveStateSignature(rawState);
  if (!verifiedPayload) return null;

  const entry = pendingDriveStates.get(verifiedPayload.jti);
  if (!entry) return null;

  // Always delete immediately so state can never be replayed
  pendingDriveStates.delete(verifiedPayload.jti);

  if (verifiedPayload.exp <= nowMs || entry.expiresAtMs <= nowMs) {
    return null;
  }

  return {
    codeVerifier: entry.codeVerifier,
    redirectUri: entry.redirectUri,
  };
}

interface GoogleDriveTokenResponse {
  access_token?: string;
  refresh_token?: string;
  expires_in?: number;
  scope?: string;
  id_token?: string;
  error?: string;
}

function hasExactDriveReadonlyScopes(scopeValue: string | undefined): boolean {
  if (!scopeValue) return false;
  const scopes = scopeValue
    .split(/\s+/)
    .map((s) => s.trim())
    .filter(Boolean);

  if (scopes.length === 0) return false;

  const allowedSet = new Set([
    'openid',
    'email',
    GOOGLE_USERINFO_EMAIL_SCOPE,
    GOOGLE_DRIVE_READONLY_SCOPE,
  ]);

  for (const scope of scopes) {
    if (!allowedSet.has(scope)) {
      return false;
    }
  }

  const scopeSet = new Set(scopes);
  const hasDrive = scopeSet.has(GOOGLE_DRIVE_READONLY_SCOPE);
  const hasOpenId = scopeSet.has('openid');
  const hasEmail = scopeSet.has('email') || scopeSet.has(GOOGLE_USERINFO_EMAIL_SCOPE);

  return hasDrive && hasOpenId && hasEmail;
}

export async function exchangeDriveAuthorizationCode(
  code: string,
  codeVerifier: string,
  redirectUri: string
): Promise<DriveTokenBundle> {
  const clientId = (process.env.GOOGLE_OAUTH_CLIENT_ID || '').trim();
  const clientSecret = (process.env.GOOGLE_OAUTH_CLIENT_SECRET || '').trim();

  if (!clientId || !clientSecret || !redirectUri) {
    throw new Error('DRIVE_OAUTH_CONFIG_INCOMPLETE');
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

  let data: GoogleDriveTokenResponse = {};
  try {
    data = (await response.json()) as GoogleDriveTokenResponse;
  } catch {
    // Non-JSON error
  }

  if (!response.ok || !data.access_token) {
    const errorCode = typeof data.error === 'string' ? data.error : `http_${response.status}`;
    throw new Error(`DRIVE_TOKEN_EXCHANGE_FAILED:${errorCode}`);
  }

  if (!hasExactDriveReadonlyScopes(data.scope)) {
    throw new Error('UNEXPECTED_DRIVE_OAUTH_SCOPE');
  }

  const expiresInSec =
    typeof data.expires_in === 'number' && Number.isFinite(data.expires_in) && data.expires_in > 0
      ? data.expires_in
      : 3600;

  return {
    accessToken: data.access_token,
    refreshToken:
      typeof data.refresh_token === 'string' && data.refresh_token ? data.refresh_token : null,
    expiresAtMs: Date.now() + expiresInSec * 1000,
    scope: data.scope || GOOGLE_DRIVE_OAUTH_SCOPE_STRING,
    idToken: typeof data.id_token === 'string' ? data.id_token : undefined,
  };
}

interface OidcUserInfoResponse {
  sub?: string;
  email?: string;
  email_verified?: boolean;
}

interface DriveFolderProbeResponse {
  id?: string;
  name?: string;
  mimeType?: string;
  trashed?: boolean;
}

function decodeUnverifiedJwtClaims(jwt: string): { email?: string; email_verified?: boolean } | null {
  const parts = jwt.split('.');
  if (parts.length !== 3) return null;
  const payloadBuf = base64UrlDecode(parts[1]);
  if (!payloadBuf) return null;
  try {
    return JSON.parse(payloadBuf.toString('utf8')) as {
      email?: string;
      email_verified?: boolean;
    };
  } catch {
    return null;
  }
}

/**
 * Verifies Google identity via OIDC UserInfo (plus id_token consistency if returned)
 * is strictly verified email `kaylinn114@gmail.com`, and confirms read-only access
 * to restricted root folder `1SA1NXvubygojHa6F3FxJaVp51TxrRiV4`.
 */
export async function verifyDriveOwnerAndRootFolder(tokens: DriveTokenBundle): Promise<{
  email: string;
  rootFolderId: string;
}> {
  let userInfoRes: Response;
  try {
    userInfoRes = await fetch(GOOGLE_USERINFO_ENDPOINT, {
      method: 'GET',
      headers: {
        Authorization: `Bearer ${tokens.accessToken}`,
        Accept: 'application/json',
      },
      signal: AbortSignal.timeout(GOOGLE_FETCH_TIMEOUT_MS),
    });
  } catch {
    throw new DriveMediaUnavailableError(
      'Không thể xác minh danh tính Google cho quyền đọc Drive lúc này.',
      { statusCode: 502, code: 'DRIVE_USERINFO_NETWORK_ERROR', reauthorizationRequired: false }
    );
  }

  let userInfo: OidcUserInfoResponse = {};
  try {
    userInfo = (await userInfoRes.json()) as OidcUserInfoResponse;
  } catch {
    userInfo = {};
  }

  if (!userInfoRes.ok) {
    throw new DriveMediaUnavailableError(
      'Xác thực danh tính Google cho Drive thất bại.',
      { statusCode: 403, code: 'DRIVE_USERINFO_REJECTED', reauthorizationRequired: true }
    );
  }

  const normalizedEmail =
    typeof userInfo.email === 'string' ? userInfo.email.trim().toLowerCase() : '';

  if (userInfo.email_verified !== true || normalizedEmail !== DRIVE_OWNER_EMAIL) {
    throw new DriveMediaUnavailableError(
      `Tài khoản Google không khớp chủ sở hữu được phép (${DRIVE_OWNER_EMAIL}).`,
      { statusCode: 403, code: 'DRIVE_OWNER_MISMATCH', reauthorizationRequired: true }
    );
  }

  if (tokens.idToken) {
    const claims = decodeUnverifiedJwtClaims(tokens.idToken);
    const idEmail = typeof claims?.email === 'string' ? claims.email.trim().toLowerCase() : '';
    if (!claims || claims.email_verified !== true || idEmail !== DRIVE_OWNER_EMAIL) {
      throw new DriveMediaUnavailableError(
        `Thông tin id_token không khớp chủ sở hữu được phép (${DRIVE_OWNER_EMAIL}).`,
        { statusCode: 403, code: 'DRIVE_ID_TOKEN_MISMATCH', reauthorizationRequired: true }
      );
    }
  }

  // Probe restricted root folder access before committing session
  const probeUrl = `${GOOGLE_DRIVE_FILES_API}/${encodeURIComponent(
    RESTRICTED_DRIVE_ROOT_FOLDER_ID
  )}?fields=id,name,mimeType,trashed&supportsAllDrives=true`;

  let folderRes: Response;
  try {
    folderRes = await fetch(probeUrl, {
      method: 'GET',
      headers: {
        Authorization: `Bearer ${tokens.accessToken}`,
        Accept: 'application/json',
      },
      signal: AbortSignal.timeout(GOOGLE_FETCH_TIMEOUT_MS),
    });
  } catch {
    throw new DriveMediaUnavailableError(
      'Không thể kiểm tra thư mục gốc Google Drive được chỉ định.',
      { statusCode: 502, code: 'DRIVE_ROOT_PROBE_NETWORK_ERROR', reauthorizationRequired: false }
    );
  }

  let folderMeta: DriveFolderProbeResponse = {};
  try {
    folderMeta = (await folderRes.json()) as DriveFolderProbeResponse;
  } catch {
    folderMeta = {};
  }

  if (
    !folderRes.ok ||
    folderMeta.id !== RESTRICTED_DRIVE_ROOT_FOLDER_ID ||
    folderMeta.trashed === true ||
    folderMeta.mimeType !== 'application/vnd.google-apps.folder'
  ) {
    throw new DriveMediaUnavailableError(
      'Tài khoản này không có quyền truy cập thư mục Google Drive gốc được chỉ định.',
      { statusCode: 403, code: 'DRIVE_ROOT_FOLDER_INACCESSIBLE', reauthorizationRequired: true }
    );
  }

  return {
    email: DRIVE_OWNER_EMAIL,
    rootFolderId: RESTRICTED_DRIVE_ROOT_FOLDER_ID,
  };
}

export function commitValidatedDriveSession(tokens: DriveTokenBundle, ownerEmail: string): void {
  const nowIso = new Date().toISOString();
  const refreshToken = tokens.refreshToken || driveSessionState.tokens?.refreshToken || null;

  driveSessionState.tokens = {
    accessToken: tokens.accessToken,
    refreshToken,
    expiresAtMs: tokens.expiresAtMs,
    scope: tokens.scope,
  };
  driveSessionState.ownerEmail = ownerEmail;
  driveSessionState.authorizedAt = nowIso;
  driveSessionState.lastValidatedAt = nowIso;
  driveSessionState.lastRefreshedAt = null;
  driveSessionState.reauthorizationRequired = false;
  driveSessionState.lastErrorCode = null;
}

export function disconnectDriveSession(): void {
  driveSessionState.tokens = null;
  driveSessionState.ownerEmail = null;
  driveSessionState.authorizedAt = null;
  driveSessionState.lastValidatedAt = null;
  driveSessionState.lastRefreshedAt = null;
  driveSessionState.reauthorizationRequired = false;
  driveSessionState.lastErrorCode = null;
}

export function markDriveSessionUnavailable(errorCode: string, clearTokens = false): void {
  driveSessionState.reauthorizationRequired = true;
  driveSessionState.lastErrorCode = errorCode;
  if (clearTokens) {
    driveSessionState.tokens = null;
    driveSessionState.ownerEmail = null;
  } else if (driveSessionState.tokens) {
    driveSessionState.tokens.accessToken = '';
    driveSessionState.tokens.expiresAtMs = 0;
  }
}

async function performDriveTokenRefresh(): Promise<string> {
  const clientId = (process.env.GOOGLE_OAUTH_CLIENT_ID || '').trim();
  const clientSecret = (process.env.GOOGLE_OAUTH_CLIENT_SECRET || '').trim();
  const currentRefreshToken = driveSessionState.tokens?.refreshToken;

  if (!clientId || !clientSecret) {
    markDriveSessionUnavailable('DRIVE_OAUTH_CONFIG_MISSING', false);
    throw new DriveMediaUnavailableError(
      'Cấu hình Drive OAuth trên máy chủ chưa đầy đủ.',
      { statusCode: 503, code: 'DRIVE_OAUTH_CONFIG_MISSING', reauthorizationRequired: true }
    );
  }

  if (!currentRefreshToken) {
    markDriveSessionUnavailable('DRIVE_MISSING_REFRESH_TOKEN', true);
    throw new DriveMediaUnavailableError(
      'Phiên Google Drive đã hết hạn. Vui lòng xác thực lại.',
      { statusCode: 401, code: 'DRIVE_MISSING_REFRESH_TOKEN', reauthorizationRequired: true }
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
    markDriveSessionUnavailable('DRIVE_TOKEN_REFRESH_NETWORK_ERROR', false);
    throw new DriveMediaUnavailableError(
      'Không thể làm mới phiên Google Drive lúc này.',
      { statusCode: 503, code: 'DRIVE_TOKEN_REFRESH_NETWORK_ERROR', reauthorizationRequired: false }
    );
  }

  let data: GoogleDriveTokenResponse = {};
  try {
    data = (await response.json()) as GoogleDriveTokenResponse;
  } catch {
    // Non-JSON response
  }

  if (!response.ok || !data.access_token) {
    const errCode = typeof data.error === 'string' ? data.error : `http_${response.status}`;
    const revoked = errCode === 'invalid_grant' || response.status === 400 || response.status === 401;
    markDriveSessionUnavailable(`DRIVE_TOKEN_REFRESH_${errCode}`, revoked);
    throw new DriveMediaUnavailableError(
      'Làm mới phiên Google Drive thất bại. Vui lòng xác thực lại.',
      { statusCode: 401, code: 'DRIVE_TOKEN_REFRESH_FAILED', reauthorizationRequired: true }
    );
  }

  if (data.scope && !hasExactDriveReadonlyScopes(data.scope)) {
    markDriveSessionUnavailable('UNEXPECTED_DRIVE_OAUTH_SCOPE', true);
    throw new DriveMediaUnavailableError(
      'Phạm vi quyền Google Drive không khớp cấu hình cho phép.',
      { statusCode: 403, code: 'UNEXPECTED_DRIVE_OAUTH_SCOPE', reauthorizationRequired: true }
    );
  }

  const expiresInSec =
    typeof data.expires_in === 'number' && Number.isFinite(data.expires_in) && data.expires_in > 0
      ? data.expires_in
      : 3600;

  driveSessionState.tokens = {
    accessToken: data.access_token,
    refreshToken:
      typeof data.refresh_token === 'string' && data.refresh_token
        ? data.refresh_token
        : currentRefreshToken,
    expiresAtMs: Date.now() + expiresInSec * 1000,
    scope: data.scope || driveSessionState.tokens?.scope || GOOGLE_DRIVE_OAUTH_SCOPE_STRING,
  };
  driveSessionState.lastRefreshedAt = new Date().toISOString();
  driveSessionState.reauthorizationRequired = false;
  driveSessionState.lastErrorCode = null;

  return driveSessionState.tokens.accessToken;
}

export async function getValidDriveAccessToken(forceRefreshToken = false): Promise<string> {
  if (!driveSessionState.tokens || driveSessionState.ownerEmail !== DRIVE_OWNER_EMAIL) {
    driveSessionState.reauthorizationRequired = true;
    throw new DriveMediaUnavailableError(
      'Cần xác thực Drive OAuth của chủ sở hữu để tải ảnh riêng tư.',
      { statusCode: 401, code: 'DRIVE_OAUTH_NOT_AUTHORIZED', reauthorizationRequired: true }
    );
  }

  const now = Date.now();
  const isAccessTokenFresh =
    !forceRefreshToken &&
    Boolean(driveSessionState.tokens.accessToken) &&
    driveSessionState.tokens.expiresAtMs - TOKEN_EXPIRY_BUFFER_MS > now;

  if (isAccessTokenFresh) {
    return driveSessionState.tokens.accessToken;
  }

  if (!driveRefreshInFlight) {
    driveRefreshInFlight = performDriveTokenRefresh().finally(() => {
      driveRefreshInFlight = null;
    });
  }

  return driveRefreshInFlight;
}

export function hasActiveDriveSession(): boolean {
  return Boolean(driveSessionState.tokens && driveSessionState.ownerEmail === DRIVE_OWNER_EMAIL);
}

export function verifyDriveCallbackRequestQuery(req: Request): {
  oauthError: string;
  state: string;
  code: string;
} {
  return {
    oauthError: typeof req.query.error === 'string' ? req.query.error : '',
    state: typeof req.query.state === 'string' ? req.query.state : '',
    code: typeof req.query.code === 'string' ? req.query.code : '',
  };
}
