import * as THREE from "three";
import { xyzFromRaDec, xyzFromGalactic } from "../data/astro";
import { SKY_RADIUS } from "./shared";

const RINGS_PC = [100, 250, 500, 1000, 2000];

function circlePoints(fn, from, to, steps) {
  const pts = [];
  for (let s = 0; s < steps; s++) {
    const a = from + ((to - from) * s) / steps;
    const b = from + ((to - from) * (s + 1)) / steps;
    pts.push(...fn(a), ...fn(b));
  }
  return pts;
}

function buildGeometry(segments) {
  // segments: [{ points: [x,y,z,...], group }]
  const pos = [];
  const grp = [];
  for (const s of segments) {
    pos.push(...s.points);
    for (let i = 0; i < s.points.length / 3; i++) grp.push(s.group);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute("aGroup", new THREE.Float32BufferAttribute(grp, 1));
  g.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 1e6);
  return g;
}

const R = SKY_RADIUS;
const scale = (v, k) => v.map((c) => c * k);

/** Equatorial (RA/Dec) grid on the celestial sphere — shared by Galaxy and Sky views. */
export function equatorialGeometry() {
  const segs = [];
  for (const dec of [-60, -30, 0, 30, 60]) {
    segs.push({ group: dec === 0 ? 1 : 0, points: circlePoints((h) => scale(xyzFromRaDec(h, dec), R), 0, 24, 144) });
  }
  for (let h = 0; h < 24; h += 2) {
    segs.push({ group: 0, points: circlePoints((d) => scale(xyzFromRaDec(h, d), R), -80, 80, 48) });
  }
  return buildGeometry(segs);
}

/** Galactic frame: distance rings in the galactic plane (Galaxy view) and galactic circles (Sky view). */
export function galacticGeometry() {
  const plane = [];
  for (const r of RINGS_PC) plane.push({ group: 0, points: circlePoints((l) => scale(xyzFromGalactic(l, 0), r), 0, 360, 180) });
  for (let l = 0; l < 360; l += 30) {
    const dir = xyzFromGalactic(l, 0);
    plane.push({ group: l === 0 ? 1 : 0, points: [...scale(dir, 50), ...scale(dir, RINGS_PC.at(-1))] });
  }
  const sky = [];
  for (const b of [-30, 0, 30]) sky.push({ group: b === 0 ? 1 : 0, points: circlePoints((l) => scale(xyzFromGalactic(l, b), R), 0, 360, 180) });
  return { plane: buildGeometry(plane), sky: buildGeometry(sky) };
}

/** Static label anchors for the grids (consumed by SceneLabels). */
export const GRID_LABELS = (() => {
  const out = [];
  for (let h = 0; h < 24; h += 2) {
    out.push({ overlay: "equatorial", view: "both", text: `${h}h`, pos: scale(xyzFromRaDec(h, 0), R) });
  }
  for (const d of [-60, -30, 30, 60]) {
    out.push({ overlay: "equatorial", view: "both", text: `${d > 0 ? "+" : "−"}${Math.abs(d)}°`, pos: scale(xyzFromRaDec(0, d), R) });
  }
  for (const r of RINGS_PC) {
    out.push({ overlay: "galactic", view: "galaxy", text: `${r} pc`, pos: scale(xyzFromGalactic(90, 0), r) });
  }
  out.push({ overlay: "galactic", view: "galaxy", text: "→ galactic centre", pos: scale(xyzFromGalactic(0, 0), RINGS_PC.at(-1)) });
  out.push({ overlay: "galactic", view: "sky", text: "galactic centre", pos: scale(xyzFromGalactic(0, 0), R) });
  out.push({ overlay: "galactic", view: "sky", text: "galactic anticentre", pos: scale(xyzFromGalactic(180, 0), R) });
  return out;
})();
