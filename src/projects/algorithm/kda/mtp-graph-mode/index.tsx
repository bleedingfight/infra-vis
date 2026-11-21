import type { AnimationDef } from "../../../../lib/def";
import { MtpGraphMode, TOTAL_FRAMES, FPS } from "./scene";

const def: AnimationDef = {
  id: "MtpGraphMode",
  component: MtpGraphMode,
  durationInFrames: TOTAL_FRAMES,
  fps: FPS,
  width: 1920,
  height: 1080,
};

export default def;
