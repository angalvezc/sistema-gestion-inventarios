// Marca de StockFlow: un cupón con su talón troquelado y las iniciales en carbón.
export default function BrandMark({ size = 40, inverted = false }) {
  const paper = inverted ? '#1b2a4a' : '#ffffff';
  const ink = inverted ? '#ffffff' : '#1b2a4a';
  return (
    <svg width={size} height={size} viewBox="0 0 40 40" aria-hidden="true">
      <path
        d="M6 6h20.5a3.5 3.5 0 0 0 7 0H34a2 2 0 0 1 2 2v24a2 2 0 0 1-2 2h-.5a3.5 3.5 0 0 0-7 0H6a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2z"
        fill={paper}
      />
      <path d="M30 11v18" stroke={ink} strokeWidth="1.5" strokeDasharray="2 2.2" opacity="0.45" />
      <text
        x="16"
        y="25.5"
        textAnchor="middle"
        fontFamily="Barlow Condensed, Barlow, sans-serif"
        fontWeight="700"
        fontSize="15"
        letterSpacing="0.5"
        fill="#5b3e8c"
      >
        SF
      </text>
    </svg>
  );
}
