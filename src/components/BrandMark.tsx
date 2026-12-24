/** Engraved eight-point compass rose. */
export function BrandMark({ size = 38 }: { size?: number }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="-25 -25 50 50"
      className="brand-mark"
      aria-hidden="true"
      stroke="currentColor"
      fill="none"
    >
      <circle r="18" strokeWidth=".65" />
      <circle r="20" strokeWidth="2" strokeDasharray=".6 2.54" />
      {Array.from({ length: 8 }, (_, n) => (
        <g key={n} transform={'rotate(' + n * 45 + ') scale(' + (n % 2 ? 0.64 : 1) + ')'}>
          <path d="M-3 -4 0 -24 3 -4 0 0Z" fill="#112128" strokeWidth=".95" />
          <path d="M0 -24V0L-3 -4Z" fill="currentColor" stroke="none" />
        </g>
      ))}
      <circle r="3.5" fill="#112128" />
      <circle r="1" fill="currentColor" />
    </svg>
  );
}
