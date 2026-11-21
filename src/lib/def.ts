import type React from "react";

/**
 * 一个「绘制动画」的自描述声明。
 *
 * 新增动画 = 新建一个目录 `src/animations/<name>/`：
 *   - `scene.tsx`：真正的绘制逻辑（React 组件）
 *   - `index.tsx`：`export default` 一个 AnimationDef
 * 然后把它的 def 加进 `src/animations/registry.ts` 即可出现在 Studio 里。
 */
export type AnimationDef = {
  /** Composition id，需全局唯一 */
  id: string;
  /** 场景组件 */
  component: React.FC;
  /** 总帧数 */
  durationInFrames: number;
  /** 帧率，默认 30 */
  fps?: number;
  /** 画布宽，默认 1920 */
  width?: number;
  /** 画布高，默认 1080 */
  height?: number;
  /** 传给组件的默认 props */
  defaultProps?: Record<string, unknown>;
};
