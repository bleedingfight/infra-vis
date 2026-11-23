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

// ------------------------------------------------------------- 调色板（取自共享 THEME）
const BG = THEME.bg;
const FG = THEME.fg;
const MUTED = THEME.muted;
const SURFACE = THEME.surface;
const LINE = THEME.border;
const BLUE = THEME.blue;
const GREEN = THEME.green;
const YELLOW = THEME.yellow;
const RED = THEME.red;
const MAUVE = THEME.mauve;
const TEAL = THEME.teal;
const PEACH = THEME.peach;
const GREY = THEME.dead;

const MONO = THEME.fontFamilyMono;
const SANS = THEME.fontFamily;

// ------------------------------------------------------------- 时间轴
export const S = {
  title: [0, 90],
  bonus: [90, 250],
  draft: [250, 450],
  hidden: [450, 690],
  lmhead: [690, 930],
  align: [930, 1130],
  accept: [1130, 1290],
  kda: [1290, 1490],
  cache: [1490, 1710],
  stateprob: [1710, 1930],
  replayssm: [1930, 2260],
  summary: [2260, 2410],
} as const;
export const TOTAL = 2410;

const inR = (f: number, r: readonly number[]) => f >= r[0] && f < r[1];

// ------------------------------------------------------------- 基础组件
const useEnter = (delay = 0, damping = 200) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  return spring({ frame: frame - delay, fps, config: { damping } });
};

const Latex: React.FC<{
  tex: string;
  color?: string;
  fontSize?: number;
  opacity?: number;
  display?: boolean;
}> = ({ tex, color = FG, fontSize = 30, opacity = 1, display = false }) => {
  const html = React.useMemo(
    () => katex.renderToString(tex, { throwOnError: false, displayMode: display }),
    [tex, display]
  );
  return (
    <div style={{ color, fontSize, opacity, lineHeight: 1.25 }} dangerouslySetInnerHTML={{ __html: html }} />
  );
};

const Token: React.FC<{
  label: string;
  color: string;
  w?: number;
  h?: number;
  fs?: number;
  opacity?: number;
  glow?: boolean;
  dim?: boolean;
  strike?: boolean;
}> = ({ label, color, w = 92, h = 68, fs = 30, opacity = 1, glow, dim, strike }) => (
  <div
    style={{
      width: w,
      height: h,
      borderRadius: 14,
      border: `2px solid ${dim ? GREY : color}`,
      background: glow ? color + "26" : SURFACE,
      color: dim ? MUTED : FG,
      display: "flex",
      alignItems: "center",
      justifyContent: "center",
      fontFamily: MONO,
      fontSize: fs,
      fontWeight: 700,
      opacity,
      boxShadow: glow ? `0 0 26px ${color}66` : "none",
      textDecoration: strike ? "line-through" : "none",
    }}
  >
    {label}
  </div>
);

const Arrow: React.FC<{ len?: number; color?: string; opacity?: number; vertical?: boolean }> = ({
  len = 64,
  color = MUTED,
  opacity = 1,
  vertical,
}) => (
  <div
    style={{
      position: "relative",
      width: vertical ? 2 : len,
      height: vertical ? len : 2,
      background: color,
      opacity,
    }}
  >
    <div
      style={
        vertical
          ? {
              position: "absolute",
              bottom: -1,
              left: -7,
              borderTop: `12px solid ${color}`,
              borderLeft: "8px solid transparent",
              borderRight: "8px solid transparent",
            }
          : {
              position: "absolute",
              right: -1,
              top: -7,
              borderLeft: `12px solid ${color}`,
              borderTop: "8px solid transparent",
              borderBottom: "8px solid transparent",
            }
      }
    />
  </div>
);

const ModelBox: React.FC<{
  title: string;
  sub?: string;
  color: string;
  opacity?: number;
  w?: number;
  h?: number;
}> = ({ title, sub, color, opacity = 1, w = 240, h = 132 }) => (
  <div
    style={{
      width: w,
      height: h,
      borderRadius: 18,
      border: `2px solid ${color}`,
      background: color + "14",
      display: "flex",
      flexDirection: "column",
      alignItems: "center",
      justifyContent: "center",
      gap: 6,
      opacity,
    }}
  >
    <div style={{ fontFamily: SANS, fontSize: 30, fontWeight: 800, color }}>{title}</div>
    {sub ? <div style={{ fontFamily: MONO, fontSize: 18, color: MUTED }}>{sub}</div> : null}
  </div>
);

const VecRow: React.FC<{
  color: string;
  cells?: number;
  cell?: number;
  opacity?: number;
  glow?: boolean;
  dots?: boolean;
}> = ({ color, cells = 6, cell = 20, opacity = 1, glow, dots = true }) => (
  <div
    style={{
      display: "flex",
      gap: 4,
      alignItems: "center",
      opacity,
      filter: glow ? `drop-shadow(0 0 8px ${color})` : "none",
    }}
  >
    {Array.from({ length: cells }).map((_, i) => (
      <div key={i} style={{ width: cell, height: cell, borderRadius: 4, background: color }} />
    ))}
    {dots ? <div style={{ color, fontFamily: MONO, fontSize: cell, lineHeight: `${cell}px` }}>…</div> : null}
  </div>
);

// 矩阵框：每行一个向量，行标签左对齐、位于色块左侧
const MatrixBox: React.FC<{
  rowLabels: string[];
  color: string;
  title: React.ReactNode;
  shape?: React.ReactNode;
  opacity?: number;
  highlight?: number;
  rowColor?: (i: number) => string;
  cols?: number;
}> = ({ rowLabels, color, title, shape, opacity = 1, highlight = -1, rowColor, cols = 6 }) => (
  <div
    style={{
      display: "flex",
      flexDirection: "column",
      gap: 10,
      opacity,
      padding: "18px 22px 14px 18px",
      borderRadius: 16,
      border: `2px solid ${color}55`,
      background: color + "0c",
    }}
  >
    <div style={{ display: "flex", alignItems: "baseline", gap: 12, marginBottom: 2 }}>
      <span style={{ fontFamily: MONO, fontSize: 22, fontWeight: 700, color }}>{title}</span>
      {shape ? <span style={{ fontFamily: MONO, fontSize: 17, color: MUTED }}>{shape}</span> : null}
    </div>
    {rowLabels.map((lab, r) => (
      <div
        key={r}
        style={{
          display: "flex",
          alignItems: "center",
          gap: 12,
          padding: "3px 6px",
          borderRadius: 8,
          outline: highlight === r ? `2px solid ${GREEN}` : "none",
          background: highlight === r ? GREEN + "14" : "transparent",
        }}
      >
        <div
          style={{
            width: 190,
            textAlign: "left",
            fontFamily: MONO,
            fontSize: 18,
            color: highlight === r ? GREEN : MUTED,
          }}
        >
          {lab}
        </div>
        <VecRow color={rowColor ? rowColor(r) : color} cells={cols} glow={highlight === r} />
      </div>
    ))}
  </div>
);

const Header: React.FC<{ text: string; accent?: string; opacity?: number }> = ({
  text,
  accent = FG,
  opacity = 1,
}) => (
  <div
    style={{
      position: "absolute",
      top: 116,
      width: "100%",
      textAlign: "center",
      fontSize: 42,
      fontWeight: 800,
      color: accent,
      opacity,
    }}
  >
    {text}
  </div>
);

const Caption: React.FC<{ children: React.ReactNode; opacity?: number }> = ({ children, opacity = 1 }) => (
  <div
    style={{
      position: "absolute",
      bottom: 90,
      width: "100%",
      textAlign: "center",
      fontSize: 29,
      color: MUTED,
      opacity,
    }}
  >
    {children}
  </div>
);

// ------------------------------------------------------------- 顶部阶段指示
const StageBar: React.FC<{ frame: number }> = ({ frame }) => {
  const active = inR(frame, S.bonus)
    ? 0
    : inR(frame, S.draft)
    ? 1
    : inR(frame, S.hidden) ||
      inR(frame, S.lmhead) ||
      inR(frame, S.align) ||
      inR(frame, S.accept) ||
      inR(frame, S.kda)
    ? 2
    : -1;
  const items = ["① Target → bonus", "② Draft 提议 γ 个", "③ 验证：hidden → lm_head → 比对"];
  return (
    <div
      style={{
        position: "absolute",
        top: 40,
        width: "100%",
        display: "flex",
        justifyContent: "center",
        gap: 18,
        opacity: frame < 90 || frame >= 1290 ? 0 : 1,
      }}
    >
      {items.map((t, i) => (
        <div
          key={i}
          style={{
            padding: "10px 22px",
            borderRadius: 999,
            border: `1.5px solid ${i === active ? BLUE : LINE}`,
            background: i === active ? BLUE + "20" : "transparent",
            color: i === active ? BLUE : MUTED,
            fontFamily: SANS,
            fontSize: 22,
            fontWeight: 600,
          }}
        >
          {t}
        </div>
      ))}
    </div>
  );
};

// ------------------------------------------------------------- 0. 标题
const TitleSection: React.FC = () => {
  const p1 = useEnter(0);
  const p2 = useEnter(14);
  const y1 = interpolate(p1, [0, 1], [40, 0]);
  return (
    <AbsoluteFill style={{ justifyContent: "center", alignItems: "center" }}>
      <div style={{ transform: `translateY(${y1}px)`, textAlign: "center" }}>
        <div style={{ fontSize: 76, fontWeight: 900, color: FG, letterSpacing: 2 }}>
          推测解码 Speculative Decoding
        </div>
        <div style={{ marginTop: 28, fontSize: 32, color: MUTED, opacity: p2 }}>
          以 KDA（线性注意力）的验证 · 接受 · 状态回滚为例
        </div>
      </div>
    </AbsoluteFill>
  );
};

// ------------------------------------------------------------- 1. bonus
const BonusSection: React.FC = () => {
  const p1 = useEnter(0);
  const p2 = useEnter(22);
  const p3 = useEnter(44);
  const y = (p: number) => interpolate(p, [0, 1], [30, 0]);
  const prefix = ["x₁", "x₂", "x₃", "…", "xₙ"];
  return (
    <AbsoluteFill>
      <Header text="① Target 对已提交前缀跑一步 → 产出 bonus" accent={YELLOW} opacity={p1} />
      <div
        style={{
          position: "absolute",
          top: 500,
          width: "100%",
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          gap: 18,
        }}
      >
        <div style={{ position: "relative", opacity: p1, transform: `translateY(${y(p1)}px)` }}>
          <div style={{ display: "flex", gap: 12 }}>
            {prefix.map((t) => (
              <Token key={t} label={t} color={GREY} dim w={80} h={64} fs={26} />
            ))}
          </div>
          <div
            style={{
              position: "absolute",
              top: "100%",
              left: "50%",
              transform: "translateX(-50%)",
              marginTop: 12,
              whiteSpace: "nowrap",
              fontFamily: MONO,
              fontSize: 20,
              color: MUTED,
            }}
          >
            输入 token
          </div>
        </div>
        <div style={{ opacity: p2 }}>
          <Arrow len={70} />
        </div>
        <div style={{ opacity: p2, transform: `translateY(${y(p2)}px)` }}>
          <ModelBox title="Target 模型" sub="已提交前缀" color={BLUE} />
        </div>
        <div style={{ opacity: p3 }}>
          <Arrow len={70} color={YELLOW} />
        </div>
        <div
          style={{
            opacity: p3,
            transform: `translateY(${y(p3)}px)`,
            display: "flex",
            flexDirection: "column",
            alignItems: "center",
            gap: 10,
          }}
        >
          <Token label="b" color={YELLOW} glow fs={34} />
          <div style={{ fontFamily: MONO, fontSize: 22, color: YELLOW }}>bonus</div>
        </div>
      </div>
      <Caption opacity={p3}>
        Target 输出自己的下一个 token = <span style={{ color: YELLOW }}>bonus</span>（记作{" "}
        <span style={{ color: YELLOW, fontFamily: MONO }}>b</span>），是这一步“免费”拿到的第一个新 token
      </Caption>
    </AbsoluteFill>
  );
};

// ------------------------------------------------------------- 2. draft
const DraftSection: React.FC = () => {
  const p1 = useEnter(0);
  const p2 = useEnter(20);
  const cand = useEnter(46);
  const cands = ["d₁", "d₂", "d₃", "d₄"];
  return (
    <AbsoluteFill>
      <Header text="② Draft 模型自回归生成 γ 个候选" accent={BLUE} opacity={p1} />
      <div
        style={{
          position: "absolute",
          top: 180,
          width: "100%",
          textAlign: "center",
          opacity: p1,
          fontFamily: SANS,
          fontSize: 24,
          fontWeight: 600,
          color: MAUVE,
        }}
      >
        本质：EAGLE / MTP 范式 —— draft 复用 target 的 hidden_state + token，自回归一次预测多个 token
      </div>
      <div
        style={{
          position: "absolute",
          top: 490,
          width: "100%",
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          gap: 18,
        }}
      >
        <div style={{ position: "relative", opacity: p1 }}>
          <div style={{ display: "flex", alignItems: "center", gap: 12 }}>
            <Token label="emb(b)" color={YELLOW} glow w={124} h={64} fs={24} />
            <div style={{ color: MUTED, fontSize: 30, fontFamily: MONO }}>⊕</div>
            <Token label="h" color={TEAL} dim fs={28} w={70} h={64} />
          </div>
          <div
            style={{
              position: "absolute",
              top: "100%",
              left: "50%",
              transform: "translateX(-50%)",
              marginTop: 10,
              whiteSpace: "nowrap",
              fontFamily: MONO,
              fontSize: 16,
              color: MUTED,
            }}
          >
            输入 = emb(b) ⊕ hidden_state
          </div>
        </div>
        <div style={{ opacity: p2 }}>
          <Arrow len={64} />
        </div>
        <div style={{ opacity: p2 }}>
          <ModelBox title="Draft 模型" sub="小而快 · γ=4" color={MAUVE} />
        </div>
        <div style={{ opacity: cand }}>
          <Arrow len={64} color={BLUE} />
        </div>
        <div style={{ display: "flex", gap: 14, opacity: cand }}>
          {cands.map((t, i) => (
            <div key={t} style={{ transform: `translateY(${interpolate(cand, [0, 1], [30 + i * 6, 0])}px)` }}>
              <Token label={t} color={BLUE} />
            </div>
          ))}
        </div>
      </div>
      <Caption opacity={cand}>
        Draft 提议 d₁…d_γ（这里 γ=4）；它们只是“候选”，是否成立要靠 Target 验证
      </Caption>
    </AbsoluteFill>
  );
};

// ------------------------------------------------------------- 3. hidden_state
const HIDDEN_LABELS = [
  "行0 · b",
  "行1 · b,d₁",
  "行2 · b,d₁,d₂",
  "行3 · b,d₁,d₂,d₃",
  "行4 · b,d₁..d₄",
];

const HiddenSection: React.FC = () => {
  const p1 = useEnter(0);
  const p2 = useEnter(20);
  const mat = useEnter(44);
  const input = [
    { label: "b", w: 80, fs: 26 },
    { label: "d₁", w: 80, fs: 26 },
    { label: "d₂", w: 80, fs: 26 },
    { label: "d₃", w: 80, fs: 26 },
    { label: "d₄", w: 80, fs: 26 },
  ];
  const rowColors = [YELLOW, BLUE, BLUE, BLUE, BLUE];
  return (
    <AbsoluteFill>
      <Header text="③ Target 的输出 = hidden_state 矩阵" accent={TEAL} opacity={p1} />
      <div
        style={{
          position: "absolute",
          top: 360,
          width: "100%",
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          gap: 30,
        }}
      >
        <div style={{ position: "relative", opacity: p1 }}>
          <div style={{ display: "flex", gap: 12 }}>
            {input.map((t, i) => (
              <Token key={t.label} label={t.label} color={rowColors[i]} w={t.w} h={64} fs={t.fs} />
            ))}
          </div>
          <div
            style={{
              position: "absolute",
              bottom: "100%",
              left: "50%",
              transform: "translateX(-50%)",
              marginBottom: 12,
              whiteSpace: "nowrap",
              fontFamily: MONO,
              fontSize: 20,
              color: MUTED,
            }}
          >
            一次性输入 [b, d₁ … d₄]
          </div>
        </div>
        <div style={{ opacity: p2 }}>
          <Arrow len={60} />
        </div>
        <div style={{ opacity: p2 }}>
          <ModelBox title="Target 模型" sub="一次 forward" color={BLUE} w={200} h={132} />
        </div>
        <div style={{ opacity: mat }}>
          <Arrow len={60} color={TEAL} />
        </div>
        <div style={{ opacity: mat }}>
          <MatrixBox
            rowLabels={HIDDEN_LABELS}
            color={TEAL}
            title="H"
            shape="[T, d] · 稠密"
            cols={5}
            rowColor={(i) => rowColors[i] + "cc"}
          />
        </div>
      </div>
      <div
        style={{
          position: "absolute",
          bottom: 158,
          width: "100%",
          display: "flex",
          justifyContent: "center",
          alignItems: "center",
          gap: 44,
          opacity: mat,
        }}
      >
        <Latex tex={String.raw`h_i = \mathrm{Target}(x_{\le i})`} color={TEAL} fontSize={32} />
        <Latex tex={String.raw`\text{行 } i \text{ 的上下文} = \text{嵌套前缀}`} color={MUTED} fontSize={26} />
      </div>
      <Caption opacity={mat}>
        行 i = 读完「前缀到第 i 个 token」的 hidden_state；因果掩码 ⇒ 各行上下文逐行嵌套（这就是 MTP 的 hidden_state）
      </Caption>
    </AbsoluteFill>
  );
};

// ------------------------------------------------------------- 4. lm_head + softmax
const LmHeadSection: React.FC = () => {
  const p1 = useEnter(0);
  const p2 = useEnter(20);
  const p3 = useEnter(50);
  const p4 = useEnter(78);
  const rowColors = [YELLOW, BLUE, BLUE, BLUE, BLUE];
  const labels = ["b", "d₁", "d₂", "d₃", "d₄"];
  const preds = ["d₁", "d₂", "d₃", "t̂", "new"];
  return (
    <AbsoluteFill>
      <Header text="④ lm_head + softmax 作为一个整体：hidden → 词表分布" accent={MAUVE} opacity={p1} />
      <div
        style={{
          position: "absolute",
          top: 300,
          width: "100%",
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          gap: 26,
        }}
      >
        <div style={{ opacity: p1 }}>
          <div style={{ fontFamily: MONO, fontSize: 20, color: TEAL, marginBottom: 8 }}>hidden_state</div>
          <div
            style={{
              padding: "14px 16px",
              borderRadius: 14,
              border: `2px solid ${TEAL}55`,
              background: TEAL + "0c",
              display: "flex",
              flexDirection: "column",
              gap: 8,
            }}
          >
            {labels.map((_, i) => (
              <VecRow key={i} color={rowColors[i] + "cc"} cells={4} />
            ))}
          </div>
          <div style={{ textAlign: "center", fontFamily: MONO, fontSize: 18, color: MUTED, marginTop: 8 }}>
            [T, d]
          </div>
        </div>

        <div style={{ opacity: p2 }}>
          <Arrow len={54} />
        </div>

        <div
          style={{
            opacity: p2,
            padding: "26px 24px",
            borderRadius: 18,
            border: `2px solid ${MAUVE}`,
            background: MAUVE + "18",
            display: "flex",
            flexDirection: "column",
            alignItems: "center",
            gap: 12,
          }}
        >
          <div style={{ fontFamily: SANS, fontSize: 28, fontWeight: 800, color: MAUVE }}>
            lm_head + softmax
          </div>
          <Latex tex={String.raw`\mathbf{P}=\mathrm{softmax}(\mathbf{H}\,W_{\text{lm}}^{\top})`} color={FG} fontSize={26} />
          <div style={{ fontFamily: MONO, fontSize: 16, color: MUTED }}>逐行、位置无关</div>
        </div>

        <div style={{ opacity: p3 }}>
          <Arrow len={54} />
        </div>

        <div style={{ opacity: p3 }}>
          <div style={{ fontFamily: MONO, fontSize: 20, color: GREEN, marginBottom: 8 }}>概率分布</div>
          <div
            style={{
              padding: "14px 16px",
              borderRadius: 14,
              border: `2px solid ${GREEN}55`,
              background: GREEN + "0c",
              display: "flex",
              flexDirection: "column",
              gap: 8,
            }}
          >
            {labels.map((l, i) => (
              <div key={i} style={{ display: "flex", alignItems: "center", gap: 10 }}>
                <div style={{ width: 60, textAlign: "right", fontFamily: MONO, fontSize: 17, color: MUTED }}>
                  {l}
                </div>
                <div
                  style={{
                    width: 120,
                    height: 22,
                    borderRadius: 6,
                    background: `linear-gradient(90deg, ${GREEN}, ${GREEN}22)`,
                  }}
                />
                <div style={{ fontFamily: MONO, fontSize: 17, color: GREEN }}>argmax</div>
              </div>
            ))}
          </div>
          <div style={{ textAlign: "center", fontFamily: MONO, fontSize: 18, color: MUTED, marginTop: 8 }}>
            [T, |V|]
          </div>
        </div>

        <div style={{ opacity: p4 }}>
          <Arrow len={54} color={PEACH} />
        </div>

        <div style={{ opacity: p4, display: "flex", flexDirection: "column", gap: 10, alignItems: "center" }}>
          <div style={{ fontFamily: MONO, fontSize: 20, color: PEACH, marginBottom: 2 }}>每行预测 token</div>
          {preds.map((t, i) => (
            <Token key={i} label={t} color={t === "t̂" ? RED : PEACH} w={72} h={40} fs={22} />
          ))}
        </div>
      </div>

      <div
        style={{
          position: "absolute",
          bottom: 150,
          width: "100%",
          display: "flex",
          justifyContent: "center",
          opacity: p4,
        }}
      >
        <Latex tex={String.raw`\hat{t}_i = \arg\max_v\, \mathbf{P}_{i,v}`} color={GREEN} fontSize={32} />
      </div>
      <Caption opacity={p4}>
        hidden_state 逐行过「lm_head + softmax」→ 每行一个词表分布 → argmax/采样得该行预测的下一个 token
      </Caption>
    </AbsoluteFill>
  );
};

// ------------------------------------------------------------- 5. align
type Row = { idx: number; given: string; pred: string; draft: string; ok: boolean | null };
const TABLE: Row[] = [
  { idx: 0, given: "b", pred: "d₁", draft: "d₁", ok: true },
  { idx: 1, given: "b,d₁", pred: "d₂", draft: "d₂", ok: true },
  { idx: 2, given: "b,d₁,d₂", pred: "d₃", draft: "d₃", ok: true },
  { idx: 3, given: "b,d₁,d₂,d₃", pred: "≠ d₄", draft: "d₄", ok: false },
  { idx: 4, given: "b,d₁..d₄", pred: "new", draft: "—", ok: null },
];

const AlignSection: React.FC = () => {
  const p1 = useEnter(0);
  const rowsP = useEnter(24);
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  return (
    <AbsoluteFill>
      <Header text="⑤ 逐行比对：接受最长的连续命中前缀" accent={GREEN} opacity={p1} />
      <div style={{ position: "absolute", top: 290, left: 0, width: "100%", display: "flex", justifyContent: "center" }}>
        <div style={{ width: 1240, fontFamily: MONO }}>
          <div
            style={{
              display: "grid",
              gridTemplateColumns: "0.8fr 1.9fr 1.5fr 1.1fr 0.9fr",
              padding: "14px 24px",
              color: MUTED,
              fontSize: 22,
              borderBottom: `1.5px solid ${LINE}`,
            }}
          >
            <div>row</div>
            <div>该行上下文</div>
            <div>Target 预测 t̂ᵢ</div>
            <div>Draft dᵢ</div>
            <div>判定</div>
          </div>
          {TABLE.map((r, i) => {
            const rp = spring({ frame: frame - 24 - i * 18, fps, config: { damping: 200 } });
            const accent = r.ok === true ? GREEN : r.ok === false ? RED : MUTED;
            return (
              <div
                key={r.idx}
                style={{
                  display: "grid",
                  gridTemplateColumns: "0.8fr 1.9fr 1.5fr 1.1fr 0.9fr",
                  padding: "16px 24px",
                  alignItems: "center",
                  fontSize: 25,
                  color: FG,
                  background: r.ok === false ? RED + "14" : "transparent",
                  borderLeft: `4px solid ${accent}`,
                  opacity: rp,
                  transform: `translateX(${interpolate(rp, [0, 1], [40, 0])}px)`,
                }}
              >
                <div style={{ color: MUTED }}>{r.idx}</div>
                <div style={{ color: r.idx === 0 ? YELLOW : MUTED }}>{r.given}</div>
                <div style={{ color: r.ok === false ? RED : GREEN }}>{r.pred}</div>
                <div style={{ color: r.draft === "—" ? MUTED : BLUE }}>{r.draft}</div>
                <div style={{ fontSize: 32, color: accent, fontWeight: 800 }}>
                  {r.ok === true ? "✓" : r.ok === false ? "✗" : ""}
                </div>
              </div>
            );
          })}
        </div>
      </div>
      <div
        style={{
          position: "absolute",
          bottom: 150,
          width: "100%",
          display: "flex",
          justifyContent: "center",
          opacity: rowsP,
        }}
      >
        <Latex
          tex={String.raw`k^\* = \min\{\, i : \hat{t}_i \neq d_{i+1} \,\}\quad\Rightarrow\quad \text{接受长度} = 3`}
          color={GREEN}
          fontSize={32}
        />
      </div>
      <Caption opacity={rowsP}>
        row @ 给定上下文 → 预测“下一个 token”；第一个不命中处停止 ⇒ 接受长度 = 连续命中数 = 3
      </Caption>
    </AbsoluteFill>
  );
};

// ------------------------------------------------------------- 6. accept
const AcceptSection: React.FC = () => {
  const p1 = useEnter(0);
  const p2 = useEnter(30);
  const p3 = useEnter(56);
  const cands = ["d₁", "d₂", "d₃", "d₄"];
  return (
    <AbsoluteFill>
      <Header text="⑥ 接受命中前缀 + 在被拒处补采一个修正 token" accent={GREEN} opacity={p1} />
      <div
        style={{
          position: "absolute",
          top: 490,
          width: "100%",
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          gap: 16,
        }}
      >
        <Token label="b" color={YELLOW} glow fs={30} />
        {cands.map((t, i) => {
          const accepted = i < 3;
          return (
            <div key={t} style={{ display: "flex", gap: 16, alignItems: "center", opacity: p2 }}>
              <Token label={t} color={accepted ? GREEN : RED} glow={accepted} dim={!accepted} strike={!accepted} />
            </div>
          );
        })}
        <div style={{ display: "flex", alignItems: "center", gap: 14, opacity: p3 }}>
          <div style={{ fontFamily: MONO, fontSize: 26, color: MUTED }}>+补采</div>
          <Token label="d₄′" color={PEACH} glow fs={28} />
        </div>
      </div>
      <div
        style={{
          position: "absolute",
          top: 632,
          width: "100%",
          textAlign: "center",
          fontSize: 30,
          color: FG,
          opacity: p3,
        }}
      >
        本轮提交：<span style={{ color: YELLOW }}>b</span> +{" "}
        <span style={{ color: GREEN }}>d₁ d₂ d₃</span> + <span style={{ color: PEACH }}>d₄′</span> = 净增{" "}
        <span style={{ color: GREEN, fontWeight: 800 }}>4</span> 个 token
      </div>
      <Caption opacity={p3}>
        d₄ 被拒 → 用该行 Target 分布（或 max(0,p−q) 修正分布）补采一个 token，不浪费这一行
      </Caption>
    </AbsoluteFill>
  );
};

// ------------------------------------------------------------- 7. KDA 回滚
const Panel: React.FC<{ title: string; color: string; opacity?: number; children: React.ReactNode }> = ({
  title,
  color,
  opacity = 1,
  children,
}) => (
  <div
    style={{
      width: 730,
      height: 430,
      borderRadius: 20,
      border: `2px solid ${color}`,
      background: color + "0e",
      padding: 26,
      opacity,
      display: "flex",
      flexDirection: "column",
      gap: 18,
    }}
  >
    <div style={{ fontSize: 28, fontWeight: 800, color }}>{title}</div>
    <div style={{ flex: 1, display: "flex", flexDirection: "column", justifyContent: "center", gap: 16 }}>
      {children}
    </div>
  </div>
);

const KdaSection: React.FC = () => {
  const p1 = useEnter(0);
  const pL = useEnter(18);
  const pR = useEnter(44);
  return (
    <AbsoluteFill>
      <Header text="⑦ 传统 Attention vs KDA：怎么算、怎么缓存" accent={MAUVE} opacity={p1} />
      <div style={{ position: "absolute", top: 296, width: "100%", display: "flex", justifyContent: "center", gap: 36 }}>
        <Panel title="传统 Attention" color={TEAL} opacity={pL}>
          <div style={{ fontFamily: MONO, fontSize: 21, color: MUTED }}>每个 token 算一组 K/V：</div>
          <Latex tex={String.raw`k_t = x_t W_k,\quad v_t = x_t W_v`} color={FG} fontSize={24} />
          <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
            {["k₁v₁", "k₂v₂", "k₃v₃", "k₄v₄", "…"].map((t, i) => (
              <Token key={i} label={t} color={TEAL} w={82} h={46} fs={17} />
            ))}
          </div>
          <div style={{ fontFamily: MONO, fontSize: 21, color: TEAL }}>
            缓存：<b>全部历史 K/V</b> → 随序列增长，O(L)
          </div>
        </Panel>
        <Panel title="KDA（线性注意力）" color={MAUVE} opacity={pR}>
          <div style={{ fontFamily: MONO, fontSize: 19, color: MUTED }}>
            delta-rule 就地更新固定状态（d∈R^V 增量, k∈R^K key, a=exp(g) 衰减门）：
          </div>
          <Latex tex={String.raw`S_0 \leftarrow S_0\,\mathrm{Diag}(a_t) + d_t\,k_t^{\top}`} color={FG} fontSize={24} />
          <div style={{ display: "flex", alignItems: "center", gap: 12 }}>
            <Token label="S₀" color={MAUVE} glow w={92} h={56} fs={26} />
            <div style={{ fontFamily: MONO, fontSize: 20, color: MUTED }}>固定大小 S₀ ∈ R^(V×K)</div>
          </div>
          <div style={{ fontFamily: MONO, fontSize: 21, color: MAUVE }}>
            缓存：<b>只存一个递归状态</b> → O(1)，不随序列增长
          </div>
        </Panel>
      </div>
      <Caption opacity={pR}>
        传统 attention 缓存随长度线性增长；KDA 用一个固定大小的递归状态替代 KV cache
      </Caption>
    </AbsoluteFill>
  );
};

const CacheSection: React.FC = () => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const PHASE = 104;
  const showA = frame < PHASE;
  const enter = spring({ frame, fps, config: { damping: 200 } });
  const CASE = [
    { label: "b", color: YELLOW },
    { label: "d₁", color: BLUE },
    { label: "d₂", color: BLUE },
    { label: "d₃", color: BLUE },
    { label: "d₄", color: BLUE },
  ];
  const tokenP = (i: number) => spring({ frame: frame - 6 - i * 7, fps, config: { damping: 200 } });
  const kvP = (i: number) => spring({ frame: frame - 18 - i * 16, fps, config: { damping: 200 } });

  // KDA 就地更新：S → S₁ … → S₅，每步闪一下
  const fB = frame - PHASE;
  const started = fB >= 12;
  const stepIdx = Math.min(4, Math.max(0, Math.floor((fB - 12) / 17)));
  const localT = fB - 12 - stepIdx * 17;
  const pulse = started && localT >= 0 && localT < 7 ? interpolate(localT, [0, 3, 7], [0, 1, 0]) : 0;
  const stateLabels = ["S₁", "S₂", "S₃", "S₄", "S₅"];
  const stateLabel = started ? stateLabels[stepIdx] : "S₀";
  const curTok = started ? CASE[stepIdx].label : "—";
  return (
    <AbsoluteFill>
      <Header text="⑧ 用输入 case 演示缓存" accent={BLUE} opacity={enter} />
      <div
        style={{
          position: "absolute",
          top: 288,
          width: "100%",
          textAlign: "center",
          fontFamily: MONO,
          fontSize: 20,
          color: MUTED,
        }}
      >
        同一段输入 case：[b, d₁, d₂, d₃, d₄]
      </div>
      <div style={{ position: "absolute", top: 332, width: "100%", display: "flex", justifyContent: "center", gap: 14 }}>
        {CASE.map((t, i) => (
          <div key={i} style={{ opacity: tokenP(i) }}>
            <Token label={t.label} color={t.color} w={84} h={60} fs={26} />
          </div>
        ))}
      </div>

      {/* 传统 Attention */}
      <div style={{ position: "absolute", top: 474, width: "100%", textAlign: "center", opacity: showA ? 1 : 0 }}>
        <div style={{ fontFamily: MONO, fontSize: 25, color: TEAL, marginBottom: 22 }}>
          传统 Attention：每来一个 token 追加一份 K/V
        </div>
        <div style={{ display: "flex", justifyContent: "center", gap: 14 }}>
          {CASE.map((t, i) => (
            <div key={i} style={{ opacity: kvP(i), transform: `translateY(${interpolate(kvP(i), [0, 1], [24, 0])}px)` }}>
              <Token label={`k/v·${t.label}`} color={TEAL} w={110} h={54} fs={18} />
            </div>
          ))}
        </div>
        <div style={{ fontFamily: MONO, fontSize: 22, color: MUTED, marginTop: 24 }}>
          缓存 <b style={{ color: TEAL }}>5 份</b> → 随序列增长 O(L)
        </div>
      </div>

      {/* KDA：同一块内存就地更新，S 逐个变身 */}
      <div style={{ position: "absolute", top: 466, width: "100%", textAlign: "center", opacity: showA ? 0 : 1 }}>
        <div style={{ fontFamily: MONO, fontSize: 25, color: MAUVE, marginBottom: 18 }}>
          KDA：一块内存就地更新，S₀ → S₁ → … → S₅
        </div>
        <div style={{ display: "flex", justifyContent: "center", alignItems: "center", gap: 18 }}>
          <div style={{ fontFamily: MONO, fontSize: 20, color: MUTED }}>并入 {curTok} →</div>
          <div
            style={{
              transform: `scale(${1 + 0.1 * pulse})`,
              filter: pulse > 0 ? `drop-shadow(0 0 ${22 * pulse}px ${MAUVE})` : "none",
            }}
          >
            <Token label={stateLabel} color={MAUVE} glow w={150} h={92} fs={40} />
          </div>
          <div style={{ display: "flex", gap: 6 }}>
            {stateLabels.map((_, i) => (
              <div
                key={i}
                style={{
                  width: 14,
                  height: 14,
                  borderRadius: 999,
                  background: started && i <= stepIdx ? MAUVE : LINE,
                }}
              />
            ))}
          </div>
        </div>
        <div style={{ fontFamily: MONO, fontSize: 22, color: MUTED, marginTop: 22 }}>
          同一块内存，始终 <b style={{ color: MAUVE }}>1 份</b> → O(1)
        </div>
      </div>

      <Caption opacity={enter}>
        {showA
          ? "传统 Attention：序列每长一个 token 就多缓存一份 K/V，随长度线性增长"
          : "KDA：无论多长，只维护一个递归状态 S，在同一块内存里就地更新"}
      </Caption>
    </AbsoluteFill>
  );
};

const StateProblemSection: React.FC = () => {
  const p1 = useEnter(0);
  const p2 = useEnter(24);
  const p3 = useEnter(52);
  const p4 = useEnter(84);
  const snaps = ["S₁", "S₂", "S₃", "S₄"];
  return (
    <AbsoluteFill>
      <Header text="⑨ 投机解码下的问题：每个 draft token 都要存一份状态" accent={RED} opacity={p1} />
      <div
        style={{
          position: "absolute",
          top: 248,
          width: "100%",
          textAlign: "center",
          fontFamily: MONO,
          fontSize: 23,
          color: MUTED,
          opacity: p1,
        }}
      >
        为验证「不同输入下的输出」并支持回滚 —— 每个 draft token 都要存一份完整状态 S [V, K]
      </div>
      <div style={{ position: "absolute", top: 344, width: "100%", display: "flex", justifyContent: "center", gap: 26, opacity: p2 }}>
        {snaps.map((s, i) => {
          const rejected = i === 3;
          const committed = i === 2;
          const c = rejected ? RED : committed ? GREEN : BLUE;
          const lab = rejected ? "拒绝" : committed ? "接受 · 提交" : "接受";
          return (
            <div key={i} style={{ display: "flex", flexDirection: "column", alignItems: "center", gap: 10 }}>
              <Token label={s} color={c} glow={committed} dim={rejected} strike={rejected} w={104} h={64} fs={26} />
              <div style={{ fontFamily: MONO, fontSize: 18, color: c }}>{lab}</div>
            </div>
          );
        })}
      </div>
      <div style={{ position: "absolute", top: 500, width: "100%", textAlign: "center", fontFamily: MONO, fontSize: 24, color: FG, opacity: p3 }}>
        只接受 3 个，却<b style={{ color: RED }}>必须存 4 份</b>完整状态 —— 快照数 = draft 长度 γ
      </div>
      <div
        style={{
          position: "absolute",
          top: 584,
          width: "100%",
          display: "flex",
          justifyContent: "center",
          alignItems: "center",
          gap: 20,
          opacity: p4,
        }}
      >
        <div style={{ fontFamily: MONO, fontSize: 22, color: MUTED }}>
          丢弃 S₁ S₂ S₄ → 只把接受终态 <span style={{ color: GREEN }}>S₃</span> 提交到
        </div>
        <Token label="MambaPool" color={GREEN} glow w={210} h={62} fs={24} />
      </div>
      <div style={{ position: "absolute", top: 682, width: "100%", textAlign: "center", fontFamily: MONO, fontSize: 21, color: MUTED, opacity: p4 }}>
        问题：中间状态快照 intermediate_ssm 随「并发 × γ」爆炸
      </div>
      <Caption opacity={p4}>
        快照内存 ≈ 并发 × γ × [HV, V, K] —— 这就是要把「每 draft token 一份状态」干掉的原因
      </Caption>
    </AbsoluteFill>
  );
};

const ReplaySsmSection: React.FC = () => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const enter = spring({ frame, fps, config: { damping: 200 } });
  const P2 = 118;
  const P3 = 232;

  const slotP = (i: number) => spring({ frame: frame - 24 - i * 20, fps, config: { damping: 200 } });
  const flushP = spring({ frame: frame - 24 - 4 * 20, fps, config: { damping: 200 } });
  const fp = (d: number) => spring({ frame: frame - P2 - d, fps, config: { damping: 200 } });
  const g3 = (d: number) => spring({ frame: frame - P3 - d, fps, config: { damping: 200 } });

  const phaseStyle: React.CSSProperties = {
    position: "absolute",
    top: 200,
    left: 0,
    width: "100%",
    display: "flex",
    flexDirection: "column",
    alignItems: "center",
  };

  return (
    <AbsoluteFill>
      <Header text="⑩ ReplaySSM：怎么做" accent={PEACH} opacity={enter} />

      {/* Phase 1 */}
      <div style={{ ...phaseStyle, opacity: frame < P2 ? 1 : 0 }}>
        <div style={{ fontFamily: MONO, fontSize: 24, color: MUTED, marginBottom: 44 }}>
          ① 不再每步读写整个状态：checkpoint 每步只读，最近 L 步只追加小记录
        </div>
        <div style={{ display: "flex", justifyContent: "center", alignItems: "center", gap: 24 }}>
          <div style={{ display: "flex", flexDirection: "column", alignItems: "center", gap: 10 }}>
            <Token label="S₀" color={MAUVE} glow w={110} h={82} fs={36} />
            <div style={{ fontFamily: MONO, fontSize: 18, color: TEAL }}>S₀ ∈ R^(V×K) · 每步只读</div>
          </div>
          <div style={{ fontFamily: MONO, fontSize: 28, color: MUTED }}>+</div>
          <div style={{ display: "flex", flexDirection: "column", alignItems: "center", gap: 12 }}>
            <div style={{ display: "flex", gap: 12, alignItems: "center" }}>
              {[0, 1, 2, 3].map((i) => (
                <div
                  key={i}
                  style={{ opacity: slotP(i), transform: `translateY(${interpolate(slotP(i), [0, 1], [26, 0])}px)` }}
                >
                  <div
                    style={{
                      padding: "10px 14px",
                      borderRadius: 10,
                      border: `1.5px solid ${PEACH}`,
                      fontFamily: MONO,
                      fontSize: 18,
                      color: PEACH,
                    }}
                  >
                    (d,k,g)
                  </div>
                </div>
              ))}
              <div style={{ fontFamily: MONO, fontSize: 24, color: MUTED, opacity: slotP(3) }}>…</div>
            </div>
            <div style={{ fontFamily: MONO, fontSize: 18, color: PEACH }}>环形缓存：最近 L 步 (d, k, g)</div>
          </div>
        </div>
        <div
          style={{
            marginTop: 26,
            display: "flex",
            justifyContent: "center",
            gap: 34,
            fontFamily: MONO,
            fontSize: 19,
            color: MUTED,
            opacity: flushP,
          }}
        >
          <div>
            <b style={{ color: PEACH }}>d</b> ∈ R<sup>V</sup> · 写入增量 (delta)
          </div>
          <div>
            <b style={{ color: PEACH }}>k</b> ∈ R<sup>K</sup> · key
          </div>
          <div>
            <b style={{ color: PEACH }}>g</b> ∈ R<sup>K</sup> · 衰减门 (log)
          </div>
        </div>
        <div
          style={{
            marginTop: 26,
            display: "flex",
            justifyContent: "center",
            gap: 56,
            fontFamily: MONO,
            fontSize: 22,
            color: MUTED,
            opacity: flushP,
          }}
        >
          <div>· 每步只 append，不写状态</div>
          <div>
            · 每 L 步 <span style={{ color: PEACH }}>flush</span> 一次全状态
          </div>
        </div>
        <div style={{ marginTop: 26, fontFamily: MONO, fontSize: 24, color: FG, opacity: flushP }}>
          状态流量 读+写 ≈ 8·d·n → <b style={{ color: GREEN }}>只读 ≈ 4·d·n</b>
        </div>
      </div>

      {/* Phase 2 */}
      <div style={{ ...phaseStyle, top: 210, opacity: frame >= P2 && frame < P3 ? 1 : 0 }}>
        <div style={{ fontFamily: MONO, fontSize: 24, color: MUTED, marginBottom: 46 }}>
          ② 用 S₀ + 环「重放」重建（[V,K] 状态从不整块写回）
        </div>
        <div style={{ display: "flex", justifyContent: "center", alignItems: "center", gap: 20, opacity: fp(0) }}>
          <Token label="S₀" color={MAUVE} glow w={92} h={66} fs={28} />
          <div style={{ fontFamily: MONO, fontSize: 26, color: MUTED }}>+</div>
          <div
            style={{
              padding: "10px 16px",
              borderRadius: 10,
              border: `1.5px dashed ${PEACH}`,
              fontFamily: MONO,
              fontSize: 20,
              color: PEACH,
            }}
          >
            环 (d,k,g)
          </div>
          <div style={{ fontFamily: MONO, fontSize: 26, color: MUTED }}>→</div>
          <div
            style={{
              padding: "10px 16px",
              borderRadius: 10,
              border: `1.5px solid ${TEAL}`,
              fontFamily: MONO,
              fontSize: 20,
              color: TEAL,
            }}
          >
            重建 K-tile
          </div>
          <div style={{ fontFamily: MONO, fontSize: 26, color: MUTED }}>→</div>
          <div style={{ fontFamily: MONO, fontSize: 24, color: GREEN }}>· q → o</div>
        </div>
        <div style={{ marginTop: 46, opacity: fp(18) }}>
          <Latex tex={String.raw`S = \mathrm{Diag}(A)\,S_0 + \sum_j d_j\,(W_j \odot k_j)^{\top}`} color={FG} fontSize={30} />
        </div>
        <div style={{ marginTop: 30, fontFamily: MONO, fontSize: 21, color: MUTED, opacity: fp(38), textAlign: "center" }}>
          重建在 K-tile 上即时完成，立即与 q 读出行输出 → [V,K] 整块状态从不落 HBM
        </div>
      </div>

      {/* Phase 3 */}
      <div style={{ ...phaseStyle, top: 210, opacity: frame >= P3 ? 1 : 0 }}>
        <div style={{ fontFamily: MONO, fontSize: 24, color: MUTED, marginBottom: 46 }}>
          ③ spec 场景：逐 token 完整快照 → 输入小环 + commit 时 exact-fold
        </div>
        <div style={{ display: "flex", justifyContent: "center", alignItems: "center", gap: 22, opacity: g3(0) }}>
          <div style={{ display: "flex", gap: 10 }}>
            {["S₁", "S₂", "S₃", "S₄"].map((s, i) => (
              <Token key={i} label={s} color={RED} dim strike w={70} h={48} fs={20} />
            ))}
          </div>
          <div style={{ fontFamily: MONO, fontSize: 26, color: MUTED }}>→</div>
          <div
            style={{
              padding: "10px 16px",
              borderRadius: 10,
              border: `1.5px dashed ${PEACH}`,
              fontFamily: MONO,
              fontSize: 19,
              color: PEACH,
            }}
          >
            环：(raw v, k, g, β)
          </div>
          <div style={{ fontFamily: MONO, fontSize: 26, color: MUTED }}>→</div>
          <div
            style={{
              padding: "10px 16px",
              borderRadius: 10,
              border: `1.5px solid ${GREEN}`,
              fontFamily: MONO,
              fontSize: 19,
              color: GREEN,
            }}
          >
            commit exact-fold
          </div>
        </div>
        <div style={{ marginTop: 48, fontFamily: MONO, fontSize: 24, color: FG, opacity: g3(22) }}>
          commit 时从 S₀ 精确重放接受前缀 → <b style={{ color: GREEN }}>逐位一致</b>
        </div>
        <div style={{ marginTop: 26, fontFamily: MONO, fontSize: 21, color: MUTED, opacity: g3(42) }}>
          省掉 γ 份完整状态快照 → 「并发 × γ」显存爆炸解除
        </div>
      </div>

      <Caption opacity={enter}>
        ReplaySSM = checkpoint + 最近 L 步输入环 + 重放重建 —— 替代每步整块读写状态 / 逐 token 快照
      </Caption>
    </AbsoluteFill>
  );
};

// ------------------------------------------------------------- 8. summary
const SummarySection: React.FC = () => {
  const p = useEnter(0);
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const items: [string, string][] = [
    ["①", "bonus (b) = Target 自己产出的下一个 token"],
    ["②", "Draft 提议 γ 个候选 d₁…d_γ"],
    ["③", "Target 输出 hidden_state 矩阵 H [T, d]，行 i = 前缀到 i 的状态（EAGLE/MTP）"],
    ["④", "H 逐行过 lm_head + softmax → 每行的下一个 token 分布 P"],
    ["⑤", "逐行 argmax/采样 → 与 draft 比对 → 接受最长命中前缀（本例 3）"],
    ["⑥", "被拒处补采 1 个修正 token → 本轮净增 4"],
    ["⑦", "传统 Attention 缓存 KV（O(L)） vs KDA 缓存递归状态（O(1)）"],
    ["⑧", "用 case 演示：Attention 追加多份 K/V；KDA 就地更新 1 份 S"],
    ["⑨", "投机解码问题：每 draft token 存一份状态快照 → 随 并发×γ 爆炸"],
    ["⑩", "ReplaySSM：S₀ + 最近 L 步环 + 重放重建，替代逐 token 快照"],
  ];
  return (
    <AbsoluteFill style={{ justifyContent: "center", alignItems: "center" }}>
      <div style={{ opacity: p, width: 1360 }}>
        <div style={{ fontSize: 52, fontWeight: 900, color: FG, marginBottom: 30, textAlign: "center" }}>小结</div>
        {items.map(([n, t], i) => (
          <div
            key={i}
            style={{
              display: "flex",
              alignItems: "center",
              gap: 20,
              fontSize: 24,
              color: FG,
              padding: "9px 8px",
              opacity: spring({ frame: frame - 8 - i * 9, fps, config: { damping: 200 } }),
              borderBottom: i < items.length - 1 ? `1px solid ${LINE}` : "none",
            }}
          >
            <span style={{ color: BLUE, fontFamily: MONO, fontWeight: 800, width: 40 }}>{n}</span>
            <span>{t}</span>
          </div>
        ))}
      </div>
    </AbsoluteFill>
  );
};

// ------------------------------------------------------------- 根组件
export const SpecDecoding: React.FC = () => {
  const frame = useCurrentFrame();
  return (
    <AbsoluteFill style={{ background: BG, fontFamily: SANS, color: FG }}>
      <StageBar frame={frame} />
      <Sequence from={S.title[0]} durationInFrames={S.title[1] - S.title[0]}>
        <TitleSection />
      </Sequence>
      <Sequence from={S.bonus[0]} durationInFrames={S.bonus[1] - S.bonus[0]}>
        <BonusSection />
      </Sequence>
      <Sequence from={S.draft[0]} durationInFrames={S.draft[1] - S.draft[0]}>
        <DraftSection />
      </Sequence>
      <Sequence from={S.hidden[0]} durationInFrames={S.hidden[1] - S.hidden[0]}>
        <HiddenSection />
      </Sequence>
      <Sequence from={S.lmhead[0]} durationInFrames={S.lmhead[1] - S.lmhead[0]}>
        <LmHeadSection />
      </Sequence>
      <Sequence from={S.align[0]} durationInFrames={S.align[1] - S.align[0]}>
        <AlignSection />
      </Sequence>
      <Sequence from={S.accept[0]} durationInFrames={S.accept[1] - S.accept[0]}>
        <AcceptSection />
      </Sequence>
      <Sequence from={S.kda[0]} durationInFrames={S.kda[1] - S.kda[0]}>
        <KdaSection />
      </Sequence>
      <Sequence from={S.cache[0]} durationInFrames={S.cache[1] - S.cache[0]}>
        <CacheSection />
      </Sequence>
      <Sequence from={S.stateprob[0]} durationInFrames={S.stateprob[1] - S.stateprob[0]}>
        <StateProblemSection />
      </Sequence>
      <Sequence from={S.replayssm[0]} durationInFrames={S.replayssm[1] - S.replayssm[0]}>
        <ReplaySsmSection />
      </Sequence>
      <Sequence from={S.summary[0]} durationInFrames={S.summary[1] - S.summary[0]}>
        <SummarySection />
      </Sequence>
    </AbsoluteFill>
  );
};
