import type { AnimationDef } from "../../../../lib/def";
import { BatchedEAGLE, TOTAL_FRAMES, FPS } from "./scene";

const def: AnimationDef = {
  id: "BatchedEAGLE",
  component: BatchedEAGLE,
  durationInFrames: TOTAL_FRAMES,
  fps: FPS,
  width: 1920,
  height: 1080,
};

export default def;
