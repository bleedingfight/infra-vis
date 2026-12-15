import React from "react";
import { AbsoluteFill, useCurrentFrame } from "remotion";
import { THEME, alpha } from "../../../lib/theme";
import { range, popIn } from "../../../lib/motion";
import { Caption } from "../../../lib/components";

/**
 * SGLang KV Cache：token → slot 分配全流程
 *
 * 一个具体例子（page_size = 1，size = 131072）：
 *  请求 R「我喜欢机器」→ tokenizer → 5 个 token
 *  → alloc(5) 从 free_pages 头部切片 → out_cache_loc = [70523 70524 4096 4097 4098]
 *  → 与 input_ids 按下标 j 顺序配对
 *  → 写入 req_to_token 行 3 的 [0,5) 区间
 *  → 每层 kv_buffer 按同一批槽号各挖 584B 写入
 *  → radix 树节点拿走 ids 的 int64 副本，所有权可被后续请求共享
 */

// ---------------------------------------------------------------- 配色 ----
const FG = THEME.fg;
const MUTED = THEME.muted;
const C_TOKEN = THEME.blue; // token / input_ids
const C_SLOT = THEME.teal; // 已分配槽位 / out_cache_loc
const C_FREE = THEME.expertOff; // 空闲槽位
const C_SENT = THEME.red; // 0 号哨兵
const C_TREE = THEME.green; // radix 树持有
const C_LOCK = THEME.yellow; // 引用锁
const C_KV = THEME.peach; // KV 写入（跨层）
const MONO = THEME.fontFamilyMono;

// ---------------------------------------------------------------- 数据 ----
const TOKENS: Array<{ ch: string; id: string }> = [
  { ch: "我", id: "15203" },
  { ch: "喜", id: "88" },
  { ch: "欢", id: "4021" },
  { ch: "机", id: "31028" },
  { ch: "器", id: "777" },
];
const SLOTS = ["70523", "70524", "4096", "4097", "4098"];
const FREE_TAIL = ["51201", "51202", "61200", "⋯"];

// ---------------------------------------------------------------- 时间轴（30fps）----
const T = {
  // ① 请求与 tokenize
  p1: 10,
  p1Tok: 55,
  p1End: 155,
  // ② KV 池 + free_pages 账本
  p2: 155,
  p2End: 340,
  // ③ alloc(5) 头部切片
  p3: 340,
  p3Out: 395,
  p3End: 500,
  // ④ 下标 j 配对
  p4: 500,
  p4End: 660,
  // ⑤ req_to_token 写入
  p5: 660,
  p5Cell: 730,
  p5End: 880,
  // ⑥ 跨层写入 584B
  p6: 880,
  p6End: 1040,
  // ⑦ radix 树接管所有权
  p7: 1040,
  p7Copy: 1110,
  p7End: 1200,
  // ⑧ decode 续号
  p8: 1200,
  // ⑨ 槽位生命周期状态机
  p9: 1290,
  // 总结
  pSum: 1560,
  end: 1740,
} as const;

const fade = (frame: number, at: number, dur = 14) => range(frame, at, at + dur);
/** 阶段组透明度：a 进入淡入，b 退出淡出 */
const phaseO = (frame: number, a: number, b: number, dur = 14) =>
  Math.min(fade(frame, a, dur), 1 - fade(frame, b - dur, dur));

// ---------------------------------------------------------------- 小部件 ----

/** 通用卡片 */
const Card: React.FC<{
  x: number;
  y: number;
  w: number;
  h: number;
  title?: string;
  color?: string;
  bg?: string;
  opacity?: number;
  scale?: number;
  children?: React.ReactNode;
}> = ({ x, y, w, h, title, color = THEME.border, bg = THEME.mantle, opacity = 1, scale = 1, children }) => (
  <div
    style={{
      position: "absolute",
      left: x,
      top: y,
      width: w,
      height: h,
      borderRadius: 14,
      background: bg,
      border: `2px solid ${color}`,
      boxShadow: THEME.shadow,
      opacity,
      transform: `scale(${scale})`,
      transformOrigin: "center",
      padding: "16px 24px",
    }}
  >
    {title ? (
      <div style={{ fontSize: 24, color: MUTED, marginBottom: 10 }}>{title}</div>
    ) : null}
    {children}
  </div>
);

/** token 字符块：大字 + 等宽 id */
const TokenChip: React.FC<{
  ch: string;
  id: string;
  x: number;
  y: number;
  w?: number;
  color?: string;
  opacity?: number;
  scale?: number;
}> = ({ ch, id, x, y, w = 120, color = C_TOKEN, opacity = 1, scale = 1 }) => (
  <div
    style={{
      position: "absolute",
      left: x,
      top: y,
      width: w,
      height: 104,
      borderRadius: 12,
      background: alpha(color, 0.16),
      border: `2px solid ${color}`,
      display: "flex",
      flexDirection: "column",
      alignItems: "center",
      justifyContent: "center",
      gap: 6,
      opacity,
      transform: `scale(${scale})`,
      transformOrigin: "center",
    }}
  >
    <div style={{ fontSize: 38, color: FG, fontWeight: 700 }}>{ch}</div>
    <div style={{ fontFamily: MONO, fontSize: 20, color }}>{id}</div>
  </div>
);

/** 槽位号格子（inline=true 时用于 flex 行内布局） */
const Cell: React.FC<{
  v: string;
  x?: number;
  y?: number;
  w?: number;
  h?: number;
  color?: string;
  bgAlpha?: number;
  fontSize?: number;
  opacity?: number;
  scale?: number;
  strike?: boolean;
  inline?: boolean;
}> = ({ v, x = 0, y = 0, w = 56, h = 52, color = C_FREE, bgAlpha = 0.14, fontSize = 20, opacity = 1, scale = 1, strike = false, inline = false }) => (
  <div
    style={{
      position: inline ? "relative" : "absolute",
      left: inline ? undefined : x,
      top: inline ? undefined : y,
      width: w,
      height: h,
      borderRadius: 8,
      background: alpha(color, bgAlpha),
      border: `2px solid ${color}`,
      display: "flex",
      alignItems: "center",
      justifyContent: "center",
      fontFamily: MONO,
      fontSize,
      color,
      opacity,
      transform: `scale(${scale})`,
      transformOrigin: "center",
      textDecoration: strike ? "line-through" : "none",
    }}
  >
    {v}
  </div>
);

/** 简单箭头（SVG） */
const Arrow: React.FC<{
  x1: number;
  y1: number;
  x2: number;
  y2: number;
  color?: string;
  opacity?: number;
  width?: number;
  dash?: string;
}> = ({ x1, y1, x2, y2, color = MUTED, opacity = 1, width = 3, dash }) => {
  const angle = Math.atan2(y2 - y1, x2 - x1);
  const hl = 14;
  const hx1 = x2 - hl * Math.cos(angle - 0.42);
  const hy1 = y2 - hl * Math.sin(angle - 0.42);
  const hx2 = x2 - hl * Math.cos(angle + 0.42);
  const hy2 = y2 - hl * Math.sin(angle + 0.42);
  return (
    <svg
      style={{
        position: "absolute",
        left: 0,
        top: 0,
        width: 1920,
        height: 1080,
        opacity,
        pointerEvents: "none",
      }}
    >
      <line x1={x1} y1={y1} x2={x2} y2={y2} stroke={color} strokeWidth={width} strokeDasharray={dash} />
      <polygon points={`${x2},${y2} ${hx1},${hy1} ${hx2},${hy2}`} fill={color} />
    </svg>
  );
};

/** 折线箭头：沿给定点序列绘制，箭头落在最后一段末端 */
const ElbowArrow: React.FC<{
  points: Array<[number, number]>;
  color?: string;
  opacity?: number;
  width?: number;
  dash?: string;
}> = ({ points, color = MUTED, opacity = 1, width = 3, dash }) => {
  const [x2, y2] = points[points.length - 1];
  const [x1, y1] = points[points.length - 2];
  const angle = Math.atan2(y2 - y1, x2 - x1);
  const hl = 14;
  const hx1 = x2 - hl * Math.cos(angle - 0.42);
  const hy1 = y2 - hl * Math.sin(angle - 0.42);
  const hx2 = x2 - hl * Math.cos(angle + 0.42);
  const hy2 = y2 - hl * Math.sin(angle + 0.42);
  return (
    <svg
      style={{
        position: "absolute",
        left: 0,
        top: 0,
        width: 1920,
        height: 1080,
        opacity,
        pointerEvents: "none",
      }}
    >
      <polyline
        points={points.map((p) => p.join(",")).join(" ")}
        fill="none"
        stroke={color}
        strokeWidth={width}
        strokeDasharray={dash}
      />
      <polygon points={`${x2},${y2} ${hx1},${hy1} ${hx2},${hy2}`} fill={color} />
    </svg>
  );
};

/** 药丸徽标 */
const Badge: React.FC<{
  text: string;
  color: string;
  x: number;
  y: number;
  w?: number;
  opacity?: number;
  scale?: number;
}> = ({ text, color, x, y, w, opacity = 1, scale = 1 }) => (
  <div
    style={{
      position: "absolute",
      left: x,
      top: y,
      width: w,
      padding: "10px 20px",
      borderRadius: 999,
      background: alpha(color, 0.16),
      border: `2px solid ${color}`,
      color,
      fontSize: 22,
      fontWeight: 600,
      textAlign: "center",
      opacity,
      transform: `scale(${scale})`,
      transformOrigin: "center",
      whiteSpace: "nowrap",
    }}
  >
    {text}
  </div>
);

// ------------------------------------------------- 代码高亮小工具 ----
const KW: React.FC<{ children: React.ReactNode }> = ({ children }) => (
  <span style={{ color: THEME.mauve }}>{children}</span>
);
const NUM: React.FC<{ children: React.ReactNode }> = ({ children }) => (
  <span style={{ color: THEME.peach }}>{children}</span>
);
const VAR: React.FC<{ children: React.ReactNode }> = ({ children }) => (
  <span style={{ color: THEME.sky }}>{children}</span>
);
const PUN: React.FC<{ children: React.ReactNode }> = ({ children }) => (
  <span style={{ color: MUTED }}>{children}</span>
);
const CMT: React.FC<{ children: React.ReactNode }> = ({ children }) => (
  <span style={{ color: MUTED, fontStyle: "italic" }}>{children}</span>
);
/** 高亮代码块容器：固定行高、禁止折行 */
const CodeBlock: React.FC<{ fontSize?: number; children: React.ReactNode }> = ({
  fontSize = 20,
  children,
}) => (
  <div style={{ fontFamily: MONO, fontSize, lineHeight: 1.75, whiteSpace: "pre" }}>
    {children}
  </div>
);

// ---------------------------------------------------------------- ① 请求与 tokenize ----
const PhaseRequest: React.FC = () => {
  const f = useCurrentFrame();
  const o = phaseO(f, T.p1, T.p2);
  const cardS = 0.9 + 0.1 * popIn(f, T.p1);
  return (
    <>
      <Card x={560} y={190} w={800} h={124} color={THEME.border} opacity={o} scale={cardS}>
        <div style={{ display: "flex", alignItems: "center", gap: 20 }}>
          <div style={{ fontSize: 40 }}>📥</div>
          <div>
            <div style={{ fontSize: 30, color: FG, fontWeight: 700 }}>用户请求 R</div>
            <div style={{ fontSize: 24, color: MUTED, marginTop: 4 }}>「我喜欢机器」—— 一个待 prefill 的 prompt</div>
          </div>
        </div>
      </Card>
      <Arrow x1={960} y1={322} x2={960} y2={408} color={MUTED} opacity={o * fade(f, T.p1 + 20)} />
      <div
        style={{
          position: "absolute",
          left: 760,
          top: 418,
          width: 400,
          height: 64,
          borderRadius: 12,
          background: alpha(THEME.surface, 0.9),
          border: `2px solid ${THEME.border}`,
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          fontSize: 26,
          color: FG,
          opacity: o * fade(f, T.p1Tok),
        }}
      >
        Tokenizer 切分
      </div>
      <Arrow x1={960} y1={492} x2={960} y2={560} color={MUTED} opacity={o * fade(f, T.p1Tok)} />
      {TOKENS.map((tk, i) => (
        <TokenChip
          key={i}
          ch={tk.ch}
          id={tk.id}
          x={612 + i * 144}
          y={576}
          opacity={o}
          scale={popIn(f, T.p1Tok + 10 + i * 8)}
        />
      ))}
    </>
  );
};

// ------------------------------------------------- ② KV 池编号空间 + 账本 ----
/** 池条带：三段窗口示意编号空间 */
const PoolStrip: React.FC = () => {
  const f = useCurrentFrame();
  const o = fade(f, T.p2);
  const pitch = 78;
  const segA = ["哨", "1", "2", "3", "4", "5"];
  const segB = ["4094", "4095", "4096", "4097", "4098", "4099", "4100"];
  const segC = ["70521", "70522", "70523", "70524", "70525", "70526"];
  const allocAt = (s: string) => {
    const idx = SLOTS.indexOf(s);
    return idx >= 0 ? T.p3 + 12 + idx * 7 : -1;
  };
  const cell = (v: string, x: number) => {
    const at = allocAt(v);
    const isSent = v === "哨";
    const isAlloc = at >= 0;
    const color = isSent ? C_SENT : isAlloc ? C_SLOT : C_FREE;
    return (
      <Cell
        key={v + x}
        v={isSent ? "0" : v}
        x={x}
        y={916}
        w={72}
        color={color}
        opacity={o}
        scale={isAlloc ? popIn(f, at) : 1}
        bgAlpha={isSent ? 0.25 : isAlloc ? 0.3 : 0.14}
        fontSize={18}
      />
    );
  };
  let x = 120;
  const cells: React.ReactNode[] = [];
  segA.forEach((v) => {
    cells.push(cell(v, x));
    x += pitch;
  });
  cells.push(
    <div key="e1" style={{ position: "absolute", left: x, top: 916, width: 50, textAlign: "center", color: MUTED, fontSize: 30, opacity: o, lineHeight: "52px" }}>
      ⋯
    </div>
  );
  x += 50;
  segB.forEach((v) => {
    cells.push(cell(v, x));
    x += pitch;
  });
  cells.push(
    <div key="e2" style={{ position: "absolute", left: x, top: 916, width: 50, textAlign: "center", color: MUTED, fontSize: 30, opacity: o, lineHeight: "52px" }}>
      ⋯
    </div>
  );
  x += 50;
  segC.forEach((v) => {
    cells.push(cell(v, x));
    x += pitch;
  });
  return (
    <>
      <div style={{ position: "absolute", left: 120, top: 876, fontSize: 22, color: MUTED, opacity: o }}>
        KV 池编号空间 [1, 131072]（启动时按显存预算定死；灰=空闲，蓝=已分配，红=0 号哨兵永不分配）
      </div>
      {cells}
    </>
  );
};

/** free_pages 账本卡片：alloc 前后两个状态交叉淡化 */
const FreeListCard: React.FC = () => {
  const f = useCurrentFrame();
  const o = phaseO(f, T.p2, T.p4);
  const head = 0.9 + 0.1 * popIn(f, T.p2 + 10);
  const pre = ["70523", "70524", "4096", "4097", "4098"];
  return (
    <>
      <Card x={420} y={240} w={1080} h={168} title="free_pages —— 全局唯一的空闲账本（一个 int64 张量）" opacity={o * fade(f, T.p2 + 6)} scale={head}>
        <div style={{ display: "flex", alignItems: "center", gap: 12, marginTop: 4 }}>
          <span style={{ fontFamily: MONO, fontSize: 30, color: MUTED }}>[</span>
          {pre.map((v, i) => (
            <Cell key={v} v={v} w={76} color={C_SLOT} bgAlpha={0.3} fontSize={22} inline
              opacity={1 - range(f, T.p3 + 10 + i * 5, T.p3 + 26 + i * 5)} />
          ))}
          {FREE_TAIL.map((v, i) => (
            <Cell key={v + i} v={v} w={76} color={C_FREE} fontSize={22} inline opacity={1 - range(f, T.p3 + 10, T.p3 + 24)} />
          ))}
          <span style={{ fontFamily: MONO, fontSize: 30, color: MUTED }}>]</span>
        </div>
      </Card>
      <Card x={420} y={240} w={1080} h={168} title="free_pages —— alloc 后（头部被切走）" opacity={o * range(f, T.p3 + 22, T.p3 + 38)}>
        <div style={{ display: "flex", alignItems: "center", gap: 12, marginTop: 4 }}>
          <span style={{ fontFamily: MONO, fontSize: 30, color: MUTED }}>[</span>
          {FREE_TAIL.map((v, i) => (
            <Cell key={v + i} v={v} w={76} color={C_FREE} fontSize={22} inline scale={popIn(f, T.p3 + 26 + i * 4)} />
          ))}
          <span style={{ fontFamily: MONO, fontSize: 30, color: MUTED }}>]</span>
        </div>
      </Card>
      <div style={{ position: "absolute", left: 420, top: 430, width: 1080, textAlign: "center", fontSize: 22, color: MUTED, opacity: o * fade(f, T.p2 + 20) * (1 - fade(f, T.p3, 12)) }}>
        0 号哨兵不进 free list；分配顺序 = free list 顺序，与 token 内容毫无关系
      </div>
    </>
  );
};

// ------------------------------------------------- ③ alloc(5) 头部切片 ----
const PhaseAlloc: React.FC = () => {
  const f = useCurrentFrame();
  const o = phaseO(f, T.p3, T.p4);
  // alloc 与 free_pages 居中对齐；out_cache_loc 在 alloc 右侧、中心同水平线
  const cy = 496; // alloc 徽标与 out_cache_loc 卡片的共同中心线
  return (
    <>
      <Badge text="alloc(5)" color={C_SLOT} x={888} y={472} opacity={o * fade(f, T.p3)} scale={popIn(f, T.p3)} />
      {/* free_pages 左侧（头部切片处）折线 → alloc 左侧 */}
      <ElbowArrow
        points={[
          [700, 408],
          [700, cy],
          [878, cy],
        ]}
        color={C_SLOT}
        opacity={o * fade(f, T.p3 + 8)}
        dash="10 8"
      />
      {/* alloc 右侧 → out_cache_loc 左侧 */}
      <Arrow x1={1042} y1={cy} x2={1072} y2={cy} color={C_SLOT} opacity={o * fade(f, T.p3Out)} />
      <Card x={1080} y={cy - 70} w={600} h={140} title="out_cache_loc —— 本 batch 的槽号扁平表" color={C_SLOT} opacity={o * fade(f, T.p3Out)} scale={popIn(f, T.p3Out)}>
        <div style={{ display: "flex", gap: 10, marginTop: 0 }}>
          {SLOTS.map((v, i) => (
            <Cell key={v} v={v} w={82} color={C_SLOT} bgAlpha={0.3} fontSize={22} inline scale={popIn(f, T.p3Out + 8 + i * 6)} />
          ))}
        </div>
      </Card>
      <div style={{ position: "absolute", left: 420, top: 620, width: 1080, textAlign: "center", fontSize: 22, color: MUTED, opacity: o * fade(f, T.p3Out + 16) }}>
        实现 = free_pages[:5] 头部切片，O(1)；失败则先 evict 再试
      </div>
    </>
  );
};

// ------------------------------------------------- ④ 下标 j 配对 ----
const PhasePairing: React.FC = () => {
  const f = useCurrentFrame();
  const o = phaseO(f, T.p4, T.p5);
  const x0 = 552;
  const pitch = 168;
  return (
    <>
      {TOKENS.map((tk, i) => {
        const x = x0 + i * pitch;
        const at = T.p4 + 8 + i * 6;
        return (
          <React.Fragment key={i}>
            <TokenChip ch={tk.ch} id={tk.id} x={x} y={250} w={140} opacity={o} scale={popIn(f, at)} />
            <div style={{ position: "absolute", left: x + 45, top: 452, fontFamily: MONO, fontSize: 24, color: MUTED, opacity: o }}>j={i}</div>
            <Arrow x1={x + 70} y1={364} x2={x + 70} y2={548} color={C_SLOT} opacity={o * fade(f, at + 6)} width={2.5} />
            <Cell v={SLOTS[i]} x={x} y={560} w={140} h={64} color={C_SLOT} bgAlpha={0.3} fontSize={24} opacity={o} scale={popIn(f, at + 10)} />
          </React.Fragment>
        );
      })}
      <div style={{ position: "absolute", left: 552, top: 680, width: 840, textAlign: "center", fontSize: 24, color: FG, opacity: o * fade(f, T.p4 + 40) }}>
        配对 = <span style={{ color: C_SLOT, fontWeight: 700 }}>同一个下标 j</span>：第 j 个 token ↔ 第 j 个槽号，纯顺序
      </div>
      <div style={{ position: "absolute", left: 552, top: 720, width: 840, textAlign: "center", fontSize: 22, color: MUTED, opacity: o * fade(f, T.p4 + 50) }}>
        token 的值只参与 KV 计算，不参与它的存放地址
      </div>
    </>
  );
};

// ------------------------------------------------- ⑤ req_to_token 记账 ----
const PhaseTable: React.FC = () => {
  const f = useCurrentFrame();
  const o = phaseO(f, T.p5, T.p6);
  const x0 = 500;
  const pitch = 92;
  const rowY = [318, 402, 486, 570];
  const row = (i: number) => rowY[i];
  const cols = ["0", "1", "2", "3", "4", "5", "6", "7"];
  return (
    <>
      <div style={{ position: "absolute", left: 500, top: 250, fontSize: 24, color: MUTED, opacity: o }}>
        req_to_token 表 [num_reqs+1, row_width] · int32 —— 每行的第 j 列 = 第 j 个 token 的槽号
      </div>
      {cols.map((c, i) => (
        <div key={c} style={{ position: "absolute", left: x0 + i * pitch + 18, top: 284, fontFamily: MONO, fontSize: 20, color: MUTED, opacity: o }}>
          pos {c}
        </div>
      ))}
      {/* 行0：padding 行 */}
      {cols.map((_, i) => (
        <Cell key={`r0${i}`} v="0" x={x0 + i * pitch} y={row(0)} w={84} h={50} color={C_SENT} bgAlpha={0.1} fontSize={19} opacity={o * 0.75} />
      ))}
      <div style={{ position: "absolute", left: 300, top: row(0) + 12, fontSize: 20, color: C_SENT, opacity: o * 0.8 }}>行0 = padding</div>
      {/* 行1/2：其他请求（已结束，灰色示意） */}
      {["51201", "51202", "51203"].map((v, i) => (
        <Cell key={`r1${i}`} v={v} x={x0 + i * pitch} y={row(1)} w={84} h={50} color={C_FREE} fontSize={19} opacity={o * 0.6} />
      ))}
      <Cell v="⋯" x={x0 + 3 * pitch} y={row(1)} w={84} h={50} color={C_FREE} fontSize={19} opacity={o * 0.6} />
      <div style={{ position: "absolute", left: 300, top: row(1) + 12, fontSize: 20, color: MUTED, opacity: o * 0.7 }}>行1 = 请求Q</div>
      {["41800", "41801", "41802"].map((v, i) => (
        <Cell key={`r2${i}`} v={v} x={x0 + i * pitch} y={row(2)} w={84} h={50} color={C_FREE} fontSize={19} opacity={o * 0.6} />
      ))}
      <Cell v="⋯" x={x0 + 3 * pitch} y={row(2)} w={84} h={50} color={C_FREE} fontSize={19} opacity={o * 0.6} />
      <div style={{ position: "absolute", left: 300, top: row(2) + 12, fontSize: 20, color: MUTED, opacity: o * 0.7 }}>行2 = 请求S</div>
      {/* 行3：请求 R —— 逐格写入 */}
      {SLOTS.map((v, i) => (
        <Cell key={`r3${i}`} v={v} x={x0 + i * pitch} y={row(3)} w={84} h={50} color={C_SLOT} bgAlpha={0.3} fontSize={19}
          opacity={o} scale={popIn(f, T.p5Cell + i * 9)} />
      ))}
      {cols.slice(5).map((_, i) => (
        <Cell key={`r3e${i}`} v="…" x={x0 + (5 + i) * pitch} y={row(3)} w={84} h={50} color={C_SLOT} bgAlpha={0.08} fontSize={19} opacity={o} />
      ))}
      <div style={{ position: "absolute", left: 300, top: row(3) + 12, fontSize: 20, color: C_TOKEN, opacity: o, fontWeight: 700 }}>行3 = 请求R</div>
      {/* 右侧：切分伪码（高亮） */}
      <Card x={1360} y={350} w={440} h={330} title="扁平表切分（allocation.py）" opacity={o * fade(f, T.p5Cell + 40)}>
        <CodeBlock fontSize={19}>
          <div><CMT># 扁平表按请求切分，写入各自映射行</CMT></div>
          <div><VAR>pt</VAR> <PUN>=</PUN> <NUM>0</NUM></div>
          <div><KW>for</KW> <VAR>req</VAR> <KW>in</KW> <VAR>batch</VAR><PUN>:</PUN></div>
          <div><PUN>{""}  </PUN><VAR>row</VAR><PUN>[</PUN><VAR>pl</VAR><PUN>:</PUN><VAR>seq</VAR><PUN>]</PUN> <PUN>=</PUN> <VAR>out</VAR><PUN>[</PUN><VAR>pt</VAR><PUN>:</PUN><VAR>pt</VAR><PUN>+</PUN><VAR>el</VAR><PUN>]</PUN></div>
          <div><PUN>{""}  </PUN><VAR>pt</VAR> <PUN>+=</PUN> <VAR>el</VAR></div>
        </CodeBlock>
      </Card>
    </>
  );
};

// ------------------------------------------------- ⑥ 跨层写入：先算，再逐层选中 ----
const PhaseLayers: React.FC = () => {
  const f = useCurrentFrame();
  const o = phaseO(f, T.p6, T.p7);
  const pageCell = (v: string, x: number, y: number, sel: boolean, at: number, dim = 1) => (
    <Cell key={v + x + y} v={v} x={x} y={y} w={140} h={44} color={sel ? C_KV : C_FREE}
      bgAlpha={sel ? 0.35 : 0.14} fontSize={19} opacity={dim} scale={sel ? popIn(f, at) : 1} />
  );
  const selRows = [
    { label: "kv_buffer[0]", tag: "← 正在计算", y: 560 },
    { label: "kv_buffer[1]", tag: "", y: 620 },
    { label: "⋯", tag: "", y: 680 },
    { label: "kv_buffer[58]", tag: "", y: 740 },
    { label: "kv_buffer[59]", tag: "", y: 800 },
  ];
  return (
    <>
      {/* 上：层 0 完整计算 */}
      <Card x={180} y={230} w={320} h={150} color={C_SLOT} opacity={o * fade(f, T.p6)} scale={popIn(f, T.p6)}>
        <div style={{ fontFamily: MONO, fontSize: 44, color: C_SLOT, fontWeight: 700, textAlign: "center", marginTop: 10 }}>70523</div>
        <div style={{ fontSize: 19, color: MUTED, textAlign: "center", marginTop: 6 }}>全局槽位号</div>
      </Card>
      <Arrow x1={508} y1={305} x2={556} y2={305} color={MUTED} opacity={o * fade(f, T.p6 + 10)} />
      <Card x={560} y={210} w={580} h={280} title="层 0 代入算式（page_size = 64）" opacity={o * fade(f, T.p6 + 16)} scale={popIn(f, T.p6 + 16)}>
        <CodeBlock fontSize={21}>
          <div><VAR>page{"   "}</VAR><PUN>=</PUN> <NUM>70523</NUM> <PUN>//</PUN> <NUM>64</NUM> <PUN>=</PUN> <KW>1101</KW></div>
          <div><VAR>offset{" "}</VAR><PUN>=</PUN> <NUM>70523</NUM> <PUN>%</PUN>  <NUM>64</NUM> <PUN>=</PUN> <KW>59</KW></div>
        </CodeBlock>
        <div style={{ fontSize: 22, color: FG, marginTop: 20, opacity: fade(f, T.p6 + 55) }}>
          → <span style={{ fontFamily: MONO, color: C_KV }}>kv_buffer[0]</span> 第 <span style={{ fontFamily: MONO, color: C_KV }}>1101</span> 页 · 页内第 <span style={{ fontFamily: MONO, color: C_KV }}>59</span> 个 token · <span style={{ color: C_KV, fontWeight: 700 }}>584 B</span>
        </div>
        <div style={{ fontSize: 19, color: MUTED, marginTop: 12, opacity: fade(f, T.p6 + 70) }}>
          「哪一块」由 forward 的 layer_id 给出；slot 只算块内坐标
        </div>
      </Card>
      <div style={{ position: "absolute", left: 1160, top: 250, width: 640, fontSize: 22, color: MUTED, opacity: o * fade(f, T.p6 + 80), lineHeight: 1.6 }}>
        其余 59 层同一算式，直接得到同样的 (1101, 59) —— 不一一计算
      </div>

      {/* 下：逐层选中第 1101 页 */}
      <div style={{ position: "absolute", left: 0, top: 512, width: "100%", textAlign: "center", fontSize: 24, color: FG, fontWeight: 700, opacity: o * fade(f, T.p6 + 90) }}>
        选中：每层 kernel 在自己的 buffer 里，选出第 <span style={{ color: C_KV }}>1101</span> 页、页内第 <span style={{ color: C_KV }}>59</span> 个 token
      </div>
      {selRows.map((r, i) => (
        <React.Fragment key={i}>
          <div style={{ position: "absolute", left: 300, top: r.y + 10, width: 180, textAlign: "right", fontFamily: MONO, fontSize: 20, color: r.label === "⋯" ? MUTED : FG, opacity: o * fade(f, T.p6 + 95) }}>
            {r.label}
          </div>
          {pageCell("1100", 510, r.y, false, 0, o * fade(f, T.p6 + 95))}
          {pageCell("1101 · 59", 658, r.y, true, T.p6 + 105, o * fade(f, T.p6 + 95))}
          {pageCell("1102", 806, r.y, false, 0, o * fade(f, T.p6 + 95))}
          <div style={{ position: "absolute", left: 970, top: r.y + 10, fontFamily: MONO, fontSize: 20, color: C_KV, opacity: o * fade(f, T.p6 + 100) }}>
            → 584 B
          </div>
          {r.tag ? (
            <div style={{ position: "absolute", left: 1090, top: r.y + 10, fontSize: 19, color: MUTED, opacity: o * fade(f, T.p6 + 100) }}>
              {r.tag}
            </div>
          ) : null}
        </React.Fragment>
      ))}
    </>
  );
};

// ------------------------------------------------- ⑦ radix 树接管所有权 ----
const PhaseTree: React.FC = () => {
  const f = useCurrentFrame();
  const o = phaseO(f, T.p7, T.p8);
  const copyO = fade(f, T.p7Copy);
  return (
    <>
      {/* 左：请求行（小） */}
      <div style={{ position: "absolute", left: 150, top: 386, fontSize: 20, color: MUTED, opacity: o * fade(f, T.p7) }}>req_to_token 行3</div>
      {SLOTS.map((v, i) => (
        <Cell key={v} v={v} x={150 + i * 96} y={420} w={86} h={50} color={C_SLOT} bgAlpha={0.3} fontSize={18} opacity={o} />
      ))}
      <Arrow x1={680} y1={445} x2={760} y2={445} color={C_TREE} opacity={o * copyO} dash="8 6" />
      <div style={{ position: "absolute", left: 640, top: 400, fontSize: 20, color: C_TREE, opacity: o * copyO }}>复制一份</div>
      {/* 右：树节点 */}
      <Card x={780} y={270} w={740} h={290} color={C_TREE} title="radix 树节点" opacity={o * fade(f, T.p7)} scale={popIn(f, T.p7)}>
        <div style={{ fontSize: 26, color: FG, marginTop: 2 }}>
          key：<span style={{ fontWeight: 700 }}>「 我 喜 欢 机 器 」</span>
          <span style={{ color: MUTED, fontSize: 22 }}>（5 个 token 的前缀段）</span>
        </div>
        <div style={{ fontSize: 26, color: FG, marginTop: 18 }}>
          value = <span style={{ fontFamily: MONO, color: C_TREE }}>int64 副本</span>：
        </div>
        <div style={{ display: "flex", gap: 10, marginTop: 12 }}>
          {SLOTS.map((v, i) => (
            <Cell key={v} v={v} w={82} color={C_TREE} bgAlpha={0.22} fontSize={21} inline scale={popIn(f, T.p7Copy + 10 + i * 7)} />
          ))}
        </div>
      </Card>
      {/* 所有权徽标 */}
      <Badge text="free_pages：5 个号已扣除" color={C_SLOT} x={310} y={620} opacity={o * fade(f, T.p7 + 30)} scale={popIn(f, T.p7 + 30)} />
      <Badge text="lock_ref = 1（请求 R 持有）" color={C_LOCK} x={660} y={620} opacity={o * fade(f, T.p7 + 44)} scale={popIn(f, T.p7 + 44)} />
      <Badge text="evictable_size + 5（可共享可驱逐）" color={C_TREE} x={1040} y={620} opacity={o * fade(f, T.p7 + 58)} scale={popIn(f, T.p7 + 58)} />
    </>
  );
};

// ------------------------------------------------- ⑧ decode 续号 ----
const PhaseDecode: React.FC = () => {
  const f = useCurrentFrame();
  const o = phaseO(f, T.p8, T.p9, 16);
  return (
    <>
      <div style={{ position: "absolute", left: 500, top: 240, fontSize: 24, color: MUTED, opacity: o * fade(f, T.p8) }}>
        decode 每一步 alloc(1) 续一个新号：
      </div>
      {SLOTS.map((v, i) => (
        <Cell key={v} v={v} x={500 + i * 92} y={286} w={84} h={50} color={C_SLOT} bgAlpha={0.3} fontSize={19} opacity={o} />
      ))}
      <Cell v="4099" x={500 + 5 * 92} y={286} w={84} h={50} color={C_SLOT} bgAlpha={0.3} fontSize={19} opacity={o} scale={popIn(f, T.p8 + 24)} />
      <div style={{ position: "absolute", left: 500 + 5 * 92 + 92, top: 286, fontSize: 22, color: MUTED, opacity: o * fade(f, T.p8 + 20), lineHeight: "50px" }}>
        ← col 5 追加写入
      </div>
    </>
  );
};

// ------------------------------------------------- ⑨ 槽位生命周期 ----
const PhaseLifecycle: React.FC = () => {
  const f = useCurrentFrame();
  const o = phaseO(f, T.p9, T.pSum, 20);
  const states = [
    { x: 140, title: "空闲", sub: "在 free_pages 账本里", tcolor: MUTED, bcolor: THEME.border, at: T.p9 + 8 },
    { x: 560, title: "在途", sub: "已发号，等 kernel 写 KV", tcolor: C_SLOT, bcolor: C_SLOT, at: T.p9 + 40 },
    { x: 980, title: "树持有", sub: "可共享 · 可驱逐", tcolor: C_TREE, bcolor: C_TREE, at: T.p9 + 70 },
    { x: 1400, title: "锁定", sub: "lock_ref > 0，不可驱逐", tcolor: C_LOCK, bcolor: C_LOCK, at: T.p9 + 100 },
  ];
  const arrowLabel = (x: number, w: number, text: string, at: number) => (
    <div style={{ position: "absolute", left: x, top: 480, width: w, textAlign: "center", fontFamily: MONO, fontSize: 20, color: MUTED, opacity: o * fade(f, at) }}>
      {text}
    </div>
  );
  return (
    <>
      <div style={{ position: "absolute", left: 0, top: 300, width: "100%", textAlign: "center", fontSize: 28, color: FG, fontWeight: 700, opacity: o * fade(f, T.p9) }}>
        槽位生命周期 —— 一个槽号的状态机
      </div>
      {states.map((s, i) => (
        <Card key={i} x={s.x} y={450} w={240} h={130} color={s.bcolor} opacity={o} scale={popIn(f, s.at)}>
          <div style={{ fontSize: 30, fontWeight: 700, color: s.tcolor, textAlign: "center", marginTop: 8 }}>{s.title}</div>
          <div style={{ fontSize: 19, color: MUTED, textAlign: "center", marginTop: 10 }}>{s.sub}</div>
        </Card>
      ))}
      {/* 正向转移：alloc → insert → lock */}
      <Arrow x1={385} y1={515} x2={552} y2={515} color={C_SLOT} opacity={o * fade(f, T.p9 + 44)} />
      {arrowLabel(400, 140, "alloc", T.p9 + 44)}
      <Arrow x1={805} y1={515} x2={972} y2={515} color={C_TREE} opacity={o * fade(f, T.p9 + 74)} />
      {arrowLabel(800, 180, "radix insert", T.p9 + 74)}
      <Arrow x1={1225} y1={515} x2={1392} y2={515} color={C_LOCK} opacity={o * fade(f, T.p9 + 104)} />
      {arrowLabel(1218, 185, "inc_lock_ref", T.p9 + 104)}
      {/* 回边：解锁（锁定 → 树持有） */}
      <ElbowArrow
        points={[
          [1520, 448],
          [1520, 385],
          [1100, 385],
          [1100, 446],
        ]}
        color={C_LOCK}
        opacity={o * fade(f, T.p9 + 140)}
        width={2.5}
        dash="8 6"
      />
      <div style={{ position: "absolute", left: 1195, top: 348, width: 240, textAlign: "center", fontSize: 19, color: C_LOCK, opacity: o * fade(f, T.p9 + 140) }}>
        dec_lock_ref（请求结束）
      </div>
      {/* 回边：驱逐归还（树持有 → 空闲） */}
      <ElbowArrow
        points={[
          [1100, 582],
          [1100, 700],
          [260, 700],
          [260, 584],
        ]}
        color={C_TREE}
        opacity={o * fade(f, T.p9 + 170)}
        width={2.5}
        dash="8 6"
      />
      <div style={{ position: "absolute", left: 420, top: 710, width: 520, textAlign: "center", fontSize: 19, color: C_TREE, opacity: o * fade(f, T.p9 + 170) }}>
        evict → free_segment 归还账本
      </div>
    </>
  );
};

// ------------------------------------------------- 总结 ----
const PhaseSummary: React.FC = () => {
  const f = useCurrentFrame();
  const o = phaseO(f, T.pSum, T.end, 20);
  const line = (i: number) => fade(f, T.pSum + 10 + i * 16);
  const li: Array<[string, React.ReactNode]> = [
    ["1", <><span style={{ color: C_SLOT, fontWeight: 700 }}>alloc</span> = free_pages 头部切片，按输入顺序发号，O(1)</>],
    ["2", <>token 与槽号按<span style={{ color: C_SLOT, fontWeight: 700 }}>同一个下标 j</span>顺序配对，与 token 内容无关</>],
    ["3", <>同一槽号<span style={{ color: C_KV, fontWeight: 700 }}>跨所有层通用</span>，每层各挖 584 B</>],
    ["4", <>req_to_token 行 = 请求私有的「位置 → 槽号」<span style={{ color: C_TOKEN, fontWeight: 700 }}>页表</span></>],
    ["5", <>树节点持有 ids 副本 = <span style={{ color: C_TREE, fontWeight: 700 }}>所有权账本</span>；evict 时 free_segment 归还</>],
  ];
  return (
    <>
      <Card x={430} y={330} w={1060} h={430} title="一图总结：KV 池 = 预分配显存 + 所有权账本" opacity={o} scale={0.94 + 0.06 * popIn(f, T.pSum)}>
        <div style={{ display: "flex", flexDirection: "column", gap: 18, marginTop: 6 }}>
          {li.map(([n, text], i) => (
            <div key={n} style={{ display: "flex", gap: 16, alignItems: "baseline", opacity: line(i) }}>
              <span style={{ fontFamily: MONO, fontSize: 24, color: MUTED }}>{n}.</span>
              <span style={{ fontSize: 27, color: FG }}>{text}</span>
            </div>
          ))}
        </div>
      </Card>
    </>
  );
};

// ---------------------------------------------------------------- 主场景 ----
export const SGLangSlotAllocScene: React.FC = () => {
  const f = useCurrentFrame();
  const titleO = 1 - fade(f, T.end - 30, 30);
  return (
    <AbsoluteFill>
      {/* 标题 */}
      <div style={{ position: "absolute", top: 36, left: 0, right: 0, textAlign: "center", opacity: titleO }}>
        <span style={{ fontSize: 44, fontWeight: 700, color: FG }}>SGLang KV Cache：token → slot 分配全流程</span>
        <span style={{ fontSize: 24, color: MUTED, marginLeft: 24 }}>(page_size = 1)</span>
      </div>

      <PhaseRequest />
      <PoolStrip />
      <FreeListCard />
      <PhaseAlloc />
      <PhasePairing />
      <PhaseTable />
      <PhaseLayers />
      <PhaseTree />
      <PhaseDecode />
      <PhaseLifecycle />
      <PhaseSummary />

      {/* 字幕 */}
      <Caption from={T.p1} durationInFrames={T.p2 - T.p1} text={<>① 请求被 tokenizer 切成 5 个 token —— KV 缓存按 token 粒度记账</>} />
      <Caption from={T.p2} durationInFrames={T.p3 - T.p2} text={<>② 显存在启动时整块预分配；free_pages 是唯一的全局空闲账本，alloc 只改账本，不发 malloc</>} />
      <Caption from={T.p3} durationInFrames={T.p4 - T.p3} text={<>③ alloc(5)：从 free_pages 头部切下 5 个槽号 → out_cache_loc 扁平表</>} />
      <Caption from={T.p4} durationInFrames={T.p5 - T.p4} text={<>④ 多 token 对多槽 = 同一个下标 j 顺序配对；槽号与 token 内容无关</>} />
      <Caption from={T.p5} durationInFrames={T.p6 - T.p5} text={<>⑤ 扁平表按 (offset, len) 切分，写进各请求 req_to_token 行 —— 它就是请求的页表</>} />
      <Caption from={T.p6} durationInFrames={T.p7 - T.p6} text={<>⑥ 槽号 70523 → 1101 页 · 偏移 59：层 0 完整算一遍，其余 59 层同一算式直接出结果，每层各挖 584 B</>} />
      <Caption from={T.p7} durationInFrames={T.p8 - T.p7} text={<>⑦ radix 树节点持有 ids 的 int64 副本 —— 所有权从此可被下一个请求整段借走</>} />
      <Caption from={T.p8} durationInFrames={T.p9 - T.p8} text={<>⑧ decode 每步 alloc(1) 续号 —— prefill 借整段，decode 逐步追加</>} />
      <Caption from={T.p9} durationInFrames={T.pSum - T.p9} text={<>⑨ 全生命周期：空闲 → 在途 → 树持有 → 锁定；evict 后 free_segment 归还，闭环回到账本</>} />
      <Caption from={T.pSum} durationInFrames={T.end - T.pSum} text={<>alloc 只转移所有权，从不搬运数据；释放发生在树把槽号还给账本的那一刻</>} />
    </AbsoluteFill>
  );
};
