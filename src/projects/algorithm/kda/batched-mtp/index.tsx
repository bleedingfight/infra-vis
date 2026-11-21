import type { AnimationDef } from "../../../../lib/def";
import { BatchedMTP, TOTAL_FRAMES, FPS } from "./scene";

const def: AnimationDef = {
  id: "BatchedMTP",
  component: BatchedMTP,
  durationInFrames: TOTAL_FRAMES,
  fps: FPS,
  width: 1920,
  height: 1080,
};

export default def;
