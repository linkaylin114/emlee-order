import crypto from 'crypto';
import fs from 'fs';
import path from 'path';
import type { Request, Response } from 'express';
import { verifyStrictSameOrigin } from './googleOAuth';

/**
 * Authenticated Admin Raster Media Upload & Serving
 *
 * Security invariants:
 * - Requires a valid Firebase Auth ID token verified against Firebase Identity Toolkit,
 *   with `emailVerified === true` and admin allowlist / `/admins/{uid}` membership.
 * - Enforces strict same-origin on upload POST requests.
 * - Accepts ONLY raster image MIME types (`image/jpeg`, `image/png`, `image/webp`, `image/gif`, `image/avif`)
 *   up to 5 MiB, verified via binary magic bytes + explicit markup/HTML/SVG rejection.
 * - Stores uploaded images under `.emlee-uploads/<uuid>.<ext>` and serves them strictly by
 *   UUID regex with `X-Content-Type-Options: nosniff` and `Content-Security-Policy: default-src 'none'`.
 */

const UPLOAD_DIR = path.resolve(process.cwd(), '.emlee-uploads');
const MAX_UPLOAD_BYTES = 5 * 1024 * 1024; // 5 MiB
const AUTH_VERIFY_TIMEOUT_MS = 8_000;

const ADMIN_EMAILS = new Set(['linkaylin411@gmail.com', 'kaylinn114@gmail.com']);

const ALLOWED_UPLOAD_MIMES = new Map<string, { canonicalMime: string; ext: string }>([
  ['image/jpeg', { canonicalMime: 'image/jpeg', ext: 'jpg' }],
  ['image/jpg', { canonicalMime: 'image/jpeg', ext: 'jpg' }],
  ['image/png', { canonicalMime: 'image/png', ext: 'png' }],
  ['image/webp', { canonicalMime: 'image/webp', ext: 'webp' }],
  ['image/gif', { canonicalMime: 'image/gif', ext: 'gif' }],
  ['image/avif', { canonicalMime: 'image/avif', ext: 'avif' }],
]);

const EXT_TO_MIME = new Map<string, string>([
  ['jpg', 'image/jpeg'],
  ['png', 'image/png'],
  ['webp', 'image/webp'],
  ['gif', 'image/gif'],
  ['avif', 'image/avif'],
]);

const SAFE_UPLOAD_FILENAME_REGEX =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\.(jpg|png|webp|gif|avif)$/;

interface FirebaseAppletConfig {
  projectId?: string;
  apiKey?: string;
  firestoreDatabaseId?: string;
}

let cachedFirebaseConfig: FirebaseAppletConfig | null = null;

function readFirebaseConfig(): FirebaseAppletConfig {
  if (cachedFirebaseConfig) return cachedFirebaseConfig;
  try {
    const configPath = path.resolve(process.cwd(), 'firebase-applet-config.json');
    const raw = fs.readFileSync(configPath, 'utf8');
    cachedFirebaseConfig = JSON.parse(raw) as FirebaseAppletConfig;
    return cachedFirebaseConfig;
  } catch {
    return {};
  }
}

function looksLikeMarkupOrScript(buf: Uint8Array): boolean {
  const sampleLen = Math.min(buf.length, 64);
  const text = Buffer.from(buf.subarray(0, sampleLen))
    .toString('utf8')
    .replace(/^\uFEFF/, '')
    .trimStart()
    .toLowerCase();

  return (
    text.startsWith('<html') ||
    text.startsWith('<!doctype') ||
    text.startsWith('<svg') ||
    text.startsWith('<?xml') ||
    text.startsWith('<script') ||
    text.startsWith('<head') ||
    text.startsWith('<body') ||
    text.startsWith('<!--')
  );
}

function matchesExpectedRasterSignature(buf: Uint8Array, canonicalMime: string): boolean {
  if (looksLikeMarkupOrScript(buf)) return false;

  if (canonicalMime === 'image/jpeg') {
    return buf.length >= 3 && buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff;
  }
  if (canonicalMime === 'image/png') {
    return (
      buf.length >= 8 &&
      buf[0] === 0x89 &&
      buf[1] === 0x50 &&
      buf[2] === 0x4e &&
      buf[3] === 0x47 &&
      buf[4] === 0x0d &&
      buf[5] === 0x0a &&
      buf[6] === 0x1a &&
      buf[7] === 0x0a
    );
  }
  if (canonicalMime === 'image/gif') {
    if (buf.length < 6) return false;
    const header = Buffer.from(buf.subarray(0, 6)).toString('ascii');
    return header === 'GIF87a' || header === 'GIF89a';
  }
  if (canonicalMime === 'image/webp') {
    if (buf.length < 12) return false;
    const riff = Buffer.from(buf.subarray(0, 4)).toString('ascii');
    const webp = Buffer.from(buf.subarray(8, 12)).toString('ascii');
    return riff === 'RIFF' && webp === 'WEBP';
  }
  if (canonicalMime === 'image/avif') {
    if (buf.length < 12) return false;
    const ftyp = Buffer.from(buf.subarray(4, 8)).toString('ascii');
    const brand = Buffer.from(buf.subarray(8, 12)).toString('ascii');
    return ftyp === 'ftyp' && (brand === 'avif' || brand === 'avis' || brand === 'mif1');
  }
  return false;
}

interface LookupAccountResponse {
  users?: Array<{
    localId?: string;
    email?: string;
    emailVerified?: boolean;
  }>;
}

async function verifyAdminFirebaseIdToken(idToken: string): Promise<{
  ok: boolean;
  statusCode: number;
  error?: string;
}> {
  const config = readFirebaseConfig();
  if (!config.apiKey || !config.projectId || !config.firestoreDatabaseId) {
    return {
      ok: false,
      statusCode: 503,
      error: 'Cấu hình xác thực Firebase trên máy chủ chưa sẵn sàng.',
    };
  }

  let lookupRes: globalThis.Response;
  try {
    lookupRes = await fetch(
      `https://identitytoolkit.googleapis.com/v1/accounts:lookup?key=${encodeURIComponent(
        config.apiKey
      )}`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
        body: JSON.stringify({ idToken }),
        signal: AbortSignal.timeout(AUTH_VERIFY_TIMEOUT_MS),
      }
    );
  } catch {
    return {
      ok: false,
      statusCode: 502,
      error: 'Không thể xác minh phiên đăng nhập quản trị viên lúc này.',
    };
  }

  if (!lookupRes.ok) {
    return { ok: false, statusCode: 401, error: 'Phiên đăng nhập quản trị không hợp lệ.' };
  }

  let data: LookupAccountResponse = {};
  try {
    data = (await lookupRes.json()) as LookupAccountResponse;
  } catch {
    data = {};
  }

  const user = data.users?.[0];
  const uid = typeof user?.localId === 'string' ? user.localId.trim() : '';
  const email = typeof user?.email === 'string' ? user.email.trim().toLowerCase() : '';
  const emailVerified = user?.emailVerified === true;

  if (!uid || !email || !emailVerified) {
    return {
      ok: false,
      statusCode: 403,
      error: 'Tài khoản quản trị cần xác thực email hợp lệ.',
    };
  }

  if (ADMIN_EMAILS.has(email)) {
    return { ok: true, statusCode: 200 };
  }

  // Fallback check: verify `/admins/{uid}` record exists using the caller's Firebase ID token
  try {
    const adminDocUrl = `https://firestore.googleapis.com/v1/projects/${encodeURIComponent(
      config.projectId
    )}/databases/${encodeURIComponent(config.firestoreDatabaseId)}/documents/admins/${encodeURIComponent(
      uid
    )}`;
    const adminCheckRes = await fetch(adminDocUrl, {
      method: 'GET',
      headers: {
        Authorization: `Bearer ${idToken}`,
        Accept: 'application/json',
      },
      signal: AbortSignal.timeout(AUTH_VERIFY_TIMEOUT_MS),
    });

    if (adminCheckRes.ok) {
      return { ok: true, statusCode: 200 };
    }
  } catch {
    // Deny on failure
  }

  return {
    ok: false,
    statusCode: 403,
    error: 'Tài khoản này không có quyền quản trị tải ảnh sản phẩm.',
  };
}

export async function handleAdminImageUpload(req: Request, res: Response): Promise<void> {
  res.setHeader('Cache-Control', 'no-store, private');
  res.setHeader('X-Content-Type-Options', 'nosniff');

  if (!verifyStrictSameOrigin(req)) {
    res.status(403).json({ ok: false, error: 'Yêu cầu tải ảnh không hợp lệ (origin).' });
    return;
  }

  const authHeader = req.headers.authorization || '';
  const match = authHeader.match(/^Bearer\s+([^\s]+)$/i);
  const idToken = match ? match[1].trim() : '';
  if (!idToken || idToken.length > 8192) {
    res.status(401).json({ ok: false, error: 'Vui lòng đăng nhập quản trị để tải ảnh.' });
    return;
  }

  const rawContentType = (req.headers['content-type'] || '').split(';')[0].trim().toLowerCase();
  const mimeSpec = ALLOWED_UPLOAD_MIMES.get(rawContentType);
  if (!mimeSpec) {
    res.status(415).json({
      ok: false,
      error: 'Chỉ hỗ trợ tải ảnh JPG, PNG, WebP, GIF hoặc AVIF.',
    });
    return;
  }

  const buffer = Buffer.isBuffer(req.body) ? req.body : null;
  if (!buffer || buffer.byteLength < 12 || buffer.byteLength > MAX_UPLOAD_BYTES) {
    res.status(400).json({
      ok: false,
      error: 'Kích thước tệp ảnh không hợp lệ (tối đa 5 MB).',
    });
    return;
  }

  if (!matchesExpectedRasterSignature(buffer, mimeSpec.canonicalMime)) {
    res.status(400).json({
      ok: false,
      error: 'Nội dung tệp không phải dữ liệu ảnh raster hợp lệ.',
    });
    return;
  }

  const authResult = await verifyAdminFirebaseIdToken(idToken);
  if (!authResult.ok) {
    res.status(authResult.statusCode).json({
      ok: false,
      error: authResult.error || 'Không có quyền tải ảnh.',
    });
    return;
  }

  try {
    await fs.promises.mkdir(UPLOAD_DIR, { recursive: true });
    const filename = `${crypto.randomUUID()}.${mimeSpec.ext}`;
    const targetPath = path.join(UPLOAD_DIR, filename);
    await fs.promises.writeFile(targetPath, buffer);

    res.status(201).json({
      ok: true,
      url: `/api/media/uploads/${filename}`,
    });
  } catch {
    res.status(500).json({
      ok: false,
      error: 'Không thể lưu tệp ảnh lên máy chủ lúc này.',
    });
  }
}

export async function handleServeUploadedImage(req: Request, res: Response): Promise<void> {
  const rawName = typeof req.params.filename === 'string' ? req.params.filename.trim() : '';
  if (!SAFE_UPLOAD_FILENAME_REGEX.test(rawName)) {
    res.setHeader('Cache-Control', 'no-store, private');
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.status(404).json({ ok: false, error: 'Không tìm thấy ảnh.' });
    return;
  }

  const ext = rawName.split('.').pop() || '';
  const mime = EXT_TO_MIME.get(ext);
  if (!mime) {
    res.status(404).json({ ok: false, error: 'Không tìm thấy ảnh.' });
    return;
  }

  const filePath = path.join(UPLOAD_DIR, rawName);
  try {
    await fs.promises.access(filePath, fs.constants.R_OK);
  } catch {
    res.setHeader('Cache-Control', 'no-store, private');
    res.status(404).json({ ok: false, error: 'Không tìm thấy ảnh.' });
    return;
  }

  res.setHeader('Content-Type', mime);
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Content-Security-Policy', "default-src 'none'");
  res.setHeader('Cross-Origin-Resource-Policy', 'same-origin');
  res.setHeader('Referrer-Policy', 'no-referrer');
  res.setHeader('Cache-Control', 'public, max-age=31536000, immutable');

  const stream = fs.createReadStream(filePath);
  stream.on('error', () => {
    if (!res.headersSent) {
      res.status(500).end();
    } else if (!res.destroyed) {
      res.destroy();
    }
  });
  stream.pipe(res);
}
