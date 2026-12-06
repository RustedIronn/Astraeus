import { useEffect, useRef } from "react";
import { useFrame, useThree } from "@react-three/fiber";
import * as THREE from "three";
import { useStore } from "../state/store";
import { raDecFromXYZ, niceStep, formatDistance } from "../data/astro";
import { sceneUniforms, autoMagRef } from "./shared";
import { overviewCamera, NGP as NGP_ARR } from "./milkyWayModel";

const GALAXY_FOV = 55;
const SKY_EYE = 0.01; // camera offset from the Sun in Sky view (orbit-around-a-point trick)
// Galaxy view keeps the galactic plane horizontal (north galactic pole up); Sky view uses
// celestial north; System view has its own z-up frame.
const NGP = new THREE.Vector3(...NGP_ARR);
const CELESTIAL_N = new THREE.Vector3(0, 0, 1);
const Y = new THREE.Vector3(0, 1, 0);
const _up = new THREE.Vector3();

/** Changes camera.up and re-derives OrbitControls' cached frame (it is computed once, at construction). */
function setUp(camera, controls, up) {
  if (camera.up.distanceToSquared(up) < 1e-10) return;
  camera.up.copy(up);
  controls._quat?.setFromUnitVectors(up, Y);
  controls._quatInverse?.copy(controls._quat).invert();
}

/** Offset vector (camera − target) re-aimed to a given elevation above the galactic plane. */
function tiltedOffset(offset, deg) {
  const len = offset.length();
  const h = offset.clone().sub(NGP.clone().multiplyScalar(offset.dot(NGP)));
  if (h.lengthSq() < 1e-6) h.set(1, 0, 0).sub(NGP.clone().multiplyScalar(NGP.x));
  h.normalize();
  const t = (THREE.MathUtils.clamp(deg, 2, 89.5) * Math.PI) / 180;
  return h.multiplyScalar(Math.cos(t) * len).add(NGP.clone().multiplyScalar(Math.sin(t) * len));
}

const easeInOut = (t) => (t < 0.5 ? 4 * t * t * t : 1 - (-2 * t + 2) ** 3 / 2);

/**
 * Owns the camera in Galaxy + Sky views: fly-to, view transitions, control limits,
 * exposure, and telemetry for the instrument bar. (System view frames itself.)
 */
export default function CameraRig() {
  const camera = useThree((s) => s.camera);
  const controls = useThree((s) => s.controls);
  const gl = useThree((s) => s.gl);
  const size = useThree((s) => s.size);
  const view = useStore((s) => s.view);
  const flyNonce = useStore((s) => s.flyNonce);
  const tiltRequest = useStore((s) => s.tiltRequest);
  const tween = useRef(null);
  const lastNonce = useRef(flyNonce);
  const lastView = useRef(view);
  const lastTelemetry = useRef(0);
  const firstFrame = useRef(true);
  const lastInput = useRef(performance.now());

  // any interaction resets the idle clock
  useEffect(() => {
    const poke = () => (lastInput.current = performance.now());
    const evs = ["pointerdown", "wheel", "keydown", "touchstart"];
    evs.forEach((e) => window.addEventListener(e, poke, { passive: true }));
    return () => evs.forEach((e) => window.removeEventListener(e, poke));
  }, []);

  // Plan a camera move whenever a fly is requested (selection or view change).
  useEffect(() => {
    if (!controls || flyNonce === lastNonce.current) return;
    lastNonce.current = flyNonce;
    const prevView = lastView.current;
    lastView.current = view;
    if (view === "system") return;

    const { catalog, selected, flyPreset } = useStore.getState();
    const star = selected != null ? catalog.star(selected) : null;
    const fromPos = camera.position.clone();
    const fromTarget = controls.target.clone();
    const lookDir = fromTarget.clone().sub(fromPos);
    if (lookDir.lengthSq() < 1e-12) lookDir.set(1, 0, 0);
    lookDir.normalize();

    if (view === "galaxy" && flyPreset === "home") {
      // back to the solar neighbourhood, settling into a horizontal view along the plane
      const toPos = fromPos.lengthSq() > 1 ? tiltedOffset(fromPos.clone().normalize().multiplyScalar(60), 8) : new THREE.Vector3(-22, -32, 15);
      tween.current = { mode: "galaxy", fromPos, fromTarget, toPos, toTarget: new THREE.Vector3(), t0: performance.now(), dur: 3200 };
    } else if (view === "galaxy" && flyPreset === "milkyway") {
      const o = overviewCamera();
      tween.current = { mode: "galaxy", fromPos, fromTarget, toPos: new THREE.Vector3(...o.position), toTarget: new THREE.Vector3(...o.target), t0: performance.now(), dur: 3600 };
    } else if (view === "sky") {
      const toDir = star && !star.isSun ? new THREE.Vector3(star.x, star.y, star.z).normalize() : lookDir.clone();
      tween.current = { mode: "sky", fromPos, fromTarget, fromDir: lookDir, toDir, t0: performance.now(), dur: prevView === "sky" ? 1100 : 1900 };
    } else if (star) {
      const starPos = new THREE.Vector3(star.x, star.y, star.z);
      const offset = fromPos.clone().sub(starPos);
      if (offset.lengthSq() < 1e-8) offset.copy(lookDir).negate();
      const travel = fromPos.distanceTo(starPos);
      const stay = prevView === "galaxy" && travel < 40 ? THREE.MathUtils.clamp(travel, 2, 12) : 7;
      const toPos = starPos.clone().add(offset.normalize().multiplyScalar(stay));
      const dur = THREE.MathUtils.clamp(900 + 520 * Math.log10(1 + travel), 1000, 2800);
      tween.current = { mode: "galaxy", fromPos, fromTarget, toPos, toTarget: starPos, t0: performance.now(), dur };
    } else if (prevView !== "galaxy") {
      // leaving Sky/System with nothing selected: pull back from the Sun along the current gaze
      const toPos = lookDir.clone().multiplyScalar(-60);
      tween.current = { mode: "galaxy", fromPos, fromTarget, toPos, toTarget: new THREE.Vector3(), t0: performance.now(), dur: 1800 };
    }
  }, [flyNonce, view, controls, camera]);

  // Milky Way tilt: slider drags apply instantly, buttons glide.
  useEffect(() => {
    if (!controls || !tiltRequest) return;
    const offset = camera.position.clone().sub(controls.target);
    const next = controls.target.clone().add(tiltedOffset(offset, tiltRequest.deg));
    if (tiltRequest.smooth) {
      const t = controls.target.clone();
      tween.current = { mode: "galaxy", fromPos: camera.position.clone(), fromTarget: t, toPos: next, toTarget: t.clone(), t0: performance.now(), dur: 1100 };
    } else if (!tween.current) {
      camera.position.copy(next);
      controls.update();
    }
  }, [tiltRequest, controls, camera]);

  // Camera clip planes per view.
  useEffect(() => {
    if (view === "system") return;
    camera.near = view === "sky" ? 0.001 : 0.01;
    camera.far = 400000;
    if (view !== "sky") camera.fov = GALAXY_FOV;
    camera.updateProjectionMatrix();
  }, [view, camera]);

  // Sky view: the wheel changes field of view (you can't "zoom" from a fixed observer).
  useEffect(() => {
    if (view !== "sky") return;
    const el = gl.domElement;
    const onWheel = (e) => {
      e.preventDefault();
      camera.fov = THREE.MathUtils.clamp(camera.fov * Math.exp(e.deltaY * 0.0012), 6, 100);
      camera.updateProjectionMatrix();
    };
    el.addEventListener("wheel", onWheel, { passive: false });
    return () => el.removeEventListener("wheel", onWheel);
  }, [view, gl, camera]);

  useFrame((state, dt) => {
    if (!controls) return;
    const { view: v, limitingMag, colorMode, overlays } = useStore.getState();
    if (v === "system") {
      controls.autoRotate = false;
      setUp(camera, controls, CELESTIAL_N);
      return;
    }

    if (firstFrame.current) {
      firstFrame.current = false;
      camera.position.set(-22, -32, 15);
      controls.target.set(0, 0, 0);
    }

    // sky blend eases toward its target independent of camera tweens
    const skyTarget = v === "sky" ? 1 : 0;
    sceneUniforms.uSky.value += (skyTarget - sceneUniforms.uSky.value) * Math.min(1, dt * 2.6);
    if (Math.abs(skyTarget - sceneUniforms.uSky.value) < 1e-4) sceneUniforms.uSky.value = skyTarget;
    setUp(camera, controls, _up.copy(NGP).lerp(CELESTIAL_N, sceneUniforms.uSky.value).normalize());

    const tw = tween.current;
    if (tw) {
      const t = Math.min(1, (performance.now() - tw.t0) / tw.dur);
      const k = easeInOut(t);
      controls.enabled = false;
      controls.minDistance = 0;
      controls.maxDistance = Infinity;
      if (tw.mode === "sky") {
        const dir = tw.fromDir.clone().lerp(tw.toDir, k).normalize();
        const eye = dir.clone().multiplyScalar(-SKY_EYE);
        camera.position.lerpVectors(tw.fromPos, eye, k);
        controls.target.lerpVectors(tw.fromTarget, new THREE.Vector3(), k);
        if (t > 0.98) {
          camera.position.copy(eye);
          controls.target.set(0, 0, 0);
        }
      } else {
        // target moves linearly; camera distance to it interpolates logarithmically (feels like a zoom)
        const a = tw.fromPos.clone().sub(tw.fromTarget);
        const b = tw.toPos.clone().sub(tw.toTarget);
        const la = Math.max(a.length(), 1e-3);
        const lb = Math.max(b.length(), 1e-3);
        // big zooms happen in two phases so the camera never ploughs through the disk:
        // zooming in, slide over first then descend; zooming out, rise first then slide
        let kt = k;
        let kd = k;
        if (Math.max(la / lb, lb / la) > 20) {
          const ss = (e0, e1, x) => THREE.MathUtils.smoothstep(x, e0, e1);
          if (lb < la) [kt, kd] = [ss(0, 0.6, k), ss(0.35, 1, k)];
          else [kt, kd] = [ss(0.4, 1, k), ss(0, 0.65, k)];
        }
        controls.target.lerpVectors(tw.fromTarget, tw.toTarget, kt);
        const dir = a.divideScalar(la).lerp(b.divideScalar(lb), kd);
        if (dir.lengthSq() < 1e-6) dir.copy(b);
        const len = Math.exp(Math.log(la) + (Math.log(lb) - Math.log(la)) * kd);
        camera.position.copy(controls.target).add(dir.normalize().multiplyScalar(len));
      }
      if (t >= 1) {
        tween.current = null;
        controls.enabled = true;
      }
    } else {
      controls.enabled = true;
      if (v === "sky") {
        controls.minDistance = SKY_EYE * 0.5;
        controls.maxDistance = SKY_EYE * 2;
      } else {
        controls.minDistance = 0.05;
        controls.maxDistance = 70000;
      }
    }
    controls.enableZoom = v !== "sky";
    controls.enablePan = v !== "sky";
    controls.rotateSpeed = v === "sky" ? -0.32 : 0.55;

    // exposure + pixel ratio
    const camDist = camera.position.length();
    const want = limitingMag ?? autoMagRef(v, camDist);
    sceneUniforms.uMagRef.value += (want - sceneUniforms.uMagRef.value) * Math.min(1, dt * 4);
    sceneUniforms.uPixelRatio.value = state.gl.getPixelRatio();
    sceneUniforms.uTime.value = state.clock.elapsedTime;
    sceneUniforms.uTwinkle.value += ((overlays.twinkle ? 1 : 0) - sceneUniforms.uTwinkle.value) * Math.min(1, dt * 4);

    // left alone for a while in Galaxy view, the camera drifts slowly around its target
    const idle = performance.now() - lastInput.current > 25000 && !tween.current && v === "galaxy";
    if (idle !== controls.autoRotate) controls.autoRotate = idle;
    controls.autoRotateSpeed = 0.22;
    const sat = colorMode === "enhanced" ? 2.1 : 1; // the classic palette is already vivid
    sceneUniforms.uSaturation.value += (sat - sceneUniforms.uSaturation.value) * Math.min(1, dt * 5);

    // telemetry for the instrument bar (5 Hz)
    const now = performance.now();
    if (now - lastTelemetry.current > 200) {
      lastTelemetry.current = now;
      const look = controls.target.clone().sub(camera.position).normalize();
      const { ra, dec } = raDecFromXYZ(look.x, look.y, look.z);
      let scale;
      if (v === "sky") {
        const degPerPx = camera.fov / size.height;
        const deg = niceStep(110 * degPerPx);
        scale = { label: `${deg}°`, px: deg / degPerPx };
      } else {
        const d = camera.position.distanceTo(controls.target) || camDist;
        const pcPerPx = (2 * d * Math.tan((camera.fov * Math.PI) / 360)) / size.height;
        const len = niceStep(110 * pcPerPx);
        scale = { label: len >= 1000 ? `${len / 1000} kpc` : formatDistance(len).pc, px: len / pcPerPx };
      }
      const off = camera.position.clone().sub(controls.target).normalize();
      const elevation = (Math.asin(THREE.MathUtils.clamp(off.dot(NGP), -1, 1)) * 180) / Math.PI;
      useStore.getState().setTelemetry({ ra, dec, camDist, scale, elevation, fov: camera.fov, magRef: sceneUniforms.uMagRef.value });
    }
  }, -2);

  return null;
}
