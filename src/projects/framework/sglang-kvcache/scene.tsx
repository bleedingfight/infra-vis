import React from "react";
import { AbsoluteFill, interpolate, useCurrentFrame } from "remotion";
import { THEME, alpha } from "../../../lib/theme";
import { range, popIn, clamp01 } from "../../../lib/motion";

/**
 * SGLang KV Cache 管理全流程可视化（具体例子）
 *
 * 设定：page_size = 4，KV 池共 5 页（页0 保留给 padding）。
 *  请求A「我喜欢机器学习。」8 token → 分配页2、页4（块间离散）→ decode「！好」
 *  A 结束：10 token 页对齐 ⌊10/4⌋×4 = 8 入树（页2、页4），尾巴「！好」释放页3
 *  请求B「我喜欢机想学数学」→ 命中前缀 4 token → 锁页2 复用，只新分配页3
 *  请求C 到达时 free 不足 → 驱逐未加锁的 LRU 叶（页4），页2 因锁存活
 */

// ---------------------------------------------------------------- 配色 ----
const FG = THEME.fg;
const MUTED = THEME.muted;
const C_A = THEME.blue; // 请求A
const C_B = THEME.mauve; // 请求B
const C_C = THEME.peach; // 请求C
const C_SHARED = THEME.shared; // 共享前缀 / 命中
const C_TREE = THEME.green; // 树持有（可共享缓存）
const C_LOCK = THEME.yellow; // 引用锁
const C_EVICT = THEME.red; // 驱逐
const C_FREE = THEME.expertOff; // 空闲
const MONO = THEME.fontFamilyMono;

// ---------------------------------------------------------------- 时间轴（30fps）----
const T = {
  introEnd: 75,
  layoutEnd: 165,
  // A：到达 / 匹配 / 分配 / 写KV / 写映射
  aArrive: 170,
  aMatch: 200,
  aAlloc: 235,
  aWriteKV: 275,
  aWriteMap: 345,
  // decode
  d1: 420,
  d1Page: 450,
  d2: 500,
  // A 结束入树
  aFin: 565,
  aAlign: 600,
  aIns1: 640,
  aIns2: 690,
  aFreeTail: 725,
  // B：复用
  bArrive: 765,
  bMatch: 800,
  bLock: 835,
  bAlloc: 870,
  bPrefill: 920,
  // C：驱逐
  cArrive: 995,
  cNeed: 1025,
  cScan: 1065,
  cEvict: 1105,
  cFree: 1135,
  cAlloc: 1165,
  cWrite: 1185,
  // 收尾
  bFin: 1245,
  bBranch: 1285,
  summary: 1340,
  end: 1405,
} as const;

const fade = (frame: number, at: number, dur = 14) => range(frame, at, at + dur);

// ---------------------------------------------------------------- 小部件 ----

/** token 字符块 */
const Chip: React.FC<{
  ch: string;
  x: number;
  y: number;
  color: string;
  opacity?: number;
  scale?: number;
  w?: number;
  strike?: boolean;
}> = ({ ch, x, y, color, opacity = 1, scale = 1, w = 44, strike = false }) => (
  <div
    style={{
      position: "absolute",
      left: x,
      top: y,
      width: w,
      height: 48,
      borderRadius: 8,
      background: alpha(color, 0.16),
      border: `2px solid ${color}`,
      display: "flex",
      alignItems: "center",
      justifyContent: "center",
      fontSize: 24,
      color: FG,
      opacity,
      transform: `scale(${scale})`,
      textDecoration: strike ? "line-through" : "none",
    }}
  >
    {ch}
  </div>
);

/** 分区面板 */
const Panel: React.FC<{
  x: number;
  y: number;
  w: number;
  h: number;
  title: string;
  sub?: string;
  opacity?: number;
  children?: React.ReactNode;
}> = ({ x, y, w, h, title, sub, opacity = 1, children }) => (
  <div
    style={{
      position: "absolute",
      left: x,
      top: y,
      width: w,
      height: h,
      borderRadius: 14,
      background: alpha(THEME.mantle, 0.85),
      border: `1.5px solid ${THEME.border}`,
      opacity,
    }}
  >
    <div style={{ padding: "12px 18px 0 18px", display: "flex", alignItems: "baseline", gap: 12 }}>
      <span style={{ fontSize: 22, fontWeight: 700, color: FG }}>{title}</span>
      {sub ? <span style={{ fontSize: 15, color: MUTED }}>{sub}</span> : null}
    </div>
    {children}
  </div>
);

/** 底部解说条 */
const Caption: React.FC<{ text: string }> = ({ text }) => (
  <div
    style={{
      position: "absolute",
      left: 60,
      top: 1004,
      width: 1800,
      height: 56,
      borderRadius: 12,
      background: alpha(THEME.crust, 0.92),
      border: `1.5px solid ${THEME.border}`,
      display: "flex",
      alignItems: "center",
      justifyContent: "center",
      fontSize: 24,
      color: FG,
      padding: "0 24px",
    }}
  >
    {text}
  </div>
);

/** 树节点 */
const TreeNode: React.FC<{
  cx: number;
  cy: number;
  tokens: string[];
  pageTag: string;
  color: string;
  opacity?: number;
  glow?: boolean;
  locked?: boolean;
  shake?: boolean;
  frame: number;
}> = ({ cx, cy, tokens, pageTag, color, opacity = 1, glow = false, locked = false, shake = false, frame }) => {
  const dx = shake ? Math.sin(frame * 0.9) * 5 : 0;
  return (
    <div
      style={{
        position: "absolute",
        left: cx - 100 + dx,
        top: cy - 40,
        width: 200,
        height: 80,
        borderRadius: 12,
        background: alpha(color, 0.14),
        border: `2.5px solid ${color}`,
        boxShadow: glow ? `0 0 22px ${alpha(color, 0.75)}` : "none",
        opacity,
        display: "flex",
        flexDirection: "column",
        alignItems: "center",
        justifyContent: "center",
        gap: 5,
      }}
    >
      <div style={{ display: "flex", gap: 4 }}>
        {tokens.map((ch, i) => (
          <div
            key={i}
            style={{
              width: 34,
              height: 34,
              borderRadius: 6,
              background: alpha(color, 0.25),
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              fontSize: 20,
              color: FG,
            }}
          >
            {ch}
          </div>
        ))}
      </div>
      <div style={{ fontSize: 14, color: MUTED, fontFamily: MONO }}>{pageTag}</div>
      {locked ? (
        <div style={{ position: "absolute", right: -14, top: -18, fontSize: 26 }}>🔒</div>
      ) : null}
    </div>
  );
};

/** KV 池中的一个物理页 */
const PageCard: React.FC<{
  x: number;
  y: number;
  w: number;
  page: number;
  ownerLabel: string;
  ownerColor: string;
  tokens: (string | null)[]; // 4 个 slot 上已写入的 token
  tokenOpacities: number[];
  treeLinked?: boolean;
  locked?: boolean;
  evictFlash?: number; // 0..1 红闪强度
  dim?: number; // 0..1 变暗（刚被释放）
  opacity?: number; // 入场门控
}> = ({ x, y, w, page, ownerLabel, ownerColor, tokens, tokenOpacities, treeLinked = false, locked = false, evictFlash = 0, dim = 0, opacity = 1 }) => {
  const h = 112;
  return (
    <div
      style={{
        position: "absolute",
        left: x,
        top: y,
        width: w,
        height: h,
        borderRadius: 12,
        background: alpha(THEME.crust, 0.6),
        border: `2.5px solid ${ownerColor}`,
        boxShadow: treeLinked ? `0 0 18px ${alpha(C_TREE, 0.5)}` : "none",
        opacity: opacity * (1 - dim * 0.75),
      }}
    >
      <div style={{ padding: "8px 14px 0 14px", display: "flex", gap: 10, alignItems: "baseline" }}>
        <span style={{ fontSize: 17, fontWeight: 700, color: ownerColor, fontFamily: MONO }}>页 {page}</span>
        <span style={{ fontSize: 14, color: MUTED, fontFamily: MONO }}>slot {page * 4}–{page * 4 + 3}</span>
        <span style={{ fontSize: 14, color: ownerColor, marginLeft: "auto", fontWeight: 600 }}>{ownerLabel}</span>
        {locked ? <span style={{ fontSize: 18 }}>🔒</span> : null}
      </div>
      <div style={{ display: "flex", gap: 12, padding: "10px 14px" }}>
        {tokens.map((ch, i) => (
          <div
            key={i}
            style={{
              width: (w - 28 - 36) / 4,
              height: 52,
              borderRadius: 8,
              background: ch ? alpha(ownerColor, 0.22) : alpha(THEME.surface, 0.35),
              border: `1.5px dashed ${ch ? ownerColor : THEME.border}`,
              display: "flex",
              flexDirection: "column",
              alignItems: "center",
              justifyContent: "center",
              opacity: ch ? tokenOpacities[i] : 1,
            }}
          >
            <span style={{ fontSize: 10, color: MUTED, fontFamily: MONO }}>{page * 4 + i}</span>
            <span style={{ fontSize: 21, color: FG, lineHeight: 1.1 }}>{ch ?? ""}</span>
          </div>
        ))}
      </div>
      {evictFlash > 0 ? (
        <div
          style={{
            position: "absolute",
            inset: 0,
            borderRadius: 12,
            background: alpha(C_EVICT, 0.35 * evictFlash),
            border: `3px solid ${C_EVICT}`,
          }}
        />
      ) : null}
    </div>
  );
};

// ---------------------------------------------------------------- 主场景 ----
export const SGLangKVCacheScene: React.FC = () => {
  const frame = useCurrentFrame();

  // ---------- free_pages 状态 ----------
  const freePages: number[] =
    frame < T.aAlloc ? [1, 2, 3, 4]
    : frame < T.d1Page ? [1, 3]
    : frame < T.aFreeTail ? [1]
    : frame < T.bAlloc ? [1, 3]
    : frame < T.cFree ? [1]
    : frame < T.cAlloc ? [1, 4]
    : [];

  // ---------- 页状态 ----------
  type PageSt = {
    owner: string;
    label: string;
    color: string;
    tokens: (string | null)[];
    tokenAt: number; // token 写入动画起点
    treeLinked: boolean;
    locked: boolean;
    evictFlash: number;
    dim: number;
    opacity: number;
  };
  const pageState = (p: number): PageSt => {
    if (p === 0) {
      return { owner: "reserved", label: "保留(padding)", color: "#3a3f55", tokens: [null, null, null, null], tokenAt: 0, treeLinked: false, locked: false, evictFlash: 0, dim: 0, opacity: fade(frame, T.layoutEnd - 30) };
    }
    if (p === 1) {
      const isC = frame >= T.cAlloc;
      return {
        owner: isC ? "C" : "free",
        label: isC ? "请求C" : "free",
        color: isC ? C_C : C_FREE,
        tokens: isC ? ["今", "天", "天", "气"] : [null, null, null, null],
        tokenAt: T.cWrite,
        treeLinked: false, locked: false,
        evictFlash: 0,
        dim: 0,
        opacity: fade(frame, T.layoutEnd - 24),
      };
    }
    if (p === 2) {
      const isA = frame >= T.aAlloc;
      const linked = frame >= T.aIns1;
      const locked = frame >= T.bLock && frame < T.bBranch;
      return {
        owner: isA ? "A" : "free",
        label: !isA ? "free" : linked ? (locked ? "树·被B锁定" : "树·共享缓存") : "请求A",
        color: !isA ? C_FREE : linked ? C_TREE : C_A,
        tokens: isA ? ["我", "喜", "欢", "机"] : [null, null, null, null],
        tokenAt: T.aWriteKV,
        treeLinked: linked,
        locked,
        evictFlash: 0,
        dim: 0,
        opacity: fade(frame, T.layoutEnd - 18),
      };
    }
    if (p === 3) {
      // A decode 页 → 释放 → B suffix 页
      if (frame < T.aFreeTail) {
        const isA = frame >= T.d1Page;
        return {
          owner: isA ? "A" : "free",
          label: isA ? "请求A(decode)" : "free",
          color: isA ? C_A : C_FREE,
          tokens: isA ? ["！", frame >= T.d2 ? "好" : null, null, null] : [null, null, null, null],
          tokenAt: T.d1Page,
          treeLinked: false, locked: false, evictFlash: 0, dim: 0,
          opacity: fade(frame, T.layoutEnd - 12),
        };
      }
      if (frame < T.bAlloc) {
        return { owner: "free", label: "free(已释放)", color: C_FREE, tokens: [null, null, null, null], tokenAt: 0, treeLinked: false, locked: false, evictFlash: 0, dim: 0, opacity: fade(frame, T.layoutEnd - 12) };
      }
      const linked = frame >= T.bBranch;
      return {
        owner: "B",
        label: linked ? "树·共享缓存" : "请求B(suffix)",
        color: linked ? C_TREE : C_B,
        tokens: ["想", "学", "数", "学"],
        tokenAt: T.bPrefill,
        treeLinked: linked, locked: false, evictFlash: 0, dim: 0,
        opacity: fade(frame, T.layoutEnd - 12),
      };
    }
    // p === 4
    const isA = frame >= T.aAlloc;
    const linked = frame >= T.aIns2 && frame < T.cFree;
    const evicting = frame >= T.cEvict && frame < T.cFree;
    const freed = frame >= T.cFree && frame < T.cAlloc;
    const isC = frame >= T.cAlloc;
    return {
      owner: isC ? "C" : isA ? "A" : "free",
      label: isC ? "请求C" : !isA ? "free" : evicting ? "被驱逐!" : linked ? (frame >= T.cScan ? "树·LRU叶" : "树·共享缓存") : freed ? "free(驱逐后)" : "请求A",
      color: isC ? C_C : evicting ? C_EVICT : !isA ? C_FREE : linked ? C_TREE : C_A,
      tokens: isC ? ["不", "错", null, null] : isA && !freed ? ["器", "学", "习", "。"] : [null, null, null, null],
      tokenAt: isC ? T.cWrite + 24 : T.aWriteKV + 28,
      treeLinked: linked,
      locked: false,
      evictFlash: evicting ? 1 : 0,
      dim: 0,
      opacity: fade(frame, T.layoutEnd - 6),
    };
  };

  // ---------- 解说词 ----------
  const caption =
    frame < T.introEnd ? "SGLang KV Cache 管理全流程 · 一个具体例子"
    : frame < T.aArrive ? "四大组件：请求 / ReqToTokenPool 映射表 / Radix 前缀树 / KV Pool + Paged 分配器"
    : frame < T.d1 ? "请求A「我喜欢机器学习。」：前缀匹配为空 → alloc_extend 分配 2 个物理页（页2、页4，块间离散）"
    : frame < T.aFin ? "decode 每步 1 个 token：「！」跨页 → 新拿页3；「好」落在同页 → 无需分配"
    : frame < T.bArrive ? "A 结束：10 个 token 页对齐 ⌊10/4⌋×4 = 8 入树（页2、页4）；尾巴「！好」不满 1 页 → 释放页3"
    : frame < T.cArrive ? "B「我喜欢机想学数学」：命中共享前缀 4 token → 加锁复用页2，只需新分配 1 页，prefill 省一半"
    : frame < T.bFin ? "C 需要 2 页，但 free 只剩 1 页 → 驱逐未加锁的 LRU 叶（页4）；页2 被 🔒 保护，驱逐跳过"
    : "B 结束：suffix 挂为树的第二分支并解锁 —— 树管共享、映射管寻址、分配器管空位";

  // ---------- 渲染 ----------
  const layoutO = fade(frame, T.layoutEnd - 40);

  // A 请求卡 tokens
  const aToks = ["我", "喜", "欢", "机", "器", "学", "习", "。", "！", "好"];
  const bToksPre = ["我", "喜", "欢", "机"];
  const bToksSuf = ["想", "学", "数", "学"];
  const cToks = ["今", "天", "天", "气", "不", "错"];

  // 请求卡状态
  const aStatus = frame < T.aAlloc ? "排队" : frame < T.aFin ? "运行中" : "已完成";
  const bStatus = frame < T.bAlloc ? "排队" : frame < T.bFin ? "运行中(持有锁)" : "已完成";
  const cStatus = frame < T.cAlloc ? "等待内存" : "运行中";

  return (
    <AbsoluteFill style={{ background: THEME.bg, color: FG, fontFamily: THEME.fontFamily }}>
      {/* ================= 片头 ================= */}
      {frame < T.layoutEnd ? (
        <div
          style={{
            position: "absolute", inset: 0, display: "flex", flexDirection: "column",
            alignItems: "center", justifyContent: "center", gap: 18,
            opacity: 1 - fade(frame, T.introEnd, 30),
          }}
        >
          <div style={{ fontSize: 58, fontWeight: 800, opacity: popIn(frame, 5) }}>
            SGLang <span style={{ color: C_A }}>KV Cache</span> 管理全流程
          </div>
          <div style={{ fontSize: 26, color: MUTED, opacity: fade(frame, 30) }}>
            具体例子：page_size = 4 · KV 池 5 页（页0 保留） · 三个请求 A / B / C
          </div>
        </div>
      ) : null}

      {/* ================= 顶栏 ================= */}
      <div style={{ position: "absolute", left: 60, top: 28, display: "flex", gap: 14, alignItems: "center", opacity: layoutO }}>
        <span style={{ fontSize: 30, fontWeight: 800 }}>
          SGLang <span style={{ color: C_A }}>KV Cache</span> 管理
        </span>
        <span style={{ fontSize: 17, color: MUTED, fontFamily: MONO, marginTop: 6 }}>
          page_size=4 · pool=5页 · 页0保留
        </span>
      </div>

      {/* ================= 左列：请求 ================= */}
      <Panel x={60} y={90} w={520} h={560} title="请求" sub="token 序列" opacity={layoutO} />

      {/* 请求A 卡 */}
      <div style={{ position: "absolute", left: 80, top: 150, width: 480, opacity: popIn(frame, T.aArrive) }}>
        <div style={{ display: "flex", gap: 10, alignItems: "baseline", marginBottom: 10 }}>
          <span style={{ fontSize: 22, fontWeight: 700, color: C_A }}>请求 A</span>
          <span style={{ fontSize: 15, color: aStatus === "已完成" ? C_TREE : MUTED }}>{aStatus}</span>
          {frame >= T.aMatch && frame < T.aAlloc ? (
            <span style={{ fontSize: 15, color: C_EVICT, opacity: popIn(frame, T.aMatch) }}>match_prefix → ∅ 未命中</span>
          ) : null}
        </div>
        <div style={{ position: "relative", height: 100, opacity: aStatus === "已完成" ? 0.45 : 1 }}>
          {aToks.map((ch, i) => {
            const isDecode = i >= 8;
            const strike = frame >= T.aAlign && isDecode;
            const show = !isDecode || frame >= (i === 8 ? T.d1 : T.d2);
            return show ? (
              <Chip
                key={i}
                ch={ch}
                x={(i % 8) * 50}
                y={i < 8 ? 0 : 54}
                w={44}
                color={isDecode ? C_LOCK : C_A}
                strike={strike}
                opacity={strike ? 0.35 : 1}
                scale={popIn(frame, (isDecode ? (i === 8 ? T.d1 : T.d2) : T.aArrive + 4 + i * 3))}
              />
            ) : null;
          })}
        </div>
      </div>

      {/* 请求B 卡 */}
      <div style={{ position: "absolute", left: 80, top: 330, width: 480, opacity: popIn(frame, T.bArrive) }}>
        <div style={{ display: "flex", gap: 10, alignItems: "baseline", marginBottom: 10 }}>
          <span style={{ fontSize: 22, fontWeight: 700, color: C_B }}>请求 B</span>
          <span style={{ fontSize: 15, color: bStatus === "已完成" ? C_TREE : MUTED }}>{bStatus}</span>
          {frame >= T.bMatch && frame < T.bFin ? (
            <span style={{ fontSize: 15, color: C_SHARED, opacity: popIn(frame, T.bMatch + 4) }}>命中前缀 4 token ✓</span>
          ) : null}
        </div>
        <div style={{ position: "relative", height: 54, opacity: bStatus === "已完成" ? 0.6 : 1 }}>
          {bToksPre.map((ch, i) => (
            <Chip key={`p${i}`} ch={ch} x={i * 50} y={0} w={44} color={C_SHARED} scale={popIn(frame, T.bArrive + 4 + i * 3)} />
          ))}
          {bToksSuf.map((ch, i) => (
            <Chip key={`s${i}`} ch={ch} x={(i + 4) * 50} y={0} w={44} color={C_B} scale={popIn(frame, T.bArrive + 4 + (i + 4) * 3)} />
          ))}
          {frame >= T.bPrefill ? (
            <div style={{ position: "absolute", left: 0, top: 58, fontSize: 15, color: C_TREE, opacity: fade(frame, T.bPrefill + 20) }}>
              prefill 只算 4 个新 token（省 50%）
            </div>
          ) : null}
        </div>
      </div>

      {/* 请求C 卡 */}
      <div style={{ position: "absolute", left: 80, top: 510, width: 480, opacity: popIn(frame, T.cArrive) }}>
        <div style={{ display: "flex", gap: 10, alignItems: "baseline", marginBottom: 10 }}>
          <span style={{ fontSize: 22, fontWeight: 700, color: C_C }}>请求 C</span>
          <span style={{ fontSize: 15, color: cStatus === "等待内存" ? C_EVICT : MUTED }}>{cStatus}</span>
          {frame >= T.cNeed && frame < T.cAlloc ? (
            <span style={{ fontSize: 15, color: C_EVICT, opacity: popIn(frame, T.cNeed) }}>需 2 页，free 仅剩 1 页！</span>
          ) : null}
        </div>
        <div style={{ position: "relative", height: 54 }}>
          {cToks.map((ch, i) => (
            <Chip key={i} ch={ch} x={i * 50} y={0} w={44} color={C_C} scale={popIn(frame, T.cArrive + 4 + i * 3)} />
          ))}
        </div>
      </div>

      {/* ================= 中列上：ReqToTokenPool ================= */}
      <Panel x={620} y={90} w={560} h={440} title="ReqToTokenPool" sub="请求 → 物理 slot 映射（页内连续、块间离散）" opacity={layoutO} />

      {/* 行 A */}
      {frame >= T.aWriteMap ? (
        <div style={{ position: "absolute", left: 640, top: 175, opacity: (frame >= T.aFin ? 0.45 : 1) * fade(frame, T.aWriteMap) }}>
          <span style={{ position: "absolute", left: 0, top: 12, fontSize: 17, color: C_A, fontWeight: 700 }}>A</span>
          {[8, 9, 10, 11, 16, 17, 18, 19].map((slot, i) => (
            <div
              key={slot}
              style={{
                position: "absolute", left: 40 + i * 49 + (i >= 4 ? 12 : 0), top: 0, width: 44, height: 48,
                borderRadius: 8, background: alpha(C_A, 0.14), border: `1.5px solid ${C_A}`,
                display: "flex", alignItems: "center", justifyContent: "center",
                fontSize: 18, fontFamily: MONO, color: FG,
                transform: `scale(${popIn(frame, T.aWriteMap + i * 4)})`,
              }}
            >
              {slot}
            </div>
          ))}
          {[12, 13].map((slot, i) => {
            const at = i === 0 ? T.d1Page : T.d2;
            const freed = frame >= T.aFreeTail;
            return frame >= at ? (
              <div
                key={slot}
                style={{
                  position: "absolute", left: 40 + (8 + i) * 49 + 12, top: 0, width: 44, height: 48,
                  borderRadius: 8, background: alpha(C_LOCK, 0.14), border: `1.5px solid ${freed ? C_EVICT : C_LOCK}`,
                  display: "flex", alignItems: "center", justifyContent: "center",
                  fontSize: 18, fontFamily: MONO, color: FG,
                  textDecoration: freed ? "line-through" : "none",
                  opacity: freed ? 0.3 : 1,
                }}
              >
                {slot}
              </div>
            ) : null;
          })}
        </div>
      ) : null}

      {/* 行 B */}
      {frame >= T.bAlloc ? (
        <div style={{ position: "absolute", left: 640, top: 255, opacity: fade(frame, T.bAlloc) }}>
          <span style={{ position: "absolute", left: 0, top: 12, fontSize: 17, color: C_B, fontWeight: 700 }}>B</span>
          {[8, 9, 10, 11, 12, 13, 14, 15].map((slot, i) => {
            const shared = i < 4;
            return (
              <div
                key={slot}
                style={{
                  position: "absolute", left: 40 + i * 49 + (i >= 4 ? 12 : 0), top: 0, width: 44, height: 48,
                  borderRadius: 8,
                  background: alpha(shared ? C_SHARED : C_B, 0.14),
                  border: `1.5px solid ${shared ? C_SHARED : C_B}`,
                  display: "flex", alignItems: "center", justifyContent: "center",
                  fontSize: 18, fontFamily: MONO, color: FG,
                  transform: `scale(${popIn(frame, T.bAlloc + i * 4)})`,
                }}
              >
                {slot}
              </div>
            );
          })}
          <div style={{ position: "absolute", left: 40, top: 56, fontSize: 14, color: C_SHARED, whiteSpace: "nowrap", opacity: fade(frame, T.bAlloc + 30) }}>
            └ 前 4 格与 A 行完全相同：指向同一物理页（共享）
          </div>
        </div>
      ) : null}

      {/* 行 C */}
      {frame >= T.cAlloc ? (
        <div style={{ position: "absolute", left: 640, top: 355, opacity: fade(frame, T.cAlloc + 10) }}>
          <span style={{ position: "absolute", left: 0, top: 12, fontSize: 17, color: C_C, fontWeight: 700 }}>C</span>
          {[4, 5, 6, 7, 16, 17].map((slot, i) => (
            <div
              key={slot}
              style={{
                position: "absolute", left: 40 + i * 49 + (i >= 4 ? 12 : 0), top: 0, width: 44, height: 48,
                borderRadius: 8, background: alpha(C_C, 0.14), border: `1.5px solid ${C_C}`,
                display: "flex", alignItems: "center", justifyContent: "center",
                fontSize: 18, fontFamily: MONO, color: FG,
                transform: `scale(${popIn(frame, T.cAlloc + 10 + i * 4)})`,
              }}
            >
              {slot}
            </div>
          ))}
        </div>
      ) : null}

      {/* 页对齐注解 */}
      {frame >= T.aAlign && frame < T.bArrive ? (
        <div style={{ position: "absolute", left: 640, top: 445, width: 520, fontSize: 17, color: C_LOCK, opacity: fade(frame, T.aAlign) }}>
          页对齐：10 token → ⌊10/4⌋×4 = <b>8 入树</b>，尾巴 2 个释放
        </div>
      ) : null}

      {/* ================= 中列下：Radix 树 ================= */}
      <Panel x={620} y={550} w={560} h={430} title="RadixCache" sub="token 前缀 → 物理页映射（共享与驱逐）" opacity={layoutO} />

      {/* 树的边（SVG） */}
      <svg style={{ position: "absolute", left: 620, top: 600 }} width={560} height={370}>
        {/* root → node1 */}
        <line x1={280} y1={58} x2={170} y2={140} stroke={THEME.border} strokeWidth={2.5}
          opacity={fade(frame, T.aIns1)} />
        {/* node1 → node2 */}
        <line x1={150} y1={190} x2={150} y2={250} stroke={frame >= T.cEvict ? C_EVICT : THEME.border} strokeWidth={2.5}
          opacity={frame < T.cFree ? fade(frame, T.aIns2) : 0} />
        {/* node1 → node3(B 分支) */}
        <line x1={200} y1={190} x2={390} y2={250} stroke={THEME.border} strokeWidth={2.5}
          opacity={fade(frame, T.bBranch)} />
      </svg>

      {/* root */}
      <div style={{ opacity: fade(frame, T.aIns1 - 10) }}>
        <TreeNode cx={900} cy={645} tokens={["r", "o", "o", "t"]} pageTag="root" color={MUTED} frame={frame} />
      </div>

      {/* 空树提示 */}
      {frame >= T.aMatch && frame < T.aIns1 ? (
        <div style={{ position: "absolute", left: 800, top: 700, fontSize: 20, color: MUTED, opacity: fade(frame, T.aMatch) }}>
          （树为空，匹配 ∅）
        </div>
      ) : null}

      {/* node1: 我喜欢机 / 页2 */}
      {frame >= T.aIns1 ? (
        <TreeNode
          cx={790} cy={745}
          tokens={["我", "喜", "欢", "机"]}
          pageTag="页2 · slot 8-11"
          color={frame >= T.bMatch && frame < T.bBranch ? C_SHARED : C_TREE}
          glow={frame >= T.bMatch && frame < T.bAlloc}
          locked={frame >= T.bLock && frame < T.bBranch}
          opacity={popIn(frame, T.aIns1)}
          frame={frame}
        />
      ) : null}

      {/* node2: 器学习。 / 页4（LRU 叶，被驱逐） */}
      {frame >= T.aIns2 && frame < T.cFree ? (
        <TreeNode
          cx={770} cy={885}
          tokens={["器", "学", "习", "。"]}
          pageTag="页4 · slot 16-19"
          color={frame >= T.cScan ? C_EVICT : C_TREE}
          shake={frame >= T.cScan && frame < T.cEvict}
          opacity={frame >= T.cEvict ? 1 - fade(frame, T.cEvict, 20) : popIn(frame, T.aIns2)}
          frame={frame}
        />
      ) : null}

      {/* node3: 想学数学 / 页3（B 的第二分支） */}
      {frame >= T.bBranch ? (
        <TreeNode
          cx={1010} cy={885}
          tokens={["想", "学", "数", "学"]}
          pageTag="页3 · slot 12-15"
          color={C_TREE}
          opacity={popIn(frame, T.bBranch)}
          frame={frame}
        />
      ) : null}

      {/* 驱逐标注 */}
      {frame >= T.cScan && frame < T.cFree ? (
        <div style={{ position: "absolute", left: 920, top: 850, width: 240, fontSize: 16, color: C_EVICT, opacity: fade(frame, T.cScan) }}>
          ← LRU 最久未用叶节点，驱逐并回收页4
        </div>
      ) : null}
      {frame >= T.cScan && frame < T.cFree ? (
        <div style={{ position: "absolute", left: 880, top: 690, width: 280, fontSize: 16, color: C_LOCK, opacity: fade(frame, T.cScan + 8) }}>
          🔒 被 B 引用，驱逐跳过
      </div>
      ) : null}

      {/* ================= 右列：KV Pool ================= */}
      <Panel x={1220} y={90} w={640} h={720} title="KV Pool" sub="5 页 × 4 slot · 页内连续" opacity={layoutO} />
      {[0, 1, 2, 3, 4].map((p) => {
        const st = pageState(p);
        return (
          <PageCard
            key={p}
            x={1240}
            y={150 + p * 128}
            w={600}
            page={p}
            ownerLabel={st.label}
            ownerColor={st.color}
            tokens={st.tokens}
            tokenOpacities={st.tokens.map((_, i) => (st.tokenAt === 0 ? 1 : popIn(frame, st.tokenAt + i * 7)))}
            treeLinked={st.treeLinked}
            locked={st.locked}
            evictFlash={st.evictFlash * (0.6 + 0.4 * Math.sin(frame * 0.5))}
            dim={st.dim}
            opacity={st.opacity}
          />
        );
      })}

      {/* ================= 右下：Allocator ================= */}
      <Panel x={1220} y={830} w={640} h={150} title="PagedTokenToKVPoolAllocator" sub="空闲页账本" opacity={layoutO} />
      <div style={{ position: "absolute", left: 1240, top: 885, display: "flex", gap: 10, alignItems: "center", opacity: fade(frame, T.layoutEnd - 20) }}>
        <span style={{ fontSize: 18, color: MUTED, fontFamily: MONO }}>free_pages = [</span>
        {freePages.map((p) => (
          <div
            key={p}
            style={{
              width: 46, height: 46, borderRadius: 8,
              background: alpha(C_TREE, 0.14), border: `2px solid ${C_TREE}`,
              display: "flex", alignItems: "center", justifyContent: "center",
              fontSize: 20, fontFamily: MONO, color: FG,
              transform: `scale(${popIn(frame, Math.max(T.layoutEnd - 20, frame < p * 1 ? 0 : T.layoutEnd - 20))})`,
            }}
          >
            {p}
          </div>
        ))}
        <span style={{ fontSize: 18, color: MUTED, fontFamily: MONO }}>]</span>
        <span style={{ fontSize: 17, color: MUTED, marginLeft: 14, fontFamily: MONO }}>
          available = {freePages.length * 4} token
        </span>
        {frame >= T.cNeed && frame < T.cFree ? (
          <span style={{ fontSize: 17, color: C_EVICT, marginLeft: 10, fontWeight: 700, opacity: popIn(frame, T.cNeed) }}>
            ⚠ 不足，触发驱逐
          </span>
        ) : null}
      </div>

      {/* ================= 总结 ================= */}
      {frame >= T.summary ? (
        <div
          style={{
            position: "absolute", left: 60, top: 660, width: 520, borderRadius: 14,
            background: alpha(THEME.mantle, 0.95), border: `1.5px solid ${THEME.border}`,
            padding: "16px 22px", opacity: fade(frame, T.summary),
          }}
        >
          <div style={{ fontSize: 20, fontWeight: 700, marginBottom: 10, color: FG }}>各司其职</div>
          {[
            [C_TREE, "Radix 树：前缀→页映射，决定共享与驱逐"],
            [C_A, "ReqToTokenPool：请求级寻址，共享页天然复用"],
            [C_SHARED, "PagedAllocator：页级账本，块内连续、块间离散"],
            [C_LOCK, "页对齐 + 引用锁：统一粒度，保护运行中的前缀"],
          ].map(([color, text], i) => (
            <div key={i} style={{ fontSize: 17, color, marginBottom: 7, opacity: fade(frame, T.summary + 8 + i * 8) }}>
              • {text}
            </div>
          ))}
        </div>
      ) : null}

      {/* ================= 解说条 ================= */}
      {frame >= T.layoutEnd ? <Caption text={caption} /> : null}
    </AbsoluteFill>
  );
};
