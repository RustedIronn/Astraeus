import { useEffect, useMemo } from "react";
import { useFrame } from "@react-three/fiber";
import * as THREE from "three";
import { useStore } from "../state/store";
import { sceneUniforms } from "./shared";
import { buildMilkyWay, NGP, R0 } from "./milkyWayModel";
import { xyzFromGalactic } from "../data/astro";

const GC = new THREE.Vector3(...xyzFromGalactic(0, 0)).multiplyScalar(R0);
const POLE = new THREE.Vector3(...NGP);
const _v = new THREE.Vector3();

const MODE = { glow: 0, sparks: 1, dust: 2 };

const VERT = /* glsl */ `
  uniform float uMode;      // 0 glow (world-sized), 1 sparks (pixel-sized), 2 dust (world-sized)
  uniform float uSky;
  uniform float uSkyRadius;
  uniform float uFade;
  uniform float uProjScale; // px per world unit at distance 1
  uniform float uPixelRatio;
  uniform float uSaturation;
  uniform float uTime;
  uniform float uTwinkle;
  uniform float uGain;      // exposure: lower when the disk is seen edge-on (long sightlines)
  attribute float aSize;
  attribute float aAlpha;
  attribute vec3 aColor;
  varying vec3 vColor;
  varying float vAlpha;

  void main() {
    float r = length(position);
    vec3 p = mix(position, position / max(r, 1e-6) * uSkyRadius, uSky);
    vec4 mv = modelViewMatrix * vec4(p, 1.0);
    gl_Position = projectionMatrix * mv;

    float px;
    if (uMode > 0.5 && uMode < 1.5) {
      px = aSize * mix(1.0, 0.85, uSky);
    } else {
      float worldPx = aSize * uProjScale / max(-mv.z, 1e-3);
      px = mix(worldPx, uMode > 1.5 ? 3.4 : 3.0, uSky); // Sky view: a fine haze, the Milky Way band
    }
    gl_PointSize = clamp(px, 0.0, 140.0) * uPixelRatio;

    float l = dot(aColor, vec3(0.2126, 0.7152, 0.0722));
    vColor = max(mix(vec3(l), aColor, 0.55 + 0.45 * uSaturation), 0.0);

    // fades in when far from home (Galaxy view); always present but subtle in Sky view
    float a = aAlpha * mix(uFade * (uMode > 1.5 ? 1.0 : uGain), 0.75, uSky);
    // haze right next to the camera would balloon into fog: fade it out up close
    if (uMode < 0.5 || uMode > 1.5) {
      a *= mix(clamp((-mv.z - 400.0) / 1800.0, 0.0, 1.0), 1.0, uSky);
      a *= min(1.0, 48.0 / max(px, 1.0)); // big sprites spread their light thinner
    }
    if (uMode > 0.5 && uMode < 1.5) {
      float seed = fract(sin(dot(position.xy, vec2(12.9898, 78.233))) * 43758.5453);
      a *= 1.0 + 0.45 * uTwinkle * sin(uTime * (1.3 + seed * 2.8) + seed * 40.0);
      a *= mix(1.0, 0.45, uSky);
    }
    vAlpha = px < 1.0 ? a * px : a;
    if (vAlpha < 0.002) { gl_PointSize = 0.0; gl_Position = vec4(2.0, 2.0, 2.0, 1.0); }
  }
`;

const FRAG = /* glsl */ `
  uniform float uMode;
  varying vec3 vColor;
  varying float vAlpha;
  void main() {
    vec2 c = gl_PointCoord - 0.5;
    float d2 = dot(c, c) * 4.0;
    if (d2 > 1.0) discard;
    float falloff = uMode > 0.5 && uMode < 1.5 ? exp(-d2 * 5.0) : exp(-d2 * 3.2) * (1.0 - d2);
    gl_FragColor = vec4(vColor, falloff * vAlpha);
  }
`;

function makeMaterial(mode) {
  const m = new THREE.ShaderMaterial({
    vertexShader: VERT,
    fragmentShader: FRAG,
    uniforms: {
      uMode: { value: MODE[mode] },
      uSky: sceneUniforms.uSky,
      uSkyRadius: sceneUniforms.uSkyRadius,
      uPixelRatio: sceneUniforms.uPixelRatio,
      uSaturation: sceneUniforms.uSaturation,
      uTime: sceneUniforms.uTime,
      uTwinkle: sceneUniforms.uTwinkle,
      uFade: { value: 0 },
      uGain: { value: 1 },
      uProjScale: { value: 500 },
    },
    transparent: true,
    depthWrite: false,
    depthTest: false,
  });
  if (mode === "dust") {
    // darken whatever is behind: dst × (1 − α)
    m.blending = THREE.CustomBlending;
    m.blendEquation = THREE.AddEquation;
    m.blendSrc = THREE.ZeroFactor;
    m.blendDst = THREE.OneMinusSrcAlphaFactor;
  } else {
    m.blending = THREE.AdditiveBlending;
  }
  return m;
}

function usePass(data, mode) {
  const geometry = useMemo(() => {
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.BufferAttribute(data.position, 3));
    g.setAttribute("aColor", new THREE.BufferAttribute(data.color, 3));
    g.setAttribute("aSize", new THREE.BufferAttribute(data.size, 1));
    g.setAttribute("aAlpha", new THREE.BufferAttribute(data.alpha, 1));
    g.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 1e7);
    return g;
  }, [data]);
  const material = useMemo(() => makeMaterial(mode), [mode]);
  useEffect(() => () => (geometry.dispose(), material.dispose()), [geometry, material]);
  return { geometry, material };
}

/**
 * Schematic Milky Way in three passes: haze, dust, pinpoint stars. Fades in once the
 * camera is a few kiloparsecs from the Sun — beyond what catalogues can show — and
 * forms the Milky Way band in Sky view.
 */
export default function MilkyWay() {
  const visible = useStore((s) => s.overlays.milkyway);
  const model = useMemo(() => buildMilkyWay(), []);
  const glow = usePass(model.glow, "glow");
  const dust = usePass(model.dust, "dust");
  const sparks = usePass(model.sparks, "sparks");

  useFrame(({ camera, size }) => {
    const d = camera.position.length();
    const t = THREE.MathUtils.clamp((d - 2500) / 7500, 0, 1);
    const fade = t * t * (3 - 2 * t);
    const proj = size.height / (2 * Math.tan((camera.fov * Math.PI) / 360));
    const sinEl = Math.abs(_v.copy(camera.position).sub(GC).normalize().dot(POLE));
    const gain = 0.42 + 0.58 * Math.sqrt(sinEl);
    for (const p of [glow, dust, sparks]) {
      p.material.uniforms.uFade.value = fade;
      p.material.uniforms.uProjScale.value = proj;
      p.material.uniforms.uGain.value = gain;
    }
  });

  return (
    <group visible={visible}>
      <points geometry={glow.geometry} material={glow.material} frustumCulled={false} renderOrder={-3} />
      <points geometry={dust.geometry} material={dust.material} frustumCulled={false} renderOrder={-2} />
      <points geometry={sparks.geometry} material={sparks.material} frustumCulled={false} renderOrder={-1} />
    </group>
  );
}
