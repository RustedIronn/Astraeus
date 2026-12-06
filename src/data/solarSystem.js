// The Solar System in the same shape as an exoplanet-archive system.
// a: AU · period: days · radius: Earth radii · mass: Earth masses · teq: K (blackbody equilibrium)
export const SOLAR_SYSTEM = {
  host: "Sun",
  star: { teff: 5772, radius: 1, logLum: 0 },
  planets: [
    { name: "Mercury", a: 0.387, e: 0.2056, period: 87.97, radius: 0.383, mass: 0.0553, teq: 440, color: "#a39a8e" },
    { name: "Venus", a: 0.723, e: 0.0068, period: 224.7, radius: 0.949, mass: 0.815, teq: 230, color: "#d9c39a" },
    { name: "Earth", a: 1.0, e: 0.0167, period: 365.256, radius: 1, mass: 1, teq: 255, color: "#6f93c9" },
    { name: "Mars", a: 1.524, e: 0.0934, period: 686.98, radius: 0.532, mass: 0.107, teq: 210, color: "#c1734e" },
    { name: "Jupiter", a: 5.203, e: 0.0484, period: 4332.59, radius: 11.21, mass: 317.8, teq: 110, color: "#c9a97f" },
    { name: "Saturn", a: 9.537, e: 0.0539, period: 10759.22, radius: 9.45, mass: 95.2, teq: 81, color: "#d8c493" },
    { name: "Uranus", a: 19.19, e: 0.0473, period: 30688.5, radius: 4.01, mass: 14.5, teq: 58, color: "#9cc7cf" },
    { name: "Neptune", a: 30.07, e: 0.0086, period: 60182, radius: 3.88, mass: 17.1, teq: 47, color: "#5f7fc4" },
  ].map((p) => ({ ...p, method: "—", year: null })),
};
