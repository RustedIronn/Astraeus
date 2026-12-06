// Fetches a random, quality-filtered Gaia DR3 sample from the ESA Gaia archive
// (async TAP job), and packs it into public/data/gaia.bin for the backdrop layer.
//
// Output format (little-endian):
//   magic "GAI3" | uint32 count | float32 posScale | float32 magMin | float32 magStep
//   | float32 bprpMin | float32 bprpStep
//   int16 xyz[count*3] (equatorial, parsecs * 1/posScale) | uint8 mag[count] | uint8 bprp[count]
//
// The raw CSV is cached in data-raw/gaia_dr3_sample.csv so re-packing needs no network.
// Usage: node scripts/pack-gaia.mjs [--refetch]
import fs from "node:fs";
import path from "node:path";

const ROOT = path.resolve(import.meta.dirname, "..");
const RAW = path.join(ROOT, "data-raw", "gaia_dr3_sample.csv");
const OUT = path.join(ROOT, "public", "data", "gaia.bin");
const TAP = "https://gea.esac.esa.int/tap-server/tap/async";
const COUNT = 300000;
const MAX_DIST = 4000; // pc

// Anonymous jobs are capped at 50,000 rows, and TOP without ORDER BY returns rows
// in storage (sky-region) order. So we query small random_index windows that each
// stay under the cap: every row in a window is returned, and the union is a
// uniform random sample of the sky.
const ROW_CAP = 50000;
const WINDOW = 500000;

const windowQuery = (lo, hi) => `
SELECT ra, dec, parallax, phot_g_mean_mag, bp_rp
FROM gaiadr3.gaia_source
WHERE random_index >= ${lo} AND random_index < ${hi}
  AND parallax_over_error > 10
  AND parallax > ${(1000 / MAX_DIST).toFixed(3)}
  AND phot_g_mean_mag IS NOT NULL`;

async function runJob(query) {
  const body = new URLSearchParams({ REQUEST: "doQuery", LANG: "ADQL", FORMAT: "csv", PHASE: "RUN", QUERY: query });
  const submit = await fetch(TAP, { method: "POST", body, redirect: "manual" });
  const jobUrl = submit.headers.get("location");
  if (!jobUrl) throw new Error(`Gaia TAP submit failed: HTTP ${submit.status}`);
  for (let i = 0; i < 180; i++) {
    const phase = (await (await fetch(`${jobUrl}/phase`)).text()).trim();
    if (phase === "COMPLETED") break;
    if (phase === "ERROR" || phase === "ABORTED") {
      const err = await (await fetch(`${jobUrl}/error`)).text();
      throw new Error(`Gaia job ${phase}: ${err.slice(0, 500)}`);
    }
    await new Promise((r) => setTimeout(r, 3000));
  }
  const res = await fetch(`${jobUrl}/results/result`);
  if (!res.ok) throw new Error(`Gaia results HTTP ${res.status}`);
  return (await res.text()).trim().split(/\r?\n/);
}

async function fetchSample() {
  let header = null;
  const rows = [];
  for (let k = 0; rows.length < COUNT && k < 60; k++) {
    const lines = await runJob(windowQuery(k * WINDOW, (k + 1) * WINDOW));
    header ??= lines[0];
    const data = lines.slice(1);
    if (data.length >= ROW_CAP) throw new Error(`window ${k} hit the ${ROW_CAP}-row cap; lower WINDOW`);
    rows.push(...data);
    process.stdout.write(`\r  window ${k + 1}: ${rows.length.toLocaleString()} stars`);
  }
  const text = [header, ...rows.slice(0, COUNT)].join("\n");
  fs.mkdirSync(path.dirname(RAW), { recursive: true });
  fs.writeFileSync(RAW, text);
  console.log(`\n  saved ${(text.length / 1e6).toFixed(1)} MB -> ${path.relative(ROOT, RAW)}`);
}

if (!fs.existsSync(RAW) || process.argv.includes("--refetch")) await fetchSample();

const lines = fs.readFileSync(RAW, "utf8").trim().split(/\r?\n/);
const head = lines.shift().split(",").map((h) => h.replace(/"/g, "").trim());
const col = (n) => head.indexOf(n);
const [iRa, iDec, iPar, iMag, iBpRp] = ["ra", "dec", "parallax", "phot_g_mean_mag", "bp_rp"].map(col);

const DEG = Math.PI / 180;
const pts = [];
for (const line of lines) {
  const c = line.split(",");
  const ra = +c[iRa] * DEG;
  const dec = +c[iDec] * DEG;
  const d = 1000 / +c[iPar];
  const mag = +c[iMag];
  const bprp = c[iBpRp] === "" ? NaN : +c[iBpRp];
  if (![ra, dec, d, mag].every(Number.isFinite) || d > MAX_DIST) continue;
  pts.push([d * Math.cos(dec) * Math.cos(ra), d * Math.cos(dec) * Math.sin(ra), d * Math.sin(dec), mag, bprp]);
}

const count = pts.length;
const posScale = MAX_DIST / 32767;
const range = (k, lo, hi) => {
  let a = Infinity, b = -Infinity;
  for (const p of pts) if (Number.isFinite(p[k])) { a = Math.min(a, p[k]); b = Math.max(b, p[k]); }
  return [Math.max(a, lo), Math.min(b, hi)];
};
const [magMin, magMax] = range(3, -2, 22);
const [bprpMin, bprpMax] = range(4, -0.5, 4);
const magStep = (magMax - magMin) / 255 || 1;
const bprpStep = (bprpMax - bprpMin) / 254 || 1; // 255 = unknown colour

const H = 28;
const buf = Buffer.alloc(H + count * 8);
buf.write("GAI3", 0, "ascii");
buf.writeUInt32LE(count, 4);
buf.writeFloatLE(posScale, 8);
buf.writeFloatLE(magMin, 12);
buf.writeFloatLE(magStep, 16);
buf.writeFloatLE(bprpMin, 20);
buf.writeFloatLE(bprpStep, 24);
const clampByte = (v, max) => Math.max(0, Math.min(max, Math.round(v)));
pts.forEach((p, i) => {
  for (let k = 0; k < 3; k++) buf.writeInt16LE(Math.round(p[k] / posScale), H + i * 6 + k * 2);
  buf.writeUInt8(clampByte((p[3] - magMin) / magStep, 255), H + count * 6 + i);
  buf.writeUInt8(Number.isFinite(p[4]) ? clampByte((p[4] - bprpMin) / bprpStep, 254) : 255, H + count * 7 + i);
});

fs.mkdirSync(path.dirname(OUT), { recursive: true });
fs.writeFileSync(OUT, buf);
console.log(
  `Gaia DR3: ${count} stars within ${MAX_DIST} pc, G ${magMin.toFixed(1)}–${magMax.toFixed(1)}, ` +
    `BP-RP ${bprpMin.toFixed(2)}–${bprpMax.toFixed(2)} -> ${(buf.length / 1e6).toFixed(2)} MB`
);
