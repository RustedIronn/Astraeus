import { useEffect, useMemo, useRef } from "react";
import { useFrame, useThree } from "@react-three/fiber";
import { Billboard, Html } from "@react-three/drei";
import * as THREE from "three";
import { useStore } from "../state/store";
import { buildSystemModel } from "../data/systemModel";
import { AU_PER_EARTH_RADIUS, niceStep, orbitPosition } from "../data/astro";

const STAR_VERT = /* glsl */ `
  varying vec3 vN;
  varying vec3 vV;
  void main() {
    vec4 mv = modelViewMatrix * vec4(position, 1.0);
    vN = normalize(normalMatrix * normal);
    vV = normalize(-mv.xyz);
    gl_Position = projectionMatrix * mv;
  }
`;
const STAR_FRAG = /* glsl */ `
  uniform vec3 uColor;
  varying vec3 vN;
  varying vec3 vV;
  void main() {
    float mu = clamp(dot(vN, vV), 0.0, 1.0);
    // quadratic limb darkening, solar-like coefficients
    float I = 1.0 - 0.47 * (1.0 - mu) - 0.23 * pow(1.0 - mu, 2.0);
    vec3 c = mix(uColor, vec3(1.0), 0.35) * I * 1.25;
    gl_FragColor = vec4(c, 1.0);
  }
`;
const GLOW_FRAG = /* glsl */ `
  uniform vec3 uColor;
  varying vec2 vUv;
  void main() {
    float d = length(vUv - 0.5) * 2.0;
    float a = exp(-d * 4.2) * (1.0 - smoothstep(0.85, 1.0, d));
    gl_FragColor = vec4(uColor * a, a);
  }
`;
const GLOW_VERT = /* glsl */ `
  varying vec2 vUv;
  void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }
`;

function ellipsePoints(a, e, n = 192) {
  const b = a * Math.sqrt(1 - e * e);
  const pts = [];
  for (let i = 0; i <= n; i++) {
    const E = (i / n) * Math.PI * 2;
    pts.push(new THREE.Vector3(a * (Math.cos(E) - e), b * Math.sin(E), 0));
  }
  return pts;
}

function Hairline({ points, color = "#f1e9f2", opacity = 0.18 }) {
  const geo = useMemo(() => new THREE.BufferGeometry().setFromPoints(points), [points]);
  useEffect(() => () => geo.dispose(), [geo]);
  return (
    <line geometry={geo}>
      <lineBasicMaterial color={color} transparent opacity={opacity} depthWrite={false} />
    </line>
  );
}

function Planet({ p, scale, extent, active, onPick }) {
  const ref = useRef();
  const r =
    scale === "true"
      ? (p.radiusE ?? 1) * AU_PER_EARTH_RADIUS
      : THREE.MathUtils.clamp(extent * 0.0052 * (p.radiusE ?? 1) ** 0.42, extent * 0.0035, extent * 0.022);
  useFrame(() => {
    const t = useStore.getState().systemTime ?? 0;
    const [x, y] = orbitPosition(p.a, p.e, p.period, t, p.phase0);
    ref.current?.position.set(x, y, 0);
  });
  return (
    <group ref={ref}>
      <mesh onClick={(e) => (e.stopPropagation(), onPick(p.name))}>
        <sphereGeometry args={[r, 32, 24]} />
        <meshStandardMaterial color={p.color} roughness={0.9} metalness={0} />
      </mesh>
      <Html center={false} style={{ pointerEvents: "none" }} zIndexRange={[5, 0]}>
        <span className={`scene-label planet ${active ? "selected" : ""}`}>{p.name.replace(/^.*\s(?=\S+$)/, "")}</span>
      </Html>
    </group>
  );
}

/** A star and its known planets, in AU. Orbits lie in the XY plane, z up. */
export default function SystemScene() {
  const catalog = useStore((s) => s.catalog);
  const exo = useStore((s) => s.exo);
  const selected = useStore((s) => s.selected);
  const scale = useStore((s) => s.systemScale);
  const activePlanet = useStore((s) => s.systemPlanet);
  const setSystem = useStore((s) => s.setSystem);
  const camera = useThree((s) => s.camera);
  const controls = useThree((s) => s.controls);

  const model = useMemo(() => buildSystemModel(catalog.star(selected), exo), [catalog, selected, exo]);
  const extent = model?.extent ?? 1;

  // frame the system once per star
  useEffect(() => {
    if (!controls || !model) return;
    camera.near = extent * 1e-6;
    camera.far = extent * 2000;
    camera.fov = 45;
    camera.updateProjectionMatrix();
    camera.position.set(0, -extent * 1.75, extent * 0.95);
    controls.target.set(0, 0, 0);
    controls.minDistance = extent * 1e-5;
    controls.maxDistance = extent * 40;
    controls.enableZoom = true;
    controls.enablePan = true;
    controls.rotateSpeed = 0.55;
    controls.enabled = true;
    controls.update();
    useStore.setState({ systemTime: 0 });
  }, [controls, camera, model, extent]);

  useFrame((_, dt) => {
    const { systemSpeed, systemTime = 0 } = useStore.getState();
    if (systemSpeed) useStore.setState({ systemTime: systemTime + Math.min(dt, 0.1) * systemSpeed });
  });

  const starColor = useMemo(() => new THREE.Color(...(model?.star.rgb ?? [1, 1, 1])), [model]);

  const rings = useMemo(() => {
    const step = niceStep(extent / 3.5);
    const out = [];
    for (let r = step; r <= extent * 1.15; r += step) out.push(r);
    return out;
  }, [extent]);

  const starMat = useMemo(
    () => new THREE.ShaderMaterial({ vertexShader: STAR_VERT, fragmentShader: STAR_FRAG, uniforms: { uColor: { value: starColor } } }),
    [starColor]
  );
  const glowMat = useMemo(
    () =>
      new THREE.ShaderMaterial({
        vertexShader: GLOW_VERT,
        fragmentShader: GLOW_FRAG,
        uniforms: { uColor: { value: starColor } },
        transparent: true,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
      }),
    [starColor]
  );
  useEffect(() => () => (starMat.dispose(), glowMat.dispose()), [starMat, glowMat]);

  if (!model) return null;
  const starR =
    scale === "true"
      ? model.star.radiusAU
      : Math.min(
          Math.max(model.star.radiusAU, extent * 0.012),
          Math.min(extent * 0.045, ...model.planets.filter((p) => p.drawable).map((p) => p.a * (1 - p.e) * 0.45))
        );
  const pick = (name) => setSystem({ systemPlanet: name === activePlanet ? null : name });

  return (
    <group>
      <ambientLight intensity={0.05} />
      <pointLight position={[0, 0, 0]} intensity={3} decay={0} color={starColor} />

      {/* the star */}
      <mesh material={starMat}>
        <sphereGeometry args={[starR, 64, 48]} />
      </mesh>
      <Billboard>
        <mesh material={glowMat}>
          <planeGeometry args={[starR * 9, starR * 9]} />
        </mesh>
      </Billboard>

      {/* AU reference rings */}
      {rings.map((r) => (
        <group key={r}>
          <Hairline points={ellipsePoints(r, 0, 160)} opacity={0.06} />
          <Html position={[0, -r, 0]} style={{ pointerEvents: "none" }} zIndexRange={[4, 0]}>
            <span className="scene-label grid">{`${+r.toPrecision(3)} AU`}</span>
          </Html>
        </group>
      ))}

      {/* habitable zone */}
      {model.hz && (
        <group>
          <mesh>
            <ringGeometry args={[model.hz.inner, model.hz.outer, 160]} />
            <meshBasicMaterial color="#7ec4a8" transparent opacity={0.07} side={THREE.DoubleSide} depthWrite={false} />
          </mesh>
          <Hairline points={ellipsePoints(model.hz.inner, 0)} color="#7ec4a8" opacity={0.3} />
          <Hairline points={ellipsePoints(model.hz.outer, 0)} color="#7ec4a8" opacity={0.3} />
        </group>
      )}

      {/* planets */}
      {model.planets
        .filter((p) => p.drawable)
        .map((p) => (
          <group key={p.name}>
            <Hairline
              points={ellipsePoints(p.a, p.e)}
              color={p.name === activePlanet ? "#f2a98c" : "#f1e9f2"}
              opacity={p.name === activePlanet ? 0.75 : 0.22}
            />
            <Planet p={p} scale={scale} extent={extent} active={p.name === activePlanet} onPick={pick} />
          </group>
        ))}
    </group>
  );
}
