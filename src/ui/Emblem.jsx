/** The Astraeus mark: an astrolabe — limb, ecliptic ring, and an eight-point star. */
export default function Emblem({ size = 22, spin = false, className = "" }) {
  const ticks = Array.from({ length: 24 }, (_, i) => i * 15);
  return (
    <svg
      width={size}
      height={size}
      viewBox="-50 -50 100 100"
      className={className}
      aria-hidden
      style={{ overflow: "visible" }}
    >
      <g fill="none" stroke="var(--accent)" strokeWidth="2.2">
        <circle r="46" />
        <circle r="38" strokeWidth="1.2" opacity="0.7" />
        {/* hour ticks on the limb */}
        {ticks.map((a) => (
          <line
            key={a}
            x1="0"
            y1={-46}
            x2="0"
            y2={a % 90 === 0 ? -38 : -42}
            transform={`rotate(${a})`}
            strokeWidth={a % 90 === 0 ? 2.2 : 1.2}
          />
        ))}
        {/* the rete: an offset ecliptic ring that turns */}
        <g>
          <circle cx="0" cy="-9" r="24" strokeWidth="1.4" opacity="0.85" />
          {spin && <animateTransform attributeName="transform" type="rotate" from="0" to="360" dur="24s" repeatCount="indefinite" />}
        </g>
      </g>
      {/* eight-point star */}
      <path
        d="M0,-30 L5,-5 L30,0 L5,5 L0,30 L-5,5 L-30,0 L-5,-5 Z"
        fill="var(--accent-bright)"
      />
      <path d="M0,-15 L3,-3 L15,0 L3,3 L0,15 L-3,3 L-15,0 L-3,-3 Z" fill="var(--accent)" transform="rotate(45)" opacity="0.8" />
      <circle r="2.6" fill="var(--ink-0)" />
    </svg>
  );
}
