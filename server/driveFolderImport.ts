const imageExtension = /\.(?:avif|gif|jpe?g|png|webp)$/i;
const maxFolderBytes = 2 * 1024 * 1024;

export function driveFolderId(value: unknown): string | undefined {
  if (typeof value !== 'string' || value.length > 2000) return;
  try {
    const url = new URL(value.trim());
    if (url.origin !== 'https://drive.google.com' || url.username || url.password) return;
    return /^\/drive\/(?:u\/\d+\/)?folders\/([\w-]{10,120})\/?$/.exec(url.pathname)?.[1];
  } catch {
    return;
  }
}

function decodeTitle(title: string): string {
  return title.replace(/&(?:amp|lt|gt|quot|#39|#x27);/g, (entity) =>
    ({ amp: '&', lt: '<', gt: '>', quot: '"', '#39': "'", '#x27': "'" })[entity.slice(1, -1)] ?? entity
  );
}

export async function inspectPublicDriveFolder(folderId: string) {
  const response = await fetch(`https://drive.google.com/embeddedfolderview?id=${encodeURIComponent(folderId)}`, {
    redirect: 'manual',
    signal: AbortSignal.timeout(12_000),
    headers: { Accept: 'text/html' },
  });
  if (!response.ok || !response.body) throw new Error('Drive folder is not available for public reading.');
  const decoder = new TextDecoder();
  let html = '';
  let bytes = 0;
  for await (const chunk of response.body) {
    bytes += chunk.byteLength;
    if (bytes > maxFolderBytes) throw new Error('Drive folder listing is too large.');
    html += decoder.decode(chunk, { stream: true });
  }
  html += decoder.decode();
  if (!html.includes('flip-entries') && !html.includes('flip-entry')) {
    throw new Error('Drive folder listing was not returned.');
  }

  const title = decodeTitle((/<title[^>]*>([^<]*)<\/title>/i.exec(html)?.[1] ?? '').trim());
  const documents: { id: string; title: string }[] = [];
  const images = new Map<string, { title: string; url: string; preview: string }>();
  for (const match of html.matchAll(/\bid="entry-([\w-]+)"([\s\S]*?)<div class="flip-entry-title">([^<]*)<\/div>/g)) {
    const [, id, metadata, encodedTitle] = match;
    const title = decodeTitle(encodedTitle.trim());
    if (/\.html?$/i.test(title) && !/^(?:saved_resource|kissy|iframe|index|login|captcha|redirect)(?:[\W_]|$)/i.test(title)) {
      documents.push({ id, title });
    }
    if (!imageExtension.test(title) && !/\/type\/image\/(?:avif|gif|jpeg|png|webp)"/i.test(metadata)) continue;
    const url = `https://drive.google.com/thumbnail?id=${id}`;
    images.set(id, { title, url: `${url}&sz=w1600`, preview: `${url}&sz=w320` });
  }
  return { title, documents, images: [...images.values()] };
}

export async function readPublicDriveProductHtml(folderId: string, fileId: string) {
  const folder = await inspectPublicDriveFolder(folderId);
  if (!folder.documents.some((file) => file.id === fileId)) throw new Error('File is not in the folder.');
  const url = new URL('https://drive.usercontent.google.com/download');
  url.search = new URLSearchParams({ id: fileId, export: 'download' }).toString();
  const response = await fetch(url, { redirect: 'manual', signal: AbortSignal.timeout(12_000) });
  const type = response.headers.get('content-type') ?? '';
  if (!response.ok || !response.body || !/^(?:text\/html|application\/octet-stream)(?:;|$)/i.test(type)) {
    throw new Error('Drive HTML file is not available for public reading.');
  }
  let size = 0;
  const decoder = new TextDecoder();
  let html = '';
  for await (const chunk of response.body) {
    size += chunk.byteLength;
    if (size > 3 * 1024 * 1024) throw new Error('Drive HTML file is too large.');
    html += decoder.decode(chunk, { stream: true });
  }
  html += decoder.decode();
  return html;
}
