import type { AnimationDef } from "../../../../lib/def";
import { DASCFlow, TOTAL_FRAMES, FPS } from "./scene";

const def: AnimationDef = {
  id: "DASCFlow",
  component: DASCFlow,
  durationInFrames: TOTAL_FRAMES,
  fps: FPS,
  width: 1920,
  height: 1080,
};

export default def;
