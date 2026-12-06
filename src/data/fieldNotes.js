// "Field notes": a few true, computed facts per star, written in a curious-astronomer voice.
import { LY_PER_PC, AU_PER_SOLAR_RADIUS, habitableZone, sig } from "./astro";

// What was happening on Earth when the light left. Years: negative = BCE.
// Each phrase reads after "after …" or "the year …".
const HISTORY = [
  [-300000, "the first Homo sapiens walked in Africa"],
  [-40000, "people painted the first known cave art"],
  [-10000, "farming began in the Fertile Crescent"],
  [-3000, "the first stones of Stonehenge were raised"],
  [-2560, "the Great Pyramid of Giza was finished"],
  [-1323, "Tutankhamun was buried"],
  [-776, "the first Olympic Games were held"],
  [-432, "the Parthenon was completed"],
  [-240, "Halley's Comet was first reliably recorded"],
  [-221, "Qin Shi Huang unified China"],
  [79, "Vesuvius buried Pompeii"],
  [150, "Ptolemy wrote the Almagest"],
  [476, "the Western Roman Empire fell"],
  [800, "Charlemagne was crowned emperor"],
  [1054, "astronomers recorded the supernova that made the Crab Nebula"],
  [1440, "Gutenberg built his printing press"],
  [1492, "Columbus reached the Americas"],
  [1543, "Copernicus put the Sun at the centre"],
  [1610, "Galileo turned a telescope on Jupiter's moons"],
  [1687, "Newton published the Principia"],
  [1781, "Herschel discovered Uranus"],
  [1838, "Bessel measured the first stellar parallax"],
  [1846, "Neptune was discovered"],
  [1879, "Edison demonstrated his light bulb"],
  [1903, "the Wright brothers first flew"],
  [1912, "the Titanic sank"],
  [1915, "Einstein completed general relativity"],
  [1929, "Hubble showed the universe is expanding"],
  [1957, "Sputnik 1 reached orbit"],
  [1961, "Yuri Gagarin became the first person in space"],
  [1969, "Apollo 11 landed on the Moon"],
  [1977, "Voyager 1 launched"],
  [1990, "the Hubble Space Telescope launched"],
  [1995, "the first planet around a Sun-like star was found"],
  [2001, "Wikipedia went online"],
  [2012, "Curiosity landed on Mars"],
  [2015, "LIGO first heard gravitational waves"],
  [2019, "we saw the first image of a black hole"],
  [2021, "the James Webb Space Telescope launched"],
];

const PLANET_ORBITS = [
  ["Mercury", 0.387],
  ["Venus", 0.723],
  ["Earth", 1],
  ["Mars", 1.524],
  ["Jupiter", 5.203],
  ["Saturn", 9.537],
];

const fmtYear = (y) => (y > 0 ? `${y} CE` : `${(1 - y).toLocaleString()} BCE`);
const plural = (n, w) => `${n.toLocaleString()} ${w}${n === 1 ? "" : "s"}`;

function lightNote(star) {
  const ly = star.dist * LY_PER_PC;
  if (!(ly >= 1)) return null;
  const now = new Date().getFullYear();
  const year = Math.round(now - ly);
  let prev = null;
  let next = null;
  for (const e of HISTORY) {
    if (e[0] <= year) prev = e;
    else if (!next) next = e;
  }
  if (!prev) {
    return { title: "Old light", text: `This light set out around ${fmtYear(year)} — before there was anyone on Earth to see it.` };
  }
  // anchor to whichever event is closer; round long gaps so they read naturally
  const before = next && next[0] - year < year - prev[0];
  const raw = before ? next[0] - year : year - prev[0];
  const gap = raw >= 1000 ? Math.round(raw / 100) * 100 : raw >= 100 ? Math.round(raw / 10) * 10 : raw;
  const approx = gap !== raw ? "about " : "";
  const when =
    raw === 0 ? `the very year ${prev[1]}` : `${approx}${plural(gap, "year")} ${before ? "before" : "after"} ${(before ? next : prev)[1]}`;
  return { title: "Old light", text: `The light reaching your eye tonight left ${star.name} in ${fmtYear(year)}, ${when}.` };
}

function swapNote(star) {
  if (!(star.lum > 0)) return null;
  const hz = habitableZone(star.lum);
  const L = star.lum;
  const bright = L >= 1 ? `${sig(L, 2)}× more` : `${sig(1 / L, 2)}× less`;
  let verdict;
  if (1 < hz.inner) verdict = `Earth would be scorched: its comfortable zone starts at ${sig(hz.inner, 2)} AU.`;
  else if (1 > hz.outer) verdict = `Earth would freeze: you'd need to huddle ${sig(hz.inner, 2)}–${sig(hz.outer, 2)} AU away.`;
  else verdict = "Earth would stay comfortably habitable.";
  return { title: "Swap the Sun", text: `Put ${star.name} where the Sun is and Earth gets ${bright} light. ${verdict}` };
}

function sizeNote(star) {
  const R = star.radius;
  if (!(R > 0)) return null;
  const rAU = R * AU_PER_SOLAR_RADIUS;
  if (R < 0.02) return { title: "Tiny but fierce", text: `At ${sig(R * 109, 2)} Earth-widths across, ${star.name} is about the size of a planet.` };
  const swallowed = PLANET_ORBITS.filter(([, a]) => a < rAU);
  if (swallowed.length) {
    const last = swallowed.at(-1)[0];
    return {
      title: "Room to spare",
      text: `${star.name} is ${sig(R, 3)} Suns wide. Dropped into our Solar System, its surface would reach past ${last}'s orbit.`,
    };
  }
  if (R >= 3) return { title: "Big", text: `${star.name} is ${sig(R, 3)} times the Sun's width — ${plural(Math.round(R ** 3), "Sun")} would fit inside.` };
  return null;
}

function travelNote(star) {
  if (!(star.dist > 0)) return null;
  const km = star.dist * 3.0857e13;
  const years = km / 17 / 3.156e7; // Voyager 1 ≈ 17 km/s
  const y = years > 1e6 ? `${sig(years / 1e6, 2)} million` : sig(years, 2);
  return { title: "Getting there", text: `At Voyager 1's 17 km/s, the trip would take about ${y} years.` };
}

function eyeNote(star) {
  if (star.isSun || !Number.isFinite(star.mag)) return null;
  if (star.mag <= 1) return { title: "Look up", text: `One of the brightest points in Earth's sky — easy to spot even from a city.` };
  if (star.mag <= 6) return { title: "Look up", text: `Visible to the naked eye from a dark site (V ${star.mag.toFixed(1)}).` };
  if (star.mag <= 9) return { title: "Bring binoculars", text: `Too faint for the eye alone (V ${star.mag.toFixed(1)}), but binoculars will find it.` };
  return { title: "Telescope only", text: `At V ${star.mag.toFixed(1)} you'll need a telescope — it's ${sig(10 ** (0.4 * (star.mag - 6)), 2)}× fainter than the faintest naked-eye star.` };
}

const SUN_NOTES = [
  { title: "Old light", text: "Sunlight is 8 minutes 20 seconds old when it lands on your skin — but it spent tens of thousands of years escaping the Sun's core first." },
  { title: "You are here", text: "Every distance in this atlas is measured from this star. It's a perfectly ordinary G dwarf, which is exactly what makes it the yardstick." },
  { title: "Getting around", text: "The Sun carries us around the Milky Way at about 230 km/s; one lap takes roughly 230 million years." },
];

/** Up to three notes, most striking first. */
export function fieldNotes(star) {
  if (!star) return [];
  if (star.isSun) return SUN_NOTES;
  const notes = [lightNote(star)];
  const size = sizeNote(star);
  notes.push(size && star.radius >= 3 ? size : swapNote(star) ?? size);
  notes.push(star.mag > 6 ? eyeNote(star) : travelNote(star));
  return notes.filter(Boolean).slice(0, 3);
}
