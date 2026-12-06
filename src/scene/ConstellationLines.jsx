import { useEffect, useMemo } from "react";
import * as THREE from "three";
import { useStore } from "../state/store";
import { makeLineMaterial } from "./shared";
import figures from "../data/constellationLines.json";

/** Constellation stick figures (HIP pairs), anchored to real star positions. */
export default function ConstellationLines() {
  const catalog = useStore((s) => s.catalog);
  const visible = useStore((s) => s.overlays.constellations);
  const selected = useStore((s) => s.selected);

  const geometry = useMemo(() => {
    const upperToIndex = new Map(catalog.consList.map((abbr, i) => [abbr.toUpperCase(), i]));
    const pos = [];
    const group = [];
    for (const [key, pairs] of Object.entries(figures)) {
      const g = upperToIndex.get(key) ?? 254;
      for (const [a, b] of pairs) {
        const ia = catalog.hipIndex.get(a);
        const ib = catalog.hipIndex.get(b);
        if (ia == null || ib == null) continue;
        pos.push(catalog.x[ia], catalog.y[ia], catalog.z[ia], catalog.x[ib], catalog.y[ib], catalog.z[ib]);
        group.push(g, g);
      }
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
    geo.setAttribute("aGroup", new THREE.Float32BufferAttribute(group, 1));
    geo.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 1e6);
    return geo;
  }, [catalog]);
  useEffect(() => () => geometry.dispose(), [geometry]);

  // All figures read naturally only from Earth; in 3D they'd be a radial tangle.
  // So: every figure in Sky view (if enabled), and the selected star's figure in both views.
  const material = useMemo(() => makeLineMaterial({ color: "#b9a6e8", opacity: 0.22, activeOpacity: 0.7, inactiveSkyOnly: true }), []);
  useEffect(() => () => material.dispose(), [material]);

  useEffect(() => {
    material.uniforms.uActive.value = selected == null || catalog.con[selected] === 255 ? -1 : catalog.con[selected];
    material.uniforms.uShowInactive.value = visible ? 1 : 0;
  }, [selected, catalog, material, visible]);

  return <lineSegments geometry={geometry} material={material} frustumCulled={false} renderOrder={3} />;
}
