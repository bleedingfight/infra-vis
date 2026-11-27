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
// 配色：复用主题，按 DASC 语义分配
//   K 轴 = 蓝   V 轴 = 绿   decay = 青
//   keep/global = 绿   omit/local = 红   compact = teal   scratch = 紫
// ---------------------------------------------------------------------------
const C = {
  bg: THEME.bg,
  fg: THEME.fg,
  muted: THEME.muted,
  surface: THEME.surface,
  border: THEME.border,
  mantle: THEME.mantle,
  k: THEME.kBlue, // 蓝：K / key-channel
  v: THEME.vGreen, // 绿：V / value
  decay: THEME.decay, // 青：衰减曲线
  keep: THEME.green, // 绿：保留 / global
  omit: THEME.red, // 红：省略 / local
  compact: THEME.teal, // teal：紧凑池
  scratch: THEME.mauve, // 紫：共享 scratch
  hot: THEME.yellow, // 黄：强调
  onAccent: THEME.onAccent,
  mono: THEME.fontFamilyMono,
};

export const FPS = 30;
const SCENE = [200, 250, 340, 330, 300, 340, 330, 290, 350, 300, 260, 220];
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
const lerp = (a: number, b: number, t: number) => a + (b - a) * t;

// ---------------------------------------------------------------------------
// 绘制原语
// ---------------------------------------------------------------------------
const Tex: React.FC<{ tex: string; size?: number; color?: string; center?: boolean }> = ({
  tex,
  size = 28,
  color,
  center,
}) => (
  <div
    style={{
      fontSize: size,
      color: color ?? C.fg,
      lineHeight: 1.35,
      textAlign: center ? "center" : undefined,
    }}
    dangerouslySetInnerHTML={{
      __html: katex.renderToString(tex, { throwOnError: false }),
    }}
  />
);

/** 行内 KaTeX：嵌在中文句子里的小公式 */
const IM: React.FC<{ tex: string; size?: number; color?: string }> = ({ tex, size = 20, color }) => (
  <span
    style={{
      fontSize: size,
      color: color ?? "inherit",
      display: "inline-block",
      verticalAlign: "middle",
      margin: "0 2px",
    }}
    dangerouslySetInnerHTML={{ __html: katex.renderToString(tex, { throwOnError: false }) }}
  />
);

const SceneTitle: React.FC<{ text: React.ReactNode; sub?: React.ReactNode }> = ({ text, sub }) => (
  <div style={{ position: "absolute", top: 46, left: 0, right: 0, textAlign: "center" }}>
    <div style={{ fontSize: 46, fontWeight: 800, color: C.fg }}>{text}</div>
    {sub ? <div style={{ fontSize: 22, color: C.muted, marginTop: 8 }}>{sub}</div> : null}
  </div>
);

const Caption: React.FC<{ lines: React.ReactNode[]; start: number; gap?: number }> = ({
  lines,
  start,
  gap = 14,
}) => {
  const f = useCurrentFrame();
  return (
    <div
      style={{
        position: "absolute",
        bottom: 44,
        left: 0,
        right: 0,
        textAlign: "center",
        opacity: ease(f, start, start + 22),
      }}
    >
      {lines.map((ln, i) => (
        <div key={i} style={{ fontSize: 22, color: i === 0 ? C.fg : C.muted, marginTop: i ? gap : 0 }}>
          {ln}
        </div>
      ))}
    </div>
  );
};

const SvgDefs: React.FC = () => (
  <svg width={0} height={0} style={{ position: "absolute" }}>
    <defs>
      {(
        [
          ["k", C.k],
          ["v", C.v],
          ["decay", C.decay],
          ["keep", C.keep],
          ["omit", C.omit],
          ["compact", C.compact],
          ["scratch", C.scratch],
          ["hot", C.hot],
          ["muted", C.muted],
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
    </defs>
  </svg>
);

const ArrowSvg: React.FC<{ children: React.ReactNode }> = ({ children }) => (
  <svg
    style={{ position: "absolute", inset: 0, width: "100%", height: "100%", pointerEvents: "none" }}
  >
    {children}
  </svg>
);

/** 一颗小方块（矩阵单元 / 通道） */
const Cell: React.FC<{
  x: number;
  y: number;
  size: number;
  fill: string;
  opacity?: number;
  r?: number;
}> = ({ x, y, size, fill, opacity = 1, r = 2 }) => (
  <div
    style={{
      position: "absolute",
      left: x,
      top: y,
      width: size,
      height: size,
      background: fill,
      opacity,
      borderRadius: r,
      boxSizing: "border-box",
    }}
  />
);

/** 一条横向内存条，ratio∈[0,1] 表示占满比例 */
const MemBar: React.FC<{
  x: number;
  y: number;
  w: number;
  h: number;
  ratio: number;
  color: string;
  label?: React.ReactNode;
}> = ({ x, y, w, h, ratio, color, label }) => (
  <>
    <div
      style={{
        position: "absolute",
        left: x,
        top: y,
        width: w,
        height: h,
        background: C.mantle,
        border: `2px solid ${C.border}`,
        borderRadius: 8,
        overflow: "hidden",
        boxSizing: "border-box",
      }}
    >
      <div
        style={{
          width: `${Math.max(0, Math.min(1, ratio)) * 100}%`,
          height: "100%",
          background: color,
          borderRadius: 6,
        }}
      />
    </div>
    {label ? (
      <div
        style={{
          position: "absolute",
          left: x + w + 14,
          top: y + h / 2 - 12,
          fontSize: 18,
          color: C.muted,
          fontFamily: C.mono,
          whiteSpace: "nowrap",
        }}
      >
        {label}
      </div>
    ) : null}
  </>
);

// ---------------------------------------------------------------------------
// Scene 1：KDA 循环状态 —— 显存瓶颈
// ---------------------------------------------------------------------------
const S1State: React.FC = () => {
  const f = useCurrentFrame();
  const gridN = 16;
  const cell = 20;
  const gx = 560;
  const gy = 250;
  const cells: React.ReactNode[] = [];
  const cellsIn = ease(f, 30, 90);
  for (let r = 0; r < gridN; r++) {
    for (let c = 0; c < gridN; c++) {
      const grow = Math.max(0, Math.min(1, cellsIn * 1.3 - ((r + c) / (2 * gridN)) * 0.3));
      cells.push(
        <Cell
          key={`${r}-${c}`}
          x={gx + c * cell}
          y={gy + r * cell}
          size={cell - 2}
          fill={(r + c) % 2 === 0 ? C.k : C.v}
          opacity={0.18 + 0.5 * grow}
        />
      );
    }
  }
  const slots = 1 + Math.floor(ease(f, 120, 190) * 31);
  return (
    <AbsoluteFill style={{ background: C.bg }}>
      <SceneTitle
        text="① KDA 的循环状态：显存瓶颈"
        sub={
          <>
            每个 (layer, head) 维护一份 <IM tex="S \in \mathbb{R}^{d_v \times d_k}" size={22} /> 的衰减状态，随并发线性增长
          </>
        }
      />
      {cells}
      {/* 行/列标注 */}
      <div style={{ position: "absolute", left: gx - 110, top: gy + 150, width: 104, textAlign: "right" }}>
        <Tex tex="d_v = 128" size={20} color={C.v} />
      </div>
      <div style={{ position: "absolute", left: gx + 130, top: gy + gridN * cell + 12 }}>
        <Tex tex="d_k = 128\ (\text{key channels})" size={20} color={C.k} />
      </div>
      <div style={{ position: "absolute", left: gx, top: gy - 40, fontSize: 20, color: C.muted }}>
        一个 head 的状态 <IM tex="S" size={20} color={C.muted} />
      </div>

      {/* 右侧：规模 + 内存条 */}
      <div style={{ position: "absolute", left: 1080, top: 250, width: 760 }}>
        <Tex tex="\text{总状态} = L_{\text{KDA}} \times H \times d_v \times d_k \times \text{slots}" size={24} color={C.fg} />
        <div style={{ marginTop: 18 }}>
          <Tex tex="= 69 \times 96 \times 128 \times 128 \times \text{slots}" size={22} color={C.muted} />
        </div>
        <div style={{ marginTop: 8 }}>
          <Tex tex="(\text{K3：69 个 KDA 层，每层 } 96 \text{ 个 head，} d_v=d_k=128)" size={16} color={C.muted} />
        </div>
        <div style={{ marginTop: 56, fontSize: 20, color: C.fg }}>并发 slots</div>
        <div style={{ marginTop: 10, fontSize: 44, fontWeight: 900, color: C.hot, fontFamily: C.mono }}>
          {slots}
        </div>
        <div style={{ marginTop: 40 }}>
          <MemBar x={0} y={0} w={620} h={34} ratio={0.2 + 0.8 * ease(f, 120, 190)} color={C.hot} label="状态显存" />
        </div>
        <div style={{ marginTop: 26, fontSize: 19, color: C.muted }}>
          这是 KV cache 之外的第二块大显存
        </div>
      </div>

      <Caption
        start={150}
        lines={[
          "并发越高，这份循环状态占的显存越大 → 直接限制能开多少并发",
          "目标：在几乎不掉精度的前提下，把这部分显存压下来",
        ]}
      />
    </AbsoluteFill>
  );
};

// ---------------------------------------------------------------------------
// Scene 2：每个 key channel 衰减不同
// ---------------------------------------------------------------------------
const S2Decay: React.FC = () => {
  const f = useCurrentFrame();
  const X0 = 360;
  const Y0 = 720;
  const Wp = 1200;
  const Hp = 380;
  // 5 条代表通道，衰减速率不同（λ 越大衰减越快）
  const chans = [
    { l: 0.09, color: C.keep, k: "慢衰减 → 长记忆" },
    { l: 0.16, color: C.decay, k: "" },
    { l: 0.28, color: C.decay, k: "" },
    { l: 0.5, color: C.omit, k: "" },
    { l: 0.9, color: C.omit, k: "快衰减 → 短记忆" },
  ];
  const curve = (lambda: number, prog: number) => {
    const N = 80;
    let d = "";
    for (let i = 0; i <= N; i++) {
      const t = (i / N) * prog;
      const y = Math.exp(-lambda * t * 6);
      const px = X0 + (i / N) * Wp;
      const py = Y0 - y * Hp;
      d += `${i === 0 ? "M" : "L"} ${px.toFixed(1)} ${py.toFixed(1)} `;
    }
    return d;
  };
  const prog = ease(f, 40, 150);
  return (
    <AbsoluteFill style={{ background: C.bg }}>
      <SceneTitle
        text="② 核心洞察：每个 key channel 的记忆长度不同"
        sub={
          <>
            KDA 是衰减型线性注意力，状态按 channel 以 <IM tex="g_s" size={22} /> 指数衰减 —— 快衰减的通道「早忘」
          </>
        }
      />
      <ArrowSvg>
        {/* 坐标轴 */}
        <line x1={X0} y1={Y0} x2={X0 + Wp + 30} y2={Y0} stroke={C.muted} strokeWidth={2} />
        <line x1={X0} y1={Y0} x2={X0} y2={Y0 - Hp - 10} stroke={C.muted} strokeWidth={2} />
        {chans.map((ch, i) => (
          <path key={i} d={curve(ch.l, prog)} fill="none" stroke={ch.color} strokeWidth={3} opacity={0.9} />
        ))}
      </ArrowSvg>
      <div style={{ position: "absolute", left: X0 + Wp / 2 - 80, top: Y0 + 18, fontSize: 20, color: C.muted }}>
        token 距离 <IM tex="t" size={20} color={C.muted} />
      </div>
      <div style={{ position: "absolute", left: X0 - 225, top: Y0 - Hp - 74, width: 215, textAlign: "right" }}>
        <div style={{ fontSize: 19, color: C.muted }}>状态权重</div>
        <div style={{ marginTop: 2 }}>
          <Tex tex="y(t)=e^{g_s\,t}" size={18} color={C.muted} />
        </div>
        <div style={{ fontSize: 14, color: C.muted }}>归一化：<IM tex="y(0)=1" size={14} color={C.muted} /></div>
      </div>
      <div style={{ position: "absolute", left: X0 + 60, top: Y0 - Hp - 6, fontSize: 19, color: C.keep, fontWeight: 700 }}>
        慢衰减 → 长记忆（保留）
      </div>
      <div style={{ position: "absolute", left: X0 + 40, top: Y0 - 60, fontSize: 19, color: C.omit, fontWeight: 700 }}>
        快衰减 → 短记忆（可丢）
      </div>

      <div style={{ position: "absolute", left: 1180, top: 156, width: 700 }}>
        {/* a_s 从哪来：输入投影 */}
        <Tex
          tex={`\\textcolor{${C.decay}}{a_s}=\\textcolor{${C.hot}}{g_b}\\big(\\textcolor{${C.hot}}{g_a}(\\textcolor{${C.decay}}{x_t})\\big)`}
          size={19}
        />
        <div style={{ marginTop: 3, fontSize: 14, color: C.muted }}>
          输入投影（低秩，rank = <IM tex="d_k" size={14} color={C.muted} />）→ 每个{" "}
          <IM tex="(h,k)" size={14} color={C.muted} /> 一个标量
        </div>
        {/* 衰减率 */}
        <div style={{ marginTop: 9 }}>
          <Tex
            tex={`\\textcolor{${C.decay}}{g_s}=-\\exp(\\textcolor{${C.hot}}{A_{\\log}})\\cdot\\mathrm{softplus}(\\textcolor{${C.decay}}{a_s}+\\textcolor{${C.hot}}{d})\\ <\\ 0`}
            size={19}
          />
        </div>
        {/* 图例：两个不同的量，逗号分隔 */}
        <div style={{ marginTop: 10, fontSize: 16 }}>
          <span style={{ color: C.hot, fontWeight: 800 }}>■ 权重参数（训练得到）</span>
          <span style={{ color: C.muted }}>：</span>
          <IM tex="A_{\log},\ d=\mathrm{dt\_bias},\ g_a,\ g_b" size={16} color={C.hot} />
        </div>
        <div style={{ marginTop: 4, fontSize: 16 }}>
          <span style={{ color: C.decay, fontWeight: 800 }}>■ 计算值（前向得到）</span>
          <span style={{ color: C.muted }}>：</span>
          <IM tex="a_s,\ g_s,\ e^{g_s},\ \beta_t,\ q_t,\ k_t,\ v_t,\ S_t" size={16} color={C.decay} />
        </div>
        <div style={{ marginTop: 12 }}>
          <Tex tex="S_t = S_{t-1}\,\mathrm{diag}(e^{g_s}) + \beta_t\,(v_t - S_{t-1}^{\top}k_t)\,k_t^{\top}" size={18} color={C.decay} />
        </div>
        <div style={{ marginTop: 8, fontSize: 17, color: C.muted, lineHeight: 1.65 }}>
          快衰减通道在长上下文里贡献趋近 0，却仍占同样的显存 —— 可压缩空间
        </div>
      </div>

      <Caption
        start={170}
        lines={[
          "关键：不要一刀切地压同一维度，而是按每个通道「记忆能留多久」来取舍",
          <>
            记忆长度 = retention horizon <IM tex="H_s=\ln\varepsilon / g_s" size={22} />（落到 <IM tex="\varepsilon=10^{-3}" size={22} /> 的步数）
          </>,
        ]}
      />
    </AbsoluteFill>
  );
};

// ---------------------------------------------------------------------------
// Scene 2b：遗忘门与 Delta 规则 —— update 到底写什么
// ---------------------------------------------------------------------------
const S2bUpdate: React.FC = () => {
  const f = useCurrentFrame();
  const steps: { n: string; t: React.ReactNode; tex: string; note: React.ReactNode }[] = [
    {
      n: "①",
      t: (
        <>
          输入投影 → <IM tex="q_t,k_t,v_t" size={20} />
        </>
      ),
      tex: `\\textcolor{${C.decay}}{q_t,k_t,v_t}=\\mathrm{Conv1d}\\big(\\textcolor{${C.hot}}{W_{qkv}}\\,\\textcolor{${C.decay}}{x_t}\\big)`,
      note: (
        <>
          <IM tex="x_t" size={15} color={C.decay} /> 当前 token 的 hidden state；
          <IM tex="k_t,q_t" size={15} color={C.decay} /> 再 L2 归一化
        </>
      ),
    },
    {
      n: "②",
      t: "遗忘门先衰减",
      tex: `\\textcolor{${C.decay}}{H}\\leftarrow\\textcolor{${C.decay}}{H}\\odot\\textcolor{${C.decay}}{e^{g_s}}`,
      note: (
        <>
          <IM
            tex={`\\textcolor{${C.decay}}{g_s}=-\\exp(\\textcolor{${C.hot}}{A_{\\log}})\\cdot\\mathrm{softplus}(\\textcolor{${C.decay}}{a_s}+\\textcolor{${C.hot}}{d})`}
            size={15}
          />
          ：权重 + 输入门控（⑤′）
        </>
      ),
    },
    {
      n: "③",
      t: "读出残差",
      tex: `\\textcolor{${C.decay}}{\\tilde v_t}=\\textcolor{${C.decay}}{v_t}-\\textcolor{${C.decay}}{S_{t-1}}^{\\top}\\textcolor{${C.decay}}{k_t}`,
      note: (
        <>
          <IM tex="S_{t-1}" size={15} color={C.decay} /> 上一 token 的循环状态（每层每 head 一份，初始为 0）
        </>
      ),
    },
    {
      n: "④",
      t: (
        <>
          <IM tex="\beta_t" size={20} /> 门控写入 + 输出
        </>
      ),
      tex: `\\textcolor{${C.decay}}{H}\\leftarrow\\textcolor{${C.decay}}{H}+\\textcolor{${C.decay}}{k_t}\\otimes(\\textcolor{${C.decay}}{\\beta_t}\\,\\textcolor{${C.decay}}{\\tilde v_t})`,
      note: (
        <>
          <IM
            tex={`\\textcolor{${C.decay}}{b_t}=\\textcolor{${C.hot}}{W_b}\\,\\textcolor{${C.decay}}{x_t}\\ \\Rightarrow\\ \\textcolor{${C.decay}}{\\beta_t}=\\sigma(\\textcolor{${C.decay}}{b_t})`}
            size={15}
          />
          ；输出{" "}
          <IM tex={`\\textcolor{${C.decay}}{o_t}=\\textcolor{${C.decay}}{S_t}^{\\top}\\textcolor{${C.decay}}{q_t}`} size={15} />
        </>
      ),
    },
  ];
  const rows = [
    { k: "k3", g: -0.0258, e: 0.9745, fg: "2.55%", H: "267.7", keep: true },
    { k: "k7", g: -0.8416, e: 0.4309, fg: "56.9%", H: "8.2", keep: false },
    { k: "k10", g: -0.0178, e: 0.9824, fg: "1.76%", H: "387.2", keep: true },
  ];
  return (
    <AbsoluteFill style={{ background: C.bg }}>
      <SceneTitle
        text={
          <>
            ②′ 遗忘门与 Delta 规则：update 到底写什么
          </>
        }
        sub={
          <>
            <IM tex="e^{g_s}" size={22} /> 是每 token 的保留比例；写入的不是 <IM tex="v_t" size={22} />，而是残差 <IM tex="v_t-S_{t-1}^{\top}k_t" size={22} />
          </>
        }
      />

      <div style={{ position: "absolute", top: 144, left: 0, right: 0, display: "flex", flexDirection: "column", alignItems: "center" }}>
        <Tex
          tex={`\\textcolor{${C.decay}}{g_s}=-\\exp(\\textcolor{${C.hot}}{A_{\\log}})\\cdot\\mathrm{softplus}(\\textcolor{${C.decay}}{a_s}+\\textcolor{${C.hot}}{d})\\ <\\ 0\\quad\\Rightarrow\\quad \\textcolor{${C.decay}}{e^{g_s}}\\in(0,1)`}
          size={23}
        />
        <div style={{ marginTop: 10, display: "flex", flexWrap: "wrap", justifyContent: "center", alignItems: "center", gap: "4px 10px", maxWidth: 1700, fontSize: 16 }}>
          <span style={{ color: C.hot, fontWeight: 800 }}>■ 权重参数（训练得到）</span>
          <IM tex="A_{\log},\ d=\mathrm{dt\_bias},\ W_{qkv},\ W_b,\ g_a,\ g_b" size={16} color={C.hot} />
          <span style={{ color: C.decay, fontWeight: 800, marginLeft: 12 }}>■ 计算值（前向得到）</span>
          <IM tex="a_s,\ g_s,\ e^{g_s},\ \beta_t,\ q_t,\ k_t,\ v_t,\ S_t" size={16} color={C.decay} />
        </div>
      </div>

      {/* 四步流水线 */}
      {steps.map((s, i) => {
        const o = ease(f, 26 + i * 22, 26 + i * 22 + 20);
        return (
          <React.Fragment key={i}>
            <div
              style={{
                position: "absolute",
                left: 100 + i * 430,
                top: 258,
                width: 390,
                height: 232,
                borderRadius: 14,
                background: C.mantle,
                border: `3px solid ${i === 1 ? C.decay : i === 2 ? C.hot : C.k}`,
                opacity: o,
                boxSizing: "border-box",
                padding: "16px 20px",
              }}
            >
              <div style={{ fontSize: 20, fontWeight: 800, color: i === 1 ? C.decay : i === 2 ? C.hot : C.k }}>
                {s.n} {s.t}
              </div>
              <div style={{ marginTop: 12 }}>
                <Tex tex={s.tex} size={19} color={C.fg} />
              </div>
              <div style={{ marginTop: 10, fontSize: 15, color: C.muted, lineHeight: 1.55 }}>{s.note}</div>
            </div>
            {i < steps.length - 1 ? (
              <div style={{ position: "absolute", left: 100 + i * 430 + 396, top: 258 + 100, fontSize: 26, color: C.muted, opacity: o }}>→</div>
            ) : null}
          </React.Fragment>
        );
      })}

      {/* 左下：三个通道的遗忘门表 */}
      <div style={{ position: "absolute", left: 100, top: 530, width: 880, opacity: ease(f, 150, 172) }}>
        <div style={{ fontSize: 20, fontWeight: 700, color: C.fg, marginBottom: 12 }}>
          三个通道的遗忘门（示例 token，同 ⑤ 的算例）
        </div>
        <div style={{ display: "flex", fontSize: 16, color: C.muted, padding: "0 14px 8px", borderBottom: `2px solid ${C.border}` }}>
          <div style={{ width: 80 }}>通道</div>
          <div style={{ width: 150 }}>
            <IM tex="g_s" size={16} color={C.muted} />
          </div>
          <div style={{ width: 230 }}>
            <IM tex="e^{g_s}" size={16} color={C.muted} /> 保留
          </div>
          <div style={{ width: 200 }}>每 token 遗忘</div>
          <div style={{ width: 160 }}>
            <IM tex="H_s" size={16} color={C.muted} />
          </div>
        </div>
        {rows.map((r, i) => {
          const o = ease(f, 170 + i * 16, 170 + i * 16 + 18);
          const col = r.keep ? C.keep : C.omit;
          return (
            <div
              key={r.k}
              style={{
                display: "flex",
                alignItems: "center",
                height: 62,
                padding: "0 14px",
                borderBottom: `1px solid ${C.border}`,
                opacity: o,
              }}
            >
              <div style={{ width: 80, fontSize: 19, fontWeight: 800, color: col, fontFamily: C.mono }}>{r.k}</div>
              <div style={{ width: 150 }}>
                <Tex tex={r.g.toFixed(4)} size={17} color={C.fg} />
              </div>
              <div style={{ width: 230, display: "flex", alignItems: "center", gap: 10 }}>
                <Tex tex={r.e.toFixed(4)} size={17} color={col} />
                <div style={{ width: 120, height: 8, background: C.mantle, borderRadius: 4, overflow: "hidden" }}>
                  <div style={{ width: `${r.e * 100}%`, height: "100%", background: col, borderRadius: 4 }} />
                </div>
              </div>
              <div style={{ width: 200 }}>
                <Tex tex={r.fg} size={17} color={C.muted} />
              </div>
              <div style={{ width: 160 }}>
                <Tex tex={r.H} size={17} color={C.decay} />
              </div>
            </div>
          );
        })}
      </div>

      {/* 右下：为什么是残差 */}
      <div
        style={{
          position: "absolute",
          left: 1040,
          top: 530,
          width: 780,
          height: 380,
          borderRadius: 14,
          background: C.mantle,
          border: `2px solid ${C.hot}`,
          boxSizing: "border-box",
          padding: "18px 26px",
          opacity: ease(f, 130, 152),
        }}
      >
        <div style={{ fontSize: 21, fontWeight: 800, color: C.hot }}>
          为什么 update 不是直接加 <IM tex="v_t" size={21} color={C.hot} />
        </div>
        <div style={{ marginTop: 12 }}>
          <Tex tex="\text{普通累加： } S_t = S_{t-1} + v_t\,k_t^{\top}\ \ \text{(重复写，容量浪费)}" size={17} color={C.muted} />
        </div>
        <div style={{ marginTop: 8 }}>
          <Tex tex="\text{Delta： } S_t = S_{t-1} + (v_t - S_{t-1}^{\top}k_t)\,k_t^{\top}" size={17} color={C.fg} />
        </div>
        <div style={{ marginTop: 12, fontSize: 16, color: C.muted, lineHeight: 1.8 }}>
          <div>
            • 只写「还没存过的」：同样的信息不重复堆叠，容量利用率更高
          </div>
          <div>
            • <IM tex="\beta_t=\sigma(b_t)\in(0,1)" size={16} color={C.muted} /> 控制写入强度
          </div>
          <div>
            • 秩 1 写入 → 各 <IM tex="k" size={16} color={C.muted} /> 通道解耦 → DASC 裁{" "}
            <IM tex="k" size={16} color={C.muted} /> 列在数学上是干净的
          </div>
        </div>
      </div>

      <Caption
        start={250}
        lines={[
          <>
            <IM tex="e^{g_s}" size={22} /> 是每 token 的保留比例：k7 每步只剩 43%，长上下文里贡献趋近 0
          </>,
          <>
            update = 衰减 → 读出 → 残差 → <IM tex="\beta_t" size={22} /> 门控写入；写的是「没存过的」，不是{" "}
            <IM tex="v_t" size={22} /> 本身
          </>,
        ]}
      />
    </AbsoluteFill>
  );
};

// ---------------------------------------------------------------------------
// Scene 3：retention horizon 与选择规则
// ---------------------------------------------------------------------------
const S3Horizon: React.FC = () => {
  const f = useCurrentFrame();
  // 每个通道的 H_s（token 数），4..1024 对数分布
  const seed = [5, 9, 12, 18, 23, 31, 44, 58, 120, 190, 320, 640, 900];
  const X0 = 300;
  const Wp = 1320;
  const axisY = 640;
  const Wmax = 64;
  const logMin = Math.log10(4);
  const logMax = Math.log10(1024);
  const posOf = (h: number) => {
    const t = (Math.log10(h) - logMin) / (logMax - logMin);
    return X0 + t * Wp;
  };
  const wmaxX = posOf(Wmax);
  return (
    <AbsoluteFill style={{ background: C.bg }}>
      <SceneTitle
        text="③ decay-aware 选择：retention horizon"
        sub={
          <>
            每个单元的 log-decay 给出 retention horizon <IM tex="H_s" size={22} />，与 <IM tex="W_{\max}" size={22} /> 比大小
          </>
        }
      />

      <div style={{ position: "absolute", left: 200, top: 200, width: 760 }}>
        <Tex tex="g_s^{\text{std}}(u)=-\exp(A_{\log,u})\,\mathrm{softplus}(a_s+d_u)" size={24} />
        <div style={{ marginTop: 18 }}>
          <Tex tex="g_s^{\text{K3}}(u)=\ell\,\sigma\!\big(\exp(A_{\log,u})(a_s+d_u)\big),\ \ell=-5" size={24} />
        </div>
        <div style={{ marginTop: 22 }}>
          <Tex tex="H_s(u)=\dfrac{\ln\varepsilon}{g_s(u)},\ \varepsilon=10^{-3}" size={26} color={C.decay} />
        </div>
      </div>

      <ArrowSvg>
        <line x1={X0} y1={axisY} x2={X0 + Wp + 20} y2={axisY} stroke={C.muted} strokeWidth={2} />
        {/* W_max 阈值线 */}
        <line x1={wmaxX} y1={axisY - 150} x2={wmaxX} y2={axisY + 30} stroke={C.hot} strokeWidth={3} strokeDasharray="10 6" />
      </ArrowSvg>
      <div style={{ position: "absolute", left: wmaxX - 52, top: axisY - 182 }}>
        <Tex tex={`W_{\\max} = ${Wmax}`} size={20} color={C.hot} />
      </div>
      {seed.map((h, i) => {
        const x = posOf(h);
        const keep = h > Wmax;
        const o = ease(f, 70 + i * 9, 70 + i * 9 + 16);
        return (
          <React.Fragment key={i}>
            <div
              style={{
                position: "absolute",
                left: x - 11,
                top: axisY - 11,
                width: 22,
                height: 22,
                borderRadius: 11,
                background: keep ? C.keep : C.omit,
                opacity: o,
                boxShadow: `0 0 10px ${keep ? C.keep : C.omit}`,
              }}
            />
            <div style={{ position: "absolute", left: x - 22, top: axisY + 26, fontSize: 14, color: C.muted, fontFamily: C.mono, opacity: o }}>
              {h}
            </div>
          </React.Fragment>
        );
      })}
      <div style={{ position: "absolute", left: X0 - 10, top: axisY - 210, fontSize: 19, color: C.omit, fontWeight: 700 }}>
        ← local（省略）
      </div>
      <div style={{ position: "absolute", left: X0 + Wp - 170, top: axisY - 210, fontSize: 19, color: C.keep, fontWeight: 700 }}>
        global（保留）→
      </div>

      <div style={{ position: "absolute", left: 1000, top: 196, width: 820, fontSize: 21, color: C.fg, lineHeight: 1.9 }}>
        <div>
          <IM tex="H_s > W_{\max}" size={22} color={C.keep} /> → 长视野单元，<b>保留</b>（global）
        </div>
        <div>
          <IM tex="H_s \le W_{\max}" size={22} color={C.omit} /> → 短视野单元，<b>省略</b>（local）
        </div>
        <div style={{ marginTop: 14, color: C.muted, fontSize: 19 }}>
          粒度：KDA 是单个 <IM tex="(h,k)" size={19} color={C.muted} /> 通道；GDN 是整个 head
        </div>
      </div>

      <Caption
        start={200}
        lines={[
          <>
            衰减越慢 → <IM tex="H_s" size={22} /> 越大 → 越过 <IM tex="W_{\max}" size={22} /> 阈值 → 保留；衰减越快 → 省略
          </>,
          "mask 用真实 decode 数据离线算一次，不随 serving 请求变化",
        ]}
      />
    </AbsoluteFill>
  );
};

// ---------------------------------------------------------------------------
// Scene 3b：H(u) 的形状与逐通道过滤
// ---------------------------------------------------------------------------
const S3bShape: React.FC = () => {
  const f = useCurrentFrame();
  const G = 16;
  const cell = 22;
  const gx = 200;
  const gy = 250;
  const Wmax = 64;
  // 每层 [H×d_k] 的 H_s 标量表（用 16×16 缩略），log 分布在 ~4..1000 token
  const Hval = (r: number, c: number) => {
    const s =
      Math.sin(r * 1.7 + c * 0.9) * 0.5 + Math.cos(c * 1.3 - r * 0.4) * 0.5;
    return Math.pow(10, 0.6 + (s * 0.5 + 0.5) * 2.4);
  };
  const gridIn = ease(f, 16, 90);
  const fmtH = (g: number) => (-6.9078 / g).toFixed(1);
  // 逐通道算例（H_s = ln ε / g_s, ε=1e-3）
  const examples = [
    { u: "(0,3)", g: -0.1 },
    { u: "(0,7)", g: -0.12 },
    { u: "(1,2)", g: -0.7 },
    { u: "(1,5)", g: -0.01 },
  ];
  return (
    <AbsoluteFill style={{ background: C.bg }}>
      <SceneTitle
        text={
          <>
            ④ <IM tex="H(u)" size={44} /> 的形状：每层一张 <IM tex="[96 \times 128]" size={44} /> 的标量表
          </>
        }
        sub={
          <>
            每个 (head, key-channel) 一个 <IM tex="H_s" size={22} /> 标量（单位：token）；逐元素与 <IM tex="W_{\max}" size={22} /> 比 → 二值 mask
          </>
        }
      />

      {/* H_s 网格（[H×d_k]，16×16 缩略） */}
      <div style={{ position: "absolute", left: gx, top: gy - 42 }}>
        <Tex tex="H_s^{(l)} \in \mathbb{R}^{H \times d_k} = [96 \times 128]\ (\text{每层})" size={19} color={C.muted} />
      </div>
      {Array.from({ length: G }).map((_, r) =>
        Array.from({ length: G }).map((_, c) => {
          const h = Hval(r, c);
          const keep = h > Wmax;
          const grow = Math.max(0, Math.min(1, gridIn * 1.4 - ((r + c) / (2 * G)) * 0.4));
          return (
            <Cell
              key={`${r}-${c}`}
              x={gx + c * cell}
              y={gy + r * cell}
              size={cell - 2}
              fill={keep ? C.keep : C.omit}
              opacity={(0.22 + 0.68 * grow) * (keep ? 1 : 0.7)}
            />
          );
        })
      )}
      <div
        style={{
          position: "absolute",
          left: gx - 72,
          top: gy + (G * cell) / 2 - 12,
          transform: "rotate(-90deg)",
          transformOrigin: "center",
        }}
      >
        <Tex tex="\text{head } h = 96" size={15} color={C.k} />
      </div>
      <div style={{ position: "absolute", left: gx + (G * cell) / 2 - 98, top: gy + G * cell + 10 }}>
        <Tex tex="\text{key-channel } k = 128" size={15} color={C.k} />
      </div>
      <div style={{ position: "absolute", left: gx, top: gy + G * cell + 40, fontSize: 16 }}>
        <span style={{ color: C.keep }}>■</span> <IM tex="H_s > W_{\max}" size={16} color={C.keep} /> 保留&nbsp;&nbsp;&nbsp;
        <span style={{ color: C.omit }}>■</span> <IM tex="H_s \le W_{\max}" size={16} color={C.omit} /> 省略
      </div>

      {/* 右：公式 + 形状/单位/来源 */}
      <div style={{ position: "absolute", left: 740, top: 248, width: 560 }}>
        <Tex tex="H_s(u)=\dfrac{\ln\varepsilon}{g_s(u)},\quad \varepsilon=10^{-3}" size={30} color={C.decay} />
        <div style={{ marginTop: 22, fontSize: 21, color: C.fg, lineHeight: 2 }}>
          <div>
            • <b>形状</b>：每层一张 <IM tex="[96 \times 128]" size={21} /> 标量表
          </div>
          <div>
            • <b>单位</b>：token 数（这个通道「记得住多久」）
          </div>
          <div>
            • <b>来源</b>：用真实 decode 数据
            <span style={{ color: C.hot, fontWeight: 800 }}>离线 profiling 一次</span>，存成 mask
          </div>
        </div>
        <div style={{ marginTop: 24, fontSize: 20, color: C.muted, lineHeight: 1.9 }}>
          过滤 = 逐元素比较：
          <IM tex="H_s(u) > W_{\max}" size={21} color={C.keep} /> → 1（保留），否则 0（省略）
        </div>
      </div>

      {/* 底部：逐通道数值算例 */}
      <div style={{ position: "absolute", left: 200, top: 720, width: 1560 }}>
        <div style={{ fontSize: 19, color: C.hot, fontWeight: 800, marginBottom: 12 }}>
          逐通道算例（<IM tex="W_{\max}=64,\ H_s=\ln\varepsilon / g_s" size={19} color={C.hot} />）：
        </div>
        <div style={{ display: "flex", gap: 14 }}>
          {examples.map((e, i) => {
            const keep = -6.9078 / e.g > Wmax;
            const o = ease(f, 120 + i * 12, 120 + i * 12 + 16);
            return (
              <div
                key={i}
                style={{
                  width: 372,
                  borderRadius: 12,
                  border: `2px solid ${keep ? C.keep : C.omit}`,
                  background: C.mantle,
                  padding: "14px 18px",
                  opacity: o,
                  boxSizing: "border-box",
                }}
              >
                <Tex tex={`\\text{单元 } (h,k)=${e.u}`} size={17} color={C.muted} />
                <div style={{ marginTop: 6 }}>
                  <Tex tex={`g_s = ${e.g.toFixed(2)}`} size={18} color={C.decay} />
                </div>
                <div style={{ marginTop: 4 }}>
                  <Tex tex={`H_s = ${fmtH(e.g)}\\ \\text{tok}`} size={18} color={C.fg} />
                </div>
                <div style={{ marginTop: 8 }}>
                  <Tex
                    tex={`${fmtH(e.g)} ${keep ? ">" : "\\le"} 64 \\Rightarrow \\text{${keep ? "保留" : "省略"}}`}
                    size={19}
                    color={keep ? C.keep : C.omit}
                  />
                </div>
              </div>
            );
          })}
        </div>
      </div>

      <Caption
        start={210}
        lines={[
          <>
            <IM tex="H_s" size={22} /> 是 <IM tex="[96 \times 128]" size={22} /> 的标量表；<IM tex="W_{\max}" size={22} /> 是「至少要保住多少 token 历史」的阈值
          </>,
          <>
            逐元素 <IM tex="H_s > W_{\max}" size={22} /> 得到二值 mask，决定哪些 <IM tex="(h,k)" size={22} /> 列进紧凑池
          </>,
        ]}
      />
    </AbsoluteFill>
  );
};

// ---------------------------------------------------------------------------
// Scene 3c：单 head 逐通道算例（k 通道 → mask → 压缩结果）
// ---------------------------------------------------------------------------
const S3cExample: React.FC = () => {
  const f = useCurrentFrame();
  const G = 16;
  const cw = 21;
  const ch = 21;
  const mx = 100;
  const my = 214;
  // 每列(k通道)是否保留；3,7,10 为示例列（3 保留、7 丢弃、10 保留）
  const keepCol = [
    true, false, true, true, false, false, true, false,
    true, true, true, false, false, true, false, true,
  ];
  const ex = [
    { k: 3, Alog: -3.5, d: -0.5, sp: 0.854, eA: 0.0302, g: -0.0258, H: "267.7", keep: true },
    { k: 7, Alog: -0.5, d: 0.3, sp: 1.387, eA: 0.6065, g: -0.8416, H: "8.2", keep: false },
    { k: 10, Alog: -4.0, d: -0.3, sp: 0.974, eA: 0.0183, g: -0.0178, H: "387.2", keep: true },
  ];
  const exSet = new Set([3, 7, 10]);
  const gridIn = ease(f, 20, 90);
  const keptK = keepCol.filter(Boolean).length;
  return (
    <AbsoluteFill style={{ background: C.bg }}>
      <SceneTitle
        text="⑤ 单 head 逐通道算例：从 k 通道到压缩结果"
        sub={
          <>
            取一个 head 的 <IM tex="S \in \mathbb{R}^{v \times k}" size={22} />，逐 k 通道算衰减 → 比 <IM tex="W_{\max}" size={22} /> → 定这一列去留
          </>
        }
      />

      {/* 左：head 的 S[v,k] 矩阵 */}
      <div style={{ position: "absolute", left: mx, top: my - 40 }}>
        <Tex tex="\text{head } h \text{ 的状态 } S\ [v \times k]" size={18} color={C.muted} />
      </div>
      {Array.from({ length: G }).map((_, r) =>
        Array.from({ length: G }).map((_, c) => {
          const keep = keepCol[c];
          const grow = Math.max(0, Math.min(1, gridIn * 1.4 - ((r + c) / (2 * G)) * 0.4));
          return (
            <Cell
              key={`${r}-${c}`}
              x={mx + c * cw}
              y={my + r * ch}
              size={cw - 2}
              fill={keep ? C.keep : C.omit}
              opacity={(0.2 + 0.55 * grow) * (keep ? 1 : 0.55)}
            />
          );
        })
      )}
      {/* 示例列标注 */}
      {ex.map((e) => (
        <div
          key={e.k}
          style={{
            position: "absolute",
            left: mx + e.k * cw - 4,
            top: my + G * ch + 6,
            width: cw + 6,
            textAlign: "center",
            fontSize: 14,
            fontWeight: 800,
            color: e.keep ? C.keep : C.omit,
            fontFamily: C.mono,
          }}
        >
          k{e.k}
        </div>
      ))}
      <div
        style={{
          position: "absolute",
          left: mx - 50,
          top: my + (G * ch) / 2 - 10,
          transform: "rotate(-90deg)",
          transformOrigin: "center",
        }}
      >
        <Tex tex="v = 128" size={15} color={C.v} />
      </div>
      <div style={{ position: "absolute", left: mx + 52, top: my + G * ch + 30 }}>
        <Tex tex="k = 128\ (\text{key channels})" size={15} color={C.k} />
      </div>

      {/* 右：三个 k 通道的逐步计算 */}
      <div style={{ position: "absolute", left: 470, top: 168, width: 940 }}>
        <div style={{ fontSize: 18, color: C.hot, fontWeight: 800, marginBottom: 12 }}>
          逐 k 通道计算（示例 token：<IM tex="a_s=0.8" size={18} color={C.hot} />，<IM tex="\varepsilon=10^{-3}" size={18} color={C.hot} />）：
        </div>
        {ex.map((e, i) => {
          const o = ease(f, 60 + i * 26, 60 + i * 26 + 20);
          return (
            <div
              key={e.k}
              style={{
                marginBottom: 14,
                padding: "12px 20px",
                borderRadius: 12,
                border: `2px solid ${e.keep ? C.keep : C.omit}`,
                background: C.mantle,
                opacity: o,
                boxSizing: "border-box",
                display: "flex",
                alignItems: "center",
                gap: 18,
              }}
            >
              <div style={{ width: 54, fontSize: 24, fontWeight: 900, color: e.keep ? C.keep : C.omit, fontFamily: C.mono }}>
                k{e.k}
              </div>
              <div style={{ flex: 1 }}>
                <Tex
                  tex={`A_{\\log}=${e.Alog.toFixed(1)},\\quad d=${e.d.toFixed(1)}\\quad \\Rightarrow\\quad a_s+d=${(0.8 + e.d).toFixed(1)}`}
                  size={16}
                  color={C.muted}
                />
                <div style={{ marginTop: 4 }}>
                  <Tex
                    tex={`g_s=-e^{${e.Alog.toFixed(1)}}\\cdot\\mathrm{softplus}(${(0.8 + e.d).toFixed(1)})=-${e.eA.toFixed(4)}\\cdot${e.sp.toFixed(3)}=\\color{${C.decay}}{${e.g.toFixed(4)}}`}
                    size={17}
                    color={C.fg}
                  />
                </div>
                <div style={{ marginTop: 2 }}>
                  <Tex
                    tex={`H_s=\\dfrac{\\ln(10^{-3})}{g_s}=\\color{${C.decay}}{${e.H}}`}
                    size={17}
                    color={C.fg}
                  />
                </div>
              </div>
              <div style={{ width: 210, textAlign: "right" }}>
                <Tex
                  tex={`${e.H}\\ ${e.keep ? ">" : "\\le"}\\ 64\\ \\Rightarrow\\ \\text{${e.keep ? "保留" : "省略"}}`}
                  size={20}
                  color={e.keep ? C.keep : C.omit}
                />
              </div>
            </div>
          );
        })}
      </div>

      {/* 底部：mask → 压缩后的 head */}
      <div style={{ position: "absolute", left: mx, top: 690, width: 1800 }}>
        <div style={{ fontSize: 18, color: C.fg, marginBottom: 10 }}>
          <b>
            ① 得到 mask（per <IM tex="k" size={18} />）
          </b>
          ，
          <b>
            ② 只保留 <IM tex="\text{mask}=1" size={18} /> 的 <IM tex="k" size={18} /> 列
          </b>
          （每列带满 <IM tex="v" size={18} /> 向量）：
        </div>
        <div style={{ display: "flex", alignItems: "center", gap: 30 }}>
          {/* mask 条 */}
          <div>
            <div style={{ fontSize: 14, color: C.muted, marginBottom: 6, fontFamily: C.mono }}>mask</div>
            <div style={{ display: "flex", gap: 3 }}>
              {keepCol.map((keep, k) => (
                <div
                  key={k}
                  style={{
                    width: 22,
                    height: 22,
                    borderRadius: 3,
                    background: keep ? C.keep : C.mantle,
                    border: `1px solid ${keep ? C.keep : C.border}`,
                    opacity: 0.35 + 0.65 * ease(f, 150 + k * 5, 150 + k * 5 + 10),
                  }}
                />
              ))}
            </div>
          </div>
          <div style={{ fontSize: 34, color: C.muted }}>→</div>
          {/* 压缩后矩阵 */}
          <div>
            <div style={{ marginBottom: 6 }}>
              <Tex tex={`S_{\\text{compressed}}\\ [v \\times k_{\\text{kept}} = ${keptK}]`} size={14} color={C.compact} />
            </div>
            <div style={{ display: "flex", gap: 3 }}>
              {keepCol.map((keep, k) =>
                keep ? (
                  <div key={k} style={{ display: "flex", flexDirection: "column", gap: 2 }}>
                    {Array.from({ length: 8 }).map((_, r) => (
                      <div key={r} style={{ width: 10, height: 10, background: C.compact, opacity: 0.75, borderRadius: 1 }} />
                    ))}
                  </div>
                ) : null
              )}
            </div>
          </div>
          <div style={{ fontSize: 18, color: C.muted, marginLeft: 20, lineHeight: 1.7 }}>
            <div>丢弃的 k 列（k7 …）整条消失</div>
            <div>
              保留的 k 列各带满 <IM tex="v=128" size={18} color={C.muted} /> 向量
            </div>
          </div>
        </div>
      </div>

      <Caption
        start={200}
        lines={[
          <>
            每个 <IM tex="(h,k)" size={22} />：由参数 <IM tex="A_{\log}" size={22} />、<IM tex="d" size={22} /> 与输入门控 <IM tex="a" size={22} /> 算 <IM tex="g_s" size={22} /> → <IM tex="H_s" size={22} />，再和 <IM tex="W_{\max}" size={22} /> 比 → 决定这一 k 列去留
          </>,
          <>
            对整个 head：丢的 k 列整条移除，留的 k 列各带满 <IM tex="v" size={22} /> 向量 → 压缩后的 head
          </>,
        ]}
      />
    </AbsoluteFill>
  );
};

// ---------------------------------------------------------------------------
// Scene 3d：g_s 的三个来源 —— A_log / d / a 的粒度
// ---------------------------------------------------------------------------
const S3dParams: React.FC = () => {
  const f = useCurrentFrame();
  const HN = 8; // 缩略：8 个 head

  const Panel: React.FC<{
    x: number;
    title: React.ReactNode;
    tag: React.ReactNode;
    color: string;
    delay: number;
    badge: { text: string; color: string };
    children: React.ReactNode;
  }> = ({ x, title, tag, color, delay, badge, children }) => {
    const o = ease(f, delay, delay + 22);
    return (
      <div
        style={{
          position: "absolute",
          left: x,
          top: 230,
          width: 500,
          height: 402,
          borderRadius: 16,
          background: C.mantle,
          border: `3px solid ${color}`,
          opacity: o,
          boxSizing: "border-box",
          padding: "22px 26px",
          boxShadow: `0 0 22px ${color}33`,
        }}
      >
        <div style={{ fontSize: 26, fontWeight: 800, color }}>{title}</div>
        <div
          style={{
            position: "absolute",
            right: 18,
            top: 20,
            fontSize: 15,
            fontWeight: 800,
            color: C.onAccent,
            background: badge.color,
            borderRadius: 999,
            padding: "3px 14px",
          }}
        >
          {badge.text}
        </div>
        <div style={{ fontSize: 15, color: C.muted, fontFamily: C.mono, marginTop: 8 }}>{tag}</div>
        {children}
      </div>
    );
  };

  return (
    <AbsoluteFill style={{ background: C.bg }}>
      <SceneTitle
        text={
          <>
            ⑤′ 参数从哪来：<IM tex="A_{\log}" size={44} />、<IM tex="d" size={44} />、
            <IM tex="a_s" size={44} /> 的粒度
          </>
        }
        sub={
          <>
            可训练参数只有两个，<IM tex="a_s" size={22} /> 是输入门控；三者粒度不同
          </>
        }
      />

      <div style={{ position: "absolute", top: 142, left: 0, right: 0, display: "flex", flexDirection: "column", alignItems: "center" }}>
        <Tex
          tex={`\\textcolor{${C.decay}}{g_s(t,h,k)}=-\\exp(\\textcolor{${C.hot}}{A_{\\log}[h]})\\cdot\\mathrm{softplus}\\big(\\textcolor{${C.decay}}{a[t,h,k]}+\\textcolor{${C.hot}}{d[h,k]}\\big)`}
          size={24}
        />
        <div style={{ marginTop: 8, display: "flex", justifyContent: "center", alignItems: "center", gap: 10, fontSize: 15 }}>
          <span style={{ color: C.hot, fontWeight: 800 }}>■ 权重参数</span>
          <IM tex="A_{\log},\ d=\mathrm{dt\_bias},\ g_a,\ g_b" size={15} color={C.hot} />
          <span style={{ color: C.decay, fontWeight: 800, marginLeft: 12 }}>■ 计算值（前向得到）</span>
          <IM tex="a,\ g_s" size={15} color={C.decay} />
        </div>
      </div>

      {/* A_log：每 head 一个标量 */}
      <Panel
        x={150}
        title={<Tex tex="A_{\log}" size={28} color={C.k} />}
        tag="nn.Parameter · 每 head 1 个"
        color={C.k}
        delay={26}
        badge={{ text: "训练权重", color: C.hot }}
      >
        {Array.from({ length: HN }).map((_, h) => (
          <Cell key={h} x={40} y={106 + h * 25} size={20} fill={h === 3 ? C.hot : C.k} opacity={h === 3 ? 1 : 0.5} r={4} />
        ))}
        <div style={{ position: "absolute", left: 84, top: 106, width: 360 }}>
          <Tex tex="[1,\,1,\,H,\,1]\ \text{fp32}" size={18} color={C.k} />
          <div style={{ marginTop: 12, fontSize: 16, color: C.fg, lineHeight: 1.6 }}>每层 96 个值（TP8 每 rank 12 个）</div>
          <div style={{ marginTop: 6, fontSize: 16, color: C.muted, lineHeight: 1.6 }}>
            同一 head 内所有 <IM tex="k" size={16} color={C.muted} /> 共享
          </div>
        </div>
        <div style={{ position: "absolute", left: 40, top: 322, fontSize: 17, color: C.fg }}>
          → head 级指数缩放 <IM tex="e^{A_{\log}[h]}" size={17} color={C.hot} />
        </div>
      </Panel>

      {/* d = dt_bias：每 (h,k) 一个标量 */}
      <Panel
        x={710}
        title={<Tex tex="d=\mathrm{dt\_bias}" size={26} color={C.v} />}
        tag={
          <>
            nn.Parameter · 每 <IM tex="(h,k)" size={15} /> 1 个
          </>
        }
        color={C.v}
        delay={50}
        badge={{ text: "训练权重", color: C.hot }}
      >
        {Array.from({ length: HN }).map((_, r) =>
          Array.from({ length: HN }).map((_, c) => {
            const hot = r === 2 && c === 5;
            return (
              <Cell
                key={`${r}-${c}`}
                x={40 + c * 24}
                y={106 + r * 24}
                size={20}
                fill={hot ? C.hot : C.v}
                opacity={hot ? 1 : 0.22 + 0.12 * ((r + c) % 3)}
                r={3}
              />
            );
          })
        )}
        <div style={{ position: "absolute", left: 256, top: 106, width: 218 }}>
          <Tex tex="[H\times d_k]" size={18} color={C.v} />
          <div style={{ marginTop: 12, fontSize: 16, color: C.fg, lineHeight: 1.6 }}>
            <Tex tex="=96\times128=12288" size={17} color={C.fg} />
          </div>
          <div style={{ marginTop: 4, fontSize: 16, color: C.fg, lineHeight: 1.6 }}>
            <Tex tex="\text{TP8}\ \Rightarrow\ \text{每 rank }12\times128" size={16} color={C.fg} />
          </div>
          <div style={{ marginTop: 4, fontSize: 16, color: C.muted, lineHeight: 1.6 }}>head 内每个 k 各不相同</div>
        </div>
        <div style={{ position: "absolute", left: 40, top: 322, fontSize: 17, color: C.fg }}>
          → per-k 通道的衰减偏置
        </div>
      </Panel>

      {/* a_s：每 token 一张 [H,d_k]，由输入投影 */}
      <Panel
        x={1270}
        title={<Tex tex="a_s" size={28} color={C.decay} />}
        tag={
          <>
            不是参数 · 每 token 一张 <IM tex="[H,d_k]" size={15} />
          </>
        }
        color={C.decay}
        delay={74}
        badge={{ text: "激活值", color: C.decay }}
      >
        {Array.from({ length: 3 }).map((_, t) =>
          Array.from({ length: HN }).map((__, r) =>
            Array.from({ length: HN }).map((___, c) => (
              <Cell
                key={`${t}-${r}-${c}`}
                x={40 + t * 20 + c * 17}
                y={106 + t * 20 + r * 17}
                size={14}
                fill={C.decay}
                opacity={[0.85, 0.55, 0.32][t]}
                r={2}
              />
            ))
          )
        )}
        <div style={{ position: "absolute", left: 40, top: 106 + 3 * 20 + HN * 17 + 6, fontSize: 14, color: C.muted }}>
          t = 0 → 1 → 2（缩略）
        </div>
        <div style={{ position: "absolute", left: 236, top: 106, width: 238 }}>
          <Tex tex="[\text{tokens},\,H,\,d_k]" size={16} color={C.decay} />
          <div style={{ marginTop: 10 }}>
            <Tex
              tex={`\\textcolor{${C.decay}}{a}=\\textcolor{${C.hot}}{g_b}\\big(\\textcolor{${C.hot}}{g_a}(\\textcolor{${C.decay}}{x})\\big)`}
              size={17}
            />
          </div>
          <div style={{ marginTop: 8, fontSize: 16, color: C.muted, lineHeight: 1.6 }}>
            投影矩阵 <IM tex="g_a/g_b" size={16} color={C.hot} /> 是权重，
            <br />
            输出 <IM tex="a" size={16} color={C.decay} /> 是激活值
          </div>
        </div>
        <div style={{ position: "absolute", left: 40, top: 322, fontSize: 17, color: C.fg }}>
          → 让 <IM tex="g_s" size={17} color={C.hot} />、<IM tex="H_s" size={17} color={C.hot} /> 随输入变化
        </div>
      </Panel>

      {/* 底部两条结论 */}
      <div
        style={{
          position: "absolute",
          left: 150,
          top: 664,
          width: 790,
          height: 230,
          borderRadius: 14,
          background: C.mantle,
          border: `2px solid ${C.decay}`,
          boxSizing: "border-box",
          padding: "20px 26px",
          opacity: ease(f, 120, 145),
        }}
      >
        <div style={{ fontSize: 21, fontWeight: 800, color: C.decay }}>
          <IM tex="H_s" size={21} color={C.decay} /> 是 per-token 的
        </div>
        <div style={{ marginTop: 10 }}>
          <Tex
            tex={`\\textcolor{${C.decay}}{H_s(u)}=\\dfrac{\\ln\\varepsilon}{\\textcolor{${C.decay}}{g_s(u)}},\\quad \\varepsilon=10^{-3}`}
            size={24}
          />
        </div>
        <div style={{ marginTop: 12, fontSize: 17, color: C.muted, lineHeight: 1.7 }}>
          mask 用真实 decode 数据离线 profiling 一次 → 存成 JSON（<span style={{ fontFamily: C.mono }}>SGLANG_DASC_MASK</span>）；
          <br />
          运行时只加载，不重算
        </div>
      </div>

      <div
        style={{
          position: "absolute",
          left: 980,
          top: 664,
          width: 790,
          height: 230,
          borderRadius: 14,
          background: C.mantle,
          border: `2px solid ${C.hot}`,
          boxSizing: "border-box",
          padding: "20px 26px",
          opacity: ease(f, 148, 173),
        }}
      >
        <div style={{ fontSize: 21, fontWeight: 800, color: C.hot }}>
          K3 safe gate：<IM tex="\ell=-5" size={21} color={C.hot} /> 是配置常量
        </div>
        <div style={{ marginTop: 10 }}>
          <Tex
            tex={`\\textcolor{${C.decay}}{g_s^{\\mathrm{K3}}}=\\ell\\,\\sigma\\!\\big(\\exp(\\textcolor{${C.hot}}{A_{\\log}})(\\textcolor{${C.decay}}{a_s}+\\textcolor{${C.hot}}{d})\\big),\\ \\ell=-5`}
            size={23}
          />
        </div>
        <div style={{ marginTop: 12, fontSize: 17, color: C.muted, lineHeight: 1.7 }}>
          ℓ 不是训练参数；把 <IM tex="g_s" size={17} color={C.muted} /> 钳在 <IM tex="[-5,0)" size={17} color={C.muted} />，
          <br />
          保证每步衰减因子 <IM tex="e^{g_s}" size={17} color={C.muted} /> 不下溢
        </div>
      </div>

      <Caption
        start={210}
        lines={[
          <>
            <IM tex="A_{\log}" size={22} /> 管 head 级缩放，<IM tex="d" size={22} /> 管 per-k 偏置，<IM tex="a" size={22} /> 管 per-token 输入依赖
          </>,
          "参数训练得到；a 随输入变；mask 离线算好，运行时只加载",
        ]}
      />
    </AbsoluteFill>
  );
};

// ---------------------------------------------------------------------------
// Scene 4：离线静态 mask —— 非连续 + ragged
// ---------------------------------------------------------------------------
const S4Mask: React.FC = () => {
  const f = useCurrentFrame();
  // 一个 head 的 128 个 key channel：非连续 keep/drop 模式
  const N = 64;
  const cellW = 13;
  const x0 = 280;
  const y0 = 300;
  const keepSet = new Set<number>();
  // 按「视野」挑选：用伪随机确定但呈现非连续的模式
  for (let i = 0; i < N; i++) {
    const score = Math.sin(i * 1.7) * 0.5 + Math.cos(i * 0.3) * 0.5;
    if (score > 0.15) keepSet.add(i);
  }
  const cellsIn = ease(f, 30, 110);
  // ragged 打包：每层保留通道数不同
  const layers = [38, 70, 46, 92, 55, 80, 61, 74];
  const packY = 600;
  const packX = 280;
  const unit = 2.3;
  let cursor = packX;
  const packSegs: { x: number; w: number; L: number }[] = [];
  layers.forEach((r, i) => {
    packSegs.push({ x: cursor, w: r * unit, L: i });
    cursor += r * unit + 10;
  });
  return (
    <AbsoluteFill style={{ background: C.bg }}>
      <SceneTitle
        text="⑥ 离线静态 mask：channel-wise 非连续"
        sub="同一 head 内保留/省略 channel 混杂；存储用 ragged flat-pack"
      />

      <div style={{ position: "absolute", left: x0, top: y0 - 40, fontSize: 20, color: C.muted, fontFamily: C.mono }}>
        一个 head 的 <IM tex="k=128" size={20} color={C.muted} /> key channels（非连续选择）
      </div>
      {Array.from({ length: N }).map((_, i) => {
        const keep = keepSet.has(i);
        const o = Math.max(0, Math.min(1, cellsIn * 1.4 - (i / N) * 0.4));
        return (
          <div
            key={i}
            style={{
              position: "absolute",
              left: x0 + i * cellW,
              top: y0 + 10,
              width: cellW - 2,
              height: 46,
              background: keep ? C.keep : C.mantle,
              border: `1px solid ${keep ? C.keep : C.border}`,
              opacity: 0.25 + 0.75 * o,
              borderRadius: 2,
              boxSizing: "border-box",
            }}
          />
        );
      })}
      <div style={{ position: "absolute", left: x0, top: y0 + 70, fontSize: 17, color: C.muted }}>
        <span style={{ color: C.keep }}>■ 保留</span>&nbsp;&nbsp;
        <span style={{ color: C.muted }}>■ 省略</span>
      </div>

      {/* ragged 打包 */}
      <div style={{ position: "absolute", left: packX, top: packY - 48, fontSize: 20, color: C.muted }}>
        ragged flat-pack（每层 <IM tex="r_l" size={20} color={C.muted} /> 个保留单元，偏移 <IM tex="o_l" size={20} color={C.muted} /> 定位）
      </div>
      {packSegs.map((s, i) => {
        const o = ease(f, 130 + i * 10, 130 + i * 10 + 16);
        return (
          <React.Fragment key={i}>
            <div
              style={{
                position: "absolute",
                left: s.x,
                top: packY,
                width: s.w,
                height: 66,
                background: i % 2 ? C.compact : C.k,
                opacity: 0.35 + 0.55 * o,
                borderRadius: 5,
                boxSizing: "border-box",
              }}
            />
            <div style={{ position: "absolute", left: s.x + s.w / 2 - 18, top: packY + 22, fontSize: 14, color: C.onAccent, fontFamily: C.mono, opacity: o }}>
              L{s.L}
            </div>
          </React.Fragment>
        );
      })}

      <div style={{ position: "absolute", left: 1180, top: 300, width: 640, fontSize: 20, color: C.fg, lineHeight: 1.8 }}>
        <div>
          <Tex tex="o_0=0,\quad o_l=o_{l-1}+r_l" size={24} />
        </div>
        <div style={{ marginTop: 20, color: C.muted }}>
          K3 在 64-token cutoff 下，
          <br />
          <span style={{ color: C.hot, fontWeight: 800 }}>98.3%</span> 的 layer-head 对
          <br />
          都是「保留 + 省略」混杂。
        </div>
      </div>

      <Caption
        start={170}
        lines={[
          "mask 离线 profiling 算一次，是二进制选择，不要求连续区间",
          <>
            正因为非连续，才需要按 <IM tex="(h,k)" size={22} /> 单元 gather/scatter，而不是简单切片
          </>,
        ]}
      />
    </AbsoluteFill>
  );
};

// ---------------------------------------------------------------------------
// Scene 5：紧凑状态池 + gather / kernel / scatter
// ---------------------------------------------------------------------------
const S5Compact: React.FC = () => {
  const f = useCurrentFrame();
  const denseW = 300;
  const denseH = 440;
  const dx = 220;
  const dy = 250;
  // dense 里的保留行（在 K 轴上）高亮
  const rows = 16;
  const denseRows: React.ReactNode[] = [];
  const keepRow = (i: number) => Math.sin(i * 2.1) > 0;
  for (let r = 0; r < rows; r++) {
    denseRows.push(
      <div
        key={r}
        style={{
          position: "absolute",
          left: dx + 8,
          top: dy + 8 + (r * (denseH - 16)) / rows,
          width: denseW - 16,
          height: (denseH - 16) / rows - 2,
          background: keepRow(r) ? C.keep : C.mantle,
          opacity: keepRow(r) ? 0.7 : 0.5,
          borderRadius: 2,
        }}
      />
    );
  }
  // compact 只剩保留行
  const kept = Array.from({ length: rows }).filter((_, i) => keepRow(i)).length;
  const compactH = (denseH * kept) / rows;
  const gatherT = ease(f, 90, 150);
  const scatterT = ease(f, 230, 290);

  return (
    <AbsoluteFill style={{ background: C.bg }}>
      <SceneTitle
        text="⑦ 紧凑状态池：只给保留行分配显存"
        sub={
          <>
            <IM tex="\text{compact}[\text{slots}, n_{\text{kept}}, V]" size={22} /> 存保留行；跨层共享一份 <IM tex="\text{scratch}[H, K, V]" size={22} /> 当工作区
          </>
        }
      />

      {/* dense */}
      <div style={{ position: "absolute", left: dx, top: dy, width: denseW, height: denseH, border: `2px solid ${C.border}`, borderRadius: 10, background: C.mantle }} />
      {denseRows}
      <div style={{ position: "absolute", left: dx, top: dy - 36 }}>
        <Tex tex="\text{dense}\ [\text{slots}, H, K, V]\ (\text{全量})" size={19} color={C.muted} />
      </div>

      {/* 箭头 gather */}
      <ArrowSvg>
        <line x1={dx + denseW + 14} y1={dy + denseH / 2} x2={dx + denseW + 130} y2={dy + denseH / 2} stroke={C.compact} strokeWidth={3} opacity={gatherT} markerEnd="url(#ah-compact)" />
      </ArrowSvg>
      <div style={{ position: "absolute", left: dx + denseW + 4, top: dy + denseH / 2 + 14, fontSize: 16, color: C.compact, opacity: gatherT }}>
        gather 保留行
      </div>

      {/* compact */}
      <div style={{ position: "absolute", left: dx + denseW + 150, top: dy + (denseH - compactH) / 2, width: denseW, height: compactH, border: `3px solid ${C.compact}`, borderRadius: 10, background: `${C.compact}22` }} />
      <div style={{ position: "absolute", left: dx + denseW + 150, top: dy + (denseH - compactH) / 2 - 36 }}>
        <Tex tex="\text{compact}\ [\text{slots}, n_{\text{kept}}, V]" size={19} color={C.compact} />
      </div>

      {/* scratch（跨层共享） */}
      <div style={{ position: "absolute", left: dx + denseW + 560, top: dy, width: denseW, height: denseH, border: `3px dashed ${C.scratch}`, borderRadius: 10, background: `${C.scratch}14` }} />
      <div style={{ position: "absolute", left: dx + denseW + 560, top: dy - 36 }}>
        <Tex tex="\text{scratch}\ [H, K, V]\ (\text{一份共享})" size={19} color={C.scratch} />
      </div>
      <ArrowSvg>
        <line x1={dx + denseW + 150 + denseW + 10} y1={dy + denseH / 2} x2={dx + denseW + 550} y2={dy + denseH / 2} stroke={C.scratch} strokeWidth={3} opacity={gatherT} markerEnd="url(#ah-scratch)" />
      </ArrowSvg>
      <div style={{ position: "absolute", left: dx + denseW + 380, top: dy + denseH / 2 + 14, fontSize: 16, color: C.scratch, opacity: gatherT }}>
        丢的行清零
      </div>

      {/* scatter 回写 */}
      <ArrowSvg>
        <path
          d={`M ${dx + denseW + 710} ${dy + denseH + 30} L ${dx + denseW + 710} ${dy + denseH + 90} L ${dx + denseW + 150 + denseW / 2} ${dy + denseH + 90} L ${dx + denseW + 150 + denseW / 2} ${dy + denseH + 30}`}
          fill="none"
          stroke={C.compact}
          strokeWidth={3}
          opacity={scatterT}
          markerEnd="url(#ah-compact)"
        />
      </ArrowSvg>
      <div style={{ position: "absolute", left: dx + denseW + 420, top: dy + denseH + 96, fontSize: 16, color: C.compact, opacity: scatterT }}>
        kernel 跑完 → scatter 回 compact
      </div>

      {/* 显存条 */}
      <div style={{ position: "absolute", left: dx, top: dy + denseH + 138, width: 1000, height: 140 }}>
        <div style={{ position: "absolute", left: 0, top: 0, fontSize: 19, color: C.muted }}>状态显存</div>
        <MemBar x={0} y={32} w={600} h={28} ratio={1} color={C.border} label={<IM tex="\text{dense } 100\%" size={18} color={C.muted} />} />
        <MemBar
          x={0}
          y={82}
          w={600}
          h={28}
          ratio={0.25}
          color={C.compact}
          label={
            <>
              <IM tex="n_{\text{kept}} \approx 25\% \Rightarrow \sim 4\times" size={18} color={C.muted} /> 省
            </>
          }
        />
      </div>

      <Caption
        start={230}
        lines={[
          "每步：gather 保留行 → 共享 scratch（被丢行清零 = 永久缺席）→ kernel → scatter 回",
          <>
            只给保留的 <IM tex="(h,k)" size={22} /> 行分配显存：<IM tex="\sim 4\times\ @25\%,\ \sim 20\times\ @5\%" size={22} />
          </>,
        ]}
      />
    </AbsoluteFill>
  );
};

// ---------------------------------------------------------------------------
// Scene 6：dasc-nr vs dasc-wr
// ---------------------------------------------------------------------------
const S6Variants: React.FC = () => {
  const f = useCurrentFrame();
  const Panel: React.FC<{ x: number; title: string; color: string; delay: number; children: React.ReactNode; tag: string }> = ({
    x,
    title,
    color,
    delay,
    children,
    tag,
  }) => {
    const o = ease(f, delay, delay + 22);
    return (
      <div
        style={{
          position: "absolute",
          left: x,
          top: 230,
          width: 760,
          height: 520,
          borderRadius: 18,
          background: C.mantle,
          border: `3px solid ${color}`,
          opacity: o,
          boxSizing: "border-box",
          padding: "28px 32px",
          boxShadow: `0 0 26px ${color}44`,
        }}
      >
        <div style={{ fontSize: 30, fontWeight: 800, color }}>{title}</div>
        <div style={{ fontSize: 17, color: C.muted, fontFamily: C.mono, marginTop: 4 }}>{tag}</div>
        <div style={{ marginTop: 26 }}>{children}</div>
      </div>
    );
  };
  return (
    <AbsoluteFill style={{ background: C.bg }}>
      <SceneTitle text="⑧ 两个变体：dasc-nr 与 dasc-wr" sub="区别只在「被省略的 local units 怎么处理」" />
      <Panel x={180} title="dasc-nr（默认）" color={C.omit} delay={30} tag="No Refresh">
        <div style={{ fontSize: 21, color: C.fg, lineHeight: 1.8 }}>
          加载时精确保留 global units；
          <br />
          被省略的 local units <b style={{ color: C.omit }}>直接置零</b>，
          <br />
          不增加任何计算。
        </div>
        <div style={{ marginTop: 26 }}>
          <Tex tex="\text{cost}=0\ \text{(no replay)}" size={24} color={C.omit} />
        </div>
      </Panel>

      <Panel x={980} title="dasc-wr（with refresh）" color={C.scratch} delay={90} tag="With Refresh">
        <div style={{ fontSize: 21, color: C.fg, lineHeight: 1.8 }}>
          从零初始化的 scratch 状态，
          <br />
          <b style={{ color: C.scratch }}>重放一个有界后缀</b>，
          <br />
          再把刷新后的 local units 拷回 active state。
        </div>
        <div style={{ marginTop: 22 }}>
          <Tex tex="W_u=\mathrm{clamp}(\mathrm{next\_pow2}(H_s),4,W_{\max})" size={21} color={C.scratch} />
          <div style={{ marginTop: 12 }}>
            <Tex tex="W_{\mathrm{replay}}=\min\!\big(n_p,\max_{u\in\mathcal{L}_{\mathrm{local}}}W_u\big)" size={21} color={C.scratch} />
          </div>
        </div>
      </Panel>

      <Caption
        start={180}
        lines={[
          "nr：不花计算，丢掉的历史就是 0（永久缺席）",
          "wr：花 W_replay 步重放，用少量计算近似补回被丢的 local 历史",
        ]}
      />
    </AbsoluteFill>
  );
};

// ---------------------------------------------------------------------------
// Scene 7：收益
// ---------------------------------------------------------------------------
const S7Gain: React.FC = () => {
  const f = useCurrentFrame();
  const metrics: { v: string; k: string; c: string; sub: React.ReactNode }[] = [
    { v: "2.64×", k: "容量倍率", c: C.compact, sub: <>Kimi-Linear · <IM tex="W_{\max}=16" size={16} /></> },
    { v: "0.267–0.741", k: "层均保留比例", c: C.keep, sub: <>Kimi-K3 · <IM tex="W_{\max}=64" size={16} /></> },
    { v: "−16.1%", k: "TTFT", c: C.hot, sub: "Kimi-K3" },
    { v: "−6.0%", k: "E2E", c: C.hot, sub: "Kimi-K3" },
  ];
  return (
    <AbsoluteFill style={{ background: C.bg }}>
      <SceneTitle text="⑨ 收益：同显存放大容量，精度近无损" sub="在几乎不掉分的前提下，把循环状态的显存压下来" />
      <div style={{ position: "absolute", top: 300, left: 0, right: 0, display: "flex", justifyContent: "center", gap: 36 }}>
        {metrics.map((m, i) => {
          const o = ease(f, 30 + i * 14, 30 + i * 14 + 20);
          return (
            <div
              key={i}
              style={{
                width: 360,
                height: 230,
                borderRadius: 16,
                background: C.mantle,
                border: `3px solid ${m.c}`,
                opacity: o,
                boxSizing: "border-box",
                padding: "30px 30px",
                boxShadow: `0 0 24px ${m.c}44`,
              }}
            >
              <div style={{ fontSize: 46, fontWeight: 900, color: m.c, fontFamily: C.mono }}>{m.v}</div>
              <div style={{ fontSize: 22, color: C.fg, marginTop: 10 }}>{m.k}</div>
              <div style={{ fontSize: 16, color: C.muted, marginTop: 8 }}>{m.sub}</div>
            </div>
          );
        })}
      </div>
      <div style={{ position: "absolute", top: 600, left: 0, right: 0, textAlign: "center", fontSize: 22, color: C.muted, opacity: ease(f, 120, 150) }}>
        精度损失 ≤ <span style={{ color: C.keep, fontWeight: 800 }}>0.42 分</span>
      </div>
      <Caption
        start={150}
        lines={[
          "省下来的显存可以开更多并发 → 同样的机器服务更多请求",
          "目标是「近无损」：精度几乎不变，吞吐/延迟显著改善",
        ]}
      />
    </AbsoluteFill>
  );
};

// ---------------------------------------------------------------------------
// Scene 8：一句话总结
// ---------------------------------------------------------------------------
const S8Recap: React.FC = () => {
  const f = useCurrentFrame();
  const steps: { t: string; d: React.ReactNode; c: string }[] = [
    { t: "算衰减", d: <>参数 <IM tex="A_{\log},d" size={15} /> × 输入门控 <IM tex="a" size={15} /> → <IM tex="g_s" size={15} /></>, c: C.decay },
    { t: "算 horizon", d: <IM tex="H_s = \dfrac{\ln\varepsilon}{g_s}" size={16} />, c: C.k },
    { t: "选 mask", d: <><IM tex="H_s > W_{\max}" size={15} /> 保留，否则省略</>, c: C.hot },
    { t: "紧凑池", d: "compact + 共享 scratch，gather/scatter", c: C.compact },
    { t: "nr / wr", d: "置零 或 重放补回 local", c: C.scratch },
    { t: "容量↑", d: "同显存服务更多并发，精度近无损", c: C.keep },
  ];
  return (
    <AbsoluteFill style={{ background: C.bg }}>
      <SceneTitle text="DASC 一句话" sub="按每个通道「记忆能留多久」决定去留，把衰减型循环状态紧凑化" />
      <div style={{ position: "absolute", top: 260, left: 0, right: 0, display: "flex", justifyContent: "center", alignItems: "center", gap: 10, flexWrap: "wrap", padding: "0 120px" }}>
        {steps.map((s, i) => {
          const o = ease(f, 20 + i * 18, 20 + i * 18 + 20);
          return (
            <React.Fragment key={i}>
              <div
                style={{
                  width: 210,
                  height: 140,
                  borderRadius: 14,
                  background: C.mantle,
                  border: `3px solid ${s.c}`,
                  opacity: o,
                  boxSizing: "border-box",
                  padding: "18px 16px",
                  textAlign: "center",
                }}
              >
                <div style={{ fontSize: 24, fontWeight: 800, color: s.c }}>{s.t}</div>
                <div style={{ fontSize: 15, color: C.muted, marginTop: 10, lineHeight: 1.5 }}>{s.d}</div>
              </div>
              {i < steps.length - 1 ? (
                <div style={{ fontSize: 30, color: C.muted, opacity: o }}>→</div>
              ) : null}
            </React.Fragment>
          );
        })}
      </div>
      <Caption start={150} lines={["衰减感知 → 视野选择 → 紧凑存储 → 近无损的显存收益"]} />
    </AbsoluteFill>
  );
};

// ---------------------------------------------------------------------------
// 组合
// ---------------------------------------------------------------------------
const SCENES = [S1State, S2Decay, S2bUpdate, S3Horizon, S3bShape, S3cExample, S3dParams, S4Mask, S5Compact, S6Variants, S7Gain, S8Recap];

const FadeIn: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const f = useCurrentFrame();
  const o = interpolate(f, [0, 14], [0, 1], { extrapolateLeft: "clamp", extrapolateRight: "clamp" });
  return <AbsoluteFill style={{ opacity: o }}>{children}</AbsoluteFill>;
};

export const DASCFlow: React.FC = () => {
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
