import { useEffect, useRef, useState } from "react";
import { List, Layers, ScatterChart, BarChart3, Newspaper, Telescope } from "lucide-react";
import { useStore } from "../state/store";
import { formatRA, formatDec, formatDistance } from "../data/astro";
import styles from "./InstrumentBar.module.css";

const LAYERS = [
  { key: "constellations", label: "Constellation figures" },
  { key: "labels", label: "Star names" },
  { key: "gaia", label: "Gaia DR3 backdrop", note: "300k stars" },
  { key: "equatorial", label: "Equatorial grid", note: "RA / Dec" },
  { key: "galactic", label: "Galactic frame" },
  { key: "milkyway", label: "Milky Way model", note: "zoomed out" },
  { key: "twinkle", label: "Twinkle", note: "atmospheric in Sky" },
];

function LayersMenu({ onClose }) {
  const overlays = useStore((s) => s.overlays);
  const toggle = useStore((s) => s.toggleOverlay);
  const limitingMag = useStore((s) => s.limitingMag);
  const setLim = useStore((s) => s.setLimitingMag);
  const magRef = useStore((s) => s.telemetry.magRef);
  const colorMode = useStore((s) => s.colorMode);
  const setColorMode = useStore((s) => s.setColorMode);
  const ref = useRef(null);

  useEffect(() => {
    const onDown = (e) => {
      if (!ref.current?.contains(e.target) && !e.target.closest?.("[data-layers-toggle]")) onClose();
    };
    const onKey = (e) => e.key === "Escape" && onClose();
    window.addEventListener("pointerdown", onDown);
    window.addEventListener("keydown", onKey);
    return () => {
      window.removeEventListener("pointerdown", onDown);
      window.removeEventListener("keydown", onKey);
    };
  }, [onClose]);

  const shown = limitingMag ?? magRef ?? 6.5;
  return (
    <div ref={ref} className={`${styles.menu} panel`} role="dialog" aria-label="Layers">
      <p className="eyebrow">Layers</p>
      {LAYERS.map((l) => (
        <label key={l.key} className={styles.check}>
          <input type="checkbox" checked={overlays[l.key]} onChange={() => toggle(l.key)} />
          <span className={styles.box} aria-hidden />
          <span>{l.label}</span>
          {l.note && <span className={`${styles.note} mono`}>{l.note}</span>}
        </label>
      ))}
      <hr className="rule" />
      <div className={styles.colour} role="radiogroup" aria-label="Star colour">
        <span className="eyebrow">Colour</span>
        {[
          ["spectral", "Spectral"],
          ["enhanced", "Vivid"],
          ["natural", "Natural"],
        ].map(([k, l]) => (
          <button key={k} role="radio" aria-checked={colorMode === k} onClick={() => setColorMode(k)}>
            {l}
          </button>
        ))}
      </div>
      <p className={styles.hint}>
        {colorMode === "natural"
          ? "True blackbody tints: real star colours are subtle."
          : colorMode === "enhanced"
            ? "Blackbody colours with saturation doubled."
            : "One colour per spectral class, O blue through M red — the classic Astraeus palette."}
      </p>
      <hr className="rule" />
      <div className={styles.exposure}>
        <div className={styles.expHead}>
          <span className="eyebrow">Exposure</span>
          <button className={styles.auto} aria-pressed={limitingMag == null} onClick={() => setLim(limitingMag == null ? Math.round(shown * 2) / 2 : null)}>
            Auto
          </button>
        </div>
        <input
          type="range"
          min={2}
          max={16}
          step={0.5}
          value={shown}
          onChange={(e) => setLim(Number(e.target.value))}
          aria-label="Reference magnitude"
        />
        <p className={`${styles.expVal} mono`}>
          m<sub>ref</sub> = {shown.toFixed(1)} {limitingMag == null && <span>(auto)</span>}
        </p>
        <p className={styles.hint}>Stars are drawn by the brightness you would see from the camera’s position.</p>
      </div>
    </div>
  );
}

function Readout() {
  const t = useStore((s) => s.telemetry);
  const view = useStore((s) => s.view);
  if (view === "system") return null;
  const d = formatDistance(t.camDist);
  return (
    <div className={`${styles.readout} mono`} aria-live="off">
      <span>
        <i>RA</i> {formatRA(t.ra).slice(0, 7)}
      </span>
      <span>
        <i>Dec</i> {formatDec(t.dec).slice(0, 8)}
      </span>
      <span className={styles.hideSm}>{view === "sky" ? <><i>FOV</i> {t.fov.toFixed(0)}°</> : <><i>From Sun</i> {d.ly}</>}</span>
    </div>
  );
}

function ScaleBar() {
  const scale = useStore((s) => s.telemetry.scale);
  const view = useStore((s) => s.view);
  if (!scale || view === "system") return null;
  return (
    <div className={`${styles.scale} ${styles.hideSm}`}>
      <span className={styles.scaleBar} style={{ width: `${Math.round(scale.px)}px` }} />
      <span className="mono">{scale.label}</span>
    </div>
  );
}

export default function InstrumentBar() {
  const railOpen = useStore((s) => s.railOpen);
  const setRailOpen = useStore((s) => s.setRailOpen);
  const drawer = useStore((s) => s.drawer);
  const setDrawer = useStore((s) => s.setDrawer);
  const view = useStore((s) => s.view);
  const flyToMilkyWay = useStore((s) => s.flyToMilkyWay);
  const [layersOpen, setLayersOpen] = useState(false);

  return (
    <footer className={`${styles.bar} panel`}>
      <button
        className={styles.tool}
        aria-pressed={railOpen}
        onClick={() => setRailOpen(!railOpen)}
        title="Catalogue ( / )"
      >
        <List size={15} strokeWidth={1.5} />
        <span className={styles.hideSm}>Catalogue</span>
      </button>
      <span className={styles.divider} />
      <Readout />
      <ScaleBar />

      <span className={styles.spacer} />

      <button className={styles.tool} onClick={flyToMilkyWay} title="Pull back to see the whole Milky Way">
        <Telescope size={15} strokeWidth={1.5} />
        <span className={styles.hideSm}>Milky Way</span>
      </button>
      {view !== "system" && (
        <button
          className={styles.tool}
          aria-pressed={layersOpen}
          data-layers-toggle
          onClick={() => setLayersOpen((o) => !o)}
          title="Layers and exposure"
        >
          <Layers size={15} strokeWidth={1.5} />
          <span className={styles.hideSm}>Layers</span>
        </button>
      )}
      <span className={styles.divider} />
      <button className={styles.tool} aria-pressed={drawer === "hr"} onClick={() => setDrawer("hr")} title="Hertzsprung–Russell diagram">
        <ScatterChart size={15} strokeWidth={1.5} />
        <span className={styles.hideSm}>HR diagram</span>
      </button>
      <button className={styles.tool} aria-pressed={drawer === "stats"} onClick={() => setDrawer("stats")} title="Catalogue statistics">
        <BarChart3 size={15} strokeWidth={1.5} />
        <span className={styles.hideSm}>Statistics</span>
      </button>
      <button className={styles.tool} aria-pressed={drawer === "news"} onClick={() => setDrawer("news")} title="Today's space brief">
        <Newspaper size={15} strokeWidth={1.5} />
        <span className={styles.hideSm}>Brief</span>
      </button>

      {layersOpen && view !== "system" && <LayersMenu onClose={() => setLayersOpen(false)} />}
    </footer>
  );
}
