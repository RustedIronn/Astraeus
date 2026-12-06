import { useEffect } from "react";
import { useThree } from "@react-three/fiber";
import { useStore } from "../state/store";
import { pickStar } from "./pick";

/** Click-to-select (ignores drags) and hover detection on the galaxy/sky canvas. */
export default function Interaction() {
  const gl = useThree((s) => s.gl);
  const camera = useThree((s) => s.camera);

  useEffect(() => {
    const el = gl.domElement;
    let down = null;
    let lastMove = 0;
    let raf = 0;

    const locate = (e) => {
      const r = el.getBoundingClientRect();
      return { x: e.clientX - r.left, y: e.clientY - r.top, w: r.width, h: r.height };
    };
    const onDown = (e) => {
      down = { x: e.clientX, y: e.clientY, t: performance.now() };
    };
    const onUp = (e) => {
      if (!down) return;
      const moved = Math.hypot(e.clientX - down.x, e.clientY - down.y);
      const quick = performance.now() - down.t < 600;
      down = null;
      if (moved > 5 || !quick) return; // it was a drag, not a click
      const { catalog, select } = useStore.getState();
      const p = locate(e);
      const hit = pickStar(catalog, camera, p.w, p.h, p.x, p.y, e.pointerType === "touch" ? 22 : 12);
      if (hit != null) select(hit);
    };
    const onMove = (e) => {
      if (down || e.pointerType === "touch") return;
      const now = performance.now();
      if (now - lastMove < 50) return;
      lastMove = now;
      cancelAnimationFrame(raf);
      raf = requestAnimationFrame(() => {
        const { catalog, hover } = useStore.getState();
        const p = locate(e);
        const hit = pickStar(catalog, camera, p.w, p.h, p.x, p.y, 10);
        hover(hit);
        el.style.cursor = hit != null ? "pointer" : "";
      });
    };
    const onLeave = () => useStore.getState().hover(null);

    el.addEventListener("pointerdown", onDown);
    el.addEventListener("pointerup", onUp);
    el.addEventListener("pointermove", onMove);
    el.addEventListener("pointerleave", onLeave);
    return () => {
      cancelAnimationFrame(raf);
      el.removeEventListener("pointerdown", onDown);
      el.removeEventListener("pointerup", onUp);
      el.removeEventListener("pointermove", onMove);
      el.removeEventListener("pointerleave", onLeave);
      el.style.cursor = "";
    };
  }, [gl, camera]);

  return null;
}
