import type { Request as ExpressRequest, Response as ExpressResponse } from 'express';
import {
  DriveMediaUnavailableError,
  RESTRICTED_DRIVE_ROOT_FOLDER_ID,
  getValidDriveAccessToken,
  markDriveSessionUnavailable,
} from './googleDriveOAuth';

/**
 * Server-only Google Drive Media Verification & Streaming Proxy
 *
 * Security invariants:
 * - Only streams catalog-listed Drive file IDs resolved server-side from Product Master IMAGES.
 * - Rejects shortcuts, folders, Google Workspace docs, HTML, SVG, and any non-raster MIME type.
 * - Walks the Drive parent chain upward before serving to verify the file resides inside
 *   restricted root folder `1SA1NXvubygojHa6F3FxJaVp51TxrRiV4` (and nothing in the chain is trashed).
 * - Inspects initial stream bytes (magic numbers + HTML/SVG signature rejection) and streams
 *   bytes server-side with `X-Content-Type-Options: nosniff` and strict CSP; never exposes Drive IDs/URLs.
 */

const GOOGLE_DRIVE_FILES_API = 'https://www.googleapis.com/drive/v3/files';
const DRIVE_FOLDER_MIME = 'application/vnd.google-apps.folder';
const DRIVE_SHORTCUT_MIME = 'application/vnd.google-apps.shortcut';

const METADATA_TIMEOUT_MS = 10_000;
const STREAM_TIMEOUT_MS = 25_000;
const VERIFICATION_CACHE_TTL_MS = 60_000;
const MAX_VERIFICATION_CACHE_ENTRIES = 500;
const MAX_PARENT_CHAIN_DEPTH = 15;
const MAX_PARENT_FOLDER_LOOKUPS = 25;
const MAX_RASTER_IMAGE_BYTES = 15 * 1024 * 1024; // 15 MiB cap per product image

const ALLOWED_RASTER_MIMES = new Map<string, string>([
  ['image/jpeg', 'image/jpeg'],
  ['image/jpg', 'image/jpeg'],
  ['image/png', 'image/png'],
  ['image/webp', 'image/webp'],
  ['image/gif', 'image/gif'],
  ['image/avif', 'image/avif'],
]);

interface DriveFileMetadata {
  id?: string;
  mimeType?: string;
  parents?: string[];
  trashed?: boolean;
  shortcutDetails?: {
    targetId?: string;
    targetMimeType?: string;
  };
}

interface VerifiedFileCacheEntry {
  mimeType: string;
  expiresAtMs: number;
}

interface VerifiedFolderCacheEntry {
  parents: string[];
  expiresAtMs: number;
}

const verifiedFileCache = new Map<string, VerifiedFileCacheEntry>();
const verifiedFolderCache = new Map<string, VerifiedFolderCacheEntry>();

export function clearDriveVerificationCache(): void {
  verifiedFileCache.clear();
  verifiedFolderCache.clear();
}

export function isValidDriveFileIdFormat(fileId: string): boolean {
  return /^[A-Za-z0-9_-]{10,128}$/.test(fileId);
}

function normalizeMimeType(raw: string | undefined): string {
  if (!raw) return '';
  return raw.split(';')[0].trim().toLowerCase();
}

function resolveCanonicalRasterMime(rawMime: string | undefined): string | null {
  const normalized = normalizeMimeType(rawMime);
  return ALLOWED_RASTER_MIMES.get(normalized) ?? null;
}

function setBoundedCache<T>(map: Map<string, T>, key: string, value: T): void {
  if (map.size >= MAX_VERIFICATION_CACHE_ENTRIES) {
    const oldest = map.keys().next().value;
    if (oldest) map.delete(oldest);
  }
  map.set(key, value);
}

async function fetchDriveMetadataWithAuth(
  itemId: string,
  accessTokenRef: { token: string },
  retriedAuth: { done: boolean }
): Promise<DriveFileMetadata> {
  const url = `${GOOGLE_DRIVE_FILES_API}/${encodeURIComponent(
    itemId
  )}?fields=id,mimeType,parents,trashed,shortcutDetails&supportsAllDrives=true`;

  const doFetch = async (token: string) =>
    fetch(url, {
      method: 'GET',
      headers: {
        Authorization: `Bearer ${token}`,
        Accept: 'application/json',
      },
      signal: AbortSignal.timeout(METADATA_TIMEOUT_MS),
    });

  let response: Response;
  try {
    response = await doFetch(accessTokenRef.token);
  } catch {
    throw new DriveMediaUnavailableError('Không thể xác minh tệp ảnh trên Google Drive.', {
      statusCode: 502,
      code: 'DRIVE_METADATA_NETWORK_ERROR',
      reauthorizationRequired: false,
    });
  }

  if (response.status === 401 && !retriedAuth.done) {
    retriedAuth.done = true;
    accessTokenRef.token = await getValidDriveAccessToken(true);
    try {
      response = await doFetch(accessTokenRef.token);
    } catch {
      throw new DriveMediaUnavailableError('Không thể xác minh tệp ảnh trên Google Drive.', {
        statusCode: 502,
        code: 'DRIVE_METADATA_NETWORK_ERROR',
        reauthorizationRequired: false,
      });
    }
  }

  if (response.status === 401) {
    markDriveSessionUnavailable('DRIVE_UNAUTHORIZED', true);
    throw new DriveMediaUnavailableError('Phiên Drive OAuth đã hết hạn hoặc bị thu hồi.', {
      statusCode: 401,
      code: 'DRIVE_UNAUTHORIZED',
      reauthorizationRequired: true,
    });
  }

  if (response.status === 403) {
    throw new DriveMediaUnavailableError('Không có quyền truy cập tệp ảnh được yêu cầu.', {
      statusCode: 403,
      code: 'DRIVE_FORBIDDEN',
      reauthorizationRequired: false,
    });
  }

  if (response.status === 404) {
    throw new DriveMediaUnavailableError('Không tìm thấy tệp ảnh sản phẩm.', {
      statusCode: 404,
      code: 'DRIVE_FILE_NOT_FOUND',
      reauthorizationRequired: false,
    });
  }

  if (!response.ok) {
    throw new DriveMediaUnavailableError('Lỗi truy vấn siêu dữ liệu ảnh trên Google Drive.', {
      statusCode: 502,
      code: `DRIVE_META_HTTP_${response.status}`,
      reauthorizationRequired: false,
    });
  }

  try {
    return (await response.json()) as DriveFileMetadata;
  } catch {
    throw new DriveMediaUnavailableError('Phản hồi siêu dữ liệu Google Drive không hợp lệ.', {
      statusCode: 502,
      code: 'DRIVE_INVALID_METADATA_JSON',
      reauthorizationRequired: false,
    });
  }
}

async function getVerifiedFolderParents(
  folderId: string,
  accessTokenRef: { token: string },
  retriedAuth: { done: boolean },
  nowMs: number
): Promise<string[] | null> {
  const cached = verifiedFolderCache.get(folderId);
  if (cached && cached.expiresAtMs > nowMs) {
    return cached.parents;
  }

  const meta = await fetchDriveMetadataWithAuth(folderId, accessTokenRef, retriedAuth);

  if (
    meta.id !== folderId ||
    meta.trashed === true ||
    meta.mimeType !== DRIVE_FOLDER_MIME ||
    Boolean(meta.shortcutDetails)
  ) {
    return null;
  }

  const parents = Array.isArray(meta.parents)
    ? meta.parents.filter((p): p is string => typeof p === 'string' && isValidDriveFileIdFormat(p))
    : [];

  setBoundedCache(verifiedFolderCache, folderId, {
    parents,
    expiresAtMs: nowMs + VERIFICATION_CACHE_TTL_MS,
  });

  return parents;
}

async function verifyCatalogDriveImageMetadata(
  fileId: string,
  accessTokenRef: { token: string },
  retriedAuth: { done: boolean }
): Promise<string> {
  if (!isValidDriveFileIdFormat(fileId)) {
    throw new DriveMediaUnavailableError('Mã ảnh sản phẩm không hợp lệ.', {
      statusCode: 404,
      code: 'INVALID_DRIVE_FILE_ID',
      reauthorizationRequired: false,
    });
  }

  if (fileId === RESTRICTED_DRIVE_ROOT_FOLDER_ID) {
    throw new DriveMediaUnavailableError('Tài nguyên được yêu cầu không phải là ảnh hợp lệ.', {
      statusCode: 403,
      code: 'DRIVE_ROOT_NOT_IMAGE',
      reauthorizationRequired: false,
    });
  }

  const nowMs = Date.now();
  const cachedFile = verifiedFileCache.get(fileId);
  if (cachedFile && cachedFile.expiresAtMs > nowMs) {
    return cachedFile.mimeType;
  }

  const fileMeta = await fetchDriveMetadataWithAuth(fileId, accessTokenRef, retriedAuth);

  if (fileMeta.id !== fileId || fileMeta.trashed === true) {
    throw new DriveMediaUnavailableError('Tệp ảnh không khả dụng hoặc đã bị xóa.', {
      statusCode: 404,
      code: 'DRIVE_FILE_TRASHED_OR_MISMATCH',
      reauthorizationRequired: false,
    });
  }

  if (
    fileMeta.mimeType === DRIVE_SHORTCUT_MIME ||
    Boolean(fileMeta.shortcutDetails) ||
    fileMeta.mimeType === DRIVE_FOLDER_MIME ||
    (typeof fileMeta.mimeType === 'string' &&
      fileMeta.mimeType.startsWith('application/vnd.google-apps.'))
  ) {
    throw new DriveMediaUnavailableError('Loại tệp trên Google Drive không được phép phát.', {
      statusCode: 403,
      code: 'DRIVE_DISALLOWED_ITEM_TYPE',
      reauthorizationRequired: false,
    });
  }

  const canonicalMime = resolveCanonicalRasterMime(fileMeta.mimeType);
  if (!canonicalMime) {
    throw new DriveMediaUnavailableError('Chỉ chấp nhận tệp ảnh raster hợp lệ.', {
      statusCode: 403,
      code: 'DRIVE_DISALLOWED_MIME_TYPE',
      reauthorizationRequired: false,
    });
  }

  const initialParents = Array.isArray(fileMeta.parents)
    ? fileMeta.parents.filter((p): p is string => typeof p === 'string' && isValidDriveFileIdFormat(p))
    : [];

  if (initialParents.length === 0) {
    throw new DriveMediaUnavailableError(
      'Tệp ảnh không nằm trong thư mục gốc được phép.',
      { statusCode: 403, code: 'DRIVE_OUTSIDE_RESTRICTED_ROOT', reauthorizationRequired: false }
    );
  }

  // BFS upward along Drive parent chain to verify restricted root folder containment
  const queue: Array<{ folderId: string; depth: number }> = initialParents.map((folderId) => ({
    folderId,
    depth: 1,
  }));
  const visited = new Set<string>([fileId]);
  let folderLookups = 0;
  let insideRestrictedRoot = false;

  while (queue.length > 0) {
    const current = queue.shift()!;
    if (visited.has(current.folderId)) continue;
    visited.add(current.folderId);

    if (current.depth > MAX_PARENT_CHAIN_DEPTH) continue;
    if (folderLookups >= MAX_PARENT_FOLDER_LOOKUPS) break;
    folderLookups += 1;

    const folderParents = await getVerifiedFolderParents(
      current.folderId,
      accessTokenRef,
      retriedAuth,
      nowMs
    );

    if (folderParents === null) {
      // Folder is trashed, shortcut, or inaccessible
      continue;
    }

    if (current.folderId === RESTRICTED_DRIVE_ROOT_FOLDER_ID) {
      insideRestrictedRoot = true;
      break;
    }

    for (const parentId of folderParents) {
      if (!visited.has(parentId)) {
        queue.push({ folderId: parentId, depth: current.depth + 1 });
      }
    }
  }

  if (!insideRestrictedRoot) {
    throw new DriveMediaUnavailableError(
      'Tệp ảnh không thuộc thư mục gốc Google Drive được ủy quyền.',
      { statusCode: 403, code: 'DRIVE_OUTSIDE_RESTRICTED_ROOT', reauthorizationRequired: false }
    );
  }

  setBoundedCache(verifiedFileCache, fileId, {
    mimeType: canonicalMime,
    expiresAtMs: nowMs + VERIFICATION_CACHE_TTL_MS,
  });

  return canonicalMime;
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

function writeResponseChunk(res: ExpressResponse, chunk: Uint8Array): Promise<void> {
  return new Promise((resolve, reject) => {
    if (res.writableEnded || res.destroyed) {
      reject(new Error('RESPONSE_CLOSED'));
      return;
    }

    const canContinue = res.write(chunk, (err) => {
      if (err) reject(err);
    });
    if (canContinue) {
      resolve();
      return;
    }

    const onDrain = () => {
      cleanup();
      resolve();
    };
    const onClose = () => {
      cleanup();
      reject(new Error('RESPONSE_CLOSED'));
    };
    const cleanup = () => {
      res.off('drain', onDrain);
      res.off('close', onClose);
    };
    res.once('drain', onDrain);
    res.once('close', onClose);
  });
}

/**
 * Verifies a catalog-listed Drive file's owner session, raster MIME type, and containment
 * within restricted root folder `1SA1NXvubygojHa6F3FxJaVp51TxrRiV4`, then streams bytes
 * directly to the Express response without exposing Drive file IDs or URLs.
 */
export async function verifyAndStreamCatalogDriveImage(
  fileId: string,
  req: ExpressRequest,
  res: ExpressResponse
): Promise<void> {
  const accessTokenRef = { token: await getValidDriveAccessToken(false) };
  const retriedAuth = { done: false };

  const canonicalMime = await verifyCatalogDriveImageMetadata(fileId, accessTokenRef, retriedAuth);

  const clientAbort = new AbortController();
  const onReqClose = () => clientAbort.abort();
  req.once('close', onReqClose);

  const mediaUrl = `${GOOGLE_DRIVE_FILES_API}/${encodeURIComponent(
    fileId
  )}?alt=media&supportsAllDrives=true`;

  const fetchMedia = async (token: string) =>
    fetch(mediaUrl, {
      method: 'GET',
      headers: {
        Authorization: `Bearer ${token}`,
      },
      signal: AbortSignal.any([clientAbort.signal, AbortSignal.timeout(STREAM_TIMEOUT_MS)]),
    });

  try {
    let mediaRes: Response;
    try {
      mediaRes = await fetchMedia(accessTokenRef.token);
    } catch {
      if (clientAbort.signal.aborted) return;
      throw new DriveMediaUnavailableError('Không thể tải luồng ảnh từ Google Drive.', {
        statusCode: 502,
        code: 'DRIVE_MEDIA_NETWORK_ERROR',
        reauthorizationRequired: false,
      });
    }

    if (mediaRes.status === 401 && !retriedAuth.done) {
      retriedAuth.done = true;
      accessTokenRef.token = await getValidDriveAccessToken(true);
      try {
        mediaRes = await fetchMedia(accessTokenRef.token);
      } catch {
        if (clientAbort.signal.aborted) return;
        throw new DriveMediaUnavailableError('Không thể tải luồng ảnh từ Google Drive.', {
          statusCode: 502,
          code: 'DRIVE_MEDIA_NETWORK_ERROR',
          reauthorizationRequired: false,
        });
      }
    }

    if (mediaRes.status === 401) {
      markDriveSessionUnavailable('DRIVE_UNAUTHORIZED', true);
      throw new DriveMediaUnavailableError('Phiên Drive OAuth đã hết hạn hoặc bị thu hồi.', {
        statusCode: 401,
        code: 'DRIVE_UNAUTHORIZED',
        reauthorizationRequired: true,
      });
    }

    if (mediaRes.status === 403 || mediaRes.status === 404) {
      verifiedFileCache.delete(fileId);
      throw new DriveMediaUnavailableError('Ảnh sản phẩm không khả dụng.', {
        statusCode: mediaRes.status,
        code: mediaRes.status === 403 ? 'DRIVE_MEDIA_FORBIDDEN' : 'DRIVE_MEDIA_NOT_FOUND',
        reauthorizationRequired: false,
      });
    }

    if (!mediaRes.ok || !mediaRes.body) {
      throw new DriveMediaUnavailableError('Không thể đọc luồng dữ liệu ảnh.', {
        statusCode: 502,
        code: `DRIVE_MEDIA_HTTP_${mediaRes.status}`,
        reauthorizationRequired: false,
      });
    }

    // Reject HTML/SVG/non-raster upstream Content-Type headers before reading body
    const rawUpstreamType = normalizeMimeType(mediaRes.headers.get('content-type') || undefined);
    if (rawUpstreamType && rawUpstreamType !== 'application/octet-stream') {
      const resolvedStreamMime = resolveCanonicalRasterMime(rawUpstreamType);
      if (!resolvedStreamMime || resolvedStreamMime !== canonicalMime) {
        try {
          await mediaRes.body.cancel();
        } catch {
          // Ignore cancel error
        }
        throw new DriveMediaUnavailableError('Định dạng nội dung ảnh trả về không hợp lệ.', {
          statusCode: 403,
          code: 'DRIVE_STREAM_MIME_MISMATCH',
          reauthorizationRequired: false,
        });
      }
    }

    const rawLength = mediaRes.headers.get('content-length');
    const declaredLength = rawLength ? Number(rawLength) : NaN;
    if (Number.isFinite(declaredLength) && declaredLength > MAX_RASTER_IMAGE_BYTES) {
      try {
        await mediaRes.body.cancel();
      } catch {
        // Ignore cancel error
      }
      throw new DriveMediaUnavailableError('Dung lượng tệp ảnh vượt quá giới hạn cho phép.', {
        statusCode: 413,
        code: 'DRIVE_MEDIA_TOO_LARGE',
        reauthorizationRequired: false,
      });
    }

    const reader = mediaRes.body.getReader();
    let headersSent = false;
    let totalBytes = 0;
    const headerSniffChunks: Uint8Array[] = [];
    let headerSniffBytes = 0;

    const sendSafeImageHeaders = () => {
      if (headersSent || res.headersSent) return;
      headersSent = true;
      res.status(200);
      res.setHeader('Content-Type', canonicalMime);
      res.setHeader('X-Content-Type-Options', 'nosniff');
      res.setHeader('Content-Security-Policy', "default-src 'none'");
      res.setHeader('Referrer-Policy', 'no-referrer');
      res.setHeader('Content-Disposition', 'inline');
      res.setHeader('Cache-Control', 'private, max-age=300');
      if (Number.isFinite(declaredLength) && declaredLength > 0) {
        res.setHeader('Content-Length', String(declaredLength));
      }
    };

    try {
      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        if (!value || value.byteLength === 0) continue;

        totalBytes += value.byteLength;
        if (totalBytes > MAX_RASTER_IMAGE_BYTES) {
          clientAbort.abort();
          if (!headersSent) {
            throw new DriveMediaUnavailableError('Dung lượng tệp ảnh vượt quá giới hạn cho phép.', {
              statusCode: 413,
              code: 'DRIVE_MEDIA_TOO_LARGE',
              reauthorizationRequired: false,
            });
          }
          res.destroy();
          return;
        }

        if (!headersSent) {
          headerSniffChunks.push(value);
          headerSniffBytes += value.byteLength;

          if (headerSniffBytes < 16) {
            continue;
          }

          const combined = Buffer.concat(headerSniffChunks);
          if (!matchesExpectedRasterSignature(combined, canonicalMime)) {
            clientAbort.abort();
            throw new DriveMediaUnavailableError('Tệp không phải dữ liệu ảnh raster hợp lệ.', {
              statusCode: 403,
              code: 'DRIVE_INVALID_RASTER_BYTES',
              reauthorizationRequired: false,
            });
          }

          sendSafeImageHeaders();
          await writeResponseChunk(res, combined);
          headerSniffChunks.length = 0;
        } else {
          await writeResponseChunk(res, value);
        }
      }

      if (!headersSent) {
        const combined = Buffer.concat(headerSniffChunks);
        if (combined.byteLength === 0 || !matchesExpectedRasterSignature(combined, canonicalMime)) {
          throw new DriveMediaUnavailableError('Tệp ảnh trống hoặc không hợp lệ.', {
            statusCode: 403,
            code: 'DRIVE_INVALID_RASTER_BYTES',
            reauthorizationRequired: false,
          });
        }
        sendSafeImageHeaders();
        await writeResponseChunk(res, combined);
      }

      if (!res.writableEnded && !res.destroyed) {
        res.end();
      }
    } finally {
      try {
        reader.releaseLock();
      } catch {
        // Ignore releaseLock error
      }
    }
  } finally {
    req.off('close', onReqClose);
  }
}
