import type { AnimationDef } from "../lib/def";

import { megamoeAnimations } from "./megamoe/registry";
import { kdaAnimations } from "./kda/registry";
import { countGatherAnimations } from "./count-gather/registry";

/**
 * 所有项目的可视化汇总。
 * 新增动画：在所属项目目录下加一个 `<name>/`，再在其 `registry.ts` 加一行。
 * 新增项目：建 `src/projects/<project>/`，导出 `*Animations`，在这里 import 并展开。
 */
export const animations: AnimationDef[] = [
  ...megamoeAnimations,
  ...kdaAnimations,
  ...countGatherAnimations,
];
