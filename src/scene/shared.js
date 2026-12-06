import * as THREE from "three";

/** Radius (pc) of the celestial sphere that Sky view projects stars onto. */
export const SKY_RADIUS = 1000;

/**
 * Uniforms shared by every galaxy/sky material, so one update moves everything.
 *  uSky      0 = 3D galaxy, 1 = celestial sphere seen from the Sun
 *  uMagRef   magnitude drawn at reference size/opacity (the "exposure")
 *  uSaturation  colour saturation (natural = 1)
 */
export const sceneUniforms = {
  uSky: { value: 0 },
  uSkyRadius: { value: SKY_RADIUS },
  uMagRef: { value: 6.5 },
  uPixelRatio: { value: 1 },
  uSaturation: { value: 2.1 }, // 1 = natural blackbody colour, >1 = enhanced
  uTime: { value: 0 },
  uTwinkle: { value: 1 }, // 0 = off; full scintillation in Sky view, a softer shimmer in Galaxy view
};

/** Faint stars fade faster than their flux (I^FADE_POW) so the field breathes instead of crowding. */
const FADE_POW = 1.35;

/** GLSL: blends a true position onto the celestial sphere. */
const BLEND_GLSL = /* glsl */ `
  uniform float uSky;
  uniform float uSkyRadius;
  vec3 skyBlend(vec3 p) {
    float r = length(p);
    vec3 s = r > 1e-6 ? p / r * uSkyRadius : vec3(0.0);
    return mix(p, s, uSky);
  }
`;

const STAR_VERT = /* glsl */ `
  ${BLEND_GLSL}
  attribute float absmag;
  attribute vec3 aColor;
  uniform float uMagRef;
  uniform float uMagBoost;
  uniform float uPixelRatio;
  uniform float uSizeScale;
  uniform float uMaxAlpha;
  uniform float uSaturation;
  uniform float uTime;
  uniform float uTwinkle;
  varying vec3 vColor;
  varying float vAlpha;
  varying float vHot;

  void main() {
    float r = length(position);
    vec3 p = skyBlend(position);
    vec4 mv = modelViewMatrix * vec4(p, 1.0);
    gl_Position = projectionMatrix * mv;

    // Apparent magnitude from where the observer actually is.
    // Galaxy: the camera. Sky: the Sun (observer at the origin).
    float dCam = max(distance(position, cameraPosition), 1e-3);
    float d = mix(dCam, max(r, 1e-3), uSky);
    float m = absmag + 5.0 * (log(d) / 2.302585093 - 1.0) - uMagBoost;
    float I = pow(10.0, -0.4 * (m - uMagRef));

    float size = clamp(2.3 * pow(I, 0.33), 1.0, 44.0) * uSizeScale * uPixelRatio;
    vAlpha = clamp(pow(I, ${FADE_POW.toFixed(2)}), 0.0, 1.0) * uMaxAlpha;

    // Twinkle: real atmospheric scintillation in Sky view; a softer, artistic shimmer in Galaxy view.
    float seed = fract(sin(dot(position.xy + position.z, vec2(12.9898, 78.233))) * 43758.5453);
    float wave = sin(uTime * (2.2 + seed * 3.5) + seed * 61.0) * sin(uTime * (0.7 + seed * 1.3) + seed * 17.0);
    float amp = uTwinkle * mix(0.16, 0.26, uSky);
    vAlpha *= 1.0 + amp * wave;
    size *= 1.0 + amp * 0.5 * wave * clamp(log(I) / 2.302585093 / 2.0, 0.0, 1.0); // bright stars glint
    vHot = clamp(log(I) / 2.302585093 / 3.0, 0.0, 1.0); // brighter stars get whiter cores
    float luma = dot(aColor, vec3(0.2126, 0.7152, 0.0722));
    vColor = clamp(mix(vec3(luma), aColor, uSaturation), 0.0, 1.6);

    // The Sun is the observer in Sky view; hide it there.
    if ((uSky > 0.5 && r < 1e-4) || vAlpha < 0.03) { gl_PointSize = 0.0; gl_Position = vec4(2.0, 2.0, 2.0, 1.0); return; }
    gl_PointSize = size;
  }
`;

const STAR_FRAG = /* glsl */ `
  uniform float uSaturation;
  varying vec3 vColor;
  varying float vAlpha;
  varying float vHot;
  void main() {
    vec2 c = gl_PointCoord - 0.5;
    float d = length(c) * 2.0;
    if (d > 1.0) discard;
    float core = exp(-d * d * 6.0);
    float halo = exp(-d * 3.0) * 0.4 * (1.0 - d);
    vec3 col = mix(vColor, vec3(1.0, 0.98, 0.95), core * vHot * 0.6 / uSaturation);
    gl_FragColor = vec4(col * (core * 1.15 + halo), vAlpha);
  }
`;

export function makeStarMaterial({ magBoost = 0, sizeScale = 1, maxAlpha = 1 } = {}) {
  return new THREE.ShaderMaterial({
    vertexShader: STAR_VERT,
    fragmentShader: STAR_FRAG,
    uniforms: {
      ...sceneUniforms,
      uMagBoost: { value: magBoost },
      uSizeScale: { value: sizeScale },
      uMaxAlpha: { value: maxAlpha },
    },
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
  });
}

const LINE_VERT = /* glsl */ `
  ${BLEND_GLSL}
  attribute float aGroup;
  uniform float uActive;
  uniform float uBlend;   // 1 = follow sky blend (star-anchored lines), 0 = fixed geometry
  varying float vActive;
  void main() {
    vActive = abs(aGroup - uActive) < 0.5 ? 1.0 : 0.0;
    vec3 p = uBlend > 0.5 ? skyBlend(position) : position;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.0);
  }
`;

const LINE_FRAG = /* glsl */ `
  uniform vec3 uColor;
  uniform vec3 uActiveColor;
  uniform float uOpacity;
  uniform float uActiveOpacity;
  uniform float uVisibility; // 0 = galaxy only, 1 = sky only, 2 = both
  uniform float uInactiveSkyOnly; // 1 = non-highlighted lines only appear in Sky view
  uniform float uShowInactive;
  uniform float uSky;
  varying float vActive;
  void main() {
    float vis = uVisibility > 1.5 ? 1.0 : (uVisibility > 0.5 ? uSky : 1.0 - uSky);
    vec3 col = mix(uColor, uActiveColor, vActive);
    float inactive = uOpacity * uShowInactive * mix(1.0, uSky, uInactiveSkyOnly);
    float a = mix(inactive, uActiveOpacity, vActive) * vis;
    if (a < 0.002) discard;
    gl_FragColor = vec4(col, a);
  }
`;

/**
 * Hairline material used by constellation figures and coordinate grids.
 * visibility: "galaxy" | "sky" | "both"
 */
export function makeLineMaterial({
  color = "#f1e9f2",
  opacity = 0.12,
  activeColor = "#f2a98c",
  activeOpacity = 0.6,
  blend = true,
  visibility = "both",
  inactiveSkyOnly = false,
} = {}) {
  return new THREE.ShaderMaterial({
    vertexShader: LINE_VERT,
    fragmentShader: LINE_FRAG,
    uniforms: {
      uSky: sceneUniforms.uSky,
      uSkyRadius: sceneUniforms.uSkyRadius,
      uActive: { value: -1 },
      uBlend: { value: blend ? 1 : 0 },
      uColor: { value: new THREE.Color(color) },
      uActiveColor: { value: new THREE.Color(activeColor) },
      uOpacity: { value: opacity },
      uActiveOpacity: { value: activeOpacity },
      uVisibility: { value: { galaxy: 0, sky: 1, both: 2 }[visibility] },
      uInactiveSkyOnly: { value: inactiveSkyOnly ? 1 : 0 },
      uShowInactive: { value: 1 },
    },
    transparent: true,
    depthWrite: false,
    depthTest: false,
  });
}

/** CPU mirror of the shader's star brightness model (used for picking + labels). */
export function starScreenModel(absmag, px, py, pz, cam, sky, magRef, magBoost = 0) {
  const r = Math.hypot(px, py, pz);
  const dCam = Math.max(Math.hypot(px - cam.x, py - cam.y, pz - cam.z), 1e-3);
  const d = dCam + (Math.max(r, 1e-3) - dCam) * sky;
  const m = absmag + 5 * (Math.log10(d) - 1) - magBoost;
  const I = 10 ** (-0.4 * (m - magRef));
  const size = Math.min(Math.max(2.3 * I ** 0.33, 1.0), 44);
  return { I, size, alpha: Math.min(I ** FADE_POW, 1), m };
}

/** Blended position on CPU (matches skyBlend in GLSL). Writes into out[0..2]. */
export function blendPosition(x, y, z, sky, out) {
  const r = Math.hypot(x, y, z);
  const k = r > 1e-6 ? SKY_RADIUS / r : 0;
  out[0] = x + (x * k - x) * sky;
  out[1] = y + (y * k - y) * sky;
  out[2] = z + (z * k - z) * sky;
  return out;
}

/** Auto exposure: limiting magnitude grows as the camera leaves the Sun. */
export function autoMagRef(view, camDistFromSun) {
  if (view === "sky") return 6.5;
  // capped: beyond ~2 kpc the Milky Way model, not individual stars, carries the view
  // gentle slope: enough to keep the field alive far out, not so much that it clogs
  return 5.6 + 2.2 * Math.log10(Math.max(1, Math.min(camDistFromSun, 2000) / 10));
}
