import React from "react";
import {
  AbsoluteFill,
  Sequence,
  interpolate,
  spring,
  useCurrentFrame,
  useVideoConfig,
} from "remotion";
import { Latex } from "../../../../lib/components";
import { THEME } from "../../../../lib/theme";

// ------------------------------------------------------------------ 调色板
const C = {
  fg: THEME.fg,
  muted: THEME.muted,
  subtle: THEME.subtle,
  surface: THEME.surface,
  border: THEME.border,
  dead: THEME.dead,
  q: THEME.blue,
  k: THEME.green,
  v: THEME.peach,
  kv: THEME.teal,
  latent: THEME.mauve,
  rope: THEME.yellow,
  red: THEME.red,
  sapphire: THEME.sapphire,
};
const MONO = THEME.fontFamilyMono;
const SANS = THEME.fontFamily;

// ------------------------------------------------------------------ 时间轴
export const S = {
  title: [0, 90],
  headdef: [90, 300],
  mha: [300, 560],
  gqa: [560, 850],
  mqa: [850, 1050],
  mla: [1050, 1420],
  sglang: [1420, 1780],
  compare: [1780, 1980],
} as const;
export const TOTAL = 1980;

// ------------------------------------------------------------------ 小组件
const useEnter = (delay = 0, damping = 200) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  return spring({ frame: frame - delay, fps, config: { damping } });
};

const Head: React.FC<{
  color: string;
  label?: string;
  w?: number;
  h?: number;
  fs?: number;
  opacity?: number;
  glow?: boolean;
  dim?: boolean;
}> = ({ color, label = "", w = 52, h = 52, fs = 18, opacity = 1, glow, dim }) => (
  <div
    style={{
      width: w,
      height: h,
      borderRadius: 10,
      border: `2px solid ${dim ? C.dead : color}`,
      background: glow ? color + "2e" : C.surface,
      color: dim ? C.muted : C.fg,
      display: "flex",
      alignItems: "center",
      justifyContent: "center",
      fontFamily: MONO,
      fontSize: fs,
      fontWeight: 700,
      opacity,
      boxShadow: glow ? `0 0 18px ${color}66` : "none",
    }}
  >
    {label}
  </div>
);

const HeadRow: React.FC<{
  count: number;
  color: string;
  labelPrefix?: string;
  opacity?: number;
  w?: number;
  h?: number;
  fs?: number;
  dim?: boolean;
}> = ({ count, color, labelPrefix = "", opacity = 1, w = 52, h = 52, fs = 16, dim }) => (
  <div style={{ display: "flex", gap: 8, opacity }}>
    {Array.from({ length: count }).map((_, i) => (
      <Head key={i} color={color} label={`${labelPrefix}${i}`} w={w} h={h} fs={fs} dim={dim} />
    ))}
    <div style={{ fontFamily: MONO, fontSize: h * 0.42, color: C.muted, alignSelf: "center" }}>…</div>
  </div>
);

const Arrow: React.FC<{ len?: number; color?: string; opacity?: number }> = ({
  len = 54,
  color = C.muted,
  opacity = 1,
}) => (
  <div style={{ position: "relative", width: len, height: 2, background: color, opacity }}>
    <div
      style={{
        position: "absolute",
        right: -1,
        top: -7,
        borderLeft: `12px solid ${color}`,
        borderTop: "8px solid transparent",
        borderBottom: "8px solid transparent",
      }}
    />
  </div>
);

const Block: React.FC<{
  title: string;
  sub?: string;
  color: string;
  opacity?: number;
  w?: number;
  h?: number;
}> = ({ title, sub, color, opacity = 1, w = 210, h = 96 }) => (
  <div
    style={{
      width: w,
      height: h,
      borderRadius: 14,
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
    <div style={{ fontFamily: SANS, fontSize: 24, fontWeight: 700, color }}>{title}</div>
    {sub ? <div style={{ fontFamily: MONO, fontSize: 16, color: C.muted }}>{sub}</div> : null}
  </div>
);

const Header: React.FC<{ text: string; accent?: string; opacity?: number }> = ({
  text,
  accent = C.fg,
  opacity = 1,
}) => (
  <div
    style={{
      position: "absolute",
      top: 96,
      width: "100%",
      textAlign: "center",
      fontSize: 40,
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
      bottom: 70,
      width: "100%",
      textAlign: "center",
      fontSize: 27,
      color: C.muted,
      opacity,
    }}
  >
    {children}
  </div>
);

const Example: React.FC<{
  model: string;
  detail: React.ReactNode;
  color: string;
  opacity?: number;
}> = ({ model, detail, color, opacity = 1 }) => (
  <div style={{ position: "absolute", bottom: 148, width: "100%", display: "flex", justifyContent: "center", opacity }}>
    <div
      style={{
        display: "flex",
        alignItems: "center",
        gap: 18,
        padding: "12px 26px",
        borderRadius: 14,
        border: `1.5px solid ${color}`,
        background: color + "12",
        maxWidth: 1500,
      }}
    >
      <div style={{ fontFamily: SANS, fontSize: 24, fontWeight: 800, color, whiteSpace: "nowrap" }}>
        实例 · {model}
      </div>
      <div style={{ fontFamily: MONO, fontSize: 21, color: C.subtle }}>{detail}</div>
    </div>
  </div>
);

const GroupBracket: React.FC<{ children: React.ReactNode; color: string; label?: string; opacity?: number }> = ({
  children,
  color,
  label,
  opacity = 1,
}) => (
  <div
    style={{
      display: "flex",
      flexDirection: "column",
      alignItems: "center",
      gap: 6,
      padding: "8px 10px",
      borderRadius: 12,
      border: `1.5px dashed ${color}aa`,
      opacity,
    }}
  >
    <div style={{ display: "flex", gap: 8 }}>{children}</div>
    {label ? <div style={{ fontFamily: MONO, fontSize: 14, color }}>{label}</div> : null}
  </div>
);

// ------------------------------------------------------------------ 0. 标题
const TitleSection: React.FC = () => {
  const p1 = useEnter(0);
  const p2 = useEnter(14);
  const y = interpolate(p1, [0, 1], [40, 0]);
  return (
    <AbsoluteFill style={{ justifyContent: "center", alignItems: "center" }}>
      <div style={{ transform: `translateY(${y}px)`, textAlign: "center" }}>
        <div style={{ fontSize: 72, fontWeight: 900, color: C.fg, letterSpacing: 2 }}>
          Attention 变体：MHA · GQA · MQA · MLA
        </div>
        <div style={{ marginTop: 26, fontSize: 30, color: C.muted, opacity: p2 }}>
          计算方式差异 · 与 SGLang 的实现（QKV 合并 GEMM → 拆分）
        </div>
      </div>
    </AbsoluteFill>
  );
};

// ------------------------------------------------------------------ 1. 头数定义
const HeadDefSection: React.FC = () => {
  const p1 = useEnter(0);
  const p2 = useEnter(24);
  const p3 = useEnter(50);
  return (
    <AbsoluteFill>
      <Header text="① 两个头数：num_heads 与 num_kv_heads" opacity={p1} />
      <div
        style={{
          position: "absolute",
          top: 320,
          width: "100%",
          display: "flex",
          justifyContent: "center",
          gap: 90,
        }}
      >
        <div style={{ display: "flex", flexDirection: "column", alignItems: "center", gap: 16, opacity: p2 }}>
          <div style={{ fontFamily: MONO, fontSize: 24, color: C.q }}>num_heads = H_q</div>
          <HeadRow count={4} color={C.q} labelPrefix="q" />
          <div style={{ fontSize: 20, color: C.muted }}>Q 头数（永远这个数）</div>
        </div>
        <div style={{ display: "flex", flexDirection: "column", alignItems: "center", gap: 16, opacity: p2 }}>
          <div style={{ fontFamily: MONO, fontSize: 24, color: C.kv }}>num_kv_heads = H_kv</div>
          <HeadRow count={4} color={C.kv} labelPrefix="kv" />
          <div style={{ fontSize: 20, color: C.muted }}>K/V 头数（可变）</div>
        </div>
      </div>
      <div style={{ position: "absolute", top: 620, width: "100%", display: "flex", justifyContent: "center", gap: 60, opacity: p3 }}>
        <Latex tex={String.raw`\text{QKV 输出宽度} = d\cdot(H_q + 2H_{kv})`} color={C.fg} fontSize={30} />
        <div style={{ fontFamily: MONO, fontSize: 26, color: C.subtle }}>
          例：Llama-3-8B　H_q=32, H_kv=8, d=128
        </div>
      </div>
      <Caption opacity={p3}>`num_heads` 是 Q 头数；`num_kv_heads` 是 K/V 头数。差别只在 H_kv 的取值</Caption>
    </AbsoluteFill>
  );
};

// ------------------------------------------------------------------ 2. MHA
const MhaSection: React.FC = () => {
  const p1 = useEnter(0);
  const p2 = useEnter(24);
  const p3 = useEnter(56);
  return (
    <AbsoluteFill>
      <Header text="② MHA：H_kv = H_q（每头独立的 K/V）" accent={C.q} opacity={p1} />
      <div style={{ position: "absolute", top: 300, left: 0, width: "100%", display: "flex", flexDirection: "column", alignItems: "center", gap: 26 }}>
        <div style={{ display: "flex", alignItems: "center", gap: 20, opacity: p2 }}>
          <div style={{ fontFamily: MONO, fontSize: 22, color: C.q, width: 70, textAlign: "right" }}>Q</div>
          <HeadRow count={8} color={C.q} labelPrefix="" w={48} h={48} />
        </div>
        <div style={{ display: "flex", alignItems: "center", gap: 20, opacity: p2 }}>
          <div style={{ fontFamily: MONO, fontSize: 22, color: C.kv, width: 70, textAlign: "right" }}>K/V</div>
          <HeadRow count={8} color={C.kv} labelPrefix="" w={48} h={48} />
        </div>
        <div style={{ fontFamily: MONO, fontSize: 22, color: C.subtle, opacity: p2 }}>1 : 1 &nbsp;—— 每个 q 头配各自独立的 k/v 头</div>
      </div>
      <div style={{ position: "absolute", top: 640, width: "100%", display: "flex", justifyContent: "center", gap: 50, opacity: p3 }}>
        <Latex tex={String.raw`\mathrm{softmax}\!\left(\tfrac{QK^\top}{\sqrt d}\right)V`} color={C.fg} fontSize={30} />
        <div style={{ fontFamily: MONO, fontSize: 26, color: C.kv }}>KV cache = 2·H_q·d</div>
      </div>
      <Example
        model="Llama-2-7B"
        detail="H_q=32, H_kv=32, hidden=4096, d=128 → 每个 q 头配独立 K/V"
        color={C.q}
        opacity={p3}
      />
      <Caption opacity={p3}>K/V 各 H_q 份，缓存最大（参数量也最大）</Caption>
    </AbsoluteFill>
  );
};

// ------------------------------------------------------------------ 3. GQA
const GqaSection: React.FC = () => {
  const p1 = useEnter(0);
  const p2 = useEnter(24);
  const p3 = useEnter(56);
  return (
    <AbsoluteFill>
      <Header text="③ GQA：1 < H_kv < H_q（一组 q 头共享一组 K/V）" accent={C.kv} opacity={p1} />
      <div style={{ position: "absolute", top: 290, left: 0, width: "100%", display: "flex", flexDirection: "column", alignItems: "center", gap: 30 }}>
        <div style={{ display: "flex", alignItems: "center", gap: 20, opacity: p2 }}>
          <div style={{ fontFamily: MONO, fontSize: 22, color: C.q, width: 70, textAlign: "right" }}>Q</div>
          <div style={{ display: "flex", gap: 24 }}>
            <GroupBracket color={C.kv} label="group 0 (4 头)" opacity={p2}>
              {[0, 1, 2, 3].map((i) => (
                <Head key={i} color={C.q} w={48} h={48} />
              ))}
            </GroupBracket>
            <GroupBracket color={C.kv} label="group 1 (4 头)" opacity={p2}>
              {[4, 5, 6, 7].map((i) => (
                <Head key={i} color={C.q} w={48} h={48} />
              ))}
            </GroupBracket>
          </div>
        </div>
        <div style={{ display: "flex", alignItems: "center", gap: 20, opacity: p2 }}>
          <div style={{ fontFamily: MONO, fontSize: 22, color: C.kv, width: 70, textAlign: "right" }}>K/V</div>
          <HeadRow count={2} color={C.kv} w={48} h={48} />
        </div>
        <div style={{ fontFamily: MONO, fontSize: 22, color: C.subtle, opacity: p2 }}>
          组大小 n = H_q / H_kv = 4 &nbsp;—— 4 个 q 头共享 1 组 k/v
        </div>
      </div>
      <div style={{ position: "absolute", top: 660, width: "100%", display: "flex", justifyContent: "center", gap: 50, opacity: p3 }}>
        <Latex tex={String.raw`kv\_head = q\_head \div n`} color={C.fg} fontSize={28} />
        <div style={{ fontFamily: MONO, fontSize: 26, color: C.kv }}>KV cache = 2·H_kv·d</div>
      </div>
      <Example
        model="Llama-3-8B"
        detail="H_q=32, H_kv=8, hidden=4096, d=128（n=4）· 70B: 64/8"
        color={C.kv}
        opacity={p3}
      />
      <Caption opacity={p3}>K/V 只 H_kv 份，缓存随 H_kv 缩小；Q 仍每头独立</Caption>
    </AbsoluteFill>
  );
};

// ------------------------------------------------------------------ 4. MQA
const MqaSection: React.FC = () => {
  const p1 = useEnter(0);
  const p2 = useEnter(24);
  const p3 = useEnter(52);
  return (
    <AbsoluteFill>
      <Header text="④ MQA：H_kv = 1（全体共享唯一一组 K/V）" accent={C.red} opacity={p1} />
      <div style={{ position: "absolute", top: 320, left: 0, width: "100%", display: "flex", flexDirection: "column", alignItems: "center", gap: 32 }}>
        <div style={{ display: "flex", alignItems: "center", gap: 20, opacity: p2 }}>
          <div style={{ fontFamily: MONO, fontSize: 22, color: C.q, width: 70, textAlign: "right" }}>Q</div>
          <HeadRow count={8} color={C.q} w={48} h={48} />
        </div>
        <div style={{ display: "flex", alignItems: "center", gap: 20, opacity: p2 }}>
          <div style={{ fontFamily: MONO, fontSize: 22, color: C.kv, width: 70, textAlign: "right" }}>K/V</div>
          <Head color={C.kv} glow w={62} h={62} fs={22} label="kv" />
        </div>
        <div style={{ fontFamily: MONO, fontSize: 22, color: C.subtle, opacity: p2 }}>
          n = H_q &nbsp;—— 全部 q 头指向同一个 k/v
        </div>
      </div>
      <div style={{ position: "absolute", top: 680, width: "100%", display: "flex", justifyContent: "center", gap: 50, opacity: p3 }}>
        <div style={{ fontFamily: MONO, fontSize: 28, color: C.red }}>KV cache 最小 = 2·d</div>
      </div>
      <Example
        model="Falcon-7B"
        detail="H_q=71, H_kv=1, hidden=4544, d=64 · 也可看 PaLM / GPT-NeoX-20B"
        color={C.red}
        opacity={p3}
      />
      <Caption opacity={p3}>MQA 是 GQA 在 H_kv=1 的极端：最省 KV cache，表达力最弱</Caption>
    </AbsoluteFill>
  );
};

// ------------------------------------------------------------------ 5. MLA
const MlaSection: React.FC = () => {
  const p1 = useEnter(0);
  const p2 = useEnter(22);
  const p3 = useEnter(52);
  const p4 = useEnter(84);
  return (
    <AbsoluteFill>
      <Header text="⑤ MLA：把 K/V 压成低秩 latent（不用 H_kv 描述）" accent={C.latent} opacity={p1} />
      <div
        style={{
          position: "absolute",
          top: 270,
          width: "100%",
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          gap: 18,
        }}
      >
        <Block title="x" sub="[T, hidden]" color={C.fg} w={150} h={86} opacity={p1} />
        <div style={{ opacity: p2 }}>
          <Arrow len={50} />
        </div>
        <Block title="kv_a_proj_with_mqa" sub="下投影" color={C.latent} w={300} h={86} opacity={p2} />
        <div style={{ opacity: p2 }}>
          <Arrow len={50} />
        </div>
        <div style={{ display: "flex", flexDirection: "column", gap: 10, opacity: p2 }}>
          <div style={{ display: "flex", gap: 10 }}>
            <Head color={C.latent} glow w={190} h={44} fs={18} label="kv_lora_rank" />
            <Head color={C.rope} w={150} h={44} fs={18} label="qk_rope" />
          </div>
          <div style={{ fontFamily: MONO, fontSize: 16, color: C.muted, textAlign: "center" }}>
            ★ 只缓存这两段（每 token）
          </div>
        </div>
      </div>

      {/* 吸收式计算 */}
      <div
        style={{
          position: "absolute",
          top: 560,
          width: "100%",
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          gap: 18,
          opacity: p3,
        }}
      >
        <div style={{ fontFamily: MONO, fontSize: 20, color: C.q }}>q_nope · W_kc → 投到 latent</div>
        <Arrow len={44} color={C.latent} />
        <Block title="latent 空间 attention" sub="num_kv_heads=1, dim=kv_lora_rank" color={C.latent} w={390} h={86} />
        <Arrow len={44} color={C.v} />
        <div style={{ fontFamily: MONO, fontSize: 20, color: C.v }}>· W_vc → 输出</div>
      </div>

      <div style={{ position: "absolute", top: 720, width: "100%", textAlign: "center", opacity: p4 }}>
        <div style={{ fontFamily: MONO, fontSize: 24, color: C.subtle }}>
          需要完整 K/V 时（chunked / 部分后端）再走 <span style={{ color: C.kv }}>kv_b_proj</span> 重建每头 K_nope/V（普通 MHA 路径）
        </div>
      </div>
      <Example
        model="DeepSeek-V3"
        detail="H_q=128, kv_lora_rank=512, qk_nope=128, qk_rope=64, hidden=7168"
        color={C.latent}
        opacity={p4}
      />
      <Caption opacity={p4}>
        MLA 缓存 = kv_lora_rank + qk_rope_head_dim（比 MHA 的 2·H_q·d 小得多）
      </Caption>
    </AbsoluteFill>
  );
};

// ------------------------------------------------------------------ 6. SGLang 实现
const SglangSection: React.FC = () => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const enter = spring({ frame, fps, config: { damping: 200 } });
  const sp = (i: number) => spring({ frame: frame - 18 - i * 32, fps, config: { damping: 200 } });

  const chip = (color: string, text: React.ReactNode, o: number) => (
    <div
      style={{
        padding: "6px 14px",
        borderRadius: 9,
        border: `1.5px solid ${color}`,
        background: color + "12",
        color: C.fg,
        fontFamily: MONO,
        fontSize: 19,
        opacity: o,
        whiteSpace: "nowrap",
      }}
    >
      {text}
    </div>
  );
  const op = (text: string, o: number) => (
    <div style={{ fontFamily: MONO, fontSize: 22, color: C.muted, opacity: o }}>{text}</div>
  );
  const segBox = (color: string, label: string, o: number, w: number) => (
    <div
      style={{
        width: w,
        height: 40,
        borderRadius: 8,
        background: color + "33",
        border: `2px solid ${color}`,
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        fontFamily: MONO,
        fontSize: 17,
        color: C.fg,
        opacity: o,
      }}
    >
      {label}
    </div>
  );
  const Row: React.FC<{ i: number; n: string; title: string; color: string; children: React.ReactNode }> = ({
    i,
    n,
    title,
    color,
    children,
  }) => {
    const o = sp(i);
    return (
      <div style={{ position: "absolute", top: 236 + i * 110, width: "100%", display: "flex", justifyContent: "center" }}>
        <div
          style={{
            display: "flex",
            alignItems: "center",
            gap: 18,
            width: 1560,
            opacity: o,
            transform: `translateX(${interpolate(o, [0, 1], [40, 0])}px)`,
          }}
        >
          <div
            style={{
              width: 50,
              height: 50,
              borderRadius: 999,
              border: `2px solid ${color}`,
              color,
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              fontFamily: MONO,
              fontSize: 24,
              fontWeight: 800,
              flexShrink: 0,
            }}
          >
            {n}
          </div>
          <div style={{ fontFamily: SANS, fontSize: 24, fontWeight: 800, color, width: 230, flexShrink: 0 }}>{title}</div>
          <div style={{ display: "flex", alignItems: "center", gap: 12, flexWrap: "wrap" }}>{children}</div>
        </div>
      </div>
    );
  };

  return (
    <AbsoluteFill>
      <Header text="⑥ SGLang 实现：QKV 一步步怎么算" accent={C.sapphire} opacity={enter} />
      <Row i={0} n="①" title="合并 GEMM" color={C.sapphire}>
        {chip(C.fg, "x [T, hidden]", sp(0))}
        {op("·", sp(0))}
        {chip(C.sapphire, "W_qkv [d·(H_q+2H_kv), hidden]", sp(0))}
        {op("→", sp(0))}
        {segBox(C.q, "q 段 H_q·d", sp(0), 200)}
        {segBox(C.k, "k", sp(0), 66)}
        {segBox(C.v, "v", sp(0), 66)}
      </Row>
      <Row i={1} n="②" title="拆成三段" color={C.sapphire}>
        {chip(C.fg, "split([H_q·d, H_kv·d, H_kv·d])", sp(1))}
        {op("→", sp(1))}
        {chip(C.q, "q [T, H_q·d]", sp(1))}
        {chip(C.kv, "k [T, H_kv·d]", sp(1))}
        {chip(C.v, "v [T, H_kv·d]", sp(1))}
      </Row>
      <Row i={2} n="③" title="reshape 成头" color={C.sapphire}>
        {chip(C.q, "q.view(-1, H_q, d) → [T, H_q, d]", sp(2))}
        {chip(C.kv, "k, v → [T, H_kv, d]", sp(2))}
      </Row>
      <Row i={3} n="④" title="RoPE + 分组" color={C.sapphire}>
        {chip(C.rope, "RoPE(q, k)", sp(3))}
        {chip(C.kv, "kv_head = q_head // n", sp(3))}
        {chip(C.muted, "n = H_q / H_kv：MHA n=1 · MQA n=H_q", sp(3))}
      </Row>
      <Row i={4} n="⑤" title="attention + 输出" color={C.sapphire}>
        {chip(C.fg, "softmax(QKᵀ/√d + M) · V", sp(4))}
        {op("→", sp(4))}
        {chip(C.q, "拼头 [T, H_q·d]", sp(4))}
        {op("→", sp(4))}
        {chip(C.v, "o_proj → [T, hidden]", sp(4))}
      </Row>
      <Caption opacity={enter}>
        MHA/GQA/MQA 同一套：合并 GEMM → 拆 q|k|v → reshape 成头 → 分组；MLA 不走这套（kv_a / kv_b 低秩）
      </Caption>
    </AbsoluteFill>
  );
};

// ------------------------------------------------------------------ 7. 对比
const CompareSection: React.FC = () => {
  const p1 = useEnter(0);
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const rows: [string, string, string, string][] = [
    ["MHA · Llama-2-7B", "H_kv = H_q", "2·H_q·d", "每头独立 K/V，标准注意力"],
    ["GQA · Llama-3-8B", "1 < H_kv < H_q", "2·H_kv·d", "n 个 q 头共享 1 组 K/V"],
    ["MQA · Falcon-7B", "H_kv = 1", "2·d", "全体共享唯一一组 K/V"],
    ["MLA · DeepSeek-V3", "latent 压缩", "kv_lora_rank + rope", "低秩 latent 缓存 + 吸收式"],
  ];
  const cols = ["变体 · 代表模型", "head 关系", "KV cache/token", "计算特点"];
  return (
    <AbsoluteFill>
      <Header text="⑦ 差异总览" accent={C.sapphire} opacity={p1} />
      <div style={{ position: "absolute", top: 240, left: 0, width: "100%", display: "flex", justifyContent: "center" }}>
        <div style={{ width: 1500, fontFamily: MONO }}>
          <div style={{ display: "grid", gridTemplateColumns: "1fr 1.6fr 1.6fr 3fr", padding: "14px 24px", color: C.muted, fontSize: 24, borderBottom: `1.5px solid ${C.border}` }}>
            {cols.map((c) => (
              <div key={c}>{c}</div>
            ))}
          </div>
          {rows.map((r, i) => {
            const op = spring({ frame: frame - 10 - i * 14, fps, config: { damping: 200 } });
            const accent = [C.q, C.kv, C.red, C.latent][i];
            return (
              <div
                key={i}
                style={{
                  display: "grid",
                  gridTemplateColumns: "1fr 1.6fr 1.6fr 3fr",
                  padding: "18px 24px",
                  alignItems: "center",
                  fontSize: 25,
                  color: C.fg,
                  borderLeft: `4px solid ${accent}`,
                  opacity: op,
                  transform: `translateX(${interpolate(op, [0, 1], [40, 0])}px)`,
                }}
              >
                <div style={{ color: accent, fontWeight: 800 }}>{r[0]}</div>
                <div>{r[1]}</div>
                <div style={{ color: C.kv }}>{r[2]}</div>
                <div style={{ color: C.subtle, fontSize: 23 }}>{r[3]}</div>
              </div>
            );
          })}
        </div>
      </div>
      <Caption opacity={p1}>Q 永远 H_q 份；MHA/GQA/MQA 只改 K/V 份数，MLA 换成低秩 latent</Caption>
    </AbsoluteFill>
  );
};

// ------------------------------------------------------------------ 根
export const AttnVariants: React.FC = () => {
  return (
    <AbsoluteFill style={{ background: THEME.bg, color: C.fg, fontFamily: SANS }}>
      <Sequence from={S.title[0]} durationInFrames={S.title[1] - S.title[0]}>
        <TitleSection />
      </Sequence>
      <Sequence from={S.headdef[0]} durationInFrames={S.headdef[1] - S.headdef[0]}>
        <HeadDefSection />
      </Sequence>
      <Sequence from={S.mha[0]} durationInFrames={S.mha[1] - S.mha[0]}>
        <MhaSection />
      </Sequence>
      <Sequence from={S.gqa[0]} durationInFrames={S.gqa[1] - S.gqa[0]}>
        <GqaSection />
      </Sequence>
      <Sequence from={S.mqa[0]} durationInFrames={S.mqa[1] - S.mqa[0]}>
        <MqaSection />
      </Sequence>
      <Sequence from={S.mla[0]} durationInFrames={S.mla[1] - S.mla[0]}>
        <MlaSection />
      </Sequence>
      <Sequence from={S.sglang[0]} durationInFrames={S.sglang[1] - S.sglang[0]}>
        <SglangSection />
      </Sequence>
      <Sequence from={S.compare[0]} durationInFrames={S.compare[1] - S.compare[0]}>
        <CompareSection />
      </Sequence>
    </AbsoluteFill>
  );
};
