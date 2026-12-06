import { useDeferredValue, useEffect, useMemo, useRef, useState } from "react";
import { List, useListRef } from "react-window";
import { Search, X } from "lucide-react";
import { useStore } from "../state/store";
import { formatDistance, rgbToCss, parseSpectral, SPECTRAL_ORDER } from "../data/astro";
import { constellationName } from "../data/constellations";
import styles from "./Rail.module.css";

const SORTS = {
  mag: { label: "Brightness", fn: (c) => (a, b) => c.mag[a] - c.mag[b] },
  dist: { label: "Distance", fn: (c) => (a, b) => c.dist[a] - c.dist[b] },
  name: { label: "Name", fn: (c) => (a, b) => c.name(a).localeCompare(c.name(b)) },
  con: {
    label: "Constellation",
    fn: (c) => (a, b) =>
      constellationName(c.conAbbr(a) ?? "~").localeCompare(constellationName(c.conAbbr(b) ?? "~")) || c.mag[a] - c.mag[b],
  },
  spect: {
    label: "Spectral class",
    fn: (c) => {
      const cache = new Map();
      const key = (i) => {
        let k = cache.get(i);
        if (k === undefined) {
          const p = parseSpectral(c.spectOf(i));
          const o = SPECTRAL_ORDER.indexOf(p.cls);
          k = (o < 0 ? 9 : o) * 100 + (parseFloat(p.sub) || 0);
          cache.set(i, k);
        }
        return k;
      };
      return (a, b) => key(a) - key(b) || c.mag[a] - c.mag[b];
    },
  },
};

function Row({ index, style, items, catalog, colors, selected, onPick }) {
  const i = items[index];
  const d = formatDistance(catalog.dist[i]);
  const color = rgbToCss([colors[i * 3], colors[i * 3 + 1], colors[i * 3 + 2]]);
  const con = catalog.conAbbr(i);
  return (
    <div style={style}>
      <button className={styles.row} aria-current={selected === i} onClick={() => onPick(i)}>
        <span className={styles.dot} style={{ background: color, boxShadow: `0 0 6px ${color}` }} />
        <span className={styles.name}>{catalog.name(i)}</span>
        <span className={`${styles.meta} mono`}>
          {catalog.dist[i] === 0 ? "—" : d.ly}
          <span className={styles.sep}>·</span>V {catalog.mag[i].toFixed(2)}
          {con && (
            <>
              <span className={styles.sep}>·</span>
              {con}
            </>
          )}
        </span>
      </button>
    </div>
  );
}

export default function Rail() {
  const catalog = useStore((s) => s.catalog);
  const selected = useStore((s) => s.selected);
  const colorMode = useStore((s) => s.colorMode);
  const select = useStore((s) => s.select);
  const open = useStore((s) => s.railOpen);
  const setOpen = useStore((s) => s.setRailOpen);
  const [query, setQuery] = useState("");
  const [sort, setSort] = useState("mag");
  const deferred = useDeferredValue(query);
  const inputRef = useRef(null);
  const listRef = useListRef(null);

  // narrow screens start with the rail closed
  useEffect(() => {
    if (window.matchMedia("(max-width: 760px)").matches) setOpen(false);
  }, [setOpen]);

  // "/" or Ctrl/⌘+K focuses search
  useEffect(() => {
    const onKey = (e) => {
      const typing = /^(INPUT|TEXTAREA|SELECT)$/.test(e.target.tagName);
      if ((e.key === "/" && !typing) || (e.key.toLowerCase() === "k" && (e.ctrlKey || e.metaKey))) {
        e.preventDefault();
        setOpen(true);
        requestAnimationFrame(() => inputRef.current?.focus());
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [setOpen]);

  const items = useMemo(() => {
    const found = catalog.search(deferred);
    if (deferred.trim()) return found;
    return [...found].sort(SORTS[sort].fn(catalog));
  }, [catalog, deferred, sort]);

  // keep the selected star in view
  useEffect(() => {
    const at = items.indexOf(selected);
    if (at >= 0) listRef.current?.scrollToRow({ index: at, align: "smart", behavior: "smooth" });
  }, [selected, items, listRef]);

  const pick = (i) => {
    select(i);
    if (window.matchMedia("(max-width: 760px)").matches) setOpen(false);
  };

  return (
    <aside className={`${styles.rail} panel`} data-open={open} aria-label="Star catalogue">
      <div className={styles.head}>
        <span className="eyebrow">Catalogue</span>
        <span className={`${styles.count} mono`}>
          {items.length.toLocaleString()} {deferred.trim() ? "matches" : "named stars"}
        </span>
        <button className={`icon-btn ${styles.close}`} onClick={() => setOpen(false)} aria-label="Close catalogue">
          <X size={15} strokeWidth={1.5} />
        </button>
      </div>

      <label className={styles.search}>
        <Search size={14} strokeWidth={1.5} aria-hidden />
        <input
          ref={inputRef}
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter" && query.trim()) {
              const hit = catalog.search(query, 1)[0]; // not the deferred list: it may lag a keystroke
              if (hit != null) pick(hit);
            }
            if (e.key === "Escape") (query ? setQuery("") : e.currentTarget.blur());
          }}
          placeholder="Name, Bayer, HIP or HD number"
          spellCheck={false}
          aria-label="Search stars"
        />
        <kbd className="mono">/</kbd>
      </label>

      {!deferred.trim() && (
        <div className={styles.sorts} role="radiogroup" aria-label="Sort">
          {Object.entries(SORTS).map(([k, s]) => (
            <button key={k} role="radio" aria-checked={sort === k} onClick={() => setSort(k)}>
              {s.label}
            </button>
          ))}
        </div>
      )}

      <div className={styles.list}>
        {items.length ? (
          <List
            listRef={listRef}
            rowComponent={Row}
            rowCount={items.length}
            rowHeight={46}
            rowProps={{ items, catalog, colors: catalog.colorsFor(colorMode), selected, onPick: pick }}
            overscanCount={8}
            className="scroll"
          />
        ) : (
          <p className={styles.empty}>
            Nothing out there answers to “{deferred}”. Try a proper name (Vega), a Bayer name (alpha Lyr) or a
            catalogue number (HIP 91262).
          </p>
        )}
      </div>
    </aside>
  );
}
