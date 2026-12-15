import type { AnimationDef } from "../../lib/def";

import { kdaAnimations } from "./kda/registry";
import { countGatherAnimations } from "./count-gather/registry";
import { attentionAnimations } from "./attention/registry";
import { dascAnimations } from "./dasc/registry";
import { ballotAnimations } from "./ballot/registry";
import { shflAnimations } from "./shfl/registry";

/** 分类：算法 / 算子类动画 */
export const algorithmAnimations: AnimationDef[] = [
  ...kdaAnimations,
  ...countGatherAnimations,
  ...attentionAnimations,
  ...dascAnimations,
  ...ballotAnimations,
  ...shflAnimations,
];
