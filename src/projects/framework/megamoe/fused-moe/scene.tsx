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
import { THEME } from "../../../../lib/theme";

const Latex: React.FC<{ tex: string; color?: string; fontSize?: number }> = ({
  tex,
  color = FG,
  fontSize = 30,
}) => {
  const html = React.useMemo(
    () =>
      katex.renderToString(tex, {
        throwOnError: false,
        output: "html",
        colorIsTextColor: true,
      }),
    [tex]
  );
  return (
    <div
      style={{ fontSize, color }}
      dangerouslySetInnerHTML={{ __html: html }}
    />
  );
};

// ---------------------------------------------------------------- layout ----

const N_TOKENS = 6;
const HIDDEN = 8;
const CELL = 38;
const GAP = 5;
const ROW_H = CELL + GAP;

const INPUT_X = 130;
const INPUT_Y = 300;
const OUTPUT_X = 130;
const OUTPUT_Y = 720;

const EXPERT_X = 1230;
const EXPERT_Y = 250;
const EXPERT_W = 360;
const EXPERT_H = 168;
const EXPERT_GAP = 180;

const TOKEN_ROW = 1; // 高亮的 token：第 1 行（x[1]）
const ACTIVE_EXPERTS = [0, 1, 3];
const WEIGHTS = [0.5, 0.3, 0.2];

const EXPERT_COLORS = THEME.expertColors;
const EXPERT_DIM = THEME.expertOff;

const BG = THEME.bg;
const FG = THEME.fg;
const MUTED = THEME.muted;
const TOKEN_COLOR = THEME.token;
const OUT_COLOR = THEME.out;
const GATE_COLOR = THEME.gate;

// ---------------------------------------------------------------- scenes ----

const S1 = [0, 90]; // 输入矩阵
const SR = [90, 210]; // Router (gate) 打分 + TopK
const S2 = [210, 315]; // router / topk 关系（虚线）
const S3 = [315, 450]; // pre_dispatch（量化 + 索引）
const S4 = [450, 660]; // 融合 kernel：GEMM1 → swiglu → GEMM2
const S5 = [660, 810]; // 加权 combine
const S6 = [810, 960]; // 输出与总结

const GATE_SCORES = [2.0, 1.5, 0.0, 1.1]; // softmax → 0.5 / 0.3 / 0.2 / 0.06 → top3 重归一化 = 0.5/0.3/0.2

type Pt = { x: number; y: number };

const quad = (p0: Pt, p1: Pt, p2: Pt, t: number): Pt => {
  const u = 1 - t;
  return {
    x: u * u * p0.x + 2 * u * t * p1.x + t * t * p2.x,
    y: u * u * p0.y + 2 * u * t * p1.y + t * t * p2.y,
  };
};

const quadPath = (p0: Pt, p1: Pt, p2: Pt): string =>
  `M ${p0.x} ${p0.y} Q ${p1.x} ${p1.y} ${p2.x} ${p2.y}`;

const tokenAnchor = (row: number): Pt => ({
  x: INPUT_X + HIDDEN * (CELL + GAP) + 30,
  y: INPUT_Y + row * ROW_H + ROW_H / 2,
});

const expertAnchor = (e: number): Pt => ({
  x: EXPERT_X - 30,
  y: EXPERT_Y + e * EXPERT_GAP + EXPERT_H / 2,
});

const outAnchor = (row: number): Pt => ({
  x: OUTPUT_X + HIDDEN * (CELL + GAP) + 30,
  y: OUTPUT_Y + row * ROW_H + ROW_H / 2,
});

// ---------------------------------------------------------------- pieces ----

const Title: React.FC<{ text: string; sub?: string }> = ({ text, sub }) => {
  return (
    <div style={{ position: "absolute", top: 60, width: "100%", textAlign: "center" }}>
      <div style={{ fontSize: 52, fontWeight: 700, color: FG }}>{text}</div>
      {sub ? (
        <div style={{ fontSize: 26, color: MUTED, marginTop: 8 }}>{sub}</div>
      ) : null}
    </div>
  );
};

const Caption: React.FC<{
  from: number;
  durationInFrames: number;
  text: React.ReactNode;
  sub?: React.ReactNode;
}> = ({
  from,
  durationInFrames,
  text,
  sub,
}) => {
  const frame = useCurrentFrame();
  const opacity = interpolate(
    frame,
    [0, 12, durationInFrames - 12, durationInFrames],
    [0, 1, 1, 0],
    { extrapolateLeft: "clamp", extrapolateRight: "clamp" }
  );
  return (
    <Sequence from={from} durationInFrames={durationInFrames}>
      <div
        style={{
          position: "absolute",
          bottom: 60,
          left: 560,
          width: 620,
          textAlign: "left",
          opacity,
        }}
      >
        <div style={{ fontSize: 30, color: FG, fontWeight: 600 }}>{text}</div>
        {sub ? <div style={{ fontSize: 22, color: MUTED, marginTop: 6 }}>{sub}</div> : null}
      </div>
    </Sequence>
  );
};

const Matrix: React.FC<{
  origin: Pt;
  label: string;
  highlightRow?: number | null;
  filledRows?: number; // 已有输出结果的行数（输出矩阵用）
  color: string;
  appearFrame: number;
}> = ({ origin, label, highlightRow, filledRows = N_TOKENS, color, appearFrame }) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const appear = spring({ frame: frame - appearFrame, fps, config: { damping: 20 } });
  return (
    <div
      style={{
        position: "absolute",
        left: origin.x,
        top: origin.y - 50,
        opacity: Math.max(0, Math.min(1, appear)),
      }}
    >
      <div style={{ fontSize: 24, color: MUTED, marginBottom: 10 }}>
        <Latex tex={`${label} \\; [n \\times d_{\\text{hidden}}]`} fontSize={24} />
      </div>
      <div style={{ display: "flex", flexDirection: "column", gap: GAP }}>
        {Array.from({ length: N_TOKENS }).map((_, row) => {
          const visible = row < filledRows;
          const hl = highlightRow === row;
          return (
            <div key={row} style={{ display: "flex", alignItems: "center", gap: 12 }}>
              <div
                style={{
                  display: "flex",
                  gap: GAP,
                  opacity: visible ? 1 : 0.18,
                  outline: hl ? `2px solid ${color}` : "none",
                  outlineOffset: 3,
                  boxShadow: hl ? `0 0 16px ${color}` : "none",
                  borderRadius: 6,
                }}
              >
                {Array.from({ length: HIDDEN }).map((_, col) => (
                  <div
                    key={col}
                    style={{
                      width: CELL,
                      height: CELL,
                      borderRadius: 5,
                      background: visible ? color : THEME.mantle,
                      border: `1px solid ${visible ? color : THEME.track}`,
                    }}
                  />
                ))}
              </div>
              <div style={{ fontSize: 20, color: MUTED, width: 56 }}>
                <Latex tex={row === 0 ? "x_{0}" : `x_{${row}}`} fontSize={20} />
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
};

const ExpertCard: React.FC<{
  e: number;
  active: boolean;
  appearFrame: number;
  weight?: number;
  showFusedPipeline: boolean;
  pipelineProgress: number; // 0..1
  showOutput: boolean;
}> = ({ e, active, appearFrame, weight, showFusedPipeline, pipelineProgress, showOutput }) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const appear = spring({ frame: frame - appearFrame, fps, config: { damping: 20 } });
  const color = active ? EXPERT_COLORS[e] : EXPERT_DIM;
  const op = active ? 1 : 0.35;
  const stages = [
    { name: "GEMM1 w13", w: 0.42 },
    { name: "swiglu", w: 0.16 },
    { name: "GEMM2 w2", w: 0.42 },
  ];
  let acc = 0;
  return (
    <div
      style={{
        position: "absolute",
        left: EXPERT_X,
        top: EXPERT_Y + e * EXPERT_GAP,
        width: EXPERT_W,
        height: EXPERT_H,
        borderRadius: 14,
        background: THEME.mantle,
        border: `2px solid ${color}`,
        boxShadow: active ? `0 0 24px ${color}55` : "none",
        padding: "8px 16px",
        opacity: Math.max(0, Math.min(1, appear)) * op,
      }}
    >
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
        <div style={{ fontSize: 24, fontWeight: 700, color: active ? color : MUTED }}>
          Expert {e}
        </div>
        {active && weight !== undefined ? (
          <div
            style={{
              fontSize: 18,
              color: BG,
              background: color,
              borderRadius: 8,
              padding: "2px 10px",
              fontWeight: 700,
            }}
          >
            w = {weight}
          </div>
        ) : null}
      </div>
      {active && showFusedPipeline ? (
        <div style={{ marginTop: 4 }}>
          {stages.map((s) => {
            const start = acc;
            acc += s.w;
            const local = Math.max(0, Math.min(1, (pipelineProgress - start) / s.w));
            return (
              <div key={s.name} style={{ marginTop: 3 }}>
                <div style={{ fontSize: 14, color: MUTED, marginBottom: 1 }}>{s.name}</div>
                <div style={{ height: 6, background: THEME.track, borderRadius: 3 }}>
                  <div
                    style={{
                      width: `${local * 100}%`,
                      height: "100%",
                      background: color,
                      borderRadius: 3,
                    }}
                  />
                </div>
              </div>
            );
          })}
          {showOutput ? (
            <div style={{ marginTop: 2 }}>
              <Latex
                tex={`\\Rightarrow\\ \\mathrm{out} = \\mathrm{Expert}_{${e}}(x_{${TOKEN_ROW}})`}
                color={color}
                fontSize={14}
              />
            </div>
          ) : null}
        </div>
      ) : null}
      {active && !showFusedPipeline && weight !== undefined ? (
        <div style={{ fontSize: 18, color: MUTED, marginTop: 6 }}>
          topk 选中 · weight = {weight}
        </div>
      ) : null}
      {!active ? (
        <div style={{ fontSize: 18, color: MUTED, marginTop: 6 }}>未选中</div>
      ) : null}
    </div>
  );
};

const FlyingRow: React.FC<{
  from: Pt;
  to: Pt;
  bend: number;
  t: number; // 0..1
  color: string;
  scale?: number;
  label?: string;
  opacity?: number;
}> = ({ from, to, bend, t, color, scale = 0.6, label, opacity = 1 }) => {
  const ctrl = {
    x: (from.x + to.x) / 2,
    y: (from.y + to.y) / 2 - bend,
  };
  const p = quad(from, ctrl, to, t);
  // 平滑淡入/淡出：避免标签和整行在飞行中突然出现/消失（闪烁）
  const labelFade = Math.max(0, Math.min(1, (t - 0.5) / 0.15));
  const rowFade = 1 - Math.max(0, (t - 0.78) / 0.22);
  return (
    <div
      style={{
        position: "absolute",
        left: p.x,
        top: p.y,
        transform: `translate(-50%, -50%) scale(${scale})`,
        opacity: opacity * rowFade,
      }}
    >
      <div style={{ display: "flex", gap: 3 }}>
        {Array.from({ length: HIDDEN }).map((_, i) => (
          <div
            key={i}
            style={{
              width: 22,
              height: 22,
              borderRadius: 3,
              background: color,
              border: `1px solid ${color}`,
            }}
          />
        ))}
      </div>
      {label ? (
        <div
          style={{
            fontSize: 20,
            color: FG,
            textAlign: "center",
            marginTop: 4,
            textShadow: THEME.textShadow,
            whiteSpace: "nowrap",
            opacity: labelFade,
          }}
        >
          {label}
        </div>
      ) : null}
    </div>
  );
};

const Curves: React.FC<{
  pairs: { e: number; color: string }[];
  bend: number;
  dash?: boolean;
  opacity?: number;
}> = ({
  pairs,
  bend,
  dash,
  opacity = 1,
}) => (
  <svg
    style={{ position: "absolute", inset: 0, width: "100%", height: "100%", opacity }}
    viewBox="0 0 1920 1080"
  >
    {pairs.map(({ e, color }) => {
      const from = tokenAnchor(TOKEN_ROW);
      const to = expertAnchor(e);
      const ctrl = { x: (from.x + to.x) / 2, y: (from.y + to.y) / 2 - bend };
      return (
        <path
          key={e}
          d={quadPath(from, ctrl, to)}
          stroke={color}
          strokeWidth={3}
          fill="none"
          opacity={0.55}
          strokeDasharray={dash ? "10 8" : undefined}
        />
      );
    })}
  </svg>
);

const markerId = (color: string) => `arrow-${color.replace("#", "")}`;

const ArrowedCurves: React.FC<{
  pairs: { e: number; color: string }[];
  bend: number;
  grow: number; // 0..1，箭头沿路径画出的进度
  from: "token" | "expert";
  approxLen: number;
  opacity?: number;
}> = ({ pairs, bend, grow, from, approxLen, opacity = 1 }) => (
  <svg
    style={{ position: "absolute", inset: 0, width: "100%", height: "100%", opacity }}
    viewBox="0 0 1920 1080"
  >
    <defs>
      {pairs.map(({ e, color }) => (
        <marker
          key={e}
          id={markerId(color)}
          viewBox="0 0 10 10"
          refX="8"
          refY="5"
          markerWidth="7"
          markerHeight="7"
          orient="auto-start-reverse"
        >
          <path d="M 0 0 L 10 5 L 0 10 z" fill={color} />
        </marker>
      ))}
    </defs>
    {pairs.map(({ e, color }) => {
      const p0 = from === "token" ? tokenAnchor(TOKEN_ROW) : expertAnchor(e);
      const p2 = from === "token" ? expertAnchor(e) : outAnchor(TOKEN_ROW);
      const ctrl = { x: (p0.x + p2.x) / 2, y: (p0.y + p2.y) / 2 - bend };
      const drawn = Math.max(0, Math.min(1, grow));
      return (
        <g key={e}>
          <path
            d={quadPath(p0, ctrl, p2)}
            stroke={color}
            strokeWidth={4}
            fill="none"
            opacity={0.9}
            strokeDasharray={`${approxLen} ${approxLen}`}
            strokeDashoffset={`${approxLen * (1 - drawn)}`}
          />
          {drawn >= 1 ? (
            <path
              d={quadPath(p0, ctrl, p2)}
              stroke={color}
              strokeWidth={4}
              fill="none"
              opacity={0.9}
              markerEnd={`url(#${markerId(color)})`}
            />
          ) : null}
        </g>
      );
    })}
  </svg>
);

const KernelFrame: React.FC<{ opacity: number }> = ({ opacity }) => (
  <div
    style={{
      position: "absolute",
      left: EXPERT_X - 30,
      top: EXPERT_Y - 74,
      width: EXPERT_W + 60,
      height: 3 * EXPERT_GAP + EXPERT_H + 118,
      border: `3px dashed ${FG}`,
      borderRadius: 18,
      opacity: opacity * 0.9,
      pointerEvents: "none",
    }}
  >
    <div
      style={{
        position: "absolute",
        bottom: 6,
        left: 0,
        width: "100%",
        textAlign: "center",
        fontSize: 15,
        color: MUTED,
        whiteSpace: "nowrap",
      }}
    >
      fused_moe · 单个持久 kernel · 中间激活不写回 HBM
    </div>
  </div>
);

const StageBadge: React.FC<{
  x: number;
  y: number;
  label: string;
  sub: string;
  color: string;
  opacity: number;
}> = ({ x, y, label, sub, color, opacity }) => (
  <div
    style={{
      position: "absolute",
      left: x,
      top: y,
      transform: "translate(-50%, -50%)",
      opacity,
      textAlign: "center",
    }}
  >
    <div
      style={{
        fontSize: 34,
        fontWeight: 800,
        color: BG,
        background: color,
        borderRadius: 999,
        padding: "6px 28px",
        letterSpacing: 2,
        boxShadow: `0 0 24px ${color}88`,
      }}
    >
      {label}
    </div>
    <div style={{ fontSize: 20, color: MUTED, marginTop: 6 }}>{sub}</div>
  </div>
);

const Equation: React.FC<{ opacity: number }> = ({ opacity }) => (
  <div style={{ position: "absolute", left: 90, top: 990, opacity }}>
    <Latex
      tex={`y_{1} = 0.5\\,E_{0}(x_{1}) + 0.3\\,E_{1}(x_{1}) + 0.2\\,E_{3}(x_{1})`}
      fontSize={30}
    />
    <div style={{ marginTop: 10 }}>
      <Latex
        tex={`\\text{一般形式：}\\quad y_{t} = \\sum_{i \\in \\mathcal{E}_{t}} w_{t,i} \\cdot \\mathrm{Expert}_{i}(x_{t})`}
        color={MUTED}
        fontSize={22}
      />
    </div>
  </div>
);

const RouterScene: React.FC = () => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const fr = frame - SR[0]; // router 场景局部帧
  const fadeIn = Math.min(1, fr / 12);
  const fadeOut = Math.max(0, Math.min(1, 1 - Math.max(0, frame - (SR[1] - 15)) / 15));
  const topkFlash = fr > 50 ? 0.5 + 0.5 * Math.sin(fr / 6) : 0;

  const TOKEN_X = 250;
  const TOKEN_Y = 470;
  const GATE_X = 760;
  const GATE_Y = 440;
  const BAR_X = 1120;
  const BAR_W = 260;
  const BAR_Y0 = 320;
  const BAR_STEP = 115;

  return (
    <div style={{ opacity: fadeIn * fadeOut }}>
      {/* token 行（router 场景专用，独立于主输入矩阵） */}
      <div style={{ position: "absolute", left: TOKEN_X, top: TOKEN_Y - 44 }}>
        <Latex tex={`x_{${TOKEN_ROW}}`} color={TOKEN_COLOR} fontSize={24} />
      </div>
      <div style={{ position: "absolute", left: TOKEN_X, top: TOKEN_Y, display: "flex", gap: GAP }}>
        {Array.from({ length: HIDDEN }).map((_, c) => (
          <div
            key={c}
            style={{
              width: CELL,
              height: CELL,
              borderRadius: 5,
              background: TOKEN_COLOR,
              border: `1px solid ${TOKEN_COLOR}`,
            }}
          />
        ))}
      </div>

      {/* gate 块 */}
      <div
        style={{
          position: "absolute",
          left: GATE_X,
          top: GATE_Y,
          width: 150,
          height: 90,
          borderRadius: 12,
          background: THEME.mantle,
          border: `2px solid ${GATE_COLOR}`,
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          flexDirection: "column",
        }}
      >
        <div style={{ fontSize: 26, fontWeight: 700, color: GATE_COLOR }}>gate</div>
        <div style={{ fontSize: 18, color: MUTED }}>router</div>
      </div>

      {/* 连接线：token → gate → 各打分条 */}
      <svg style={{ position: "absolute", inset: 0, width: "100%", height: "100%" }} viewBox="0 0 1920 1080">
        <line x1={TOKEN_X + HIDDEN * (CELL + GAP) + 6} y1={TOKEN_Y + CELL / 2} x2={GATE_X - 6} y2={GATE_Y + 45} stroke={GATE_COLOR} strokeWidth={3} opacity={0.7} />
        {GATE_SCORES.map((_, e) => (
          <line
            key={e}
            x1={GATE_X + 156}
            y1={GATE_Y + 45}
            x2={BAR_X - 90}
            y2={BAR_Y0 + e * BAR_STEP + 11}
            stroke={fr > 50 && !ACTIVE_EXPERTS.includes(e) ? EXPERT_DIM : EXPERT_COLORS[e]}
            strokeWidth={fr > 50 && ACTIVE_EXPERTS.includes(e) ? 4 : 2}
            opacity={fr > 50 ? (ACTIVE_EXPERTS.includes(e) ? 0.9 : 0.25) : 0.45}
          />
        ))}
      </svg>

      {/* 打分条 */}
      {GATE_SCORES.map((score, e) => {
        const active = ACTIVE_EXPERTS.includes(e);
        const grow = spring({ frame: fr - 20 - e * 8, fps, config: { damping: 20 } });
        const dim = fr > 50 && !active;
        const weight = active ? WEIGHTS[ACTIVE_EXPERTS.indexOf(e)] : undefined;
        return (
          <div
            key={e}
            style={{
              position: "absolute",
              left: BAR_X - 90,
              top: BAR_Y0 + e * BAR_STEP - 14,
              display: "flex",
              alignItems: "center",
              gap: 14,
              opacity: dim ? 0.3 : 1,
            }}
          >
            <div style={{ fontSize: 24, color: dim ? MUTED : FG, width: 90, fontWeight: 600 }}>
              Expert {e}
            </div>
            <div
              style={{
                width: BAR_W,
                height: 22,
                background: THEME.track,
                borderRadius: 11,
                overflow: "hidden",
              }}
            >
              <div
                style={{
                  width: Math.max(0, grow) * (score / Math.max(...GATE_SCORES)) * BAR_W,
                  height: "100%",
                  background: dim ? EXPERT_DIM : EXPERT_COLORS[e],
                  borderRadius: 11,
                  boxShadow: fr > 50 && active ? `0 0 ${10 + 10 * topkFlash}px ${EXPERT_COLORS[e]}` : "none",
                }}
              />
            </div>
            <div style={{ fontSize: 20, color: MUTED, width: 56 }}>
              <Latex tex={`s_{${e}}`} fontSize={20} />
            </div>
            {fr > 78 && active ? (
              <Latex tex={`w = ${weight}`} color={EXPERT_COLORS[e]} fontSize={24} />
            ) : null}
            {fr > 78 && !active ? (
              <div style={{ fontSize: 20, color: MUTED }}>未进 topk</div>
            ) : null}
          </div>
        );
      })}

      {fr > 50 && fr < 78 ? (
        <div
          style={{
            position: "absolute",
            left: BAR_X - 90,
            top: BAR_Y0 + 4 * BAR_STEP + 30,
            fontSize: 26,
            color: FG,
            fontWeight: 700,
          }}
        >
          TopK：取分数最高的 3 个专家 → softmax → w
        </div>
      ) : null}
    </div>
  );
};

// ------------------------------------------------------------- main ----

export const FusedMoE: React.FC = () => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();

  // ---- scene-local frames
  const fRouter = frame - S2[0];
  const fDispatch = frame - S3[0];
  const fKernel = frame - S4[0];
  const fCombine = frame - S5[0];
  const fEnd = frame - S6[0];

  // S2: expert cards appear（与虚线同帧：虚线表示 token→专家的 topk 索引关系，需要卡片在场）
  const expertsAppear = S2[0];
  const lineGrow = Math.max(0, Math.min(1, fRouter / 30));

  // S3: three copies fly to experts, staggered
  const flight = Math.max(0, Math.min(1, fDispatch / 45));

  // S4: fused kernel progress
  const kernelProgress = Math.max(0, Math.min(1, fKernel / 150));
  const showFused = fKernel > 0;
  const stageOut = kernelProgress >= 1;

  // S5: outputs fly back with weight, staggered
  const backT = Math.max(0, Math.min(1, fCombine / 60));
  const sumIn = Math.max(0, Math.min(1, (fCombine - 50) / 30));

  // S6: other tokens ghost in, output fills
  const otherRows = fEnd > 0;
  const outRows = otherRows
    ? Math.max(1, Math.round(interpolate(fEnd, [0, 60], [1, N_TOKENS], { extrapolateRight: "clamp" })))
    : 0;
  const equationOpacity = Math.max(0, Math.min(1, (fCombine - 70) / 20));

  const activePairs = ACTIVE_EXPERTS.map((e) => ({ e, color: EXPERT_COLORS[e] }));

  return (
    <AbsoluteFill style={{ background: BG, fontFamily: THEME.fontFamily }}>
      <Title
        text="FusedMoE：两个融合算子"
        sub="① pre_dispatch（dispatch + 量化 + topk 索引）→ ② fused_moe（GEMM1 + swiglu + GEMM2 + combine）"
      />

      {/* ---- S1+S2: 输入矩阵（Router 场景结束后才出现，两场景零重叠） ---- */}
      <Matrix
        origin={{ x: INPUT_X, y: INPUT_Y }}
        label="输入 X"
        highlightRow={TOKEN_ROW}
        color={TOKEN_COLOR}
        appearFrame={S2[0]}
      />

      {/* ---- 输出矩阵 ---- */}
      <Matrix
        origin={{ x: OUTPUT_X, y: OUTPUT_Y }}
        label="输出 Y"
        filledRows={outRows}
        color={OUT_COLOR}
        appearFrame={S5[0]}
      />

      {/* ---- SR: Router 打分 + TopK ---- */}
      {frame >= SR[0] && frame < S2[0] ? <RouterScene /> : null}

      {/* ---- 专家卡 ---- */}
      {Array.from({ length: 4 }).map((_, e) => (
        <ExpertCard
          key={e}
          e={e}
          active={ACTIVE_EXPERTS.includes(e)}
          appearFrame={expertsAppear}
          weight={ACTIVE_EXPERTS.includes(e) ? WEIGHTS[ACTIVE_EXPERTS.indexOf(e)] : undefined}
          showFusedPipeline={showFused}
          pipelineProgress={kernelProgress}
          showOutput={stageOut}
        />
      ))}

      {/* ---- S4 起算子② 的 kernel 边框：强调"全部专家计算在一个持久 kernel 内" ---- */}
      {showFused ? <KernelFrame opacity={Math.min(1, fKernel / 20)} /> : null}

      {/* ---- S2: router 虚线（topk 索引关系；dispatch 开始后即淡出，由实线箭头接管） ---- */}
      {fRouter > 0 && fCombine < 0 ? (
        <Curves
          pairs={activePairs}
          bend={140}
          dash
          opacity={Math.max(0, Math.min(1, 1 - fDispatch / 15))}
        />
      ) : null}

      {/* ---- S3: dispatch 实线箭头 + 标记（S4 结束前淡出，先于 combine 消失） ---- */}
      {fDispatch > 0 && fCombine < 0 ? (
        <>
          <ArrowedCurves
            pairs={activePairs}
            bend={140}
            grow={Math.max(0, Math.min(1, fDispatch / 25))}
            from="token"
            approxLen={780}
            opacity={Math.max(0, Math.min(1, 1 - (fCombine + 40) / 30))}
          />
          <StageBadge
            x={840}
            y={320}
            label="① pre_dispatch"
            sub="算子①：token 副本 → 各专家（FP8 量化 + topk 索引）"
            color={TOKEN_COLOR}
            opacity={Math.max(0, Math.min(1, (fDispatch / 15) * Math.max(0, Math.min(1, 1 - (fCombine + 40) / 30))))}
          />
        </>
      ) : null}

      {/* ---- S5: combine 实线箭头 + 标记 ---- */}
      {fCombine > 0 && backT < 1 ? (
        <>
          <ArrowedCurves
            pairs={activePairs}
            bend={-160}
            grow={Math.max(0, Math.min(1, fCombine / 25))}
            from="expert"
            approxLen={760}
          />
          <StageBadge
            x={840}
            y={640}
            label="combine"
            sub="各专家输出 × wᵢ 加权求和 → y[1]"
            color={OUT_COLOR}
            opacity={Math.max(0, Math.min(1, fCombine / 15))}
          />
        </>
      ) : null}

      {/* ---- S3: pre_dispatch：token 拷贝飞向专家 ---- */}
      {fDispatch > 0 && flight < 1
        ? ACTIVE_EXPERTS.map((e, i) => {
            const t = Math.max(0, Math.min(1, (fDispatch - i * 8) / 45));
            return (
              <FlyingRow
                key={e}
                from={tokenAnchor(TOKEN_ROW)}
                to={expertAnchor(e)}
                bend={140}
                t={t}
                color={EXPERT_COLORS[e]}
                label={`x[${TOKEN_ROW}] 副本（FP8 + UE8M0 scale）`}
              />
            );
          })
        : null}

      {/* ---- S5: 各专家输出带权重飞回输出第 1 行 ---- */}
      {fCombine > 0 && backT < 1
        ? ACTIVE_EXPERTS.map((e, i) => {
            const t = Math.max(0, Math.min(1, (fCombine - i * 8) / 55));
            return (
              <FlyingRow
                key={e}
                from={expertAnchor(e)}
                to={outAnchor(TOKEN_ROW)}
                bend={-160}
                t={t}
                color={EXPERT_COLORS[e]}
                scale={0.5}
                label={`× ${WEIGHTS[i]}`}
              />
            );
          })
        : null}

      {/* 加权求和写入输出的第 1 行 */}
      {sumIn > 0 ? (
        <div
          style={{
            position: "absolute",
            left: OUTPUT_X,
            top: OUTPUT_Y + TOKEN_ROW * ROW_H - 6,
            opacity: sumIn,
          }}
        >
          <div
            style={{
              display: "flex",
              gap: GAP,
              outline: `3px solid ${OUT_COLOR}`,
              outlineOffset: 4,
              borderRadius: 8,
              boxShadow: `0 0 ${20 * sumIn}px ${OUT_COLOR}`,
            }}
          >
            {Array.from({ length: HIDDEN }).map((_, c) => (
              <div
                key={c}
                style={{
                  width: CELL,
                  height: CELL,
                  borderRadius: 5,
                  background: OUT_COLOR,
                  opacity: 0.25 + 0.75 * sumIn,
                }}
              />
            ))}
          </div>
          <div style={{ marginTop: 4, marginLeft: 4 }}>
            <Latex
              tex={`y_{1} = \\sum_{i} w_{i} \\cdot \\mathrm{Expert}_{i}(x_{1})`}
              color={OUT_COLOR}
              fontSize={24}
            />
          </div>
        </div>
      ) : null}

      <Equation opacity={equationOpacity} />

      {/* ---- captions ---- */}
      <Caption
        from={S1[0]}
        durationInFrames={SR[0] - S1[0]}
        text="MoE 计算 = Router（选专家）+ 专家计算"
        sub="第一步：Router 为 x[1] 选出要用的专家"
      />
      <Caption
        from={SR[0]}
        durationInFrames={S2[0] - SR[0]}
        text={<span>Router (gate)：<Latex tex={`\\mathrm{gate}(x_{${TOKEN_ROW}})`} fontSize={30} /> 对所有专家打分 → TopK 选 3 个 → softmax 得 w</span>}
        sub="gate 打分是普通 kernel；topk_idx / topk_weights 就是它的输出"
      />
      <Caption
        from={S2[0]}
        durationInFrames={S3[0] - S2[0]}
        text={<span>Router / TopK：<Latex tex={`x_{${TOKEN_ROW}} \\rightarrow \\mathrm{Expert}\\ 0,\\ 1,\\ 3`} fontSize={30} /></span>}
        sub="每个 token 复制到 top-k 个专家上分别计算（权重不同 → 结果不同）"
      />
      <Caption
        from={S3[0]}
        durationInFrames={S4[0] - S3[0]}
        text={<span>算子① <Latex tex={`\\texttt{pre\\_dispatch}`} fontSize={30} />：dispatch + FP8 量化 + <Latex tex={`\\mathrm{topk\\ idx}`} fontSize={30} /></span>}
        sub="token 留在原地不重排，只有 topk_idx 索引表 —— 专家“反向查表”来读"
      />
      <Caption
        from={S4[0]}
        durationInFrames={S5[0] - S4[0]}
        text={<span>算子② <Latex tex={`\\texttt{fused\\_moe}`} fontSize={30} />：GEMM1 → swiglu → GEMM2 → combine 全融合</span>}
        sub="激活结果不写回 HBM，中间留在片上；无 expert 分桶、无中间 kernel"
      />
      <Caption
        from={S5[0]}
        durationInFrames={S6[0] - S5[0]}
        text={<span>Combine：各专家输出 <Latex tex={`\\times w_{i}`} fontSize={30} />，加权求和写回 <Latex tex={`y_{${TOKEN_ROW}}`} fontSize={30} /></span>}
        sub="通过 SymmBuffer 跨 rank 累加 —— combine 融在写回阶段"
      />
      <Caption
        from={S6[0]}
        durationInFrames={960 - S6[0]}
        text="整个 MoE 层只剩 3 个 kernel：topk → pre_dispatch → fused_moe"
        sub="其它 token 同样并行处理；输出仍是 n 行 × hidden，与输入同形"
      />
    </AbsoluteFill>
  );
};
