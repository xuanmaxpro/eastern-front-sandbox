interface BrandMarkProps {
  size?: number;
}

/** 品牌标记：菱形罗盘 + 刻度线，与地图上的据点/接战符号保持同一几何语言。 */
export function BrandMark({ size = 34 }: BrandMarkProps) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 44 44"
      fill="none"
      aria-hidden="true"
      className="brand-mark"
    >
      <path d="M22 2.5 41.5 22 22 41.5 2.5 22Z" stroke="currentColor" strokeWidth="1.4" />
      <path
        d="M22 8.5 35.5 22 22 35.5 8.5 22Z"
        stroke="currentColor"
        strokeOpacity="0.42"
        strokeWidth="1"
        strokeDasharray="2.6 3.2"
      />
      <path d="M22 0v7M22 37v7M0 22h7M37 22h7" stroke="currentColor" strokeWidth="1.3" />
      <circle cx="22" cy="22" r="3.4" fill="currentColor" />
      <circle cx="22" cy="22" r="8.2" stroke="currentColor" strokeOpacity="0.3" strokeWidth="0.8" />
      <path d="M22 14.5v3M22 26.5v3M14.5 22h3M26.5 22h3" stroke="currentColor" strokeWidth="0.9" />
    </svg>
  );
}
