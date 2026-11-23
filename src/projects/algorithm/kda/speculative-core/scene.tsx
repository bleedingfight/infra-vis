import React from "react";
import {
  AbsoluteFill,
  Sequence,
  interpolate,
  useCurrentFrame,
} from "remotion";
import katex from "katex";
import "katex/dist/katex.min.css";
import { THEME } from "../../../../lib/theme";

// ---------------------------------------------------------------------------
// 调色板：颜色 = 产物溯源
//   紫  = TARGET 的产物（hidden / 分布 / 修正 token / bonus）
//   青  = DRAFT 的产物（草稿 token）
//   蓝  = 中性（上下文 / 已提交 token）
//   绿  = 接受      红 = 拒绝      灰 = 丢弃
// ---------------------------------------------------------------------------
const C = {
  bg: THEME.bg,
  fg: THEME.fg,
  muted: THEME.muted,
  surface: THEME.surface,
  border: THEME.border,
  mantle: THEME.mantle,
  target: THEME.target, // 紫
  draft: THEME.draft, // 青
  neutral: THEME.neutral, // 蓝
  dead: THEME.dead, // 灰
  hot: THEME.hot, // 红
  green: THEME.green, // 绿
  mauve: THEME.mauve,
  onAccent: THEME.onAccent,
  surfaceDraft: THEME.surfaceTeal,
  diffFill: THEME.diffFill,
  mono: THEME.fontFamilyMono,
};

export const FPS = 30;
// S0-S6 = 通用核心流程；S7-S12 = 四种方案的实现差异（同一个例子）
const SCENE = [280, 240, 460, 440, 440, 380, 340, 380, 440, 440, 440, 440, 340];
export const TOTAL_FRAMES = SCENE.reduce((a, b) => a + b, 0);

const clamp01 = (f: number, a: number, b: number) =>
  interpolate(f, [a, b], [0, 1], {
    extrapolateLeft: "clamp",
    extrapolateRight: "clamp",
  });
const ease = (f: number, a: number, b: number) => {
  const t = clamp01(f, a, b);
  return 1 - Math.pow(1 - t, 3);
};

// ---------------------------------------------------------------------------
// 数据（与讲解一致的 γ=4 例子）
// ---------------------------------------------------------------------------
const GAMMA = 4;
const PROMPT = ["今天", "天气", "真", "不错"];
const DRAFT = ["适合", "出去", "走走", "吧"];

type Cand = [string, number];
type Dist = { pos: number; draft: string | null; cands: Cand[] };

// p4..p8：target 在 5 个位置给出的「下一个 token」分布
const DISTS: Dist[] = [
  { pos: 4, draft: "适合", cands: [["适合", 0.71], ["可以", 0.13], ["宜", 0.06]] },
  { pos: 5, draft: "出去", cands: [["出去", 0.66], ["走走", 0.16], ["运动", 0.08]] },
  { pos: 6, draft: "走走", cands: [["散", 0.42], ["走走", 0.31], ["转", 0.12]] },
  { pos: 7, draft: "吧", cands: [["步", 0.55], ["走", 0.19], ["。", 0.10]] },
  { pos: 8, draft: null, cands: [["。", 0.48], ["！", 0.21], ["，", 0.09]] },
];

// ---------------------------------------------------------------------------
// 布局
// ---------------------------------------------------------------------------
const TOK_W = 72;
const TOK_PITCH = 88;
const TOK_Y = 196;
const SLOT_X = (i: number) => 572 + i * TOK_PITCH;

const PANEL_W = 180;
const PANEL_H = 168;
const PANEL_PITCH = 200;
const PANEL_X = (i: number) => 470 + i * PANEL_PITCH;
const PANEL_Y = 516;

// ---------------------------------------------------------------------------
// 绘制原语
// ---------------------------------------------------------------------------
const Tex: React.FC<{ tex: string; size?: number; color?: string }> = ({
  tex,
  size = 30,
  color,
}) => (
  <div
    style={{ fontSize: size, color: color ?? C.fg }}
    dangerouslySetInnerHTML={{
      __html: katex.renderToString(tex, { throwOnError: false }),
    }}
  />
);

const SceneTitle: React.FC<{ text: string; sub?: React.ReactNode }> = ({ text, sub }) => (
  <div style={{ position: "absolute", top: 44, left: 0, right: 0, textAlign: "center" }}>
    <div style={{ fontSize: 48, fontWeight: 700, color: C.fg }}>{text}</div>
    {sub ? <div style={{ fontSize: 23, color: C.muted, marginTop: 8 }}>{sub}</div> : null}
  </div>
);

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
        bottom: 40,
        left: 0,
        right: 0,
        display: "flex",
        flexDirection: "column",
        alignItems: "center",
        gap: 9,
      }}
    >
      {lines.map((l, i) => {
        const o = ease(f, start + i * gap, start + i * gap + 14);
        return (
          <div
            key={i}
            style={{
              fontSize: i === 0 ? 31 : 25,
              fontWeight: i === 0 ? 700 : 400,
              color: i === 0 ? C.fg : C.muted,
              opacity: o,
              transform: `translateY(${(1 - o) * 8}px)`,
            }}
          >
            {l}
          </div>
        );
      })}
    </div>
  );
};

/** 绝对定位的 token 块 */
const TokenBox: React.FC<{
  x: number;
  y: number;
  label: string;
  color: string;
  opacity?: number;
  scale?: number;
  strike?: boolean;
  badge?: string;
  glow?: number;
  w?: number;
  h?: number;
  fontSize?: number;
}> = ({
  x,
  y,
  label,
  color,
  opacity = 1,
  scale = 1,
  strike = false,
  badge,
  glow = 0,
  w = TOK_W,
  h = TOK_W,
  fontSize = 18,
}) => (
  <div
    style={{
      position: "absolute",
      left: x,
      top: y,
      width: w,
      height: h,
      borderRadius: 10,
      background: C.mantle,
      border: `2px solid ${color}`,
      display: "flex",
      flexDirection: "column",
      alignItems: "center",
      justifyContent: "center",
      opacity,
      transform: `scale(${scale})`,
      boxShadow: glow > 0.02 ? `0 0 ${20 * glow}px ${color}` : "none",
    }}
  >
    <div
      style={{
        fontSize,
        fontWeight: 800,
        color,
        textDecoration: strike ? "line-through" : "none",
        whiteSpace: "nowrap",
      }}
    >
      {label}
    </div>
    {badge ? (
      <div style={{ fontSize: 11, color: C.muted, marginTop: 1 }}>{badge}</div>
    ) : null}
  </div>
);

/** 概率分布面板：p{pos} + 草稿 token + 3 个候选条 + 判定 */
const Panel: React.FC<{
  x: number;
  y: number;
  dist: Dist;
  status: "accept" | "reject" | "discard" | null;
  statusIn: number;
  appear: number;
}> = ({ x, y, dist, status, statusIn, appear }) => {
  const border =
    status === "accept"
      ? C.green
      : status === "reject"
        ? C.hot
        : status === "discard"
          ? C.dead
          : C.border;
  const dimmed = status === "discard";
  const barColor = (rank: number) =>
    status === "accept" ? C.green : status === "reject" ? C.hot : rank === 0 ? C.target : C.dead;
  const icon = status === "accept" ? "✓" : status === "reject" ? "✗" : "—";
  return (
    <div
      style={{
        position: "absolute",
        left: x,
        top: y,
        width: PANEL_W,
        height: PANEL_H,
        borderRadius: 12,
        background: C.mantle,
        border: `2px solid ${border}`,
        padding: "10px 12px",
        opacity: appear * (dimmed ? 0.4 : 1),
        transform: `scale(${0.84 + 0.16 * appear})`,
        boxShadow:
          status === "accept"
            ? `0 0 16px ${C.green}55`
            : status === "reject"
              ? `0 0 16px ${C.hot}55`
              : "none",
      }}
    >
      <div
        style={{
          display: "flex",
          alignItems: "center",
          justifyContent: "space-between",
          marginBottom: 8,
        }}
      >
        <span style={{ fontSize: 15, fontWeight: 800, color: C.muted, fontFamily: C.mono }}>
          p{dist.pos}
        </span>
        <span style={{ fontSize: 12, color: C.draft }}>
          {dist.draft ? `草稿 ${dist.draft}` : "bonus"}
        </span>
        {status ? (
          <span
            style={{
              fontSize: 17,
              fontWeight: 900,
              color: status === "accept" ? C.green : status === "reject" ? C.hot : C.dead,
              opacity: statusIn,
            }}
          >
            {icon}
          </span>
        ) : (
          <span style={{ width: 15 }} />
        )}
      </div>
      {dist.cands.map(([tok, p], rank) => (
        <div key={rank} style={{ display: "flex", alignItems: "center", gap: 6, marginTop: 6 }}>
          <span
            style={{
              fontSize: 13,
              color: rank === 0 ? C.fg : C.muted,
              width: 36,
              textAlign: "right",
              fontFamily: C.mono,
            }}
          >
            {tok}
          </span>
          <div
            style={{
              flex: 1,
              height: 11,
              background: C.surface,
              borderRadius: 4,
              overflow: "hidden",
            }}
          >
            <div
              style={{
                width: `${(p / 0.8) * 100}%`,
                height: "100%",
                background: barColor(rank),
                borderRadius: 4,
              }}
            />
          </div>
          <span style={{ fontSize: 11, color: C.muted, width: 30, fontFamily: C.mono }}>
            {p.toFixed(2)}
          </span>
        </div>
      ))}
    </div>
  );
};

/** 全片共用 SVG marker（只挂一次） */
const SvgDefs: React.FC = () => (
  <svg width={0} height={0} style={{ position: "absolute" }}>
    <defs>
      {(
        [
          ["muted", C.muted],
          ["draft", C.draft],
          ["target", C.target],
          ["neutral", C.neutral],
          ["green", C.green],
          ["hot", C.hot],
          ["mauve", C.mauve],
        ] as [string, string][]
      ).map(([id, color]) => (
        <marker
          key={id}
          id={`ah-${id}`}
          markerWidth="9"
          markerHeight="9"
          refX="7"
          refY="3"
          orient="auto"
          markerUnits="userSpaceOnUse"
        >
          <path d="M0,0 L7,3 L0,6 Z" fill={color} />
        </marker>
      ))}
      {/* 大号生成箭头头（block → mask 填充方向） */}
      <marker
        id="ah-draft-big"
        markerWidth="22"
        markerHeight="22"
        refX="15"
        refY="7"
        orient="auto"
        markerUnits="userSpaceOnUse"
      >
        <path d="M0,0 L18,7 L0,14 Z" fill={C.draft} />
      </marker>
    </defs>
  </svg>
);

const ArrowSvg: React.FC<{ children: React.ReactNode }> = ({ children }) => (
  <svg
    style={{
      position: "absolute",
      inset: 0,
      width: "100%",
      height: "100%",
      pointerEvents: "none",
    }}
  >
    {children}
  </svg>
);

/** 右侧「关键属性」面板：逐条滑入 */
const PropsPanel: React.FC<{
  x: number;
  y: number;
  title: string;
  color: string;
  items: [string, string][];
  progress: number;
}> = ({ x, y, title, color, items, progress }) => (
  <div
    style={{
      position: "absolute",
      left: x,
      top: y,
      width: 470,
      background: C.mantle,
      border: `2px solid ${color}55`,
      borderRadius: 16,
      padding: "18px 22px",
    }}
  >
    <div style={{ fontSize: 21, fontWeight: 800, color, marginBottom: 14 }}>{title}</div>
    {items.map(([k, v], i) => {
      const t = clamp01(progress * items.length - i, 0, 1);
      return (
        <div
          key={k}
          style={{
            marginBottom: 12,
            opacity: t,
            transform: `translateX(${(1 - t) * 12}px)`,
          }}
        >
          <div style={{ fontSize: 13, color: C.muted }}>{k}</div>
          <div style={{ fontSize: 17, color: C.fg }}>{v}</div>
        </div>
      );
    })}
  </div>
);

// ---------------------------------------------------------------------------
// Scene 0：角色分工
// ---------------------------------------------------------------------------
const SystemScene: React.FC = () => {
  const f = useCurrentFrame();
  const o = (d: number) => ease(f, d, d + 24);

  const ModelCard: React.FC<{
    left: number;
    title: string;
    sub: string;
    color: string;
    bg: string;
    rows: string[];
    tag: string;
    delay: number;
  }> = ({ left, title, sub, color, bg, rows, tag, delay }) => (
    <div
      style={{
        position: "absolute",
        left,
        top: 230,
        width: 640,
        opacity: o(delay),
        transform: `translateY(${(1 - o(delay)) * 18}px)`,
      }}
    >
      <div
        style={{
          background: bg,
          border: `3px solid ${color}`,
          borderRadius: 18,
          padding: "22px 28px",
        }}
      >
        <div style={{ fontSize: 32, fontWeight: 800, color }}>{title}</div>
        <div style={{ fontSize: 17, color: C.muted, marginBottom: 14 }}>{sub}</div>
        <div style={{ fontSize: 19, lineHeight: 1.9, color: C.fg }}>
          {rows.map((r) => (
            <div key={r}>· {r}</div>
          ))}
        </div>
        <div
          style={{
            marginTop: 14,
            display: "inline-block",
            background: color,
            color: C.onAccent,
            borderRadius: 8,
            padding: "5px 14px",
            fontSize: 17,
            fontWeight: 700,
          }}
        >
          {tag}
        </div>
      </div>
    </div>
  );

  return (
    <AbsoluteFill style={{ background: C.bg }}>
      <SceneTitle
        text="角色分工：一个大模型，一个小模型"
        sub="TARGET 负责判，DRAFT 负责猜 —— 两者协作产出"
      />

      <ModelCard
        left={170}
        title="TARGET"
        sub="60-90 层大模型 · 答案以它为准"
        color={C.target}
        bg={C.surface}
        rows={["接收：token 序列 + 已提交上下文的 KV cache", "产生：每位置 hidden、logits（验证草稿 / 采样 bonus）"]}
        tag="每轮只前向 1 次（verify）"
        delay={40}
      />
      <ModelCard
        left={1110}
        title="DRAFT"
        sub="1 层小模型 · 共享 target 的 embed / lm_head"
        color={C.draft}
        bg={C.surfaceDraft}
        rows={["接收：上一 token 的 embedding + 上一步 hidden", "产生：草稿 token × γ、自己的 hidden"]}
        tag="每轮前向 γ 次（自回归）"
        delay={70}
      />

      <div
        style={{
          position: "absolute",
          top: 690,
          left: 0,
          right: 0,
          display: "flex",
          justifyContent: "center",
          gap: 160,
          opacity: o(110),
        }}
      >
        <div style={{ textAlign: "center" }}>
          <div style={{ fontSize: 34, color: C.target }}>⟶</div>
          <div style={{ fontSize: 16, color: C.target, fontWeight: 700 }}>hidden 交接</div>
        </div>
        <div style={{ textAlign: "center" }}>
          <div style={{ fontSize: 34, color: C.draft }}>⟵</div>
          <div style={{ fontSize: 16, color: C.draft, fontWeight: 700 }}>草稿 token（请求验证）</div>
        </div>
      </div>

      <Caption
        start={150}
        lines={[
          "draft 便宜但会错；target 昂贵但准 —— 投机解码让两者分工",
          "target 的并行前向，是后面所有加速的来源",
        ]}
      />
    </AbsoluteFill>
  );
};

// ---------------------------------------------------------------------------
// Scene 1：问题 —— 自回归串行
// ---------------------------------------------------------------------------
const ProblemScene: React.FC = () => {
  const f = useCurrentFrame();
  const rows = [
    { prefix: ["今天", "天气", "真", "不错"], out: "适合", at: 16 },
    { prefix: ["今天", "天气", "真", "不错", "适合"], out: "出去", at: 76 },
    { prefix: ["今天", "天气", "真", "不错", "适合", "出去"], out: "散", at: 136 },
  ];
  const endO = ease(f, 190, 215);

  return (
    <AbsoluteFill style={{ background: C.bg }}>
      <SceneTitle
        text="问题：自回归生成是串行的"
        sub="每产出一个 token，都要完整跑一次大模型 —— 长度越长越慢"
      />

      {rows.map((r, k) => {
        const y = 238 + k * 132;
        const rowO = ease(f, r.at, r.at + 16);
        const glow = Math.max(0, 1 - Math.abs(f - (r.at + 34)) / 22);
        const outO = ease(f, r.at + 30, r.at + 46);
        return (
          <div
            key={k}
            style={{
              position: "absolute",
              inset: 0,
              opacity: rowO,
              pointerEvents: "none",
            }}
          >
            {/* 跨行串行依赖：上一行生成的 token → 本行的输入序列（本行出现时才画，避免早于 token） */}
            {k >= 1 ? (
              <>
                <ArrowSvg>
                  <path
                    d={`M 989 ${y - 80} L 989 ${y - 40} L ${
                      160 + (r.prefix.length - 1) * 50 + 21
                    } ${y - 40} L ${160 + (r.prefix.length - 1) * 50 + 21} ${y - 4}`}
                    stroke={C.target}
                    strokeWidth={2.5}
                    strokeDasharray="8 5"
                    fill="none"
                    markerEnd="url(#ah-target)"
                  />
                </ArrowSvg>
              </>
            ) : null}
            {r.prefix.map((tok, j) => (
              <div
                key={j}
                style={{
                  position: "absolute",
                  left: 160 + j * 50,
                  top: y,
                  width: 42,
                  height: 42,
                  borderRadius: 8,
                  border: `2px solid ${C.neutral}`,
                  background: C.mantle,
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "center",
                  fontSize: 14,
                  fontWeight: 700,
                  color: C.neutral,
                }}
              >
                {tok}
              </div>
            ))}
            <ArrowSvg>
              <line
                x1={160 + r.prefix.length * 50 + 4}
                y1={y + 21}
                x2={700}
                y2={y + 21}
                stroke={C.muted}
                strokeWidth={2}
                markerEnd="url(#ah-muted)"
              />
              <line
                x1={894}
                y1={y + 21}
                x2={962}
                y2={y + 21}
                stroke={C.target}
                strokeWidth={2}
                opacity={outO}
                markerEnd="url(#ah-target)"
              />
            </ArrowSvg>
            <div
              style={{
                position: "absolute",
                left: 710,
                top: y - 17,
                width: 180,
                height: 76,
                borderRadius: 14,
                border: `2px solid ${C.target}`,
                background: C.surface,
                display: "flex",
                flexDirection: "column",
                alignItems: "center",
                justifyContent: "center",
                boxShadow: glow > 0.02 ? `0 0 ${26 * glow}px ${C.target}` : "none",
              }}
            >
              <div style={{ fontSize: 20, fontWeight: 800, color: C.target }}>TARGET</div>
              <div style={{ fontSize: 12, color: C.muted, fontFamily: C.mono }}>1× forward</div>
            </div>
            <div
              style={{
                position: "absolute",
                left: 968,
                top: y,
                width: 42,
                height: 42,
                borderRadius: 8,
                border: `2px solid ${C.target}`,
                background: C.mantle,
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
                fontSize: 14,
                fontWeight: 800,
                color: C.target,
                opacity: outO,
                transform: `scale(${0.6 + 0.4 * outO})`,
              }}
            >
              {r.out}
            </div>
          </div>
        );
      })}

      <div
        style={{
          position: "absolute",
          top: 660,
          left: 0,
          right: 0,
          textAlign: "center",
          opacity: endO,
          fontSize: 26,
          fontWeight: 700,
          color: C.fg,
        }}
      >
        3 个 token ={" "}
        <span style={{ color: C.target, fontWeight: 900 }}>3 次大模型前向</span>
      </div>

      <Caption
        start={60}
        lines={[
          "生成第 k+1 个 token 前，必须等第 k 个 token 算完",
          "自回归的串行依赖，是大模型推理慢的根源",
        ]}
      />
    </AbsoluteFill>
  );
};

// ---------------------------------------------------------------------------
// Scene 2：核心思想 —— 小模型猜，大模型并行验证
// ---------------------------------------------------------------------------
const IdeaScene: React.FC = () => {
  const f = useCurrentFrame();
  const boxO = ease(f, 10, 30);
  const tokO = (i: number) => ease(f, 40 + i * 8, 54 + i * 8);
  const arrowO = ease(f, 80, 110);
  const botO = ease(f, 140, 170);

  const BigBox: React.FC<{
    left: number;
    top: number;
    w: number;
    h: number;
    title: string;
    lines: string[];
    color: string;
    bg: string;
  }> = ({ left, top, w, h, title, lines, color, bg }) => (
    <div
      style={{
        position: "absolute",
        left,
        top,
        width: w,
        height: h,
        borderRadius: 18,
        background: bg,
        border: `3px solid ${color}`,
        display: "flex",
        flexDirection: "column",
        alignItems: "center",
        justifyContent: "center",
        opacity: boxO,
        transform: `scale(${0.9 + 0.1 * boxO})`,
        boxShadow: `0 0 24px ${color}55`,
      }}
    >
      <div style={{ fontSize: 30, fontWeight: 800, color }}>{title}</div>
      {lines.map((l, i) => (
        <div
          key={l}
          style={{
            fontSize: i === 0 ? 16 : 15,
            color: i === 0 ? C.muted : color,
            marginTop: i === 0 ? 6 : 10,
            fontFamily: i === 0 ? undefined : C.mono,
          }}
        >
          {l}
        </div>
      ))}
    </div>
  );

  return (
    <AbsoluteFill style={{ background: C.bg }}>
      <SceneTitle
        text="核心思想：小模型猜 γ 个，大模型一次并行验证"
        sub="把大模型的串行前向，换成「draft 猜测 + target 一次验证」"
      />

      <BigBox
        left={150}
        top={330}
        w={360}
        h={230}
        title="DRAFT"
        lines={["小 · 便宜", "× γ forward"]}
        color={C.draft}
        bg={C.surfaceDraft}
      />
      <BigBox
        left={1370}
        top={300}
        w={400}
        h={300}
        title="TARGET"
        lines={["大 · 昂贵", "× 1 forward", "验证 γ+1 个位置"]}
        color={C.target}
        bg={C.surface}
      />

      {DRAFT.map((tok, i) => {
        const o = tokO(i);
        return (
          <div
            key={tok}
            style={{
              position: "absolute",
              left: 596 + i * 96,
              top: 403,
              width: 84,
              height: 84,
              borderRadius: 12,
              background: C.mantle,
              border: `2px solid ${C.draft}`,
              display: "flex",
              flexDirection: "column",
              alignItems: "center",
              justifyContent: "center",
              opacity: o,
              transform: `scale(${0.7 + 0.3 * o})`,
            }}
          >
            <div style={{ fontSize: 19, fontWeight: 800, color: C.draft }}>{tok}</div>
            <div style={{ fontSize: 12, color: C.muted }}>d{i + 1}</div>
          </div>
        );
      })}

      <ArrowSvg>
        <line
          x1={514}
          y1={445}
          x2={590}
          y2={445}
          stroke={C.draft}
          strokeWidth={3}
          opacity={arrowO}
          markerEnd="url(#ah-draft)"
        />
        <line
          x1={982}
          y1={445}
          x2={1364}
          y2={445}
          stroke={C.target}
          strokeWidth={3}
          opacity={arrowO}
          markerEnd="url(#ah-target)"
        />
      </ArrowSvg>

      <div
        style={{
          position: "absolute",
          top: 566,
          left: 596,
          width: 384,
          textAlign: "center",
          fontSize: 18,
          color: C.muted,
          opacity: arrowO,
        }}
      >
        γ = {GAMMA} 个草稿
      </div>

      <div
        style={{
          position: "absolute",
          top: 660,
          left: 0,
          right: 0,
          textAlign: "center",
          opacity: botO,
          fontSize: 27,
          fontWeight: 700,
        }}
      >
        <span style={{ color: C.fg }}>1 次 target 前向 = 并行验证 </span>
        <span style={{ color: C.target, fontWeight: 900 }}>γ+1 个位置</span>
      </div>

      <Caption
        start={180}
        lines={[
          "draft 负责「猜」，target 负责「判」—— 猜错的部分由 target 修正",
          "关键：target 的并行前向，让 γ 个猜测只花 1 次大模型成本",
        ]}
      />
    </AbsoluteFill>
  );
};

// ---------------------------------------------------------------------------
// Scene 3：draft 阶段 —— 自回归猜 γ 个
// ---------------------------------------------------------------------------
const DraftScene: React.FC = () => {
  const f = useCurrentFrame();
  const STEP0 = 60;
  const STEP_DUR = 80;

  // 每个 step 分两拍：先「输入 token → DRAFT」；再「DRAFT → 输出 token」（箭头与 token 同时出现）
  const inAt = (i: number) => STEP0 + i * STEP_DUR;
  const outAt = (i: number) => inAt(i) + 32;
  const inT = (i: number) =>
    ease(f, inAt(i), inAt(i) + 12) * (1 - ease(f, outAt(i), outAt(i) + 12));
  // 输出箭头：出现后保持，但在下一步「框扩张」开始前就消失（该 token 已并入上下文）
  // 框扩张发生在 inAt(i+1)-24 起，故箭头须在此之前淡出
  const outT = (i: number) =>
    ease(f, outAt(i), outAt(i) + 12) *
    (i < GAMMA - 1 ? 1 - ease(f, inAt(i + 1) - 36, inAt(i + 1) - 24) : 1);
  const tokIn = (i: number) => ease(f, outAt(i), outAt(i) + 14);
  const pulse = (i: number) =>
    Math.max(0, 1 - Math.abs(f - (inAt(i) + 8)) / 14);
  const cnt = DRAFT.filter((_, i) => f >= outAt(i) + 6).length;
  const lastPulse = Math.max(...DRAFT.map((_, i) => pulse(i)), 0);

  // 上下文矩形框：初始圈住 4 个 prompt token，之后每生成一个就向右扩张把它圈进来
  const PAD = 8;
  const RECT_L = SLOT_X(0) - PAD;
  const RECT_TOP = TOK_Y - PAD;
  const RECT_H = TOK_W + 2 * PAD;
  const RECT_BOTTOM = RECT_TOP + RECT_H;
  // 生成第 i 个草稿时，框的右边界（包含前 i 个已生成 token）
  const rectR = (i: number) => SLOT_X(3 + i) + TOK_W + PAD;
  // 每步「输入箭头出现前」把框向右生长到位
  const growT = (i: number) => ease(f, inAt(i) - 24, inAt(i) - 6);
  let rectRight = rectR(0);
  for (let i = 1; i < GAMMA; i++) rectRight += (rectR(i) - rectR(i - 1)) * growT(i);
  const rectCX = (RECT_L + rectRight) / 2;
  const rectO = ease(f, 16, 36);

  // DRAFT 块及箭头锚点
  const BLOCK_L = 780;
  const BLOCK_W = 240;
  const BLOCK_TOP = 404;
  const BLOCK_H = 116;
  const inAnchorX = BLOCK_L + 100; // 输入从框底中点进入块的左上
  const outAnchorX = BLOCK_L + 180; // 输出从块的右上离开

  return (
    <AbsoluteFill style={{ background: C.bg }}>
      <SceneTitle
        text="① draft 阶段：自回归猜 γ 个"
        sub="小模型逐 token 生成草稿；每步只前向一次 draft"
      />

      <div
        style={{
          position: "absolute",
          top: TOK_Y - 28,
          left: 0,
          right: 0,
          textAlign: "center",
          fontSize: 15,
          color: C.muted,
          fontFamily: C.mono,
        }}
      >
        已提交上下文 · 从这里开始猜
      </div>

      {/* 上下文矩形框：随每步生成向右扩张，圈住「draft 看到的已提交上下文」 */}
      <div
        style={{
          position: "absolute",
          left: RECT_L,
          top: RECT_TOP,
          width: rectRight - RECT_L,
          height: RECT_H,
          borderRadius: 16,
          border: `2px dashed ${C.neutral}`,
          background: `${C.neutral}14`,
          boxSizing: "border-box",
          opacity: rectO,
        }}
      />

      {PROMPT.map((tok, i) => (
        <TokenBox
          key={`p${i}`}
          x={SLOT_X(i)}
          y={TOK_Y}
          label={tok}
          color={C.neutral}
          badge={`t${i}`}
        />
      ))}
      {DRAFT.map((tok, i) => {
        const t = tokIn(i);
        return (
          <TokenBox
            key={`d${i}`}
            x={SLOT_X(4 + i)}
            y={TOK_Y}
            label={tok}
            color={C.draft}
            badge={`d${i + 1}`}
            opacity={t}
            scale={0.6 + 0.4 * t}
            glow={pulse(i)}
          />
        );
      })}

      <div
        style={{
          position: "absolute",
          left: BLOCK_L,
          top: BLOCK_TOP,
          width: BLOCK_W,
          height: BLOCK_H,
          borderRadius: 16,
          background: C.surfaceDraft,
          border: `3px solid ${C.draft}`,
          display: "flex",
          flexDirection: "column",
          alignItems: "center",
          justifyContent: "center",
          boxShadow: `0 0 ${26 * lastPulse}px ${C.draft}`,
        }}
      >
        <div style={{ fontSize: 24, fontWeight: 800, color: C.draft }}>DRAFT</div>
        <div style={{ fontSize: 14, color: C.muted, marginTop: 4, fontFamily: C.mono }}>
          1 层小模型 · 便宜
        </div>
      </div>

      <ArrowSvg>
        {DRAFT.map((_, i) => {
          const it = inT(i);
          const ot = outT(i);
          return (
            <g key={i}>
              {it > 0.01 ? (
                <line
                  x1={rectCX}
                  y1={RECT_BOTTOM}
                  x2={inAnchorX}
                  y2={BLOCK_TOP}
                  stroke={C.neutral}
                  strokeWidth={3}
                  opacity={it}
                  markerEnd="url(#ah-neutral)"
                />
              ) : null}
              {ot > 0.01 ? (
                <line
                  x1={outAnchorX}
                  y1={BLOCK_TOP}
                  x2={SLOT_X(4 + i) + TOK_W / 2}
                  y2={TOK_Y + TOK_W + 3}
                  stroke={C.draft}
                  strokeWidth={3}
                  opacity={ot}
                  markerEnd="url(#ah-draft)"
                />
              ) : null}
            </g>
          );
        })}
      </ArrowSvg>

      <div
        style={{
          position: "absolute",
          top: 570,
          left: 0,
          right: 0,
          textAlign: "center",
          fontSize: 24,
          color: C.muted,
        }}
      >
        draft forward ×{" "}
        <span style={{ color: C.draft, fontWeight: 900, fontSize: 32 }}>{cnt}</span>
        <span style={{ fontSize: 20 }}> / {GAMMA}</span>
      </div>

      <Caption
        start={360}
        lines={[
          "draft 模型逐 token 猜出 γ 个草稿",
          "单步开销低 —— 但仍是 γ 次串行 forward",
        ]}
      />
    </AbsoluteFill>
  );
};

// ---------------------------------------------------------------------------
// Scene 4：verify 阶段 —— target 一次前向，5 个位置并行
// ---------------------------------------------------------------------------
const VerifyScene: React.FC = () => {
  const f = useCurrentFrame();
  const tgtIn = ease(f, 10, 30);
  const convO = ease(f, 25, 55);
  const panO = ease(f, 70, 92);
  const outO = ease(f, 116, 138);

  return (
    <AbsoluteFill style={{ background: C.bg }}>
      <SceneTitle
        text="② verify 阶段：target 一次前向"
        sub="8 个位置（4 上下文 + 4 草稿）并行送入大模型"
      />

      {PROMPT.map((tok, i) => (
        <TokenBox
          key={`p${i}`}
          x={SLOT_X(i)}
          y={TOK_Y}
          label={tok}
          color={C.neutral}
          badge={`t${i}`}
        />
      ))}
      {DRAFT.map((tok, i) => (
        <TokenBox
          key={`d${i}`}
          x={SLOT_X(4 + i)}
          y={TOK_Y}
          label={tok}
          color={C.draft}
          badge={`d${i + 1}`}
        />
      ))}
      <TokenBox
        x={SLOT_X(8)}
        y={TOK_Y}
        label="?"
        color={C.dead}
        badge="bonus"
        opacity={0.85}
      />

      <ArrowSvg>
        {Array.from({ length: 9 }).map((_, i) => (
          <line
            key={i}
            x1={SLOT_X(i) + TOK_W / 2}
            y1={TOK_Y + TOK_W + 3}
            x2={960 + (i - 4) * 30}
            y2={332}
            stroke={C.target}
            strokeWidth={2}
            opacity={convO}
            markerEnd="url(#ah-target)"
          />
        ))}
      </ArrowSvg>

      <div
        style={{
          position: "absolute",
          left: 760,
          top: 332,
          width: 400,
          height: 112,
          borderRadius: 16,
          background: C.surface,
          border: `3px solid ${C.target}`,
          display: "flex",
          flexDirection: "column",
          alignItems: "center",
          justifyContent: "center",
          opacity: tgtIn,
          transform: `scale(${0.9 + 0.1 * tgtIn})`,
          boxShadow: `0 0 22px ${C.target}66`,
        }}
      >
        <div style={{ fontSize: 28, fontWeight: 800, color: C.target }}>TARGET</div>
        <div style={{ fontSize: 15, color: C.muted, marginTop: 4, fontFamily: C.mono }}>
          1× forward · 60-90 层
        </div>
      </div>

      <ArrowSvg>
        {DISTS.map((_, i) => (
          <line
            key={i}
            x1={960}
            y1={444}
            x2={PANEL_X(i) + PANEL_W / 2}
            y2={PANEL_Y}
            stroke={C.target}
            strokeWidth={2}
            opacity={panO}
            markerEnd="url(#ah-target)"
          />
        ))}
      </ArrowSvg>

      {DISTS.map((d, i) => (
        <Panel key={i} x={PANEL_X(i)} y={PANEL_Y} dist={d} status={null} statusIn={0} appear={panO} />
      ))}

      <div
        style={{
          position: "absolute",
          top: 716,
          left: 0,
          right: 0,
          textAlign: "center",
          opacity: outO,
        }}
      >
        <span style={{ fontSize: 25, fontWeight: 800, color: C.target }}>1× target forward</span>
        <span style={{ fontSize: 22, color: C.muted }}>
          {" "}
          → 5 个位置的分布（p4..p8）同时算出
        </span>
      </div>

      <Caption
        start={150}
        lines={[
          "并行：所有位置共享同一次前向，草稿之间互不等待",
          "每个位置给出「下一个 token 的概率分布」，用于与草稿比对",
        ]}
      />
    </AbsoluteFill>
  );
};

// ---------------------------------------------------------------------------
// Scene 5：accept / reject —— 接受前缀 + 修正
// ---------------------------------------------------------------------------
type Status = "accept" | "reject" | "discard";
// 5 个分布 p4..p8 的判定：接受 d1/d2，p6 拒绝并修正，p7/p8 随截断丢弃
const STATUS: { status: Status; at: number }[] = [
  { status: "accept", at: 30 },
  { status: "accept", at: 70 },
  { status: "reject", at: 110 },
  { status: "discard", at: 190 },
  { status: "discard", at: 190 },
];

const AcceptScene: React.FC = () => {
  const f = useCurrentFrame();
  const corrO = ease(f, 150, 170);
  const calloutO = ease(f, 196, 220);
  const sumO = ease(f, 250, 272);

  return (
    <AbsoluteFill style={{ background: C.bg }}>
      <SceneTitle
        text="③ accept / reject：接受最长匹配前缀"
        sub="逐位比对草稿与 target 的 argmax；首个不一致处截断并修正"
      />

      {PROMPT.map((tok, i) => (
        <TokenBox
          key={`p${i}`}
          x={SLOT_X(i)}
          y={TOK_Y}
          label={tok}
          color={C.neutral}
          badge={`t${i}`}
          opacity={0.65}
        />
      ))}
      {DRAFT.map((tok, i) => {
        const { status, at } = STATUS[i];
        const sIn = ease(f, at, at + 18);
        const color =
          status === "accept"
            ? C.green
            : status === "reject"
              ? C.hot
              : status === "discard"
                ? C.dead
                : C.draft;
        return (
          <TokenBox
            key={`d${i}`}
            x={SLOT_X(4 + i)}
            y={TOK_Y}
            label={tok}
            color={color}
            badge={`d${i + 1}`}
            opacity={status === "discard" ? 1 - 0.6 * sIn : 1}
            strike={status === "reject" && sIn > 0.4}
            glow={status === "accept" ? sIn : 0}
          />
        );
      })}

      {/* 修正 token：target 在 p6 的采样 */}
      <div
        style={{
          position: "absolute",
          left: SLOT_X(6) + 6,
          top: 292,
          opacity: corrO,
          transform: `scale(${0.6 + 0.4 * corrO})`,
          transformOrigin: "center top",
        }}
      >
        <div
          style={{
            width: 60,
            height: 56,
            borderRadius: 10,
            border: `2px dashed ${C.mauve}`,
            background: C.diffFill,
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            fontSize: 20,
            fontWeight: 900,
            color: C.mauve,
          }}
        >
          散
        </div>
        <div
          style={{
            fontSize: 12,
            color: C.mauve,
            textAlign: "center",
            marginTop: 2,
            fontWeight: 700,
          }}
        >
          修正
        </div>
      </div>
      <ArrowSvg>
        <line
          x1={SLOT_X(6) + TOK_W / 2}
          y1={TOK_Y + TOK_W + 2}
          x2={SLOT_X(6) + TOK_W / 2}
          y2={292}
          stroke={C.mauve}
          strokeWidth={2}
          strokeDasharray="6 5"
          opacity={corrO}
          markerEnd="url(#ah-mauve)"
        />
      </ArrowSvg>

      {DISTS.map((d, i) => {
        const { status, at } = STATUS[i];
        const sIn = ease(f, at, at + 18);
        return (
          <Panel
            key={i}
            x={PANEL_X(i)}
            y={PANEL_Y}
            dist={d}
            status={sIn > 0.01 ? status : null}
            statusIn={sIn}
            appear={1}
          />
        );
      })}

      {/* 为什么这样修正 */}
      <div
        style={{
          position: "absolute",
          left: 600,
          top: 372,
          width: 720,
          opacity: calloutO,
          background: C.diffFill,
          border: `2px dashed ${C.mauve}`,
          borderRadius: 14,
          padding: "12px 20px",
          fontSize: 19,
          lineHeight: 1.7,
          color: C.fg,
        }}
      >
        <b style={{ color: C.hot }}>✗ 草稿「走走」</b> 与 target argmax「散」不一致 → 截断
        <br />
        <b style={{ color: C.mauve }}>→ 从 p6 的分布重新采样得到「散」</b>
        ，d3 之后全部丢弃
      </div>

      <div
        style={{
          position: "absolute",
          top: 718,
          left: 0,
          right: 0,
          textAlign: "center",
          opacity: sumO,
        }}
      >
        <span style={{ fontSize: 26, fontWeight: 800, color: C.fg }}>接受 2 个 </span>
        <span style={{ fontSize: 22, color: C.green }}>(适合, 出去)</span>
        <span style={{ fontSize: 26, fontWeight: 800, color: C.fg }}> + 修正 1 个 </span>
        <span style={{ fontSize: 22, color: C.mauve }}>(散)</span>
        <span style={{ fontSize: 26, fontWeight: 800, color: C.fg }}> = 3 个 token</span>
      </div>

      <Caption
        start={290}
        lines={[
          "被接受的草稿直接转正；第一个不一致处用 target 的分布重新采样",
          "保底：全拒也至少前进 1 个 token（target 自己的采样）",
        ]}
      />
    </AbsoluteFill>
  );
};

// ---------------------------------------------------------------------------
// Scene 6：收益 + 总结
// ---------------------------------------------------------------------------
const GainScene: React.FC = () => {
  const f = useCurrentFrame();
  const bar1 = ease(f, 20, 60);
  const bar2 = ease(f, 64, 104);
  const formulaO = ease(f, 120, 150);
  const noteO = ease(f, 200, 230);
  const SCALE = 190; // px per T

  return (
    <AbsoluteFill style={{ background: C.bg }}>
      <SceneTitle
        text="收益：1 次大模型前向产出 3 个 token"
        sub="标准解码每个 token 都要一次 target 前向；投机解码把它摊薄"
      />

      <div style={{ position: "absolute", left: 240, top: 262, width: 760 }}>
        <div style={{ fontSize: 22, color: C.fg, fontWeight: 700, marginBottom: 10 }}>
          标准自回归
        </div>
        <div
          style={{
            height: 54,
            width: 3 * SCALE * bar1,
            background: C.target,
            borderRadius: 8,
            opacity: 0.9,
          }}
        />
        <div style={{ fontSize: 17, color: C.muted, marginTop: 8, fontFamily: C.mono }}>
          3 个 token = 3× target forward
        </div>
      </div>

      <div style={{ position: "absolute", left: 240, top: 440, width: 760 }}>
        <div style={{ fontSize: 22, color: C.fg, fontWeight: 700, marginBottom: 10 }}>
          投机解码
        </div>
        <div style={{ display: "flex", height: 54 }}>
          <div
            style={{
              width: 1 * SCALE * bar2,
              background: C.target,
              borderRadius: "8px 0 0 8px",
            }}
          />
          <div
            style={{
              width: 4 * 0.12 * SCALE * bar2,
              background: C.draft,
              borderRadius: "0 8px 8px 0",
            }}
          />
        </div>
        <div style={{ fontSize: 17, color: C.muted, marginTop: 8, fontFamily: C.mono }}>
          3 个 token = 1× target + 4× draft（draft 成本 ≈ 0.12× target）
        </div>
      </div>

      <div style={{ position: "absolute", left: 1160, top: 286, opacity: formulaO }}>
        <Tex tex="\mathbb{E}[L] = \frac{1 - \alpha^{\gamma+1}}{1 - \alpha}" size={36} />
        <div style={{ height: 18 }} />
        <Tex tex="S \approx \frac{\mathbb{E}[L]}{1 + \gamma\,c}" size={36} />
        <div style={{ fontSize: 16, color: C.muted, marginTop: 16, lineHeight: 1.8 }}>
          α：草稿接受率 · c：draft / target 成本比
          <br />
          γ=4、α=0.7 → E[L] ≈ 2.8
        </div>
      </div>

      <div
        style={{
          position: "absolute",
          top: 640,
          left: 0,
          right: 0,
          textAlign: "center",
          opacity: noteO,
          fontSize: 22,
          color: C.muted,
        }}
      >
        MTP / EAGLE / DFlash / DSpark = 上面的「draft」换成不同实现
      </div>

      <Caption
        start={60}
        lines={[
          "加速来自：target 的串行前向，被 draft 的并行猜测 + 一次验证替代",
          "draft 越准（α↑）、越小（c↓），加速越明显",
        ]}
      />
    </AbsoluteFill>
  );
};

// ---------------------------------------------------------------------------
// Scene 7：四种方案总览（对比表）
// ---------------------------------------------------------------------------
const OverviewScene: React.FC = () => {
  const f = useCurrentFrame();
  const COLS = ["方案", "草稿来源", "输入构造", "生成方式", "结构", "特殊点"];
  const ROW_COLORS = [C.mauve, C.draft, C.neutral, C.target];
  const ROWS = [
    ["MTP", "联合训练", "concat(hidden, embed)", "自回归链", "完整 block / depth", "自投机"],
    ["EAGLE", "独立 draft", "fc(cat(embed, hidden))", "特征级自回归", "1 decoder layer", "复用 LM head"],
    ["DFlash", "独立 draft", "<MASK> 占位", "并行（一次出块）", "多层特征注入", "滑动窗口"],
    ["DSpark", "独立 draft", "<MASK> + Markov", "并行 + 块内依赖", "多层特征注入", "planner / verify"],
  ];
  return (
    <AbsoluteFill style={{ background: C.bg }}>
      <SceneTitle
        text="四种方案：draft 的不同实现"
        sub="同一套核心流程，差异只在「草稿怎么产生」"
      />
      <div style={{ position: "absolute", left: 110, top: 220, width: 1700 }}>
        <div
          style={{
            display: "flex",
            borderBottom: `2px solid ${C.border}`,
            paddingBottom: 12,
          }}
        >
          {COLS.map((c, i) => (
            <div
              key={c}
              style={{
                width: i === 0 ? 180 : 304,
                fontSize: 19,
                fontWeight: 700,
                color: C.muted,
              }}
            >
              {c}
            </div>
          ))}
        </div>
        {ROWS.map((row, r) => {
          const o = ease(f, 40 + r * 34, 40 + r * 34 + 20);
          return (
            <div
              key={r}
              style={{
                display: "flex",
                padding: "18px 0",
                borderBottom: `1px solid ${C.border}`,
                opacity: o,
                transform: `translateY(${(1 - o) * 12}px)`,
              }}
            >
              {row.map((cell, i) => (
                <div
                  key={i}
                  style={{
                    width: i === 0 ? 180 : 304,
                    fontSize: i === 0 ? 26 : 18,
                    fontWeight: i === 0 ? 900 : 400,
                    color: i === 0 ? ROW_COLORS[r] : C.fg,
                    fontFamily: i === 0 ? undefined : C.mono,
                  }}
                >
                  {cell}
                </div>
              ))}
            </div>
          );
        })}
      </div>
      <Caption
        start={210}
        lines={[
          "MTP 联合训练；EAGLE / DFlash / DSpark 独立 draft",
          "生成方式：MTP / EAGLE 串行 → DFlash / DSpark 并行",
        ]}
      />
    </AbsoluteFill>
  );
};

// ---------------------------------------------------------------------------
// Scene 8：MTP —— 联合训练的深度链
// ---------------------------------------------------------------------------
const MTPScene: React.FC = () => {
  const f = useCurrentFrame();
  const rows = [
    { in: "不错", out: "适合", d: 1 },
    { in: "适合", out: "出去", d: 2 },
    { in: "出去", out: "走走", d: 3 },
    { in: "走走", out: "吧", d: 4 },
  ];
  return (
    <AbsoluteFill style={{ background: C.bg }}>
      <SceneTitle
        text="MTP：联合训练的深度链"
        sub="每个 depth 一个完整 transformer block，串行预测未来第 k 个 token"
      />

      {/* 左侧串行链标识 */}
      <div
        style={{
          position: "absolute",
          left: 92,
          top: 200,
          height: 4 * 148 - 60,
          width: 4,
          background: `${C.mauve}33`,
          borderRadius: 2,
        }}
      />

      {rows.map((r, k) => {
        const y = 180 + k * 148;
        const o = ease(f, 30 + k * 62, 30 + k * 62 + 20);
        return (
          <div key={k} style={{ position: "absolute", inset: 0, opacity: o }}>
            {/* 跨行串行依赖：上一步输出的 token → 下一步的 embed 输入 */}
            {k >= 1 ? (
              <>
                <ArrowSvg>
                  <line
                    x1={933}
                    y1={256 + (k - 1) * 148}
                    x2={366}
                    y2={182 + k * 148}
                    stroke={C.mauve}
                    strokeWidth={3}
                    strokeDasharray="9 6"
                    markerEnd="url(#ah-mauve)"
                  />
                </ArrowSvg>
              </>
            ) : null}
            <div
              style={{
                position: "absolute",
                left: 84,
                top: y + 34,
                width: 20,
                height: 20,
                borderRadius: "50%",
                border: `2px solid ${C.mauve}`,
                background: C.bg,
              }}
            />
            <div
              style={{
                position: "absolute",
                left: 118,
                top: y + 32,
                fontSize: 15,
                color: C.muted,
                fontFamily: C.mono,
              }}
            >
              depth {r.d}
            </div>
            <div
              style={{
                position: "absolute",
                left: 216,
                top: y + 2,
                width: 300,
                height: 80,
                borderRadius: 12,
                background: C.diffFill,
                border: `2px dashed ${C.mauve}`,
                display: "flex",
                flexDirection: "column",
                alignItems: "center",
                justifyContent: "center",
              }}
            >
              <div style={{ fontSize: 16, color: C.mauve, fontFamily: C.mono }}>
                hidden ⊕ embed({r.in})
              </div>
              <div style={{ fontSize: 13, color: C.muted }}>concat → FC</div>
            </div>
            <ArrowSvg>
              <line
                x1={520}
                y1={y + 42}
                x2={562}
                y2={y + 42}
                stroke={C.mauve}
                strokeWidth={2.5}
                markerEnd="url(#ah-mauve)"
              />
              <line
                x1={850}
                y1={y + 42}
                x2={882}
                y2={y + 42}
                stroke={C.target}
                strokeWidth={2.5}
                markerEnd="url(#ah-target)"
              />
            </ArrowSvg>
            <div
              style={{
                position: "absolute",
                left: 566,
                top: y,
                width: 280,
                height: 88,
                borderRadius: 14,
                background: C.surface,
                border: `3px solid ${C.target}`,
                display: "flex",
                flexDirection: "column",
                alignItems: "center",
                justifyContent: "center",
                boxShadow: `0 0 18px ${C.target}44`,
              }}
            >
              <div style={{ fontSize: 21, fontWeight: 800, color: C.target }}>
                MTP Block_{r.d}
              </div>
              <div style={{ fontSize: 13, color: C.muted, fontFamily: C.mono }}>
                完整 transformer
              </div>
            </div>
            <div
              style={{
                position: "absolute",
                left: 888,
                top: y + 10,
                width: 90,
                height: 66,
                borderRadius: 10,
                background: C.mantle,
                border: `2px solid ${C.target}`,
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
                fontSize: 21,
                fontWeight: 800,
                color: C.target,
              }}
            >
              {r.out}
            </div>
          </div>
        );
      })}

      <PropsPanel
        x={1060}
        y={200}
        title="关键属性"
        color={C.mauve}
        progress={ease(f, 170, 250)}
        items={[
          ["草稿来源", "与主模型联合训练（自投机）"],
          ["输入", "concat(RMSNorm(h), RMSNorm(embed))"],
          ["生成", "自回归"],
          ["结构", "每个 depth 一个完整 block"],
          ["共享", "embedding + LM head"],
        ]}
      />

      <Caption
        start={340}
        lines={[
          "本例：适合 → 出去 → 走走 → 吧",
          "优点：草稿与主模型分布天然一致；代价：每 depth 一个完整 block，必须串行",
        ]}
      />
    </AbsoluteFill>
  );
};

// ---------------------------------------------------------------------------
// Scene 9：EAGLE —— 1 层 draft + 特征级自回归
// ---------------------------------------------------------------------------
const EAGLEScene: React.FC = () => {
  const f = useCurrentFrame();
  const steps = [
    { in: "不错", out: "适合" },
    { in: "适合", out: "出去" },
    { in: "出去", out: "走走" },
    { in: "走走", out: "吧" },
  ];
  return (
    <AbsoluteFill style={{ background: C.bg }}>
      <SceneTitle
        text="EAGLE：1 层 draft + 特征级自回归"
        sub="独立训练的小 draft，1 个 decoder layer，复用 target 的 LM head"
      />

      <div
        style={{
          position: "absolute",
          left: 92,
          top: 200,
          height: 4 * 148 - 60,
          width: 4,
          background: `${C.draft}33`,
          borderRadius: 2,
        }}
      />

      {steps.map((s, k) => {
        const y = 180 + k * 148;
        const o = ease(f, 30 + k * 62, 30 + k * 62 + 20);
        return (
          <div key={k} style={{ position: "absolute", inset: 0, opacity: o }}>
            {/* 跨行串行依赖：上一步输出的 token → 下一步的 embed 输入 */}
            {k >= 1 ? (
              <>
                <ArrowSvg>
                  <line
                    x1={1085}
                    y1={256 + (k - 1) * 148}
                    x2={350}
                    y2={182 + k * 148}
                    stroke={C.draft}
                    strokeWidth={3}
                    strokeDasharray="9 6"
                    markerEnd="url(#ah-draft)"
                  />
                </ArrowSvg>
              </>
            ) : null}
            <div
              style={{
                position: "absolute",
                left: 84,
                top: y + 34,
                width: 20,
                height: 20,
                borderRadius: "50%",
                border: `2px solid ${C.draft}`,
                background: C.bg,
              }}
            />
            <div
              style={{
                position: "absolute",
                left: 118,
                top: y + 32,
                fontSize: 15,
                color: C.muted,
                fontFamily: C.mono,
              }}
            >
              step {k + 1}
            </div>
            <div
              style={{
                position: "absolute",
                left: 210,
                top: y + 2,
                width: 280,
                height: 80,
                borderRadius: 12,
                background: C.diffFill,
                border: `2px dashed ${C.draft}`,
                display: "flex",
                flexDirection: "column",
                alignItems: "center",
                justifyContent: "center",
              }}
            >
              <div style={{ fontSize: 16, color: C.draft, fontFamily: C.mono }}>
                embed({s.in}) ⊕ hidden
              </div>
              <div style={{ fontSize: 13, color: C.muted }}>concat → fc</div>
            </div>
            <ArrowSvg>
              <line
                x1={494}
                y1={y + 42}
                x2={530}
                y2={y + 42}
                stroke={C.draft}
                strokeWidth={2.5}
                markerEnd="url(#ah-draft)"
              />
              <line
                x1={780}
                y1={y + 42}
                x2={816}
                y2={y + 42}
                stroke={C.target}
                strokeWidth={2.5}
                markerEnd="url(#ah-target)"
              />
              <line
                x1={1000}
                y1={y + 42}
                x2={1036}
                y2={y + 42}
                stroke={C.target}
                strokeWidth={2.5}
                markerEnd="url(#ah-target)"
              />
            </ArrowSvg>
            <div
              style={{
                position: "absolute",
                left: 534,
                top: y,
                width: 244,
                height: 88,
                borderRadius: 14,
                background: C.surfaceDraft,
                border: `3px solid ${C.draft}`,
                display: "flex",
                flexDirection: "column",
                alignItems: "center",
                justifyContent: "center",
                boxShadow: `0 0 18px ${C.draft}44`,
              }}
            >
              <div style={{ fontSize: 20, fontWeight: 800, color: C.draft }}>
                1 decoder layer
              </div>
              <div style={{ fontSize: 13, color: C.muted, fontFamily: C.mono }}>
                轻量 draft
              </div>
            </div>
            <div
              style={{
                position: "absolute",
                left: 820,
                top: y + 16,
                width: 176,
                height: 56,
                borderRadius: 10,
                background: C.surface,
                border: `2px solid ${C.target}`,
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
                fontSize: 16,
                fontWeight: 700,
                color: C.target,
              }}
            >
              LM head (复用)
            </div>
            <div
              style={{
                position: "absolute",
                left: 1040,
                top: y + 10,
                width: 90,
                height: 66,
                borderRadius: 10,
                background: C.mantle,
                border: `2px solid ${C.target}`,
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
                fontSize: 21,
                fontWeight: 800,
                color: C.target,
              }}
            >
              {s.out}
            </div>
          </div>
        );
      })}

      <PropsPanel
        x={1200}
        y={200}
        title="关键属性"
        color={C.draft}
        progress={ease(f, 170, 250)}
        items={[
          ["草稿来源", "独立 draft（target 冻结）"],
          ["输入", "fc(cat(embed(t), hidden))"],
          ["生成", "特征级自回归"],
          ["结构", "1 个 decoder layer"],
          ["共享", "复用 target 的 LM head"],
        ]}
      />

      <Caption
        start={340}
        lines={[
          "本例：适合 → 出去 → 走走 → 吧",
          "对比 MTP：块更轻（1 层）+ 草稿独立训练，但依赖仍是串行",
        ]}
      />
    </AbsoluteFill>
  );
};

// ---------------------------------------------------------------------------
// Scene 10：DFlash —— mask 并行草稿
// ---------------------------------------------------------------------------
const DFlashScene: React.FC = () => {
  const f = useCurrentFrame();
  const ctxO = ease(f, 16, 36);
  const maskO = (i: number) => ease(f, 36 + i * 8, 36 + i * 8 + 14);
  const arrowO = ease(f, 80, 100) * (1 - ease(f, 128, 144));
  const boxO = ease(f, 90, 112);
  // 4 个 token 同时起飞（并行填充，不分先后）
  const fillT = (_i: number) => ease(f, 150, 174);
  // block → mask 的生成箭头：输入箭头消失后出现
  const genArrowO = ease(f, 146, 168);

  // context + M1..M4 五个槽位；4 个 token 从 block 顶部飞入 M1..M4，替换 MASK
  const IN_X = [710, 814, 918, 1022, 1126];
  const TOK_X = [814, 918, 1022, 1126];

  return (
    <AbsoluteFill style={{ background: C.bg }}>
      <SceneTitle
        text="DFlash：mask 并行草稿"
        sub="整个 block 用 <MASK> 占位，一次 forward 同时填充 γ 个位置"
      />

      {/* 输入行：context */}
      <div
        style={{
          position: "absolute",
          left: IN_X[0],
          top: 160,
          width: 84,
          height: 76,
          borderRadius: 10,
          border: `2px solid ${C.neutral}`,
          background: C.mantle,
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          fontSize: 16,
          fontWeight: 800,
          color: C.neutral,
          opacity: ctxO,
        }}
      >
        context
      </div>
      {/* M1..M4 占位：token 飞入后淡出 */}
      {DRAFT.map((_, i) => {
        const ft = fillT(i);
        return (
          <div
            key={i}
            style={{
              position: "absolute",
              left: IN_X[i + 1],
              top: 160,
              width: 84,
              height: 76,
              borderRadius: 10,
              border: `2px dashed ${C.dead}`,
              background: C.surface,
              display: "flex",
              flexDirection: "column",
              alignItems: "center",
              justifyContent: "center",
              opacity: maskO(i) * (1 - ft),
            }}
          >
            <div style={{ fontSize: 14, fontWeight: 700, color: C.muted, fontFamily: C.mono }}>
              MASK
            </div>
            <div style={{ fontSize: 11, color: C.muted }}>d{i + 1}</div>
          </div>
        );
      })}

      {/* 输入 → block（token 飞行前淡出） */}
      <ArrowSvg>
        <line
          x1={960}
          y1={238}
          x2={960}
          y2={358}
          stroke={C.target}
          strokeWidth={3}
          opacity={arrowO}
          markerEnd="url(#ah-target)"
        />
      </ArrowSvg>
      <div
        style={{
          position: "absolute",
          top: 288,
          left: 990,
          fontSize: 16,
          color: C.target,
          fontWeight: 700,
          opacity: arrowO,
        }}
      >
        1× forward
      </div>

      {/* DFlash block */}
      <div
        style={{
          position: "absolute",
          left: 680,
          top: 360,
          width: 560,
          height: 120,
          borderRadius: 18,
          background: C.surface,
          border: `3px solid ${C.target}`,
          display: "flex",
          flexDirection: "column",
          alignItems: "center",
          justifyContent: "center",
          opacity: boxO,
          boxShadow: `0 0 24px ${C.target}66`,
        }}
      >
        <div style={{ fontSize: 27, fontWeight: 800, color: C.target }}>
          DFlash Draft Block
        </div>
        <div style={{ fontSize: 16, color: C.muted, marginTop: 6 }}>
          多层特征注入（target_layer_ids）· 滑动窗口注意力
        </div>
      </div>

      {/* DFlash block → mask 槽位：draft 生成 token 并填充 MASK（向上箭头） */}
      <ArrowSvg>
        <line
          x1={1012}
          y1={352}
          x2={1012}
          y2={246}
          stroke={C.draft}
          strokeWidth={6}
          opacity={genArrowO}
          markerEnd="url(#ah-draft-big)"
        />
      </ArrowSvg>

      {/* 4 个 token 从 block 顶部同时飞入 M1..M4 位置 */}
      {DRAFT.map((t, i) => {
        const ft = fillT(i);
        const y = 358 + (160 - 358) * ft;
        const o = Math.min(1, ft * 2.5);
        return (
          <div
            key={t}
            style={{
              position: "absolute",
              left: TOK_X[i],
              top: y,
              width: 84,
              height: 76,
              borderRadius: 10,
              border: `2px solid ${C.draft}`,
              background: C.mantle,
              display: "flex",
              flexDirection: "column",
              alignItems: "center",
              justifyContent: "center",
              opacity: o,
              boxShadow: ft > 0.6 ? `0 0 16px ${C.draft}88` : "none",
            }}
          >
            <div style={{ fontSize: 20, fontWeight: 800, color: C.draft }}>{t}</div>
            <div style={{ fontSize: 11, color: C.muted }}>d{i + 1}</div>
          </div>
        );
      })}

      <div
        style={{
          position: "absolute",
          top: 600,
          left: 0,
          right: 0,
          textAlign: "center",
          fontSize: 22,
          color: C.muted,
          opacity: ease(f, 220, 250),
        }}
      >
        对比 MTP / EAGLE：
        <span style={{ color: C.fg, fontWeight: 700 }}> 串行 γ 次 → 并行 1 次填充</span>
      </div>

      <Caption
        start={270}
        lines={[
          "本例：γ=4，一次 forward 同时填充 4 个 MASK 位置",
          "代价：块内 token 相互独立，靠多层特征注入 + 滑动窗口补偿",
        ]}
      />
    </AbsoluteFill>
  );
};

// ---------------------------------------------------------------------------
// Scene 11：DSpark —— DFlash + Markov 头 + 完整流水线
// ---------------------------------------------------------------------------
const DSparkScene: React.FC = () => {
  const f = useCurrentFrame();
  const boxO = ease(f, 70, 92);
  const arrowO = ease(f, 70, 90) * (1 - ease(f, 140, 156));

  // context + M1..M8 九个槽位；8 个 token 从 block 顶部飞入 M1..M8，替换 MASK
  const CTX_X = 550;
  const M_X = [672, 762, 852, 942, 1032, 1122, 1212, 1302];
  const TOK_X = [672, 762, 852, 942, 1032, 1122, 1212, 1302];
  // 8 个 token 同时起飞（并行填充，不分先后）
  const fillT = (_i: number) => ease(f, 160, 184);
  const maskO = (i: number) => ease(f, 26 + i * 6, 26 + i * 6 + 14);
  // block → mask 的生成箭头：输入箭头消失后出现
  const genArrowO = ease(f, 156, 178);

  return (
    <AbsoluteFill style={{ background: C.bg }}>
      <SceneTitle
        text="DSpark：DFlash + Markov 头 + 完整流水线"
        sub="γ=7（8-token block），Markov 头建模块内依赖，planner / verify-window 调度"
      />

      {/* 输入行：context（固定） */}
      <div
        style={{
          position: "absolute",
          left: CTX_X,
          top: 160,
          width: 100,
          height: 68,
          borderRadius: 10,
          border: `2px solid ${C.neutral}`,
          background: C.mantle,
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          fontSize: 15,
          fontWeight: 700,
          color: C.neutral,
        }}
      >
        context
      </div>
      {/* M1..M8 占位：token 飞入后淡出 */}
      {Array.from({ length: 8 }).map((_, i) => {
        const ft = fillT(i);
        return (
          <div
            key={i}
            style={{
              position: "absolute",
              left: M_X[i],
              top: 160,
              width: 68,
              height: 68,
              borderRadius: 10,
              border: `2px dashed ${C.dead}`,
              background: C.surface,
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              fontSize: 12,
              color: C.muted,
              fontFamily: C.mono,
              opacity: maskO(i) * (1 - ft),
            }}
          >
            M{i + 1}
          </div>
        );
      })}

      {/* 输入 → block（token 飞行前淡出） */}
      <ArrowSvg>
        <line
          x1={960}
          y1={238}
          x2={960}
          y2={358}
          stroke={C.target}
          strokeWidth={3}
          opacity={arrowO}
          markerEnd="url(#ah-target)"
        />
      </ArrowSvg>
      <div
        style={{
          position: "absolute",
          top: 288,
          left: 990,
          fontSize: 16,
          color: C.target,
          fontWeight: 700,
          opacity: arrowO,
        }}
      >
        1× forward
      </div>

      {/* DSpark block */}
      <div
        style={{
          position: "absolute",
          left: 520,
          top: 360,
          width: 880,
          height: 110,
          borderRadius: 18,
          background: C.surface,
          border: `3px solid ${C.target}`,
          display: "flex",
          flexDirection: "column",
          alignItems: "center",
          justifyContent: "center",
          opacity: boxO,
          boxShadow: `0 0 24px ${C.target}66`,
        }}
      >
        <div style={{ fontSize: 27, fontWeight: 800, color: C.target }}>
          DSpark Draft Block
        </div>
        <div style={{ fontSize: 16, color: C.muted, marginTop: 6 }}>
          mask 并行 + 多层特征注入（同 DFlash）
        </div>
      </div>

      {/* DSpark block → mask 槽位：draft 生成 token 并填充 MASK（向上箭头） */}
      <ArrowSvg>
        <line
          x1={1021}
          y1={352}
          x2={1021}
          y2={238}
          stroke={C.draft}
          strokeWidth={6}
          opacity={genArrowO}
          markerEnd="url(#ah-draft-big)"
        />
      </ArrowSvg>

      {/* 8 个 token 从 block 顶部同时飞入 M1..M8 位置 */}
      {Array.from({ length: 8 }).map((_, i) => {
        const ft = fillT(i);
        const y = 358 + (160 - 358) * ft;
        const o = Math.min(1, ft * 2.5);
        return (
          <div
            key={i}
            style={{
              position: "absolute",
              left: TOK_X[i],
              top: y,
              width: 68,
              height: 68,
              borderRadius: 10,
              border: `2px solid ${C.draft}`,
              background: C.mantle,
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              fontSize: 16,
              fontWeight: 800,
              color: C.draft,
              opacity: o,
              boxShadow: ft > 0.6 ? `0 0 14px ${C.draft}77` : "none",
            }}
          >
            t{i}
          </div>
        );
      })}

      <div
        style={{
          position: "absolute",
          top: 560,
          left: 0,
          right: 0,
          textAlign: "center",
          opacity: ease(f, 200, 222),
        }}
      >
        <div
          style={{
            display: "inline-block",
            background: C.diffFill,
            border: `2px dashed ${C.mauve}`,
            borderRadius: 12,
            padding: "8px 24px",
            fontSize: 18,
            color: C.mauve,
            fontWeight: 700,
          }}
        >
          Markov head（vanilla / gated / rnn）→ 建模 t₀…t₇ 的块内依赖
        </div>
      </div>

      <div
        style={{
          position: "absolute",
          top: 640,
          left: 0,
          right: 0,
          display: "flex",
          justifyContent: "center",
          gap: 18,
          opacity: ease(f, 240, 262),
        }}
      >
        {["planner", "verify-window", "KV inject", "accept estimator"].map((p) => (
          <div
            key={p}
            style={{
              padding: "8px 18px",
              borderRadius: 10,
              background: C.surface,
              border: `2px solid ${C.green}`,
              fontSize: 16,
              color: C.green,
              fontWeight: 700,
            }}
          >
            {p}
          </div>
        ))}
      </div>

      <Caption
        start={300}
        lines={[
          "本例：γ=4 时同样并行填充 4 个；DSpark 默认 γ=7（8-token block）",
          "Markov 头补上「并行草稿各位置独立」的缺口 —— 块内 token 有依赖",
        ]}
      />
    </AbsoluteFill>
  );
};

// ---------------------------------------------------------------------------
// Scene 12：一句话记住四种方案
// ---------------------------------------------------------------------------
const MemoryScene: React.FC = () => {
  const f = useCurrentFrame();
  const cards = [
    { name: "MTP", desc: "模型自己教的草稿", detail: "联合训练 · 每 depth 完整 block", color: C.mauve },
    { name: "EAGLE", desc: "特征级自回归草稿", detail: "1 层 · 复用 LM head · 动态树", color: C.draft },
    { name: "DFlash", desc: "mask 并行草稿", detail: "一次出块 · 多层特征注入", color: C.neutral },
    { name: "DSpark", desc: "DFlash + Markov 头", detail: "γ=7 · planner / verify-window", color: C.target },
  ];
  return (
    <AbsoluteFill style={{ background: C.bg }}>
      <SceneTitle
        text="一句话记住四种方案"
        sub="四种 draft 实现，共享同一个核心流程"
      />
      <div
        style={{
          position: "absolute",
          top: 248,
          left: 0,
          right: 0,
          display: "flex",
          justifyContent: "center",
          gap: 28,
        }}
      >
        {cards.map((c, i) => {
          const o = ease(f, 26 + i * 30, 26 + i * 30 + 22);
          return (
            <div
              key={c.name}
              style={{
                width: 396,
                minHeight: 276,
                borderRadius: 18,
                background: C.mantle,
                border: `3px solid ${c.color}`,
                padding: "24px 26px",
                opacity: o,
                transform: `translateY(${(1 - o) * 24}px)`,
                boxShadow: `0 0 22px ${c.color}44`,
              }}
            >
              <div style={{ fontSize: 34, fontWeight: 900, color: c.color }}>{c.name}</div>
              <div style={{ fontSize: 22, color: C.fg, fontWeight: 700, marginTop: 16 }}>
                {c.desc}
              </div>
              <div
                style={{
                  fontSize: 16,
                  color: C.muted,
                  marginTop: 12,
                  fontFamily: C.mono,
                  lineHeight: 1.7,
                }}
              >
                {c.detail}
              </div>
            </div>
          );
        })}
      </div>

      <div
        style={{
          position: "absolute",
          top: 610,
          left: 0,
          right: 0,
          textAlign: "center",
          opacity: ease(f, 170, 200),
        }}
      >
        <Tex tex="\text{加速比} \approx \frac{\mathbb{E}[L]}{1 + \gamma\,c}" size={42} />
        <div style={{ fontSize: 20, color: C.muted, marginTop: 14 }}>
          关键永远是：draft 便宜且准（α↑、c↓）
        </div>
      </div>

      <Caption
        start={230}
        lines={[
          "MTP 联合训练 · EAGLE 特征自回归 · DFlash 并行 · DSpark 并行 + 依赖",
          "同一个核心流程，四种 draft 实现",
        ]}
      />
    </AbsoluteFill>
  );
};

// ---------------------------------------------------------------------------
// 组合
// ---------------------------------------------------------------------------
const SCENES = [
  SystemScene,
  ProblemScene,
  IdeaScene,
  DraftScene,
  VerifyScene,
  AcceptScene,
  GainScene,
  OverviewScene,
  MTPScene,
  EAGLEScene,
  DFlashScene,
  DSparkScene,
  MemoryScene,
];

export const SpeculativeCore: React.FC = () => {
  const starts: number[] = [];
  SCENE.reduce((acc, d) => {
    starts.push(acc);
    return acc + d;
  }, 0);
  return (
    <AbsoluteFill style={{ background: C.bg }}>
      <SvgDefs />
      {SCENES.map((Sc, i) => (
        <Sequence key={i} from={starts[i]} durationInFrames={SCENE[i]}>
          <FadeIn>
            <Sc />
          </FadeIn>
        </Sequence>
      ))}
    </AbsoluteFill>
  );
};

const FadeIn: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const f = useCurrentFrame();
  return <AbsoluteFill style={{ opacity: Math.min(1, f / 10) }}>{children}</AbsoluteFill>;
};
