import { AnimatePresence, motion } from "framer-motion";
import { Home } from "lucide-react";
import { useStore } from "../state/store";
import { DEFAULT_TILT } from "../scene/milkyWayModel";
import styles from "./MilkyWayCard.module.css";

/** Appears when you've pulled back far enough to see the whole Galaxy. */
export default function MilkyWayCard() {
  const camDist = useStore((s) => s.telemetry.camDist);
  const view = useStore((s) => s.view);
  const on = useStore((s) => s.overlays.milkyway);
  const flyHome = useStore((s) => s.flyHome);
  const elevation = useStore((s) => s.telemetry.elevation ?? DEFAULT_TILT);
  const requestTilt = useStore((s) => s.requestTilt);
  const tilt = Math.round(Math.min(Math.max(elevation, 2), 90));
  const show = on && view === "galaxy" && camDist > 6000;
  const ly = Math.round((camDist * 3.2616) / 1000) * 1000;

  return (
    <AnimatePresence>
      {show && (
        <motion.section
          className={`${styles.card} panel`}
          initial={{ opacity: 0, y: -8 }}
          animate={{ opacity: 1, y: 0 }}
          exit={{ opacity: 0, y: -8 }}
          transition={{ duration: 0.5, ease: [0.22, 0.8, 0.24, 1] }}
          aria-label="The Milky Way"
        >
          <div className={styles.text}>
            <p className="eyebrow">You are {ly.toLocaleString()} light-years from home</p>
            <h2 className={styles.title}>The Milky Way</h2>
            <p className={styles.facts}>
              <span className="mono">~100,000 ly</span> across · <span className="mono">100–400 billion</span> stars · the Sun
              orbits <span className="mono">26,600 ly</span> from the centre, once every <span className="mono">~230 Myr</span>
            </p>
            <p className={styles.caveat}>
              A model: arms after Reid et al. (2019), bar after Wegg et al. (2015). Our real catalogues cover only the bright
              patch around the Sun — dust hides most of the rest.
            </p>
          </div>
          <div className={styles.side}>
            <div className={styles.tilt}>
              <div className={styles.tiltHead}>
                <button aria-pressed={tilt <= 30} onClick={() => requestTilt(DEFAULT_TILT)}>
                  Horizontal
                </button>
                <span className="mono">{tilt}°</span>
                <button aria-pressed={tilt >= 70} onClick={() => requestTilt(89.5)}>
                  Vertical
                </button>
              </div>
              <input
                type="range"
                min={2}
                max={90}
                step={1}
                value={tilt}
                onChange={(e) => requestTilt(Number(e.target.value), false)}
                aria-label="Viewing angle above the galactic plane"
              />
            </div>
            <button className="btn" onClick={flyHome}>
              <Home size={14} strokeWidth={1.5} /> Return to the Sun
            </button>
          </div>
        </motion.section>
      )}
    </AnimatePresence>
  );
}
