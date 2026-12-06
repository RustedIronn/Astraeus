import { useMemo } from "react";
import { useStore } from "../../state/store";
import { formatDistance, parseSpectral, rgbToCss, sig, SPECTRAL_ORDER, SPECTRAL_PALETTE } from "../../data/astro";
import styles from "./Observatory.module.css";


function useStats(catalog, gaiaCount) {
  return useMemo(() => {
    const N = catalog.count;
    const classes = Object.fromEntries([...SPECTRAL_ORDER, "Other"].map((k) => [k, 0]));
    const distBins = new Array(20).fill(0); // log10(pc) from 0 to 4, 0.2 dex bins
    let within10 = 0, within100 = 0, nakedEye = 0;
    const spectCache = new Map();
    const namedSet = new Set(catalog.named);
    for (let i = 1; i < N; i++) {
      const s = catalog.spect[i];
      let cls = spectCache.get(s);
      if (cls === undefined) {
        cls = parseSpectral(catalog.spectOf(i)).cls;
        cls = SPECTRAL_ORDER.includes(cls) ? cls : "Other";
        spectCache.set(s, cls);
      }
      classes[cls]++;
      const d = catalog.dist[i];
      if (d <= 10) within10++;
      if (d <= 100) within100++;
      if (catalog.mag[i] <= 6) nakedEye++;
      const b = Math.floor(Math.log10(Math.max(d, 1)) / 0.2);
      distBins[Math.min(Math.max(b, 0), 19)]++;
    }
    const rank = (key, dir, filter = () => true) => {
      const arr = [];
      for (let i = 1; i < N; i++) if (filter(i)) arr.push(i);
      return arr.sort((a, b) => dir * (key(a) - key(b))).slice(0, 8);
    };
    return {
      N,
      named: catalog.named.length,
      within10,
      within100,
      nakedEye,
      gaiaCount,
      classes,
      distBins,
      nearest: rank((i) => catalog.dist[i], 1),
      brightest: rank((i) => catalog.mag[i], 1),
      luminous: rank((i) => catalog.lum[i], -1, (i) => catalog.dist[i] < 1000 && catalog.lum[i] > 0 && namedSet.has(i)),
    };
  }, [catalog, gaiaCount]);
}

function Ranking({ title, rows, value }) {
  const catalog = useStore((s) => s.catalog);
  const select = useStore((s) => s.select);
  return (
    <div className={styles.rank}>
      <p className="eyebrow">{title}</p>
      <ol>
        {rows.map((i) => (
          <li key={i}>
            <button onClick={() => select(i)}>
              <span className={styles.rankName}>{catalog.name(i)}</span>
              <span className="mono">{value(i)}</span>
            </button>
          </li>
        ))}
      </ol>
    </div>
  );
}

export default function Statistics() {
  const catalog = useStore((s) => s.catalog);
  const gaia = useStore((s) => s.gaia);
  const st = useStats(catalog, gaia?.count ?? 0);
  const maxClass = Math.max(...Object.values(st.classes));
  const maxBin = Math.max(...st.distBins);

  return (
    <div className={styles.stats}>
      <dl className={styles.kpis}>
        {[
          ["Catalogued stars", st.N.toLocaleString()],
          ["Named", st.named.toLocaleString()],
          ["Naked-eye (V ≤ 6)", st.nakedEye.toLocaleString()],
          ["Within 10 pc", st.within10.toLocaleString()],
          ["Within 100 pc", st.within100.toLocaleString()],
          ["Gaia backdrop", st.gaiaCount ? st.gaiaCount.toLocaleString() : "loading…"],
        ].map(([k, v]) => (
          <div key={k}>
            <dt className="eyebrow">{k}</dt>
            <dd className="mono">{v}</dd>
          </div>
        ))}
      </dl>

      <section className={styles.chart}>
        <p className="eyebrow">Spectral classes</p>
        <div className={styles.bars}>
          {Object.entries(st.classes).map(([k, n]) => (
            <div key={k} className={styles.barRow}>
              <span className={`${styles.barKey} mono`}>{k === "Other" ? "—" : k}</span>
              <span className={styles.barTrack}>
                <span
                  className={styles.barFill}
                  style={{
                    width: `${(n / maxClass) * 100}%`,
                    background: k === "Other" ? "var(--text-ghost)" : rgbToCss(SPECTRAL_PALETTE[k], 0.85),
                  }}
                />
              </span>
              <span className={`${styles.barVal} mono`}>{((n / (st.N - 1)) * 100).toFixed(1)}%</span>
            </div>
          ))}
        </div>
        <p className={styles.caption}>
          A brightness-limited catalogue over-represents luminous A, F and K stars. In a volume-limited census, faint M dwarfs
          make up about three in four stars.
        </p>
      </section>

      <section className={styles.chart}>
        <p className="eyebrow">Distance distribution</p>
        <svg viewBox="0 0 200 74" className={styles.hist} preserveAspectRatio="none" role="img" aria-label="Histogram of star distances, log scale">
          {st.distBins.map((n, b) => {
            const h = (Math.sqrt(n) / Math.sqrt(maxBin)) * 62;
            return <rect key={b} x={b * 10 + 1} y={64 - h} width={8} height={h} />;
          })}
          <line x1="0" x2="200" y1="64.5" y2="64.5" />
        </svg>
        <div className={`${styles.histAxis} mono`}>
          <span>1 pc</span>
          <span>10</span>
          <span>100</span>
          <span>1,000</span>
          <span>10k</span>
        </div>
        <p className={styles.caption}>Bar height ∝ √count. Beyond ~100 pc only intrinsically bright stars make the catalogue.</p>
      </section>

      <div className={styles.ranks}>
        <Ranking title="Nearest" rows={st.nearest} value={(i) => formatDistance(catalog.dist[i]).ly} />
        <Ranking title="Brightest in our sky" rows={st.brightest} value={(i) => `V ${catalog.mag[i].toFixed(2)}`} />
        <Ranking title="Most luminous (named, < 1 kpc)" rows={st.luminous} value={(i) => `${sig(catalog.lum[i], 2)} L☉`} />
      </div>
    </div>
  );
}
