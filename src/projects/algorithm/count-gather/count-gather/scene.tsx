import React from "react";
import {
  AbsoluteFill,
  Easing,
  interpolate,
  useCurrentFrame,
  useVideoConfig,
} from "remotion";
import { THEME, alpha } from "../../../../lib/theme";

// ---------------------------------------------------------------- 数据（与讲解一致的 T=4, topk=2, E=3 例子）

const EXPERTS = [
  { id: "e0", color: THEME.blue },
  { id: "e1", color: THEME.peach },
  { id: "e2", color: THEME.green },
];
const EXPERT_COLOR: Record<string, string> = Object.fromEntries(
  EXPERTS.map((e) => [e.id, e.color]),
);

const TOKENS = [
  { id: "t0", route: ["e1", "e0"] },
  { id: "t1", route: ["e2", "e1"] },
  { id: "t2", route: ["e0", "e2"] },
  { id: "t3", route: ["e1", "e2"] },
];

// counts: e0:2(t0,t2) e1:3(t0,t1,t3) e2:3(t1,t2,t3) —— 共 8 个 (token,slot) 对
const COUNTS = [2, 3, 3];
// pooled 段内行（按 token 序号排列）
const POOLED: Record<string, string[]> = {
  e0: ["t0", "t2"],
  e1: ["t0", "t1", "t3"],
  e2: ["t1", "t2", "t3"],
};
// 全局行号: e0:0,1  e1:2,3,4  e2:5,6,7
const GLOBAL_ROW: Record<string, number> = {
  "e0:0": 0, "e0:1": 1, "e1:0": 2, "e1:1": 3, "e1:2": 4, "e2:0": 5, "e2:1": 6, "e2:2": 7,
};
// topk_pos 地址簿
const TOPK_POS: Record<string, number[]> = {
  t0: [2, 0],
  t1: [5, 3],
  t2: [1, 6],
  t3: [4, 7],
};

// (token, slot) 飞行对 → 目标 (expert, 段内行)
const PAIRS: { token: string; slot: number; expert: string; row: number }[] = [];
TOKENS.forEach((t) =>
  t.route.forEach((e, slot) => {
    PAIRS.push({ token: t.id, slot, expert: e, row: POOLED[e].indexOf(t.id) });
  }),
);

// ---------------------------------------------------------------- 小工具

const p = (frame: number, start: number, end: number) =>
  interpolate(frame, [start, end], [0, 1], {
    extrapolateLeft: "clamp",
    extrapolateRight: "clamp",
    easing: Easing.bezier(0.25, 0.1, 0.25, 1),
  });

// back-out 缓动（轻微过冲的弹入）
function backOut(x: number) {
  const c1 = 1.70158, c3 = c1 + 1;
  return 1 + c3 * Math.pow(x - 1, 3) + c1 * Math.pow(x - 1, 2);
}
const popIn = (frame: number, at: number) => backOut(p(frame, at, at + 16));

// ---------------------------------------------------------------- 子组件

const Panel: React.FC<{
  x: number; y: number; w: number; h: number;
  title: string; opacity: number; accent?: string;
  children?: React.ReactNode;
}> = ({ x, y, w, h, title, opacity, accent, children }) => (
  <div
    style={{
      position: "absolute",
      left: x, top: y, width: w, height: h,
      background: THEME.surface,
      border: `1px solid ${accent ?? THEME.border}`,
      borderRadius: 14,
      opacity,
      padding: 14,
      boxShadow: `0 6px 24px ${THEME.shadow}`,
    }}
  >
    <div style={{ fontSize: 17, color: accent ?? THEME.muted, fontWeight: 700, marginBottom: 6 }}>
      {title}
    </div>
    {children}
  </div>
);

// ---------------------------------------------------------------- 主组件

export const CountGatherVis: React.FC = () => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();

  // ---- 阶段时间轴（帧）
  const T = {
    intro: 0,
    input: 60,
    count: 140,
    offset: 230,
    permute: 300,
    meta: 460,
    down: 560,   // ⑤ reduce 场景开始
    end: 920,
  };

  const titleOpacity = p(frame, 0, 20);
  const pipelineOp = (i: number) => popIn(frame, T.intro + 8 + i * 7);

  // 输入 token 卡片
  const tokenAt = (i: number) => popIn(frame, T.input + i * 10);
  const chipAt = (i: number) => p(frame, T.input + 30 + i * 8, T.input + 48 + i * 8);

  // 直方图
  const barAt = (e: number) => p(frame, T.count + e * 16, T.count + 40 + e * 16);
  const countLabelAt = (e: number) => popIn(frame, T.count + 44 + e * 16);

  // offsets
  const offsetAt = (e: number) => popIn(frame, T.offset + e * 14);
  const alignNoteOp = p(frame, T.offset + 50, T.offset + 70);

  // pooled 面板
  const pooledOp = p(frame, T.permute - 10, T.permute + 10);

  // 飞行芯片
  const fly = (pairIdx: number) => {
    const start = T.permute + 30 + pairIdx * 14;
    return p(frame, start, start + 26);
  };
  const landed = (pairIdx: number) => frame >= T.permute + 30 + pairIdx * 14 + 26;

  // 元数据
  const metaOp = p(frame, T.meta, T.meta + 25);
  const metaRow = (i: number) => popIn(frame, T.meta + 20 + i * 10);
  const psAt = (e: number) => popIn(frame, T.meta + 70 + e * 12);

  // 下游（reduce 场景）
  const downOp = p(frame, T.down, T.down + 30);
  const metaOut = 1 - p(frame, T.down, T.down + 30); // 元数据面板淡出
  const outRowAt = (i: number) => popIn(frame, T.down + 10 + i * 8);
  // 回飞芯片：每个 (token,slot) 从 pooled 段飞回输出行
  const backFly = (pairIdx: number) => {
    const start = T.down + 40 + pairIdx * 10;
    return p(frame, start, start + 24);
  };
  const backLanded = (pairIdx: number) => frame >= T.down + 40 + pairIdx * 10 + 24;
  // token ti 的两个 slot 对应 PAIRS[ti*2] 与 PAIRS[ti*2+1]（PAIRS 按 token 序生成）
  const tokenDone = (ti: number) => backLanded(ti * 2) && backLanded(ti * 2 + 1);
  const summaryOp = p(frame, T.down + 190, T.down + 220);

  // ---- 布局常量
  const tokenCardX = (i: number) => 70 + i * 118;
  const tokenCardY = 258;
  const histBaseY = 175; // 柱状图基线（统计面板内相对坐标）
  const barW = 70;
  const barH = (c: number) => c * 28;
  const pooledY = 455; // pooled 面板 y
  const pooledH = 215;
  const rowH = 34;
  // 段盒自底向上生长：底边与面板底边对齐（留 14px）
  const segHeight = (n: number) => 34 + n * rowH;
  const segTop = (e: string) => pooledY + pooledH - 14 - segHeight(POOLED[e].length);
  const segLeft = (ei: number) => 64 + ei * 159; // 段盒绝对 x（面板 x=50 + 14，三盒对称居中）
  const pooledRowY = (e: string, row: number) => segTop(e) + 30 + row * rowH;
  const pooledRowX = (e: string) =>
    segLeft(EXPERTS.findIndex((x) => x.id === e)) + (144 - 96) / 2; // 芯片在虚线框内水平居中

  const chipStyle = (color: string, scale: number): React.CSSProperties => ({
    display: "inline-block",
    padding: "2px 8px",
    borderRadius: 6,
    background: alpha(color, 0.15),
    border: `1px solid ${color}`,
    color,
    fontSize: 13,
    fontWeight: 700,
    transform: `scale(${scale})`,
  });

  return (
    <AbsoluteFill style={{ background: THEME.bg, fontFamily: "Noto Sans CJK SC, sans-serif" }}>
      {/* 标题 */}
      <div style={{ position: "absolute", top: 16, left: 0, right: 0, textAlign: "center", opacity: titleOpacity }}>
        <div style={{ fontSize: 26, fontWeight: 800, color: THEME.fg }}>
          op[1] count_gather：路由统计 + 前缀和 + 激活量化 + 按专家聚类重排
        </div>
        <div style={{ fontSize: 14, color: THEME.muted, marginTop: 2 }}>
          一个 kernel 干四件事 —— 让后面四个 kernel 不再需要关心路由
        </div>
      </div>

      {/* 5 算子流水条 */}
      <div style={{ position: "absolute", top: 84, left: 0, right: 0, display: "flex", justifyContent: "center", gap: 14 }}>
        {["① count_gather", "② group_mm", "③ silu+requant", "④ group_mm", "⑤ reduce"].map((label, i) => {
          const o = pipelineOp(i);
          const isOp1 = i === 0;
          const isDown = (i === 1 || i === 4) && downOp;
          return (
            <div key={label} style={{
              padding: "8px 18px", borderRadius: 10, fontSize: 16, fontWeight: 700,
              background: isOp1 ? THEME.surface : THEME.mantle,
              border: `1.5px solid ${isOp1 ? THEME.blue : isDown ? THEME.yellow : THEME.border}`,
              color: isOp1 ? THEME.fg : isDown ? THEME.yellow : THEME.muted,
              opacity: o,
              transform: `translateY(${(1 - o) * 10}px)`,
              boxShadow: isOp1 ? `0 0 18px ${alpha(THEME.blue, 0.35)}` : "none",
            }}>
              {label}
            </div>
          );
        })}
      </div>

      {/* 输入面板 */}
      <Panel x={50} y={185} w={490} h={200} title="输入  hidden_states [T,H] + topk_ids [T,topk]"
        opacity={p(frame, T.input - 10, T.input + 10)}>
        {TOKENS.map((t, i) => (
          <div key={t.id} style={{
            position: "absolute", left: 14 + i * 116, top: 44, width: 104, height: 118,
            background: THEME.mantle, border: `1px solid ${THEME.border}`, borderRadius: 10,
            textAlign: "center", paddingTop: 8,
            opacity: tokenAt(i), transform: `translateY(${(1 - tokenAt(i)) * 16}px) scale(${0.9 + 0.1 * tokenAt(i)})`,
          }}>
            <div style={{ fontSize: 22, fontWeight: 800, color: THEME.fg }}>{t.id}</div>
            <div style={{ marginTop: 8, display: "flex", flexDirection: "column", gap: 4, alignItems: "center" }}>
              {t.route.map((e, slot) => (
                <div key={slot} style={chipStyle(EXPERT_COLOR[e], chipAt(i * 2 + slot))}>
                  slot{slot} → {e}
                </div>
              ))}
            </div>
          </div>
        ))}
      </Panel>

      {/* 统计面板：直方图 + offsets */}
      <Panel x={580} y={185} w={650} h={235} title="① 路由统计 counts[E]　② 前缀和 expert_offsets[E]"
        opacity={p(frame, T.count - 10, T.count + 10)} accent={THEME.blue}>
        {EXPERTS.map((e, ei) => {
          const bh = barH(COUNTS[ei]) * barAt(ei);
          return (
            <div key={e.id}>
              {/* 柱（基线 histBaseY，向上生长） */}
              <div style={{
                position: "absolute", left: 40 + ei * 200, top: histBaseY - bh,
                width: barW, height: bh, background: e.color + "cc", borderRadius: "6px 6px 0 0",
              }} />
              {/* counts 标签（柱顶上方） */}
              <div style={{
                position: "absolute", left: 40 + ei * 200, width: barW, textAlign: "center",
                top: histBaseY - bh - 26,
                fontSize: 18, fontWeight: 800, color: e.color, opacity: countLabelAt(ei),
                transform: `scale(${0.6 + 0.4 * countLabelAt(ei)})`,
              }}>
                {COUNTS[ei]}
              </div>
              {/* expert 名（基线下方，作为轴标签） */}
              <div style={{
                position: "absolute", left: 40 + ei * 200, width: barW, textAlign: "center",
                top: histBaseY + 4, fontSize: 15, color: THEME.muted, fontWeight: 700,
              }}>
                {e.id}
              </div>
              {/* offsets 芯片（名下方，与面板底边留距） */}
              <div style={{
                position: "absolute", left: 30 + ei * 200, top: 199, width: 90,
                textAlign: "center", opacity: offsetAt(ei),
                transform: `scale(${0.7 + 0.3 * offsetAt(ei)})`,
              }}>
                <div style={{ background: THEME.mantle, border: `1px solid ${THEME.blue}`, borderRadius: 8, padding: "3px 0", fontSize: 14, color: THEME.fg }}>
                  off = {COUNTS.slice(0, ei).reduce((a, b) => a + b, 0)}
                </div>
              </div>
            </div>
          );
        })}
        {/* 128 对齐注释（直方图右侧竖排多行，避开 e2 柱） */}
        <div style={{
          position: "absolute", left: 528, top: 108, width: 112, fontSize: 12,
          lineHeight: "18px", textAlign: "center", color: THEME.yellow,
          opacity: alignNoteOp, border: `1px dashed ${alpha(THEME.yellow, 0.4)}`, borderRadius: 8, padding: "6px 4px",
        }}>
          每专家按<br />128 行向上对齐<br />（GEMM M 维规整）
        </div>
      </Panel>

      {/* 量化徽标（绿框上方，避免与面板标题重叠） */}
      <div style={{
        position: "absolute", left: 236, top: 424, fontSize: 13, color: THEME.yellow,
        opacity: pooledOp, border: `1px solid ${alpha(THEME.yellow, 0.33)}`, borderRadius: 8, padding: "3px 10px",
        background: THEME.mantle,
      }}>
        bf16 → FP4/FP8 + 块 scale（搬运时顺手量化）
      </div>
      {/* pooled 缓冲面板 */}
      <Panel x={50} y={455} w={490} h={215} title="pooled 激活缓冲（按专家分段 · 已量化）"
        opacity={pooledOp} accent={THEME.green}>
        {EXPERTS.map((e, ei) => (
          <div key={e.id}>
            <div style={{
              position: "absolute", left: 14 + ei * 159, top: segTop(e.id) - pooledY,
              width: 144,
              border: `1.5px dashed ${e.color}88`, borderRadius: 10, height: segHeight(POOLED[e.id].length),
            }}>
              <div style={{ fontSize: 14, fontWeight: 800, color: e.color, padding: "5px 8px 0" }}>
                {e.id} 段 · off={COUNTS.slice(0, ei).reduce((a, b) => a + b, 0)}
              </div>
            </div>
          </div>
        ))}
      </Panel>

      {/* 飞行芯片（token → pooled 行） */}
      {PAIRS.map((pair, idx) => {
        const pr = fly(idx);
        if (pr <= 0) return null;
        const ti = TOKENS.findIndex((t) => t.id === pair.token);
        const sx = 64 + ti * 116 + 40, sy = tokenCardY + 40;
        const dx = pooledRowX(pair.expert), dy = pooledRowY(pair.expert, pair.row);
        const x = sx + (dx - sx) * pr;
        const y = sy + (dy - sy) * pr - Math.sin(pr * Math.PI) * 60;
        const color = EXPERT_COLOR[pair.expert];
        const done = landed(idx);
        return (
          <div key={idx} style={{
            position: "absolute", left: x, top: y, width: 96, height: 26,
            background: done ? alpha(color, 0.19) : alpha(color, 0.33),
            border: `1.5px solid ${color}`, borderRadius: 6,
            display: "flex", alignItems: "center", justifyContent: "center",
            fontSize: 14, fontWeight: 800, color: THEME.fg,
            boxShadow: done ? "none" : `0 0 14px ${alpha(color, 0.53)}`,
          }}>
            {pair.token}·q
          </div>
        );
      })}

      {/* 元数据面板（reduce 场景淡出） */}
      <Panel x={580} y={455} w={650} h={215} title="产出：路由元数据（全 device 端，零 host 同步）"
        opacity={metaOp * metaOut} accent={THEME.yellow}>
        {/* topk_pos 地址簿 */}
        <div style={{ position: "absolute", left: 16, top: 44, width: 280, opacity: metaOp }}>
          <div style={{ fontSize: 14, color: THEME.muted, marginBottom: 6 }}>topk_pos[T,topk] —— reduce 的地址簿</div>
          {TOKENS.map((t, i) => (
            <div key={t.id} style={{
              display: "flex", alignItems: "center", gap: 10, marginBottom: 5,
              opacity: metaRow(i), transform: `translateX(${(1 - metaRow(i)) * 14}px)`,
            }}>
              <div style={{ width: 34, fontSize: 16, fontWeight: 800, color: THEME.fg }}>{t.id}</div>
              {TOPK_POS[t.id].map((r, slot) => (
                <div key={slot} style={chipStyle(EXPERT_COLOR[t.route[slot]], 1)}>
                  slot{slot} → 行{r}
                </div>
              ))}
            </div>
          ))}
        </div>
        {/* problem_sizes 任务单 */}
        <div style={{ position: "absolute", left: 330, top: 44, width: 300, opacity: metaOp }}>
          <div style={{ fontSize: 14, color: THEME.muted, marginBottom: 6 }}>problem_sizes[E,3] —— GEMM 任务单</div>
          {EXPERTS.map((e, ei) => (
            <div key={e.id} style={{
              display: "flex", alignItems: "center", gap: 8, marginBottom: 6,
              opacity: psAt(ei), transform: `translateX(${(1 - psAt(ei)) * 14}px)`,
            }}>
              <div style={{ width: 30, fontSize: 15, fontWeight: 800, color: e.color }}>{e.id}</div>
              <div style={{ background: THEME.mantle, border: `1px solid ${THEME.border}`, borderRadius: 8, padding: "3px 10px", fontSize: 13, color: THEME.fg }}>
                {"{ m_pad, N, K }"}
              </div>
              <div style={{ fontSize: 12, color: THEME.muted }}>M 维 128 对齐</div>
            </div>
          ))}
          <div style={{ fontSize: 12, color: THEME.muted, marginTop: 4 }}>
            counts[E] · expert_offsets[E] · sf_offsets[E] · gathered_token_ids[MT]
          </div>
        </div>
      </Panel>

      {/* 回飞芯片：从 pooled 段按 topk_pos 飞回输出行 */}
      {PAIRS.map((pair, idx) => {
        const pr = backFly(idx);
        if (pr <= 0) return null;
        const ti = TOKENS.findIndex((t) => t.id === pair.token);
        const sx = pooledRowX(pair.expert), sy = pooledRowY(pair.expert, pair.row);
        const dx = 580 + 56 + (idx % 2) * 90, dy = 455 + 50 + ti * 40;
        const x = sx + (dx - sx) * pr;
        const y = sy + (dy - sy) * pr - Math.sin(pr * Math.PI) * 50;
        const color = EXPERT_COLOR[pair.expert];
        const done = backLanded(idx);
        const pos = TOPK_POS[pair.token][pair.slot];
        return (
          <div key={"bk" + idx} style={{
            position: "absolute", left: x, top: y, width: 96, height: 26,
            background: done ? alpha(color, 0.19) : alpha(color, 0.33),
            border: `1.5px solid ${color}`, borderRadius: 6,
            display: "flex", alignItems: "center", justifyContent: "center",
            fontSize: 13, fontWeight: 800, color: THEME.fg,
            boxShadow: done ? "none" : `0 0 14px ${alpha(color, 0.53)}`,
          }}>
            {pair.token}·行{pos}
          </div>
        );
      })}

      {/* ⑤ reduce 输出面板 */}
      <Panel x={580} y={455} w={650} h={215} title="⑤ reduce：按 topk_pos 找回 × topk_weights 求和 → 输出 [T,H]"
        opacity={downOp} accent={THEME.peach}>
        {TOKENS.map((t, ti) => {
          const done = tokenDone(ti);
          return (
            <div key={t.id} style={{
              position: "absolute", left: 16, top: 44 + ti * 40, width: 618, height: 32,
              background: done ? alpha(THEME.green, 0.1) : THEME.mantle,
              border: `1px solid ${done ? alpha(THEME.green, 0.4) : THEME.border}`, borderRadius: 8,
              display: "flex", alignItems: "center", gap: 10, padding: "0 10px",
              opacity: outRowAt(ti), transform: `translateX(${(1 - outRowAt(ti)) * 14}px)`,
            }}>
              <div style={{ width: 30, fontSize: 16, fontWeight: 800, color: THEME.fg }}>{t.id}</div>
              {t.route.map((e, slot) => (
                <div key={slot} style={chipStyle(EXPERT_COLOR[e], 1)}>
                  行{TOPK_POS[t.id][slot]}
                </div>
              ))}
              <div style={{ fontSize: 14, color: THEME.muted }}>→</div>
              <div style={{
                fontSize: 13, color: done ? THEME.green : THEME.muted, fontWeight: 700,
                opacity: done ? 1 : 0.4,
              }}>
                {done ? "= w₀·out(行" + TOPK_POS[t.id][0] + ") + w₁·out(行" + TOPK_POS[t.id][1] + ") ✓" : "= w₀·out + w₁·out"}
              </div>
            </div>
          );
        })}
      </Panel>

      {/* 下游衔接 */}
      <div style={{
        position: "absolute", top: 682, left: 0, right: 0, textAlign: "center",
        fontSize: 17, color: THEME.yellow, opacity: summaryOp, fontWeight: 700,
      }}>
        ↓ reduce 完成：输出 [T,H] 与输入同布局 —— 本层 MoE 结束，下一层继续，全程无需 host 参与路由
      </div>

      {/* 输入→统计 的箭头提示 */}
      <div style={{
        position: "absolute", left: 545, top: 270, fontSize: 26, color: THEME.blue,
        opacity: p(frame, T.count - 5, T.count + 15),
      }}>
        →
      </div>
      {/* 统计→pooled 的箭头提示 */}
      <div style={{
        position: "absolute", left: 80, top: 424, fontSize: 20, color: THEME.green,
        opacity: p(frame, T.permute - 5, T.permute + 15),
      }}>
        ↓ 量化 + 重排
      </div>
    </AbsoluteFill>
  );
};
