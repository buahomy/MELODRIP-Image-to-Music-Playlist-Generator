// Ellipse bouncing, solved exactly. A ball leaving one focus reflects off the
// wall straight through the other focus, and every such path has the same
// length (2a), so all balls launched together meet again together. Each "leg"
// runs focus → wall → other focus; positions are computed from the leg's
// geometry, so nothing drifts however many balls there are.

export type Shape = "oval" | "circle" | "lens";
export const SHAPES: Record<Shape, { label: string; ratio: number }> = {
  oval: { label: "Oval", ratio: 0.66 },
  circle: { label: "Circle", ratio: 1 },
  lens: { label: "Lens", ratio: 0.42 },
};

export type Leg = { fx: number; fy: number; dx: number; dy: number; hx: number; hy: number; d1: number; ox: number; oy: number; ex: number; ey: number };

/** Geometry of an ellipse with semi-axes a (x) and b (y), centred at 0. */
export function ellipse(a: number, b: number) {
  const c = Math.sqrt(Math.max(0, a * a - b * b));
  return { a, b, c, foci: [[-c, 0], [c, 0]] as [number, number][] };
}

/** The leg from focus (fx,fy) heading at angle th: where it hits the wall and where it ends. */
export function leg(E: ReturnType<typeof ellipse>, from: 0 | 1, th: number): Leg {
  const [fx, fy] = E.foci[from];
  const dx = Math.cos(th), dy = Math.sin(th);
  // solve (fx + t dx)^2/a^2 + (fy + t dy)^2/b^2 = 1 for t > 0
  const A = (dx * dx) / (E.a * E.a) + (dy * dy) / (E.b * E.b);
  const B = 2 * ((fx * dx) / (E.a * E.a) + (fy * dy) / (E.b * E.b));
  const C = (fx * fx) / (E.a * E.a) + (fy * fy) / (E.b * E.b) - 1;
  const t = (-B + Math.sqrt(B * B - 4 * A * C)) / (2 * A);
  const hx = fx + dx * t, hy = fy + dy * t;
  const [ox, oy] = E.c > 0 ? E.foci[from === 0 ? 1 : 0] : [0, 0]; // a circle's "other focus" is the centre again
  const len = Math.hypot(ox - hx, oy - hy) || 1;
  return { fx, fy, dx, dy, hx, hy, d1: t, ox, oy, ex: (ox - hx) / len, ey: (oy - hy) / len };
}

/** Where a ball is after travelling s along its leg (0 ≤ s ≤ 2a). */
export function at(L: Leg, s: number): [number, number] {
  if (s <= L.d1) return [L.fx + L.dx * s, L.fy + L.dy * s];
  const r = s - L.d1;
  return [L.hx + L.ex * r, L.hy + L.ey * r];
}

/** Direction a ball keeps when it passes through the focus at the end of a leg. */
export const nextAngle = (L: Leg) => Math.atan2(L.ey, L.ex);
