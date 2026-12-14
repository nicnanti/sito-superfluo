// Pure movement rules for the camicazze runner (rendering lives in components/map).
export const CAMICAZZE_WANDER_SPEED = 170;
export const CAMICAZZE_FLEE_SPEED = 235;
export const CAMICAZZE_FLEE_RADIUS = 280;
export const CAMICAZZE_RESPAWN_MS = 45_000;
export const CAMICAZZE_START = { x: 900, y: 700 };
const EDGE_MARGIN = 70;

export type Point = { x: number; y: number };
export type Bounds = { left: number; top: number; right: number; bottom: number };

/** Direction (unit vector) to run from the threat, or null when the threat is far away. */
export function fleeDirection(self: Point, threat: Point, bounds: Bounds, radius = CAMICAZZE_FLEE_RADIUS): Point | null {
  let x = self.x - threat.x, y = self.y - threat.y;
  const d = Math.hypot(x, y);
  if (d > radius) return null;
  if (d < 0.001) { x = 1; y = 0; } else { x /= d; y /= d; }
  // Near an edge, never run into it: slide along the wall instead.
  const nearLeft = self.x - bounds.left < EDGE_MARGIN, nearRight = bounds.right - self.x < EDGE_MARGIN;
  const nearTop = self.y - bounds.top < EDGE_MARGIN, nearBottom = bounds.bottom - self.y < EDGE_MARGIN;
  if ((nearLeft && x < 0) || (nearRight && x > 0)) { x = 0; y = y === 0 ? (self.y < (bounds.top + bounds.bottom) / 2 ? 1 : -1) : Math.sign(y); }
  if ((nearTop && y < 0) || (nearBottom && y > 0)) { y = 0; x = x === 0 ? (self.x < (bounds.left + bounds.right) / 2 ? 1 : -1) : Math.sign(x); }
  const l = Math.hypot(x, y) || 1;
  return { x: x / l, y: y / l };
}

export const CAMICAZZE_DODGE_RADIUS = 85;
export const CAMICAZZE_DODGE_SPEED = 380;
export const CAMICAZZE_DODGE_MS = 260;
export const CAMICAZZE_DODGE_COOLDOWN_MS = 1100;

/** Last-moment sidestep: perpendicular to the threat, toward the side with more room. Null when not close enough. */
export function dodgeDirection(self: Point, threat: Point, bounds: Bounds, radius = CAMICAZZE_DODGE_RADIUS): Point | null {
  const dx = self.x - threat.x, dy = self.y - threat.y;
  const d = Math.hypot(dx, dy);
  if (d > radius) return null;
  const ux = d < 0.001 ? 1 : dx / d, uy = d < 0.001 ? 0 : dy / d;
  const a = { x: -uy, y: ux }, b = { x: uy, y: -ux };
  const cx = (bounds.left + bounds.right) / 2, cy = (bounds.top + bounds.bottom) / 2;
  const score = (v: Point) => (cx - self.x) * v.x + (cy - self.y) * v.y;
  return score(a) >= score(b) ? a : b;
}
