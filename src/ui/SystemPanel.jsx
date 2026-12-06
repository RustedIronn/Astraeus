import { useEffect, useMemo, useState } from "react";
import { Pause, Play } from "lucide-react";
import { useStore } from "../state/store";
import { buildSystemModel } from "../data/systemModel";
import { sig } from "../data/astro";
import styles from "./SystemPanel.module.css";

const SPEEDS = [
  { v: 1, label: "1 d/s" },
  { v: 30, label: "30 d/s" },
  { v: 365.25, label: "1 yr/s" },
];

function Elapsed() {
  const [t, setT] = useState(0);
  useEffect(() => {
    const id = setInterval(() => setT(useStore.getState().systemTime ?? 0), 250);
    return () => clearInterval(id);
  }, []);
  return <span className="mono">{t < 730 ? `${Math.floor(t)} d` : `${(t / 365.25).toFixed(1)} yr`}</span>;
}

export default function SystemPanel({ star }) {
  const exo = useStore((s) => s.exo);
  const scale = useStore((s) => s.systemScale);
  const speed = useStore((s) => s.systemSpeed);
  const active = useStore((s) => s.systemPlanet);
  const setSystem = useStore((s) => s.setSystem);
  const [lastSpeed, setLastSpeed] = useState(30);
  const model = useMemo(() => buildSystemModel(star, exo), [star, exo]);
  if (!model) return null;
  const { star: s, hz, planets } = model;

  return (
    <div className={styles.panel}>
      <header>
        <p className="eyebrow">Planetary system</p>
        <h2 className={styles.name}>{star.name}</h2>
        <p className={`${styles.stats} mono`}>
          {Math.round(s.teff / 10) * 10} K · {sig(s.radius, 3)} R☉ · {sig(s.lum, 3)} L☉ · ~{sig(s.mass, 2)} M☉
        </p>
      </header>

      <div className={styles.controls}>
        <div className={styles.group} role="radiogroup" aria-label="Scale">
          <span className="eyebrow">Scale</span>
          {[
            ["readable", "Readable"],
            ["true", "True"],
          ].map(([k, l]) => (
            <button key={k} role="radio" aria-checked={scale === k} onClick={() => setSystem({ systemScale: k })}>
              {l}
            </button>
          ))}
        </div>
        <div className={styles.group} role="radiogroup" aria-label="Time">
          <button
            className="icon-btn"
            aria-label={speed ? "Pause" : "Play"}
            onClick={() => {
              if (speed) setLastSpeed(speed);
              setSystem({ systemSpeed: speed ? 0 : lastSpeed });
            }}
          >
            {speed ? <Pause size={13} strokeWidth={1.5} /> : <Play size={13} strokeWidth={1.5} />}
          </button>
          {SPEEDS.map((o) => (
            <button key={o.v} role="radio" aria-checked={speed === o.v} onClick={() => setSystem({ systemSpeed: o.v })}>
              {o.label}
            </button>
          ))}
          <span className={styles.elapsed}>
            <Elapsed />
          </span>
        </div>
      </div>

      <hr className="rule" />

      {hz && (
        <p className={styles.hz}>
          <span className={styles.hzSwatch} aria-hidden />
          Habitable zone{" "}
          <span className="mono">
            {sig(hz.inner, 3)}–{sig(hz.outer, 3)} AU
          </span>
        </p>
      )}

      {planets.length ? (
        <table className={styles.table}>
          <thead>
            <tr>
              <th>Planet</th>
              <th title="Semi-major axis">a AU</th>
              <th title="Orbital period">P</th>
              <th title="Radius, Earth = 1">R⊕</th>
              <th title="Mass, Earth = 1">M⊕</th>
            </tr>
          </thead>
          <tbody>
            {planets.map((p) => (
              <tr
                key={p.name}
                aria-selected={active === p.name}
                onClick={() => setSystem({ systemPlanet: active === p.name ? null : p.name })}
              >
                <td>
                  <span className={styles.pdot} style={{ background: p.color }} />
                  <span className={styles.pname}>{p.name}</span>
                  {p.inHZ && <span className={styles.badge}>HZ</span>}
                  <span className={styles.pkind}>
                    {p.kind}
                    {p.year ? ` · ${p.method}, ${p.year}` : ""}
                  </span>
                </td>
                <td className="mono">
                  {sig(p.a, 3)}
                  {p.aEstimated && "*"}
                </td>
                <td className="mono">{p.period ? (p.period < 1000 ? `${sig(p.period, 3)} d` : `${sig(p.period / 365.25, 3)} yr`) : "—"}</td>
                <td className="mono">
                  {sig(p.radiusE, 2)}
                  {p.radiusEstimated && "*"}
                </td>
                <td className="mono">{sig(p.mass, 3)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      ) : (
        <p className={styles.none}>
          No confirmed planets around {star.name} — yet. If any are there, they have kept quiet so far. Shown: the star at
          its computed size and its conservative habitable zone.
        </p>
      )}

      <footer className={styles.foot}>
        {model.source && <p>Source: {model.source}.</p>}
        <p>
          * Estimated (radius from mass, Chen &amp; Kipping 2017; a from period via Kepler’s third law). Orbits are drawn
          face-on; orientation and orbital phase are not from data. Habitable zone: Kasting flux limits.
        </p>
      </footer>
    </div>
  );
}
