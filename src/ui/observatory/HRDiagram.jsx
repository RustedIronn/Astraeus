import { useEffect, useMemo, useRef, useState } from "react";
import { useStore } from "../../state/store";
import { bvToTeff, sig } from "../../data/astro";
import styles from "./Observatory.module.css";

const X0 = -0.45, X1 = 2.15; // B–V
const Y0 = -9, Y1 = 17; // absolute magnitude (bright at top)
const PAD = { l: 52, r: 58, t: 34, b: 36 };

const REGIONS = [
  { text: "Main sequence", bv: 1.42, M: 10.2, rot: 31 },
  { text: "Red giants", bv: 1.2, M: -2.9, rot: 0 },
  { text: "Supergiants", bv: 0.9, M: -7.2, rot: 0 },
  { text: "White dwarfs", bv: 0.05, M: 14.2, rot: 0 },
];

export default function HRDiagram() {
  const catalog = useStore((s) => s.catalog);
  const selected = useStore((s) => s.selected);
  const colorMode = useStore((s) => s.colorMode);
  const select = useStore((s) => s.select);
  const wrapRef = useRef(null);
  const canvasRef = useRef(null);
  const [size, setSize] = useState({ w: 0, h: 0 });
  const [hover, setHover] = useState(null);

  const plotted = useMemo(() => {
    const out = [];
    for (let i = 0; i < catalog.count; i++) {
      const bv = catalog.ci[i];
      const M = catalog.absmag[i];
      if (Number.isFinite(bv) && Number.isFinite(M) && bv >= X0 && bv <= X1 && M >= Y0 && M <= Y1 && catalog.dist[i] > 0) out.push(i);
    }
    return Int32Array.from(out);
  }, [catalog]);

  useEffect(() => {
    const ro = new ResizeObserver(([e]) => setSize({ w: e.contentRect.width, h: e.contentRect.height }));
    ro.observe(wrapRef.current);
    return () => ro.disconnect();
  }, []);

  const iw = Math.max(0, size.w - PAD.l - PAD.r);
  const ih = Math.max(0, size.h - PAD.t - PAD.b);
  const sx = (bv) => PAD.l + ((bv - X0) / (X1 - X0)) * iw;
  const sy = (M) => PAD.t + ((M - Y0) / (Y1 - Y0)) * ih;

  // screen positions, reused for hit-testing
  const screen = useMemo(() => {
    const s = new Float32Array(plotted.length * 2);
    plotted.forEach((i, k) => {
      s[k * 2] = PAD.l + ((catalog.ci[i] - X0) / (X1 - X0)) * iw;
      s[k * 2 + 1] = PAD.t + ((catalog.absmag[i] - Y0) / (Y1 - Y0)) * ih;
    });
    return s;
  }, [plotted, catalog, iw, ih]);

  // draw the point cloud
  useEffect(() => {
    const cv = canvasRef.current;
    if (!cv || !size.w) return;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    cv.width = size.w * dpr;
    cv.height = size.h * dpr;
    const ctx = cv.getContext("2d");
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, size.w, size.h);
    ctx.globalCompositeOperation = "lighter";
    const c = catalog.colorsFor(colorMode);
    for (let k = 0; k < plotted.length; k++) {
      const i = plotted[k];
      ctx.fillStyle = `rgba(${(c[i * 3] * 255) | 0},${(c[i * 3 + 1] * 255) | 0},${(c[i * 3 + 2] * 255) | 0},0.32)`;
      ctx.fillRect(screen[k * 2] - 0.6, screen[k * 2 + 1] - 0.6, 1.3, 1.3);
    }
  }, [size, plotted, screen, catalog, colorMode]);

  const nearest = (e) => {
    const r = wrapRef.current.getBoundingClientRect();
    const x = e.clientX - r.left;
    const y = e.clientY - r.top;
    let best = null;
    let bd = 64; // 8px radius squared
    for (let k = 0; k < plotted.length; k++) {
      const dx = screen[k * 2] - x;
      const dy = screen[k * 2 + 1] - y;
      const d = dx * dx + dy * dy;
      if (d < bd || (d === bd && catalog.mag[plotted[k]] < catalog.mag[best])) {
        bd = d;
        best = plotted[k];
      }
    }
    return best;
  };

  const xTicks = [-0.4, 0, 0.5, 1, 1.5, 2];
  const yTicks = [-5, 0, 5, 10, 15];
  const tTicks = [30000, 10000, 7000, 5000, 4000, 3000];
  const lTicks = [1e4, 1e2, 1, 1e-2, 1e-4];
  const bvForTeff = (T) => {
    let lo = X0, hi = X1; // bisect: teff decreases with B–V
    for (let n = 0; n < 40; n++) {
      const mid = (lo + hi) / 2;
      if (bvToTeff(mid) > T) lo = mid;
      else hi = mid;
    }
    return (lo + hi) / 2;
  };
  const MforL = (L) => 4.83 - 2.5 * Math.log10(L);
  const sel = selected != null && Number.isFinite(catalog.ci[selected]) ? { x: sx(catalog.ci[selected]), y: sy(catalog.absmag[selected]) } : null;
  const hv = hover != null ? { i: hover, x: sx(catalog.ci[hover]), y: sy(catalog.absmag[hover]) } : null;

  return (
    <div className={styles.hrWrap}>
      <div
        ref={wrapRef}
        className={styles.hr}
        onPointerMove={(e) => setHover(nearest(e))}
        onPointerLeave={() => setHover(null)}
        onClick={(e) => {
          const i = nearest(e);
          if (i != null) select(i);
        }}
        style={{ cursor: hover != null ? "pointer" : "crosshair" }}
      >
        <canvas ref={canvasRef} style={{ width: size.w, height: size.h }} />
        {size.w > 0 && (
          <svg width={size.w} height={size.h} className={styles.hrAxes}>
            <rect x={PAD.l} y={PAD.t} width={iw} height={ih} className={styles.frame} />
            {xTicks.map((v) => (
              <g key={`x${v}`} transform={`translate(${sx(v)},${PAD.t + ih})`}>
                <line y2={5} />
                <text y={18} textAnchor="middle">{v}</text>
              </g>
            ))}
            {yTicks.map((v) => (
              <g key={`y${v}`} transform={`translate(${PAD.l},${sy(v)})`}>
                <line x2={-5} />
                <text x={-9} dy="0.35em" textAnchor="end">{v > 0 ? `+${v}` : v}</text>
              </g>
            ))}
            {tTicks.map((T) => (
              <g key={`t${T}`} transform={`translate(${sx(bvForTeff(T))},${PAD.t})`}>
                <line y2={-5} />
                <text y={-9} textAnchor="middle">{T >= 10000 ? `${T / 1000}k` : T.toLocaleString()}</text>
              </g>
            ))}
            {lTicks.map((L) => (
              <g key={`l${L}`} transform={`translate(${PAD.l + iw},${sy(MforL(L))})`}>
                <line x2={5} />
                <text x={9} dy="0.35em">{sig(L, 1)}</text>
              </g>
            ))}
            <text className={styles.axisTitle} x={PAD.l + iw / 2} y={size.h - 4} textAnchor="middle">Colour index B–V</text>
            <text className={styles.axisTitle} x={PAD.l + iw / 2} y={11} textAnchor="middle">Effective temperature (K)</text>
            <text className={styles.axisTitle} transform={`translate(13,${PAD.t + ih / 2}) rotate(-90)`} textAnchor="middle">Absolute magnitude</text>
            <text className={styles.axisTitle} transform={`translate(${size.w - 8},${PAD.t + ih / 2}) rotate(90)`} textAnchor="middle">Luminosity (L☉)</text>
            {REGIONS.map((r) => (
              <text key={r.text} className={styles.region} transform={`translate(${sx(r.bv)},${sy(r.M)}) rotate(${r.rot})`} textAnchor="middle">
                {r.text}
              </text>
            ))}
            <g transform={`translate(${sx(0.656)},${sy(4.83)})`} className={styles.sunMark}>
              <circle r={4} className={styles.halo} />
              <circle r={4} />
              <circle r={0.8} />
              <text x={8} dy="0.35em">Sun</text>
            </g>
            {hv && (
              <g transform={`translate(${hv.x},${hv.y})`} className={styles.hoverMark}>
                <circle r={6} />
                <text x={10} y={-8}>{catalog.name(hv.i)}</text>
              </g>
            )}
            {sel && (
              <g transform={`translate(${sel.x},${sel.y})`} className={styles.selMark}>
                <circle r={8} className={styles.halo} />
                <circle r={8} />
                <line x1={-14} x2={-10} />
                <line x1={10} x2={14} />
                <line y1={-14} y2={-10} />
                <line y1={10} y2={14} />
              </g>
            )}
          </svg>
        )}
      </div>
      <aside className={styles.hrNote}>
        <p className="eyebrow">Hertzsprung–Russell diagram</p>
        <p>
          <span className="mono">{plotted.length.toLocaleString()}</span> catalogue stars with a measured colour, plotted by
          colour (temperature) against intrinsic brightness.
        </p>
        <p>Most stars sit on the main sequence, fusing hydrogen. Giants and supergiants have left it; white dwarfs are the cooling cores left behind.</p>
        <p className={styles.muted}>Click a point to select that star.</p>
      </aside>
    </div>
  );
}
