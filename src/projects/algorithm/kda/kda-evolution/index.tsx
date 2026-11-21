import type { AnimationDef } from "../../../../lib/def";
import { KdaEvolution, TOTAL_FRAMES, FPS } from "./scene";

const def: AnimationDef = {
  id: "KdaEvolution",
  component: KdaEvolution,
  durationInFrames: TOTAL_FRAMES,
  fps: FPS,
  width: 1920,
  height: 1080,
};

export default def;
