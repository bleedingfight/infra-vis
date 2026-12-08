import type { AnimationDef } from "../../lib/def";

import { megamoeAnimations } from "./megamoe/registry";
import { sglangKvcacheAnimations } from "./sglang-kvcache/registry";
import { sglangCacheAnimations } from "./sglang-cache/registry";

/** 分类：框架 / 模型结构类动画 */
export const frameworkAnimations: AnimationDef[] = [
  ...megamoeAnimations,
  ...sglangKvcacheAnimations,
  ...sglangCacheAnimations,
];
