import { createHash } from 'node:crypto';
import { mkdirSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

export const editorImageDirectory = fileURLToPath(new URL('../.catalog-editor-images/', import.meta.url));

export function parseImage(value: unknown): { mime: string; base64: string } | null {
  if (typeof value !== 'string' || value.length > 1_400_000) return null;
  const match = /^data:(image\/(?:jpeg|png|webp));base64,([A-Za-z0-9+/]+={0,2})$/.exec(value);
  if (!match) return null;
  const [, mime, base64] = match;
  const bytes = Buffer.from(base64, 'base64');
  if (bytes.length > 1024 * 1024 || bytes.toString('base64') !== base64) return null;

  const signature = bytes.toString('hex', 0, 8);
  const valid = mime === 'image/jpeg'
    ? signature.startsWith('ffd8ff')
    : mime === 'image/png'
      ? signature === '89504e470d0a1a0a'
      : bytes.toString('ascii', 0, 4) === 'RIFF' && bytes.toString('ascii', 8, 12) === 'WEBP';
  return valid ? { mime, base64 } : null;
}

export function storeEditorImage(image: NonNullable<ReturnType<typeof parseImage>>): string {
  const bytes = Buffer.from(image.base64, 'base64');
  const extension = image.mime === 'image/jpeg' ? 'jpg' : image.mime.split('/')[1];
  const name = `${createHash('sha256').update(bytes).digest('hex')}.${extension}`;
  mkdirSync(editorImageDirectory, { recursive: true });
  writeFileSync(path.join(editorImageDirectory, name), bytes);
  return `/api/catalog/editor-image/${name}`;
}
