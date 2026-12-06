import { useEffect } from "react";
import { useStore } from "../state/store";
import Emblem from "./Emblem";
import Soundtrack from "./Soundtrack";
import styles from "./TopBar.module.css";

const VIEWS = [
  { key: "galaxy", label: "Galaxy", hint: "3D neighbourhood · 1" },
  { key: "sky", label: "Sky", hint: "The sky from Earth · 2" },
  { key: "system", label: "System", hint: "The selected star's planets · 3" },
];

const isTyping = (e) => /^(INPUT|TEXTAREA|SELECT)$/.test(e.target.tagName);

export default function TopBar() {
  const view = useStore((s) => s.view);
  const selected = useStore((s) => s.selected);
  const setView = useStore((s) => s.setView);

  useEffect(() => {
    const onKey = (e) => {
      if (isTyping(e) || e.ctrlKey || e.metaKey || e.altKey) return;
      const v = { 1: "galaxy", 2: "sky", 3: "system" }[e.key];
      if (v) setView(v);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [setView]);

  return (
    <header className={styles.bar}>
      <div className={styles.brand}>
        <Emblem size={20} className={styles.emblem} />
        <span className={styles.word}>Astraeus</span>
        <span className={styles.tag}>Stellar atlas</span>
      </div>

      <nav className={`${styles.views} panel`} aria-label="View">
        {VIEWS.map((v) => {
          const disabled = v.key === "system" && selected == null;
          return (
            <button
              key={v.key}
              className={styles.view}
              aria-pressed={view === v.key}
              disabled={disabled}
              title={disabled ? "Select a star to open its system" : v.hint}
              onClick={() => setView(v.key)}
            >
              {v.label}
            </button>
          );
        })}
      </nav>

      <Soundtrack />
    </header>
  );
}
