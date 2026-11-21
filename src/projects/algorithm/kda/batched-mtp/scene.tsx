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
// 调色板：颜色 = 产物溯源
//   紫  = TARGET 的产物（hidden、bonus token、verify 预测）
//   青  = DRAFT 的产物（草稿 token、draft 的 hidden）
//   蓝  = 中性（embedding 查表、上下文）
// ---------------------------------------------------------------------------
const C = {
  bg: THEME.bg,
  fg: THEME.fg,
  muted: THEME.muted,
  surface: THEME.surface,
  border: THEME.border,
  diffStroke: THEME.diffStroke,
  diffFill: THEME.diffFill,
  surfaceDraft: THEME.surfaceTeal,
  target: THEME.target, // 紫：target 的产物
  draft: THEME.draft, // 青：draft 的产物
  neutral: THEME.neutral, // 蓝：embedding / 上下文
  dead: THEME.dead,
  hot: THEME.hot,
  onAccent: THEME.onAccent,
};

export const FPS = 30;
const SCENE = [300, 260, 520, 440, 440, 320, 380];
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
    <div style={{ fontSize: 48, fontWeight: 700, color: C.fg }}>{text}</div>
    {sub ? <div style={{ fontSize: 24, color: C.muted, marginTop: 8 }}>{sub}</div> : null}
  </div>
);

/** 颜色图例（全片共用语义） */
const Legend: React.FC = () => (
  <div style={{ display: "flex", justifyContent: "center", gap: 30, fontSize: 19 }}>
    <span>
      <span
        style={{
          display: "inline-block",
          width: 18,
          height: 18,
          borderRadius: 5,
          background: C.target,
          verticalAlign: "middle",
          marginRight: 8,
        }}
      />
      target 的产物
    </span>
    <span>
      <span
        style={{
          display: "inline-block",
          width: 18,
          height: 18,
          borderRadius: 5,
          background: C.draft,
          verticalAlign: "middle",
          marginRight: 8,
        }}
      />
      draft 的产物
    </span>
    <span>
      <span
        style={{
          display: "inline-block",
          width: 18,
          height: 18,
          borderRadius: 5,
          background: C.neutral,
          verticalAlign: "middle",
          marginRight: 8,
        }}
      />
      中性（embedding / 上下文）
    </span>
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

const Chip: React.FC<{
  text: string;
  color?: string;
  size?: number;
  opacity?: number;
  label?: string;
  labelColor?: string;
  dashed?: boolean;
  pulse?: number;
}> = ({ text, color, size = 58, opacity = 1, label, labelColor, dashed, pulse }) => (
  <div style={{ textAlign: "center" }}>
    <div
      style={{
        width: size,
        height: size,
        borderRadius: 10,
        background: dashed ? C.surface : (color ?? C.neutral),
        border: dashed ? `2px dashed ${C.border}` : "none",
        color: dashed ? C.muted : C.onAccent,
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        fontSize: size * 0.36,
        fontWeight: 700,
        opacity: opacity * (pulse ? 0.6 + 0.4 * pulse : 1),
        transform: pulse ? `scale(${1 + 0.06 * pulse})` : undefined,
      }}
    >
      {text}
    </div>
    {label ? (
      <div style={{ fontSize: 15, color: labelColor ?? C.muted, marginTop: 5 }}>{label}</div>
    ) : null}
  </div>
);

const LaneTitle: React.FC<{ name: string; prompt?: string; color?: string }> = ({
  name,
  prompt,
  color,
}) => (
  <div style={{ display: "flex", alignItems: "baseline", gap: 14 }}>
    <span style={{ fontSize: 25, fontWeight: 700, color: color ?? C.fg }}>{name}</span>
    {prompt ? <span style={{ fontSize: 21, color: C.fg }}>"{prompt}"</span> : null}
  </div>
);

// ---------------------------------------------------------------------------
// Scene 0：角色分工（紫 target / 青 draft）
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
      <SceneTitle text="角色分工：两个模型，两种颜色" sub="全片颜色即产物溯源 —— 记住这组颜色，后面每一帧都能读懂" />
      <div style={{ position: "absolute", top: 150, left: 0, right: 0, opacity: ease(f, 60, 80) }}>
        <Legend />
      </div>
      <div
        style={{
          position: "absolute",
          top: 215,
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
            sub="60-90 层大模型 · 答案以它为准"
            color={C.target}
            inputs={["token 序列（含草稿 token）", "已提交上下文的 KV cache"]}
            outputs={["hidden_states（每位置的理解）", "logits → 验证草稿 / 采样 bonus"]}
            times="每轮只前向 1 次（verify）"
          />
        </div>
        <div style={boxFx(26)}>
          <ModelBox
            title="DRAFT"
            sub="1 层小模型 · 共享 target 的 embed / lm_head"
            color={C.draft}
            inputs={[
              "emb(上一个 token)",
              "hidden(上一位置) —— 首步来自 target，之后吃自己的",
            ]}
            outputs={["草稿 token × num_steps", "自己的 hidden（喂给下一步）"]}
            times="每轮前向 num_steps 次（自回归）"
          />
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
          gap: 200,
        }}
      >
        <div style={{ textAlign: "center", opacity: arrow(80) }}>
          <div style={{ fontSize: 32, color: C.target }}>⟶</div>
          <div style={{ fontSize: 17, color: C.target, fontWeight: 700 }}>
            hidden 交接
          </div>
        </div>
        <div style={{ textAlign: "center", opacity: arrow(110) }}>
          <div style={{ fontSize: 32, color: C.draft }}>⟵</div>
          <div style={{ fontSize: 17, color: C.draft, fontWeight: 700 }}>
            草稿 token（请求验证）
          </div>
        </div>
      </div>
    </AbsoluteFill>
  );
};

// ---------------------------------------------------------------------------
// 数据
// ---------------------------------------------------------------------------
const DRAFTS1 = ["北京", "是", "中", "的", "首"];
const DRAFTS2 = ["巴黎", "的", "地", "标", "塔"];
const VERIFY1 = ["北京", "是", "中", "国", "的"];
const VERIFY2 = ["巴黎", "是", "法", "国", "的"];
const MATCH1 = [true, true, true, false, false];
const MATCH2 = [true, false, false, false, false];
const BONUS1 = "国";
const BONUS2 = "是";

// ---------------------------------------------------------------------------
// Scene 1：batch 与 draft 的输入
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
      <SceneTitle text="① batch 与 draft 的输入" sub="两个请求，各自固定产出 5 个草稿" />
      {row(
        215,
        <>
          <LaneTitle name="请求 1" prompt="中国的首都是哪里？" />
          <Chip text="？" color={C.neutral} label="最后已提交 token" />
        </>,
        8,
      )}
      {row(
        320,
        <>
          <LaneTitle name="请求 2" prompt="法国的首都是哪里？" />
          <Chip text="？" color={C.neutral} label="最后已提交 token" />
        </>,
        20,
      )}
      {row(
        440,
        <div style={{ textAlign: "center" }}>
          <div style={{ fontSize: 23, fontWeight: 700, marginBottom: 12 }}>
            draft 第一步输入（两路各自 norm → cat → fc）
          </div>
          <div
            style={{
              display: "inline-flex",
              alignItems: "center",
              gap: 14,
              background: C.diffFill,
              border: `2px dashed ${C.diffStroke}`,
              borderRadius: 12,
              padding: "12px 24px",
            }}
          >
            <Tex tex="A = \text{emb}(?)" size={24} color={C.neutral} />
            <span style={{ color: C.muted }}>+</span>
            <Tex tex="B = h(?)" size={24} color={C.target} />
          </div>
          <div style={{ fontSize: 18, marginTop: 8, color: C.muted }}>
            B：target 的 hidden（交接）—— 之后 draft 吃自己的输出
          </div>
        </div>,
        50,
      )}
      <Caption start={130} lines={["batch 内并行：两请求的 draft 前向合批，target 待机"]} />
    </AbsoluteFill>
  );
};

// ---------------------------------------------------------------------------
// Scene 2：draft 阶段 —— 输入 → DRAFT 盒子 → 吐 token → hidden 回流
// ---------------------------------------------------------------------------
const DraftScene: React.FC = () => {
  const f = useCurrentFrame();
  const STEP0 = 70;
  const STEP_DUR = 82;
  const stepFx = (k: number, off: number) => ease(f, STEP0 + k * STEP_DUR + off, STEP0 + k * STEP_DUR + off + 14);
  const cur = Math.min(4, Math.max(0, Math.floor((f - STEP0) / STEP_DUR)));
  const inProg = f >= STEP0;
  // 步内阶段进度：每一步走完 4 个管线阶段（norm / cat+fc / decoder / lm_head）
  const lp = inProg ? clamp01(f, STEP0 + cur * STEP_DUR, STEP0 + (cur + 1) * STEP_DUR) : 0;
  const stage = Math.min(3, Math.floor(lp * 4));
  const curPulse = inProg ? clamp01(f, STEP0 + cur * STEP_DUR + 22, STEP0 + cur * STEP_DUR + 40) : 0;
  const hPrev1 = f < STEP0 + STEP_DUR + 30;
  const hPrev2 = f < STEP0 + STEP_DUR + 30;

  const InputRow: React.FC<{ y: number; req: string; drafts: string[]; k: number; bColor: string; bNote: string }> = ({
    y,
    req,
    drafts,
    k,
    bColor,
    bNote,
  }) => (
    <div
      style={{
        position: "absolute",
        top: y,
        left: 90,
        width: 560,
        opacity: stepFx(k, 0),
      }}
    >
      <div style={{ fontSize: 19, marginBottom: 6 }}>
        <LaneTitle name={req} />
        <span style={{ color: C.muted, fontSize: 16, marginLeft: 10 }}>
          step {k + 1} 输入
        </span>
      </div>
      <div style={{ display: "flex", gap: 10, alignItems: "center" }}>
        <Chip
          text={k === 0 ? "？" : drafts[k - 1]}
          color={C.neutral}
          size={46}
          label="A: emb"
        />
        <span style={{ color: C.muted }}>+</span>
        <Chip
          text="h"
          color={bColor}
          size={46}
          label={`B: hidden（${bNote}）`}
          labelColor={bColor}
        />
        <span style={{ fontSize: 26, color: C.draft, opacity: stepFx(k, 16) }}>⟶</span>
      </div>
    </div>
  );

  return (
    <AbsoluteFill style={{ background: C.bg }}>
      <SceneTitle text="② draft 阶段：逐 token 的循环" sub="每一步：输入两路 → DRAFT 盒子 → 吐出 1 个 token + 新 hidden → hidden 回流当下一步的输入" />

      {/* 输入列（左） */}
      <InputRow y={210} req="请求 1" drafts={DRAFTS1} k={cur} bColor={hPrev1 ? C.target : C.draft} bNote={hPrev1 ? "target 交接" : "draft 上一步"} />
      <InputRow y={350} req="请求 2" drafts={DRAFTS2} k={cur} bColor={hPrev2 ? C.target : C.draft} bNote={hPrev2 ? "target 交接" : "draft 上一步"} />

      {/* DRAFT 盒子（中）：内部管线与真实代码一致 */}
      <div
        style={{
          position: "absolute",
          top: 290,
          left: 0,
          right: 0,
          display: "flex",
          justifyContent: "center",
        }}
      >
        <div
          style={{
            width: 330,
            padding: "16px 20px",
            textAlign: "center",
            background: C.surfaceDraft,
            border: `3px solid ${C.draft}`,
            borderRadius: 16,
            transform: curPulse ? `scale(${1 + 0.04 * curPulse})` : undefined,
          }}
        >
          <div style={{ fontSize: 24, fontWeight: 900, color: C.draft }}>DRAFT（MTP 层）</div>
          <div
            style={{
              marginTop: 10,
              fontSize: 16,
              lineHeight: 1.9,
              textAlign: "left",
              display: "inline-block",
            }}
          >
            {[
              { t: "norm(emb) ─┐", k: 0 },
              { t: "norm(h)  ─┴→ cat → fc", k: 1 },
              { t: "1 层 decoder（attn + MoE）", k: 2 },
              { t: "lm_head → 下一 token", k: 3 },
            ].map((r, i) => (
              <div
                key={i}
                style={{
                  color: inProg && stage === i ? C.draft : C.fg,
                  opacity: inProg && stage === i ? 1 : 0.55,
                  fontWeight: inProg && stage === i ? 900 : 400,
                }}
              >
                {r.t}
              </div>
            ))}
          </div>
          <div style={{ fontSize: 15, color: C.draft, marginTop: 6, opacity: curPulse }}>
            {inProg ? `step ${cur + 1}` : "待机"}
          </div>
        </div>
      </div>

      {/* 输出（右）：每步吐 1 token/请求 */}
      <div
        style={{
          position: "absolute",
          top: 210,
          right: 90,
          width: 300,
        }}
      >
        <div style={{ fontSize: 19, marginBottom: 6, color: C.draft, fontWeight: 700 }}>
          输出
        </div>
        <div style={{ display: "flex", gap: 8, alignItems: "center", flexWrap: "wrap" }}>
          {DRAFTS1.map((t, i) => (
            <div key={i} style={{ opacity: stepFx(i, 34) }}>
              <Chip text={t} color={C.draft} size={46} />
            </div>
          ))}
        </div>
        <div style={{ display: "flex", gap: 8, alignItems: "center", flexWrap: "wrap", marginTop: 60 }}>
          {DRAFTS2.map((t, i) => (
            <div key={i} style={{ opacity: stepFx(i, 34) }}>
              <Chip text={t} color={C.draft} size={46} />
            </div>
          ))}
        </div>
      </div>

      {/* hidden 回流箭头 */}
      <div
        style={{
          position: "absolute",
          top: 590,
          left: 0,
          right: 0,
          display: "flex",
          justifyContent: "center",
          opacity: stepFx(0, 50),
        }}
      >
        <div style={{ fontSize: 22, color: C.draft }}>
          ⟲ 输出的 hidden 回流：成为下一步的 B（target 交接只在 step 1）
        </div>
      </div>

      <Caption
        start={16}
        lines={[
          "5 步循环 × 2 请求 = 10 个草稿；target 全程待机",
          "注意 B 的来源变化：step 1 由 target 交接 → step 2 起自产自销",
        ]}
      />
    </AbsoluteFill>
  );
};

// ---------------------------------------------------------------------------
// Scene 3：verify —— 紫（target 预测）vs 青（draft 提议）
// ---------------------------------------------------------------------------
const VerifyScene: React.FC = () => {
  const f = useCurrentFrame();
  const block = (
    top: number,
    drafts: string[],
    verify: string[],
    match: boolean[],
    rowName: string,
    delay: number,
  ) => (
    <div style={{ position: "absolute", top, left: 0, right: 0, opacity: ease(f, delay, delay + 16) }}>
      <div style={{ display: "flex", justifyContent: "center", gap: 24, alignItems: "center" }}>
        <div style={{ width: 170, textAlign: "right", fontSize: 21, fontWeight: 700, color: C.fg }}>
          {rowName}
        </div>
        {drafts.map((t, i) => {
          const o = ease(f, delay + 20 + i * 16, delay + 34 + i * 16);
          const m = ease(f, delay + 140 + i * 24, delay + 164 + i * 24);
          return (
            <div key={i} style={{ textAlign: "center", opacity: o }}>
              <Chip text={t} color={C.draft} size={52} label="draft 提议" labelColor={C.draft} />
              <div style={{ fontSize: 16, color: C.muted, margin: "6px 0" }}>vs</div>
              <Chip text={verify[i]} color={C.target} size={52} label="target 预测" labelColor={C.target} />
              <div style={{ fontSize: 20, fontWeight: 900, opacity: m, color: match[i] ? C.draft : C.hot }}>
                {match[i] ? "✓ 接受" : "✗ 截断"}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
  const cntO = ease(f, 310, 340);
  return (
    <AbsoluteFill style={{ background: C.bg }}>
      <SceneTitle
        text="③ verify：一次 target 前向"
        sub="10 个草稿位并行送入 target（行 0-4 = 请求 1 的块 · 行 5-9 = 请求 2 的块）"
      />
      {block(190, DRAFTS1, VERIFY1, MATCH1, "请求 1（行 0-4）", 10)}
      {block(450, DRAFTS2, VERIFY2, MATCH2, "请求 2（行 5-9）", 30)}
      <div
        style={{
          position: "absolute",
          top: 700,
          left: 0,
          right: 0,
          display: "flex",
          justifyContent: "center",
          gap: 60,
          opacity: cntO,
        }}
      >
        <div style={{ fontSize: 25, fontWeight: 700, color: C.fg }}>
          请求 1：<Tex tex="\text{accept\_len}=3" size={25} inline />
        </div>
        <div style={{ fontSize: 25, fontWeight: 700, color: C.fg }}>
          请求 2：<Tex tex="\text{accept\_len}=1" size={25} inline />
        </div>
      </div>
      <Caption
        start={40}
        lines={[
          "上下逐位比对：一致则该提议转正，首个不一致处截断",
          "两请求接受长度独立 —— 块内各自截断，互不影响",
        ]}
      />
    </AbsoluteFill>
  );
};

// ---------------------------------------------------------------------------
// Scene 4：accept + bonus（bonus 用紫色 = target 的产物）
// ---------------------------------------------------------------------------
const AcceptScene: React.FC = () => {
  const f = useCurrentFrame();
  const lane = (
    top: number,
    drafts: string[],
    keepN: number,
    bonus: string,
    seqFrom: number,
    seqTo: number,
    delay: number,
  ) => {
    const cut = ease(f, delay + 30, delay + 60);
    const bO = ease(f, delay + 90, delay + 120);
    const kvO = ease(f, delay + 150, delay + 180);
    return (
      <div style={{ position: "absolute", top, left: 0, right: 0 }}>
        <div style={{ display: "flex", justifyContent: "center", gap: 14, alignItems: "center" }}>
          {drafts.map((t, i) => {
            const kept = i < keepN;
            const o = ease(f, delay + 10 + i * 10, delay + 24 + i * 10);
            const fade = cut ? (kept ? 1 : 0.25) : 1;
            return (
              <div key={i} style={{ opacity: o }}>
                <Chip text={t} color={kept ? C.draft : C.dead} opacity={fade} />
                <div style={{ fontSize: 15, color: kept ? C.draft : C.muted, marginTop: 4, textAlign: "center" }}>
                  {kept ? "转正 · 保留 KV" : cut ? "释放" : ""}
                </div>
              </div>
            );
          })}
          <span style={{ fontSize: 26, color: C.target, fontWeight: 900, opacity: bO, margin: "0 4px" }}>
            + bonus
          </span>
          <div style={{ opacity: bO }}>
            <Chip text={bonus} color={C.target} label="target 的产物 · 免验证" labelColor={C.target} />
          </div>
        </div>
        <div
          style={{
            marginTop: 16,
            display: "flex",
            justifyContent: "center",
            gap: 26,
            opacity: kvO,
            fontSize: 20,
          }}
        >
          <span style={{ color: C.fg }}>
            seq_len：{seqFrom} → <b>{seqTo}</b>（接受 {keepN} + bonus 1）
          </span>
          <span style={{ color: C.muted }}>bonus 的 KV 下一轮 forward 才算</span>
        </div>
      </div>
    );
  };
  return (
    <AbsoluteFill style={{ background: C.bg }}>
      <SceneTitle text="④ accept + bonus" sub="草稿被验证转正；bonus 直接提交 —— 两种来源两种待遇" />
      {lane(210, DRAFTS1, 3, BONUS1, 9, 13, 10)}
      {lane(460, DRAFTS2, 1, BONUS2, 9, 11, 40)}
      <Caption
        start={260}
        lines={[
          "转正的草稿从此成为上下文；bonus 零额外计算、天然正确",
          "保底条款：草稿全拒也前进 ≥1 token —— 投机解码永不劣于普通解码",
        ]}
      />
    </AbsoluteFill>
  );
};

// ---------------------------------------------------------------------------
// Scene 5：draft extend
// ---------------------------------------------------------------------------
const ExtendScene: React.FC = () => {
  const f = useCurrentFrame();
  const { fps } = useVideoConfig();
  const win = (top: number, drafts: string[], bonus: string, keepN: number, delay: number) => {
    const s = spring({ frame: f - delay, fps, config: { damping: 200 } });
    const tokens = [
      ...drafts.slice(0, keepN).map((t) => ({ t, c: C.draft })),
      { t: bonus, c: C.target },
    ];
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
          <span style={{ fontSize: 20, color: C.muted, width: 190, textAlign: "right" }}>
            固定窗口（宽 5）
          </span>
          {Array.from({ length: 5 }).map((_, i) =>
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
  return (
    <AbsoluteFill style={{ background: C.bg }}>
      <SceneTitle text="⑤ draft extend" sub="窗口内：被接受的草稿 + bonus 一起重跑 draft → 补 hidden / KV" />
      {win(220, DRAFTS1, BONUS1, 3, 8)}
      {win(350, DRAFTS2, BONUS2, 1, 24)}
      <div
        style={{
          position: "absolute",
          top: 500,
          left: 0,
          right: 0,
          display: "flex",
          justifyContent: "center",
          opacity: ease(f, 140, 175),
        }}
      >
        <div
          style={{
            background: C.diffFill,
            border: `2.5px dashed ${C.diffStroke}`,
            borderRadius: 14,
            padding: "18px 30px",
            fontSize: 24,
            textAlign: "center",
          }}
        >
          下一轮 draft 输入：
          <Tex tex="[\text{emb}(\text{bonus}),\ h_{\text{draft\_extend}}(\text{bonus})]" size={22} inline />
          <div style={{ fontSize: 18, color: C.muted, marginTop: 8 }}>
            请求间窗口 padding 对齐 —— 变长接受结果塞进同一个 CUDA graph
          </div>
        </div>
      </div>
      <Caption
        start={110}
        lines={["extend 之后 draft 侧与已提交序列重新对齐 —— 具备开下一轮的条件"]}
      />
    </AbsoluteFill>
  );
};

// ---------------------------------------------------------------------------
// Scene 6：下一轮（循环）
// ---------------------------------------------------------------------------
const NextRoundScene: React.FC = () => {
  const f = useCurrentFrame();
  const lane = (
    top: number,
    ctx: string[],
    lastIsBonus: boolean,
    nextDrafts: string[],
    label: string,
    delay: number,
  ) => (
    <div style={{ position: "absolute", top, left: 0, right: 0, opacity: ease(f, delay, delay + 16) }}>
      <div style={{ display: "flex", justifyContent: "center", marginBottom: 10 }}>
        <LaneTitle name={label} />
      </div>
      <div style={{ display: "flex", justifyContent: "center", gap: 10, alignItems: "center" }}>
        <Chip text="…" dashed size={44} />
        {ctx.map((t, i) => {
          const isLast = i === ctx.length - 1;
          return (
            <Chip
              key={i}
              text={t}
              color={isLast && lastIsBonus ? C.target : C.neutral}
              size={46}
              opacity={isLast && lastIsBonus ? 1 : 0.55}
              label={isLast && lastIsBonus ? "bonus" : undefined}
              labelColor={isLast && lastIsBonus ? C.target : undefined}
            />
          );
        })}
        <span style={{ color: C.muted, fontSize: 22 }}>→</span>
        {nextDrafts.map((t, i) => {
          const o = ease(f, delay + 90 + i * 40, delay + 114 + i * 40);
          return (
            <div key={i} style={{ opacity: o }}>
              <Chip text={t} color={C.draft} size={46} label={i === 0 ? "新一轮 step 1" : `step ${i + 1}`} labelColor={C.draft} />
            </div>
          );
        })}
        {nextDrafts.length > 0 ? <span style={{ color: C.muted, fontSize: 22 }}>…</span> : null}
      </div>
    </div>
  );
  const sumO = ease(f, 240, 275);
  return (
    <AbsoluteFill style={{ background: C.bg }}>
      <SceneTitle text="⑥ 下一轮：循环开始" sub="提交序列已推进，draft 从各自的 bonus 位置继续猜" />
      {lane(195, ["？", "北京", "是", "中", "国"], true, ["的", "首", "都"], "请求 1", 8)}
      {lane(390, ["？", "巴黎", "是"], true, ["法", "国", "的"], "请求 2", 34)}
      <div
        style={{
          position: "absolute",
          top: 600,
          left: 0,
          right: 0,
          display: "flex",
          justifyContent: "center",
          opacity: sumO,
        }}
      >
        <div
          style={{
            background: C.diffFill,
            border: `2.5px dashed ${C.diffStroke}`,
            borderRadius: 14,
            padding: "16px 30px",
            fontSize: 23,
            textAlign: "center",
          }}
        >
          本轮账本：target 前向 <b>1 次</b>，推进 <b>4 / 2</b> 个 token
          <div style={{ fontSize: 18, color: C.muted, marginTop: 8 }}>
            平均加速 ≈ 平均接受长度 + 1 —— 直到 EOS，循环往复
          </div>
        </div>
      </div>
      <Caption
        start={140}
        lines={[
          "每一轮重复 ②③④⑤：draft 多猜 → target 判定 → 截断 + bonus → extend 对齐",
          "唯一变化的只有 seq_len 和 draft 的起点 —— 机制完全相同",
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
  DraftScene,
  VerifyScene,
  AcceptScene,
  ExtendScene,
  NextRoundScene,
];

export const BatchedMTP: React.FC = () => {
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
