// Small drawing of a building in its own style + colours. Shown until a real photo is uploaded.
export default function StyleThumb({ project }) {
  const { style, primary_color: wall, secondary_color: trim, roof_color: roof } = project;
  const windows = (x, y, cols, rows, w, h, gapX, gapY, fill) =>
    Array.from({ length: cols * rows }, (_, i) => (
      <rect key={`${x}-${i}`} x={x + (i % cols) * gapX} y={y + Math.floor(i / cols) * gapY} width={w} height={h} fill={fill} />
    ));
  return (
    <svg className="style-thumb" viewBox="0 0 160 90" preserveAspectRatio="xMidYMax slice" aria-hidden="true">
      <rect width="160" height="90" fill="var(--glow)" />
      <rect y="80" width="160" height="10" fill="var(--scene-grass)" />
      {style === 'modern_glass' && (
        <>
          <rect x="42" y="16" width="36" height="66" fill={trim} />
          <rect x="82" y="8" width="36" height="74" fill={trim} />
          <rect x="42" y="13" width="36" height="4" fill={roof} />
          <rect x="82" y="5" width="36" height="4" fill={roof} />
          {windows(45, 20, 3, 8, 8, 5, 11, 7.5, wall)}
          {windows(85, 12, 3, 9, 8, 5, 11, 7.5, wall)}
        </>
      )}
      {style === 'brick_classic' && (
        <>
          <polygon points="30,34 80,16 130,34" fill={roof} />
          <rect x="34" y="34" width="92" height="48" fill={wall} />
          {windows(41, 40, 6, 3, 8, 10, 14, 14, trim)}
        </>
      )}
      {style === 'slim_tower' && (
        <>
          <rect x="72" y="3" width="16" height="5" fill={roof} />
          <rect x="66" y="8" width="28" height="74" fill={wall} />
          {Array.from({ length: 11 }, (_, i) => <rect key={i} x="61" y={11 + i * 6.5} width="38" height="2.4" rx="1.2" fill={trim} />)}
        </>
      )}
      {style === 'courtyard' && (
        <>
          {[34, 88].map((x) => (
            <g key={x}>
              <polygon points={`${x - 5},32 ${x + 19},18 ${x + 43},32`} fill={roof} />
              <rect x={x} y="32" width="38" height="50" fill={wall} />
              {windows(x + 6, 37, 2, 4, 9, 6, 16, 11, trim)}
            </g>
          ))}
        </>
      )}
    </svg>
  );
}
