import type { AnimationDef } from "../../../../lib/def";
import { SpeculativeCore, TOTAL_FRAMES, FPS } from "./scene";

const def: AnimationDef = {
  id: "SpeculativeCore",
  component: SpeculativeCore,
  durationInFrames: TOTAL_FRAMES,
  fps: FPS,
  width: 1920,
  height: 1080,
};

export default def;
