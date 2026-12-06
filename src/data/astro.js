// Astronomy helpers. Internal length unit for the galaxy is the PARSEC;
// system views use the astronomical unit (AU).

export const LY_PER_PC = 3.261563777;
export const AU_PER_SOLAR_RADIUS = 0.00465047;
export const AU_PER_EARTH_RADIUS = 4.26352e-5;
export const T_SUN = 5772;
const DEG = 180 / Math.PI;

/* ---------- formatting ---------- */

export function fmt(n, digits = 2) {
  if (!Number.isFinite(n)) return "—";
  const abs = Math.abs(n);
  if (abs !== 0 && (abs >= 1e5 || abs < 10 ** -digits)) return n.toExponential(1).replace("e+", "e").replace("e", "×10^");
  return n.toLocaleString("en-US", { maximumFractionDigits: digits, minimumFractionDigits: 0 });
}

/** Significant-figure formatting for physical quantities. */
export function sig(n, s = 3) {
  if (!Number.isFinite(n)) return "—";
  if (n === 0) return "0";
  const abs = Math.abs(n);
  if (abs >= 1e6 || abs < 1e-3) {
    const e = Math.floor(Math.log10(abs));
    return `${(n / 10 ** e).toPrecision(s)}×10${superscript(e)}`;
  }
  return Number(n.toPrecision(s)).toLocaleString("en-US", { maximumFractionDigits: 6 });
}

const SUP = { "-": "⁻", 0: "⁰", 1: "¹", 2: "²", 3: "³", 4: "⁴", 5: "⁵", 6: "⁶", 7: "⁷", 8: "⁸", 9: "⁹" };
export const superscript = (n) => String(n).split("").map((c) => SUP[c] ?? c).join("");

export function formatDistance(pc) {
  if (!Number.isFinite(pc)) return { pc: "—", ly: "—" };
  if (pc === 0) return { pc: "0 pc", ly: "0 ly" };
  return { pc: `${sig(pc, pc < 10 ? 3 : 4)} pc`, ly: `${sig(pc * LY_PER_PC, pc < 10 ? 3 : 4)} ly` };
}

export function formatRA(hours) {
  if (!Number.isFinite(hours)) return "—";
  let h = Math.floor(hours);
  let m = Math.floor((hours - h) * 60);
  let s = ((hours - h) * 60 - m) * 60;
  if (s >= 59.95) { s = 0; m += 1; }
  if (m >= 60) { m = 0; h = (h + 1) % 24; }
  return `${String(h).padStart(2, "0")}h ${String(m).padStart(2, "0")}m ${s.toFixed(1).padStart(4, "0")}s`;
}

export function formatDec(deg) {
  if (!Number.isFinite(deg)) return "—";
  const sign = deg < 0 ? "−" : "+";
  const a = Math.abs(deg);
  let d = Math.floor(a);
  let m = Math.floor((a - d) * 60);
  let s = Math.round(((a - d) * 60 - m) * 60);
  if (s === 60) { s = 0; m += 1; }
  if (m === 60) { m = 0; d += 1; }
  return `${sign}${String(d).padStart(2, "0")}° ${String(m).padStart(2, "0")}′ ${String(s).padStart(2, "0")}″`;
}

export const formatAngle = (deg) => `${deg.toFixed(1)}°`;

/* ---------- coordinates ---------- */

/** Equatorial cartesian (pc) -> { ra (hours), dec (deg), dist (pc) } */
export function raDecFromXYZ(x, y, z) {
  const r = Math.hypot(x, y, z);
  if (r === 0) return { ra: NaN, dec: NaN, dist: 0 };
  let ra = Math.atan2(y, x) * DEG / 15;
  if (ra < 0) ra += 24;
  return { ra, dec: Math.asin(z / r) * DEG, dist: r };
}

/** Unit vector for RA (hours) / Dec (deg) */
export function xyzFromRaDec(raHours, decDeg) {
  const ra = (raHours * 15) / DEG;
  const dec = decDeg / DEG;
  return [Math.cos(dec) * Math.cos(ra), Math.cos(dec) * Math.sin(ra), Math.sin(dec)];
}

// J2000 equatorial -> galactic rotation (rows)
export const EQ_TO_GAL = [
  [-0.0548755604, -0.8734370902, -0.4838350155],
  [0.4941094279, -0.44482963, 0.7469822445],
  [-0.867666149, -0.1980763734, 0.4559837762],
];

export function galacticFromXYZ(x, y, z) {
  const M = EQ_TO_GAL;
  const gx = M[0][0] * x + M[0][1] * y + M[0][2] * z;
  const gy = M[1][0] * x + M[1][1] * y + M[1][2] * z;
  const gz = M[2][0] * x + M[2][1] * y + M[2][2] * z;
  const r = Math.hypot(gx, gy, gz);
  if (r === 0) return { l: NaN, b: NaN };
  let l = Math.atan2(gy, gx) * DEG;
  if (l < 0) l += 360;
  return { l, b: Math.asin(gz / r) * DEG };
}

/** Galactic unit vector (l, b in degrees) -> equatorial cartesian (transpose rotation) */
export function xyzFromGalactic(lDeg, bDeg) {
  const l = lDeg / DEG;
  const b = bDeg / DEG;
  const g = [Math.cos(b) * Math.cos(l), Math.cos(b) * Math.sin(l), Math.sin(b)];
  const M = EQ_TO_GAL;
  return [0, 1, 2].map((i) => M[0][i] * g[0] + M[1][i] * g[1] + M[2][i] * g[2]);
}

/* ---------- stellar physics ---------- */

/** Ballesteros (2012) B–V colour index -> effective temperature (K) */
export function bvToTeff(bv) {
  if (!Number.isFinite(bv)) return NaN;
  const c = Math.max(-0.4, Math.min(2.0, bv));
  return 4600 * (1 / (0.92 * c + 1.7) + 1 / (0.92 * c + 0.62));
}

/** Rough Gaia BP−RP -> Johnson B−V (adequate for colouring the backdrop) */
export const bprpToBv = (bprp) => 0.83 * bprp - 0.06;

// typical main-sequence temperatures, used when a star has no colour index
const CLASS_TEFF = { O: 35000, B: 15000, A: 8500, F: 6700, G: 5600, K: 4400, M: 3200, L: 1900, T: 1100, Y: 450, W: 50000, D: 12000, C: 3000, S: 3200, N: 3000, R: 4500 };
export const SPECTRAL_ORDER = ["O", "B", "A", "F", "G", "K", "M"];

/**
 * Parses an MK spectral string. Returns { cls, sub, lumClass, label, isWhiteDwarf }.
 * Examples: "A1V", "M2Iab", "G8III", "DA2", "sdM", "K0IV-V", "B9.5V+..."
 */
export function parseSpectral(spect) {
  const s = (spect || "").trim();
  if (!s) return { cls: null, sub: null, lumClass: null, label: "Unknown" };
  if (/^D[ABOQZCX]?/.test(s)) return { cls: "D", sub: null, lumClass: "WD", label: "White dwarf", isWhiteDwarf: true };
  const m = s.replace(/^(sd|d|g|c)/, "").match(/^([OBAFGKMLTYWCSNR])\s*([0-9.]*)\s*(Ia\+|Iab|Ia|Ib|III|II|IV|VI|V|I)?/);
  if (!m) return { cls: null, sub: null, lumClass: null, label: "Unknown" };
  const prefix = s.match(/^(sd|d|g|c)/)?.[1];
  let lumClass = m[3] ?? null;
  if (!lumClass && prefix === "sd") lumClass = "VI";
  if (!lumClass && prefix === "d") lumClass = "V";
  if (!lumClass && prefix === "g") lumClass = "III";
  if (!lumClass && prefix === "c") lumClass = "I";
  const LUM_LABEL = {
    "Ia+": "Hypergiant", Ia: "Luminous supergiant", Iab: "Supergiant", Ib: "Supergiant", I: "Supergiant",
    II: "Bright giant", III: "Giant", IV: "Subgiant", V: "Main-sequence dwarf", VI: "Subdwarf",
  };
  return { cls: m[1], sub: m[2] || null, lumClass, label: LUM_LABEL[lumClass] ?? "Luminosity class unknown" };
}

export function estimateTeff(ci, spect) {
  const t = bvToTeff(ci);
  if (Number.isFinite(t)) return t;
  const p = parseSpectral(spect);
  return p.cls ? CLASS_TEFF[p.cls] ?? NaN : NaN;
}

/** Stefan–Boltzmann: R/R☉ = sqrt(L/L☉) · (T☉/T)² */
export function radiusFromLT(lum, teff) {
  if (!(lum > 0) || !(teff > 0)) return NaN;
  return Math.sqrt(lum) * (T_SUN / teff) ** 2;
}

/** Rough main-sequence mass from luminosity (M ∝ L^(1/3.5)) — only used to fill missing orbits */
export const massFromLum = (lum) => (lum > 0 ? lum ** (1 / 3.5) : 1);

/** Conservative habitable zone (Kasting et al. flux limits), AU */
export function habitableZone(lum) {
  if (!(lum > 0)) return null;
  return { inner: Math.sqrt(lum / 1.1), outer: Math.sqrt(lum / 0.53) };
}

/**
 * Blackbody colour for a temperature (Kelvin), as linear-ish sRGB 0..1.
 * Tanner Helland's fit, gently desaturated so hot/cool stars stay tasteful.
 */
export function teffToRGB(teff, desat = 0.15) {
  if (!Number.isFinite(teff)) return [0.95, 0.94, 0.9];
  const t = Math.max(1000, Math.min(40000, teff)) / 100;
  let r, g, b;
  if (t <= 66) {
    r = 255;
    g = 99.4708025861 * Math.log(t) - 161.1195681661;
    b = t <= 19 ? 0 : 138.5177312231 * Math.log(t - 10) - 305.0447927307;
  } else {
    r = 329.698727446 * (t - 60) ** -0.1332047592;
    g = 288.1221695283 * (t - 60) ** -0.0755148492;
    b = 255;
  }
  const c = [r, g, b].map((v) => Math.max(0, Math.min(255, v)) / 255);
  const lum = 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2];
  return c.map((v) => v * (1 - desat) + lum * desat);
}

export const rgbToCss = ([r, g, b], a = 1) =>
  `rgba(${Math.round(r * 255)}, ${Math.round(g * 255)}, ${Math.round(b * 255)}, ${a})`;

/** Apparent magnitude of a star of absolute magnitude M seen from d parsecs. */
export const apparentMag = (absmag, d) => absmag + 5 * (Math.log10(Math.max(d, 1e-6)) - 1);

/* ---------- orbits ---------- */

/** Solve Kepler's equation M = E − e sin E (radians) */
export function eccentricAnomaly(M, e) {
  let E = e < 0.8 ? M : Math.PI;
  for (let i = 0; i < 12; i++) {
    const d = (E - e * Math.sin(E) - M) / (1 - e * Math.cos(E));
    E -= d;
    if (Math.abs(d) < 1e-9) break;
  }
  return E;
}

/** Position in the orbital plane (AU), periapsis on +x, for time t (days) */
export function orbitPosition(a, e, periodDays, tDays, phase0 = 0) {
  const n = (2 * Math.PI) / periodDays;
  const M = (phase0 + n * tDays) % (2 * Math.PI);
  const E = eccentricAnomaly(M, e);
  return [a * (Math.cos(E) - e), a * Math.sqrt(1 - e * e) * Math.sin(E)];
}

/** Kepler's third law helpers (AU, years, solar masses) */
export const periodFromA = (a, mStar) => Math.sqrt(a ** 3 / Math.max(mStar, 0.05)) * 365.25;
export const aFromPeriod = (pDays, mStar) => Math.cbrt((pDays / 365.25) ** 2 * Math.max(mStar, 0.05));

/** Nice round number ≤ value: 1, 2, 5 × 10^n */
export function niceStep(value) {
  if (!(value > 0)) return 1;
  const e = Math.floor(Math.log10(value));
  const f = value / 10 ** e;
  return (f >= 5 ? 5 : f >= 2 ? 2 : 1) * 10 ** e;
}

/* ---------- classic spectral palette (Astraeus 1.x) ---------- */

const hex = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16) / 255);
export const SPECTRAL_PALETTE = {
  O: hex("#66CCFF"),
  B: hex("#88CCFF"),
  A: hex("#CFE9FF"),
  F: hex("#FFF1C1"),
  G: hex("#FFD87C"),
  K: hex("#FF9B53"),
  M: hex("#FF5540"),
  L: hex("#D85B8F"),
  T: hex("#A97AFF"),
  Y: hex("#7C5CFF"),
};
// classes outside OBAFGKMLTY borrow their nearest look-alike
const CLASS_ALIAS = { W: "O", D: "A", C: "M", S: "M", N: "M", R: "K" };

/** Class letter from temperature, for stars (or Gaia sources) without a spectral type. */
export function classFromTeff(t) {
  if (!Number.isFinite(t)) return "G";
  if (t >= 30000) return "O";
  if (t >= 10000) return "B";
  if (t >= 7500) return "A";
  if (t >= 6000) return "F";
  if (t >= 5200) return "G";
  if (t >= 3700) return "K";
  if (t >= 2400) return "M";
  if (t >= 1300) return "L";
  if (t >= 550) return "T";
  return "Y";
}

/** Classic palette colour for a spectral class (falls back to temperature). */
export function spectralRGB(cls, teff) {
  const k = CLASS_ALIAS[cls] ?? cls;
  return SPECTRAL_PALETTE[k] ?? SPECTRAL_PALETTE[classFromTeff(teff)];
}
