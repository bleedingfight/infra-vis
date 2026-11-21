import type { AnimationDef } from "../../lib/def";

import { kdaAnimations } from "./kda/registry";
import { countGatherAnimations } from "./count-gather/registry";

/** 分类：算法 / 算子类动画 */
export const algorithmAnimations: AnimationDef[] = [
  ...kdaAnimations,
  ...countGatherAnimations,
];
