import type { AnimationDef } from "../../../lib/def";

import kdaEvolution from "./kda-evolution";
import batchedMTP from "./batched-mtp";
import batchedEAGLE from "./batched-eagle";
import mtpGraphMode from "./mtp-graph-mode";
import speculativeCore from "./speculative-core";
import specDecoding from "./spec-decoding";

/** 项目：KDA / MTP / EAGLE 投机解码系列 */
export const kdaAnimations: AnimationDef[] = [
  kdaEvolution,
  batchedMTP,
  batchedEAGLE,
  mtpGraphMode,
  speculativeCore,
  specDecoding,
];
