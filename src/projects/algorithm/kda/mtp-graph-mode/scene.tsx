import React from "react";
import { AbsoluteFill, Sequence, useCurrentFrame } from "remotion";
import { MermaidReveal } from "../../../../lib/MermaidReveal";
import { THEME } from "../../../../lib/theme";

const C = {
  bg: THEME.bg,
  fg: THEME.fg,
  muted: THEME.muted,
  surface: THEME.surface,
  border: THEME.border,
  diffStroke: THEME.diffStroke,
  diffFill: THEME.diffFill,
  draft: THEME.draft,
  dead: THEME.dead,
  onAccent: THEME.onAccent,
};

export const FPS = 30;
export const TOTAL_FRAMES = 560;

const PELE_VARS = {
  "--pele-bg": "transparent",
  "--pele-fg": C.fg,
  "--pele-muted": C.muted,
  "--pele-line": C.fg,
  "--pele-surface": C.surface,
  "--pele-border": C.border,
} as unknown as React.CSSProperties;

// graph 生成 token 的模式（draft_extend v2 固定窗口回放）
const CODE = `flowchart LR
  W["固定窗口 [bs, 5]"] --> P["padding 对齐"]
  P --> G["CUDA graph 回放<br/>1 层 decoder + lm_head"]
  G --> L["logits [bs, 5, vocab]"]
  L --> S["逐位置采样 token"]`;

const TOKENS = [
  { t: "的", pad: false },
  { t: "首", pad: false },
  { t: "都", pad: false },
  { t: "—", pad: true },
  { t: "—", pad: true },
];

const ease = (f: number, a: number, b: number) => {
  const t = Math.max(0, Math.min(1, (f - a) / (b - a)));
  return 1 - Math.pow(1 - t, 3);
};

const Title: React.FC<{ text: string; sub?: string }> = ({ text, sub }) => (
  <div style={{ position: "absolute", top: 44, left: 0, right: 0, textAlign: "center" }}>
    <div style={{ fontSize: 48, fontWeight: 700, color: C.fg }}>{text}</div>
    {sub ? <div style={{ fontSize: 24, color: C.muted, marginTop: 8 }}>{sub}</div> : null}
  </div>
);

const Caption: React.FC<{ lines: string[]; start: number; gap?: number }> = ({
  lines,
  start,
  gap = 18,
}) => {
  const f = useCurrentFrame();
  return (
    <div
      style={{
        position: "absolute",
        bottom: 42,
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
              fontSize: i === 0 ? 30 : 24,
              fontWeight: i === 0 ? 700 : 400,
              color: i === 0 ? C.fg : C.muted,
              opacity: o,
            }}
          >
            {l}
          </div>
        );
      })}
    </div>
  );
};

const Chip: React.FC<{
  text: string;
  color: string;
  size?: number;
  opacity: number;
  label?: string;
}> = ({ text, color, size = 62, opacity, label }) => (
  <div style={{ textAlign: "center" }}>
    <div
      style={{
        width: size,
        height: size,
        borderRadius: 10,
        background: color,
        color: C.onAccent,
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        fontSize: size * 0.36,
        fontWeight: 700,
        opacity,
      }}
    >
      {text}
    </div>
    {label ? (
      <div style={{ fontSize: 15, color: C.muted, marginTop: 5 }}>{label}</div>
    ) : null}
  </div>
);

export const MtpGraphMode: React.FC = () => {
  const f = useCurrentFrame();
  return (
    <AbsoluteFill style={{ background: C.bg }}>
      <Title text="CUDA graph 生成 token 的模式" sub="draft_extend v2：固定窗口回放，一次前向产出全部位置的 logits" />
      <div
        style={{
          position: "absolute",
          top: 190,
          left: 0,
          right: 0,
          display: "flex",
          justifyContent: "center",
        }}
      >
        <MermaidReveal code={CODE} start={30} per={22} width={1250} vars={PELE_VARS} />
      </div>
      {/* 逐位置采样的 token：一个一个出现 */}
      <div
        style={{
          position: "absolute",
          top: 520,
          left: 0,
          right: 0,
          display: "flex",
          justifyContent: "center",
          alignItems: "flex-end",
          gap: 26,
        }}
      >
        {TOKENS.map((tk, i) => {
          const o = ease(f, 240 + i * 22, 266 + i * 22);
          return (
            <Chip
              key={i}
              text={tk.t}
              color={tk.pad ? C.dead : C.draft}
              opacity={o}
              label={`位置 ${i}`}
            />
          );
        })}
      </div>
      <div
        style={{
          position: "absolute",
          top: 640,
          left: 0,
          right: 0,
          textAlign: "center",
          fontSize: 20,
          color: C.muted,
          opacity: ease(f, 370, 400),
        }}
      >
        padding 位参与计算但不读取 —— 形状恒为 [bs, 5, …]，无论接受长度是 4 还是 2
      </div>
      <Sequence from={0} durationInFrames={TOTAL_FRAMES}>
        <AbsoluteFill style={{ opacity: Math.min(1, f / 10) }} />
      </Sequence>
    </AbsoluteFill>
  );
};
