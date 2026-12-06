import { useEffect } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { X } from "lucide-react";
import { useStore } from "../../state/store";
import HRDiagram from "./HRDiagram";
import Statistics from "./Statistics";
import SpaceBrief from "./SpaceBrief";
import styles from "./Observatory.module.css";

const TABS = [
  { key: "hr", label: "HR diagram", Comp: HRDiagram },
  { key: "stats", label: "Statistics", Comp: Statistics },
  { key: "news", label: "Space brief", Comp: SpaceBrief },
];

export default function Observatory() {
  const drawer = useStore((s) => s.drawer);
  const setDrawer = useStore((s) => s.setDrawer);
  const close = () => useStore.setState({ drawer: null });

  useEffect(() => {
    if (!drawer) return;
    const onKey = (e) => e.key === "Escape" && useStore.setState({ drawer: null });
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [drawer]);

  const tab = TABS.find((t) => t.key === drawer);

  return (
    <AnimatePresence>
      {tab && (
        <motion.section
          key="observatory"
          className={`${styles.drawer} panel`}
          initial={{ opacity: 0, y: 30 }}
          animate={{ opacity: 1, y: 0 }}
          exit={{ opacity: 0, y: 30 }}
          transition={{ duration: 0.36, ease: [0.22, 0.8, 0.24, 1] }}
          aria-label="Observatory"
        >
          <header className={styles.head}>
            <span className={`${styles.title} serif`}>Observatory</span>
            <nav className={styles.tabs} role="tablist">
              {TABS.map((t) => (
                <button key={t.key} role="tab" aria-selected={t.key === drawer} onClick={() => setDrawer(t.key)}>
                  {t.label}
                </button>
              ))}
            </nav>
            <button className="icon-btn" onClick={close} aria-label="Close observatory">
              <X size={15} strokeWidth={1.5} />
            </button>
          </header>
          <div className={`${styles.content} scroll`} role="tabpanel">
            <tab.Comp />
          </div>
        </motion.section>
      )}
    </AnimatePresence>
  );
}
