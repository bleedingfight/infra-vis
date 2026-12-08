import type { AnimationDef } from "../../../../lib/def";
import { EagleCacheBigram } from "./scene";

const def: AnimationDef = {
  // 约定:字面量 id,scripts/render.sh 依赖 grep 此行
  id: "EagleCacheBigram",
  component: EagleCacheBigram,
  durationInFrames: 3330,
  fps: 30,
};

export default def;
