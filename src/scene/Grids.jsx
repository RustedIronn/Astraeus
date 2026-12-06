import { useEffect, useMemo } from "react";
import { useStore } from "../state/store";
import { makeLineMaterial } from "./shared";
import { equatorialGeometry, galacticGeometry } from "./gridData";

export default function Grids() {
  const overlays = useStore((s) => s.overlays);
  const eq = useMemo(equatorialGeometry, []);
  const gal = useMemo(galacticGeometry, []);
  const mats = useMemo(
    () => ({
      eq: makeLineMaterial({ blend: false, opacity: 0.07, activeOpacity: 0.22, activeColor: "#f1e9f2" }),
      plane: makeLineMaterial({ blend: false, visibility: "galaxy", opacity: 0.08, activeOpacity: 0.35 }),
      gsky: makeLineMaterial({ blend: false, visibility: "sky", color: "#f2a98c", opacity: 0.12, activeOpacity: 0.3 }),
    }),
    []
  );
  useEffect(() => {
    for (const m of Object.values(mats)) m.uniforms.uActive.value = 1;
    return () => {
      for (const m of Object.values(mats)) m.dispose();
      eq.dispose();
      gal.plane.dispose();
      gal.sky.dispose();
    };
  }, [mats, eq, gal]);

  return (
    <>
      <lineSegments geometry={eq} material={mats.eq} visible={overlays.equatorial} frustumCulled={false} />
      <lineSegments geometry={gal.plane} material={mats.plane} visible={overlays.galactic} frustumCulled={false} />
      <lineSegments geometry={gal.sky} material={mats.gsky} visible={overlays.galactic} frustumCulled={false} />
    </>
  );
}
