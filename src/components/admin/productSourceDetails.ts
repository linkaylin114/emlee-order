export const productSourceFields = {
  name: 'Tên sản phẩm',
  brand: 'Thương hiệu',
  origin: 'Xuất xứ',
  shelf_life: 'Hạn sử dụng',
  storage_note: 'Bảo quản',
  short_description: 'Mô tả ngắn',
  description: 'Mô tả chi tiết',
} as const;

export type ProductSourceField = keyof typeof productSourceFields;
export type ProductSourceValues = Partial<Record<ProductSourceField, string>>;

const phrases = Object.entries({
  '请置于阴凉干燥处保存,避免阳光直射。': 'Bảo quản nơi khô ráo, thoáng mát, tránh ánh nắng trực tiếp.',
  '请置于阴凉干燥处保存，避免阳光直射。': 'Bảo quản nơi khô ráo, thoáng mát, tránh ánh nắng trực tiếp.',
  '详见包装说明': 'Xem chi tiết trên bao bì',
  '冻干草莓': 'dâu tây sấy lạnh',
  '凍乾草莓': 'dâu tây sấy lạnh',
  '雪花酥': 'bánh tuyết',
  '羊奶': 'sữa dê',
  '草莓味': 'vị dâu tây',
  '三只松鼠': 'Three Squirrels',
  '比比赞': 'Bibizan',
  '纯可可脂': 'Bơ ca cao nguyên chất',
  '黑巧克力': 'Sô-cô-la đen',
  '芒果干': 'Xoài sấy',
  '厚切大片': 'lát dày, miếng lớn',
  '中国大陆': 'Trung Quốc đại lục',
  '安徽省': 'tỉnh An Huy',
  '芜湖市': 'thành phố Vu Hồ',
  '礼盒装': 'Hộp quà',
  '避免阳光直射': 'tránh ánh nắng trực tiếp',
  '阴凉干燥处': 'nơi khô ráo, thoáng mát',
  '冷藏保存': 'bảo quản lạnh',
  '常温保存': 'bảo quản ở nhiệt độ thường',
  '净含量': 'Khối lượng tịnh',
  '包装规格': 'Quy cách đóng gói',
  '配料表': 'Thành phần',
  '不添加蔗糖': 'không thêm đường sucrose',
  '水果干': 'trái cây sấy',
  '蜜饯果脯': 'mứt trái cây',
  '休闲食品': 'đồ ăn vặt',
  '小零食': 'đồ ăn vặt',
  '低钠': 'ít natri',
  '包装': 'đóng gói',
}).sort(([left], [right]) => right.length - left.length);

const plain = (value: string | null | undefined) => (value ?? '').replace(/\s+/g, ' ').trim();

function cleanTitle(value: string) {
  return plain(value).replace(/\s*-\s*(?:tmall\.com\s*天猫|taobao\.com\s*淘宝网)(?:_files|\.files)?(?:\.html?)?$/i, '');
}

function briefTitle(value: string) {
  const title = cleanTitle(value);
  const bracketed = /^【([^】]+)】/.exec(title)?.[1];
  if (bracketed) return bracketed.replace(/_/g, ' · ');
  // Saved Tmall folder names often append search keywords after the first selling point.
  return title.replace(/(?:水果干解馋|解馋小零食|健身代餐|休闲食品批发).*$/, '');
}

export function folderProductDetails(title: string): ProductSourceValues {
  const name = briefTitle(title);
  if (!name) return {};
  const brand = /三只松鼠|Three Squirrels/i.test(name) ? '三只松鼠'
    : /比比赞|Bibizan/i.test(name) ? '比比赞' : undefined;
  return brand ? { name, brand } : { name };
}

export function htmlProductDetails(html: string): ProductSourceValues {
  const template = document.createElement('template');
  template.innerHTML = html.replace(/<!doctype[^>]*>|<\/?(?:html|head|body)(?:\s[^>]*)?>/gi, '');
  const root = template.content;
  const meta = (name: string) => plain(root.querySelector(`meta[property="${name}"], meta[name="${name}"]`)?.getAttribute('content'));
  const pageTitle = briefTitle(meta('og:title') || plain(root.querySelector('title')?.textContent));
  const attributes = new Map<string, string>();
  root.querySelectorAll('[class*="generalParamsInfoItemTitle"], [class*="emphasisParamsInfoItemTitle"]').forEach((label) => {
    const second = label.nextElementSibling;
    const firstText = plain(label.getAttribute('title') || label.textContent);
    const secondText = plain(second?.getAttribute('title') || second?.textContent);
    const flipped = label.className.includes('emphasisParamsInfoItemTitle');
    if (firstText && secondText) attributes.set(flipped ? secondText : firstText, flipped ? firstText : secondText);
  });

  let structured: Record<string, unknown> = {};
  for (const node of root.querySelectorAll('script[type="application/ld+json"]')) {
    try {
      const data = JSON.parse(node.textContent ?? '');
      const nodes = Array.isArray(data) ? data : (data?.['@graph'] ?? [data]);
      if (!Array.isArray(nodes)) continue;
      const found = nodes.find((entry) => entry && typeof entry === 'object' && [entry['@type']].flat().includes('Product'));
      if (found) { structured = found; break; }
    } catch {
      // Invalid structured data does not prevent reading visible product attributes.
    }
  }
  const text = (value: unknown) => typeof value === 'string' ? plain(value) : '';
  const get = (...keys: string[]) => keys.map((key) => attributes.get(key) ?? '').find(Boolean) ?? '';
  const brandNode = structured.brand;
  const brand = get('品牌') || text(brandNode) ||
    (brandNode && typeof brandNode === 'object' && 'name' in brandNode ? text(brandNode.name) : '');
  const weight = get('单件净含量', '净含量', '净重');
  const productName = get('品名');
  const name = text(structured.name) || (productName ? [brand.split('/')[0], productName, weight].filter(Boolean).join(' ') : pageTitle);
  const specifics = [
    ['净含量', weight], ['包装规格', get('包装规格')], ['配料表', get('配料表', '配料')],
  ].filter(([, value]) => value).map(([label, value]) => `${label}: ${value}`);
  const summary = meta('og:description') || meta('description');
  const result: ProductSourceValues = {
    name, brand, origin: get('产地', '原产地'), shelf_life: get('保质期'),
    storage_note: get('储藏方法', '储存方式', '贮存条件', '保存方法'),
    short_description: summary,
    description: [text(structured.description), ...specifics].filter(Boolean).join('\n'),
  };
  return Object.fromEntries(Object.entries(result).filter(([, value]) => value));
}

export function translateProductDetails(values: ProductSourceValues): ProductSourceValues {
  return Object.fromEntries(Object.entries(values).map(([field, original]) => {
    const strawberryGoatMilkSnowflake = /三只松鼠|Three Squirrels/i.test(original) &&
      /冻干草莓|凍乾草莓/.test(original) && /羊奶芙/.test(original) && /雪花酥/.test(original);
    if (field === 'name' && strawberryGoatMilkSnowflake) {
      const weight = /(?:^|[^0-9])(\d+(?:[.,]\d+)?)\s*(kg|g|克|千克)(?![a-z])/i.exec(original);
      const pack = weight ? ` – ${weight[1]} ${weight[2] === '克' ? 'g' : weight[2] === '千克' ? 'kg' : weight[2].toLowerCase()}` : '';
      return [field, `Bánh tuyết sữa dê dâu tây sấy lạnh Three Squirrels${pack}`];
    }
    let translated = original.replace(/Three Squirrels\/三只松鼠/gi, 'Three Squirrels')
      .replace(/(\d+)\s*(kg|g|ml)(?![a-z])/gi, '$1 $2');
    for (const [from, to] of phrases) translated = translated.replaceAll(from, to);
    translated = translated
      .replace(/(\d+)\s*天/g, '$1 ngày')
      .replace(/(\d+)\s*个月/g, '$1 tháng')
      .replace(/(\d+)\s*盒/g, '$1 hộp')
      .replace(/([^\s\d])(\d+\s+(?:g|kg|ml)\b)/gi, '$1 $2')
      .replace(/^(Bibizan|Three Squirrels)\s*(Xoài sấy|Sô-cô-la đen)\s*(.*)$/i, (_match, brand, name, rest) => {
        const sliced = /^(\d+\s+(?:kg|g|ml))\s*(lát dày.*)$/i.exec(rest);
        return sliced ? `${name} ${sliced[2]} ${brand} – ${sliced[1]}` : `${name} ${brand}${rest ? ` – ${rest}` : ''}`;
      });
    return [field, translated.trim()];
  }));
}
