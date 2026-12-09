import type { PriceEstimateInputs } from '../../utils/sellingPriceEstimate';

export interface ProductSourceVariant extends PriceEstimateInputs {
  key: string;
  sku: string;
  original: string;
}

export interface TranslatedSourceVariant extends ProductSourceVariant {
  name: string;
}

function parseEmbeddedObject(source: string, start: number): unknown {
  let depth = 0;
  let quoted = false;
  let escape = false;
  for (let index = start; index < source.length; index++) {
    const character = source[index];
    if (quoted) {
      if (escape) escape = false;
      else if (character === '\\') escape = true;
      else if (character === '"') quoted = false;
    } else if (character === '"') {
      quoted = true;
    } else if (character === '{') {
      depth++;
    } else if (character === '}' && --depth === 0) {
      try { return JSON.parse(source.slice(start, index + 1)); } catch { return undefined; }
    }
  }
}

function skuCouponPrices(html: string): Map<string, number> {
  const prices = new Map<string, number>();
  for (const marker of html.matchAll(/"sku2info"\s*:\s*(?=\{)/g)) {
    const data = parseEmbeddedObject(html, marker.index + marker[0].length);
    if (!data || typeof data !== 'object') continue;
    for (const [sku, row] of Object.entries(data)) {
      const cents = row?.subPrice?.priceMoney;
      if (sku === '0' || !/^[0-9]+$/.test(String(cents))) continue;
      const cny = Number(cents) / 100;
      if (Number.isFinite(cny) && !prices.has(sku)) prices.set(sku, cny);
    }
  }
  return prices;
}

function weightOfSku(label: string): number | undefined {
  const weights = [...label.matchAll(/(\d+(?:\.\d+)?)\s*(kg|公斤|千克|g|克)(?![a-z])(?:\s*[*×xX]\s*(\d+))?/gi)];
  if (weights.length !== 1) return;
  const [, weight, unit, count] = weights[0];
  return Number(weight) * (/^(kg|公斤|千克)$/i.test(unit) ? 1000 : 1) * Number(count ?? 1);
}

export function htmlProductVariants(html: string): ProductSourceVariant[] {
  const prices = skuCouponPrices(html);
  for (const marker of html.matchAll(/"skuBase"\s*:\s*(?=\{)/g)) {
    const data = parseEmbeddedObject(html, marker.index + marker[0].length);
    if (!data || typeof data !== 'object') continue;
    const { props, skus } = data as Record<string, unknown>;
    if (!Array.isArray(props) || !Array.isArray(skus)) continue;
    const names = new Map<string, string>();
    for (const group of props) {
      if (!group || !Array.isArray(group.values)) continue;
      for (const value of group.values) {
        if (value && typeof value.name === 'string' && value.name.trim()) {
          names.set(`${group.pid}:${value.vid}`, value.name.trim());
        }
      }
    }
    const variants = new Map<string, ProductSourceVariant>();
    for (const sku of skus) {
      if (!sku || typeof sku.propPath !== 'string' || !/^\d{1,40}$/.test(String(sku.skuId))) continue;
      const ids = sku.propPath.split(';').filter(Boolean);
      const labels = ids.map((id: string) => names.get(id));
      if (!labels.length || labels.some((label: string | undefined) => !label)) continue;
      const key = String(sku.skuId);
      const original = labels.join(' · ');
      variants.set(key, { key, sku: key, original, couponCny: prices.get(key), weightGrams: weightOfSku(original) });
    }
    if (variants.size) return [...variants.values()];
  }

  const template = document.createElement('template');
  template.innerHTML = html.replace(/<!doctype[^>]*>|<\/?(?:html|head|body)(?:\s[^>]*)?>/gi, '');
  const fields = [...template.content.querySelectorAll('[class*="generalParamsInfoItemTitle"]')];
  const label = fields.find((node) => /^(?:食品口味|口味|规格|型号|颜色分类)$/.test(node.textContent?.trim() ?? ''));
  const text = label?.nextElementSibling?.getAttribute('title') ?? label?.nextElementSibling?.textContent ?? '';
  const items = text.trim().split(/\s+(?=【)/).filter(Boolean);
  return [...new Set(items)].map((original, index) => ({ key: `label-${index}`, sku: '', original, weightGrams: weightOfSku(original) }));
}

const glossary = [
  ['自律苦_0添加蔗糖', 'Vị đắng, không thêm đường sucrose'],
  ['先苦后甜', 'Đắng trước, ngọt sau'],
  ['偏甜', 'Thiên ngọt'],
  ['黑巧克力', 'sô-cô-la đen'],
  ['牛奶巧克力', 'sô-cô-la sữa'],
  ['原味', 'Vị nguyên bản'],
  ['抹茶', 'Matcha'],
  ['草莓', 'Dâu tây'],
  ['芒果', 'Xoài'],
  ['混合装', 'Hộp tổng hợp'],
] as const;

export function translateSourceVariant(original: string): string {
  let text = original;
  for (const [from, to] of glossary) text = text.replaceAll(from, to);
  return text
    .replace(/【共(\d+)包】([\d%、]+)各(\d+)盒/g, (_all, packs, flavors, units) =>
      `Combo ${flavors.replaceAll('、', ', ')} · mỗi vị ${units} hộp (${packs} gói)`)
    .replace(/【([^】]*?)_?共(\d+)包】/g, (_all, note, packs) => `${note ? `${note} · ` : ''}${packs} gói · `)
    .replace(/(\d+)(kg|g|ml)\s*[*×x]\s*(\d+)/gi, '$3 hộp × $1 $2')
    .replace(/(\d+)\s*(kg|g|ml)(?![a-z])/gi, '$1 $2')
    .replace(/(\d+)%\s*(sô-cô-la (?:đen|sữa))\s*/gi, '$2 $1% · ')
    .replace(/(\d+)盒/g, '$1 hộp')
    .replace(/(\d+)包/g, '$1 gói')
    .replace(/[_【】]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}
