import { Component, useEffect } from "react";
import { AnimatePresence } from "framer-motion";
import { useStore } from "./state/store";
import { loadCatalog, loadGaia, loadExoplanets } from "./data/catalog";
import Stage from "./scene/Stage";
import Loader from "./ui/Loader";
import TopBar from "./ui/TopBar";
import Rail from "./ui/Rail";
import Dossier from "./ui/Dossier";
import InstrumentBar from "./ui/InstrumentBar";
import Observatory from "./ui/observatory/Observatory";
import Meteors from "./ui/Meteors";
import MilkyWayCard from "./ui/MilkyWayCard";
import styles from "./App.module.css";

let started = false;
function bootstrap() {
  if (started) return;
  started = true;
  const { setData } = useStore.getState();
  loadCatalog((progress) => setData({ progress }))
    .then((catalog) => {
      setData({ catalog, status: "ready" });
      // secondary data after first paint
      setTimeout(() => {
        loadGaia().then((gaia) => setData({ gaia })).catch((e) => console.warn("Gaia layer unavailable:", e));
        loadExoplanets().then((exo) => setData({ exo })).catch((e) => console.warn("Exoplanets unavailable:", e));
      }, 400);
    })
    .catch((e) => setData({ status: "error", error: e.message }));
}

class SceneBoundary extends Component {
  state = { error: null };
  static getDerivedStateFromError(error) {
    return { error };
  }
  render() {
    if (this.state.error)
      return (
        <div className={styles.fatal}>
          <p className="eyebrow">Renderer unavailable</p>
          <p>WebGL could not start: {String(this.state.error.message || this.state.error)}</p>
        </div>
      );
    return this.props.children;
  }
}

export default function App() {
  const status = useStore((s) => s.status);
  useEffect(bootstrap, []);

  return (
    <div className={styles.app}>
      {status === "ready" && (
        <SceneBoundary>
          <Stage />
        </SceneBoundary>
      )}
      {status === "ready" && <div className={styles.atmosphere} aria-hidden />}
      {status === "ready" && (
        <div className={styles.hud}>
          <Meteors />
          <TopBar />
          <MilkyWayCard />
          <Rail />
          <Dossier />
          <InstrumentBar />
          <Observatory />
        </div>
      )}
      <AnimatePresence>{status !== "ready" && <Loader key="loader" />}</AnimatePresence>
    </div>
  );
}
