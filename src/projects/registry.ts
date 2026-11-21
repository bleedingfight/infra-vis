import type { AnimationDef } from "../lib/def";

import { frameworkAnimations } from "./framework/registry";
import { algorithmAnimations } from "./algorithm/registry";

/**
 * 所有分类动画汇总。
 * 新增动画：先确定归属 framework / algorithm，在其项目目录下加一个 `<name>/`，
 * 再在对应项目 registry.ts 里加一行。
 * 新增项目：framework 类放 `src/projects/framework/<project>/`；
 * algorithm 类放 `src/projects/algorithm/<project>/`，并导出 `*Animations`。
 * 新增分类：建 `src/projects/<category>/registry.ts`，在这里 import 并展开。
 */
export const animations: AnimationDef[] = [
  ...frameworkAnimations,
  ...algorithmAnimations,
];
