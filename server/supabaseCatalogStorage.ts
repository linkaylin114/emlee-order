import { catalogFile as file } from './catalogFiles';
import { access, mkdir, readFile, readdir, rename, rm, writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';

const stateFiles = [
  '.catalog-standalone.json', '.catalog-overrides.json', '.catalog-categories.json',
  '.catalog-picks-order.json', '.catalog-price-settings.json', '.catalog-published/catalog.json',
] as const;
const mediaDirectories = { editor: '.catalog-editor-images', published: '.catalog-published/images' };
const mediaPattern = /^[a-f0-9]{64}\.(jpg|jpeg|png|webp|gif|avif)$/i;
const mime = { jpg: 'image/jpeg', jpeg: 'image/jpeg', png: 'image/png', webp: 'image/webp', gif: 'image/gif', avif: 'image/avif' };
type Snapshot = { files: Partial<Record<typeof stateFiles[number], unknown>>; media: string[] };
type Row = { snapshot: Snapshot; revision: number };

let current: Row | undefined;
let writes: Promise<unknown> = Promise.resolve();

function configuration() {
  const url = process.env.SUPABASE_URL?.trim();
  const key = process.env.SUPABASE_SECRET_KEY?.trim();
  if (!url && !key) return;
  if (!url || !key || !/^https:\/\/[a-z0-9]+\.supabase\.co\/?$/i.test(url)) {
    throw new Error('Configure SUPABASE_URL and SUPABASE_SECRET_KEY on the server.');
  }
  return { url: url.replace(/\/$/, ''), key };
}

async function request(route: string, options: RequestInit = {}) {
  const config = configuration();
  if (!config) throw new Error('Supabase configuration is missing.');
  const headers = new Headers(options.headers);
  headers.set('apikey', config.key);
  if (!config.key.startsWith('sb_secret_')) headers.set('Authorization', `Bearer ${config.key}`);
  return fetch(config.url + route, { ...options, headers, redirect: 'error', signal: AbortSignal.timeout(20000) });
}

const stateEndpoint = '/rest/v1/emlee_catalog_state';
const storageEndpoint = '/storage/v1/object';
const bucket = 'emlee-catalog-media';

function mediaPath(key: string) {
  const [kind, name, extra] = key.split('/');
  if (extra !== undefined || !Object.hasOwn(mediaDirectories, kind) || !mediaPattern.test(name ?? '')) {
    throw new Error('Invalid catalog image path.');
  }
  return file(`${mediaDirectories[kind as keyof typeof mediaDirectories]}/${name}`);
}

async function readSnapshot(): Promise<Snapshot> {
  const files: Snapshot['files'] = {};
  for (const name of stateFiles) {
    try {
      files[name] = JSON.parse(await readFile(file(name), 'utf8'));
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code !== 'ENOENT') throw error;
    }
  }
  const media: string[] = [];
  for (const [kind, folder] of Object.entries(mediaDirectories)) {
    const names = await readdir(file(folder)).catch((error: NodeJS.ErrnoException) => {
      if (error.code === 'ENOENT') return [];
      throw error;
    });
    media.push(...names.filter((name) => mediaPattern.test(name)).sort().map((name) => `${kind}/${name}`));
  }
  return { files, media };
}

async function atomicWrite(destination: URL, bytes: Buffer | string) {
  await mkdir(new URL('.', destination), { recursive: true });
  const temporary = fileURLToPath(destination) + '.supabase-tmp';
  await writeFile(temporary, bytes, { mode: 0o600 });
  await rename(temporary, destination);
}

async function transferMedia(keys: string[], transfer: (key: string) => Promise<void>) {
  for (let offset = 0; offset < keys.length; offset += 6) {
    await Promise.all(keys.slice(offset, offset + 6).map(transfer));
  }
}

async function restore(snapshot: Snapshot) {
  await transferMedia(snapshot.media, async (key) => {
    const destination = mediaPath(key);
    if (await access(destination).then(() => true, () => false)) return;
    const response = await request(`${storageEndpoint}/authenticated/${bucket}/${key}`);
    if (!response.ok) throw new Error(`Could not restore catalog image (${response.status}).`);
    await atomicWrite(destination, Buffer.from(await response.arrayBuffer()));
  });
  await restoreFiles(snapshot);
}

async function restoreFiles(snapshot: Snapshot) {
  for (const name of stateFiles) {
    if (Object.hasOwn(snapshot.files, name)) await atomicWrite(file(name), JSON.stringify(snapshot.files[name]));
    else await rm(file(name), { force: true });
  }
}

async function remoteState(): Promise<Row | undefined> {
  const response = await request(`${stateEndpoint}?id=eq.catalog&select=snapshot,revision`);
  if (!response.ok) throw new Error(`Could not read Supabase catalog (${response.status}).`);
  return (await response.json() as Row[])[0];
}

async function persist(snapshot: Snapshot, previous?: Row) {
  const uploaded = new Set(previous?.snapshot.media);
  await transferMedia(snapshot.media.filter((key) => !uploaded.has(key)), async (key) => {
    const extension = key.split('.').at(-1) as keyof typeof mime;
    const response = await request(`${storageEndpoint}/${bucket}/${key}`, {
      method: 'POST',
      headers: { 'content-type': mime[extension], 'x-upsert': 'true' },
      body: new Uint8Array(await readFile(mediaPath(key))),
    });
    if (!response.ok) throw new Error(`Could not upload catalog image (${response.status}).`);
  });
  const revision = (previous?.revision ?? 0) + 1;
  const query = previous ? `?id=eq.catalog&revision=eq.${previous.revision}` : '';
  const response = await request(stateEndpoint + query, {
    method: previous ? 'PATCH' : 'POST',
    headers: { 'content-type': 'application/json', Prefer: 'return=representation' },
    body: JSON.stringify({ id: 'catalog', revision, snapshot }),
  });
  if (!response.ok || !(await response.json() as Row[]).length) {
    throw new Error('Supabase catalog changed or could not be saved. Retry the update.');
  }
  return { revision, snapshot };
}

export async function seedSupabaseCatalog() {
  if (await remoteState()) throw new Error('Supabase already contains a catalog. Initial import stopped.');
  const snapshot = await readSnapshot();
  if (!snapshot.files['.catalog-standalone.json'] && !snapshot.files['.catalog-published/catalog.json']) {
    throw new Error('The local catalog is missing.');
  }
  await persist(snapshot);
  return snapshot.media.length;
}

export async function initializeSupabaseCatalog() {
  if (!configuration()) return;
  current = await remoteState();
  if (!current) throw new Error('Import the local catalog into Supabase before starting the server.');
  await restore(current.snapshot);
}

export async function saveCatalogChange<T>(save: () => T): Promise<T> {
  if (!configuration()) return save();
  const task = writes.then(async () => {
    try {
      const result = save();
      if (result === false || result === null) return result;
      current = await persist(await readSnapshot(), current);
      return result;
    } catch (error) {
      const latest = await remoteState().catch(() => current);
      if (latest) {
        await restore(latest.snapshot);
        current = latest;
      }
      throw error;
    }
  });
  writes = task.catch(() => undefined);
  return task;
}

export async function readWorkerCatalogState() {
  const row = await remoteState();
  if (!row) throw new Error('Supabase catalog is missing.');
  await restoreFiles(row.snapshot);
  return row;
}

export async function persistWorkerCatalogState(previous: Row) {
  const snapshot = await readSnapshot();
  snapshot.media = [...new Set([...previous.snapshot.media, ...snapshot.media])];
  await persist(snapshot, previous);
}

export function workerCatalogImage(kind: 'editor' | 'published', name: string) {
  if (!mediaPattern.test(name)) return new Response(null, { status: 404 });
  return request(`${storageEndpoint}/authenticated/${bucket}/${kind}/${name}`);
}

export { request as supabaseRequest };
