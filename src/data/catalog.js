import {
  bvToTeff, bprpToBv, estimateTeff, teffToRGB, spectralRGB, classFromTeff, radiusFromLT, raDecFromXYZ, galacticFromXYZ, parseSpectral,
} from "./astro";
import { bayerToGreek, constellationGenitive, constellationName } from "./constellations";

const ORDER = "OBAFGKM";
/** Catalogue class unless the measured B–V colour disagrees by two or more classes. */
function trustedClass(cls, ci, teff) {
  if (!Number.isFinite(ci)) return cls;
  const fromColour = classFromTeff(teff);
  const a = ORDER.indexOf(cls);
  const b = ORDER.indexOf(fromColour);
  if (a < 0 || b < 0) return cls ?? fromColour;
  return Math.abs(a - b) >= 2 ? fromColour : cls;
}

const TYPED = { Float32Array, Int32Array, Uint16Array, Uint8Array, Int16Array };

/** fetch() with byte-level progress. onProgress(loadedBytes) */
async function fetchBuffer(url, onProgress) {
  const res = await fetch(url);
  if (!res.ok) throw new Error(`${url}: HTTP ${res.status}`);
  if (!res.body || !onProgress) return res.arrayBuffer();
  const reader = res.body.getReader();
  const chunks = [];
  let loaded = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    chunks.push(value);
    loaded += value.length;
    onProgress(loaded);
  }
  const out = new Uint8Array(loaded);
  let o = 0;
  for (const c of chunks) {
    out.set(c, o);
    o += c.length;
  }
  return out.buffer;
}

/**
 * Loads the HYG catalogue. onProgress(fraction 0..1)
 * Returns an immutable catalogue object with column arrays + helpers.
 */
export async function loadCatalog(onProgress = () => {}) {
  const meta = await (await fetch("/data/hyg-meta.json")).json();
  onProgress(0.05);
  const buffer = await fetchBuffer("/data/hyg.bin", (b) => onProgress(0.05 + 0.9 * (b / meta.byteLength)));
  const cat = buildCatalog(meta, buffer);
  onProgress(1);
  return cat;
}

function buildCatalog(meta, buffer) {
  const N = meta.count;
  const c = {};
  for (const col of meta.columns) c[col.name] = new TYPED[col.type](buffer, col.offset, col.length);

  const dist = new Float32Array(N);
  const teff = new Float32Array(N);
  const color = new Float32Array(N * 3); // blackbody (natural / enhanced modes)
  const spectralColor = new Float32Array(N * 3); // classic Astraeus palette, by spectral class
  const classCache = new Map();
  const hipIndex = new Map();
  const hdIndex = new Map();
  const names = meta.names;
  // HYG places Sol at x = 5e-6 pc; put the observer exactly at the origin.
  if (names[0]?.p === "Sol") c.x[0] = c.y[0] = c.z[0] = 0;

  for (let i = 0; i < N; i++) {
    dist[i] = Math.hypot(c.x[i], c.y[i], c.z[i]);
    // a few rows lack absmag: derive it from apparent magnitude + distance
    if (!Number.isFinite(c.absmag[i])) c.absmag[i] = c.mag[i] - 5 * (Math.log10(Math.max(dist[i], 1e-6)) - 1);
    const t = estimateTeff(c.ci[i], meta.spectDict[c.spect[i]]);
    teff[i] = t;
    const rgb = teffToRGB(t);
    color[i * 3] = rgb[0];
    color[i * 3 + 1] = rgb[1];
    color[i * 3 + 2] = rgb[2];
    let cls = classCache.get(c.spect[i]);
    if (cls === undefined) {
      const sp = meta.spectDict[c.spect[i]];
      // ":" marks an uncertain type and "comp" a composite spectrum: let measured colour decide
      cls = /:|comp/i.test(sp) ? null : parseSpectral(sp).cls;
      classCache.set(c.spect[i], cls);
    }
    spectralColor.set(spectralRGB(trustedClass(cls, c.ci[i], t), t), i * 3);
    if (c.hip[i]) hipIndex.set(c.hip[i], i);
    if (c.hd[i]) hdIndex.set(c.hd[i], i);
  }

  const conAbbr = (i) => (c.con[i] === 255 ? null : meta.cons[c.con[i]]);

  function designations(i) {
    const n = names[i] || {};
    const con = conAbbr(i);
    const gen = con ? constellationGenitive(con) : "";
    const out = [];
    if (n.p === "Sol") out.push({ kind: "Proper", value: "Sun" }, { kind: "Latin", value: "Sol" });
    else if (n.p) out.push({ kind: "Proper", value: n.p });
    if (n.b && con) {
      const g = bayerToGreek(n.b);
      if (g) out.push({ kind: "Bayer", value: `${g} ${gen}` });
    }
    if (n.f && con) out.push({ kind: "Flamsteed", value: `${n.f} ${gen}` });
    if (n.g) out.push({ kind: "Gliese", value: n.g.replace(/^Gl\s*/, "Gliese ").replace(/^GJ\s*/, "GJ ") });
    if (c.hip[i]) out.push({ kind: "Hipparcos", value: `HIP ${c.hip[i]}` });
    if (c.hd[i]) out.push({ kind: "Henry Draper", value: `HD ${c.hd[i]}` });
    return out;
  }

  const nameCache = new Map();
  function name(i) {
    let v = nameCache.get(i);
    if (v === undefined) {
      v = designations(i)[0]?.value ?? `HYG ${i}`;
      nameCache.set(i, v);
    }
    return v;
  }

  // Named stars (have a proper / Bayer / Flamsteed / Gliese designation) — the default list
  const named = Object.keys(names).map(Number);
  named.sort((a, b) => c.mag[a] - c.mag[b]);
  const searchIndex = named.map((i) => {
    const all = designations(i).map((d) => d.value).join(" · ");
    return { i, text: all.toLowerCase() };
  });

  function search(query, limit = 300) {
    const q = query.trim().toLowerCase();
    if (!q) return named;
    const idMatch = q.match(/^(hip|hd)?\s*(\d+)$/);
    const out = [];
    if (idMatch) {
      const n = Number(idMatch[2]);
      if (idMatch[1] !== "hd" && hipIndex.has(n)) out.push(hipIndex.get(n));
      if (idMatch[1] !== "hip" && hdIndex.has(n)) out.push(hdIndex.get(n));
    }
    const starts = [];
    const contains = [];
    for (const s of searchIndex) {
      const at = s.text.indexOf(q);
      if (at === 0 || s.text.includes(" " + q) || s.text.includes("· " + q)) starts.push(s.i);
      else if (at > 0) contains.push(s.i);
      if (starts.length >= limit) break;
    }
    for (const i of [...starts, ...contains]) if (!out.includes(i)) out.push(i);
    return out.slice(0, limit);
  }

  function star(i) {
    if (i == null || i < 0 || i >= N) return null;
    const spect = meta.spectDict[c.spect[i]];
    const con = conAbbr(i);
    const lum = c.lum[i];
    const { ra, dec } = raDecFromXYZ(c.x[i], c.y[i], c.z[i]);
    const gal = galacticFromXYZ(c.x[i], c.y[i], c.z[i]);
    return {
      index: i,
      name: name(i),
      designations: designations(i),
      x: c.x[i], y: c.y[i], z: c.z[i],
      dist: dist[i],
      ra, dec, l: gal.l, b: gal.b,
      mag: c.mag[i],
      absmag: c.absmag[i],
      ci: c.ci[i],
      teff: teff[i],
      teffFromColour: Number.isFinite(bvToTeff(c.ci[i])),
      lum,
      radius: radiusFromLT(lum, teff[i]),
      spect,
      spectral: parseSpectral(spect),
      con,
      conName: con ? constellationName(con) : null,
      hip: c.hip[i] || null,
      hd: c.hd[i] || null,
      isSun: i === 0 && dist[i] === 0,
      color: [color[i * 3], color[i * 3 + 1], color[i * 3 + 2]],
    };
  }

  return {
    count: N,
    version: meta.version,
    ...c,
    dist, teff, color, spectralColor,
    colorsFor: (mode) => (mode === "spectral" ? spectralColor : color),
    consList: meta.cons,
    spectOf: (i) => meta.spectDict[c.spect[i]],
    named, hipIndex, hdIndex,
    name, star, search, designations,
    conAbbr,
  };
}

/* ---------------- Gaia backdrop ---------------- */

export async function loadGaia() {
  const buf = await fetchBuffer("/data/gaia.bin");
  const v = new DataView(buf);
  const magic = String.fromCharCode(v.getUint8(0), v.getUint8(1), v.getUint8(2), v.getUint8(3));
  if (magic !== "GAI3") throw new Error("Unexpected Gaia format");
  const count = v.getUint32(4, true);
  const posScale = v.getFloat32(8, true);
  const magMin = v.getFloat32(12, true);
  const magStep = v.getFloat32(16, true);
  const bprpMin = v.getFloat32(20, true);
  const bprpStep = v.getFloat32(24, true);
  const H = 28;
  const q = new Int16Array(buf, H, count * 3);
  const m = new Uint8Array(buf, H + count * 6, count);
  const col = new Uint8Array(buf, H + count * 7, count);

  const positions = new Float32Array(count * 3);
  const absmag = new Float32Array(count);
  const colors = new Float32Array(count * 3);
  const spectralColors = new Float32Array(count * 3);
  for (let i = 0; i < count; i++) {
    const x = q[i * 3] * posScale;
    const y = q[i * 3 + 1] * posScale;
    const z = q[i * 3 + 2] * posScale;
    positions[i * 3] = x;
    positions[i * 3 + 1] = y;
    positions[i * 3 + 2] = z;
    const d = Math.max(Math.hypot(x, y, z), 1);
    const g = magMin + m[i] * magStep;
    absmag[i] = g - 5 * (Math.log10(d) - 1);
    const t = col[i] === 255 ? NaN : bvToTeff(bprpToBv(bprpMin + col[i] * bprpStep));
    colors.set(Number.isFinite(t) ? teffToRGB(t) : [0.9, 0.9, 0.88], i * 3);
    spectralColors.set(spectralRGB(classFromTeff(t), t), i * 3);
  }
  return { count, positions, absmag, colors, spectralColors, colorsFor: (mode) => (mode === "spectral" ? spectralColors : colors) };
}

/* ---------------- Exoplanets ---------------- */

let exoPromise = null;
export function loadExoplanets() {
  exoPromise ??= fetch("/data/exoplanets.json").then((r) => {
    if (!r.ok) throw new Error(`exoplanets: HTTP ${r.status}`);
    return r.json();
  });
  return exoPromise;
}

/** Finds the exoplanet system for a star, or null. */
export function findSystem(exo, star) {
  if (!exo || !star) return null;
  for (const key of [star.hip && `HIP ${star.hip}`, star.hd && `HD ${star.hd}`]) {
    if (key && exo.index[key]) return exo.systems[exo.index[key]];
  }
  return null;
}
