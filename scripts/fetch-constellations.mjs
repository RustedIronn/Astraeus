// Fetches the IAU "modern" constellation stick figures from Stellarium's sky-culture
// data (CC BY-SA 4.0, https://github.com/Stellarium/stellarium/tree/master/skycultures/modern)
// and writes src/data/constellationLines.json as { "ORI": [[hipA, hipB], ...], ... }.
// Usage: node scripts/fetch-constellations.mjs
import fs from "node:fs";
import path from "node:path";

const ROOT = path.resolve(import.meta.dirname, "..");
const OUT = path.join(ROOT, "src", "data", "constellationLines.json");
const URL = "https://raw.githubusercontent.com/Stellarium/stellarium/master/skycultures/modern/index.json";

const res = await fetch(URL);
if (!res.ok) throw new Error(`Stellarium sky culture: HTTP ${res.status}`);
const { constellations } = await res.json();

const out = {};
let pairs = 0;
for (const c of constellations) {
  const abbr = c.id.split(" ").pop().toUpperCase();
  const seen = new Set();
  const list = [];
  for (const poly of c.lines) {
    const hips = poly.filter((h) => typeof h === "number");
    for (let i = 1; i < hips.length; i++) {
      const [a, b] = [hips[i - 1], hips[i]];
      const key = a < b ? `${a}-${b}` : `${b}-${a}`;
      if (a === b || seen.has(key)) continue;
      seen.add(key);
      list.push([a, b]);
    }
  }
  out[abbr] = list;
  pairs += list.length;
}

fs.writeFileSync(OUT, JSON.stringify(out));
console.log(`Constellations: ${Object.keys(out).length} figures, ${pairs} segments -> ${path.relative(ROOT, OUT)}`);
