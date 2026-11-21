export type Pt = { x: number; y: number };

export const lerp = (a: number, b: number, t: number) => a + (b - a) * t;

export const lerpPt = (a: Pt, b: Pt, t: number): Pt => ({
  x: lerp(a.x, b.x, t),
  y: lerp(a.y, b.y, t),
});

/** 二次贝塞尔取点 */
export const quad = (p0: Pt, p1: Pt, p2: Pt, t: number): Pt => {
  const u = 1 - t;
  return {
    x: u * u * p0.x + 2 * u * t * p1.x + t * t * p2.x,
    y: u * u * p0.y + 2 * u * t * p1.y + t * t * p2.y,
  };
};

/** 二次贝塞尔 SVG path */
export const quadPath = (p0: Pt, p1: Pt, p2: Pt): string =>
  `M ${p0.x} ${p0.y} Q ${p1.x} ${p1.y} ${p2.x} ${p2.y}`;

/** 抛物线飞行：水平线性、垂直叠加正弦拱高 */
export const arc = (from: Pt, to: Pt, t: number, lift = 60): Pt => ({
  x: from.x + (to.x - from.x) * t,
  y: from.y + (to.y - from.y) * t - Math.sin(t * Math.PI) * lift,
});
