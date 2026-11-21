import React from "react";
import {
  AbsoluteFill,
  Sequence,
  interpolate,
  spring,
  useCurrentFrame,
  useVideoConfig,
} from "remotion";
import katex from "katex";
import "katex/dist/katex.min.css";
import { THEME, hexToRgb } from "../../../../lib/theme";

// ------------------------------------------------------- DeepSeek-V4.1 常量 ----
// DeepSeek-V4.1-Flash config 实测: 384 routed experts, top-6, 1 shared expert,
// hidden 5120, moe_intermediate 2304, sqrtsoftplus + noaux_tc, renorm, scaling 1.5, NVFP4 experts.

const BG = THEME.bg;
const FG = THEME.fg;
const MUTED = THEME.muted;
const TOKEN_COLOR = THEME.token;
const OUT_COLOR = THEME.out;
const GATE_COLOR = THEME.gate;
const SHARED_COLOR = THEME.shared;
const EXPERT_ON = THEME.expertOn;
const EXPERT_OFF = THEME.expertOff;
const W_COLOR = THEME.weight;

const NUM_EXPERTS = 384;
const TOP_K = 6;
const NUM_SHARED = 1;
const HIDDEN = 5120;
const INTER = 2304;

const CELL = 26;
const GAP = 4;

// 场景时间轴
const S0 = [0, 90]; // 标题
const S1 = [90, 180]; // 输入 [T, 5120]
const S2 = [180, 300]; // router: gate → 384 分数 → topk6
const S3 = [300, 420]; // 384 专家池 → 收起只留 6 个
const S4 = [420, 540]; // 16 个专家计算 FFN
const S5 = [540, 630]; // 共享专家（所有 token 恒定激活）
const S6 = [630, 750]; // 汇总：×w 加权和 + shared
const S7 = [750, 880]; // 输出与总结

// token 矩阵位置
const TOKEN_X = 120;
const TOKEN_Y = 330;

// 选中的 16 个专家：示意画 3 个 + …
const PICKED = [1, 3, 382];
const W_VALUES = ["0.28", "0.22", "0.17"];

// 专家池槽位：分数块 / 箭头 / 卡片一一对齐（exp=null 表示省略号）
const POOL_SLOTS: { key: string; exp: number | null; cx: number }[] = [
  { key: "e0", exp: 0, cx: 914 },
  { key: "e1", exp: 1, cx: 1032 },
  { key: "e2", exp: 2, cx: 1150 },
  { key: "e3", exp: 3, cx: 1268 },
  { key: "e4", exp: 4, cx: 1386 },
  { key: "e5", exp: 5, cx: 1504 },
  { key: "dots", exp: null, cx: 1583 },
  { key: "e382", exp: 382, cx: 1740 },
  { key: "e383", exp: 383, cx: 1858 },
];

// 收起后的专家卡位置
const EC_X = 860;
const EC_Y = 340;
const EC_W = 236;
const EC_H = 180;
const EC_GAP = 32;

type Pt = { x: number; y: number };

const Latex: React.FC<{ tex: string; color?: string; fontSize?: number }> = ({
  tex,
  color = FG,
  fontSize = 30,
}) => {
  const html = React.useMemo(
    () => katex.renderToString(tex, { throwOnError: false, output: "html" }),
    [tex]
  );
  return <div style={{ fontSize, color }} dangerouslySetInnerHTML={{ __html: html }} />;
};

const ShapeLabel: React.FC<{ text: string; color?: string; fontSize?: number }> = ({
  text,
  color = MUTED,
  fontSize = 20,
}) => <div style={{ fontFamily: "Menlo, monospace", fontSize, color }}>{text}</div>;

// token 向量：4 块 + … + 3 块（只表意）
const VecRow: React.FC<{ color: string; scale?: number; opacity?: number }> = ({
  color,
  scale = 1,
  opacity = 1,
}) => (
  <div
    style={{
      display: "flex",
      alignItems: "center",
      gap: 8,
      transform: `scale(${scale})`,
      transformOrigin: "left center",
      opacity,
    }}
  >
    <div style={{ display: "flex", gap: GAP }}>
      {[0, 1, 2, 3].map((i) => (
        <div key={i} style={{ width: CELL, height: CELL, borderRadius: 4, background: color }} />
      ))}
    </div>
    <div style={{ color, fontSize: 24, fontWeight: 700 }}>…</div>
    <div style={{ display: "flex", gap: GAP }}>
      {[0, 1, 2].map((i) => (
        <div key={i} style={{ width: CELL, height: CELL, borderRadius: 4, background: color }} />
      ))}
    </div>
  </div>
);

const Caption: React.FC<{
  from: number;
  durationInFrames: number;
  text: React.ReactNode;
  sub?: React.ReactNode;
}> = ({ from, durationInFrames, text, sub }) => {
  const frame = useCurrentFrame();
  const opacity = interpolate(
    frame,
    [0, 12, durationInFrames - 12, durationInFrames],
    [0, 1, 1, 0],
    { extrapolateLeft: "clamp", extrapolateRight: "clamp" }
  );
  return (
    <Sequence from={from} durationInFrames={durationInFrames}>
      <div style={{ position: "absolute", bottom: 46, width: "100%", textAlign: "center", opacity }}>
        <div style={{ fontSize: 30, color: FG, fontWeight: 600 }}>{text}</div>
        {sub ? <div style={{ fontSize: 22, color: MUTED, marginTop: 6 }}>{sub}</div> : null}
      </div>
    </Sequence>
  );
};

const quad = (p0: Pt, p1: Pt, p2: Pt, t: number): Pt => {
  const u = 1 - t;
  return {
    x: u * u * p0.x + 2 * u * t * p1.x + t * t * p2.x,
    y: u * u * p0.y + 2 * u * t * p1.y + t * t * p2.y,
  };
};

const clamp01 = (v: number) => Math.max(0, Math.min(1, v));

// 颜色插值：未选中 → 选中
const OFF_RGB = [81, 87, 109];
const ON_RGB = [166, 209, 137];
const OFF_BG_RGB = hexToRgb(THEME.mantle);
const ON_BG_RGB = hexToRgb(THEME.cellOn);
const mix = (a: number[], b: number[], t: number) =>
  `rgb(${a.map((v, i) => Math.round(v + (b[i] - v) * t)).join(",")})`;

// ------------------------------------------------------------- 组件 ----

// 池子里的小专家卡（S3 前半段）；lit: 0=未选中灰, 1=被 topk 点亮
const PoolCard: React.FC<{
  e: number | string;
  picked: boolean;
  appear: number;
  lit: number;
  x: number;
  y: number;
}> = ({ e, picked, appear, lit, x, y }) => {
  const l = picked ? clamp01(lit) : 0;
  const border = mix(OFF_RGB, ON_RGB, l);
  const bg = mix(OFF_BG_RGB, ON_BG_RGB, l);
  return (
    <div
      style={{
        position: "absolute",
        left: x,
        top: y,
        width: 108,
        height: 64,
        borderRadius: 10,
        background: bg,
        border: `2px solid ${border}`,
        display: "flex",
        flexDirection: "column",
        alignItems: "center",
        justifyContent: "center",
        opacity: clamp01(appear),
        boxShadow: l > 0 ? `0 0 ${14 * l}px ${EXPERT_ON}${Math.round(102 * l).toString(16).padStart(2, "0")}` : "none",
      }}
    >
      <div style={{ fontSize: 18, fontWeight: 700, color: l > 0.5 ? EXPERT_ON : MUTED }}>
        {typeof e === "number" ? `Expert ${e}` : e}
      </div>
      <div style={{ fontSize: 13, color: l > 0.5 ? EXPERT_ON : MUTED }}>
        {l > 0.5 ? "top-6" : "未选中"}
      </div>
    </div>
  );
};

// 大专家卡：routed 与 shared 共用同一版式，仅颜色/徽标不同
const FFN_STAGES = [
  { name: "w1 / w3", shape: "[2304, 5120]", at: 0.15 },
  { name: "swiglu", shape: "[2304]", at: 0.45 },
  { name: "w2", shape: "[5120, 2304]", at: 0.7 },
];

const BigExpertCard: React.FC<{
  x: number;
  y: number;
  title: string;
  color: string;
  bg: string;
  badge?: string;
  badgeBg?: string;
  appear: number;
  progress: number; // 0..1 FFN 计算进度
  outLabel: string;
}> = ({ x, y, title, color, bg, badge, badgeBg = BG, appear, progress, outLabel }) => (
  <div
    style={{
      position: "absolute",
      left: x,
      top: y,
      width: EC_W,
      height: EC_H,
      borderRadius: 14,
      background: bg,
      border: `2px solid ${color}`,
      boxShadow: `0 0 20px ${color}44`,
      padding: "12px 16px",
      opacity: clamp01(appear),
    }}
  >
    <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
      <div style={{ fontSize: 24, fontWeight: 700, color }}>{title}</div>
      {badge ? (
        <div
          style={{
            fontSize: 16,
            color: badgeBg,
            background: color,
            borderRadius: 6,
            padding: "1px 8px",
            fontWeight: 700,
            whiteSpace: "nowrap",
          }}
        >
          {badge}
        </div>
      ) : null}
    </div>
    {FFN_STAGES.map((s) => {
      const on = progress >= s.at;
      return (
        <div
          key={s.name}
          style={{
            display: "flex",
            alignItems: "center",
            gap: 8,
            marginTop: 6,
            opacity: on ? 1 : 0.3,
          }}
        >
          <div style={{ fontSize: 15, color: on ? FG : MUTED, width: 76 }}>{s.name}</div>
          <ShapeLabel text={s.shape} fontSize={13} color={on ? color : MUTED} />
          <div style={{ flex: 1, height: 5, background: THEME.track, borderRadius: 3 }}>
            <div
              style={{
                width: `${clamp01((progress - s.at + 0.15) / 0.3) * 100}%`,
                height: "100%",
                background: color,
                borderRadius: 3,
              }}
            />
          </div>
        </div>
      );
    })}
    {progress >= 1 ? (
      <div style={{ marginTop: 8 }}>
        <Latex tex={`${outLabel}\\ [5120]`} color={OUT_COLOR} fontSize={17} />
      </div>
    ) : null}
  </div>
);

// ------------------------------------------------------------- 主组件 ----

export const DSV41MoE: React.FC = () => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();

  const fR = frame - S2[0]; // router
  const fD = frame - S3[0]; // pool → collapse
  const fK = frame - S4[0]; // compute
  const fSh = frame - S5[0]; // shared
  const fC = frame - S6[0]; // combine
  const fE = frame - S7[0]; // summary

  // S2 router
  const scoreGrow = clamp01(fR / 30);
  const topkAppear = clamp01((fR - 38) / 15);
  const topkOn = fR > 58;
  const SCORE_BARS = [0.92, 0.75, 0.55, 0.83, 0.34, 0.62, 0.28, 0.91, 0.47, 0.7, 0.2, 0.88];
  const pickedIdx = [0, 3, 7, 11];

  // S3 池子 → gate 输出进入 → 点亮 → 收起
  const poolOpacity = fD < 0 ? 0 : 1 - clamp01((fD - 85) / 25);
  const selectedRowOpacity = clamp01((fD - 90) / 25);
  const collapseLabel = clamp01((fD - 78) / 15);
  const chipIn = clamp01((fD - 25) / 15);
  const chipArrowIn = clamp01((fD - 35) / 10);
  // 被 topk 点亮的顺序：PICKED = [1, 3, 382]
  const litFor = (e: number) => {
    const order = PICKED.indexOf(e);
    if (order < 0) return 0;
    return clamp01((fD - 45 - order * 8) / 12);
  };

  // S4 compute
  const computeProgress = clamp01(fK / 90);
  const cardAppear = (i: number) =>
    spring({ frame: fK - i * 10, fps, config: { damping: 20 } });
  const flightIn = (i: number) => clamp01((fK - 10 - i * 8) / 35);

  // S6 combine
  // S6 combine：逐份累加（每份到达后 w 脉动一次、y 加深一层）
  const ARRIVALS = [26, 52, 78, 102];
  const arrivedCount = ARRIVALS.filter((a) => fC >= a).length;
  const yProgress = arrivedCount / ARRIVALS.length;
  const pulse = arrivedCount > 0 ? Math.max(0, 1 - (fC - ARRIVALS[arrivedCount - 1]) / 10) : 0;
  const wVecIn = clamp01(fC / 25);

  // 共享专家 flow
  const sharedFlow = (r: number) => clamp01((fSh - 15 - r * 4) / 30);

  // 输出行
  const outOpacity = fC >= 0 ? 1 : 0;

  return (
    <AbsoluteFill style={{ background: BG, fontFamily: "SF Pro, Helvetica, Arial, sans-serif" }}>
      {/* 标题 */}
      <div style={{ position: "absolute", top: 40, width: "100%", textAlign: "center" }}>
        <div style={{ fontSize: 46, fontWeight: 700, color: FG }}>
          DeepSeek-V4.1-Flash MoE：384 专家 → 选 6 → 计算 → 汇总
        </div>
        <div style={{ fontSize: 22, color: MUTED, marginTop: 6, fontFamily: "Menlo, monospace" }}>
          hidden=5120 · moe_intermediate=2304 · sqrtsoftplus+bias · renorm · +1 shared · NVFP4 experts
        </div>
      </div>

      {/* ---- S1: 输入 [T, 5120] ---- */}
      {frame >= S1[0] ? (
        <div style={{ opacity: clamp01((frame - S1[0]) / 15) }}>
          <div style={{ position: "absolute", left: TOKEN_X, top: TOKEN_Y - 56 }}>
            <ShapeLabel text="输入 tokens  [T, 5120]" fontSize={24} />
          </div>
          {[0, 1, 2, 3, 4, 5].map((r) => {
            const hl = r === 1;
            return (
              <div
                key={r}
                style={{
                  position: "absolute",
                  left: TOKEN_X,
                  top: TOKEN_Y + r * 42,
                  outline: hl ? `2px solid ${TOKEN_COLOR}` : "none",
                  outlineOffset: 3,
                  borderRadius: 4,
                  opacity: hl ? 1 : 0.45,
                }}
              >
                <VecRow color={TOKEN_COLOR} />
              </div>
            );
          })}
          <div style={{ position: "absolute", left: 384, top: 350 }}>
            <Latex tex={`x_{1} = \\mathrm{tokens}[1,\\, :]`} color={TOKEN_COLOR} fontSize={22} />
          </div>
          <div style={{ position: "absolute", left: TOKEN_X, top: TOKEN_Y + 6 * 42 + 10, width: 420 }}>
            <div style={{ fontSize: 20, color: FG }}>输入 = MoE 层的 hidden states</div>
            <div style={{ fontSize: 18, color: MUTED, marginTop: 4 }}>
              T 个 token × 5120 维，每行一个 token 的隐藏向量
            </div>
          </div>
        </div>
      ) : null}

      {/* ---- S2: Router（gate → 384 分数 → top6） ---- */}
      {fR > 0 && fD < 0 ? (
        <div style={{ opacity: clamp01(fR / 15) }}>
          <div
            style={{
              position: "absolute",
              left: 660,
              top: 320,
              width: 230,
              height: 128,
              borderRadius: 12,
              background: THEME.mantle,
              border: `2px solid ${GATE_COLOR}`,
              display: "flex",
              flexDirection: "column",
              alignItems: "center",
              justifyContent: "center",
              gap: 3,
            }}
          >
            <div style={{ fontSize: 26, fontWeight: 700, color: GATE_COLOR }}>gate</div>
            <ShapeLabel text="x₁ · W_gateᵀ" color={GATE_COLOR} fontSize={17} />
            <ShapeLabel text="[5120 → 384]" fontSize={16} />
            <div style={{ fontSize: 15, color: MUTED }}>sqrtsoftplus + bias</div>
          </div>

          <svg style={{ position: "absolute", inset: 0, width: "100%", height: "100%" }} viewBox="0 0 1920 1080">
            <defs>
              <marker id="gate-arrow" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="8" markerHeight="8" orient="auto-start-reverse">
                <path d="M 0 0 L 10 5 L 0 10 z" fill={GATE_COLOR} />
              </marker>
            </defs>
            <line x1={378} y1={385} x2={648} y2={384} stroke={GATE_COLOR} strokeWidth={3} opacity={0.75} markerEnd="url(#gate-arrow)" />
            <line x1={894} y1={384} x2={998} y2={384} stroke={GATE_COLOR} strokeWidth={3} opacity={0.75} markerEnd="url(#gate-arrow)" />
          </svg>

          {SCORE_BARS.map((v, i) => {
            const picked = topkOn && pickedIdx.includes(i);
            const dim = topkOn && !pickedIdx.includes(i);
            return (
              <div
                key={i}
                style={{
                  position: "absolute",
                  left: 1010,
                  top: 250 + i * 26,
                  display: "flex",
                  alignItems: "center",
                  gap: 8,
                  opacity: dim ? 0.3 : 1,
                }}
              >
                <div style={{ width: 200, height: 14, background: THEME.track, borderRadius: 7, overflow: "hidden" }}>
                  <div
                    style={{
                      width: scoreGrow * v * 200,
                      height: "100%",
                      background: picked ? EXPERT_ON : GATE_COLOR,
                      borderRadius: 7,
                      boxShadow: picked ? `0 0 10px ${EXPERT_ON}` : "none",
                    }}
                  />
                </div>
                {picked ? <div style={{ fontSize: 16, color: EXPERT_ON, fontWeight: 700 }}>top-6</div> : null}
              </div>
            );
          })}
          <div style={{ position: "absolute", left: 1010, top: 250 + 12 * 26 + 4, color: MUTED, fontSize: 26, fontWeight: 700 }}>…</div>
          <div style={{ position: "absolute", left: 1240, top: 250 + 12 * 26 + 4 }}>
            <ShapeLabel text="共 384 个分数  [T, 384]" fontSize={20} />
          </div>

          {/* 分数 → topk 操作 */}
          {topkAppear > 0 ? (
            <>
              <svg style={{ position: "absolute", inset: 0, width: "100%", height: "100%" }} viewBox="0 0 1920 1080">
                <defs>
                  <marker id="topk-arrow" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse">
                    <path d="M 0 0 L 10 5 L 0 10 z" fill={EXPERT_ON} />
                  </marker>
                </defs>
                <line x1={1110} y1={580} x2={1110} y2={598} stroke={EXPERT_ON} strokeWidth={2.5} opacity={0.8} markerEnd="url(#topk-arrow)" />
                <line x1={1110} y1={676} x2={1110} y2={694} stroke={EXPERT_ON} strokeWidth={2.5} opacity={0.8} markerEnd="url(#topk-arrow)" />
              </svg>
              <div
                style={{
                  position: "absolute",
                  left: 1010,
                  top: 602,
                  width: 200,
                  height: 72,
                  borderRadius: 12,
                  background: THEME.mantle,
                  border: `2px solid ${EXPERT_ON}`,
                  boxShadow: `0 0 18px ${EXPERT_ON}44`,
                  display: "flex",
                  flexDirection: "column",
                  alignItems: "center",
                  justifyContent: "center",
                  gap: 2,
                  opacity: topkAppear,
                }}
              >
                <div style={{ fontSize: 24, fontWeight: 700, color: EXPERT_ON }}>topk = 6</div>
                <ShapeLabel text="384 → 6" color={EXPERT_ON} fontSize={16} />
              </div>
            </>
          ) : null}

          {/* topk 的输出：idx + w */}
          {topkOn ? (
            <div style={{ opacity: clamp01((fR - 55) / 20) }}>
              <div style={{ position: "absolute", left: 1010, top: 700 }}>
                <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
                  <VecRow color={EXPERT_ON} scale={0.85} />
                  <ShapeLabel text="[T, 16]  idx（专家编号）" color={EXPERT_ON} fontSize={18} />
                </div>
              </div>
              <div style={{ position: "absolute", left: 1010, top: 760 }}>
                <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
                  <VecRow color={W_COLOR} scale={0.85} />
                  <ShapeLabel text="[T, 16]  w（renorm）" color={W_COLOR} fontSize={18} />
                </div>
              </div>
            </div>
          ) : null}
        </div>
      ) : null}

      {/* ---- S3 前半：gate 输出进入专家池 → 点亮选中 → 收起 ---- */}
      {fD >= 0 && poolOpacity > 0 ? (
        <div style={{ opacity: poolOpacity }}>
          <div style={{ position: "absolute", left: 648, top: 356, width: 200 }}>
            <div style={{ fontSize: 22, color: FG, fontWeight: 700 }}>routed experts</div>
            <div style={{ fontSize: 18, color: MUTED, marginTop: 2 }}>共 {NUM_EXPERTS} 个</div>
          </div>

          {/* topk 的输出：idx [T,16] —— 每个 token 的专家清单 */}
          <div style={{ position: "absolute", left: 860, top: 136, opacity: chipIn }}>
            <Latex
              tex={`\\text{topk 输出 } \\mathrm{idx}\\ [T,\\, 16] \\;\\text{—— 每个 token 的专家清单}`}
              color={EXPERT_ON}
              fontSize={20}
            />
          </div>
          {chipIn > 0 ? (
            <div
              style={{
                position: "absolute",
                left: 860,
                top: 202,
                width: 300,
                height: 46,
                borderRadius: 10,
                background: THEME.surfaceGreen,
                border: `2px solid ${EXPERT_ON}`,
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
                opacity: chipIn,
              }}
            >
              <ShapeLabel text="idx = {1, 3, …, 382}" color={EXPERT_ON} fontSize={16} />
            </div>
          ) : null}
          {/* idx → 所有专家（被选中的变绿，其余保持灰） */}
          {chipArrowIn > 0 ? (
            <svg style={{ position: "absolute", inset: 0, width: "100%", height: "100%", opacity: chipArrowIn }} viewBox="0 0 1920 1080">
              <defs>
                {POOL_SLOTS.filter((s) => s.exp != null).map((s) => (
                  <marker
                    key={s.key}
                    id={`sel-arrow-${s.key}`}
                    viewBox="0 0 10 10"
                    refX="8"
                    refY="5"
                    markerWidth="7"
                    markerHeight="7"
                    orient="auto-start-reverse"
                  >
                    <path d="M 0 0 L 10 5 L 0 10 z" fill={mix([131, 139, 167], ON_RGB, litFor(s.exp!))} />
                  </marker>
                ))}
              </defs>
              {POOL_SLOTS.filter((s) => s.exp != null).map((s) => {
                const c = mix([131, 139, 167], ON_RGB, litFor(s.exp!));
                const ctrl = { x: (1010 + s.cx) / 2, y: 318 + Math.abs(s.cx - 1010) * 0.045 };
                return (
                  <path
                    key={s.key}
                    d={`M 1010 252 Q ${ctrl.x} ${ctrl.y} ${s.cx} 334`}
                    stroke={c}
                    strokeWidth={2.5}
                    fill="none"
                    markerEnd={`url(#sel-arrow-${s.key})`}
                  />
                );
              })}
            </svg>
          ) : null}

          {/* 池子：先全灰 → 按 idx 逐个点亮 */}
          {[0, 1, 2, 3, 4, 5].map((e, i) => (
            <PoolCard
              key={e}
              e={e}
              picked={PICKED.includes(e)}
              appear={spring({ frame: fD - i * 4, fps, config: { damping: 20 } })}
              lit={litFor(e)}
              x={860 + i * 118}
              y={340}
            />
          ))}
          <div style={{ position: "absolute", left: 860 + 6 * 118, top: 354, fontSize: 30, color: MUTED, fontWeight: 700 }}>…</div>
          {[382, 383].map((e, i) => (
            <PoolCard
              key={e}
              e={e}
              picked={PICKED.includes(e)}
              appear={spring({ frame: fD - (6 + i) * 4, fps, config: { damping: 20 } })}
              lit={litFor(e)}
              x={860 + (7 + i) * 118}
              y={340}
            />
          ))}
          {[6, 7, 8].map((e, i) => (
            <PoolCard
              key={e}
              e={e}
              picked={PICKED.includes(e)}
              appear={spring({ frame: fD - (8 + i) * 4, fps, config: { damping: 20 } })}
              lit={litFor(e)}
              x={860 + i * 118}
              y={424}
            />
          ))}
          <div style={{ position: "absolute", left: 860, top: 500, opacity: collapseLabel }}>
            <Latex tex={`\\text{选中 } ${TOP_K} \\text{ 个} \\rightarrow \\text{其余 } ${NUM_EXPERTS - TOP_K} \\text{ 个专家隐去}`} color={EXPERT_ON} fontSize={22} />
          </div>
        </div>
      ) : null}

      {/* ---- S3 后半 → S6：只保留选中的 16 个专家 ---- */}
      {frame >= S3[0] + 90 && frame < S6[1] ? (
        <div style={{ opacity: selectedRowOpacity }}>
          <div style={{ position: "absolute", left: EC_X, top: EC_Y + EC_H + 12 }}>
            <Latex tex={`\\text{选中的 } ${TOP_K} \\text{ 个专家}`} color={EXPERT_ON} fontSize={23} />
          </div>
          {PICKED.map((e, i) => (
            <BigExpertCard
              key={e}
              x={EC_X + i * (EC_W + EC_GAP)}
              y={EC_Y}
              title={`Expert ${e}`}
              color={EXPERT_ON}
              bg={THEME.surfaceGreen}
              badge={fC >= 0 ? `w = ${W_VALUES[i]}` : undefined}
              appear={fK >= 0 ? spring({ frame: fK - i * 10, fps, config: { damping: 20 } }) : 1}
              progress={fK >= 0 ? computeProgress : 0}
              outLabel={`\\mathrm{out}_{${e}}`}
            />
          ))}
          <div style={{ position: "absolute", left: EC_X + 3 * (EC_W + EC_GAP), top: EC_Y + 70, fontSize: 34, color: MUTED, fontWeight: 700 }}>…</div>
          <div style={{ position: "absolute", left: EC_X + 3 * (EC_W + EC_GAP) + 44, top: EC_Y + 52 }}>
            <ShapeLabel text={`共 ${TOP_K} 个`} fontSize={18} />
          </div>

          {/* S4: x[1] 流入各专家 */}
          {fK >= 0 && fK < 120
            ? PICKED.map((e, i) => {
                const t = flightIn(i);
                if (t >= 1) return null;
                const p = quad(
                  { x: TOKEN_X + 350, y: TOKEN_Y + 63 },
                  { x: 620, y: 140 },
                  { x: EC_X + i * (EC_W + EC_GAP) + EC_W / 2, y: EC_Y + 20 },
                  t
                );
                return (
                  <div key={e} style={{ position: "absolute", left: p.x, top: p.y, transform: "translate(-50%,-50%) scale(0.45)", opacity: 1 - t * 0.3 }}>
                    <VecRow color={TOKEN_COLOR} />
                  </div>
                );
              })
            : null}
        </div>
      ) : null}

      {/* ---- S5: 共享专家 ---- */}
      {fSh > 0 && fC < 0 ? (
        <div style={{ opacity: clamp01(fSh / 15) }}>
          <div style={{ position: "absolute", left: EC_X, top: 596 }}>
            <ShapeLabel text={`shared experts  共 ${NUM_SHARED} 个 · 所有 token 恒定激活（不参与路由）`} color={SHARED_COLOR} fontSize={21} />
          </div>
          {[0].map((i) => (
            <BigExpertCard
              key={i}
              x={EC_X + i * (EC_W + EC_GAP)}
              y={640}
              title={`共享专家 ${i}`}
              color={SHARED_COLOR}
              bg={THEME.surfaceTeal}
              badge="全 token"
              appear={spring({ frame: fSh - 10 - i * 8, fps, config: { damping: 20 } })}
              progress={clamp01(fSh / 55)}
              outLabel={`\\mathrm{out}^{\\mathrm{shared}}_{${i}}`}
            />
          ))}
          {[0, 1, 2, 3, 4, 5].map((r) => {
            const t = sharedFlow(r);
            if (t >= 1) return null;
            const p = quad(
              { x: TOKEN_X + 350, y: TOKEN_Y + 25 + r * 42 },
              { x: 560, y: 700 },
              { x: EC_X + 20, y: 700 },
              t
            );
            return (
              <div key={r} style={{ position: "absolute", left: p.x, top: p.y, transform: "translate(-50%,-50%) scale(0.3)", opacity: 0.6 * (1 - t * 0.5) }}>
                {/* 输入永远是同一份 token x，保持 token 蓝色；青色只用于共享专家的卡/输出 */}
                <VecRow color={TOKEN_COLOR} />
              </div>
            );
          })}
        </div>
      ) : null}

      {/* ---- S6: 汇总（逐份累加） ---- */}
      {fC >= 0 ? (
        <div style={{ opacity: clamp01(fC / 15) }}>
          {/* 加权向量 w：每份输出到达时脉动一次 */}
          <div
            style={{
              position: "absolute",
              left: TOKEN_X,
              top: 676,
              opacity: wVecIn,
              transform: `scale(${1 + 0.1 * pulse})`,
              transformOrigin: "left center",
              filter: pulse > 0.05 ? `drop-shadow(0 0 ${12 * pulse}px ${W_COLOR})` : "none",
            }}
          >
            <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
              <VecRow color={W_COLOR} scale={0.85} />
              <ShapeLabel text="[T, 6]  w（加权向量）" color={W_COLOR} fontSize={18} />
            </div>
          </div>
          {wVecIn > 0 ? (
            <svg style={{ position: "absolute", inset: 0, width: "100%", height: "100%", opacity: wVecIn }} viewBox="0 0 1920 1080">
              <defs>
                <marker id="w-arrow" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse">
                  <path d="M 0 0 L 10 5 L 0 10 z" fill={W_COLOR} />
                </marker>
              </defs>
              <line
                x1={200}
                y1={722}
                x2={200}
                y2={802}
                stroke={W_COLOR}
                strokeWidth={2.5 + 1.8 * pulse}
                opacity={0.8 + 0.2 * pulse}
                markerEnd="url(#w-arrow)"
              />
            </svg>
          ) : null}

          <div style={{ position: "absolute", left: TOKEN_X, top: 812 }}>
            <Latex tex={`\\text{输出 } y_{1}\\ [5120]`} color={OUT_COLOR} fontSize={24} />
          </div>
          <div style={{ position: "absolute", left: TOKEN_X, top: 862, opacity: outOpacity }}>
            <div
              style={{
                display: "inline-flex",
                outline: `3px solid ${OUT_COLOR}`,
                outlineOffset: 4,
                borderRadius: 8,
                boxShadow: `0 0 ${28 * yProgress}px ${OUT_COLOR}`,
                opacity: 0.25 + 0.75 * yProgress,
                transform: `scale(${0.85 + 0.03 * pulse})`,
                transformOrigin: "left center",
              }}
            >
              <VecRow color={OUT_COLOR} />
            </div>
          </div>

          {/* 专家输出逐份飞向加权向量 */}
          {PICKED.map((e, i) => {
            const t = clamp01((fC - (0 + i * 26)) / 26);
            if (t >= 1) return null;
            const from = { x: EC_X + i * (EC_W + EC_GAP) + EC_W / 2, y: EC_Y + EC_H - 16 };
            const p = quad(from, { x: (from.x + 600) / 2, y: 850 }, { x: 600, y: 688 }, t);
            return (
              <div key={e} style={{ position: "absolute", left: p.x, top: p.y, transform: "translate(-50%,-50%) scale(0.4)", opacity: 1 - t }}>
                <VecRow color={mix([166, 209, 137], [202, 158, 230], t)} />
                <div style={{ fontSize: 18, color: W_COLOR, textAlign: "center", fontWeight: 700 }}>× {W_VALUES[i]}</div>
              </div>
            );
          })}

          {/* 共享专家输出逐份飞向加权向量 */}
          {[0].map((i) => {
            const t = clamp01((fC - (78 + i * 24)) / 24);
            if (t >= 1) return null;
            const from = { x: EC_X + i * (EC_W + EC_GAP) + EC_W / 2, y: 640 };
            const p = quad(from, { x: (from.x + 640) / 2, y: 880 }, { x: 640, y: 704 }, t);
            return (
              <div key={`sh${i}`} style={{ position: "absolute", left: p.x, top: p.y, transform: "translate(-50%,-50%) scale(0.35)", opacity: 1 - t }}>
                <VecRow color={SHARED_COLOR} />
                <div style={{ fontSize: 16, color: SHARED_COLOR, textAlign: "center" }}>shared {i}</div>
              </div>
            );
          })}

          {/* 公式 */}
          <div style={{ position: "absolute", left: 560, top: 770, opacity: clamp01((fC - 96) / 15) }}>
            <Latex
              tex={`y_{1} = \\underbrace{\\sum_{i=1}^{6} w_{i}\\,\\mathrm{Expert}_{i}(x_{1})}_{\\text{top-6 加权和}} + \\overbrace{\\mathrm{Shared}_{0}(x_{1})}^{\\text{共享专家}}`}
              fontSize={26}
            />
            <div style={{ marginTop: 8 }}>
              <ShapeLabel text="w_i 是标量 → elementwise 加权和，无矩阵乘" fontSize={18} />
            </div>
          </div>
        </div>
      ) : null}

      {/* ---- S7: 总结 ---- */}
      {fE > 0 ? (
        <div style={{ opacity: clamp01(fE / 20), position: "absolute", left: 680, top: 300, width: 820 }}>
          <div style={{ fontSize: 28, color: FG, fontWeight: 700, marginBottom: 16 }}>DeepSeek-V4.1 MoE 流水线</div>
          <div style={{ display: "flex", flexDirection: "column", gap: 10, fontFamily: "Menlo, monospace", fontSize: 20, color: MUTED }}>
            <div>
              <span style={{ color: GATE_COLOR }}>① gate</span>: [T,5120] → [T,384] 分数（sqrtsoftplus + gate.bias）
            </div>
            <div>
              ② topk: 取 6 → <span style={{ color: W_COLOR }}>w[T,6]</span>（renorm）+{" "}
              <span style={{ color: EXPERT_ON }}>idx[T,6]</span>
            </div>
            <div>
              <span style={{ color: TOKEN_COLOR }}>③ dispatch</span> + 量化 → 算子① mega_moe_pre_dispatch
            </div>
            <div>
              <span style={{ color: EXPERT_ON }}>④ 6 个专家 FFN</span>: w1/w3 [2304,5120] → act → w2 [5120,2304]（NVFP4）
            </div>
            <div>
              <span style={{ color: EXPERT_ON }}>⑤ GEMM1 → act → GEMM2</span> →{" "}
              <span style={{ color: W_COLOR }}>×w 求和</span> → 算子② fp8_fp4_mega_moe
            </div>
            <div style={{ color: SHARED_COLOR }}>⑥ shared expert ×1：所有 token 恒定激活，直接相加</div>
            <div>
              <span style={{ color: OUT_COLOR }}>输出 [T,5120]</span>，routed_scaling_factor = 1.5
            </div>
          </div>
        </div>
      ) : null}

      {/* captions */}
      <Caption from={S1[0]} durationInFrames={S2[0] - S1[0]} text="输入 [T, 5120]，看 x[1] 的处理" sub="形状用省略块表示，不逐元素对应" />
      <Caption from={S2[0]} durationInFrames={S3[0] - S2[0]} text={<span>Router：gate <Latex tex={`[T,5120] \\to [T,384]`} fontSize={28} /> → Top-16 → <Latex tex={`w,\\ \\mathrm{idx} \\in [T,6]`} fontSize={28} /></span>} sub="noaux_tc：sqrtsoftplus + gate.bias，renormalize，scaling=1.5" />
      <Caption from={S3[0]} durationInFrames={S4[0] - S3[0]} text={<span>gate 输出 <Latex tex={`s \\in [T, 384]`} fontSize={28} />：每个专家一个分数，扇出到所有专家</span>} sub="topk 选出分数最高的 6 个 → 其余 378 个专家消失，只留这 6 个" />
      <Caption from={S4[0]} durationInFrames={S5[0] - S4[0]} text="x[1] 送入 6 个选中专家，各自算 FFN" sub="w1/w3 [2304,5120] → act [2304] → w2 [5120,2304] → out [5120]" />
      <Caption from={S5[0]} durationInFrames={S6[0] - S5[0]} text="1 个共享专家：所有 token 恒定激活" sub="与 routed 路径并行计算，不需要路由" />
      <Caption from={S6[0]} durationInFrames={S7[0] - S6[0]} text="汇总：6 份专家输出 × 标量 w_i 求和 + 1 份共享专家输出" sub="elementwise 加权和——w 是向量不是矩阵，无矩阵乘" />
      <Caption from={S7[0]} durationInFrames={880 - S7[0] + 40} text="DeepSeek-V4.1：384 选 6 + 1 共享专家 → 输出 [T, 5120]" sub="完整流水线 = gate/topk + 两个融合算子" />
    </AbsoluteFill>
  );
};
