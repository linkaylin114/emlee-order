import { useState } from 'react';

interface ProductImageProps {
  src?: string;
  alt: string;
  className?: string;
  loading?: 'lazy' | 'eager';
}

export function ProductImage({
  src,
  alt,
  className = 'w-full h-full object-cover',
  loading = 'lazy',
}: ProductImageProps) {
  const [hasError, setHasError] = useState(false);

  if (!src || hasError) {
    return (
      <div
        className="w-full h-full emlee-stripes-blue-white flex flex-col items-center justify-center p-4 text-center select-none"
        role="img"
        aria-label={alt}
      >
        <div className="bg-white border border-[#43302E]/30 px-4 py-3 rounded-[4px]">
          <span className="font-bold tracking-tight text-base text-[#43302E] block leading-none">
            emlee order<span className="font-editorial italic">.</span>
          </span>
          <span className="text-[11px] text-[#755E5B] mt-1 block">Đồ ngon đang lên kệ</span>
        </div>
      </div>
    );
  }

  return (
    <img
      src={src}
      alt={alt}
      loading={loading}
      referrerPolicy="no-referrer"
      onError={() => setHasError(true)}
      className={className}
    />
  );
}
