import type { ReactNode } from 'react';

interface ScrapbookHeadingProps {
  children: ReactNode;
  as?: 'h1' | 'h2' | 'h3';
  size?: 'md' | 'lg' | 'xl';
  showAsterisk?: 'left' | 'right' | 'none';
  className?: string;
}

/**
 * Signature scrapbook section heading inspired by the reference design:
 * Expressive cocoa brush-script resting over a soft pastel-blue selection bar
 * framed by thin dusty-blue vertical cursor handles with dot tips.
 */
export function ScrapbookHeading({
  children,
  as: Tag = 'h2',
  size = 'lg',
  showAsterisk = 'none',
  className = '',
}: ScrapbookHeadingProps) {
  const sizeClass =
    size === 'xl'
      ? 'text-[1.85rem] sm:text-[2.3rem] leading-[1.35]'
      : size === 'md'
        ? 'text-[1.45rem] sm:text-[1.75rem] leading-[1.35]'
        : 'text-[1.65rem] sm:text-[2.05rem] leading-[1.35]';

  return (
    <div className={`inline-flex items-center gap-2.5 max-w-full ${className}`}>
      {showAsterisk === 'left' && (
        <AsteriskFlowerSticker className="w-5 h-5 sm:w-6 sm:h-6 shrink-0 -rotate-12" />
      )}

      <Tag className={`relative inline-block font-script text-[#4A2511] px-2.5 py-0.5 ${sizeClass}`}>
        {/* Soft pastel-blue selection highlight backdrop */}
        <span
          aria-hidden="true"
          className="pointer-events-none absolute inset-x-0.5 top-[22%] bottom-[12%] bg-[#C6DAEC]/55 rounded-[2px]"
        />

        {/* Left cursor selection handle with top dot */}
        <span
          aria-hidden="true"
          className="pointer-events-none absolute left-0 top-[14%] bottom-[8%] w-[2px] bg-[#85ACCF]"
        >
          <span className="absolute -top-1.5 -left-[3px] w-2 h-2 rounded-full bg-[#85ACCF]" />
        </span>

        {/* Right cursor selection handle with bottom dot */}
        <span
          aria-hidden="true"
          className="pointer-events-none absolute right-0 top-[14%] bottom-[8%] w-[2px] bg-[#85ACCF]"
        >
          <span className="absolute -bottom-1.5 -left-[3px] w-2 h-2 rounded-full bg-[#85ACCF]" />
        </span>

        <span className="relative z-10">{children}</span>
      </Tag>

      {showAsterisk === 'right' && (
        <AsteriskFlowerSticker className="w-5 h-5 sm:w-6 sm:h-6 shrink-0 rotate-12" />
      )}
    </div>
  );
}

/** Chunky 6-petal asterisk flower stamp from the reference scrapbook aesthetic */
export function AsteriskFlowerSticker({
  color = '#85ACCF',
  className = 'w-6 h-6',
}: {
  color?: string;
  className?: string;
}) {
  return (
    <svg
      viewBox="0 0 32 32"
      fill="none"
      aria-hidden="true"
      className={className}
    >
      <path
        d="M16 3V29M4.74 9.5L27.26 22.5M27.26 9.5L4.74 22.5"
        stroke={color}
        strokeWidth="4.4"
        strokeLinecap="round"
      />
    </svg>
  );
}

/** Silver safety pin SVG pinning scrapbook photos and labels */
export function SafetyPinSticker({ className = 'w-8 h-8' }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 40 40"
      fill="none"
      aria-hidden="true"
      className={className}
    >
      {/* Back wire */}
      <path
        d="M27.5 8.5L11.5 28.5C9.8 30.6 10.1 33.6 12.2 35.1C14.2 36.6 17.1 36.1 18.6 34.1L33.5 14.2"
        stroke="#8C99A6"
        strokeWidth="2.1"
        strokeLinecap="round"
      />
      {/* Front clasp & spring coil */}
      <circle cx="14.5" cy="31.5" r="2.6" fill="#FDF9F0" stroke="#7A8694" strokeWidth="1.9" />
      <path
        d="M25.5 6.8C27.2 4.7 30.3 4.4 32.4 6.1C34.5 7.8 34.8 10.9 33.1 13L30.2 16.5L23 10.7L25.5 6.8Z"
        fill="#DCE3EA"
        stroke="#6E7B88"
        strokeWidth="1.7"
        strokeLinejoin="round"
      />
      <path
        d="M16.4 29.8L29.6 13.4"
        stroke="#5E6B78"
        strokeWidth="1.8"
        strokeLinecap="round"
      />
    </svg>
  );
}

/** Playful wrapped candy sticker */
export function CandySticker({ className = 'w-11 h-9' }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 56 40"
      fill="none"
      aria-hidden="true"
      className={className}
    >
      {/* Left wrapper flare */}
      <path
        d="M16 20L5 11.5C4.2 10.9 3 11.5 3.1 12.5L4.5 20L3.1 27.5C3 28.5 4.2 29.1 5 28.5L16 20Z"
        fill="#F6F0A3"
        stroke="#4A2511"
        strokeWidth="2"
        strokeLinejoin="round"
      />
      {/* Right wrapper flare */}
      <path
        d="M40 20L51 11.5C51.8 10.9 53 11.5 52.9 12.5L51.5 20L52.9 27.5C53 28.5 51.8 29.1 51 28.5L40 20Z"
        fill="#F6F0A3"
        stroke="#4A2511"
        strokeWidth="2"
        strokeLinejoin="round"
      />
      {/* Center oval candy body */}
      <ellipse
        cx="28"
        cy="20"
        rx="13.5"
        ry="11.5"
        fill="#C6DAEC"
        stroke="#4A2511"
        strokeWidth="2.1"
      />
      {/* Cute diagonal candy stripes */}
      <path
        d="M21 11.5C23.5 16.5 23.5 23.5 21 28.5M28 9C30.5 15.5 30.5 24.5 28 31M35 11.5C37 16.5 37 23.5 35 28.5"
        stroke="#FDF9F0"
        strokeWidth="2.2"
        strokeLinecap="round"
      />
      <ellipse
        cx="28"
        cy="20"
        rx="13.5"
        ry="11.5"
        stroke="#4A2511"
        strokeWidth="2.1"
      />
    </svg>
  );
}

/** Hand-drawn 4-point star sticker */
export function StarSticker({
  fill = '#F6F0A3',
  className = 'w-6 h-6',
}: {
  fill?: string;
  className?: string;
}) {
  return (
    <svg
      viewBox="0 0 28 28"
      fill="none"
      aria-hidden="true"
      className={className}
    >
      <path
        d="M14 2.5L16.8 11.2L25.5 14L16.8 16.8L14 25.5L11.2 16.8L2.5 14L11.2 11.2L14 2.5Z"
        fill={fill}
        stroke="#4A2511"
        strokeWidth="1.8"
        strokeLinejoin="round"
      />
    </svg>
  );
}

/** Hand-drawn pastel heart sticker */
export function HeartSticker({
  fill = '#C6DAEC',
  className = 'w-6 h-6',
}: {
  fill?: string;
  className?: string;
}) {
  return (
    <svg
      viewBox="0 0 28 28"
      fill="none"
      aria-hidden="true"
      className={className}
    >
      <path
        d="M14 23.5C14 23.5 4.5 17.6 4.5 10.6C4.5 7.4 7 5.2 9.8 5.2C11.8 5.2 13.3 6.3 14 7.8C14.7 6.3 16.2 5.2 18.2 5.2C21 5.2 23.5 7.4 23.5 10.6C23.5 17.6 14 23.5 14 23.5Z"
        fill={fill}
        stroke="#4A2511"
        strokeWidth="1.8"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

/** Cute butter cookie sticker */
export function CookieSticker({ className = 'w-10 h-10' }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 44 44"
      fill="none"
      aria-hidden="true"
      className={className}
    >
      <path
        d="M22 4.5C25 4.5 27.2 6.5 29.8 6.8C32.4 7.1 35.6 8.4 36.8 11.2C38 14 37.8 16.8 39.2 19.6C40.5 22.2 39.5 25.4 37.6 27.6C35.8 29.8 35.2 33 32.8 35C30.4 37 27.4 36.8 24.6 38.4C21.8 40 18.8 38.6 16.4 37.2C14 35.8 10.6 35.6 8.8 33C7 30.4 7.4 27.4 5.8 24.8C4.2 22.2 5.2 18.8 6.8 16.4C8.4 14 8.6 10.8 11.2 9C13.8 7.2 16.6 7.4 19.2 5.8C20.2 5.1 21.1 4.5 22 4.5Z"
        fill="#F6F0A3"
        stroke="#4A2511"
        strokeWidth="2"
        strokeLinejoin="round"
      />
      <circle cx="16.5" cy="16" r="2.2" fill="#4A2511" />
      <circle cx="27.5" cy="14.5" r="2" fill="#4A2511" />
      <circle cx="22.5" cy="23.5" r="2.4" fill="#4A2511" />
      <circle cx="14.5" cy="26.5" r="1.9" fill="#4A2511" />
      <circle cx="29.5" cy="27.5" r="2.1" fill="#4A2511" />
    </svg>
  );
}

/** Cute half-unwrapped chocolate bar sticker */
export function ChocolateSticker({ className = 'w-9 h-10' }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 40 46"
      fill="none"
      aria-hidden="true"
      className={className}
    >
      {/* Chocolate squares */}
      <rect
        x="7"
        y="4"
        width="26"
        height="22"
        rx="2.5"
        fill="#6D3F28"
        stroke="#4A2511"
        strokeWidth="2"
      />
      <line x1="20" y1="4" x2="20" y2="26" stroke="#4A2511" strokeWidth="1.6" />
      <line x1="7" y1="14.5" x2="33" y2="14.5" stroke="#4A2511" strokeWidth="1.6" />
      {/* Foil tear */}
      <path
        d="M6 21L13 24.5L20 20.5L27 24.5L34 21V27H6V21Z"
        fill="#FDF9F0"
        stroke="#4A2511"
        strokeWidth="1.8"
        strokeLinejoin="round"
      />
      {/* Pastel blue sleeve wrapper */}
      <rect
        x="6"
        y="25"
        width="28"
        height="17"
        rx="2"
        fill="#85ACCF"
        stroke="#4A2511"
        strokeWidth="2"
      />
      <line x1="12" y1="33.5" x2="28" y2="33.5" stroke="#FDF9F0" strokeWidth="2" strokeLinecap="round" />
    </svg>
  );
}
