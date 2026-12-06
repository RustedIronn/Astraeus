import { create } from "zustand";

export const DEFAULT_OVERLAYS = {
  constellations: true,
  labels: true,
  gaia: true,
  equatorial: false,
  galactic: false,
  milkyway: true,
  twinkle: true,
};

/**
 * Global app state. Heavy data (catalogue arrays) lives here but is never mutated.
 * Camera telemetry is written ~5×/s by the scene and read by the instrument bar.
 */
export const useStore = create((set, get) => ({
  // data
  catalog: null,
  gaia: null,
  exo: null,
  status: "loading", // loading | ready | error
  progress: 0,
  error: null,

  // view
  view: "galaxy", // galaxy | sky | system
  selected: null, // catalogue index
  hovered: null,
  flyNonce: 0, // bump to request a camera move to `selected`
  overlays: DEFAULT_OVERLAYS,
  limitingMag: null, // null = auto exposure
  colorMode: "spectral", // spectral (classic palette) | enhanced | natural
  flyPreset: null, // "milkyway" = overview of the whole galaxy
  drawer: null, // null | hr | stats | news
  railOpen: true,
  telemetry: { ra: NaN, dec: NaN, camDist: 0, scale: null, fov: 60 },

  // system view
  systemScale: "readable", // readable | true
  systemSpeed: 30, // days per second
  systemPlanet: null,
  systemTime: 0, // days since entering the system

  setData: (patch) => set(patch),

  select: (index, { fly = true } = {}) =>
    set((s) => ({
      selected: index,
      flyPreset: null,
      flyNonce: fly && index != null ? s.flyNonce + 1 : s.flyNonce,
      systemPlanet: null,
      view: s.view === "system" && index !== s.selected ? "galaxy" : s.view,
    })),
  hover: (index) => (get().hovered === index ? null : set({ hovered: index })),
  setView: (view) => {
    const s = get();
    if (view === "system" && s.selected == null) return;
    set({ view, systemPlanet: null, flyPreset: null, flyNonce: s.flyNonce + 1 });
  },
  toggleOverlay: (key) => set((s) => ({ overlays: { ...s.overlays, [key]: !s.overlays[key] } })),
  setLimitingMag: (limitingMag) => set({ limitingMag }),
  setColorMode: (colorMode) => set({ colorMode }),
  tiltRequest: null, // { deg, smooth, nonce } — Milky Way overview tilt (0 horizontal … 90 vertical)
  requestTilt: (deg, smooth = true) => set((s) => ({ tiltRequest: { deg, smooth, nonce: (s.tiltRequest?.nonce ?? 0) + 1 } })),
  flyHome: () => set((s) => ({ view: "galaxy", flyPreset: "home", flyNonce: s.flyNonce + 1 })),
  flyToMilkyWay: () => set((s) => ({ view: "galaxy", selected: null, flyPreset: "milkyway", flyNonce: s.flyNonce + 1 })),
  setDrawer: (drawer) => set((s) => ({ drawer: s.drawer === drawer ? null : drawer })),
  setRailOpen: (railOpen) => set({ railOpen }),
  setTelemetry: (telemetry) => set({ telemetry }),
  setSystem: (patch) => set(patch),
}));
