import { fileURLToPath } from 'node:url';

export function catalogFile(name: string) {
  return new URL(name, process.env.EMLEE_WORKER === '1' ? 'file:///tmp/' : new URL('../', import.meta.url));
}

export function catalogFilePath(name: string) {
  return fileURLToPath(catalogFile(name));
}
