import {
  AU_PER_SOLAR_RADIUS, habitableZone, massFromLum, periodFromA, aFromPeriod, teffToRGB, rgbToCss,
} from "./astro";
import { SOLAR_SYSTEM } from "./solarSystem";
import { findSystem } from "./catalog";

/** Radius (R⊕) from mass (M⊕), Chen & Kipping (2017)-style broken power law. */
function radiusFromMass(m) {
  if (!(m > 0)) return null;
  if (m < 2) return m ** 0.279;
  if (m < 130) return Math.min(0.808 * m ** 0.589, 14);
  return 11.5;
}

function planetKind(r) {
  if (r == null) return "Unknown";
  if (r < 1.6) return "Rocky";
  if (r < 3.5) return "Sub-Neptune";
  if (r < 7) return "Neptune-like";
  return "Gas giant";
}
const KIND_COLOR = { Rocky: "#a89a8b", "Sub-Neptune": "#94b3c4", "Neptune-like": "#7392c4", "Gas giant": "#c9ae86", Unknown: "#9a9a9a" };

function hash01(s) {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619);
  return ((h >>> 0) % 10000) / 10000;
}

/**
 * Everything the System view and its panel need for one star.
 * Orbital elements we don't have (argument of periapsis, inclination, phase) are
 * NOT invented as data: orbits are drawn face-on with periapsis on +x and a
 * deterministic starting phase, and the UI says so.
 */
export function buildSystemModel(star, exo) {
  if (!star) return null;
  const sys = star.isSun ? SOLAR_SYSTEM : findSystem(exo, star);

  const lum = star.isSun ? 1 : star.lum > 0 ? star.lum : sys?.star.logLum != null ? 10 ** sys.star.logLum : NaN;
  const teff = star.isSun ? 5772 : sys?.star.teff || star.teff;
  const radius = star.isSun ? 1 : sys?.star.radius || star.radius;
  const mass = star.isSun ? 1 : massFromLum(lum);
  const hz = habitableZone(lum);

  const planets = (sys?.planets ?? []).map((p) => {
    const a = p.a ?? (p.period ? aFromPeriod(p.period, mass) : null);
    const period = p.period ?? (a ? periodFromA(a, mass) : null);
    const r = p.radius ?? radiusFromMass(p.mass);
    const kind = planetKind(r);
    return {
      ...p,
      a,
      period,
      e: Math.min(Math.max(p.e ?? 0, 0), 0.95),
      radiusE: r,
      radiusEstimated: p.radius == null && r != null,
      aEstimated: p.a == null && a != null,
      kind,
      color: p.color ?? KIND_COLOR[kind],
      phase0: hash01(p.name) * Math.PI * 2,
      inHZ: hz && a != null ? a >= hz.inner && a <= hz.outer : false,
      drawable: a != null && period != null,
    };
  });

  const drawable = planets.filter((p) => p.drawable);
  const starRadiusAU = (radius > 0 ? radius : 1) * AU_PER_SOLAR_RADIUS;
  const reach = Math.max(0, ...drawable.map((p) => p.a * (1 + p.e)));
  const extent = Math.max(reach, hz ? hz.outer * (drawable.length ? 1.05 : 1.4) : 0, starRadiusAU * 12, 0.02);

  return {
    host: sys?.host ?? star.name,
    isSun: star.isSun,
    hasPlanets: planets.length > 0,
    source: star.isSun ? "IAU / NASA planetary fact sheets" : sys ? "NASA Exoplanet Archive (pscomppars)" : null,
    star: { lum, teff, radius, mass, radiusAU: starRadiusAU, color: rgbToCss(teffToRGB(teff)), rgb: teffToRGB(teff, 0.05) },
    hz,
    planets,
    extent,
  };
}
