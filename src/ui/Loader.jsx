import { useEffect, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { useStore } from "../state/store";
import Emblem from "./Emblem";
import styles from "./Loader.module.css";

const LINES = [
  "Counting 109,401 suns",
  "Turning parallaxes into distances",
  "Some of this light is older than writing",
  "Finding the Sun — it's the one in the middle",
  "Sorting stars by temperature",
  "Every point here is a real star",
];

export default function Loader() {
  const progress = useStore((s) => s.progress);
  const status = useStore((s) => s.status);
  const error = useStore((s) => s.error);
  const [line, setLine] = useState(0);

  useEffect(() => {
    const id = setInterval(() => setLine((l) => (l + 1) % LINES.length), 2200);
    return () => clearInterval(id);
  }, []);

  return (
    <motion.div
      className={styles.loader}
      initial={{ opacity: 1 }}
      exit={{ opacity: 0, transition: { duration: 0.9, ease: [0.22, 0.8, 0.24, 1] } }}
    >
      <div className={styles.center}>
        <Emblem size={56} spin className={styles.emblem} />
        <h1 className={styles.word}>Astraeus</h1>
        <p className={styles.sub}>A stellar atlas</p>
        <div className={styles.track} aria-hidden>
          <div className={styles.fill} style={{ transform: `scaleX(${progress})` }} />
        </div>
        <div className={styles.status} role="status">
          {status === "error" ? (
            <span className={styles.err}>The catalogue didn't arrive — {error}</span>
          ) : (
            <AnimatePresence mode="wait">
              <motion.span
                key={line}
                className={styles.line}
                initial={{ opacity: 0, y: 4 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -4 }}
                transition={{ duration: 0.35 }}
              >
                {LINES[line]}…
              </motion.span>
            </AnimatePresence>
          )}
          <span className={`${styles.pct} mono`}>{Math.round(progress * 100)}%</span>
        </div>
      </div>
      <p className={`${styles.credit} eyebrow`}>HYG v4.2 · Gaia DR3 · NASA Exoplanet Archive</p>
    </motion.div>
  );
}
