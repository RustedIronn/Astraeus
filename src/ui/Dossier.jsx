import { useEffect, useMemo } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { X, Orbit, Eye, Crosshair, ArrowLeft } from "lucide-react";
import { useStore } from "../state/store";
import { findSystem } from "../data/catalog";
import { formatDistance, formatRA, formatDec, sig, LY_PER_PC } from "../data/astro";
import { fieldNotes } from "../data/fieldNotes";
import SystemPanel from "./SystemPanel";
import styles from "./Dossier.module.css";

function Figure({ label, children, note }) {
  return (
    <div className={styles.fig}>
      <dt className="eyebrow">{label}</dt>
      <dd className="mono">
        {children}
        {note && <sup className={styles.note}>{note}</sup>}
      </dd>
    </div>
  );
}

/** Log-scale bar comparing a value with the Sun (1). */
function SunScale({ label, value, min, max, unit }) {
  const pos = (v) => ((Math.log10(v) - Math.log10(min)) / (Math.log10(max) - Math.log10(min))) * 100;
  const ok = value > 0 && Number.isFinite(value);
  const p = ok ? Math.min(100, Math.max(0, pos(value))) : null;
  return (
    <div className={styles.scale}>
      <div className={styles.scaleHead}>
        <span className="eyebrow">{label}</span>
        <span className="mono">{ok ? `${sig(value, 3)} ${unit}` : "—"}</span>
      </div>
      <div className={styles.track}>
        <span className={styles.sun} style={{ left: `${pos(1)}%` }} title="The Sun" />
        {ok && <span className={styles.mark} style={{ left: `${p}%` }} />}
      </div>
      <div className={`${styles.ticks} mono`}>
        <span>{sig(min, 1)}</span>
        <span style={{ left: `${pos(1)}%` }}>☉</span>
        <span>{sig(max, 1)}</span>
      </div>
    </div>
  );
}

function lightLeft(distPc) {
  const ly = distPc * LY_PER_PC;
  if (!(ly > 0)) return null;
  const year = Math.round(new Date().getFullYear() - ly);
  if (ly < 1) return null;
  return year > 0 ? `${year} CE` : `${(1 - year).toLocaleString()} BCE`;
}

function StarDossier({ star }) {
  const exo = useStore((s) => s.exo);
  const select = useStore((s) => s.select);
  const setView = useStore((s) => s.setView);
  const view = useStore((s) => s.view);
  const system = useMemo(() => (star.isSun ? { planets: { length: 8 } } : findSystem(exo, star)), [exo, star]);
  const d = formatDistance(star.dist);
  const left = lightLeft(star.dist);
  const others = star.designations.filter((x) => x.value !== star.name);
  const notes = useMemo(() => fieldNotes(star), [star]);

  return (
    <>
      <header className={styles.head}>
        <p className="eyebrow">{star.isSun ? "Home star" : star.conName ? `In ${star.conName}` : "Uncharted"}</p>
        <h2 className={styles.name}>{star.name}</h2>
        <p className={`${styles.type} mono`}>
          {star.spect || "Spectral type unknown"}
          {star.spectral.cls && <span className={styles.typeLabel}> · {star.spectral.label}</span>}
        </p>
        {others.length > 0 && (
          <ul className={styles.ids}>
            {others.map((x) => (
              <li key={x.kind} title={x.kind}>
                {x.value}
              </li>
            ))}
          </ul>
        )}
      </header>

      <div className={styles.actions}>
        <button className="btn" onClick={() => setView("system")}>
          <Orbit size={14} strokeWidth={1.5} /> Enter system
        </button>
        {view !== "sky" && !star.isSun && (
          <button className="btn ghost" onClick={() => setView("sky")} title="See where it sits in Earth's sky">
            <Eye size={14} strokeWidth={1.5} /> In the sky
          </button>
        )}
        <button className="icon-btn" onClick={() => select(star.index)} title="Centre on star" aria-label="Centre on star">
          <Crosshair size={15} strokeWidth={1.5} />
        </button>
      </div>

      {notes.length > 0 && (
        <section className={styles.notes} aria-label="Field notes">
          <p className="eyebrow">Field notes</p>
          {notes.map((n, k) => (
            <motion.div
              key={n.title}
              className={styles.fieldNote}
              initial={{ opacity: 0, y: 6 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: 0.15 + k * 0.12, duration: 0.45, ease: [0.22, 0.8, 0.24, 1] }}
            >
              <span className={styles.noteTitle}>{n.title}</span>
              <p>{n.text}</p>
            </motion.div>
          ))}
        </section>
      )}

      <hr className="rule" />

      <dl className={styles.figs}>
        <Figure label="Distance">
          {star.isSun ? "1 AU" : d.ly}
          {!star.isSun && <span className={styles.sub}>{d.pc}</span>}
        </Figure>
        <Figure label="Light left">{star.isSun ? "8.3 min ago" : left ?? "—"}</Figure>
        <Figure label="Apparent mag">{sig(star.mag, 3)}</Figure>
        <Figure label="Absolute mag">{sig(star.absmag, 3)}</Figure>
        <Figure label="Colour B–V">{Number.isFinite(star.ci) ? star.ci.toFixed(2) : "—"}</Figure>
        <Figure label="Temperature" note={Number.isFinite(star.teff) ? (star.teffFromColour ? "1" : "2") : null}>
          {Number.isFinite(star.teff) ? `${Math.round(star.teff / 10) * 10} K` : "—"}
        </Figure>
      </dl>

      <hr className="rule" />

      <section className={styles.section}>
        <SunScale label="Luminosity" value={star.lum} min={1e-4} max={1e6} unit="L☉" />
        <SunScale label="Radius" value={star.radius} min={1e-2} max={1e3} unit="R☉" />
        <SunScale label="Temperature" value={star.teff / 5772} min={0.4} max={8} unit="T☉" />
      </section>

      <hr className="rule" />

      <dl className={styles.figs}>
        <Figure label="Right ascension">{formatRA(star.ra)}</Figure>
        <Figure label="Declination">{formatDec(star.dec)}</Figure>
        <Figure label="Galactic l">{Number.isFinite(star.l) ? `${star.l.toFixed(2)}°` : "—"}</Figure>
        <Figure label="Galactic b">{Number.isFinite(star.b) ? `${star.b >= 0 ? "+" : "−"}${Math.abs(star.b).toFixed(2)}°` : "—"}</Figure>
      </dl>

      <hr className="rule" />

      <section className={styles.section}>
        <p className="eyebrow">Planetary system</p>
        {!exo && !star.isSun ? (
          <p className={styles.muted}>Checking the NASA Exoplanet Archive…</p>
        ) : system?.planets.length ? (
          <p className={styles.planets}>
            <span className="mono">{system.planets.length}</span> confirmed planet{system.planets.length > 1 ? "s" : ""}.{" "}
            <button className="link-btn" onClick={() => setView("system")}>
              Open the system →
            </button>
          </p>
        ) : (
          <p className={styles.muted}>
            No confirmed planets. You can still enter the system to see the star’s size and habitable zone.
          </p>
        )}
      </section>

      <footer className={styles.foot}>
        <p>
          <sup>1</sup> From B–V colour (Ballesteros 2012). <sup>2</sup> Typical for its spectral class. Radius from
          Stefan–Boltzmann. Positions J2000, HYG v4.2.
        </p>
      </footer>
    </>
  );
}

export default function Dossier() {
  const catalog = useStore((s) => s.catalog);
  const selected = useStore((s) => s.selected);
  const view = useStore((s) => s.view);
  const select = useStore((s) => s.select);
  const setView = useStore((s) => s.setView);
  const star = useMemo(() => catalog.star(selected), [catalog, selected]);

  useEffect(() => {
    const onKey = (e) => {
      if (e.key !== "Escape" || /^(INPUT|TEXTAREA|SELECT)$/.test(e.target.tagName)) return;
      const s = useStore.getState();
      if (s.drawer) return; // the drawer closes first
      if (s.view === "system") setView("galaxy");
      else select(null, { fly: false });
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [select, setView]);

  return (
    <AnimatePresence>
      {star && (
        <motion.aside
          key="dossier"
          className={`${styles.dossier} panel`}
          initial={{ opacity: 0, x: 24 }}
          animate={{ opacity: 1, x: 0 }}
          exit={{ opacity: 0, x: 24 }}
          transition={{ duration: 0.38, ease: [0.22, 0.8, 0.24, 1] }}
          aria-label={`Dossier: ${star.name}`}
        >
          <div className={styles.toolbar}>
            {view === "system" ? (
              <button className="link-btn" onClick={() => setView("galaxy")}>
                <ArrowLeft size={12} strokeWidth={1.5} style={{ verticalAlign: "-1px" }} /> Back to galaxy
              </button>
            ) : (
              <span className="eyebrow">Dossier</span>
            )}
            <button className="icon-btn" onClick={() => select(null, { fly: false })} aria-label="Close dossier">
              <X size={15} strokeWidth={1.5} />
            </button>
          </div>
          <div className={`${styles.body} scroll`}>
            {view === "system" ? <SystemPanel star={star} /> : <StarDossier key={star.index} star={star} />}
          </div>
        </motion.aside>
      )}
    </AnimatePresence>
  );
}
