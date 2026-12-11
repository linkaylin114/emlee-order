import { FileUp, FolderOpen } from 'lucide-react';
import { estimateSellingPrice, type SellingPriceSettings } from '../../utils/sellingPriceEstimate';
import { formatVnd } from '../../utils/format';
import { useEffect, useMemo, useState } from 'react';
import { htmlProductVariants, translateSourceVariant, type ProductSourceVariant, type TranslatedSourceVariant } from './productSourceVariants';
import { extractHtmlImages, type HtmlImageSource } from './htmlImageSources';
import { folderProductDetails, htmlProductDetails, productSourceFields, translateProductDetails,
  type ProductSourceField, type ProductSourceValues } from './productSourceDetails';

export interface SourceTranslations {
  fields: ProductSourceValues;
  variantNames: (string | undefined)[];
  /** Keys (field name or `variant_<index>`) the AI was unsure about. */
  uncertain: string[];
  /** Keys answered from the translation cache. */
  cached: string[];
  /** Vietnamese message when translation failed or was partial. */
  error?: string;
}

export interface TranslateOptions {
  /** Only translate these keys (field name or `variant_<index>`). */
  only?: string[];
  /** Ignore cached translations. */
  force?: boolean;
}

export interface DriveImportFolder {
  title: string;
  documents: { id: string; title: string }[];
  images: { title: string; url: string; preview: string }[];
}

export interface ImportedImage {
  title: string;
  url?: string;
  file?: File;
}

interface Candidate extends ImportedImage {
  key: string;
  preview?: string;
  productImage?: boolean;
}

interface ImageImportPanelProps {
  capacity: number;
  priceSettings: SellingPriceSettings;
  busy: boolean;
  onReadDrive: (folderUrl: string) => Promise<DriveImportFolder>;
  onReadDriveHtml: (folderUrl: string, fileId: string) => Promise<string>;
  onTranslate: (values: ProductSourceValues, variants: ProductSourceVariant[], options?: TranslateOptions) => Promise<SourceTranslations | null>;
  onApplyVariants: (variants: TranslatedSourceVariant[]) => void;
  onApplyDetails: (values: ProductSourceValues) => void;
  onAdd: (images: ImportedImage[]) => Promise<void>;
}

const inputClass = 'min-w-0 flex-1 rounded-lg border border-[#ddcbbd] bg-white px-3 py-2 text-sm';
const buttonClass = 'rounded-lg border border-[#ddcbbd] bg-white px-3 py-2 text-sm font-semibold disabled:opacity-45';
const smallButtonClass = 'rounded-md border border-[#ddcbbd] bg-white px-2 py-1 text-xs font-semibold disabled:opacity-45';
const hasHan = (value: string | undefined) => /\p{Script=Han}/u.test(value ?? '');
const variantRef = (key: string) => `variant:${key}`;

export function ImageImportPanel({ capacity, priceSettings, busy, onReadDrive, onReadDriveHtml, onTranslate, onApplyDetails, onApplyVariants, onAdd }: ImageImportPanelProps) {
  const [source, setSource] = useState<'html' | 'drive'>('html');
  const [html, setHtml] = useState('');
  const [htmlName, setHtmlName] = useState('');
  const [dragging, setDragging] = useState(false);
  const [folderFiles, setFolderFiles] = useState<File[]>([]);
  const [folderName, setFolderName] = useState('');
  const [driveLink, setDriveLink] = useState('');
  const [driveFolder, setDriveFolder] = useState<DriveImportFolder>();
  const [driveDocument, setDriveDocument] = useState('');
  const [details, setDetails] = useState<{ original: ProductSourceValues; draft: ProductSourceValues }>();
  const [selectedFields, setSelectedFields] = useState<ProductSourceField[]>([]);
  const [variants, setVariants] = useState<TranslatedSourceVariant[]>([]);
  const [selectedVariants, setSelectedVariants] = useState<string[]>([]);
  const [detailNotice, setDetailNotice] = useState('');
  const [photoStatus, setPhotoStatus] = useState<Record<string, boolean>>({});
  const [selection, setSelection] = useState<string[]>([]);
  const [onlyProduct, setOnlyProduct] = useState(false);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState('');
  // Fields/variants the admin edited by hand (never overwritten automatically) and ones needing review.
  const [edited, setEdited] = useState<string[]>([]);
  const [uncertain, setUncertain] = useState<string[]>([]);
  const [translating, setTranslating] = useState<string[]>([]);

  const htmlImages = useMemo(() => extractHtmlImages(html, folderFiles), [html, folderFiles]);
  const [filePreviews, setFilePreviews] = useState<Record<string, string>>({});
  useEffect(() => {
    const entries = htmlImages.flatMap(({ key, file }) => file ? [[key, URL.createObjectURL(file)] as const] : []);
    setFilePreviews(Object.fromEntries(entries));
    return () => entries.forEach(([, url]) => URL.revokeObjectURL(url));
  }, [htmlImages]);

  const candidates: Candidate[] = source === 'html'
    ? htmlImages.map((item: HtmlImageSource) => ({ ...item, preview: filePreviews[item.key] ?? item.url }))
    : (driveFolder?.images ?? []).map((item) => ({ ...item, key: item.url }));
  const matching = onlyProduct && source === 'html' ? candidates.filter((candidate) => candidate.productImage) : candidates;
  const selected = selection
    .map((key) => candidates.find((item) => item.key === key))
    .filter((candidate): candidate is Candidate => Boolean(candidate?.preview && photoStatus[candidate.preview]));
  const unavailable = candidates.filter(({ preview }) => !preview || photoStatus[preview] === false).length;
  const locked = pending || busy || translating.length > 0;

  function clearSelection() {
    setError('');
    setDetailNotice('');
    setDetails(undefined);
    setVariants([]);
    setSelectedVariants([]);
    setSelection([]);
    setEdited([]);
    setUncertain([]);
  }

  async function readHtml(file?: File) {
    if (!file) return;
    clearSelection();
    if (file.size > 20 * 1024 * 1024) {
      setError('File HTML tối đa 20 MB.');
      return;
    }
    setPending(true);
    try {
      const text = await file.text();
      setHtml(text);
      setHtmlName(file.name);
      setOnlyProduct(false);
      await prepareReview(text);
    } catch {
      setError('Không thể đọc file HTML.');
    } finally {
      setPending(false);
    }
  }

  async function readDrive() {
    clearSelection();
    setDriveFolder(undefined);
    setDriveDocument('');
    setPending(true);
    try {
      const result = await onReadDrive(driveLink);
      setDriveFolder(result);
      setDriveDocument(result.documents.length === 1 ? result.documents[0].id : '');
      if (!result.images.length) setError('Không tìm thấy tệp ảnh trong thư mục này.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Không thể đọc thư mục Drive.');
    } finally {
      setPending(false);
    }
  }

  async function prepareReview(htmlText?: string, folderTitle = '', preserveEdits = false) {
    const original = htmlText === undefined ? folderProductDetails(folderTitle) : htmlProductDetails(htmlText);
    const foundVariants = htmlText === undefined ? [] : htmlProductVariants(htmlText);
    const fields = Object.keys(original) as ProductSourceField[];
    if (!fields.length && !foundVariants.length) {
      setError('Không tìm thấy thông tin sản phẩm trong nguồn này.');
      setDetails(undefined);
      setVariants([]);
      return;
    }

    // Reading the same source again must not overwrite text the admin already edited by hand.
    const keptFields = preserveEdits
      ? fields.filter((field) => edited.includes(field) && details?.original[field] === original[field]) : [];
    const keptVariants = preserveEdits ? foundVariants.filter((variant) =>
      edited.includes(variantRef(variant.key)) && variants.some((row) => row.key === variant.key && row.original === variant.original)) : [];

    const local = translateProductDetails(original);
    setTranslating(['all']);
    const remote = await onTranslate(original, foundVariants).catch(() => null);
    setTranslating([]);
    const draft = { ...local, ...remote?.fields };
    for (const field of keptFields) draft[field] = details!.draft[field];
    const translatedVariants = foundVariants.map((variant, index) => ({
      ...variant,
      name: keptVariants.includes(variant) ? variants.find((row) => row.key === variant.key)!.name
        : remote?.variantNames[index] || translateSourceVariant(variant.original),
    }));
    const flagged = (remote?.uncertain ?? []).flatMap((key) => {
      if (key.startsWith('variant_')) {
        const variant = foundVariants[Number(key.slice(8))];
        return variant && !keptVariants.includes(variant) ? [variantRef(variant.key)] : [];
      }
      return keptFields.includes(key as ProductSourceField) ? [] : [key];
    });
    const partial = [...Object.values(draft), ...translatedVariants.map((variant) => variant.name)]
      .some((value) => hasHan(value));
    setDetails(fields.length ? { original, draft } : undefined);
    setVariants(translatedVariants);
    setSelectedVariants([]);
    setEdited([...keptFields, ...keptVariants.map((variant) => variantRef(variant.key))]);
    setUncertain(flagged);
    setSelectedFields(fields.filter((field) => draft[field] && !hasHan(draft[field])));
    const kept = keptFields.length + keptVariants.length;
    setDetailNotice([
      remote?.error,
      original.description && !draft.description ? 'Chưa có gợi ý mô tả. Bạn có thể viết thêm ở ô Mô tả chi tiết.' : '',
      htmlText === undefined
        ? 'Gợi ý lấy từ tên thư mục. Hãy chọn file HTML sản phẩm để đọc phân loại và thông tin chi tiết.'
        : partial ? 'Một số từ còn bằng tiếng Trung. Hãy chỉnh các mục còn chữ Trung trước khi điền vào sản phẩm.'
        : flagged.length ? 'Một số mục AI chưa chắc chắn. Hãy đối chiếu với bản gốc trước khi điền.'
        : 'Kiểm tra bản dịch và chọn nội dung bạn muốn điền.',
      kept ? `Đã giữ nguyên ${kept} mục bạn chỉnh tay.` : '',
    ].filter(Boolean).join(' '));
  }

  /** Re-translate specific fields (`name`...) and/or variants (`variant_<index>`); hand-edited items are skipped unless `explicit`. */
  async function retranslate(targets: string[], explicit: boolean) {
    if (!details && !variants.length) return;
    const isEdited = (target: string) => edited.includes(target.startsWith('variant_')
      ? variantRef(variants[Number(target.slice(8))]?.key ?? '') : target);
    const skipped = explicit ? [] : targets.filter(isEdited);
    const keys = targets.filter((target) => !skipped.includes(target));
    if (explicit && keys.some(isEdited) &&
        !window.confirm('Mục này đã được chỉnh tay. Dịch lại sẽ thay thế nội dung bạn đã sửa. Tiếp tục?')) return;
    if (!keys.length) {
      setDetailNotice(`Đã giữ nguyên ${skipped.length} mục bạn chỉnh tay.`);
      return;
    }
    setTranslating(keys);
    setError('');
    setDetailNotice('');
    const result = await onTranslate(details?.original ?? {}, variants, { only: keys, force: true }).catch(() => null);
    setTranslating([]);
    const fieldUpdates = keys.flatMap((key) => result?.fields[key as ProductSourceField] ? [[key as ProductSourceField, result.fields[key as ProductSourceField]!] as const] : []);
    const variantUpdates = keys.flatMap((key) => {
      const name = key.startsWith('variant_') ? result?.variantNames[Number(key.slice(8))] : undefined;
      return name ? [[variants[Number(key.slice(8))].key, name] as const] : [];
    });
    if (fieldUpdates.length) {
      setDetails((current) => current && { ...current, draft: { ...current.draft, ...Object.fromEntries(fieldUpdates) } });
      setSelectedFields((current) => [...new Set([...current.filter((field) => !fieldUpdates.some(([key]) => key === field)),
        ...fieldUpdates.filter(([, value]) => !hasHan(value)).map(([key]) => key)])]);
    }
    if (variantUpdates.length) {
      setVariants((current) => current.map((row) => {
        const update = variantUpdates.find(([key]) => key === row.key);
        return update ? { ...row, name: update[1] } : row;
      }));
    }
    const updatedRefs = [...fieldUpdates.map(([key]) => key as string), ...variantUpdates.map(([key]) => variantRef(key))];
    setEdited((current) => current.filter((key) => !updatedRefs.includes(key)));
    const flagged = (result?.uncertain ?? []).flatMap((key) =>
      key.startsWith('variant_') && variants[Number(key.slice(8))] ? [variantRef(variants[Number(key.slice(8))].key)] : [key]);
    setUncertain((current) => [...current.filter((key) => !updatedRefs.includes(key)), ...flagged.filter((key) => updatedRefs.includes(key))]);
    setDetailNotice([
      result?.error ?? (result ? '' : 'Không dịch được lúc này. Dữ liệu gốc được giữ nguyên.'),
      updatedRefs.length ? `Đã dịch lại ${updatedRefs.length} mục.` : '',
      skipped.length ? `Đã giữ nguyên ${skipped.length} mục bạn chỉnh tay.` : '',
    ].filter(Boolean).join(' '));
  }

  async function reviewDetails() {
    setPending(true);
    setError('');
    setDetailNotice('');
    try {
      if (source === 'html') await prepareReview(html, '', true);
      else if (driveDocument) await prepareReview(await onReadDriveHtml(driveLink, driveDocument), '', true);
      else await prepareReview(undefined, driveFolder?.title, true);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Không thể đọc thông tin sản phẩm.');
    } finally {
      setPending(false);
    }
  }

  function applyVariants() {
    const ready = variants.filter((variant) =>
      selectedVariants.includes(variant.key) && variant.name.trim() && !/\p{Script=Han}/u.test(variant.name)
    );
    if (!ready.length) return;
    onApplyVariants(ready);
    setSelectedVariants([]);
    setDetailNotice('Đã điền phân loại vào form. Kiểm tra giá ước tính, điền giá còn thiếu rồi lưu sản phẩm.');
  }

  function readyToApply(value: string | undefined) {
    return Boolean(value?.trim()) && !/\p{Script=Han}/u.test(value ?? '');
  }

  function applyDetails() {
    if (!details) return;
    const values = Object.fromEntries(selectedFields.flatMap((field) =>
      readyToApply(details.draft[field]) ? [[field, details.draft[field]!.trim()]] : []
    ));
    onApplyDetails(values);
    setDetailNotice('Đã điền vào form. Bấm Lưu cập nhật sản phẩm hoặc Tạo sản phẩm để lưu.');
    setDetails(undefined);
  }

  async function addSelected() {
    setPending(true);
    setError('');
    try {
      await onAdd(selected);
      setSelection([]);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Không thể thêm các ảnh đã chọn.');
    } finally {
      setPending(false);
    }
  }

  return (
    <div className="space-y-3 rounded-xl border border-[#e5d7c9] bg-white p-4">
      <div className="flex flex-wrap items-center gap-2">
        <button type="button" className={buttonClass} aria-pressed={source === 'html'} disabled={locked}
          onClick={() => {
            if (source === 'html') return;
            setSource('html');
            clearSelection();
            if (html) {
              setPending(true);
              void prepareReview(html).catch(() => setError('Không thể đọc thông tin sản phẩm.'))
                .finally(() => setPending(false));
            }
          }}>File HTML</button>
        <button type="button" className={buttonClass} aria-pressed={source === 'drive'} disabled={locked}
          onClick={() => { if (source !== 'drive') { setSource('drive'); clearSelection(); } }}>Thư mục Google Drive</button>
      </div>
      {source === 'html' ? (
        <div className="space-y-2">
          <div className="flex flex-wrap items-center gap-3">
            <label onDragOver={(event) => { event.preventDefault(); if (!locked) setDragging(true); }}
              onDragLeave={() => setDragging(false)}
              onDrop={(event) => {
                event.preventDefault();
                setDragging(false);
                if (locked) return;
                const file = event.dataTransfer.files?.[0];
                if (!file) return;
                if (!/\.html?$/i.test(file.name)) { setError('Chỉ nhận tệp HTML (.html hoặc .htm).'); return; }
                setError('');
                void readHtml(file);
              }}
              className={`relative flex min-w-64 flex-1 cursor-pointer flex-col items-center justify-center gap-1 rounded-lg border-2 border-dashed px-4 py-5 text-center text-sm font-semibold transition-colors focus-within:ring-2 focus-within:ring-[#7b3d28] has-[:disabled]:cursor-not-allowed has-[:disabled]:opacity-50 ${dragging ? 'border-[#7b3d28] bg-[#f7dec9] text-[#432719]' : 'border-[#ddcbbd] bg-white text-[#715648]'}`}>
              <FileUp size={22} aria-hidden="true" />
              <span>{dragging ? 'Thả tệp HTML vào đây' : 'Kéo tệp HTML vào đây'}</span>
              <span className="text-xs font-normal">hoặc bấm vào khung này để chọn tệp</span>
              <input aria-label="Tệp HTML sản phẩm" className="sr-only" type="file" accept=".html,.htm,text/html" disabled={locked}
                onChange={(event) => { const file = event.target.files?.[0]; event.target.value = ''; void readHtml(file); }} />
            </label>
            <label className={`${buttonClass} relative inline-flex cursor-pointer items-center gap-2 focus-within:ring-2 focus-within:ring-[#7b3d28]`}>
              <FolderOpen size={17} /> Chọn thư mục ảnh đi kèm
              <input aria-label="Chọn thư mục ảnh đi kèm" className="sr-only" type="file" webkitdirectory="" multiple disabled={locked}
                onChange={(event) => {
                  const files = Array.from(event.target.files ?? []);
                  setSelection([]);
                  setFolderFiles(files);
                  setFolderName(files[0]?.webkitRelativePath.split('/')[0] ?? '');
                  event.target.value = '';
                }} />
            </label>
          </div>
          {htmlName && <p className="break-all text-xs text-[#715648]">{htmlName}</p>}
          {folderName && <p className="break-all text-xs text-[#715648]">{folderName} · {folderFiles.length} tệp</p>}
          {candidates.some((candidate) => candidate.productImage) && (
            <label className="flex items-center gap-2 text-sm">
              <input type="checkbox" checked={onlyProduct} onChange={(event) => setOnlyProduct(event.target.checked)} />
              Chỉ xem ảnh có dấu hiệu thuộc album sản phẩm
            </label>
          )}
        </div>
      ) : (
        <div className="flex flex-wrap gap-2">
          <input className={inputClass} aria-label="Link thư mục Google Drive" placeholder="https://drive.google.com/drive/folders/..."
            value={driveLink} disabled={locked} onChange={(event) => {
              setDriveLink(event.target.value); setDriveFolder(undefined); setDriveDocument(''); clearSelection();
            }}
            onKeyDown={(event) => { if (event.key === 'Enter') { event.preventDefault(); if (driveLink.trim()) void readDrive(); } }} />
          <button type="button" className={buttonClass} disabled={locked || !driveLink.trim()} onClick={() => void readDrive()}>Đọc thư mục</button>
        </div>
      )}
      {((source === 'html' && html) || (source === 'drive' && driveFolder)) && (
        <div className="flex flex-wrap items-center gap-2 border-t border-[#e5d7c9] pt-3">
          {source === 'drive' && !!driveFolder?.documents.length && (
            <select className={inputClass} aria-label="File HTML sản phẩm trong Drive" disabled={locked} value={driveDocument}
              onChange={(event) => { setDriveDocument(event.target.value); setDetails(undefined); setVariants([]); setSelectedVariants([]); setDetailNotice(''); }}>
              <option value="">Dùng tên thư mục</option>
              {driveFolder.documents.map((file) => <option key={file.id} value={file.id}>{file.title}</option>)}
            </select>
          )}
          <button type="button" className={buttonClass} disabled={locked} onClick={() => void reviewDetails()}>
            Lấy thông tin &amp; dịch sang tiếng Việt
          </button>
        </div>
      )}
      {translating.length > 0 && <p role="status" className="text-sm text-[#715648]">Đang dịch bằng AI…</p>}
      {detailNotice && <p role="status" className="text-sm text-[#715648]">{detailNotice}</p>}
      {(details || variants.length > 0) && (
        <button type="button" className={buttonClass} disabled={locked}
          onClick={() => void retranslate([
            ...(details ? Object.keys(details.original) : []), ...variants.map((_row, index) => `variant_${index}`),
          ], false)}>Dịch lại toàn bộ</button>
      )}
      {details && (
        <div className="space-y-3 rounded-lg border border-[#e5d7c9] bg-[#fffaf4] p-3">
          {(Object.entries(details.original) as [ProductSourceField, string][]).map(([field, original]) => (
            <div key={field} className="space-y-1.5 border-b border-[#e5d7c9] pb-3 last:border-0">
              <div className="flex flex-wrap items-center gap-2">
                <label className="flex items-center gap-2 text-sm font-bold">
                  <input type="checkbox" checked={readyToApply(details.draft[field]) && selectedFields.includes(field)} disabled={locked || !readyToApply(details.draft[field])} onChange={(event) =>
                    setSelectedFields(event.target.checked ? [...selectedFields, field] : selectedFields.filter((key) => key !== field))
                  } /> {productSourceFields[field]}
                </label>
                <button type="button" className={smallButtonClass} disabled={locked}
                  aria-label={`Dịch lại: ${productSourceFields[field]}`}
                  onClick={() => void retranslate([field], true)}>
                  {translating.includes(field) || translating.includes('all') ? 'Đang dịch…' : 'Dịch lại'}
                </button>
                {edited.includes(field) && <span className="text-xs text-[#715648]">Đã chỉnh tay</span>}
              </div>
              <div className="grid gap-2 sm:grid-cols-2">
                <p className="whitespace-pre-wrap break-words rounded-lg bg-white p-2 text-xs text-[#715648]">{original}</p>
                <textarea aria-label={`Bản dịch nháp: ${productSourceFields[field]}`} className={inputClass} rows={field === 'description' ? 4 : 2}
                  value={details.draft[field] ?? ''} onChange={(event) => {
                    const value = event.target.value;
                    setDetails((current) => current && { ...current, draft: { ...current.draft, [field]: value } });
                    setEdited((current) => current.includes(field) ? current : [...current, field]);
                    setUncertain((current) => current.filter((key) => key !== field));
                  }} />
              </div>
              {!readyToApply(details.draft[field]) && <p className="text-xs text-[#715648]">Chỉnh bản dịch tiếng Việt để chọn mục này.</p>}
              {uncertain.includes(field) && <p role="status" className="text-xs font-semibold text-[#9a3b12]">Cần kiểm tra: AI chưa chắc chắn hoặc số liệu khác bản gốc. Hãy đối chiếu cột bên trái.</p>}
            </div>
          ))}
          <button type="button" className={buttonClass} disabled={locked || !selectedFields.some((field) => readyToApply(details.draft[field]))}
            onClick={applyDetails}>Điền các trường đã chọn</button>
        </div>
      )}
      {!!variants.length && (
        <section aria-label="Phân loại từ nguồn" className="space-y-3 rounded-lg border border-[#e5d7c9] bg-[#fffaf4] p-3">
          <h4 className="text-sm font-bold">Phân loại đã tìm thấy ({variants.length})</h4>
          <div className="space-y-2">
            {variants.map((variant, variantIndex) => {
              const estimate = estimateSellingPrice(variant, priceSettings);
              const translated = Boolean(variant.name.trim()) && !/\p{Script=Han}/u.test(variant.name);
              return (
                <div key={variant.key} className="grid gap-2 border-b border-[#e5d7c9] pb-2 last:border-0 sm:grid-cols-2">
                  <label className="flex items-start gap-2 text-sm text-[#715648]">
                    <input type="checkbox" checked={translated && selectedVariants.includes(variant.key)} disabled={locked || !translated}
                      aria-label={`Chọn phân loại ${variant.name}`}
                      onChange={(event) => setSelectedVariants(event.target.checked
                        ? [...selectedVariants, variant.key] : selectedVariants.filter((key) => key !== variant.key))}
                      className="mt-1" />
                    <span>{variant.original}{variant.sku && <span className="block text-xs">SKU {variant.sku}</span>}</span>
                  </label>
                  <div className="space-y-1">
                    <input aria-label={`Tên tiếng Việt cho phân loại ${variant.sku || variant.original}`}
                      className={`${inputClass} w-full`} maxLength={200} value={variant.name}
                      onChange={(event) => {
                        const name = event.target.value;
                        setVariants((current) => current.map((row) => row.key === variant.key ? { ...row, name } : row));
                        setEdited((current) => current.includes(variantRef(variant.key)) ? current : [...current, variantRef(variant.key)]);
                        setUncertain((current) => current.filter((key) => key !== variantRef(variant.key)));
                      }} />
                    <div className="flex flex-wrap items-center gap-2">
                      <button type="button" className={smallButtonClass} disabled={locked}
                        aria-label={`Dịch lại phân loại ${variant.sku || variant.original}`}
                        onClick={() => void retranslate([`variant_${variantIndex}`], true)}>
                        {translating.includes(`variant_${variantIndex}`) || translating.includes('all') ? 'Đang dịch…' : 'Dịch lại'}
                      </button>
                      {edited.includes(variantRef(variant.key)) && <span className="text-xs text-[#715648]">Đã chỉnh tay</span>}
                    </div>
                    {uncertain.includes(variantRef(variant.key)) && <p role="status" className="text-xs font-semibold text-[#9a3b12]">Cần kiểm tra: AI chưa chắc chắn hoặc số liệu khác bản gốc.</p>}
                    {estimate !== undefined && <p className="text-xs text-[#715648]">Giá ước tính {formatVnd(estimate)} · {variant.couponCny} CNY · {variant.weightGrams} g</p>}
                    {!translated && <p className="text-xs text-[#715648]">Nhập tên tiếng Việt để chọn phân loại này.</p>}
                  </div>
                </div>
              );
            })}
          </div>
          <button type="button" className={buttonClass} disabled={locked || !variants.some((variant) =>
            selectedVariants.includes(variant.key) && variant.name.trim() && !/\p{Script=Han}/u.test(variant.name))}
            onClick={applyVariants}>Thêm phân loại đã chọn</button>
        </section>
      )}
      {pending && !translating.length && <p role="status" className="text-sm text-[#715648]">Đang xử lý…</p>}
      {error && <p role="alert" className="text-sm text-red-800">{error}</p>}
      {source === 'html' && html && !candidates.length && <p className="text-sm text-[#715648]">Không tìm thấy ảnh. Hãy thử chọn thư mục đi kèm file HTML.</p>}
      {!!candidates.length && (
        <>
          <p className="text-sm text-[#715648]">
            {matching.length} ảnh trong danh sách · {unavailable} ảnh chưa mở được · Đã chọn {selected.length}/{capacity}
          </p>
          <div className="grid max-h-[30rem] grid-cols-2 gap-2 overflow-auto sm:grid-cols-3 md:grid-cols-5">
            {matching.map((candidate) => {
              const { key, title, preview } = candidate;
              const checked = selection.includes(key);
              const ready = Boolean(preview && photoStatus[preview]);
              const failed = !preview || photoStatus[preview] === false;
              return (
                <label key={key} className={`min-w-0 overflow-hidden rounded-lg border p-1.5 ${checked ? 'border-[#7b3d28] bg-[#fff0ce]' : 'border-[#e5d7c9]'}`}>
                  <div className="relative aspect-square overflow-hidden rounded bg-[#f7f1ea]">
                    {!failed && preview ? <img key={preview} src={preview} loading="lazy" referrerPolicy="no-referrer" alt=""
                      className="h-full w-full object-contain" onLoad={() => setPhotoStatus((prev) => ({ ...prev, [preview]: true }))}
                      onError={() => setPhotoStatus((prev) => ({ ...prev, [preview]: false }))} />
                      : <div className="grid h-full place-items-center p-1 text-center text-xs text-[#715648]">{preview ? 'Ảnh không mở được' : 'Cần thư mục ảnh đi kèm'}</div>}
                    <input type="checkbox" title={title} aria-label={`Chọn ảnh ${title}`} checked={checked && ready}
                      disabled={locked || !ready || (!checked && selected.length >= capacity)}
                      className="absolute left-2 top-2 h-4 w-4"
                      onChange={(event) => setSelection(event.target.checked ? [...selection, key] : selection.filter((id) => id !== key))} />
                  </div>
                  <p title={title} className="truncate pt-1 text-xs text-[#715648]">{title}</p>
                </label>
              );
            })}
          </div>
          <button type="button" disabled={locked || !selected.length || selected.length > capacity}
            className="rounded-lg bg-[#7b3d28] px-4 py-2 text-sm font-semibold text-white disabled:opacity-45"
            onClick={() => void addSelected()}>Thêm {selected.length} ảnh đã chọn</button>
        </>
      )}
    </div>
  );
}
