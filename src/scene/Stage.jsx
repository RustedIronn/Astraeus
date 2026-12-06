import { Canvas } from "@react-three/fiber";
import { OrbitControls } from "@react-three/drei";
import * as THREE from "three";
import { useStore } from "../state/store";
import { CatalogStars, GaiaStars } from "./StarLayers";
import ConstellationLines from "./ConstellationLines";
import Grids from "./Grids";
import CameraRig from "./CameraRig";
import Interaction from "./Interaction";
import SceneLabels from "./SceneLabels";
import SystemScene from "./SystemScene";
import MilkyWay from "./MilkyWay";

THREE.Object3D.DEFAULT_UP.set(0, 0, 1); // celestial north is up

export default function Stage() {
  const view = useStore((s) => s.view);
  const gaia = useStore((s) => s.gaia);

  return (
    <Canvas
      dpr={[1, 2]}
      gl={{ antialias: true, alpha: false, powerPreference: "high-performance" }}
      camera={{ position: [-22, -32, 15], up: [0, 0, 1], fov: 55, near: 0.01, far: 80000 }}
      onCreated={({ gl }) => gl.setClearColor("#0b0819")}
      style={{ position: "absolute", inset: 0 }}
    >
      <OrbitControls makeDefault enableDamping dampingFactor={0.09} zoomSpeed={0.9} />
      <CameraRig />
      {view === "system" ? (
        <SystemScene />
      ) : (
        <>
          <MilkyWay />
          {gaia && <GaiaStars />}
          <CatalogStars />
          <ConstellationLines />
          <Grids />
          <Interaction />
          <SceneLabels />
        </>
      )}
    </Canvas>
  );
}
