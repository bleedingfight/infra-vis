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

// 颜色 = 产物溯源：紫 = target 产物，青 = draft 产物，蓝 = 中性
const C = {
  bg: THEME.bg,
  fg: THEME.fg,
  muted: THEME.muted,
  surface: THEME.surface,
  border: THEME.border,
  diffStroke: THEME.diffStroke,
  diffFill: THEME.diffFill,
  target: THEME.target,
  draft: THEME.draft,
  neutral: THEME.neutral,
  dead: THEME.dead,
  hot: THEME.hot,
  onAccent: THEME.onAccent,
};

export const FPS = 30;
const SCENE = [300, 260, 560, 520, 440, 380];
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

const Tex: React.FC<{
  tex: string;
  size?: number;
  color?: string;
  inline?: boolean;
}> = ({ tex, size = 30, color, inline }) => (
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

const SceneTitle: React.FC<{ text: string; sub?: string }> = ({ text, sub }) => (
  <div style={{ position: "absolute", top: 44, left: 0, right: 0, textAlign: "center" }}>
    <div style={{ fontSize: 46, fontWeight: 700, color: C.fg }}>{text}</div>
    {sub ? <div style={{ fontSize: 23, color: C.muted, marginTop: 8 }}>{sub}</div> : null}
  </div>
);

const Legend: React.FC = () => (
  <div style={{ display: "flex", justifyContent: "center", gap: 30, fontSize: 18 }}>
    {[
      ["target 的产物", C.target],
      ["draft 的产物", C.draft],
      ["中性（embedding / 上下文）", C.neutral],
    ].map(([t, c]) => (
      <span key={t}>
        <span
          style={{
            display: "inline-block",
            width: 17,
            height: 17,
            borderRadius: 5,
            background: c,
            verticalAlign: "middle",
            marginRight: 8,
          }}
        />
        {t}
      </span>
    ))}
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
        bottom: 36,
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

const Chip: React.FC<{
  text: string;
  color?: string;
  size?: number;
  opacity?: number;
  label?: string;
  labelColor?: string;
  dashed?: boolean;
  ring?: string;
}> = ({ text, color, size = 54, opacity = 1, label, labelColor, dashed, ring }) => (
  <div style={{ textAlign: "center" }}>
    <div
      style={{
        width: size,
        height: size,
        borderRadius: 10,
        background: dashed ? C.surface : (color ?? C.neutral),
        border: dashed ? `2px dashed ${C.border}` : ring ? `3px solid ${ring}` : "none",
        color: dashed ? C.muted : C.onAccent,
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
      <div style={{ fontSize: 14, color: labelColor ?? C.muted, marginTop: 4 }}>{label}</div>
    ) : null}
  </div>
);

const LaneTitle: React.FC<{ name: string; prompt?: string }> = ({ name, prompt }) => (
  <div style={{ display: "flex", alignItems: "baseline", gap: 14 }}>
    <span style={{ fontSize: 25, fontWeight: 700, color: C.fg }}>{name}</span>
    {prompt ? <span style={{ fontSize: 21, color: C.fg }}>"{prompt}"</span> : null}
  </div>
);

// ---------------------------------------------------------------------------
// 数据：每请求一棵 4 节点树（topk=2, num_steps=2），坐标为画面绝对位置
// ---------------------------------------------------------------------------
type TNode = { id: number; tok: string; parent: number; x: number; y: number };

const ROOT1 = { x: 140, y: 195 };
const ROOT2 = { x: 140, y: 465 };
const TREE1: TNode[] = [
  { id: 1, tok: "北京", parent: 0, x: 400, y: 150 },
  { id: 2, tok: "上海", parent: 0, x: 400, y: 255 },
  { id: 3, tok: "是", parent: 1, x: 650, y: 120 },
  { id: 4, tok: "的", parent: 2, x: 650, y: 285 },
];
const TREE2: TNode[] = [
  { id: 1, tok: "巴黎", parent: 0, x: 400, y: 425 },
  { id: 2, tok: "法", parent: 0, x: 400, y: 530 },
  { id: 3, tok: "是", parent: 1, x: 650, y: 395 },
  { id: 4, tok: "国", parent: 2, x: 650, y: 560 },
];
// verify：每节点的 target 预测与判定（祖先分叉则后代连对也不算）
const VPRED1: Record<number, { tok: string; ok: boolean; why: string }> = {
  1: { tok: "北京", ok: true, why: "" },
  2: { tok: "上海", ok: false, why: "target 想要北京" },
  3: { tok: "是", ok: true, why: "" },
  4: { tok: "的", ok: false, why: "祖先已分叉" },
};
const VPRED2: Record<number, { tok: string; ok: boolean; why: string }> = {
  1: { tok: "巴黎", ok: true, why: "" },
  2: { tok: "法", ok: false, why: "target 想要巴黎" },
  3: { tok: "是", ok: true, why: "" },
  4: { tok: "国", ok: false, why: "祖先已分叉" },
};
const PATH1 = [1, 3];
const PATH2 = [1, 3];
const BONUS1 = "中";
const BONUS2 = "法";

const nodeCenter = (n: { x: number; y: number }) => ({ x: n.x + 27, y: n.y + 27 });

// ---------------------------------------------------------------------------
// Scene 0：角色分工 + EAGLE 参数
// ---------------------------------------------------------------------------
const SystemScene: React.FC = () => {
  const f = useCurrentFrame();
  const { fps } = useVideoConfig();
  const boxFx = (delay: number) => {
    const s = spring({ frame: f - delay, fps, config: { damping: 200 } });
    return { opacity: s, transform: `translateY(${(1 - s) * 20}px)` };
  };
  const arrow = (start: number) => ease(f, start, start + 16);
  const ModelBox: React.FC<{
    title: string;
    sub: string;
    color: string;
    inputs: string[];
    outputs: string[];
    times: string;
  }> = ({ title, sub, color, inputs, outputs, times }) => (
    <div
      style={{
        width: 560,
        background: C.surface,
        border: `3px solid ${color}`,
        borderRadius: 16,
        padding: "20px 26px",
      }}
    >
      <div style={{ fontSize: 30, fontWeight: 700, color }}>{title}</div>
      <div style={{ fontSize: 18, color: C.muted, marginBottom: 12 }}>{sub}</div>
      <div style={{ fontSize: 19, lineHeight: 1.7 }}>
        <div>
          <b>接收：</b>
          {inputs.map((t, i) => (
            <div key={i} style={{ paddingLeft: 12 }}>
              · {t}
            </div>
          ))}
        </div>
        <div style={{ marginTop: 6 }}>
          <b>产生：</b>
          {outputs.map((t, i) => (
            <div key={i} style={{ paddingLeft: 12 }}>
              · {t}
            </div>
          ))}
        </div>
      </div>
      <div
        style={{
          marginTop: 12,
          fontSize: 18,
          color: C.onAccent,
          background: color,
          borderRadius: 8,
          padding: "5px 12px",
          display: "inline-block",
        }}
      >
        {times}
      </div>
    </div>
  );
  return (
    <AbsoluteFill style={{ background: C.bg }}>
      <SceneTitle text="角色分工：EAGLE 版" sub="与 MTP 同一副骨架，差别在草稿展开方式：树（topk=2, num_steps=2 → 4 节点/请求）" />
      <div style={{ position: "absolute", top: 165, left: 0, right: 0 }}>
        <Legend />
      </div>
      <div
        style={{
          position: "absolute",
          top: 200,
          left: 0,
          right: 0,
          display: "flex",
          justifyContent: "center",
          gap: 110,
          alignItems: "flex-start",
        }}
      >
        <div style={boxFx(8)}>
          <ModelBox
            title="TARGET"
            sub="大模型 · 答案以它为准"
            color={C.target}
            inputs={["整棵草稿树的 token（tree mask 下并行）", "已提交上下文的 KV cache"]}
            outputs={["hidden_states", "logits → 沿路径验证 / 采样 bonus"]}
            times="每轮只前向 1 次"
          />
        </div>
        <div style={boxFx(26)}>
          <ModelBox
            title="DRAFT"
            sub="EAGLE head · 共享 embed / lm_head"
            color={C.draft}
            inputs={["emb(上一 token)", "hidden(上一位置) —— 可来自多层 target 特征（EAGLE3）"]}
            outputs={["草稿树：每步扩 topk 个候选", "hidden（喂给下一步）"]}
            times="每轮前向 num_steps 次"
          />
        </div>
      </div>
      <div
        style={{
          position: "absolute",
          top: 650,
          left: 0,
          right: 0,
          display: "flex",
          justifyContent: "center",
          gap: 200,
        }}
      >
        <div style={{ textAlign: "center", opacity: arrow(80) }}>
          <div style={{ fontSize: 32, color: C.target }}>⟶</div>
          <div style={{ fontSize: 17, color: C.target, fontWeight: 700 }}>hidden 交接</div>
        </div>
        <div style={{ textAlign: "center", opacity: arrow(110) }}>
          <div style={{ fontSize: 32, color: C.draft }}>⟵</div>
          <div style={{ fontSize: 17, color: C.draft, fontWeight: 700 }}>草稿树（请求验证）</div>
        </div>
      </div>
      <Caption
        start={170}
        lines={[
          "与 MTP 的核心差异：draft 不走单链 —— 每步扩 topk 个候选，长成一棵树，一次验证全部赌注",
        ]}
      />
    </AbsoluteFill>
  );
};

// ---------------------------------------------------------------------------
// Scene 1：batch 与 draft 输入
// ---------------------------------------------------------------------------
const SetupScene: React.FC = () => {
  const f = useCurrentFrame();
  const { fps } = useVideoConfig();
  const row = (top: number, children: React.ReactNode, delay: number) => {
    const s = spring({ frame: f - delay, fps, config: { damping: 200 } });
    return (
      <div
        style={{
          position: "absolute",
          top,
          left: 0,
          right: 0,
          display: "flex",
          justifyContent: "center",
          alignItems: "center",
          gap: 20,
          opacity: s,
          transform: `translateY(${(1 - s) * 22}px)`,
        }}
      >
        {children}
      </div>
    );
  };
  return (
    <AbsoluteFill style={{ background: C.bg }}>
      <SceneTitle text="① batch 与 draft 的输入" sub="两个请求，各自产出 4 个树节点（topk=2 × num_steps=2）" />
      {row(
        220,
        <>
          <LaneTitle name="请求 1" prompt="中国的首都是哪里？" />
          <Chip text="？" color={C.neutral} label="最后已提交 token（树根）" />
        </>,
        8,
      )}
      {row(
        420,
        <>
          <LaneTitle name="请求 2" prompt="法国的首都是哪里？" />
          <Chip text="？" color={C.neutral} label="最后已提交 token（树根）" />
        </>,
        20,
      )}
      {row(
        560,
        <div style={{ textAlign: "center" }}>
          <div style={{ fontSize: 22, color: C.muted }}>
            draft 第一步输入仍是 <Tex tex="[\text{emb}(?),\ h(?)]" size={22} inline /> —— 与 MTP 相同；
            差别从第二步开始：每步扩展 topk 个候选
          </div>
        </div>,
        50,
      )}
      <Caption start={120} lines={["batch 内并行：两棵树同时生长，target 待机"]} />
    </AbsoluteFill>
  );
};

// ---------------------------------------------------------------------------
// Scene 2：树生长
// ---------------------------------------------------------------------------
const TreeGrowScene: React.FC = () => {
  const f = useCurrentFrame();
  const nodeO = (delay: number) => ease(f, delay, delay + 16);
  const edge = (x1: number, y1: number, x2: number, y2: number, delay: number, color: string) => {
    const o = ease(f, delay, delay + 16);
    return (
      <line
        x1={x1}
        y1={y1}
        x2={x2}
        y2={y2}
        stroke={color}
        strokeWidth={3}
        opacity={o * 0.7}
      />
    );
  };
  // 树为左右布局：父节点右侧中点 → 子节点左侧中点
  const mkNodes = (base: TNode[], ox: number, oy: number): TNode[] => {
    let l1 = 0;
    let l2 = 0;
    return base.map((n) => {
      const lvl = n.parent === 0 ? 1 : 2;
      const idx = lvl === 1 ? l1++ : l2++;
      return {
        ...n,
        x: ox + (lvl === 1 ? 340 : 600),
        y: oy + (lvl === 1 ? 25 + idx * 90 : -10 + idx * 160),
      };
    });
  };
  const lane = (
    ox: number,
    oy: number,
    base: TNode[],
    label: string,
    prompt: string,
    baseDelay: number,
  ) => {
    const root = { x: ox, y: oy + 70 };
    const nodes = mkNodes(base, ox, oy);
    const rightCenter = (n: { x: number; y: number }) => ({ x: n.x + 54, y: n.y + 27 });
    const leftCenter = (n: { x: number; y: number }) => ({ x: n.x, y: n.y + 27 });
    return (
      <div style={{ position: "absolute", top: 0, left: 0, right: 0, height: "100%" }}>
        <div style={{ position: "absolute", top: oy, left: ox }}>
          <LaneTitle name={label} prompt={prompt} />
        </div>
        <svg style={{ position: "absolute", inset: 0, width: "100%", height: "100%" }}>
          {nodes.map((n) => {
            const p =
              n.parent === 0
                ? rightCenter(root)
                : rightCenter(nodes.find((m) => m.id === n.parent)!);
            const c = leftCenter(n);
            return edge(p.x, p.y, c.x, c.y, baseDelay + (n.parent === 0 ? 70 : 250), C.draft);
          })}
        </svg>
        <div style={{ position: "absolute", top: root.y - 27, left: root.x - 27 }}>
          <Chip text="？" color={C.neutral} opacity={ease(f, 8, 24)} size={54} label="树根" />
        </div>
        {nodes.map((n) => {
          const delay =
            baseDelay + (n.parent === 0 ? 80 + (n.id === 2 ? 30 : 0) : 260 + (n.id === 4 ? 30 : 0));
          const tag = n.parent === 0 ? "step 1" : "step 2";
          return (
            <div key={n.id} style={{ position: "absolute", top: n.y - 27, left: n.x - 27, opacity: nodeO(delay) }}>
              <Chip text={n.tok} color={C.draft} label={`${tag} · 节点 ${n.id}`} labelColor={C.draft} />
            </div>
          );
        })}
      </div>
    );
  };
  const ann1 = ease(f, 200, 226);
  const ann2 = ease(f, 370, 400);
  return (
    <AbsoluteFill style={{ background: C.bg }}>
      <SceneTitle text="② 树生长：每步扩展 topk 个候选" sub="step 1 从树根扩 2 个；step 2 从前沿再扩 2 个（父节点按打分挑）" />
      {/* 两泳道均分标题以下的纵向空间 */}
      {lane(70, 200, TREE1, "请求 1", "中国的首都是哪里？", 40)}
      {lane(70, 500, TREE2, "请求 2", "法国的首都是哪里？", 120)}
      <div
        style={{
          position: "absolute",
          top: 210,
          right: 60,
          width: 330,
          opacity: ann1,
          background: C.surface,
          border: `1.5px solid ${C.border}`,
          borderRadius: 10,
          padding: "12px 16px",
          fontSize: 18,
        }}
      >
        step 1：root 的分布里取 top-2<br />
        <span style={{ color: C.muted }}>北京（高分）· 上海（次高分）</span>
      </div>
      <div
        style={{
          position: "absolute",
          top: 500,
          right: 60,
          width: 330,
          opacity: ann2,
          background: C.surface,
          border: `1.5px solid ${C.border}`,
          borderRadius: 10,
          padding: "12px 16px",
          fontSize: 18,
        }}
      >
        step 2：前沿节点各按打分挑父节点<br />
        <span style={{ color: C.muted }}>节点 3 ← 北京 · 节点 4 ← 上海</span>
      </div>
      <Caption
        start={420}
        lines={[
          "树完成：4 节点 = topk × num_steps —— 每层 topk 个，父节点可以是上一层任意节点",
          "这是 EAGLE 与 MTP 的核心差异：MTP 只有一条链，EAGLE 一次下多个赌注",
        ]}
      />
    </AbsoluteFill>
  );
};

// ---------------------------------------------------------------------------
// Scene 3：verify —— 沿路径验证
// ---------------------------------------------------------------------------
const VerifyScene: React.FC = () => {
  const f = useCurrentFrame();
  const lane = (
    root: { x: number; y: number },
    nodes: TNode[],
    vpred: Record<number, { tok: string; ok: boolean; why: string }>,
    label: string,
    delay: number,
  ) => (
    <div style={{ position: "absolute", top: 0, left: 0, right: 0, height: "100%", opacity: ease(f, delay, delay + 16) }}>
      <svg style={{ position: "absolute", inset: 0, width: "100%", height: "100%" }}>
        {nodes.map((n) => {
          const p = n.parent === 0 ? root : nodeCenter(nodes[n.parent - 1]);
          const c = nodeCenter(n);
          return (
            <line
              key={n.id}
              x1={p.x}
              y1={p.y}
              x2={c.x}
              y2={c.y}
              stroke={vpred[n.id].ok ? C.draft : C.dead}
              strokeWidth={3}
              opacity={0.7}
            />
          );
        })}
      </svg>
      <div style={{ position: "absolute", top: root.y - 27, left: root.x - 27 }}>
        <Chip text="？" color={C.neutral} size={54} />
      </div>
      {nodes.map((n) => {
        const v = vpred[n.id];
        return (
          <div
            key={n.id}
            style={{
              position: "absolute",
              top: n.y - 60,
              left: n.x - 40,
              width: 140,
              opacity: ease(f, delay + 40 + n.id * 24, delay + 60 + n.id * 24),
            }}
          >
            <div style={{ display: "flex", gap: 8, alignItems: "center", justifyContent: "center" }}>
              <Chip text={n.tok} color={C.draft} size={44} />
              <span style={{ color: C.muted, fontSize: 15 }}>vs</span>
              <Chip text={v.tok} color={C.target} size={44} />
            </div>
            <div
              style={{
                textAlign: "center",
                fontSize: 17,
                fontWeight: 900,
                marginTop: 4,
                color: v.ok ? C.draft : C.hot,
              }}
            >
              {v.ok ? "✓ 在最优路径" : `✗ ${v.why}`}
            </div>
          </div>
        );
      })}
    </div>
  );
  const cntO = ease(f, 380, 410);
  return (
    <AbsoluteFill style={{ background: C.bg }}>
      <SceneTitle
        text="③ verify：沿路径验证"
        sub="target 一次前向给出每个位置的预测；验证沿祖先链进行 —— 祖先分叉，后代连对也不算"
      />
      {lane(ROOT1, TREE1, VPRED1, "请求 1", 10)}
      {lane(ROOT2, TREE2, VPRED2, "请求 2", 40)}
      <div
        style={{
          position: "absolute",
          top: 690,
          left: 0,
          right: 0,
          display: "flex",
          justifyContent: "center",
          gap: 60,
          opacity: cntO,
        }}
      >
        <div style={{ fontSize: 25, fontWeight: 700 }}>
          请求 1：接受 <Tex tex="\text{北京→是}" size={24} inline /> = 2
        </div>
        <div style={{ fontSize: 25, fontWeight: 700 }}>
          请求 2：接受 <Tex tex="\text{巴黎→是}" size={24} inline /> = 2
        </div>
      </div>
      <Caption
        start={40}
        lines={[
          "节点 4（的/国）本身可能与 target 一致 —— 但它的父节点已分叉，整条子路径作废",
          "树的验证是路径级判决，不是节点级判决",
        ]}
      />
    </AbsoluteFill>
  );
};

// ---------------------------------------------------------------------------
// Scene 4：accept 路径 + bonus
// ---------------------------------------------------------------------------
const AcceptScene: React.FC = () => {
  const f = useCurrentFrame();
  const lane = (
    root: { x: number; y: number },
    nodes: TNode[],
    vpred: Record<number, { tok: string; ok: boolean; why: string }>,
    path: number[],
    bonus: string,
    bonusPos: { x: number; y: number },
    seqFrom: number,
    seqTo: number,
    delay: number,
  ) => {
    const cut = ease(f, delay + 20, delay + 50);
    const bO = ease(f, delay + 90, delay + 120);
    const kvO = ease(f, delay + 150, delay + 180);
    return (
      <div style={{ position: "absolute", top: 0, left: 0, right: 0, height: "100%" }}>
        <svg style={{ position: "absolute", inset: 0, width: "100%", height: "100%" }}>
          {nodes.map((n) => {
            const p = n.parent === 0 ? root : nodeCenter(nodes[n.parent - 1]);
            const c = nodeCenter(n);
            const onPath = path.includes(n.id);
            return (
              <line
                key={n.id}
                x1={p.x}
                y1={p.y}
                x2={c.x}
                y2={c.y}
                stroke={onPath ? C.draft : C.dead}
                strokeWidth={onPath ? 4 : 2}
                opacity={onPath ? 0.85 : 0.3 * cut}
              />
            );
          })}
        </svg>
        <div style={{ position: "absolute", top: root.y - 27, left: root.x - 27 }}>
          <Chip text="？" color={C.neutral} size={54} />
        </div>
        {nodes.map((n) => {
          const onPath = path.includes(n.id);
          const o = cut ? (onPath ? 1 : 0.25) : 1;
          return (
            <div key={n.id} style={{ position: "absolute", top: n.y - 27, left: n.x - 27 }}>
              <Chip
                text={n.tok}
                color={onPath ? C.draft : C.dead}
                opacity={o}
                ring={onPath && cut ? C.diffStroke : undefined}
                label={onPath && cut ? "接受" : undefined}
                labelColor={C.draft}
              />
            </div>
          );
        })}
        {/* bonus 接在路径末节点之后 */}
        <div
          style={{
            position: "absolute",
            top: bonusPos.y - 27,
            left: bonusPos.x - 27,
            opacity: bO,
          }}
        >
          <Chip text={bonus} color={C.target} ring={C.target} label="bonus（target 采的）" labelColor={C.target} />
        </div>
        <div
          style={{
            position: "absolute",
            top: bonusPos.y + 40,
            left: bonusPos.x - 120,
            width: 260,
            fontSize: 18,
            opacity: kvO,
          }}
        >
          seq_len：{seqFrom} → <b>{seqTo}</b>
          <div style={{ color: C.muted, fontSize: 15 }}>被拒分支的 KV 释放</div>
        </div>
      </div>
    );
  };
  return (
    <AbsoluteFill style={{ background: C.bg }}>
      <SceneTitle text="④ 接受最优路径 + bonus" sub="树上得分最高的根→叶路径被接受；target 在路径末端的采样成为 bonus" />
      {lane(
        ROOT1,
        TREE1,
        VPRED1,
        PATH1,
        BONUS1,
        { x: 880, y: 120 },
        9,
        11,
        10,
      )}
      {lane(
        ROOT2,
        TREE2,
        VPRED2,
        PATH2,
        BONUS2,
        { x: 880, y: 395 },
        9,
        11,
        40,
      )}
      <Caption
        start={280}
        lines={[
          "被拒分支（上海→的 / 法→国）整体作废 —— 它们的 KV 槽位回收",
          "bonus 仍是零成本白赚：verify 前向里本来就包含路径末端位置的 logits",
        ]}
      />
    </AbsoluteFill>
  );
};

// ---------------------------------------------------------------------------
// Scene 5：extend + 下一轮 + 与 MTP 的账本对比
// ---------------------------------------------------------------------------
const ExtendScene: React.FC = () => {
  const f = useCurrentFrame();
  const { fps } = useVideoConfig();
  const win = (top: number, tokens: { t: string; c: string }[], label: string, delay: number) => {
    const s = spring({ frame: f - delay, fps, config: { damping: 200 } });
    return (
      <div
        style={{
          position: "absolute",
          top,
          left: 0,
          right: 0,
          opacity: s,
          transform: `translateY(${(1 - s) * 18}px)`,
        }}
      >
        <div style={{ display: "flex", justifyContent: "center", gap: 10, alignItems: "center" }}>
          <span style={{ fontSize: 20, color: C.muted, width: 170, textAlign: "right" }}>{label}</span>
          {Array.from({ length: 4 }).map((_, i) =>
            i < tokens.length ? (
              <Chip key={i} text={tokens[i].t} color={tokens[i].c} size={50} />
            ) : (
              <Chip key={i} text="—" dashed size={50} />
            ),
          )}
        </div>
      </div>
    );
  };
  const ledgerO = ease(f, 200, 235);
  return (
    <AbsoluteFill style={{ background: C.bg }}>
      <SceneTitle text="⑤ extend + 下一轮" sub="接受路径 + bonus 重跑 draft 对齐；然后循环" />
      {win(200, [
        { t: "北京", c: C.draft },
        { t: "是", c: C.draft },
        { t: "中", c: C.target },
      ], "请求 1（宽 4）", 8)}
      {win(320, [
        { t: "巴黎", c: C.draft },
        { t: "是", c: C.draft },
        { t: "法", c: C.target },
      ], "请求 2（宽 4）", 24)}
      <div
        style={{
          position: "absolute",
          top: 440,
          left: 0,
          right: 0,
          display: "flex",
          justifyContent: "center",
          opacity: ease(f, 120, 155),
        }}
      >
        <div
          style={{
            background: C.diffFill,
            border: `2.5px dashed ${C.diffStroke}`,
            borderRadius: 14,
            padding: "16px 28px",
            fontSize: 23,
            textAlign: "center",
          }}
        >
          下一轮：从 bonus 位置继续 —— 请求 1 的树接着长“中 → 国 → 的 …”
        </div>
      </div>
      <div
        style={{
          position: "absolute",
          top: 580,
          left: 0,
          right: 0,
          display: "flex",
          justifyContent: "center",
          opacity: ledgerO,
        }}
      >
        <div
          style={{
            background: C.surface,
            border: `1.5px solid ${C.border}`,
            borderRadius: 12,
            padding: "14px 26px",
            fontSize: 20,
            lineHeight: 1.9,
          }}
        >
          <b>同题对比账本（各跑 1 轮）：</b>
          <br />
          MTP（链 5）：接受 3 + bonus = 4，draft 前向 5 次
          <br />
          EAGLE（树 4）：接受 2 + bonus = 3，draft 前向 2 次，但赌注分布更宽
        </div>
      </div>
      <Caption
        start={300}
        lines={[
          "EAGLE 的赌法：用更宽的验证窗口换更高的期望接受路径 —— topk/steps 配比即权衡",
        ]}
      />
    </AbsoluteFill>
  );
};

// ---------------------------------------------------------------------------
// 主合成
// ---------------------------------------------------------------------------
const SCENES = [
  SystemScene,
  SetupScene,
  TreeGrowScene,
  VerifyScene,
  AcceptScene,
  ExtendScene,
];

export const BatchedEAGLE: React.FC = () => {
  const starts: number[] = [];
  SCENE.reduce((acc, d) => {
    starts.push(acc);
    return acc + d;
  }, 0);
  return (
    <AbsoluteFill style={{ background: C.bg }}>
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
