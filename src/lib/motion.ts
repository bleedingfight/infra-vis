import { Easing, interpolate, spring } from "remotion";

/** 线性进度 t∈[0,1]，带阻尼缓动 */
export const range = (frame: number, start: number, end: number) =>
  interpolate(frame, [start, end], [0, 1], {
    extrapolateLeft: "clamp",
    extrapolateRight: "clamp",
    easing: Easing.bezier(0.25, 0.1, 0.25, 1),
  });

/** 截断到 [0,1] */
export const clamp01 = (v: number) => Math.max(0, Math.min(1, v));

/** 三次缓出：0→1 */
export const ease = (f: number, a: number, b: number) => {
  const t = clamp01((f - a) / (b - a));
  return 1 - Math.pow(1 - t, 3);
};

/** back-out 过冲缓动 */
export function backOut(x: number) {
  const c1 = 1.70158;
  const c3 = c1 + 1;
  return 1 + c3 * Math.pow(x - 1, 3) + c1 * Math.pow(x - 1, 2);
}

/** 弹入：在 at 帧开始，dur 帧内过冲落位 */
export const popIn = (frame: number, at: number, dur = 16) =>
  backOut(range(frame, at, at + dur));

/** spring 弹入的便捷包装 */
export const springIn = (opts: {
  frame: number;
  fps: number;
  delay?: number;
  damping?: number;
}) =>
  spring({
    frame: opts.frame - (opts.delay ?? 0),
    fps: opts.fps,
    config: { damping: opts.damping ?? 200 },
  });
