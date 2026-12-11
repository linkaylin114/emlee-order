import { readPicksOrder, savePicksOrder } from './server/picksOrder';
import { manageOnlineOrders, manageProcurement, submitOnlineOrder } from './server/onlineOrders';
import { initializeSupabaseCatalog, saveCatalogChange } from './server/supabaseCatalogStorage';
import { getSellingPriceSettings, saveSellingPriceSettings } from './server/sellingPriceSettings';
import { translateCatalogFields } from './server/productTranslation';
import { driveFolderId, inspectPublicDriveFolder, readPublicDriveProductHtml } from './server/driveFolderImport';
import { getAdminWebConfig, requireGoogleAdmin } from './server/adminAuth';
import type { CatalogPayload } from './src/types/catalog';
import { DEMO_COLLECTIONS } from './src/data/demoCatalog';
import { editorImageDirectory } from './server/catalogEditorMedia';
import { getStoreCategories, saveStoreCategory } from './server/storeCategoryService';
import { categorizeStoreCatalog } from './src/data/storeCategories';
import 'dotenv/config';
import crypto from 'crypto';
import express, { type NextFunction, type Request, type Response } from 'express';
import path from 'path';
import { fileURLToPath } from 'url';
import { createServer as createViteServer } from 'vite';
import {
  getCatalog,
  getSchemaDocumentation,
  invalidateCatalogCache,
  primeLiveCatalogCache,
  resolveCatalogMediaDriveFileId,
} from './server/catalogService';
import {
  clearDriveVerificationCache,
  verifyAndStreamCatalogDriveImage,
} from './server/driveMediaService';
import {
  DRIVE_OAUTH_CALLBACK_PATH,
  DRIVE_OAUTH_SETUP_PATH,
  DRIVE_OWNER_EMAIL,
  DriveMediaUnavailableError,
  EMBEDDED_DRIVE_OAUTH_SETUP_PATH,
  GOOGLE_DRIVE_OAUTH_SCOPE_STRING,
  RESTRICTED_DRIVE_ROOT_FOLDER_ID,
  commitValidatedDriveSession,
  consumeDriveAuthorizationState,
  createDriveAuthorizationRedirectUrl,
  disconnectDriveSession,
  exchangeDriveAuthorizationCode,
  getDriveOAuthStatusSnapshot,
  isSignedDriveState,
  isVerifiedDriveGoogleAuthUrl,
  verifyDriveCallbackRequestQuery,
  verifyDriveOwnerAndRootFolder,
} from './server/googleDriveOAuth';
import {
  CatalogLiveUnavailableError,
  EMBEDDED_OAUTH_SETUP_PATH,
  GOOGLE_SHEETS_READONLY_SCOPE,
  OAUTH_CALLBACK_PATH,
  OAUTH_SETUP_PATH,
  checkSetupRateLimit,
  commitValidatedLiveSession,
  consumeAuthorizationState,
  createAuthorizationRedirectUrl,
  exchangeAuthorizationCode,
  getOAuthStatusSnapshot,
  isVerifiedGoogleAuthUrl,
  revertToDemoMode,
  verifySetupToken,
  verifyStrictSameOrigin,
} from './server/googleOAuth';
import { attachStandaloneCatalog, getStandaloneFallback, listStandaloneProducts, readStandaloneImage, saveProductFeatured, saveStandaloneProduct } from './server/standaloneCatalog';
import { applyManualUpdates, listEditableProducts, saveManualUpdate, validateManualUpdate } from './server/manualCatalog';
import {
  FIXED_PRODUCT_MASTER_SPREADSHEET_ID,
  validateAndFetchProductMaster,
} from './server/sheetsAdapter';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT) || 3000;
const IS_PRODUCTION = process.env.NODE_ENV === 'production';

function escapeHtml(input: string): string {
  return input
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function setNoStoreSecurityHeaders(
  res: Response,
  referrerPolicy: 'no-referrer' | 'same-origin' = 'no-referrer'
): void {
  res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate, private');
  res.setHeader('Pragma', 'no-cache');
  res.setHeader('Referrer-Policy', referrerPolicy);
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader(
    'Content-Security-Policy',
    "default-src 'none'; style-src 'unsafe-inline'; form-action 'self' https://accounts.google.com; frame-ancestors 'none'; base-uri 'none'"
  );
}

/**
 * Security headers for the dedicated embedded operator setup page (/catalog-oauth-setup).
 * Preserves the same frame policy as the existing storefront (no frame-ancestors 'none' or
 * X-Frame-Options) so it renders inside the normal embedded AI Studio Preview, while applying
 * a strict separate CSP with per-request nonce, zero external JS, and same-origin fetch only.
 */
function setEmbeddedSetupSecurityHeaders(res: Response, nonce: string): void {
  res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate, private');
  res.setHeader('Pragma', 'no-cache');
  res.setHeader('Referrer-Policy', 'no-referrer');
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader(
    'Content-Security-Policy',
    `default-src 'none'; style-src 'nonce-${nonce}'; script-src 'nonce-${nonce}'; connect-src 'self'; form-action 'none'; base-uri 'none'`
  );
}

function setJsonNoStoreHeaders(res: Response): void {
  res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate, private');
  res.setHeader('Pragma', 'no-cache');
  res.setHeader('Referrer-Policy', 'no-referrer');
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Vary', 'Origin, Accept');
}

function renderOAuthPageHtml(options: {
  title: string;
  heading: string;
  bodyHtml: string;
}): string {
  return `<!doctype html>
<html lang="vi">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1" />
  <meta name="robots" content="noindex, nofollow" />
  <title>${escapeHtml(options.title)}</title>
  <style>
    body { font-family: system-ui, -apple-system, sans-serif; background: #ffffff; color: #43302E; margin: 0; padding: 32px 16px; line-height: 1.5; }
    .card { max-width: 560px; margin: 0 auto; border: 1px solid rgba(67,48,46,0.22); border-radius: 6px; padding: 24px; background: #fff; }
    .bar { height: 6px; background: #C1DBE8; margin: -24px -24px 20px; border-radius: 5px 5px 0 0; }
    h1 { font-size: 20px; margin: 0 0 8px; }
    p { font-size: 14px; margin: 0 0 12px; color: #43302E; }
    .muted { color: #755E5B; font-size: 13px; }
    .notice { background: #FFF1B5; border: 1px solid rgba(67,48,46,0.22); border-radius: 4px; padding: 12px; font-size: 13px; margin: 14px 0; }
    .err { background: #FEF2F2; border: 1px solid #B42318; color: #991B1B; border-radius: 4px; padding: 12px; font-size: 13px; margin: 14px 0; }
    .ok { background: #ECFDF3; border: 1px solid #027A48; color: #05603A; border-radius: 4px; padding: 12px; font-size: 13px; margin: 14px 0; }
    ul { margin: 8px 0 16px; padding-left: 18px; font-size: 13px; }
    li { margin-bottom: 4px; }
    code { font-family: ui-monospace, SFMono-Regular, monospace; font-size: 12px; background: #FAF9F7; padding: 1px 5px; border-radius: 3px; border: 1px solid rgba(67,48,46,0.14); }
    label { display: block; font-size: 13px; font-weight: 600; margin-bottom: 6px; }
    input[type="password"] { width: 100%; box-sizing: border-box; height: 40px; padding: 0 12px; border: 1px solid rgba(67,48,46,0.3); border-radius: 4px; font-size: 14px; margin-bottom: 12px; }
    .actions { display: flex; flex-wrap: wrap; gap: 10px; margin-top: 8px; }
    button { height: 40px; padding: 0 16px; border-radius: 4px; font-size: 14px; font-weight: 600; cursor: pointer; border: 1px solid #43302E; }
    .btn-primary { background: #43302E; color: #fff; }
    .btn-secondary { background: #fff; color: #43302E; }
    a { color: #43302E; font-weight: 600; }
  </style>
</head>
<body>
  <main class="card">
    <div class="bar"></div>
    <h1>${escapeHtml(options.heading)}</h1>
    ${options.bodyHtml}
  </main>
</body>
</html>`;
}

function renderStatusListHtml(status: ReturnType<typeof getOAuthStatusSnapshot>): string {
  const cfg = status.config;
  const badge = (ok: boolean, okText: string, badText: string) =>
    ok ? `<strong>${escapeHtml(okText)}</strong>` : `<span>${escapeHtml(badText)}</span>`;

  return `
    <ul>
      <li>Active catalog preview source: <strong id="activeSourceValue">${escapeHtml(status.activePreviewSource)}</strong> (default: <code>demo</code>)</li>
      <li>Fixed Product Master ID: <code>${escapeHtml(FIXED_PRODUCT_MASTER_SPREADSHEET_ID)}</code></li>
      <li>Exact OAuth scope: <code>${escapeHtml(GOOGLE_SHEETS_READONLY_SCOPE)}</code></li>
      <li><code>GOOGLE_OAUTH_CLIENT_ID</code>: ${badge(cfg.hasClientId, 'Configured', 'Missing')}</li>
      <li><code>GOOGLE_OAUTH_CLIENT_SECRET</code>: ${badge(cfg.hasClientSecret, 'Configured', 'Missing')}</li>
      <li><code>GOOGLE_OAUTH_REDIRECT_URI</code>: ${badge(
        cfg.hasRedirectUri && cfg.redirectUriValid,
        'Configured & valid callback path',
        cfg.hasRedirectUri ? 'Invalid path/scheme (must target /api/catalog/oauth/callback)' : 'Missing'
      )}</li>
      <li><code>CATALOG_OAUTH_SETUP_TOKEN</code>: ${badge(
        cfg.setupTokenStrong,
        'Configured (high-entropy)',
        cfg.hasSetupToken ? 'Too short (minimum 32 characters required)' : 'Missing'
      )}</li>
    </ul>
  `;
}

function renderSetupFormHtml(feedback?: { kind: 'error' | 'success'; message: string }): string {
  const status = getOAuthStatusSnapshot();

  const feedbackHtml = feedback
    ? `<div class="${feedback.kind === 'error' ? 'err' : 'ok'}">${escapeHtml(feedback.message)}</div>`
    : '';

  const liveMetaHtml = status.hasInMemorySession
    ? `<p class="muted">Authorized at: <code>${escapeHtml(status.authorizedAt || '')}</code>${
        status.lastRefreshedAt
          ? ` · Last refreshed: <code>${escapeHtml(status.lastRefreshedAt)}</code>`
          : ''
      } · Refresh token in memory: ${status.hasRefreshToken ? 'Yes' : 'No'}</p>`
    : '';

  const reauthHtml = status.reauthorizationRequired
    ? `<div class="err">Live catalog session requires reauthorization before Google Sheets reads can succeed.</div>`
    : '';

  const switchDemoButton =
    status.activePreviewSource === 'google_sheets' || status.hasInMemorySession
      ? `<button type="submit" name="action" value="switch_demo" class="btn-secondary">Disconnect &amp; Revert to Demo</button>`
      : '';

  const bodyHtml = `
    <p class="muted">Server-only Google OAuth setup (top-level form) for Emlee Order catalog preview.</p>
    ${feedbackHtml}
    ${reauthHtml}
    <div class="notice">
      <strong>Preview Memory-Only Notice:</strong> OAuth tokens are stored strictly in server process memory and refreshed server-side while running. Restarting the server clears tokens and requires reauthorization.
    </div>
    ${renderStatusListHtml(status)}
    ${liveMetaHtml}
    <form method="POST" action="${OAUTH_SETUP_PATH}" autocomplete="off">
      <label for="setupToken">Server Setup Token (<code>CATALOG_OAUTH_SETUP_TOKEN</code>)</label>
      <input id="setupToken" name="setupToken" type="password" required autocomplete="off" placeholder="Enter server setup token" />
      <div class="actions">
        <button type="submit" name="action" value="authorize" class="btn-primary">Authorize Google Sheets (Read-Only)</button>
        ${switchDemoButton}
      </div>
    </form>
    <p class="muted" style="margin-top:16px;">Inside embedded AI Studio Preview, use <a href="${EMBEDDED_OAUTH_SETUP_PATH}">${EMBEDDED_OAUTH_SETUP_PATH}</a>. For private Drive image sync, use <a href="${EMBEDDED_DRIVE_OAUTH_SETUP_PATH}">${EMBEDDED_DRIVE_OAUTH_SETUP_PATH}</a>. Sign in with an allowlisted Google account that already has read access to the Product Master sheet. <a href="/">Return to storefront</a></p>
  `;

  return renderOAuthPageHtml({
    title: 'Emlee Order — Catalog OAuth Setup',
    heading: 'Emlee Order · Catalog OAuth Setup',
    bodyHtml,
  });
}

function renderDriveStatusListHtml(status: ReturnType<typeof getDriveOAuthStatusSnapshot>): string {
  const cfg = status.config;
  const badge = (ok: boolean, okText: string, badText: string) =>
    ok ? `<strong>${escapeHtml(okText)}</strong>` : `<span>${escapeHtml(badText)}</span>`;

  const redirectLabel = cfg.hasDedicatedRedirectUri
    ? 'Configured (GOOGLE_DRIVE_OAUTH_REDIRECT_URI)'
    : cfg.usingSharedSheetsCallback && cfg.redirectUriValid
      ? 'Using shared GOOGLE_OAUTH_REDIRECT_URI (signed Drive state dispatch)'
      : 'Invalid or missing callback URI';

  return `
    <ul>
      <li>Drive image session: <strong id="driveSessionStatusValue">${
        status.hasInMemorySession ? 'Authorized' : 'Disconnected'
      }</strong></li>
      <li>Owner identity gate: <code>${escapeHtml(DRIVE_OWNER_EMAIL)}</code> (verified: <code>${escapeHtml(
        status.ownerEmail || 'none'
      )}</code>)</li>
      <li>Restricted root folder ID: <code>${escapeHtml(RESTRICTED_DRIVE_ROOT_FOLDER_ID)}</code></li>
      <li>Exact Drive OAuth scopes: <code>${escapeHtml(GOOGLE_DRIVE_OAUTH_SCOPE_STRING)}</code></li>
      <li><code>GOOGLE_OAUTH_CLIENT_ID</code>: ${badge(cfg.hasClientId, 'Configured', 'Missing')}</li>
      <li><code>GOOGLE_OAUTH_CLIENT_SECRET</code>: ${badge(cfg.hasClientSecret, 'Configured', 'Missing')}</li>
      <li>Callback URI: ${badge(cfg.redirectUriValid, redirectLabel, 'Missing or invalid callback path')}</li>
      <li><code>CATALOG_OAUTH_SETUP_TOKEN</code>: ${badge(
        cfg.setupTokenStrong,
        'Configured (high-entropy)',
        cfg.hasSetupToken ? 'Too short (minimum 32 characters required)' : 'Missing'
      )}</li>
    </ul>
  `;
}

function renderDriveSetupFormHtml(feedback?: { kind: 'error' | 'success'; message: string }): string {
  const status = getDriveOAuthStatusSnapshot();

  const feedbackHtml = feedback
    ? `<div class="${feedback.kind === 'error' ? 'err' : 'ok'}">${escapeHtml(feedback.message)}</div>`
    : '';

  const sessionMetaHtml = status.hasInMemorySession
    ? `<p class="muted">Authorized at: <code>${escapeHtml(status.authorizedAt || '')}</code>${
        status.lastRefreshedAt
          ? ` · Last refreshed: <code>${escapeHtml(status.lastRefreshedAt)}</code>`
          : ''
      } · Refresh token in memory: ${status.hasRefreshToken ? 'Yes' : 'No'}</p>`
    : '';

  const reauthHtml = status.reauthorizationRequired
    ? `<div class="err">Drive image OAuth session requires reauthorization before private product images can be streamed.</div>`
    : '';

  const disconnectButton = status.hasInMemorySession
    ? `<button type="submit" name="action" value="disconnect" class="btn-secondary">Disconnect Drive OAuth</button>`
    : '';

  const bodyHtml = `
    <p class="muted">Owner-only server Google Drive OAuth setup (top-level form) for private product image streaming. Strictly separate from Google Sheets OAuth.</p>
    ${feedbackHtml}
    ${reauthHtml}
    <div class="notice">
      <strong>Owner &amp; Folder Isolation:</strong> Only verified Google account <code>${escapeHtml(
        DRIVE_OWNER_EMAIL
      )}</code> is accepted, and only catalog-listed raster images inside root folder <code>${escapeHtml(
    RESTRICTED_DRIVE_ROOT_FOLDER_ID
  )}</code> are streamed server-side. Tokens stay in process memory only.
    </div>
    ${renderDriveStatusListHtml(status)}
    ${sessionMetaHtml}
    <form method="POST" action="${DRIVE_OAUTH_SETUP_PATH}" autocomplete="off">
      <label for="setupToken">Server Setup Token (<code>CATALOG_OAUTH_SETUP_TOKEN</code>)</label>
      <input id="setupToken" name="setupToken" type="password" required autocomplete="off" placeholder="Enter server setup token" />
      <div class="actions">
        <button type="submit" name="action" value="authorize" class="btn-primary">Authorize Owner Google Drive (Read-Only)</button>
        ${disconnectButton}
      </div>
    </form>
    <p class="muted" style="margin-top:16px;">Inside embedded AI Studio Preview, use <a href="${EMBEDDED_DRIVE_OAUTH_SETUP_PATH}">${EMBEDDED_DRIVE_OAUTH_SETUP_PATH}</a>. For catalog Sheets OAuth, use <a href="${EMBEDDED_OAUTH_SETUP_PATH}">${EMBEDDED_OAUTH_SETUP_PATH}</a>. <a href="/">Return to storefront</a></p>
  `;

  return renderOAuthPageHtml({
    title: 'Emlee Order — Drive Media OAuth Setup',
    heading: 'Emlee Order · Private Drive Media OAuth Setup',
    bodyHtml,
  });
}

function renderEmbeddedDriveSetupPageHtml(nonce: string): string {
  const status = getDriveOAuthStatusSnapshot();

  const sessionMetaHtml = status.hasInMemorySession
    ? `<p class="muted">Authorized at: <code>${escapeHtml(status.authorizedAt || '')}</code>${
        status.lastRefreshedAt
          ? ` · Last refreshed: <code>${escapeHtml(status.lastRefreshedAt)}</code>`
          : ''
      } · Refresh token in memory: ${status.hasRefreshToken ? 'Yes' : 'No'}</p>`
    : '';

  const reauthHtml = status.reauthorizationRequired
    ? `<div class="err">Drive image OAuth session requires reauthorization before private product images can be streamed.</div>`
    : '';

  const disconnectButton = status.hasInMemorySession
    ? `<button type="button" id="disconnectDriveBtn" class="btn-secondary">Disconnect Drive OAuth</button>`
    : '';

  return `<!doctype html>
<html lang="vi">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1" />
  <meta name="robots" content="noindex, nofollow" />
  <title>Emlee Order — Embedded Drive Media OAuth Setup</title>
  <style nonce="${nonce}">
    body { font-family: system-ui, -apple-system, sans-serif; background: #ffffff; color: #43302E; margin: 0; padding: 28px 16px; line-height: 1.5; }
    .card { max-width: 560px; margin: 0 auto; border: 1px solid rgba(67,48,46,0.22); border-radius: 6px; padding: 24px; background: #fff; }
    .bar { height: 6px; background: #C1DBE8; margin: -24px -24px 20px; border-radius: 5px 5px 0 0; }
    h1 { font-size: 20px; margin: 0 0 8px; }
    p { font-size: 14px; margin: 0 0 12px; color: #43302E; }
    .muted { color: #755E5B; font-size: 13px; }
    .mt { margin-top: 16px; }
    .notice { background: #FFF1B5; border: 1px solid rgba(67,48,46,0.22); border-radius: 4px; padding: 12px; font-size: 13px; margin: 14px 0; }
    .err { background: #FEF2F2; border: 1px solid #B42318; color: #991B1B; border-radius: 4px; padding: 12px; font-size: 13px; margin: 14px 0; }
    .ok { background: #ECFDF3; border: 1px solid #027A48; color: #05603A; border-radius: 4px; padding: 12px; font-size: 13px; margin: 14px 0; }
    .consent-box { background: #F0F7FB; border: 1px solid #43302E; border-radius: 4px; padding: 14px; margin: 16px 0; }
    .consent-box p { margin: 0 0 10px; font-size: 13px; }
    .hidden { display: none; }
    ul { margin: 8px 0 16px; padding-left: 18px; font-size: 13px; }
    li { margin-bottom: 4px; }
    code { font-family: ui-monospace, SFMono-Regular, monospace; font-size: 12px; background: #FAF9F7; padding: 1px 5px; border-radius: 3px; border: 1px solid rgba(67,48,46,0.14); }
    label { display: block; font-size: 13px; font-weight: 600; margin-bottom: 6px; }
    input[type="password"] { width: 100%; box-sizing: border-box; height: 40px; padding: 0 12px; border: 1px solid rgba(67,48,46,0.3); border-radius: 4px; font-size: 14px; margin-bottom: 12px; }
    .actions { display: flex; flex-wrap: wrap; gap: 10px; margin-top: 8px; }
    button { height: 40px; padding: 0 16px; border-radius: 4px; font-size: 14px; font-weight: 600; cursor: pointer; border: 1px solid #43302E; }
    button:disabled { opacity: 0.6; cursor: not-allowed; }
    .btn-primary { background: #43302E; color: #fff; }
    .btn-secondary { background: #fff; color: #43302E; }
    .btn-link { display: inline-block; padding: 10px 16px; border-radius: 4px; background: #43302E; color: #fff; text-decoration: none; font-size: 14px; font-weight: 600; border: 1px solid #43302E; }
    a { color: #43302E; font-weight: 600; }
  </style>
</head>
<body>
  <main class="card">
    <div class="bar"></div>
    <h1>Emlee Order · Private Drive Media OAuth Setup</h1>
    <p class="muted">Owner-only Google Drive authorization for streaming catalog-listed raster product images. Tokens remain isolated from Sheets OAuth and live in server process memory only.</p>
    <div id="feedbackBox" class="hidden" role="status" aria-live="polite"></div>
    ${reauthHtml}
    <div class="notice">
      <strong>Owner &amp; Root Folder Policy:</strong> Google sign-in is verified strictly for <code>${escapeHtml(
        DRIVE_OWNER_EMAIL
      )}</code>, and every image stream checks parent-chain containment inside root folder <code>${escapeHtml(
    RESTRICTED_DRIVE_ROOT_FOLDER_ID
  )}</code>.
    </div>
    ${renderDriveStatusListHtml(status)}
    ${sessionMetaHtml}
    <form id="driveOauthSetupForm" autocomplete="off">
      <label for="setupToken">Server Setup Token (<code>CATALOG_OAUTH_SETUP_TOKEN</code>)</label>
      <input id="setupToken" name="setupToken" type="password" required autocomplete="off" placeholder="Enter server setup token" />
      <div class="actions">
        <button type="submit" id="authorizeDriveBtn" class="btn-primary">Verify Token &amp; Prepare Owner Drive Consent</button>
        ${disconnectButton}
      </div>
    </form>
    <section id="consentPanel" class="consent-box hidden" aria-live="polite">
      <p><strong>Step 2 — Owner Google Drive Consent:</strong> Sign in strictly as <code>${escapeHtml(
        DRIVE_OWNER_EMAIL
      )}</code> in a new top-level tab with read-only Drive scope, then complete consent so the server verifies ownership and folder access.</p>
      <a id="googleConsentLink" class="btn-link" href="#" target="_blank" rel="noopener noreferrer">Continue to Google Drive Consent (New Tab)</a>
    </section>
    <p class="muted mt">Sheets catalog OAuth setup: <a href="${EMBEDDED_OAUTH_SETUP_PATH}">${EMBEDDED_OAUTH_SETUP_PATH}</a> · <a href="/">Return to storefront</a></p>
  </main>
  <script nonce="${nonce}">
    (function () {
      var form = document.getElementById('driveOauthSetupForm');
      var tokenInput = document.getElementById('setupToken');
      var authorizeBtn = document.getElementById('authorizeDriveBtn');
      var disconnectBtn = document.getElementById('disconnectDriveBtn');
      var feedbackBox = document.getElementById('feedbackBox');
      var consentPanel = document.getElementById('consentPanel');
      var googleConsentLink = document.getElementById('googleConsentLink');
      var sessionStatusValue = document.getElementById('driveSessionStatusValue');

      function showFeedback(kind, text) {
        feedbackBox.className = kind === 'ok' ? 'ok' : 'err';
        feedbackBox.textContent = text;
      }

      function hideConsentPanel() {
        consentPanel.className = 'consent-box hidden';
        googleConsentLink.setAttribute('href', '#');
      }

      function setBusy(busy) {
        authorizeBtn.disabled = busy;
        if (disconnectBtn) disconnectBtn.disabled = busy;
      }

      function isVerifiedGoogleUrl(raw) {
        try {
          var u = new URL(raw);
          return (
            u.protocol === 'https:' &&
            u.hostname === 'accounts.google.com' &&
            u.pathname === '/o/oauth2/v2/auth' &&
            !u.searchParams.has('setupToken') &&
            !u.searchParams.has('client_secret')
          );
        } catch (_err) {
          return false;
        }
      }

      async function submitAction(action) {
        var tokenValue = tokenInput.value;
        if (!tokenValue || !tokenValue.trim()) {
          showFeedback('err', 'Please enter the server setup token.');
          return;
        }

        hideConsentPanel();
        setBusy(true);
        showFeedback('ok', 'Verifying server setup token...');

        try {
          var res = await fetch('${DRIVE_OAUTH_SETUP_PATH}', {
            method: 'POST',
            credentials: 'same-origin',
            headers: {
              'Content-Type': 'application/json',
              'Accept': 'application/json'
            },
            body: JSON.stringify({
              setupToken: tokenValue,
              action: action
            })
          });

          var rawText = await res.text();
          var data = null;
          try {
            data = rawText ? JSON.parse(rawText) : null;
          } catch (_parseErr) {
            data = null;
          }

          if (res.ok && data && data.ok === true) {
            tokenInput.value = '';
            if (action === 'disconnect') {
              if (sessionStatusValue) sessionStatusValue.textContent = 'Disconnected';
              showFeedback('ok', 'Disconnected Drive OAuth session and cleared verification cache. Sheets OAuth remains untouched.');
              return;
            }

            if (typeof data.authorizationUrl === 'string' && isVerifiedGoogleUrl(data.authorizationUrl)) {
              googleConsentLink.setAttribute('href', data.authorizationUrl);
              consentPanel.className = 'consent-box';
              showFeedback('ok', 'Server setup token accepted. Click below to authorize Google Drive as ' + '${DRIVE_OWNER_EMAIL}' + '.');
              return;
            }

            showFeedback('err', 'Received an unexpected authorization response from the server.');
            return;
          }

          var errMsg =
            data && typeof data.error === 'string' && data.error
              ? data.error
              : 'Request was rejected before server validation.';
          showFeedback('err', 'HTTP ' + res.status + ' — ' + errMsg);
        } catch (_netErr) {
          showFeedback('err', 'Network error while contacting the Drive OAuth setup endpoint.');
        } finally {
          setBusy(false);
        }
      }

      form.addEventListener('submit', function (event) {
        event.preventDefault();
        submitAction('authorize');
      });

      if (disconnectBtn) {
        disconnectBtn.addEventListener('click', function () {
          submitAction('disconnect');
        });
      }
    })();
  </script>
</body>
</html>`;
}

function renderEmbeddedSetupPageHtml(nonce: string): string {
  const status = getOAuthStatusSnapshot();

  const liveMetaHtml = status.hasInMemorySession
    ? `<p class="muted">Authorized at: <code>${escapeHtml(status.authorizedAt || '')}</code>${
        status.lastRefreshedAt
          ? ` · Last refreshed: <code>${escapeHtml(status.lastRefreshedAt)}</code>`
          : ''
      } · Refresh token in memory: ${status.hasRefreshToken ? 'Yes' : 'No'}</p>`
    : '';

  const reauthHtml = status.reauthorizationRequired
    ? `<div class="err">Live catalog session requires reauthorization before Google Sheets reads can succeed.</div>`
    : '';

  const switchDemoButton =
    status.activePreviewSource === 'google_sheets' || status.hasInMemorySession
      ? `<button type="button" id="switchDemoBtn" class="btn-secondary">Disconnect &amp; Revert to Demo</button>`
      : '';

  return `<!doctype html>
<html lang="vi">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1" />
  <meta name="robots" content="noindex, nofollow" />
  <title>Emlee Order — Operator OAuth Setup</title>
  <style nonce="${nonce}">
    body { font-family: system-ui, -apple-system, sans-serif; background: #ffffff; color: #43302E; margin: 0; padding: 28px 16px; line-height: 1.5; }
    .card { max-width: 560px; margin: 0 auto; border: 1px solid rgba(67,48,46,0.22); border-radius: 6px; padding: 24px; background: #fff; }
    .bar { height: 6px; background: #C1DBE8; margin: -24px -24px 20px; border-radius: 5px 5px 0 0; }
    h1 { font-size: 20px; margin: 0 0 8px; }
    p { font-size: 14px; margin: 0 0 12px; color: #43302E; }
    .muted { color: #755E5B; font-size: 13px; }
    .mt { margin-top: 16px; }
    .notice { background: #FFF1B5; border: 1px solid rgba(67,48,46,0.22); border-radius: 4px; padding: 12px; font-size: 13px; margin: 14px 0; }
    .err { background: #FEF2F2; border: 1px solid #B42318; color: #991B1B; border-radius: 4px; padding: 12px; font-size: 13px; margin: 14px 0; }
    .ok { background: #ECFDF3; border: 1px solid #027A48; color: #05603A; border-radius: 4px; padding: 12px; font-size: 13px; margin: 14px 0; }
    .consent-box { background: #F0F7FB; border: 1px solid #43302E; border-radius: 4px; padding: 14px; margin: 16px 0; }
    .consent-box p { margin: 0 0 10px; font-size: 13px; }
    .hidden { display: none; }
    ul { margin: 8px 0 16px; padding-left: 18px; font-size: 13px; }
    li { margin-bottom: 4px; }
    code { font-family: ui-monospace, SFMono-Regular, monospace; font-size: 12px; background: #FAF9F7; padding: 1px 5px; border-radius: 3px; border: 1px solid rgba(67,48,46,0.14); }
    label { display: block; font-size: 13px; font-weight: 600; margin-bottom: 6px; }
    input[type="password"] { width: 100%; box-sizing: border-box; height: 40px; padding: 0 12px; border: 1px solid rgba(67,48,46,0.3); border-radius: 4px; font-size: 14px; margin-bottom: 12px; }
    .actions { display: flex; flex-wrap: wrap; gap: 10px; margin-top: 8px; }
    button { height: 40px; padding: 0 16px; border-radius: 4px; font-size: 14px; font-weight: 600; cursor: pointer; border: 1px solid #43302E; }
    button:disabled { opacity: 0.6; cursor: not-allowed; }
    .btn-primary { background: #43302E; color: #fff; }
    .btn-secondary { background: #fff; color: #43302E; }
    .btn-link { display: inline-block; padding: 10px 16px; border-radius: 4px; background: #43302E; color: #fff; text-decoration: none; font-size: 14px; font-weight: 600; border: 1px solid #43302E; }
    a { color: #43302E; font-weight: 600; }
  </style>
</head>
<body>
  <main class="card">
    <div class="bar"></div>
    <h1>Emlee Order · Embedded Operator OAuth Setup</h1>
    <p class="muted">Verifies the server setup token over same-origin JSON inside embedded Preview, then prepares an explicit top-level Google consent link.</p>
    <div id="feedbackBox" class="hidden" role="status" aria-live="polite"></div>
    ${reauthHtml}
    <div class="notice">
      <strong>Preview Memory-Only Notice:</strong> OAuth tokens live strictly in server process memory and refresh server-side while running. Restarting the server clears tokens and requires reauthorization.
    </div>
    ${renderStatusListHtml(status)}
    ${liveMetaHtml}
    <form id="oauthSetupForm" autocomplete="off">
      <label for="setupToken">Server Setup Token (<code>CATALOG_OAUTH_SETUP_TOKEN</code>)</label>
      <input id="setupToken" name="setupToken" type="password" required autocomplete="off" placeholder="Enter server setup token" />
      <div class="actions">
        <button type="submit" id="authorizeBtn" class="btn-primary">Verify Token &amp; Prepare Google Consent</button>
        ${switchDemoButton}
      </div>
    </form>
    <section id="consentPanel" class="consent-box hidden" aria-live="polite">
      <p><strong>Step 2 — User-Initiated Google Consent:</strong> Your server setup token was verified (and is never sent to Google). Click below to open Google sign-in in a new top-level tab with read-only Sheets scope, then complete consent so the top-level HTTPS callback validates the fixed Product Master sheet.</p>
      <a id="googleConsentLink" class="btn-link" href="#" target="_blank" rel="noopener noreferrer">Continue to Google Consent (New Tab)</a>
    </section>
    <p class="muted mt">Sign in with an allowlisted Google account that already has read access to the Product Master sheet. For private Drive image sync, open <a href="${EMBEDDED_DRIVE_OAUTH_SETUP_PATH}">${EMBEDDED_DRIVE_OAUTH_SETUP_PATH}</a>. <a href="/">Return to storefront</a></p>
  </main>
  <script nonce="${nonce}">
    (function () {
      var form = document.getElementById('oauthSetupForm');
      var tokenInput = document.getElementById('setupToken');
      var authorizeBtn = document.getElementById('authorizeBtn');
      var switchDemoBtn = document.getElementById('switchDemoBtn');
      var feedbackBox = document.getElementById('feedbackBox');
      var consentPanel = document.getElementById('consentPanel');
      var googleConsentLink = document.getElementById('googleConsentLink');
      var activeSourceValue = document.getElementById('activeSourceValue');

      function showFeedback(kind, text) {
        feedbackBox.className = kind === 'ok' ? 'ok' : 'err';
        feedbackBox.textContent = text;
      }

      function hideConsentPanel() {
        consentPanel.className = 'consent-box hidden';
        googleConsentLink.setAttribute('href', '#');
      }

      function setBusy(busy) {
        authorizeBtn.disabled = busy;
        if (switchDemoBtn) switchDemoBtn.disabled = busy;
      }

      function isVerifiedGoogleUrl(raw) {
        try {
          var u = new URL(raw);
          return (
            u.protocol === 'https:' &&
            u.hostname === 'accounts.google.com' &&
            u.pathname === '/o/oauth2/v2/auth' &&
            !u.searchParams.has('setupToken') &&
            !u.searchParams.has('client_secret')
          );
        } catch (_err) {
          return false;
        }
      }

      async function submitAction(action) {
        var tokenValue = tokenInput.value;
        if (!tokenValue || !tokenValue.trim()) {
          showFeedback('err', 'Please enter the server setup token.');
          return;
        }

        hideConsentPanel();
        setBusy(true);
        showFeedback('ok', 'Verifying server setup token...');

        try {
          var res = await fetch('${OAUTH_SETUP_PATH}', {
            method: 'POST',
            credentials: 'same-origin',
            headers: {
              'Content-Type': 'application/json',
              'Accept': 'application/json'
            },
            body: JSON.stringify({
              setupToken: tokenValue,
              action: action
            })
          });

          var rawText = await res.text();
          var data = null;
          try {
            data = rawText ? JSON.parse(rawText) : null;
          } catch (_parseErr) {
            data = null;
          }

          if (res.ok && data && data.ok === true) {
            tokenInput.value = '';
            if (action === 'switch_demo') {
              if (activeSourceValue) activeSourceValue.textContent = 'demo';
              showFeedback('ok', 'Cleared in-memory OAuth tokens and reverted catalog preview to explicit demo mode.');
              return;
            }

            if (typeof data.authorizationUrl === 'string' && isVerifiedGoogleUrl(data.authorizationUrl)) {
              googleConsentLink.setAttribute('href', data.authorizationUrl);
              consentPanel.className = 'consent-box';
              showFeedback('ok', 'Server setup token accepted. Click the button below to open Google consent in a new top-level tab.');
              return;
            }

            showFeedback('err', 'Received an unexpected authorization response from the server.');
            return;
          }

          var errMsg =
            data && typeof data.error === 'string' && data.error
              ? data.error
              : 'Request was rejected before server validation.';
          showFeedback('err', 'HTTP ' + res.status + ' — ' + errMsg);
        } catch (_netErr) {
          showFeedback('err', 'Network error while contacting the same-origin setup endpoint.');
        } finally {
          setBusy(false);
        }
      }

      form.addEventListener('submit', function (event) {
        event.preventDefault();
        submitAction('authorize');
      });

      if (switchDemoBtn) {
        switchDemoBtn.addEventListener('click', function () {
          submitAction('switch_demo');
        });
      }
    })();
  </script>
</body>
</html>`;
}

function requestWantsJson(req: Request): boolean {
  if (req.is('application/json')) return true;
  const accept = req.headers.accept;
  return typeof accept === 'string' && accept.includes('application/json');
}

function editorCollections(catalog?: CatalogPayload) {
  const collections = catalog?.collections ?? [];
  return [...collections, ...DEMO_COLLECTIONS.filter((preset) =>
    !collections.some((collection) => collection.collection_id === preset.collection_id)
  )];
}

async function startServer() {
  await initializeSupabaseCatalog();
  const app = express();
  app.set('trust proxy', 1);
  app.post('/api/admin/catalog', (req, res, next) => {
    if (!verifyStrictSameOrigin(req) || Object.keys(req.query).length) {
      setJsonNoStoreHeaders(res);
      res.status(403).json({ error: 'Hãy mở trang quản lý trực tiếp trên website.' });
      return;
    }
    next();
  }, requireGoogleAdmin, express.json({ limit: '15mb' }));
  app.use(express.json({ limit: '16kb' }));

  // Return clean structured 400 JSON on malformed JSON request bodies
  app.use((err: unknown, req: Request, res: Response, next: NextFunction) => {
    if (
      err instanceof SyntaxError &&
      'status' in err &&
      (err as { status?: number }).status === 400
    ) {
      if (req.path === OAUTH_SETUP_PATH || req.path === DRIVE_OAUTH_SETUP_PATH) {
        setJsonNoStoreHeaders(res);
      }
      res.status(400).json({
        ok: false,
        code: 'INVALID_JSON',
        error: 'Invalid JSON request body.',
      });
      return;
    }
    next(err);
  });

  const setupUrlEncoded = express.urlencoded({ extended: false, limit: '4kb' });

  // Health check endpoint (Cloud Run ready)
  app.get('/api/health', (_req, res) => {
    res.json({
      status: 'ok',
      service: 'emlee-order-catalog',
      timestamp: new Date().toISOString(),
    });
  });

  // Dedicated embedded AI Studio Preview operator setup route (unlinked from storefront;
  // matches storefront frame policy with its own strict nonce-based CSP and relative JSON fetch)
  app.get([EMBEDDED_OAUTH_SETUP_PATH, `${EMBEDDED_OAUTH_SETUP_PATH}/`], (_req, res) => {
    const nonce = crypto.randomBytes(16).toString('base64');
    setEmbeddedSetupSecurityHeaders(res, nonce);
    res.status(200).type('html').send(renderEmbeddedSetupPageHtml(nonce));
  });

  // Minimal backend top-level setup form to initiate Google OAuth (never exposes secrets or tokens)
  app.get(OAUTH_SETUP_PATH, (_req, res) => {
    setNoStoreSecurityHeaders(res, 'same-origin');
    res.status(200).type('html').send(renderSetupFormHtml());
  });

  // Protected POST initiation endpoint: strict same-origin, rate limit, constant-time setup token check.
  // Supports both same-origin JSON fetch (from embedded Preview /catalog-oauth-setup) and top-level HTML form.
  app.post(OAUTH_SETUP_PATH, setupUrlEncoded, (req: Request, res: Response) => {
    const wantsJson = requestWantsJson(req);
    if (wantsJson) {
      setJsonNoStoreHeaders(res);
    } else {
      setNoStoreSecurityHeaders(res, 'same-origin');
    }

    const sendError = (statusCode: number, code: string, message: string) => {
      if (wantsJson) {
        res.status(statusCode).json({ ok: false, code, error: message });
        return;
      }
      res
        .status(statusCode)
        .type('html')
        .send(renderSetupFormHtml({ kind: 'error', message }));
    };

    // Reject any query parameters on setup POST so secrets are never accepted in URLs
    if (Object.keys(req.query).length > 0) {
      sendError(
        400,
        'QUERY_PARAMS_NOT_ALLOWED',
        'Setup token must be submitted in the POST body only, never in the URL.'
      );
      return;
    }

    if (!verifyStrictSameOrigin(req)) {
      sendError(
        403,
        'ORIGIN_NOT_ALLOWED',
        'Strict same-origin check failed. Submit the request directly from a trusted origin.'
      );
      return;
    }

    const rateCheck = checkSetupRateLimit(req);
    if (!rateCheck.allowed) {
      if (rateCheck.retryAfterSec) {
        res.setHeader('Retry-After', String(rateCheck.retryAfterSec));
      }
      sendError(
        429,
        'RATE_LIMITED',
        'Too many setup attempts. Please wait before trying again.'
      );
      return;
    }

    const body =
      req.body && typeof req.body === 'object' && !Array.isArray(req.body)
        ? (req.body as Record<string, unknown>)
        : {};
    const tokenCheck = verifySetupToken(body.setupToken);
    if (!tokenCheck.ok) {
      const isConfigIssue =
        tokenCheck.reason === 'SETUP_TOKEN_NOT_CONFIGURED' ||
        tokenCheck.reason === 'SETUP_TOKEN_TOO_SHORT';
      sendError(
        isConfigIssue ? 503 : 401,
        isConfigIssue ? 'SETUP_TOKEN_UNAVAILABLE' : 'INVALID_SETUP_TOKEN',
        isConfigIssue
          ? 'CATALOG_OAUTH_SETUP_TOKEN is missing or does not meet the 32-character high-entropy minimum on the server.'
          : 'Invalid setup token.'
      );
      return;
    }

    const action = typeof body.action === 'string' && body.action.trim() ? body.action.trim() : 'authorize';
    if (action !== 'authorize' && action !== 'switch_demo') {
      sendError(400, 'INVALID_ACTION', 'Unsupported setup action.');
      return;
    }

    if (action === 'switch_demo') {
      revertToDemoMode();
      invalidateCatalogCache();
      if (wantsJson) {
        res.status(200).json({
          ok: true,
          action: 'switch_demo',
          activePreviewSource: 'demo',
        });
        return;
      }
      res
        .status(200)
        .type('html')
        .send(
          renderSetupFormHtml({
            kind: 'success',
            message: 'Cleared in-memory OAuth tokens and reverted catalog preview to explicit demo mode.',
          })
        );
      return;
    }

    try {
      const authUrl = createAuthorizationRedirectUrl();
      if (!isVerifiedGoogleAuthUrl(authUrl)) {
        sendError(503, 'OAUTH_CONFIG_INCOMPLETE', 'Server OAuth configuration is incomplete.');
        return;
      }

      if (wantsJson) {
        res.status(200).json({
          ok: true,
          authorizationUrl: authUrl,
        });
        return;
      }

      res.redirect(303, authUrl);
    } catch {
      sendError(
        503,
        'OAUTH_CONFIG_INCOMPLETE',
        'Server OAuth configuration is incomplete. Verify GOOGLE_OAUTH_CLIENT_ID, GOOGLE_OAUTH_CLIENT_SECRET, and GOOGLE_OAUTH_REDIRECT_URI.'
      );
    }
  });

  async function handleDriveOAuthCallback(req: Request, res: Response): Promise<void> {
    setNoStoreSecurityHeaders(res);
    const { oauthError, state, code } = verifyDriveCallbackRequestQuery(req);

    if (oauthError) {
      if (state) consumeDriveAuthorizationState(state);
      res
        .status(400)
        .type('html')
        .send(
          renderOAuthPageHtml({
            title: 'Emlee Order — Drive Authorization Cancelled',
            heading: 'Drive authorization was not completed',
            bodyHtml: `
              <div class="err">Google Drive OAuth consent was declined or returned an error. Existing Drive session remains unchanged.</div>
              <p><a href="${EMBEDDED_DRIVE_OAUTH_SETUP_PATH}">Embedded Drive OAuth setup</a> · <a href="${DRIVE_OAUTH_SETUP_PATH}">Top-level Drive setup form</a> · <a href="/">Return to storefront</a></p>
            `,
          })
        );
      return;
    }

    if (!state || !code) {
      res
        .status(400)
        .type('html')
        .send(
          renderOAuthPageHtml({
            title: 'Emlee Order — Invalid Drive OAuth Callback',
            heading: 'Invalid Drive OAuth callback request',
            bodyHtml: `
              <div class="err">Missing required authorization parameters. Please restart setup from the Drive OAuth setup page.</div>
              <p><a href="${EMBEDDED_DRIVE_OAUTH_SETUP_PATH}">Embedded Drive OAuth setup</a> · <a href="${DRIVE_OAUTH_SETUP_PATH}">Top-level Drive setup form</a></p>
            `,
          })
        );
      return;
    }

    const consumed = consumeDriveAuthorizationState(state);
    if (!consumed) {
      res
        .status(400)
        .type('html')
        .send(
          renderOAuthPageHtml({
            title: 'Emlee Order — Expired or Invalid Drive State',
            heading: 'Drive authorization state invalid or expired',
            bodyHtml: `
              <div class="err">This signed Drive OAuth state is invalid, expired, or has already been consumed. Please initiate a fresh authorization.</div>
              <p><a href="${EMBEDDED_DRIVE_OAUTH_SETUP_PATH}">Embedded Drive OAuth setup</a> · <a href="${DRIVE_OAUTH_SETUP_PATH}">Top-level Drive setup form</a></p>
            `,
          })
        );
      return;
    }

    try {
      const tokens = await exchangeDriveAuthorizationCode(
        code,
        consumed.codeVerifier,
        consumed.redirectUri
      );

      const verified = await verifyDriveOwnerAndRootFolder(tokens);

      commitValidatedDriveSession(tokens, verified.email);
      clearDriveVerificationCache();

      res
        .status(200)
        .type('html')
        .send(
          renderOAuthPageHtml({
            title: 'Emlee Order — Private Drive Media Authorized',
            heading: 'Private Google Drive media sync authorized',
            bodyHtml: `
              <div class="ok">Verified owner Google identity and read-only access to the restricted Drive root folder.</div>
              <ul>
                <li>Verified owner account: <code>${escapeHtml(verified.email)}</code></li>
                <li>Restricted root folder ID: <code>${escapeHtml(verified.rootFolderId)}</code></li>
                <li>Scopes: <code>${escapeHtml(GOOGLE_DRIVE_OAUTH_SCOPE_STRING)}</code></li>
                <li>Refresh token held in server memory: <strong>${tokens.refreshToken ? 'Yes' : 'No (short-lived access only)'}</strong></li>
              </ul>
              <div class="notice">
                <strong>Isolation Notice:</strong> Drive OAuth tokens are stored strictly in process memory, separate from Sheets OAuth, and will clear if the server restarts.
              </div>
              <p><a href="/">Open storefront preview</a> · <a href="${EMBEDDED_DRIVE_OAUTH_SETUP_PATH}">Embedded Drive OAuth setup</a></p>
            `,
          })
        );
    } catch (err) {
      const isForbidden =
        err instanceof DriveMediaUnavailableError && err.statusCode === 403;
      const safeCode =
        err instanceof DriveMediaUnavailableError
          ? err.code
          : err instanceof Error
            ? err.message.split(':')[0]
            : 'DRIVE_OAUTH_CALLBACK_FAILED';

      console.error(`Drive OAuth callback failed (${safeCode})`);

      const statusCode = isForbidden ? 403 : 502;
      const safeMessage =
        err instanceof DriveMediaUnavailableError
          ? err.message
          : 'Could not verify owner Google Drive identity and restricted root folder access. No tokens were stored.';

      res
        .status(statusCode)
        .type('html')
        .send(
          renderOAuthPageHtml({
            title: 'Emlee Order — Drive OAuth Verification Failed',
            heading: 'Drive authorization validation failed',
            bodyHtml: `
              <div class="err">${escapeHtml(safeMessage)}</div>
              <p class="muted">Error reference: <code>${escapeHtml(safeCode)}</code>. No Drive tokens were stored.</p>
              <p><a href="${EMBEDDED_DRIVE_OAUTH_SETUP_PATH}">Embedded Drive OAuth setup</a> · <a href="${DRIVE_OAUTH_SETUP_PATH}">Top-level Drive setup form</a> · <a href="/">Return to storefront</a></p>
            `,
          })
        );
    }
  }

  // Dedicated embedded owner-only Drive OAuth setup page
  app.get([EMBEDDED_DRIVE_OAUTH_SETUP_PATH, `${EMBEDDED_DRIVE_OAUTH_SETUP_PATH}/`], (_req, res) => {
    const nonce = crypto.randomBytes(16).toString('base64');
    setEmbeddedSetupSecurityHeaders(res, nonce);
    res.status(200).type('html').send(renderEmbeddedDriveSetupPageHtml(nonce));
  });

  // Top-level Drive OAuth setup form
  app.get(DRIVE_OAUTH_SETUP_PATH, (_req, res) => {
    setNoStoreSecurityHeaders(res, 'same-origin');
    res.status(200).type('html').send(renderDriveSetupFormHtml());
  });

  // Protected Drive OAuth POST setup endpoint (same-origin, rate-limited, setup token + signed state + PKCE)
  app.post(DRIVE_OAUTH_SETUP_PATH, setupUrlEncoded, (req: Request, res: Response) => {
    const wantsJson = requestWantsJson(req);
    if (wantsJson) {
      setJsonNoStoreHeaders(res);
    } else {
      setNoStoreSecurityHeaders(res, 'same-origin');
    }

    const sendError = (statusCode: number, code: string, message: string) => {
      if (wantsJson) {
        res.status(statusCode).json({ ok: false, code, error: message });
        return;
      }
      res
        .status(statusCode)
        .type('html')
        .send(renderDriveSetupFormHtml({ kind: 'error', message }));
    };

    if (Object.keys(req.query).length > 0) {
      sendError(
        400,
        'QUERY_PARAMS_NOT_ALLOWED',
        'Setup token must be submitted in the POST body only, never in the URL.'
      );
      return;
    }

    if (!verifyStrictSameOrigin(req)) {
      sendError(
        403,
        'ORIGIN_NOT_ALLOWED',
        'Strict same-origin check failed. Submit the request directly from a trusted origin.'
      );
      return;
    }

    const rateCheck = checkSetupRateLimit(req);
    if (!rateCheck.allowed) {
      if (rateCheck.retryAfterSec) {
        res.setHeader('Retry-After', String(rateCheck.retryAfterSec));
      }
      sendError(
        429,
        'RATE_LIMITED',
        'Too many setup attempts. Please wait before trying again.'
      );
      return;
    }

    const body =
      req.body && typeof req.body === 'object' && !Array.isArray(req.body)
        ? (req.body as Record<string, unknown>)
        : {};
    const tokenCheck = verifySetupToken(body.setupToken);
    if (!tokenCheck.ok) {
      const isConfigIssue =
        tokenCheck.reason === 'SETUP_TOKEN_NOT_CONFIGURED' ||
        tokenCheck.reason === 'SETUP_TOKEN_TOO_SHORT';
      sendError(
        isConfigIssue ? 503 : 401,
        isConfigIssue ? 'SETUP_TOKEN_UNAVAILABLE' : 'INVALID_SETUP_TOKEN',
        isConfigIssue
          ? 'CATALOG_OAUTH_SETUP_TOKEN is missing or does not meet the 32-character high-entropy minimum on the server.'
          : 'Invalid setup token.'
      );
      return;
    }

    const action =
      typeof body.action === 'string' && body.action.trim() ? body.action.trim() : 'authorize';
    if (action !== 'authorize' && action !== 'disconnect') {
      sendError(400, 'INVALID_ACTION', 'Unsupported Drive OAuth setup action.');
      return;
    }

    if (action === 'disconnect') {
      disconnectDriveSession();
      clearDriveVerificationCache();
      if (wantsJson) {
        res.status(200).json({
          ok: true,
          action: 'disconnect',
          driveAuthorized: false,
        });
        return;
      }
      res
        .status(200)
        .type('html')
        .send(
          renderDriveSetupFormHtml({
            kind: 'success',
            message:
              'Disconnected Drive OAuth session and cleared verification cache. Sheets OAuth remains untouched.',
          })
        );
      return;
    }

    try {
      const authUrl = createDriveAuthorizationRedirectUrl();
      if (!isVerifiedDriveGoogleAuthUrl(authUrl)) {
        sendError(
          503,
          'DRIVE_OAUTH_CONFIG_INCOMPLETE',
          'Server Drive OAuth configuration is incomplete.'
        );
        return;
      }

      if (wantsJson) {
        res.status(200).json({
          ok: true,
          authorizationUrl: authUrl,
        });
        return;
      }

      res.redirect(303, authUrl);
    } catch {
      sendError(
        503,
        'DRIVE_OAUTH_CONFIG_INCOMPLETE',
        'Server Drive OAuth configuration is incomplete. Verify GOOGLE_OAUTH_CLIENT_ID, GOOGLE_OAUTH_CLIENT_SECRET, and GOOGLE_DRIVE_OAUTH_REDIRECT_URI (or GOOGLE_OAUTH_REDIRECT_URI).'
      );
    }
  });

  // Dedicated Drive OAuth 2.0 callback handler
  app.get([DRIVE_OAUTH_CALLBACK_PATH, `${DRIVE_OAUTH_CALLBACK_PATH}/`], handleDriveOAuthCallback);

  // OAuth 2.0 callback handler (top-level HTTPS GET; supports optional trailing slash)
  app.get([OAUTH_CALLBACK_PATH, `${OAUTH_CALLBACK_PATH}/`], async (req: Request, res: Response) => {
    const incomingState = typeof req.query.state === 'string' ? req.query.state : '';
    if (incomingState && isSignedDriveState(incomingState)) {
      await handleDriveOAuthCallback(req, res);
      return;
    }

    setNoStoreSecurityHeaders(res);

    const oauthError = typeof req.query.error === 'string' ? req.query.error : '';
    const state = incomingState;
    const code = typeof req.query.code === 'string' ? req.query.code : '';

    if (oauthError) {
      // Consume state if present so it cannot be reused after a cancelled consent
      if (state) consumeAuthorizationState(state);
      res
        .status(400)
        .type('html')
        .send(
          renderOAuthPageHtml({
            title: 'Emlee Order — Authorization Cancelled',
            heading: 'Authorization was not completed',
            bodyHtml: `
              <div class="err">Google OAuth consent was declined or returned an error. Preview catalog source remains unchanged.</div>
              <p><a href="${EMBEDDED_OAUTH_SETUP_PATH}">Embedded OAuth setup</a> · <a href="${OAUTH_SETUP_PATH}">Top-level setup form</a> · <a href="/">Return to storefront</a></p>
            `,
          })
        );
      return;
    }

    if (!state || !code) {
      res
        .status(400)
        .type('html')
        .send(
          renderOAuthPageHtml({
            title: 'Emlee Order — Invalid OAuth Callback',
            heading: 'Invalid OAuth callback request',
            bodyHtml: `
              <div class="err">Missing required authorization parameters. Please restart setup from the operator setup page.</div>
              <p><a href="${EMBEDDED_OAUTH_SETUP_PATH}">Embedded OAuth setup</a> · <a href="${OAUTH_SETUP_PATH}">Top-level setup form</a></p>
            `,
          })
        );
      return;
    }

    // Short-lived, single-use state check (consumed immediately)
    const consumed = consumeAuthorizationState(state);
    if (!consumed) {
      res
        .status(400)
        .type('html')
        .send(
          renderOAuthPageHtml({
            title: 'Emlee Order — Expired or Reused State',
            heading: 'Authorization state expired or already used',
            bodyHtml: `
              <div class="err">This OAuth state is invalid, expired, or has already been consumed. Please initiate a fresh authorization.</div>
              <p><a href="${EMBEDDED_OAUTH_SETUP_PATH}">Embedded OAuth setup</a> · <a href="${OAUTH_SETUP_PATH}">Top-level setup form</a></p>
            `,
          })
        );
      return;
    }

    try {
      // 1. Exchange code + PKCE code_verifier server-side
      const tokens = await exchangeAuthorizationCode(code, consumed.codeVerifier);

      // 2. Validate allowlisted operator by reading the fixed Product Master spreadsheet
      //    BEFORE committing tokens or switching preview source
      const validated = await validateAndFetchProductMaster(tokens.accessToken);

      // 3. Commit in-memory tokens and prime sanitized live catalog cache
      commitValidatedLiveSession(tokens);
      primeLiveCatalogCache(validated.tables, validated.driveMediaByProduct);

      res
        .status(200)
        .type('html')
        .send(
          renderOAuthPageHtml({
            title: 'Emlee Order — Live Catalog Preview Authorized',
            heading: 'Live catalog preview authorized',
            bodyHtml: `
              <div class="ok">Validated read-only access to the fixed Product Master spreadsheet and switched preview source to <strong>google_sheets</strong>.</div>
              <ul>
                <li>Product Master ID: <code>${escapeHtml(FIXED_PRODUCT_MASTER_SPREADSHEET_ID)}</code></li>
                <li>Published products mapped: <strong>${validated.publishedProductsCount}</strong></li>
                <li>Published positive-VND variants mapped: <strong>${validated.publishedVariantsCount}</strong></li>
                <li>Catalog web images mapped: <strong>${validated.publishedImagesCount}</strong></li>
                <li>Refresh token held in server memory: <strong>${tokens.refreshToken ? 'Yes' : 'No (short-lived access only)'}</strong></li>
              </ul>
              <div class="notice">
                <strong>Important:</strong> Tokens are stored in process memory only and are never written to disk or exposed to the frontend. Restarting the server will require reauthorization.
              </div>
              <p><a href="/">Open storefront preview</a> · <a href="${EMBEDDED_OAUTH_SETUP_PATH}">Embedded OAuth setup</a></p>
            `,
          })
        );
    } catch (err) {
      // Do NOT commit tokens or switch preview mode on failure; never log token values
      const isAllowlistOrAuthError =
        err instanceof CatalogLiveUnavailableError &&
        (err.code === 'OPERATOR_NOT_ALLOWLISTED' || err.code === 'SHEETS_UNAUTHORIZED');
      const safeCode =
        err instanceof CatalogLiveUnavailableError
          ? err.code
          : err instanceof Error
            ? err.message.split(':')[0]
            : 'OAUTH_CALLBACK_FAILED';

      console.error(`Catalog OAuth callback failed (${safeCode})`);

      const statusCode = isAllowlistOrAuthError ? 403 : 502;
      const safeMessage =
        err instanceof CatalogLiveUnavailableError
          ? err.message
          : 'Could not complete Google OAuth verification and Product Master read validation. Preview remains in its previous mode.';

      res
        .status(statusCode)
        .type('html')
        .send(
          renderOAuthPageHtml({
            title: 'Emlee Order — OAuth Verification Failed',
            heading: 'Authorization validation failed',
            bodyHtml: `
              <div class="err">${escapeHtml(safeMessage)}</div>
              <p class="muted">Error reference: <code>${escapeHtml(safeCode)}</code>. No tokens were stored and the preview source was not switched.</p>
              <p><a href="${EMBEDDED_OAUTH_SETUP_PATH}">Embedded OAuth setup</a> · <a href="${OAUTH_SETUP_PATH}">Top-level setup form</a> · <a href="/">Return to storefront</a></p>
            `,
          })
        );
    }
  });

  const handleOrderRequest = (
    handle: (request: globalThis.Request) => Promise<globalThis.Response>,
  ): express.RequestHandler => async (req, res) => {
    res.setHeader('Cache-Control', 'no-store, private');
    try {
      if (req.method !== 'GET' && !verifyStrictSameOrigin(req)) {
        res.status(403).json({ error: 'Hãy mở trực tiếp website để gửi yêu cầu.' });
        return;
      }
      const request = new globalThis.Request('http://localhost' + req.path, {
        method: req.method,
        body: req.method === 'GET' ? undefined : JSON.stringify(req.body ?? null),
      });
      const response = await handle(request);
      res.status(response.status).json(await response.json());
    } catch {
      res.status(503).json({ error: 'Chưa xử lý được đơn hàng. Vui lòng thử lại.' });
    }
  };
  app.post('/api/orders', handleOrderRequest((request) => submitOnlineOrder(request, async () => {
    const catalog = categorizeStoreCatalog(await getCatalog(), getStoreCategories());
    return attachStandaloneCatalog(applyManualUpdates({ ...catalog, collections: editorCollections(catalog) }));
  })));
  app.get('/api/admin/orders', requireGoogleAdmin, handleOrderRequest(manageOnlineOrders));
  app.patch('/api/admin/orders', requireGoogleAdmin, handleOrderRequest(manageOnlineOrders));

  app.get('/api/admin/procurement', requireGoogleAdmin, handleOrderRequest(manageProcurement));
  app.post('/api/admin/procurement', requireGoogleAdmin, handleOrderRequest(manageProcurement));

  app.get('/api/admin/auth-config', (_req, res) => {
    setJsonNoStoreHeaders(res);
    const config = getAdminWebConfig();
    if (!config) {
      res.status(503).json({ error: 'Đăng nhập quản trị chưa được cấu hình.' });
      return;
    }
    res.json(config);
  });

  app.get('/api/admin/session', requireGoogleAdmin, (_req, res) => {
    setJsonNoStoreHeaders(res);
    res.json({ email: res.locals.adminEmail });
  });

  app.post('/api/admin/catalog', async (req, res) => {
    setJsonNoStoreHeaders(res);
    const { action, source, productId, update, categoryId } = req.body;
    if (action === 'list_drive_images' || action === 'read_drive_product_html') {
      const folder = driveFolderId(req.body.folderUrl);
      if (!folder) {
        res.status(400).json({ error: 'Dán đường dẫn thư mục Google Drive hợp lệ.' });
        return;
      }
      try {
        if (action === 'read_drive_product_html') {
          if (typeof req.body.fileId !== 'string' || !/^[\w-]{10,120}$/.test(req.body.fileId)) {
            res.status(400).json({ error: 'File HTML không hợp lệ.' });
            return;
          }
          res.json({ html: await readPublicDriveProductHtml(folder, req.body.fileId) });
        } else {
          res.json(await inspectPublicDriveFolder(folder));
        }
      } catch {
        res.status(422).json({ error: 'Không đọc được thư mục Drive. Hãy dùng thư mục cho phép xem qua liên kết hoặc tải thư mục ảnh từ máy.' });
      }
      return;
    }
    if (action === 'translate_product_details') {
      try {
        res.json(await translateCatalogFields(req.body.fields, req.body.variantNames, {
          actor: String(res.locals.adminEmail ?? 'admin'), only: req.body.only, force: req.body.force === true,
        }));
      } catch {
        res.json({ translations: null, uncertain: [], cached: [], error: { code: 'unavailable', message: 'Không dịch được lúc này. Dữ liệu gốc được giữ nguyên.' } });
      }
      return;
    }
    if (action === 'save_price_settings') {
      try {
        const pricing = await saveCatalogChange(() => saveSellingPriceSettings(update));
        if (!pricing) {
          res.status(400).json({ error: 'Tỷ giá phải lớn hơn 0. Phí, ngưỡng và mức lãi phải là số VNĐ nguyên không âm.' });
          return;
        }
        res.json({ pricing });
      } catch {
        res.status(503).json({ error: 'Không thể lưu cấu hình giá trên server.' });
      }
      return;
    }
    if (action === 'save_category') {
      try {
        if (!await saveCatalogChange(() => saveStoreCategory(categoryId, update))) {
          res.status(400).json({ error: 'Tên danh mục trống, trùng hoặc thông tin không hợp lệ.' });
          return;
        }
        res.json({ categories: getStoreCategories() });
      } catch {
        res.status(503).json({ error: 'Không thể lưu danh mục trên server.' });
      }
      return;
    }
    if (action === 'set_featured') {
      const featured = req.body.featured;
      if (typeof productId !== 'string' || typeof featured !== 'boolean') {
        res.status(400).json({ error: 'Thông tin Emlee’s Picks không hợp lệ.' });
        return;
      }
      try {
        const catalog = await getCatalog().catch(() => undefined);
        if (!await saveCatalogChange(() => saveProductFeatured(catalog, productId, featured))) {
          res.status(404).json({ error: 'Không tìm thấy sản phẩm.' });
          return;
        }
        res.json({ featured });
      } catch {
        res.status(503).json({ error: 'Không thể lưu Emlee’s Picks trên server.' });
      }
      return;
    }
    if (action === 'create' || action === 'save_manual') {
      try {
        if (action === 'save_manual' && typeof productId !== 'string') {
          res.status(400).json({ error: 'Thiếu ID sản phẩm.' });
          return;
        }
        const catalog = await getCatalog().catch(() => undefined);
        const savedId = await saveCatalogChange(() =>
          saveStandaloneProduct(action === 'create' ? undefined : productId, update, editorCollections(catalog))
        );
        if (!savedId) {
          res.status(400).json({ error: 'Kiểm tra lại giá, thông tin và định dạng ảnh (JPEG, PNG hoặc WebP, tối đa 1 MB).' });
          return;
        }
        res.json({ savedId, products: listStandaloneProducts(editorCollections(catalog)) });
      } catch {
        res.status(503).json({ error: 'Không thể lưu sản phẩm trên server.' });
      }
      return;
    }

    if (action !== 'list' && action !== 'save' && action !== 'save_picks_order') {
      res.status(400).json({ error: 'Thao tác không hợp lệ.' });
      return;
    }

    try {
      const catalog = await getCatalog(action === 'list').then((catalog) => categorizeStoreCatalog(catalog, getStoreCategories())).catch((error: unknown) => {
        if (action !== 'save' && error instanceof CatalogLiveUnavailableError) return undefined;
        throw error;
      });
      const collections = editorCollections(catalog);
      const manual = listStandaloneProducts(collections);
      if (action === 'save_picks_order') {
        const picksOrder = await saveCatalogChange(() => {
          const currentManual = listStandaloneProducts(collections);
          const sourceProducts = catalog && (catalog.meta.source === 'google_sheets' || !currentManual.length)
            ? listEditableProducts(catalog) : [];
          return savePicksOrder(req.body.order, [...currentManual, ...sourceProducts]);
        });
        if (!picksOrder) res.status(409).json({ error: 'Danh sách Picks đã thay đổi. Hãy tải lại danh mục.' });
        else res.json({ picksOrder });
        return;
      }
      if (!catalog) {
        res.json({ picksOrder: readPicksOrder(), source: 'manual', categories: getStoreCategories(), collections, pricing: getSellingPriceSettings(), products: manual });
        return;
      }
      if (action === 'save') {
        if (source !== catalog.meta.source) {
          res.status(409).json({ error: 'Nguồn danh mục đã đổi. Hãy tải lại danh mục.' });
          return;
        }
        const entry = listEditableProducts(catalog).find(({ product }) => product.product_id === productId);
        if (!entry) {
          res.status(404).json({ error: 'Sản phẩm không còn trong danh mục nguồn.' });
          return;
        }
        const validated = validateManualUpdate(entry.product, update, collections, entry.update);
        if (!validated) {
          res.status(400).json({ error: 'Thông tin sản phẩm hoặc giá bán không hợp lệ.' });
          return;
        }
        await saveCatalogChange(() => saveManualUpdate(catalog, entry.product.product_id, validated));
      }
      const showSource = catalog.meta.source === 'google_sheets' || !manual.length;
      res.json({
        source: showSource ? catalog.meta.source : 'manual',
        categories: getStoreCategories(),
        pricing: getSellingPriceSettings(),
        picksOrder: readPicksOrder(),
        collections,
        products: [...manual, ...(showSource ? listEditableProducts(catalog) : [])],
      });
    } catch {
      res.status(503).json({ error: 'Không thể đọc hoặc lưu danh mục. Vui lòng thử lại.' });
    }
  });

  // Main catalog API endpoint (explicit demo by default; live Google Sheets when authorized;
  // returns explicit 503 unavailable in live mode on failed refresh rather than claiming sync)
  app.get('/api/catalog', async (req, res) => {
    try {
      const forceRefresh = req.query.refresh === 'true';
      const catalog = categorizeStoreCatalog(await getCatalog(forceRefresh), getStoreCategories());
      res.setHeader('Cache-Control', 'no-store, private');
      const collections = editorCollections(catalog);
      const published = attachStandaloneCatalog(applyManualUpdates({ ...catalog, collections }));
      const existingCollections = new Set(catalog.collections.map((collection) => collection.collection_id));
      const assignedCollections = new Set(published.products.flatMap((product) => product.collection_ids));
      published.collections = collections.filter((collection) =>
        existingCollections.has(collection.collection_id) || assignedCollections.has(collection.collection_id)
      );
      published.products.sort((first, second) => first.sort_order - second.sort_order);
      res.json({ ...published, picksOrder: readPicksOrder() });
    } catch (error) {
      if (error instanceof CatalogLiveUnavailableError) {
        const fallback = getStandaloneFallback();
        if (fallback) {
          res.setHeader('Cache-Control', 'no-store, private');
          res.json({ ...fallback, picksOrder: readPicksOrder() });
          return;
        }
        console.error(`Live catalog unavailable (${error.code})`);
        res.setHeader('Cache-Control', 'no-store, private');
        res.status(error.statusCode).json({
          status: 'unavailable',
          source: 'google_sheets',
          code: error.code,
          reauthorizationRequired: error.reauthorizationRequired,
          restartRequiresReauth: true,
          error: error.message,
        });
        return;
      }

      console.error('Failed to load catalog');
      res.setHeader('Cache-Control', 'no-store, private');
      res.status(500).json({
        status: 'error',
        error: 'Không thể tải danh mục sản phẩm lúc này.',
      });
    }
  });

  // Schema metadata endpoint documenting the fixed Product Master read-only mapping
  app.use('/api/catalog/published-image', express.static(path.join(__dirname, '.catalog-published', 'images'), {
    immutable: true,
    maxAge: '1y',
    index: false,
    fallthrough: false,
    setHeaders: (res) => res.setHeader('X-Content-Type-Options', 'nosniff'),
  }));

  app.use('/api/catalog/editor-image', express.static(editorImageDirectory, {
    immutable: true,
    maxAge: '1y',
    index: false,
    fallthrough: false,
    setHeaders: (res) => res.setHeader('X-Content-Type-Options', 'nosniff'),
  }));

  app.get('/api/catalog/manual-image/:id', (req, res) => {
    const image = readStandaloneImage(req.params.id);
    if (!image) {
      res.sendStatus(404);
      return;
    }
    res.setHeader('Cache-Control', 'no-store');
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.type(image.mime).send(Buffer.from(image.base64, 'base64'));
  });

  app.get('/api/catalog/schema', (_req, res) => {
    res.json(getSchemaDocumentation());
  });

  // Same-origin catalog media proxy: streams verified raster bytes from restricted Drive root
  // folder without ever exposing Drive file IDs or Drive URLs.
  app.get('/api/catalog/media/:productId/:index', async (req: Request, res: Response) => {
    const rawProductId = typeof req.params.productId === 'string' ? req.params.productId.trim() : '';
    const rawIndex = typeof req.params.index === 'string' ? req.params.index.trim() : '';

    if (
      !rawProductId ||
      rawProductId.length > 100 ||
      /[\0\r\n/\\]/.test(rawProductId) ||
      !/^\d{1,4}$/.test(rawIndex)
    ) {
      res.setHeader('Cache-Control', 'no-store, private');
      res.setHeader('X-Content-Type-Options', 'nosniff');
      res.status(404).json({
        status: 'not_found',
        error: 'Không tìm thấy ảnh sản phẩm.',
      });
      return;
    }

    const imageIndex = Number.parseInt(rawIndex, 10);

    try {
      const driveFileId = await resolveCatalogMediaDriveFileId(rawProductId, imageIndex);
      if (!driveFileId) {
        res.setHeader('Cache-Control', 'no-store, private');
        res.setHeader('X-Content-Type-Options', 'nosniff');
        res.status(404).json({
          status: 'not_found',
          error: 'Không tìm thấy ảnh sản phẩm.',
        });
        return;
      }

      await verifyAndStreamCatalogDriveImage(driveFileId, req, res);
    } catch (err) {
      if (res.headersSent) {
        if (!res.destroyed) res.destroy();
        return;
      }

      res.setHeader('Cache-Control', 'no-store, private');
      res.setHeader('X-Content-Type-Options', 'nosniff');

      if (err instanceof DriveMediaUnavailableError) {
        console.error(`Catalog media unavailable (${err.code})`);
        res.status(err.statusCode).json({
          status: 'unavailable',
          code: err.code,
          reauthorizationRequired: err.reauthorizationRequired,
          error: err.message,
        });
        return;
      }

      console.error('Catalog media streaming failed');
      res.status(500).json({
        status: 'error',
        error: 'Không thể tải ảnh sản phẩm lúc này.',
      });
    }
  });

  if (!IS_PRODUCTION) {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Emlee Order server running at http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((error: unknown) => {
  console.error(error instanceof Error ? error.message : 'Server startup error');
  process.exit(1);
});
