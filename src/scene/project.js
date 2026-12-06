import * as THREE from "three";

const _pv = new THREE.Matrix4();

/** Returns the view-projection matrix elements for fast manual projection. */
export function viewProjection(camera) {
  _pv.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse);
  return _pv.elements;
}

/**
 * Projects a world point to CSS pixels. Writes [x, y] into out; returns false if
 * the point is behind the camera or outside the clip volume (with margin).
 */
export function projectPoint(e, x, y, z, width, height, out, margin = 0.05) {
  const w = e[3] * x + e[7] * y + e[11] * z + e[15];
  if (w <= 1e-6) return false;
  const nx = (e[0] * x + e[4] * y + e[8] * z + e[12]) / w;
  const ny = (e[1] * x + e[5] * y + e[9] * z + e[13]) / w;
  if (nx < -1 - margin || nx > 1 + margin || ny < -1 - margin || ny > 1 + margin) return false;
  out[0] = (nx * 0.5 + 0.5) * width;
  out[1] = (-ny * 0.5 + 0.5) * height;
  return true;
}
