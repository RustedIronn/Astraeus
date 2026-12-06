import { sceneUniforms, starScreenModel, blendPosition } from "./shared";
import { viewProjection, projectPoint } from "./project";

const _p = [0, 0, 0];
const _s = [0, 0];

/** Finds the visible catalogue star nearest to a screen point (CSS px), or null. */
export function pickStar(catalog, camera, width, height, px, py, radius = 12) {
  const e = viewProjection(camera);
  const sky = sceneUniforms.uSky.value;
  const magRef = sceneUniforms.uMagRef.value;
  const cam = camera.position;
  let best = null;
  let bestScore = Infinity;
  const { x, y, z, absmag, dist } = catalog;
  for (let i = 0; i < catalog.count; i++) {
    blendPosition(x[i], y[i], z[i], sky, _p);
    if (!projectPoint(e, _p[0], _p[1], _p[2], width, height, _s, 0)) continue;
    const dx = _s[0] - px;
    const dy = _s[1] - py;
    if (Math.abs(dx) > radius + 17 || Math.abs(dy) > radius + 17) continue;
    if (sky > 0.5 && dist[i] === 0) continue; // the Sun, seen from itself
    const { alpha, size } = starScreenModel(absmag[i], x[i], y[i], z[i], cam, sky, magRef);
    if (alpha < 0.12) continue;
    const d = Math.hypot(dx, dy);
    const reach = Math.max(radius, size * 0.6);
    if (d > reach) continue;
    const score = d - size * 0.35; // bigger (brighter) stars win close calls
    if (score < bestScore) {
      bestScore = score;
      best = i;
    }
  }
  return best;
}
