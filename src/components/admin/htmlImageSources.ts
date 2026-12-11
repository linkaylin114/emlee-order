export interface HtmlImageSource {
  key: string;
  title: string;
  url?: string;
  file?: File;
  productImage?: boolean;
}

const extension = /\.(?:avif|gif|jpe?g|png|webp)(?:$|[?#])/i;
const imageSelectors = 'img, source, meta[property="og:image"], meta[name="twitter:image"]';

function filename(value: string): string {
  const name = value.split(/[?#]/, 1)[0].split(/[\\/]/).pop() ?? '';
  try {
    return decodeURIComponent(name);
  } catch {
    return name;
  }
}

function assetKey(value: string): string {
  const name = filename(value);
  // Tmall encodes multiple sizes and formats as suffixes on the same asset filename.
  return name.replace(/(\.(?:jpe?g|png|gif|webp|avif))_(?:.*)$/i, '$1').toLowerCase();
}

function remoteImage(value: string, base?: string): string | undefined {
  try {
    const url = new URL(value.startsWith('//') ? `https:${value}` : value, base);
    if (url.protocol === 'http:') url.protocol = 'https:';
    if (url.protocol !== 'https:' || url.username || url.password || url.href.length > 2000) return;
    url.hash = '';
    return url.href;
  } catch {
    return;
  }
}

export function extractHtmlImages(html: string, files: File[] = []): HtmlImageSource[] {
  // A template keeps saved HTML inert. Only extracted URL strings enter the rendered page.
  const template = document.createElement('template');
  template.innerHTML = html.replace(/<!doctype[^>]*>|<\/?(?:html|head|body)(?:\s[^>]*)?>/gi, '');
  const candidates = new Map<string, HtmlImageSource>();
  const companions = new Map(files.filter((file) => extension.test(file.name)).map((file) => [assetKey(file.name), file]));
  const pageBase = template.content.querySelector('base[href], link[rel="canonical"][href]')?.getAttribute('href');
  const base = pageBase ? remoteImage(pageBase) : undefined;

  function add(raw: string | null, productImage = false, fromImageElement = false) {
    const value = raw?.trim();
    if (!value || value.length > 2000 || /^(?:data:|blob:|javascript:|file:)/i.test(value)) return;
    const title = filename(value);
    const url = remoteImage(value, /_files[\\/]/i.test(value) ? undefined : base);
    if (!title || (!extension.test(value) && (!fromImageElement || !url))) return;
    const key = assetKey(value);
    const previous = candidates.get(key);
    const file = companions.get(key);
    candidates.set(key, {
      key,
      title: file?.name ?? previous?.title ?? title,
      url: previous?.url ?? url,
      file,
      productImage: productImage || previous?.productImage,
    });
  }

  template.content.querySelectorAll(imageSelectors).forEach((node) => {
    const productImage = node.matches('meta') || /thumbnailPic|videoPic|mainPic|sku|gallery|desc/i.test(node.className);
    for (const attr of ['src', 'data-src', 'data-lazy-src', 'data-original', 'data-ks-lazyload', 'content']) {
      add(node.getAttribute(attr), productImage, true);
    }
    for (const attr of ['srcset', 'data-srcset']) {
      node.getAttribute(attr)?.split(',').forEach((entry) => add(entry.trim().split(/\s+/)[0], productImage, true));
    }
  });

  const text = html.replace(/\\u002F|\\\//gi, '/').replace(/&amp;/gi, '&');
  for (const match of text.matchAll(/(?:https?:)?\/\/[^\s"'<>\\()]+?\.(?:avif|gif|jpe?g|png|webp)(?:_[^\s"'<>\\()]*)?(?:\?[^\s"'<>\\()]*)?/gi)) {
    add(match[0]);
  }
  for (const file of companions.values()) add(file.name);
  return [...candidates.values()].sort((a, b) => Number(Boolean(b.productImage)) - Number(Boolean(a.productImage)));
}
