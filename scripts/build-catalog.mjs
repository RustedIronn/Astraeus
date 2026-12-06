// Builds public/data/hyg.bin + hyg-meta.json from the HYG v4.2 CSV.
// Usage: node scripts/build-catalog.mjs
//
// Binary layout: little-endian column blocks, each starting at a 4-byte aligned
// offset listed in hyg-meta.json -> columns. All distances are in PARSECS.
import fs from "node:fs";
import path from "node:path";
import Papa from "papaparse";

const ROOT = path.resolve(import.meta.dirname, "..");
const SRC = path.join(ROOT, "data-raw", "hyg_v42.csv");
const OUT_DIR = path.join(ROOT, "public", "data");
const UNKNOWN_DIST = 100000; // HYG marks unreliable parallaxes with dist = 100000

const csv = fs.readFileSync(SRC, "utf8");
const { data: rows } = Papa.parse(csv, { header: true, skipEmptyLines: true });

const num = (v) => {
  if (v === undefined || v === null || v === "") return NaN;
  const n = Number(v);
  return Number.isFinite(n) ? n : NaN;
};
const str = (v) => (v === undefined || v === null ? "" : String(v).trim());

const kept = rows.filter((r) => {
  const d = num(r.dist);
  return Number.isFinite(d) && d < UNKNOWN_DIST && Number.isFinite(num(r.mag)) && Number.isFinite(num(r.x));
});
const N = kept.length;

const cols = {
  x: new Float32Array(N),
  y: new Float32Array(N),
  z: new Float32Array(N),
  mag: new Float32Array(N),
  absmag: new Float32Array(N),
  ci: new Float32Array(N),
  lum: new Float32Array(N),
  hip: new Int32Array(N),
  hd: new Int32Array(N),
  spect: new Uint16Array(N), // index into meta.spectDict
  con: new Uint8Array(N), // index into meta.cons, 255 = none
};

const spectDict = [""];
const spectIndex = new Map([["", 0]]);
const cons = [];
const conIndex = new Map();
const names = {}; // sparse: index -> { p: proper, b: bayer, f: flam, g: gliese }

kept.forEach((r, i) => {
  cols.x[i] = num(r.x);
  cols.y[i] = num(r.y);
  cols.z[i] = num(r.z);
  cols.mag[i] = num(r.mag);
  cols.absmag[i] = num(r.absmag);
  cols.ci[i] = num(r.ci); // NaN when missing
  cols.lum[i] = num(r.lum);
  cols.hip[i] = num(r.hip) || 0;
  cols.hd[i] = num(r.hd) || 0;

  const sp = str(r.spect);
  if (!spectIndex.has(sp)) {
    spectIndex.set(sp, spectDict.length);
    spectDict.push(sp);
  }
  cols.spect[i] = spectIndex.get(sp);

  const con = str(r.con);
  if (con) {
    if (!conIndex.has(con)) {
      conIndex.set(con, cons.length);
      cons.push(con);
    }
    cols.con[i] = conIndex.get(con);
  } else cols.con[i] = 255;

  const entry = {};
  if (str(r.proper)) entry.p = str(r.proper);
  if (str(r.bayer)) entry.b = str(r.bayer);
  if (str(r.flam)) entry.f = str(r.flam);
  if (str(r.gl)) entry.g = str(r.gl);
  if (Object.keys(entry).length) names[i] = entry;
});

if (spectDict.length > 65535) throw new Error("spectral dictionary overflow");

// Pack columns
const columns = [];
let offset = 0;
for (const [name, arr] of Object.entries(cols)) {
  offset = Math.ceil(offset / 4) * 4;
  columns.push({ name, type: arr.constructor.name, offset, length: arr.length });
  offset += arr.byteLength;
}
const buf = Buffer.alloc(Math.ceil(offset / 4) * 4);
for (const c of columns) {
  const arr = cols[c.name];
  Buffer.from(arr.buffer, arr.byteOffset, arr.byteLength).copy(buf, c.offset);
}

fs.mkdirSync(OUT_DIR, { recursive: true });
fs.writeFileSync(path.join(OUT_DIR, "hyg.bin"), buf);
fs.writeFileSync(
  path.join(OUT_DIR, "hyg-meta.json"),
  JSON.stringify({ version: "HYG v4.2", count: N, byteLength: buf.length, columns, cons, spectDict, names })
);

const metaSize = fs.statSync(path.join(OUT_DIR, "hyg-meta.json")).size;
console.log(
  `HYG: ${rows.length} rows -> ${N} stars kept (${rows.length - N} without reliable distance)\n` +
    `hyg.bin ${(buf.length / 1e6).toFixed(2)} MB, hyg-meta.json ${(metaSize / 1e6).toFixed(2)} MB, ` +
    `${spectDict.length} spectral strings, ${cons.length} constellations, ${Object.keys(names).length} named`
);
