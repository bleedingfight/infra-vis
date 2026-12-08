import React from "react";
import { AbsoluteFill, Sequence, interpolate, useCurrentFrame } from "remotion";
import { Caption, Latex, Title } from "../../../../lib/components";
import { THEME } from "../../../../lib/theme";
import { popIn, range } from "../../../../lib/motion";

// 语义色:T 徽章用 target 色、D 徽章用 draft 色;状态色 ✓/✗ 用 green/red
const OK = THEME.green;
const BAD = THEME.red;
const NA = THEME.border;
const ROOT = THEME.blue;
const BONUS = THEME.yellow;
const PAIR = THEME.mauve;

type KV = "yes" | "no" | "pending";

const stateColor = (s: KV) => (s === "yes" ? OK : s === "no" ? BAD : NA);
const stateGlyph = (s: KV) => (s === "yes" ? "✓" : s === "no" ? "✗" : "·");

/** 行内公式:KaTeX 渲染,可嵌在文字流里 */
const M: React.FC<{ tex: string; color?: string; fontSize?: number }> = ({
  tex,
  color = THEME.fg,
  fontSize = 26,
}) => (
  <span style={{ display: "inline-block", verticalAlign: "middle" }}>
    <Latex tex={tex} color={color} fontSize={fontSize} />
  </span>
);

const Slot: React.FC<{
  token: React.ReactNode;
  target: KV;
  draft: KV;
  tone?: string;
  faded?: number;
  dashed?: boolean;
  scale?: number;
  note?: React.ReactNode;
  ring?: string;
}> = ({ token, target, draft, tone, faded = 1, dashed, scale = 1, note, ring }) => (
  <div
    style={{
      opacity: faded,
      display: "flex",
      flexDirection: "column",
      alignItems: "center",
      gap: 6,
      padding: "14px 16px",
      minWidth: 118 * scale,
      background: THEME.mantle,
      border: `2px ${dashed ? "dashed" : "solid"} ${tone ?? THEME.border}`,
      borderRadius: 12,
      boxShadow: ring ? `0 0 0 3px ${ring}` : THEME.shadow,
    }}
  >
    <div
      style={{
        fontSize: 30 * scale,
        color: THEME.fg,
        fontFamily: THEME.fontFamilyMono,
        whiteSpace: "nowrap",
      }}
    >
      {token}
    </div>
    <div style={{ display: "flex", gap: 14 }}>
      {(["T", "D"] as const).map((tag) => {
        const state = tag === "T" ? target : draft;
        return (
          <div
            key={tag}
            style={{
              display: "flex",
              alignItems: "center",
              gap: 4,
              fontSize: 18,
              fontFamily: THEME.fontFamilyMono,
            }}
          >
            <span style={{ color: tag === "T" ? THEME.target : THEME.draft }}>{tag}</span>
            <span style={{ color: stateColor(state) }}>{stateGlyph(state)}</span>
          </div>
        );
      })}
    </div>
    {note ? (
      <div
        style={{
          fontSize: 14,
          color: THEME.muted,
          maxWidth: 170 * scale,
          textAlign: "center",
          lineHeight: 1.35,
        }}
      >
        {note}
      </div>
    ) : null}
  </div>
);

/** 候选 token 的统一渲染:d_1..d_5 用 KaTeX 下标 */
const DT = (i: number, scale = 1) => (
  <M tex={`d_{${i}}`} fontSize={30 * scale} />
);

/** 标题之下的场景主体:slot 行与说明文字同列顺排,常驻占位只做淡入,保证不重叠 */
const SceneBody: React.FC<{ children: React.ReactNode }> = ({ children }) => (
  <div
    style={{
      position: "absolute",
      top: 240,
      bottom: 60,
      left: 0,
      right: 0,
      display: "flex",
      flexDirection: "column",
      alignItems: "center",
      gap: 34,
      padding: "0 80px",
    }}
  >
    {children}
  </div>
);

/** 说明文字:始终占据布局空间,按 at 帧淡入 */
const Tip: React.FC<{ children: React.ReactNode; color?: string; at?: number }> = ({
  children,
  color = THEME.muted,
  at = 0,
}) => {
  const frame = useCurrentFrame();
  return (
    <div
      style={{
        opacity: range(frame, at, at + 14),
        fontSize: 26,
        color,
        lineHeight: 1.55,
        maxWidth: 1500,
        textAlign: "center",
      }}
    >
      {children}
    </div>
  );
};

// ---------------- scene 1: intro ----------------
const Intro: React.FC = () => (
  <AbsoluteFill style={{ justifyContent: "center", padding: "0 120px" }}>
    <div style={{ display: "flex", flexDirection: "column", gap: 34 }}>
      <div
        style={{
          fontSize: 54,
          fontWeight: 700,
          color: THEME.blue,
          opacity: popIn(useCurrentFrame(), 0),
        }}
      >
        EAGLE 投机解码:radix cache 为什么永远少存一个 slot
      </div>
      <div
        style={{
          fontSize: 28,
          color: THEME.muted,
          opacity: range(useCurrentFrame(), 20, 34),
        }}
      >
        具体例子:draft 每轮出 5 个候选,第一轮接受 3 个,max_new_tokens = 5
        (请求恰好在 bonus 之后结束)
      </div>
      <div
        style={{
          fontSize: 28,
          color: THEME.yellow,
          opacity: range(useCurrentFrame(), 40, 54),
          fontFamily: THEME.fontFamilyMono,
        }}
      >
        T = target KV · D = draft KV · · = 还不存在
      </div>
    </div>
  </AbsoluteFill>
);

// ---------------- scene 2: prefill ----------------
const Prefill: React.FC = () => (
  <AbsoluteFill>
    <Title text="第 1 步:target prefill" top={120} />
    <SceneBody>
      <Slot token="prompt (slot 0..m-1)" target="yes" draft="yes" scale={1.2} />
      <Tip at={30}>
        一次 forward 算完整个 prompt:每个 slot 里{" "}
        <span style={{ color: OK }}>T ✓、D ✓</span>
      </Tip>
    </SceneBody>
  </AbsoluteFill>
);

// ---------------- scene 3: T1 sampled ----------------
const T1Sampled: React.FC = () => {
  const frame = useCurrentFrame();
  const y = interpolate(popIn(frame, 15), [0, 1], [50, 0]);
  return (
    <AbsoluteFill>
      <Title text="第 2 步:target 采样出第一个输出 token T1" top={120} />
      <SceneBody>
        <div style={{ display: "flex", gap: 24, alignItems: "center" }}>
          <Slot token="prompt" target="yes" draft="yes" faded={0.55} />
          <div style={{ transform: `translateY(${y}px)` }}>
            <Slot
              token="巴黎"
              target="pending"
              draft="pending"
              note="采样只得到一个 id,巴黎的 KV 不存在"
            />
          </div>
        </div>
        <Tip at={45} color={THEME.yellow}>
          "巴黎"此刻只是一个 token id —— 还没有任何 forward 把它当输入,T / D 两池都是空的
        </Tip>
      </SceneBody>
    </AbsoluteFill>
  );
};

// ---------------- scene 4: draft chain ----------------
const DraftChain: React.FC = () => {
  const frame = useCurrentFrame();
  const chain = [1, 2, 3, 4, 5];
  const appeared = (i: number) => frame > 15 + i * 22;
  const dWritten = (i: number) => frame > 32 + i * 22 && i < 4;
  return (
    <AbsoluteFill>
      <Title text="第 3 步:draft 串行产出 5 个候选" top={120} />
      <SceneBody>
        <div style={{ display: "flex", gap: 14, alignItems: "center" }}>
          <Slot token="prompt" target="yes" draft="yes" faded={0.55} scale={0.75} />
          <Slot
            token="巴黎"
            target="pending"
            draft="pending"
            tone={ROOT}
            scale={0.75}
            note={
              <span>
                <M tex="(e,\ h)" fontSize={16} color={THEME.muted} /> 作为起点
              </span>
            }
          />
          {chain.map((n, i) => (
            <div key={n} style={{ opacity: appeared(i) ? popIn(frame, 15 + i * 22) : 0 }}>
              <Slot
                token={DT(n, 0.75)}
                target="pending"
                draft={dWritten(i) ? "yes" : appeared(i) ? "no" : "pending"}
                scale={0.75}
                note={i === 4 ? "选出来,但不 forward" : undefined}
              />
            </div>
          ))}
        </div>
        <Tip at={40}>
          自回归模型不存在"一次吐 5 个":串行地,每次 forward 处理一个 token、
          <span style={{ color: OK }}> 顺手写下它的 KV</span>、同时产出下一个候选 ——
          写 KV 的对象是"被 forward 的 token",不是被产出的那个
        </Tip>
        <Tip at={140}>
          forward 的唯一目的是"拿到下一个候选的分布" —— 选出{" "}
          <M tex="d_5" color={THEME.muted} /> 后,树里已经没有"下一个"的位置了 →
          <span style={{ color: BAD }}>
            {" "}循环在这里直接 break,不再 forward;
            <M tex="d_5" color={BAD} /> 的 KV 由 verify 之后的 draft_extend 兜底
          </span>
        </Tip>
      </SceneBody>
    </AbsoluteFill>
  );
};

// ---------------- scene 5: verify ----------------
const Verify: React.FC = () => {
  const frame = useCurrentFrame();
  const chain = [1, 2, 3, 4, 5];
  const tWritten = frame > 60;
  const accepted = (i: number) => i < 3 && frame > 130;
  const rejected = (i: number) => i >= 3 && frame > 160;
  const bonusY = interpolate(popIn(frame, 210), [0, 1], [40, 0]);
  return (
    <AbsoluteFill>
      <Title text="第 4 步:verify —— 一次 forward,6 个位置一起验证" top={120} />
      <SceneBody>
        <div style={{ display: "flex", gap: 12, alignItems: "flex-start" }}>
          <Slot
            token="巴黎"
            target={tWritten ? "yes" : "no"}
            draft="pending"
            tone={ROOT}
            scale={0.75}
            note="root,当轮拿到 T"
          />
          {chain.map((n, i) => (
            <Slot
              key={n}
              token={DT(n, 0.75)}
              target={tWritten ? "yes" : "no"}
              draft={i < 4 ? "yes" : "no"}
              ring={accepted(i) ? OK : undefined}
              faded={rejected(i) ? 0.3 : 1}
              tone={rejected(i) ? BAD : undefined}
              note={rejected(i) ? "被拒 → slot 释放" : accepted(i) ? "接受" : undefined}
              scale={0.75}
            />
          ))}
          <div style={{ transform: `translateY(${bonusY}px)` }}>
            <Slot token="," target="no" draft="no" tone={BONUS} scale={0.75} note="bonus" />
          </div>
        </div>
        <Tip at={70}>
          ① 一次 forward 写完 <span style={{ color: OK }}>全部 6 个位置</span> 的 target KV,
          然后才发现只接受前 3 个 —— "全写再筛"是 target 的模式
        </Tip>
        <Tip at={170}>
          ② 在 <M tex="d_3" color={THEME.muted} /> 位置的 logits 上采样出 bonus "," ——
          <span style={{ color: THEME.yellow }}>
            {" "}它不在这次 forward 的输入里,本轮没人 forward 过它
          </span>
        </Tip>
      </SceneBody>
    </AbsoluteFill>
  );
};

// ---------------- scene 6: draft extend ----------------
const DraftExtend: React.FC = () => {
  const frame = useCurrentFrame();
  const patched = frame > 45;
  return (
    <AbsoluteFill>
      <Title text="第 5 步:draft_extend 回填 —— 但只补得上 D,补不上 T" top={120} />
      <SceneBody>
        <div style={{ display: "flex", gap: 14 }}>
          <Slot token="prompt" target="yes" draft="yes" faded={0.55} scale={0.8} />
          <Slot token="巴黎" target="yes" draft="pending" scale={0.8} note="D 由本轮补" />
          <Slot token={DT(1, 0.8)} target="yes" draft="yes" scale={0.8} />
          <Slot token={DT(2, 0.8)} target="yes" draft="yes" scale={0.8} />
          <Slot token={DT(3, 0.8)} target="yes" draft="yes" scale={0.8} />
          <div style={{ transform: patched ? "scale(1.06)" : "scale(1)" }}>
            <Slot
              token=","
              target="no"
              draft={patched ? "yes" : "no"}
              tone={BONUS}
              scale={0.8}
              note={
                patched
                  ? "D 补上了,T 仍然没人算"
                  : undefined
              }
            />
          </div>
        </div>
        <Tip at={55}>
          verify 之后同一轮,draft_extend 把接受的 token 和 bonus 重新过一遍 draft 模型 →
          <span style={{ color: OK }}> bonus 的 D 补上了</span>
        </Tip>
        <Tip at={125}>
          但 "," 的 <span style={{ color: BAD }}>target KV 没有任何机制能补</span>:
          它要拿到 T 只能作为下一轮 verify 的 root 被 forward ——
          而请求此刻已经结束,没有下一轮
        </Tip>
        <Tip at={195} color={THEME.yellow}>
          末尾 slot 定格为 <span style={{ color: OK }}>D ✓</span> +{" "}
          <span style={{ color: BAD }}>T ✗</span> —— 树只有一份 slot 列表,按短板截
        </Tip>
      </SceneBody>
    </AbsoluteFill>
  );
};

// ---------------- scene 7: tree insert ----------------
const PairArc: React.FC<{
  left: number;
  width: number;
  label: string;
  top: number;
}> = ({ left, width, label, top }) => (
  <div
    style={{
      position: "absolute",
      left,
      width,
      top,
      borderTop: `3px solid ${PAIR}`,
      borderRadius: 10,
      textAlign: "center",
      paddingTop: 6,
      fontSize: 18,
      color: PAIR,
      fontFamily: THEME.fontFamilyMono,
    }}
  >
    {label}
  </div>
);

const TreeInsert: React.FC = () => {
  const frame = useCurrentFrame();
  const slide = interpolate(popIn(frame, 20), [0, 1], [-30, 0]);
  return (
    <AbsoluteFill>
      <Title text="第 6 步:写入 radix tree" top={120} />
      <SceneBody>
        <div style={{ fontSize: 26, color: THEME.muted }}>
          fill_ids = [prompt …, 巴黎,{" "}
          <M tex="d_1, d_2, d_3" color={THEME.muted} /> , ] —— 末尾的 "," 永远不出树
        </div>
        {(() => {
          // 括号弧线与 token 框共用同一套格子坐标,保证一一对应
          const cells = [
            { label: "prompt", w: 150 },
            { label: "巴黎", w: 96 },
            { label: "d₁", w: 76 },
            { label: "d₂", w: 76 },
            { label: "d₃", w: 76 },
            { label: ",", w: 76 },
          ];
          const gap = 10;
          const lefts: number[] = [];
          let acc = 0;
          cells.forEach((c) => {
            lefts.push(acc);
            acc += c.w + gap;
          });
          const total = acc - gap;
          const pairs = [
            "(…, 巴黎)",
            "(巴黎, d₁)",
            "(d₁, d₂)",
            "(d₂, d₃)",
            "(d₃, ,)",
          ];
          return (
            <div style={{ transform: `translateX(${slide}px)` }}>
              <div style={{ position: "relative", height: 150, width: total, margin: "0 auto" }}>
                {pairs.map((label, j) => (
                  <PairArc
                    key={label}
                    left={lefts[j]}
                    width={lefts[j + 1] + cells[j + 1].w - lefts[j]}
                    label={label}
                    top={114 - j * 28}
                  />
                ))}
              </div>
              <div style={{ display: "flex", justifyContent: "center" }}>
                <div style={{ display: "flex", gap }}>
                  {cells.map((c, i) => (
                    <div
                      key={i}
                      style={{
                        width: c.w,
                        display: "flex",
                        justifyContent: "center",
                        alignItems: "flex-start",
                      }}
                    >
                      {i === 0 ? (
                        <Slot token="prompt" target="yes" draft="yes" scale={0.72} faded={0.55} />
                      ) : i === 1 ? (
                        <Slot token="巴黎" target="yes" draft="yes" tone={OK} scale={0.72} />
                      ) : i === 2 ? (
                        <Slot token="d₁" target="yes" draft="yes" scale={0.72} />
                      ) : i === 3 ? (
                        <Slot token="d₂" target="yes" draft="yes" scale={0.72} />
                      ) : i === 4 ? (
                        <Slot token="d₃" target="yes" draft="yes" scale={0.72} />
                      ) : (
                        <Slot
                          token=","
                          target="no"
                          draft="yes"
                          tone={BONUS}
                          dashed
                          scale={0.72}
                          note="slot 不出树"
                        />
                      )}
                    </div>
                  ))}
                </div>
              </div>
            </div>
          );
        })()}
        <Tip at={80}>
          树的统一不变量:<M tex="n" color={PAIR} /> 个 token →{" "}
          <M tex="n-1" color={PAIR} /> 个 bigram 单元{" "}
          <M tex="(t_j,\ t_{j+1})" color={PAIR} /> → value 只挂{" "}
          <M tex="n-1" color={PAIR} /> 个 slot
        </Tip>
        <Tip at={150}>
          树不判断"你的末尾齐不齐"——每轮提交序列的末尾必然有一个 target KV 属于下一轮的
          token,统一少存一个是唯一安全规则
        </Tip>
      </SceneBody>
    </AbsoluteFill>
  );
};

// ---------------- scene 8: request B ----------------
const PanelSingle: React.FC = () => {
  const frame = useCurrentFrame();
  const err = frame > 75;
  return (
    <div
      style={{
        flex: 1,
        background: THEME.crust,
        border: `2px solid ${err ? BAD : THEME.border}`,
        borderRadius: 16,
        padding: 28,
        display: "flex",
        flexDirection: "column",
        gap: 16,
      }}
    >
      <div style={{ fontSize: 32, color: BAD, fontWeight: 700 }}>单 token 键</div>
      <div style={{ fontSize: 24, color: THEME.muted }}>B 的前缀覆盖 A 的全部 fill_ids</div>
      <div style={{ display: "flex", gap: 8, opacity: popIn(frame, 25) }}>
        <Slot token="prompt" target="yes" draft="yes" faded={0.55} scale={0.62} />
        <Slot token="巴黎" target="yes" draft="yes" scale={0.62} />
        <Slot token={DT(1, 0.62)} target="yes" draft="yes" scale={0.62} />
        <Slot token={DT(2, 0.62)} target="yes" draft="yes" scale={0.62} />
        <Slot token={DT(3, 0.62)} target="yes" draft="yes" scale={0.62} />
        <Slot token="," target="no" draft="yes" tone={BAD} scale={0.62} note="T✗ 空壳也被交出" />
      </div>
      <div
        style={{
          opacity: range(frame, 75, 90),
          fontSize: 26,
          color: BAD,
          fontWeight: 700,
          border: `2px solid ${BAD}`,
          borderRadius: 10,
          padding: "12px 16px",
        }}
      >
        ✗ B 的 target attention 读到没有 KV 的 slot → 输出算错
      </div>
    </div>
  );
};

const PanelBigram: React.FC = () => {
  const frame = useCurrentFrame();
  const ok = frame > 100;
  return (
    <div
      style={{
        flex: 1,
        background: THEME.crust,
        border: `2px solid ${ok ? OK : THEME.border}`,
        borderRadius: 16,
        padding: 28,
        display: "flex",
        flexDirection: "column",
        gap: 16,
      }}
    >
      <div style={{ fontSize: 32, color: OK, fontWeight: 700 }}>bigram 键</div>
      <div style={{ fontSize: 24, color: THEME.muted }}>
        <M tex="n{+}1" fontSize={24} color={THEME.muted} /> 个 token 只有{" "}
        <M tex="n" fontSize={24} color={THEME.muted} /> 个单元,只交出{" "}
        <M tex="n" fontSize={24} color={THEME.muted} /> 个 slot
      </div>
      <div style={{ display: "flex", gap: 8, opacity: popIn(frame, 45) }}>
        <Slot token="prompt" target="yes" draft="yes" faded={0.55} scale={0.62} />
        <Slot token="巴黎" target="yes" draft="yes" scale={0.62} />
        <Slot token={DT(1, 0.62)} target="yes" draft="yes" scale={0.62} />
        <Slot token={DT(2, 0.62)} target="yes" draft="yes" scale={0.62} />
        <Slot token={DT(3, 0.62)} target="yes" draft="yes" scale={0.62} />
        <Slot token="," target="no" draft="yes" tone={BONUS} dashed scale={0.62} note="停在它前面" />
      </div>
      <div
        style={{
          opacity: range(frame, 100, 115),
          fontSize: 26,
          color: OK,
          fontWeight: 700,
          border: `2px solid ${OK}`,
          borderRadius: 10,
          padding: "12px 16px",
        }}
      >
        ✓ 末尾由 B 自己重算(反正要算边界 hidden 喂 draft)→ 正确
      </div>
    </div>
  );
};

const RequestB: React.FC = () => (
  <AbsoluteFill>
    <Title text="第 7 步:请求 B 到来(多轮对话,prompt 覆盖 A 的全部历史)" top={120} />
    <SceneBody>
      <div style={{ display: "flex", gap: 28, alignItems: "stretch", width: "100%" }}>
        <PanelSingle />
        <PanelBigram />
      </div>
      <Tip at={125}>
        同一批 slot,差别只在树怎么解释"命中了多长" —— bigram 把"末尾必缺一块"编码成了 key
        的定义
      </Tip>
    </SceneBody>
  </AbsoluteFill>
);

// ---------------- scene 9: outro ----------------
const Outro: React.FC = () => (
  <AbsoluteFill style={{ justifyContent: "center", padding: "0 140px" }}>
    <div style={{ display: "flex", flexDirection: "column", gap: 34 }}>
      <div
        style={{
          fontSize: 48,
          fontWeight: 700,
          color: THEME.blue,
          opacity: popIn(useCurrentFrame(), 0),
        }}
      >
        一句话总结
      </div>
      <div
        style={{
          fontSize: 28,
          color: THEME.subtle,
          lineHeight: 1.6,
          opacity: range(useCurrentFrame(), 20, 36),
        }}
      >
        每轮提交的序列 = [接受的候选 …, bonus],而 bonus 是 verify 的输出:它的 target KV
        由定义属于下一轮。请求随时可能结束,所以提交序列的末尾永远有一个 target KV 缺席的 token。
      </div>
      <div
        style={{
          fontSize: 28,
          color: THEME.subtle,
          lineHeight: 1.6,
          opacity: range(useCurrentFrame(), 45, 60),
        }}
      >
        树的对策:<M tex="n" fontSize={28} color={THEME.subtle} /> 个 token →{" "}
        <M tex="n-1" fontSize={28} color={PAIR} /> 个 bigram 单元 →{" "}
        <M tex="n-1" fontSize={28} color={PAIR} /> 个 slot
        。单 token 键的 key/value 一一对应,这个"-1"没有地方写;bigram 把它变成了 key 定义本身。
      </div>
      <div
        style={{
          fontSize: 22,
          color: THEME.muted,
          fontFamily: THEME.fontFamilyMono,
          opacity: range(useCurrentFrame(), 70, 84),
        }}
      >
        sglang: mem_cache/radix_cache.py · speculative/eagle_worker_v2.py
      </div>
    </div>
  </AbsoluteFill>
);

const TAX = THEME.yellow;
const GRAY = THEME.border;
const matchStepAt = (i: number) => 140 + i * 44;

type ChainNode = {
  label: string;
  kv: boolean; // 树上已有 KV?
  note?: string;
  dashed?: boolean;
  wide?: number;
};

const MatchKVNode: React.FC<{
  x: number;
  label: React.ReactNode;
  kv: boolean;
  appear: number;
  dashed?: boolean;
  wide?: number;
  sub?: React.ReactNode;
}> = ({ x, label, kv, appear, dashed, wide = 110, sub }) => {
  const frame = useCurrentFrame();
  const s = popIn(frame, appear, 12);
  const tone = kv ? OK : BAD;
  return (
    <div
      style={{
        position: "absolute",
        left: x,
        top: 360,
        transform: `scale(${0.7 + 0.3 * s})`,
        opacity: s,
        width: wide,
        textAlign: "center",
      }}
    >
      <div
        style={{
          padding: "12px 8px",
          background: kv ? THEME.mantle : THEME.crust,
          border: `2px ${dashed ? "dashed" : "solid"} ${tone}`,
          borderRadius: 12,
          fontSize: 26,
          fontFamily: THEME.fontFamilyMono,
          color: kv ? OK : BAD,
        }}
      >
        {label}
      </div>
      {sub ? (
        <div
          style={{
            marginTop: 8,
            fontSize: 17,
            fontFamily: THEME.fontFamilyMono,
            color: kv ? THEME.muted : TAX,
          }}
        >
          {sub}
        </div>
      ) : null}
    </div>
  );
};

const MatchArrow: React.FC<{ x1: number; x2: number; appear: number }> = ({
  x1,
  x2,
  appear,
}) => {
  const frame = useCurrentFrame();
  const on = range(frame, appear, appear + 8);
  return (
    <svg
      width={x2 - x1 + 4}
      height={30}
      style={{ position: "absolute", left: x1, top: 372 }}
    >
      <defs>
        <marker
          id={`ah-${x1}`}
          markerWidth="10"
          markerHeight="10"
          refX="9"
          refY="3"
          orient="auto"
        >
          <path d="M0,0 L9,3 L0,6 Z" fill={GRAY} />
        </marker>
      </defs>
      <line
        x1={0}
        y1={15}
        x2={x2 - x1 - 2}
        y2={15}
        stroke={GRAY}
        strokeWidth={3}
        markerEnd={`url(#ah-${x1})`}
        opacity={on}
      />
    </svg>
  );
};

const MatchLegend: React.FC<{ top: number }> = ({ top }) => (
  <div
    style={{
      position: "absolute",
      top,
      left: 0,
      right: 0,
      display: "flex",
      justifyContent: "center",
      gap: 60,
      fontSize: 23,
      fontFamily: THEME.fontFamilyMono,
    }}
  >
    <span style={{ color: OK }}>■ 绿:树上已有 KV(命中,直接复用)</span>
    <span style={{ color: BAD }}>■ 红:树上没有(本请求自己算)</span>
  </div>
);

const MatchNote: React.FC<{
  children: React.ReactNode;
  color?: string;
  at: number;
  top: number;
}> = ({ children, color = THEME.muted, at, top }) => {
  const frame = useCurrentFrame();
  return (
    <div
      style={{
        position: "absolute",
        left: 0,
        right: 0,
        top,
        textAlign: "center",
        fontSize: 25,
        color,
        lineHeight: 1.55,
        opacity: range(frame, at, at + 14),
      }}
    >
      {children}
    </div>
  );
};

const MatchSlotRow: React.FC<{
  lit: boolean[];
  failCell?: number;
  top: number;
  label: string;
  color: string;
}> = ({ lit, failCell = -1, top, label, color }) => {
  const cells = ["prompt…", "巴黎", "d₁", "d₂", "d₃"];
  return (
    <div style={{ position: "absolute", left: 0, right: 0, top }}>
      <div
        style={{
          position: "absolute",
          left: 300,
          top: 8,
          fontSize: 23,
          color,
          fontFamily: THEME.fontFamilyMono,
        }}
      >
        {label}
      </div>
      <div style={{ position: "absolute", left: 560, display: "flex", gap: 10 }}>
        {cells.map((c, i) => (
          <div
            key={i}
            style={{
              width: 120,
              padding: "10px 0",
              textAlign: "center",
              background: THEME.crust,
              border: `2px solid ${
                lit[i] ? OK : failCell === i ? TAX : THEME.border
              }`,
              borderRadius: 10,
              fontSize: 22,
              fontFamily: THEME.fontFamilyMono,
              color: lit[i] ? OK : failCell === i ? TAX : THEME.muted,
            }}
          >
            {c}
            {lit[i] ? " ✓" : failCell === i ? " 扣" : ""}
          </div>
        ))}
        <div
          style={{
            padding: "10px 0 10px 24px",
            fontSize: 26,
            fontFamily: THEME.fontFamilyMono,
            color,
          }}
        >
          复用 {lit.filter(Boolean).length} 个 slot
        </div>
      </div>
    </div>
  );
};

const MATCH_CHAIN_SINGLE: ChainNode[] = [
  { label: "prompt…", kv: true, wide: 130 },
  { label: "巴黎", kv: true },
  { label: "d₁", kv: true },
  { label: "d₂", kv: true },
  { label: "d₃", kv: true },
  { label: "▁", kv: false },
  { label: "q₁…", kv: false, dashed: true },
];

const MatchSingleScene: React.FC = () => {
  const frame = useCurrentFrame();
  const lit = MATCH_CHAIN_SINGLE.map((_, i) => frame >= matchStepAt(i));
  return (
    <AbsoluteFill>
      <Title text="单 token 键:每个 token 一个节点,匹配到谁就复用谁的 KV" top={110} />
      <MatchLegend top={250} />
      {MATCH_CHAIN_SINGLE.map((n, i) => (
        <React.Fragment key={i}>
          {i > 0 ? (
            <MatchArrow
              x1={160 + i * 172 + (i === 0 ? 130 : 110) + 2}
              x2={160 + (i + 1) * 172 - 2}
              appear={matchStepAt(i)}
            />
          ) : null}
          <MatchKVNode
            x={160 + i * 172}
            label={n.label}
            kv={n.kv}
            dashed={n.dashed}
            wide={n.wide}
            appear={matchStepAt(i)}
            sub={i === 5 ? "树上没有 → 从这里起重算" : undefined}
          />
        </React.Fragment>
      ))}
      <MatchSlotRow lit={lit.slice(0, 5)} label="单 token:" color={THEME.blue} top={640} />
      <MatchNote at={matchStepAt(5) + 12} top={760}>
        查询 token 逐个下行,绿色节点在树里都有 KV,全部复用;
        ▁ 在树里没有对应孩子 → 红色,它和之后的内容由本请求自己算
      </MatchNote>
    </AbsoluteFill>
  );
};

// ---------------- scene 2: bigram 键,链式匹配 ----------------
const MATCH_CHAIN_BIGRAM = [
  { pair: "(…, 巴黎)", rel: "释放 slot(prompt尾)", kv: true },
  { pair: "(巴黎, d₁)", rel: "释放 slot(巴黎)", kv: true },
  { pair: "(d₁, d₂)", rel: "释放 slot(d₁)", kv: true },
  { pair: "(d₂, d₃)", rel: "释放 slot(d₂)", kv: true },
  { pair: "(d₃, ▁)", rel: "slot(d₃) 被扣押", kv: false },
];

const MatchBigramScene: React.FC = () => {
  const frame = useCurrentFrame();
  const lit = MATCH_CHAIN_BIGRAM.map((_, i) => frame >= matchStepAt(i));
  return (
    <AbsoluteFill>
      <Title
        text="bigram 键:每个 token 对一个节点,匹配节点释放**前一个** token 的 KV"
        top={110}
      />
      <MatchLegend top={250} />
      {MATCH_CHAIN_BIGRAM.map((n, i) => (
        <React.Fragment key={i}>
          {i > 0 ? (
            <MatchArrow
              x1={110 + i * 226 + 176 + 2}
              x2={110 + (i + 1) * 226 - 2}
              appear={matchStepAt(i)}
            />
          ) : null}
          <MatchKVNode
            x={110 + i * 226}
            label={
              i === 4 ? (
                <>
                  <span style={{ color: OK }}>(</span>
                  <span style={{ color: OK }}>d₃</span>
                  <span style={{ color: THEME.muted }}>, </span>
                  <span style={{ color: BAD }}>▁</span>
                  <span style={{ color: OK }}>)</span>
                </>
              ) : (
                n.pair
              )
            }
            kv={n.kv}
            wide={176}
            appear={matchStepAt(i)}
            sub={i === 4 ? "单元不在树上 → slot(d₃) 被扣押" : n.rel}
          />
        </React.Fragment>
      ))}
      <MatchSlotRow
        lit={lit.slice(0, 5)}
        failCell={frame >= matchStepAt(4) ? 4 : -1}
        label="bigram:"
        color={THEME.mauve}
        top={640}
      />
      <MatchNote at={matchStepAt(4) + 12} top={760} color={TAX}>
        节点 = 相邻 token 对(重叠配对):匹配 (d₂, d₃) 释放 d₂ 的 KV。代码里
        matched = 匹配到的 raw token 数 − 1(radix_cache.py :214)—— d₃ 这个 token
        本身已匹配(左半绿),但作为"最后一个已匹配 token"它的 slot 不释放(黄),复用少一个
      </MatchNote>
    </AbsoluteFill>
  );
};

// ---------------- scene 3: 对比 ----------------
const MatchCompareScene: React.FC = () => {
  const frame = useCurrentFrame();
  return (
    <AbsoluteFill>
      <Title text="同一条链,复用差一个 slot" top={110} />
      <div
        style={{
          position: "absolute",
          top: 300,
          left: 0,
          right: 0,
          display: "flex",
          justifyContent: "center",
          gap: 60,
        }}
      >
        <div
          style={{
            background: THEME.crust,
            border: `2px solid ${THEME.blue}`,
            borderRadius: 16,
            padding: 28,
            width: 640,
          }}
        >
          <div style={{ fontSize: 30, color: THEME.blue, marginBottom: 16 }}>
            单 token 键
          </div>
          <div style={{ fontSize: 24, color: THEME.muted, lineHeight: 1.6 }}>
            节点 = token。绿色链走 5 步,▁ 红灯停。
            <span style={{ color: OK }}> 复用 5 个 slot,从 ▁ 起重算</span>
          </div>
        </div>
        <div
          style={{
            background: THEME.crust,
            border: `2px solid ${THEME.mauve}`,
            borderRadius: 16,
            padding: 28,
            width: 640,
          }}
        >
          <div style={{ fontSize: 30, color: THEME.mauve, marginBottom: 16 }}>
            bigram 键
          </div>
          <div style={{ fontSize: 24, color: THEME.muted, lineHeight: 1.6 }}>
            节点 = token 对。每个节点只释放前一个 token 的 KV,
            最后一个共同 token 的 KV 被它自己参与的最后一个节点扣押 →
            <span style={{ color: TAX }}> 复用 4 个,从 d₃ 起重算</span>
          </div>
        </div>
      </div>
      <div
        style={{
          position: "absolute",
          top: 620,
          left: 0,
          right: 0,
          textAlign: "center",
          fontSize: 34,
          color: TAX,
          fontFamily: THEME.fontFamilyMono,
          opacity: range(frame, 90, 104),
        }}
      >
        分叉税 = 1 token / 每个分叉点
      </div>
      <MatchNote at={140} top={740}>
        纯延长查询(多轮对话)分叉点即边界,边界本来就要重算 → 税 ≈ 0;
        范围内分叉(best-of-n、对话树)每个分叉点付 1 个 token ——
        这是买"空 slot 永不进树"这个结构保证的保费
      </MatchNote>
    </AbsoluteFill>
  );
};


// ---------------- main ----------------
const seq = (from: number, duration: number, Comp: React.FC, name: string) => (
  <Sequence from={from} durationInFrames={duration} name={name}>
    <Comp />
  </Sequence>
);

export const EagleCacheBigram: React.FC = () => {
  return (
    <AbsoluteFill style={{ background: THEME.bg, color: THEME.fg, fontFamily: THEME.fontFamily }}>
      {seq(0, 100, Intro, "intro")}
      {seq(100, 130, Prefill, "prefill")}
      {seq(230, 170, T1Sampled, "t1-sampled")}
      {seq(400, 330, DraftChain, "draft-chain")}
      {seq(730, 380, Verify, "verify")}
      {seq(1110, 300, DraftExtend, "draft-extend")}
      {seq(1410, 280, TreeInsert, "tree-insert")}
      {seq(1690, 300, RequestB, "request-b")}
      {seq(1990, 160, Outro, "outro")}
      {seq(2150, 480, MatchSingleScene, "match-single-token")}
      {seq(2630, 480, MatchBigramScene, "match-bigram")}
      {seq(3110, 220, MatchCompareScene, "match-compare")}
    </AbsoluteFill>
  );
};
