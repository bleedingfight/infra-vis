import type { AnimationDef } from "../../../lib/def";

import fusedMoE from "./fused-moe";
import k3MoE from "./k3-moe";
import dsv41MoE from "./dsv41-moe";

/** 项目：MoE 系列（FusedMoE / Kimi-K3 / DeepSeek-V4.1） */
export const moeAnimations: AnimationDef[] = [fusedMoE, k3MoE, dsv41MoE];
