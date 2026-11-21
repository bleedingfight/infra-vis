import React from "react";
import {
  AbsoluteFill,
  Sequence,
  interpolate,
  spring,
  useCurrentFrame,
  useVideoConfig,
} from "remotion";
import "katex/dist/katex.min.css";
import katex from "katex";
import { THEME } from "../../../../lib/theme";

// ---------------------------------------------------------------------------
// 调色板：统一从 lib/theme 取
// ---------------------------------------------------------------------------
const C = {
  bg: THEME.bg,
  fg: THEME.fg,
  muted: THEME.muted,
  surface: THEME.surface,
  border: THEME.border,
  diffStroke: THEME.diffStroke,
  diffFill: THEME.diffFill,
  kBlue: THEME.kBlue,
  vGreen: THEME.vGreen,
  qPurple: THEME.qPurple,
  decay: THEME.decay,
  hot: THEME.hot,
};

export const FPS = 30;
// 场景帧数：骨架 240 / 短卷积 270 / Mamba 330 / GDN 400 / KDA 360 / 总结 300
const SCENE = [240, 270, 330, 400, 360, 300];
export const TOTAL_FRAMES = SCENE.reduce((a, b) => a + b, 0);

// ---------------------------------------------------------------------------
// 通用工具与组件
// ---------------------------------------------------------------------------
const clamp01 = (f: number, a: number, b: number) =>
  interpolate(f, [a, b], [0, 1], {
    extrapolateLeft: "clamp",
    extrapolateRight: "clamp",
  });

const ease = (f: number, a: number, b: number) => {
  const t = clamp01(f, a, b);
  return 1 - Math.pow(1 - t, 3);
};

const Title: React.FC<{ text: string; sub?: React.ReactNode }> = ({
  text,
  sub,
}) => (
  <div style={{ textAlign: "center" }}>
    <div style={{ fontSize: 52, fontWeight: 700, color: C.fg }}>{text}</div>
    {sub ? (
      <div style={{ fontSize: 26, color: C.muted, marginTop: 8 }}>{sub}</div>
    ) : null}
  </div>
);

/** LaTeX 公式（KaTeX 渲染） */
const Tex: React.FC<{
  tex: string;
  size?: number;
  color?: string;
  inline?: boolean;
}> = ({ tex, size = 40, color, inline }) => (
  <div
    style={{
      fontSize: size,
      color: color ?? C.fg,
      ...(inline ? { display: "inline-block", verticalAlign: "middle" } : {}),
    }}
    dangerouslySetInnerHTML={{
      __html: katex.renderToString(tex, { throwOnError: false }),
    }}
  />
);

const SceneTitle: React.FC<{ text: string; sub?: React.ReactNode }> = ({
  text,
  sub,
}) => (
  <div style={{ position: "absolute", top: 48, left: 0, right: 0, textAlign: "center" }}>
    <Title text={text} sub={sub} />
  </div>
);

/** 底部字幕：lines 逐行延迟淡入（支持混排 JSX，可嵌 inline LaTeX） */
const Caption: React.FC<{ lines: React.ReactNode[]; start: number; gap?: number }> = ({
  lines,
  start,
  gap = 18,
}) => {
  const f = useCurrentFrame();
  return (
    <div
      style={{
        position: "absolute",
        bottom: 46,
        left: 0,
        right: 0,
        display: "flex",
        flexDirection: "column",
        alignItems: "center",
        gap: 10,
      }}
    >
      {lines.map((l, i) => {
        const o = ease(f, start + i * gap, start + i * gap + 14);
        return (
          <div
            key={i}
            style={{
              fontSize: i === 0 ? 34 : 27,
              fontWeight: i === 0 ? 700 : 400,
              color: i === 0 ? C.fg : C.muted,
              opacity: o,
              transform: `translateY(${(1 - o) * 10}px)`,
            }}
          >
            {l}
          </div>
        );
      })}
    </div>
  );
};

/** 流程节点方块 */
const Node: React.FC<{
  label: string;
  sub?: React.ReactNode;
  w?: number;
  accent?: boolean;
  small?: boolean;
  style?: React.CSSProperties;
}> = ({ label, sub, w = 360, accent, small, style }) => (
  <div
    style={{
      width: w,
      padding: small ? "10px 16px" : "16px 22px",
      borderRadius: 12,
      background: accent ? C.diffFill : C.surface,
      border: accent ? `2.5px dashed ${C.diffStroke}` : `1.5px solid ${C.border}`,
      boxShadow: accent ? `0 0 0 4px ${C.diffFill}55` : "none",
      textAlign: "center",
      ...style,
    }}
  >
    <div style={{ fontSize: small ? 20 : 24, fontWeight: 600, color: C.fg }}>
      {label}
    </div>
    {sub ? (
      <div style={{ fontSize: small ? 14 : 16, color: C.muted, marginTop: 4 }}>
        {sub}
      </div>
    ) : null}
  </div>
);

/** 状态矩阵网格。cells 显式给出（行优先），未给则用行列默认色 */
const Matrix: React.FC<{
  rows: number;
  cols: number;
  cell: number;
  opacityAt: (r: number, c: number, f: number) => number;
  colorAt?: (r: number, c: number) => string;
  rowLabel?: (r: number) => string;
}> = ({ rows, cols, cell, opacityAt, colorAt, rowLabel }) => {
  const f = useCurrentFrame();
  return (
    <div>
      {Array.from({ length: rows }).map((_, r) => (
        <div key={r} style={{ display: "flex", alignItems: "center" }}>
          {rowLabel ? (
            <div
              style={{
                width: 34,
                fontSize: 15,
                color: C.muted,
                textAlign: "right",
                paddingRight: 8,
              }}
            >
              {rowLabel(r)}
            </div>
          ) : null}
          {Array.from({ length: cols }).map((_, c) => (
            <div
              key={c}
              style={{
                width: cell,
                height: cell,
                margin: 2,
                borderRadius: 5,
                background: colorAt ? colorAt(r, c) : C.kBlue,
                opacity: Math.max(0.08, opacityAt(r, c, f)),
              }}
            />
          ))}
        </div>
      ))}
    </div>
  );
};

/** 竖直向量（k / v / 残差） */
const Vec: React.FC<{
  values: number[]; // 0~1 强度
  color: string;
  label?: string;
  cell?: number;
  start: number;
}> = ({ values, color, label, cell = 30, start }) => {
  const f = useCurrentFrame();
  const o = ease(f, start, start + 12);
  return (
    <div style={{ opacity: o, textAlign: "center" }}>
      {values.map((v, i) => (
        <div
          key={i}
          style={{
            width: cell,
            height: cell,
            margin: 2,
            borderRadius: 5,
            background: color,
            opacity: Math.max(0.1, v),
          }}
        />
      ))}
      {label ? (
        <div style={{ fontSize: 18, color, fontWeight: 700, marginTop: 6 }}>
          {label}
        </div>
      ) : null}
    </div>
  );
};

// ---------------------------------------------------------------------------
// Scene 1：统一骨架（三代共用）
// ---------------------------------------------------------------------------
const SkeletonScene: React.FC = () => {
  const f = useCurrentFrame();
  const { fps } = useVideoConfig();
  const nodes = [
    { label: "x_t（本 token 输入）", sub: "" },
    { label: "短卷积", sub: "depthwise causal conv，K=4 · 局部 token 混合" },
    {
      label: "投影层",
      sub: (
        <span>
          学习到的权重，动态生成 <Tex tex="q/k/v" size={16} inline /> ·{" "}
          <Tex tex="\beta" size={16} inline /> · 门控系数
        </span>
      ),
    },
    { label: "递归状态更新（带衰减的写入）", sub: "← 三代的区别全在这里", accent: true },
    { label: "输出门 + norm", sub: "sigmoid gate → FusedRMSNormGated" },
    { label: "o_proj → 残差 ⊕ → 输出", sub: "" },
  ];
  return (
    <AbsoluteFill style={{ background: C.bg }}>
      <SceneTitle text="同一个骨架，三代形态" sub="Mamba / GDN / KDA：用固定大小状态压缩历史，代替随长度增长的 KV cache" />
      <div
        style={{
          position: "absolute",
          top: 170,
          left: 0,
          right: 0,
          display: "flex",
          flexDirection: "column",
          alignItems: "center",
          gap: 18,
        }}
      >
        {nodes.map((n, i) => {
          const s = spring({ frame: f - i * 8, fps, config: { damping: 200 } });
          return (
            <div
              key={i}
              style={{
                opacity: s,
                transform: `translateY(${(1 - s) * 26}px)`,
                display: "flex",
                alignItems: "center",
                gap: 14,
              }}
            >
              {i > 0 ? (
                <div style={{ fontSize: 26, color: C.muted, width: 26 }}>↓</div>
              ) : null}
              <Node
                label={n.label}
                sub={n.sub || undefined}
                accent={n.accent}
                w={i === 3 ? 560 : 480}
              />
            </div>
          );
        })}
      </div>
      <Caption
        start={90}
        lines={[
          "骨架相同：卷积 → 投影 → 递归状态 → 输出门",
          "区别只在橙色虚线框内 —— 递归体如何「写入 / 遗忘」",
        ]}
      />
    </AbsoluteFill>
  );
};

// ---------------------------------------------------------------------------
// Scene 2：短卷积 —— 局部混合示意
// ---------------------------------------------------------------------------
const ConvScene: React.FC = () => {
  const f = useCurrentFrame();
  const tokens = ["x_{t-4}", "x_{t-3}", "x_{t-2}", "x_{t-1}", "x_t"];
  // 两个窗口位置：先算 out_{t-1}（覆盖 t-4..t-1），滑到 out_t（覆盖 t-3..t）
  const slideP = clamp01(f, 130, 175);
  const winW = 4 * 120 + 3 * 12;
  const winX = (pos: number) => pos * 132;
  const curWin = winX(1) + slideP * (winX(2) - winX(1));
  const outA = ease(f, 40, 60);
  const outB = ease(f, 175, 200);
  return (
    <AbsoluteFill style={{ background: C.bg }}>
      <SceneTitle
        text="短卷积：递归前的局部混合"
        sub="depthwise causal conv，K=4 —— 三代共用的第二级"
      />
      {/* token 序列 */}
      <div style={{ position: "absolute", top: 260, left: 0, right: 0, display: "flex", justifyContent: "center" }}>
        <div style={{ display: "flex", gap: 12 }}>
          {tokens.map((t, i) => (
            <div key={i}>
              <div
                style={{
                  width: 120,
                  height: 90,
                  borderRadius: 12,
                  background: C.surface,
                  border: `1.5px solid ${C.border}`,
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "center",
                  opacity: i === 0 ? 0.45 : 1,
                }}
              >
                <Tex tex={t} size={30} />
              </div>
              <div style={{ textAlign: "center", fontSize: 16, color: C.muted, marginTop: 30 }}>
                {["窗口外", "窗口内", "窗口内", "窗口内", "当前"][i]}
              </div>
            </div>
          ))}
        </div>
      </div>
      {/* 滑动窗口框 */}
      <div
        style={{
          position: "absolute",
          top: 246,
          left: `calc(50% - ${(5 * 132 - 12) / 2}px + ${curWin - 10}px)`,
          width: winW + 20,
          height: 116,
          border: `3px dashed ${C.diffStroke}`,
          borderRadius: 14,
          background: `${C.diffFill}66`,
        }}
      />
      {/* 窗口内权重标注 */}
      <div style={{ position: "absolute", top: 205, left: 0, right: 0, textAlign: "center" }}>
        <div
          style={{
            opacity: ease(f, 50, 75),
            fontSize: 20,
            color: C.diffStroke,
            fontWeight: 700,
          }}
        >
          窗口 = 当前 token + 前 3 个 token，逐通道独立 4 抽头滤波器{" "}
          <Tex tex="w_0,\, w_1,\, w_2,\, w_3" size={20} inline color={C.diffStroke} />
        </div>
      </div>
      {/* 输出 */}
      <div style={{ position: "absolute", top: 470, left: 0, right: 0, display: "flex", justifyContent: "center", gap: 60 }}>
        <div style={{ opacity: outA, display: "flex", alignItems: "center", gap: 14 }}>
          <Tex tex={"\\mathrm{out}_{t-1} = \\mathrm{SiLU}\\!\\Big(\\textstyle\\sum_{j=0}^{3} w_j\\, x_{t-4+j} + b\\Big)"} size={26} />
        </div>
        <div style={{ opacity: outB, display: "flex", alignItems: "center", gap: 14 }}>
          <Tex tex={"\\mathrm{out}_t = \\mathrm{SiLU}\\!\\Big(\\textstyle\\sum_{j=0}^{3} w_j\\, x_{t-3+j} + b\\Big)"} size={26} />
        </div>
      </div>
      {/* conv state */}
      <div style={{ position: "absolute", top: 600, left: 0, right: 0, display: "flex", justifyContent: "center", opacity: ease(f, 210, 240) }}>
        <Node
          label="conv state（缓存）= 最近 K-1 = 3 行原始输入"
          sub="下一个 token 的卷积要用原始输入算——存输出不行（已经过了 SiLU）"
          w={760}
        />
      </div>
      <Caption
        start={30}
        lines={[
          "为什么需要它：递归状态是低秩瓶颈，单步内 token 之间没有混合手段",
          "短卷积给每个通道补上「看前 3 个 token」的局部感受野，成本 O(dim×4)",
          "Mamba 遗产：GDN / KDA 原样保留（GDN 多一步 q/k L2Norm）",
        ]}
        gap={20}
      />
    </AbsoluteFill>
  );
};

// ---------------------------------------------------------------------------
// Scene 3：Mamba
// ---------------------------------------------------------------------------
const MambaScene: React.FC = () => {
  const f = useCurrentFrame();
  // 每列（状态通道）一个衰减率演示
  const colRates = [0.9, 0.75, 0.6, 0.45, 0.3, 0.5, 0.7, 0.85];
  const decayP = clamp01(f, 150, 230);
  return (
    <AbsoluteFill style={{ background: C.bg }}>
      <SceneTitle text="Mamba (S6)" sub="状态 = 压缩的特征摘要（不可寻址）" />
      {/* 左：mini 骨架 */}
      <div style={{ position: "absolute", left: 110, top: 190 }}>
        <Node label="RMSNorm" small w={230} />
        <Node label="in_proj 展开 D→2D" small w={230} style={{ marginTop: 10 }} />
        <Node label="conv K=4 → SiLU" small w={230} style={{ marginTop: 10 }} />
        <Node
          label="选择性 SSM (S6)"
          small
          accent
          w={230}
          style={{ marginTop: 10 }}
        />
        <Node label="SiLU 门 ⊙ → out_proj" small w={230} style={{ marginTop: 10 }} />
      </div>
      {/* 右：公式 + 状态 */}
      <div style={{ position: "absolute", left: 480, top: 200, right: 120 }}>
        <div style={{ display: "flex", alignItems: "baseline", gap: 40, marginBottom: 18 }}>
          <Tex tex="h_t = \bar{A}_t \odot h_{t-1} + \bar{B}_t\, x_t" size={40} />
          <Tex tex="y_t = C_t\, h_t" size={28} color={C.muted} />
        </div>
        <div style={{ display: "flex", alignItems: "flex-end", gap: 40 }}>
          {/* 衰减柱 */}
          <div style={{ display: "flex", alignItems: "flex-end", gap: 8, height: 90 }}>
            {colRates.map((r, i) => (
              <div
                key={i}
                style={{
                  width: 34,
                  height: Math.max(4, r * 84 * decayP + 4),
                  background: C.decay,
                  borderRadius: 4,
                  opacity: 0.85,
                }}
              />
            ))}
          </div>
          <Matrix
            rows={4}
            cols={8}
            cell={40}
            opacityAt={(r, c) =>
              Math.max(0.12, colRates[c] * (1 - 0.65 * decayP) + 0.1)
            }
            colorAt={(r, c) => (r % 2 ? C.decay : C.kBlue)}
          />
        </div>
        <div style={{ fontSize: 22, color: C.muted, marginTop: 14 }}>
          状态 <Tex tex="h" size={22} inline color={C.muted} />：
          <Tex tex="[\,\text{head\_dim},\ d_{\text{state}}\,]" size={22} inline color={C.muted} />
          ，<Tex tex="d_{\text{state}}" size={22} inline color={C.muted} /> 小而固定（典型 16~128）——每通道一份压缩的历史特征
        </div>
      </div>
      <Caption
        start={60}
        lines={[
          "A 项（衰减）+ B 项（写入）：新状态 = 衰减后的旧状态 + 当前输入",
          "选择性：Ā/B̄/C 每步由输入动态生成 —— 记什么忘什么是内容决定的",
          "遗忘粒度：per-channel 对角 A，每通道独立保持率；局限：无键值绑定，不可寻址",
        ]}
        gap={22}
      />
    </AbsoluteFill>
  );
};

// ---------------------------------------------------------------------------
// Scene 3：GDN —— delta rule 四步动画
// ---------------------------------------------------------------------------
const GdnScene: React.FC = () => {
  const f = useCurrentFrame();
  // 时间轴（场景内局部帧）：遗忘 60-120，寻址 130-190，残差 200-270，写回 280-360
  const forgetP = clamp01(f, 60, 120);
  const addrP = clamp01(f, 130, 190);
  const residP = clamp01(f, 200, 270);
  const writeP = clamp01(f, 280, 360);

  // 每行统一衰减（per-head 标量）：整体变暗
  const rowOp = (r: number) =>
    r === 0 ? 1 : 1 - 0.55 * forgetP; // 高亮行保持
  const written = writeP;
  return (
    <AbsoluteFill style={{ background: C.bg }}>
      <SceneTitle
        text="GDN（Gated DeltaNet）"
        sub={
          <span>
            状态 = 键值联想记忆：
            <Tex tex="S \in \mathbb{R}^{d_k \times d_v}" size={26} inline />
            ，k 是地址、v 是内容
          </span>
        }
      />
      {/* 左：公式 */}
      <div style={{ position: "absolute", left: 110, top: 210, width: 640 }}>
        <Tex
          tex="S_t = e^{g}\, S_{t-1} \;+\; \beta\,\bigl(v_t - S_{t-1}k_t\bigr)\,k_t^{\mathsf{T}}"
          size={38}
        />
        <div style={{ marginTop: 26, display: "flex", flexDirection: "column", gap: 12, fontSize: 24, color: C.fg }}>
          {[
            {
              t: "① 遗忘",
              tex: "e^{g}\\cdot S_{t-1}",
              d: "：g 为 per-head 标量，整个矩阵统一衰减",
            },
            { t: "② 寻址", tex: "S_{t-1}k_t", d: "：读出该地址已存的旧值" },
            {
              t: "③ 残差",
              tex: "v_t - S_{t-1}k_t",
              d: "：只写新东西（旧账先扣掉，幂等）",
            },
            {
              t: "④ 写回",
              tex: "\\beta\\,(\\cdot)\\,k_t^{\\mathsf{T}}",
              d: "：外积只沿 k 方向改状态",
            },
          ].map((s, i) => {
            const starts = [60, 130, 200, 280];
            const o = ease(f, starts[i], starts[i] + 14);
            return (
              <div key={i} style={{ opacity: o, display: "flex", gap: 12, alignItems: "baseline" }}>
                <span style={{ fontWeight: 700, color: C.diffStroke, width: 100 }}>{s.t}</span>
                <Tex tex={s.tex} size={24} inline />
                <span style={{ color: C.muted }}>{s.d}</span>
              </div>
            );
          })}
        </div>
      </div>
      {/* 右：矩阵动画 */}
      <div style={{ position: "absolute", right: 150, top: 200, display: "flex", gap: 26, alignItems: "center" }}>
        {/* k 向量（地址） */}
        <Vec
          values={[1, 0.15, 0.15, 0.15]}
          color={C.kBlue}
          label="k（地址）"
          start={120}
        />
        {/* S 矩阵：4 行 = 地址，5 列 = 内容 */}
        <Matrix
          rows={4}
          cols={5}
          cell={46}
          opacityAt={(r, c) => {
            if (written > 0 && r === 0) return 1;
            return rowOp(r);
          }}
          colorAt={(r, c) => {
            if (written > 0 && r === 0) return C.vGreen;
            return C.kBlue;
          }}
          rowLabel={(r) => `a${r}`}
        />
        {/* v 向量（内容） */}
        <div>
          <Vec
            values={[1, 0.85]}
            color={C.vGreen}
            label="v（内容）"
            cell={40}
            start={190}
          />
        </div>
      </div>
      {/* β 标尺 */}
      <div style={{ position: "absolute", right: 150, top: 520, display: "flex", alignItems: "center", gap: 12, opacity: ease(f, 280, 300) }}>
        <Tex tex="\beta =" size={22} inline />
        <div style={{ width: 220, height: 12, background: C.surface, border: `1px solid ${C.border}`, borderRadius: 6 }}>
          <div style={{ width: `${66 * writeP}%`, height: "100%", background: C.diffStroke, borderRadius: 6 }} />
        </div>
        <span style={{ fontSize: 20, color: C.muted }}>写入力度（sigmoid，per-head 标量）</span>
      </div>
      <Caption
        start={20}
        lines={[
          "delta rule：写之前先查旧账 —— 把旧答案从新内容里扣掉，只把差额写进去",
          "同一对 (k,v) 写两遍 = 写一遍（幂等），不再叠加污染",
        ]}
        gap={20}
      />
    </AbsoluteFill>
  );
};

// ---------------------------------------------------------------------------
// Scene 4：KDA —— per-K 向量门
// ---------------------------------------------------------------------------
const KdaScene: React.FC = () => {
  const f = useCurrentFrame();
  // 每行不同衰减率（per-K 向量门的核心演示）
  const rowRates = [0.92, 0.55, 0.78, 0.35];
  const forgetP = clamp01(f, 60, 130);
  const writeP = clamp01(f, 230, 320);
  return (
    <AbsoluteFill style={{ background: C.bg }}>
      <SceneTitle text="KDA（Kimi Delta Attention）" sub="遗忘门从 per-head 标量 → per-K 向量：每条记忆条目自己的保持率" />
      {/* 左：公式 + 对角阵 */}
      <div style={{ position: "absolute", left: 110, top: 210, width: 660 }}>
        <Tex
          tex="S_t = S_{t-1}\,\mathrm{diag}(e^{g}) \;+\; \beta\,\bigl(v_t - S_{t-1}k_t\bigr)\,k_t^{\mathsf{T}}"
          size={36}
        />
        <div style={{ fontSize: 22, color: C.muted, marginTop: 10 }}>
          <Tex tex="g \in \mathbb{R}^{d_k}" size={22} inline color={C.muted} />
          （每 head 一个 <Tex tex="d_k" size={22} inline color={C.muted} /> 维向量），右乘作用于地址轴
        </div>
        {/* per-row 衰减柱 */}
        <div style={{ marginTop: 26, display: "flex", flexDirection: "column", gap: 8 }}>
          {rowRates.map((r, i) => {
            const o = ease(f, 50 + i * 10, 70 + i * 10);
            return (
              <div key={i} style={{ display: "flex", alignItems: "center", gap: 10, opacity: o }}>
                <span style={{ fontSize: 18, color: C.muted, width: 40 }}>a{i}</span>
                <div style={{ width: 300, height: 14, background: C.surface, border: `1px solid ${C.border}`, borderRadius: 7 }}>
                  <div
                    style={{
                      width: `${r * 100 * forgetP}%`,
                      height: "100%",
                      background: C.decay,
                      borderRadius: 7,
                    }}
                  />
                </div>
                <span style={{ fontSize: 17, color: C.muted }}>保持率 {r.toFixed(2)}</span>
              </div>
            );
          })}
        </div>
        <div style={{ marginTop: 22, fontSize: 21, color: C.fg, opacity: ease(f, 150, 175) }}>
          K3 safe gate：<Tex tex="g = -5\cdot\sigma\!\big(e^{A}(a + b)\big)" size={21} inline />
          ，衰减率下界 <Tex tex="e^{-5} \approx 0.7\%" size={21} inline /> —— 防低精度一步清空状态
        </div>
      </div>
      {/* 右：矩阵（每行亮度按 rowRates 衰减，第 0 行最后被写入） */}
      <div style={{ position: "absolute", right: 150, top: 200, display: "flex", gap: 26, alignItems: "center" }}>
        <Vec values={[1, 0.15, 0.15, 0.15]} color={C.kBlue} label="k（地址）" start={200} />
        <Matrix
          rows={4}
          cols={5}
          cell={46}
          opacityAt={(r) => {
            if (writeP > 0 && r === 0) return 1;
            return Math.max(0.1, 1 - (1 - rowRates[r]) * forgetP - 0.45 * forgetP);
          }}
          colorAt={(r) => (writeP > 0 && r === 0 ? C.vGreen : C.kBlue)}
          rowLabel={(r) => `a${r}`}
        />
        <Vec values={[1, 0.85]} color={C.vGreen} label="v（内容）" cell={40} start={210} />
      </div>
      <Caption
        start={24}
        lines={[
          <span key="0">
            与 GDN 唯一的差异在遗忘项：<Tex tex="\operatorname{diag}(e^{g})" size={26} inline />{" "}
            是真对角阵（<Tex tex="d_k" size={24} inline /> 个自由度）
          </span>,
          <span key="1">
            写入项 <Tex tex="\beta\,(v_t - S_{t-1}k_t)\,k_t^{\mathsf{T}}" size={26} inline />{" "}
            与 GDN 完全一致 —— 所以两代能共用同一个 kernel 骨架
          </span>,
        ]}
        gap={20}
      />
    </AbsoluteFill>
  );
};

// ---------------------------------------------------------------------------
// Scene 5：三代总结
// ---------------------------------------------------------------------------
const SumScene: React.FC = () => {
  const f = useCurrentFrame();
  const cards = [
    {
      name: "Mamba (S6)",
      tex: "h_t = \\bar{A}_t \\odot h_{t-1} + \\bar{B}_t x_t",
      state: "状态 = 特征摘要（不可寻址）",
      gate: (
        <span>
          遗忘：per-channel 对角 <Tex tex="A" size={21} inline />
        </span>
      ),
      model: "Mamba / Mamba2 · Nemotron-H",
    },
    {
      name: "GDN",
      tex: "S_t = e^{g}\\,S_{t-1} + \\beta\\,(v_t - S_{t-1}k_t)\\,k_t^{\\mathsf{T}}",
      state: "状态 = 键值联想记忆（k 寻址）",
      gate: "遗忘：per-head 标量",
      model: "Qwen3-Next",
    },
    {
      name: "KDA",
      tex: "S_t = S_{t-1}\\,\\mathrm{diag}(e^{g}) + \\beta\\,(v_t - S_{t-1}k_t)\\,k_t^{\\mathsf{T}}",
      state: "状态 = 键值联想记忆（k 寻址）",
      gate: "遗忘：per-K 向量 + safe gate",
      model: "Kimi K2 / K3",
    },
  ];
  return (
    <AbsoluteFill style={{ background: C.bg }}>
      <SceneTitle text="三代对比" sub="骨架相同 · 差异集中在递归体（橙色框）" />
      <div style={{ position: "absolute", top: 200, left: 0, right: 0, display: "flex", justifyContent: "center", gap: 40 }}>
        {cards.map((c, i) => {
          const s = spring({ frame: f - i * 10, fps: FPS, config: { damping: 200 } });
          return (
            <div
              key={i}
              style={{
                width: 500,
                opacity: s,
                transform: `translateY(${(1 - s) * 30}px)`,
                background: C.surface,
                border: `1.5px solid ${C.border}`,
                borderRadius: 16,
                padding: "26px 30px",
              }}
            >
              <div style={{ fontSize: 32, fontWeight: 700, marginBottom: 14 }}>{c.name}</div>
              <div
                style={{
                  background: C.diffFill,
                  border: `2px dashed ${C.diffStroke}`,
                  borderRadius: 10,
                  padding: "16px 14px",
                  textAlign: "center",
                  marginBottom: 16,
                }}
              >
                <Tex tex={c.tex} size={22} />
              </div>
              <div style={{ fontSize: 21, color: C.fg, marginBottom: 8 }}>{c.state}</div>
              <div style={{ fontSize: 21, color: C.diffStroke, marginBottom: 8 }}>{c.gate}</div>
              <div style={{ fontSize: 19, color: C.muted }}>{c.model}</div>
            </div>
          );
        })}
      </div>
      <Caption
        start={90}
        lines={[
          "线性侧管「记」（恒定显存），注意力侧管「查」（精确检索）",
          <span key="1">
            演化 = 对角遗忘门的自由度不断提升：标量 →{" "}
            <Tex tex="d_k" size={27} inline /> 维向量
          </span>,
        ]}
        gap={20}
      />
    </AbsoluteFill>
  );
};

// ---------------------------------------------------------------------------
// 主合成：逐代切换
// ---------------------------------------------------------------------------
export const KdaEvolution: React.FC = () => {
  const starts: number[] = [];
  SCENE.reduce((acc, d) => {
    starts.push(acc);
    return acc + d;
  }, 0);
  const scenes = [SkeletonScene, ConvScene, MambaScene, GdnScene, KdaScene, SumScene];
  return (
    <AbsoluteFill style={{ background: C.bg }}>
      {scenes.map((Sc, i) => (
        <Sequence key={i} from={starts[i]} durationInFrames={SCENE[i]}>
          <SceneTransition>
            <Sc />
          </SceneTransition>
        </Sequence>
      ))}
    </AbsoluteFill>
  );
};

/** 场景切换：首尾 12 帧交叉淡入淡出 */
const SceneTransition: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const f = useCurrentFrame();
  return <AbsoluteFill style={{ opacity: Math.min(1, f / 10) }}>{children}</AbsoluteFill>;
};
