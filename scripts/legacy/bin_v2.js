import fs from "fs";
import readline from "readline";

// -------- CONFIG --------
const inputFiles = [
  "gaia_ready.csv",
  "gaia2_ready.csv",
  "gaia3_ready.csv",
  "gaia4_ready.csv",
  "gaia5_ready.csv",
  "gaia6_ready.csv",
  "gaia7_ready.csv",
  "gaia8_ready.csv",
  "gaia9_ready.csv",
  "gaia10_ready.csv",
];

const MAX_STARS = 500_000;
const outFile = "gaia_500k_v2.bin";

// -------- HELPERS --------

// safe float parser
const f = (v) => {
  const n = parseFloat(v);
  return Number.isFinite(n) ? n : null;
};

// convert RA/DEC/parallax → XYZ
function astroToXYZ(ra, dec, parallax) {
  if (!ra || !dec || !parallax || parallax <= 0) return null;

  const distParsec = 1000 / parallax;
  const raRad = (ra * Math.PI) / 180;
  const decRad = (dec * Math.PI) / 180;

  const x = distParsec * Math.cos(decRad) * Math.cos(raRad);
  const y = distParsec * Math.cos(decRad) * Math.sin(raRad);
  const z = distParsec * Math.sin(decRad);

  return { x, y, z, distParsec };
}

// absolute magnitude from apparent magnitude + distance(pc)
function absMag(apparentMag, dist) {
  if (!apparentMag || !dist || dist <= 0) return null;
  return apparentMag - 5 * (Math.log10(dist) - 1);
}

// luminosity estimate
function estimateLum(absMag) {
  if (!absMag) return 0;
  return Math.pow(10, (4.83 - absMag) / 2.5);
}

// ------------- MAIN PIPELINE -------------
async function processAll() {
  console.log("💫 starting Gaia processing…");
  const sampled = []; // temporary reservoir for downsampling

  for (let file of inputFiles) {
    console.log("→ reading:", file);
    if (!fs.existsSync(file)) {
      console.log("  (skipped — missing)");
      continue;
    }

    const rl = readline.createInterface({
      input: fs.createReadStream(file),
      crlfDelay: Infinity,
    });

    let isHeader = true;
    for await (const line of rl) {
      if (isHeader) {
        isHeader = false;
        continue;
      }
      if (!line.trim()) continue;

      const cols = line.split(",");

      // Gaia DR3 standard index positions
      const ra = f(cols[5]);
      const dec = f(cols[7]);
      const par = f(cols[9]);
      const mag = f(cols[68]); // phot_g_mean_mag

      const bp = f(cols[74]); // phot_bp_mean_mag
      const rp = f(cols[80]); // phot_rp_mean_mag

      const teff = f(cols[110]); // teff_gspphot

      if (!ra || !dec || !par || !mag) continue;

      const pos = astroToXYZ(ra, dec, par);
      if (!pos) continue;

      const abs = absMag(mag, pos.distParsec);
      const lum = estimateLum(abs);

      sampled.push({
        x: pos.x,
        y: pos.y,
        z: pos.z,
        mag,
        bp_rp: bp && rp ? bp - rp : 0,
        teff: teff || 0,
        absMag: abs || 0,
        lum,
      });
    }
  }

  console.log("⭐ Total gathered:", sampled.length.toLocaleString());

  // Random downsample to MAX_STARS
  const final = [];
  for (let i = 0; i < MAX_STARS; i++) {
    final.push(sampled[Math.floor(Math.random() * sampled.length)]);
  }

  console.log("🎯 Downsampled to:", final.length.toLocaleString());

  // Write BIN (8 floats per star)
  const floatsPerStar = 8;
  const buffer = new ArrayBuffer(final.length * floatsPerStar * 4);
  const view = new DataView(buffer);

  let offset = 0;
  for (const s of final) {
    view.setFloat32(offset, s.x); offset += 4;
    view.setFloat32(offset, s.y); offset += 4;
    view.setFloat32(offset, s.z); offset += 4;
    view.setFloat32(offset, s.mag); offset += 4;
    view.setFloat32(offset, s.bp_rp); offset += 4;
    view.setFloat32(offset, s.teff); offset += 4;
    view.setFloat32(offset, s.absMag); offset += 4;
    view.setFloat32(offset, s.lum); offset += 4;
  }

  fs.writeFileSync(outFile, Buffer.from(buffer));
  console.log("🚀 WROTE:", outFile);
}

processAll();
