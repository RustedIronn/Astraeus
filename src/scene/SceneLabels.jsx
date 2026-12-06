import { useEffect, useMemo, useRef } from "react";
import { useFrame, useThree } from "@react-three/fiber";
import { useStore } from "../state/store";
import { sceneUniforms, starScreenModel, blendPosition } from "./shared";
import { viewProjection, projectPoint } from "./project";
import { GRID_LABELS } from "./gridData";
import { MILKY_WAY_LABELS } from "./milkyWayModel";

const STATIC_LABELS = [...GRID_LABELS, ...MILKY_WAY_LABELS];

const MAX_STAR_LABELS = 22;
const _p = [0, 0, 0];
const _s = [0, 0];

/**
 * DOM overlay for names, grid labels, the selection reticle and hover ring.
 * Positions update every frame through direct style writes (no React renders).
 */
export default function SceneLabels() {
  const gl = useThree((s) => s.gl);
  const camera = useThree((s) => s.camera);
  const size = useThree((s) => s.size);
  const catalog = useStore((s) => s.catalog);
  const layerRef = useRef(null);
  const pool = useRef(new Map());
  const chosen = useRef([]);
  const lastPick = useRef(0);

  const candidates = useMemo(() => {
    const out = [];
    for (const i of catalog.named) if (catalog.designations(i)[0]?.kind === "Proper") out.push(i);
    return out;
  }, [catalog]);

  useEffect(() => {
    const host = gl.domElement.parentElement;
    const layer = document.createElement("div");
    layer.style.cssText = "position:absolute;inset:0;pointer-events:none;overflow:hidden;";
    layer.innerHTML = `<div class="reticle" hidden></div><div class="hover-ring" hidden></div>`;
    host.appendChild(layer);
    layerRef.current = layer;
    const labels = pool.current;
    return () => {
      layer.remove();
      labels.clear();
    };
  }, [gl]);

  const getLabel = (key, text, cls) => {
    let el = pool.current.get(key);
    if (!el) {
      el = document.createElement("span");
      layerRef.current.appendChild(el);
      pool.current.set(key, el);
    }
    if (el.textContent !== text) el.textContent = text;
    const c = `scene-label ${cls}`;
    if (el.className !== c) el.className = c;
    return el;
  };

  useFrame(() => {
    const layer = layerRef.current;
    if (!layer) return;
    const { overlays, selected, hovered } = useStore.getState();
    const e = viewProjection(camera);
    const sky = sceneUniforms.uSky.value;
    const magRef = sceneUniforms.uMagRef.value;
    const { width: W, height: H } = size;
    const used = new Set();
    const { x, y, z, absmag } = catalog;

    const place = (key, text, cls, sx, sy, dx = 8, dy = -7) => {
      const el = getLabel(key, text, cls);
      el.style.transform = `translate(${(sx + dx).toFixed(1)}px, ${(sy + dy).toFixed(1)}px)`;
      el.hidden = false;
      used.add(key);
    };

    // pick which proper-named stars to label (4×/s)
    const now = performance.now();
    if (overlays.labels && now - lastPick.current > 250) {
      lastPick.current = now;
      const scored = [];
      for (const i of candidates) {
        if (sky > 0.5 && catalog.dist[i] === 0) continue;
        const { I, alpha } = starScreenModel(absmag[i], x[i], y[i], z[i], camera.position, sky, magRef);
        if (alpha < 0.85 || I < 4) continue;
        blendPosition(x[i], y[i], z[i], sky, _p);
        if (!projectPoint(e, _p[0], _p[1], _p[2], W, H, _s, -0.02)) continue;
        scored.push({ i, I, sx: _s[0], sy: _s[1] });
      }
      scored.sort((a, b) => b.I - a.I);
      const boxes = [];
      const out = [];
      for (const c of scored) {
        const w = catalog.name(c.i).length * 7 + 12;
        const box = [c.sx, c.sy - 14, c.sx + w, c.sy + 4];
        if (boxes.some((b) => box[0] < b[2] && box[2] > b[0] && box[1] < b[3] && box[3] > b[1])) continue;
        boxes.push(box);
        out.push(c.i);
        if (out.length >= MAX_STAR_LABELS) break;
      }
      chosen.current = out;
    }

    const starLabel = (i, cls) => {
      blendPosition(x[i], y[i], z[i], sky, _p);
      if (!projectPoint(e, _p[0], _p[1], _p[2], W, H, _s)) return null;
      place(`s${i}`, catalog.name(i), cls, _s[0], _s[1]);
      return [_s[0], _s[1]];
    };

    if (overlays.labels) for (const i of chosen.current) if (i !== selected && i !== hovered && i !== 0) starLabel(i, "");
    // the Sun is the reference point of the whole map: always mark it in Galaxy view
    if (sky < 0.5 && selected !== 0 && hovered !== 0 && catalog.dist[0] === 0) {
      // far out, the Sun becomes a "you are here" marker
      if (camera.position.length() > 4000) {
        blendPosition(0, 0, 0, sky, _p);
        if (projectPoint(e, _p[0], _p[1], _p[2], W, H, _s)) place("here", "You are here", "sun here", _s[0], _s[1]);
      } else starLabel(0, "sun");
    }

    // grid labels
    const camDist = camera.position.length();
    for (let k = 0; k < STATIC_LABELS.length; k++) {
      const g = STATIC_LABELS[k];
      if (!overlays[g.overlay]) continue;
      if (g.minCam && camDist < g.minCam) continue;
      const vis = g.view === "both" ? 1 : g.view === "sky" ? sky : 1 - sky;
      if (vis < 0.5) continue;
      if (!projectPoint(e, g.pos[0], g.pos[1], g.pos[2], W, H, _s, -0.02)) continue;
      place(`g${k}`, g.text, g.overlay === "milkyway" ? "region" : "grid", _s[0], _s[1], 4, -5);
    }

    // hover ring + label
    const ring = layer.children[1];
    if (hovered != null && hovered !== selected) {
      const s = starLabel(hovered, "");
      ring.hidden = !s;
      if (s) ring.style.transform = `translate(${s[0]}px, ${s[1]}px)`;
    } else ring.hidden = true;

    // selection reticle + label
    const ret = layer.children[0];
    if (selected != null && !(sky > 0.5 && catalog.dist[selected] === 0)) {
      const s = starLabel(selected, "selected");
      ret.hidden = !s;
      if (s) ret.style.transform = `translate(${s[0]}px, ${s[1]}px)`;
    } else ret.hidden = true;

    for (const [key, el] of pool.current) if (!used.has(key) && !el.hidden) el.hidden = true;
  });

  return null;
}
