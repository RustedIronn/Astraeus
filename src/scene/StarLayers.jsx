import { useEffect, useMemo } from "react";
import { useFrame } from "@react-three/fiber";
import * as THREE from "three";
import { useStore } from "../state/store";
import { makeStarMaterial } from "./shared";

function usePointsGeometry(positions, absmag, colors) {
  const geometry = useMemo(() => {
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.BufferAttribute(positions, 3));
    g.setAttribute("absmag", new THREE.BufferAttribute(absmag, 1));
    g.setAttribute("aColor", new THREE.BufferAttribute(colors, 3));
    g.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 1e6); // never frustum-cull the field
    return g;
  }, [positions, absmag, colors]);
  useEffect(() => () => geometry.dispose(), [geometry]);
  return geometry;
}

/** The HYG catalogue: every star is real, clickable, and drawn at its true brightness. */
export function CatalogStars() {
  const catalog = useStore((s) => s.catalog);
  const positions = useMemo(() => {
    const p = new Float32Array(catalog.count * 3);
    for (let i = 0; i < catalog.count; i++) {
      p[i * 3] = catalog.x[i];
      p[i * 3 + 1] = catalog.y[i];
      p[i * 3 + 2] = catalog.z[i];
    }
    return p;
  }, [catalog]);
  const colorMode = useStore((s) => s.colorMode);
  const geometry = usePointsGeometry(positions, catalog.absmag, catalog.colorsFor(colorMode));
  const material = useMemo(() => makeStarMaterial(), []);
  useEffect(() => () => material.dispose(), [material]);
  return <points geometry={geometry} material={material} frustumCulled={false} renderOrder={2} />;
}

const GAIA_ALPHA = 0.14;

/** Gaia DR3 sample: a dim, non-interactive backdrop that gives the field its depth. */
export function GaiaStars() {
  const gaia = useStore((s) => s.gaia);
  const visible = useStore((s) => s.overlays.gaia);
  const colorMode = useStore((s) => s.colorMode);
  const geometry = usePointsGeometry(gaia.positions, gaia.absmag, gaia.colorsFor(colorMode));
  // Boosted by 6 mag (the sample is mostly G 12–20) but capped in opacity: it reads as the
  // Milky Way's texture rather than as individual catalogue stars.
  const material = useMemo(() => makeStarMaterial({ magBoost: 5, sizeScale: 0.6, maxAlpha: GAIA_ALPHA }), []);
  useEffect(() => () => material.dispose(), [material]);
  // From far away the 4 kpc sample would pile into one white smear: hand over to the model.
  useFrame(({ camera }) => {
    const t = Math.min(Math.max((camera.position.length() - 2500) / 6000, 0), 1);
    material.uniforms.uMaxAlpha.value = GAIA_ALPHA * (1 - t * t * (3 - 2 * t));
  });
  return <points geometry={geometry} material={material} visible={visible} frustumCulled={false} renderOrder={1} />;
}
