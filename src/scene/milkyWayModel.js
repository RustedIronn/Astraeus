// A schematic particle model of the Milky Way, used when the camera pulls far
// beyond the region real catalogues cover (~4 kpc). It is a MODEL, not data:
//   • spiral arms: log-spirals with kinks, after Reid et al. (2019, ApJ 885, 131)
//   • bar: half-length ~5 kpc at ~27° to the Sun–centre line (Wegg et al. 2015)
//   • disk: exponential, scale length 2.6 kpc; bulge: compact spheroid
// Geometry is built in heliocentric galactic coordinates (x → centre, y → l = 90°,
// z → north galactic pole), then rotated into the equatorial frame used by the scene.
import { EQ_TO_GAL, xyzFromGalactic } from "../data/astro";

export const R0 = 8150; // pc, Sun–Galactic Centre (Reid et al. 2019)
const DEG = Math.PI / 180;

// Reid et al. 2019, Table 2 (kink azimuth β_k in deg, R_k in kpc, pitch before/after in deg)
// Smaller β ⇒ larger radius (arms trail). Spans chosen to run from the bar end (~3.3 kpc)
// out to ~16.5 kpc; label β picks a clear spot on each arm for the zoomed-out view.
const ARMS = [
  { name: "Norma–Outer Arm", bk: 18, Rk: 4.46, pIn: 19.5, pOut: -1.0, span: [-215, 80], label: -170 },
  { name: "Scutum–Centaurus Arm", bk: 23, Rk: 4.91, pIn: 14.1, pOut: 12.1, span: [-215, 120], label: -150 },
  { name: "Sagittarius–Carina Arm", bk: 24, Rk: 6.04, pIn: 17.1, pOut: 1.0, span: [-200, 90], label: -40 },
  { name: "Perseus Arm", bk: 40, Rk: 8.87, pIn: 10.3, pOut: 8.7, span: [-200, 130], label: -75 },
  { name: "Local Arm", bk: 9, Rk: 8.26, pIn: 11.4, pOut: 11.4, span: [-12, 30], label: 24, minor: true },
];

/** Galactocentric radius (kpc) of an arm at azimuth β (deg; 0 = toward the Sun, + = direction of rotation). */
function armRadius(arm, beta) {
  const pitch = beta < arm.bk ? arm.pIn : arm.pOut;
  return arm.Rk * Math.exp(-(beta - arm.bk) * DEG * Math.tan(pitch * DEG));
}

/** Galactocentric (R kpc, β deg, z kpc) -> heliocentric galactic cartesian (pc). */
function helio(R, beta, z) {
  return [R0 - R * 1000 * Math.cos(beta * DEG), R * 1000 * Math.sin(beta * DEG), z * 1000];
}

/** Heliocentric galactic cartesian -> equatorial cartesian (transpose of EQ_TO_GAL). */
function toEquatorial(g, out, o) {
  const M = EQ_TO_GAL;
  for (let i = 0; i < 3; i++) out[o + i] = M[0][i] * g[0] + M[1][i] * g[1] + M[2][i] * g[2];
}

function rng(seed) {
  return () => {
    seed |= 0;
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/**
 * A layered particle model. Three populations, drawn in three passes:
 *   glow  — soft, world-sized haze (disk light, arm light, core, star-forming knots)
 *   sparks — pinpoint stars (fixed pixel size) that give the arms texture and can twinkle
 *   dust  — dark lanes along the inner (concave) edge of each arm and in front of the bar,
 *           drawn with a darkening blend
 * Real features modelled: exponential disk, bar + bulge, Reid arms, the outer-disk warp
 * (~1 kpc at R ≈ 15 kpc, line of nodes near the Sun–centre line).
 */
export function buildMilkyWay() {
  const rand = rng(20191);
  const gauss = () => Math.sqrt(-2 * Math.log(rand() + 1e-12)) * Math.cos(2 * Math.PI * rand());

  // radius (pc) around the Sun left to real data; haze keeps a tiny hole so no dark void shows
  const makeBuf = (cap, hole) => ({
    cap,
    hole,
    n: 0,
    position: new Float32Array(cap * 3),
    color: new Float32Array(cap * 3),
    size: new Float32Array(cap),
    alpha: new Float32Array(cap),
  });
  const glow = makeBuf(150000, 120);
  const sparks = makeBuf(110000, 450);
  const dust = makeBuf(50000, 450);

  // galactocentric polar (R kpc, β deg, z kpc) with warp -> pushes into a buffer
  const add = (buf, R, beta, z, rgb, s, a) => {
    if (buf.n >= buf.cap) return;
    const warp = R > 9.5 ? 0.06 * (R - 9.5) ** 1.6 * Math.sin(beta * DEG) : 0;
    const g = helio(R, beta, z + warp);
    if (Math.hypot(g[0], g[1], g[2]) < buf.hole) return; // real data owns the Sun's neighbourhood
    const i = buf.n++;
    toEquatorial(g, buf.position, i * 3);
    const j = 0.9 + rand() * 0.2;
    buf.color[i * 3] = Math.min(rgb[0] * j, 1.2);
    buf.color[i * 3 + 1] = Math.min(rgb[1] * j, 1.2);
    buf.color[i * 3 + 2] = Math.min(rgb[2] * j, 1.2);
    buf.size[i] = s;
    buf.alpha[i] = a;
  };
  // bar frame helper: (along, across, z) kpc -> galactocentric polar
  const barAngle = 27; // deg from the centre→Sun line; near end at positive longitude
  const fromBar = (along, across) => {
    const x = along * Math.cos(barAngle * DEG) - across * Math.sin(barAngle * DEG); // toward Sun
    const y = along * Math.sin(barAngle * DEG) + across * Math.cos(barAngle * DEG); // toward rotation
    return [Math.hypot(x, y), Math.atan2(y, x) / DEG];
  };

  const OLD = [1.0, 0.84, 0.62];
  const DISK = [0.95, 0.88, 0.78];
  const YOUNG = [0.66, 0.7, 1.0]; // violet-blue, like long-exposure photos
  const BLUE_STAR = [0.78, 0.88, 1.0];
  const HII = [1.0, 0.45, 0.64];
  const CORE = [1.0, 0.72, 0.56]; // peach
  const DUST = [0.16, 0.1, 0.07];

  // --- old disk: smooth, warm haze + scattered pinpoints
  for (let i = 0; i < 42000; i++) {
    const R = Math.min(-2.6 * Math.log((rand() + 1e-9) * (rand() + 1e-9)), 17.5);
    if (R < 1.5) continue;
    add(glow, R, rand() * 360, gauss() * 0.3, DISK, 420 + rand() * 520, 0.018);
  }
  for (let i = 0; i < 38000; i++) {
    const R = Math.min(-2.6 * Math.log((rand() + 1e-9) * (rand() + 1e-9)), 17.5);
    if (R < 1.5) continue;
    add(sparks, R, rand() * 360, gauss() * 0.3, DISK, 1.1 + rand() * 0.9, 0.35 + rand() * 0.3);
  }

  // --- spiral arms
  const weight = (a) => (a.minor ? 0.35 : 1);
  const wsum = ARMS.reduce((s, a) => s + weight(a), 0);
  for (const arm of ARMS) {
    const share = weight(arm) / wsum;
    const along = () => {
      const beta = arm.span[0] + rand() * (arm.span[1] - arm.span[0]);
      return [beta, armRadius(arm, beta)];
    };
    const inside = (R) => R >= 3.4 && R <= 16.5;
    // arm haze: brightest near the spine, fading outward in R
    for (let i = 0; i < 52000 * share; i++) {
      const [beta, R] = along();
      if (!inside(R)) continue;
      const w = 0.22 + 0.03 * R;
      const fall = Math.exp(-((R - 6) ** 2) / 90); // arms dim toward the outskirts
      add(glow, R + gauss() * w, beta + ((gauss() * w) / R) / DEG, gauss() * 0.1, YOUNG, 180 + rand() * 260, 0.05 * (0.5 + fall));
    }
    // resolved young stars: tight to the spine
    for (let i = 0; i < 52000 * share; i++) {
      const [beta, R] = along();
      if (!inside(R)) continue;
      const w = 0.14 + 0.02 * R;
      add(sparks, R + gauss() * w, beta + ((gauss() * w) / R) / DEG, gauss() * 0.07, BLUE_STAR, 1.2 + rand() * 1.4, 0.55 + rand() * 0.45);
    }
    // star-forming knots (H II regions): pink clumps strung along the arm
    for (let k = 0; k < 160 * share; k++) {
      const [beta, R] = along();
      if (!inside(R) || R > 14) continue;
      const cR = R + gauss() * 0.1;
      const members = 4 + Math.floor(rand() * 8);
      for (let m = 0; m < members; m++) {
        add(glow, cR + gauss() * 0.06, beta + ((gauss() * 0.06) / cR) / DEG, gauss() * 0.03, HII, 40 + rand() * 90, 0.22 + rand() * 0.2);
      }
    }
    // dust lane: on the inner (concave) side of the arm, thin in z
    for (let i = 0; i < 26000 * share; i++) {
      const [beta, R] = along();
      if (!inside(R)) continue;
      const w = 0.12 + 0.012 * R;
      add(dust, R - (0.25 + 0.02 * R) + gauss() * w, beta + ((gauss() * w) / R) / DEG, gauss() * 0.04, DUST, 160 + rand() * 220, 0.14);
    }
  }

  // --- bar + bulge: dense warm light and a bright core
  for (let i = 0; i < 26000; i++) {
    const [R, beta] = i % 3 === 0 ? [Math.abs(gauss() * 0.8), rand() * 360] : fromBar(gauss() * 1.9, gauss() * 0.55);
    add(glow, R, beta, gauss() * (i % 3 === 0 ? 0.55 : 0.32), CORE, 260 + rand() * 280, 0.05);
  }
  for (let i = 0; i < 18000; i++) {
    const [R, beta] = fromBar(gauss() * 1.6, gauss() * 0.5);
    add(sparks, R, beta, gauss() * 0.3, OLD, 1.0 + rand() * 1.0, 0.5 + rand() * 0.3);
  }
  for (let i = 0; i < 260; i++) add(glow, Math.abs(gauss() * 0.25), rand() * 360, gauss() * 0.15, [1, 0.85, 0.6], 1400 + rand() * 1200, 0.07);
  // dust lanes along the bar's leading edges
  for (let i = 0; i < 6000; i++) {
    const side = i % 2 ? 1 : -1;
    const [R, beta] = fromBar(gauss() * 1.7, side * (0.45 + gauss() * 0.08));
    add(dust, R, beta, gauss() * 0.04, DUST, 120 + rand() * 160, 0.12);
  }

  const trim = (b) => ({
    count: b.n,
    position: b.position.subarray(0, b.n * 3),
    color: b.color.subarray(0, b.n * 3),
    size: b.size.subarray(0, b.n),
    alpha: b.alpha.subarray(0, b.n),
  });
  return { glow: trim(glow), sparks: trim(sparks), dust: trim(dust) };
}

/** Label anchors (equatorial pc) for the zoomed-out view. */
export const MILKY_WAY_LABELS = (() => {
  const out = [];
  const eq = new Float32Array(3);
  for (const arm of ARMS) {
    toEquatorial(helio(armRadius(arm, arm.label), arm.label, 0), eq, 0);
    out.push({ overlay: "milkyway", view: "galaxy", minCam: 5000, text: arm.name, pos: [eq[0], eq[1], eq[2]] });
  }
  const gc = xyzFromGalactic(0, 0).map((c) => c * R0);
  out.push({ overlay: "milkyway", view: "galaxy", minCam: 5000, text: "Galactic Centre · Sgr A*", pos: gc });
  return out;
})();

export const DEFAULT_TILT = 14; // degrees above the galactic plane: the "horizontal" view
export const NGP = xyzFromGalactic(0, 90); // north galactic pole (equatorial unit vector)

/**
 * Overview camera: looking at the Galactic Centre from the Sun's side, raised tiltDeg
 * above the plane (≈0 edge-on / horizontal, 90 face-on / vertical).
 */
export function overviewCamera(tiltDeg = DEFAULT_TILT) {
  const gc = xyzFromGalactic(0, 0).map((c) => c * R0);
  const toSun = xyzFromGalactic(180, 0);
  const t = (Math.min(Math.max(tiltDeg, 2), 89.5) * Math.PI) / 180;
  const D = 40000;
  const pos = gc.map((c, i) => c + (toSun[i] * Math.cos(t) + NGP[i] * Math.sin(t)) * D);
  return { target: gc, position: pos };
}
