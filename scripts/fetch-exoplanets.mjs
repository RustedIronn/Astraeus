// Downloads confirmed planets from the NASA Exoplanet Archive (Planetary Systems
// Composite Parameters table) and writes public/data/exoplanets.json, keyed by
// "HIP <n>" / "HD <n>" so the app can match HYG stars.
// Usage: node scripts/fetch-exoplanets.mjs
import fs from "node:fs";
import path from "node:path";

const ROOT = path.resolve(import.meta.dirname, "..");
const OUT = path.join(ROOT, "public", "data", "exoplanets.json");

const fields = [
  "pl_name", "hostname", "hip_name", "hd_name", "sy_dist",
  "pl_orbsmax", "pl_orbper", "pl_orbeccen", "pl_rade", "pl_bmasse", "pl_eqt",
  "discoverymethod", "disc_year", "st_teff", "st_rad", "st_lum",
];
const query = `select ${fields.join(",")} from pscomppars where hip_name is not null or hd_name is not null`;
const url = `https://exoplanetarchive.ipac.caltech.edu/TAP/sync?query=${encodeURIComponent(query)}&format=json`;

const res = await fetch(url);
if (!res.ok) throw new Error(`Exoplanet Archive HTTP ${res.status}`);
const rows = await res.json();

const round = (v, d = 4) => (v === null || v === undefined ? null : Number(Number(v).toPrecision(d)));
const systems = {};
for (const r of rows) {
  const keys = [r.hip_name, r.hd_name].filter(Boolean).map((k) => k.replace(/\s+/g, " ").trim());
  if (!keys.length) continue;
  const primary = keys[0];
  if (!systems[primary]) {
    systems[primary] = {
      host: r.hostname,
      keys,
      star: { teff: round(r.st_teff), radius: round(r.st_rad), logLum: round(r.st_lum) },
      planets: [],
    };
  }
  systems[primary].planets.push({
    name: r.pl_name,
    a: round(r.pl_orbsmax), // AU
    period: round(r.pl_orbper), // days
    e: round(r.pl_orbeccen) ?? 0,
    radius: round(r.pl_rade), // Earth radii
    mass: round(r.pl_bmasse), // Earth masses
    teq: round(r.pl_eqt), // K
    method: r.discoverymethod,
    year: r.disc_year,
  });
}

// index: alias -> primary key
const index = {};
for (const [k, s] of Object.entries(systems)) {
  for (const alias of s.keys) index[alias] = k;
  s.planets.sort((p, q) => (p.a ?? 1e9) - (q.a ?? 1e9));
}

fs.mkdirSync(path.dirname(OUT), { recursive: true });
fs.writeFileSync(OUT, JSON.stringify({ source: "NASA Exoplanet Archive, pscomppars", fetched: new Date().toISOString().slice(0, 10), index, systems }));
console.log(`Exoplanets: ${rows.length} planets in ${Object.keys(systems).length} HIP/HD systems -> ${(fs.statSync(OUT).size / 1e3).toFixed(0)} kB`);
