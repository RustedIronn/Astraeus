import { useEffect, useState } from "react";
import { useStore } from "../state/store";
import styles from "./Meteors.module.css";

/** Sky view only: now and then, a meteor. Purely decorative. */
export default function Meteors() {
  const view = useStore((s) => s.view);
  const [meteor, setMeteor] = useState(null);

  useEffect(() => {
    if (view !== "sky" || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    let timer;
    const schedule = (first) => {
      timer = setTimeout(
        () => {
          setMeteor({
            id: performance.now(),
            top: 8 + Math.random() * 45,
            left: 15 + Math.random() * 60,
            angle: ((a) => (Math.random() < 0.5 ? a : 180 - a))(20 + Math.random() * 35), // falling left or right
            length: 120 + Math.random() * 160,
          });
          schedule(false);
        },
        first ? 6000 + Math.random() * 6000 : 16000 + Math.random() * 30000
      );
    };
    schedule(true);
    return () => clearTimeout(timer);
  }, [view]);

  if (view !== "sky" || !meteor) return null;
  return (
    <div
      key={meteor.id}
      className={styles.meteor}
      style={{
        top: `${meteor.top}%`,
        left: `${meteor.left}%`,
        width: `${meteor.length}px`,
        transform: `rotate(${meteor.angle}deg)`,
      }}
      onAnimationEnd={() => setMeteor(null)}
      aria-hidden
    />
  );
}
