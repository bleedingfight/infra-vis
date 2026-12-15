import React from "react";
import { AbsoluteFill, interpolate, useVideoConfig } from "remotion";
import { useCurrentFrame } from "remotion";
import { THEME } from "../../../../lib/theme";
import { ease, range } from "../../../../lib/motion";

// ================================================================ 数据

/**
 * 两个 case：
 *  - Case A：全 warp 32 线程活跃（mask = 0xffffffff），data = lane*2，pred = data > 10
 *      → lanes 0..5 pred=0，lanes 6..31 pred=1，ballot = 0xFFFFFFC0，count = 26
 *  - Case B：divergent 分支——lane ≥ 8 已提前 return，只剩 8 线程活跃
 *      （mask = __activemask() = 0x000000FF）
 *      → lanes 6,7 pred=1，lanes 8..31 虽 data>10 但已退出不参与
 *      → ballot = 0x000000C0，count = 2
 */
const LANES = 32;

// Case A：lane -> pred（data = lane*2 > 10 → lane ≥ 6）
const predA = (lane: number) => (lane * 2 > 10 ? 1 : 0);
// Case B：仅 lane < 8 活跃
const activeB = (lane: number) => lane < 8;
const predB = (lane: number) => (activeB(lane) && lane * 2 > 10 ? 1 : 0);

const ballotA = (lane: number) => predA(lane); // bit = pred
const ballotB = (lane: number) => (activeB(lane) ? predB(lane) : 0);

const hexMask = (f: (l: number) => number) =>
  "0x" +
  Array.from({ length: 8 }, (_, i) => {
    let nib = 0;
    for (let b = 0; b < 4; b++) if (f(i * 4 + b)) nib |= 1 << b;
    return nib.toString(16).toUpperCase();
  }).join("");

const BALLOT_A = hexMask(ballotA); // 0xFFFFFFC0
const BALLOT_B = hexMask(ballotB); // 0x000000C0
const COUNT_A = Array.from({ length: LANES }, (_, l) => predA(l)).reduce(
  (a: number, b) => a + b,
  0,
);
const COUNT_B = Array.from({ length: LANES }, (_, l) => predB(l)).reduce(
  (a: number, b) => a + b,
  0,
);

// ================================================================ 时间轴

const T = {
  intro: 0, // 片头：标题 + mask/predicate 概念说明
  aEnter: 60, // Case A 开始
  aData: 120, // 32 个 lane 格子入场，显示 data 值
  aPred: 330, // 每个 lane 亮出 predicate（0/1）
  aBallot: 480, // 谓词飞入 ballot 寄存器，形成 32 位掩码
  aCount: 620, // __popc 计数
  aEnd: 740,
  bEnter: 800, // Case B 开始
  bData: 860,
  bPred: 1040,
  bBallot: 1160,
  bCount: 1290,
};
const DURATION = 1600;

// ================================================================ 代码语法高亮

const KEYWORDS = new Set(["unsigned", "int", "if", "return", "void", "while", "for"]);
const BUILTINS = new Set([
  "__ballot_sync",
  "__popc",
  "__activemask",
  "data",
  "lane",
]);
const NUM_RE = /^(0x[0-9a-fA-F]+|\d+)(?![\w])/;

type Tok = { text: string; color: string; italic?: boolean };

/** 极简 CUDA 语法高亮：注释 / 关键字 / intrinsic / 数字 / 默认 */
const hlLine = (line: string): Tok[] => {
  const toks: Tok[] = [];
  // 注释整体一段
  const ci = line.indexOf("//");
  let code = ci >= 0 ? line.slice(0, ci) : line;
  const comment = ci >= 0 ? line.slice(ci) : "";

  const pushDefault = (seg: string) => {
    let rest = seg;
    while (rest.length > 0) {
      const m = rest.match(/^([A-Za-z_][\w]*|0[xX][0-9a-fA-F]+|\d+|\s+|[^\w\s]+)/);
      if (!m) break;
      const t = m[0];
      if (/^[A-Za-z_]/.test(t)) {
        if (KEYWORDS.has(t)) toks.push({ text: t, color: THEME.mauve });
        else if (BUILTINS.has(t)) toks.push({ text: t, color: THEME.blue });
        else if (/^__\w+/.test(t)) toks.push({ text: t, color: THEME.blue });
        else toks.push({ text: t, color: THEME.fg });
      } else if (NUM_RE.test(t)) {
        toks.push({ text: t, color: THEME.peach });
      } else if (/^\s+$/.test(t)) {
        toks.push({ text: t, color: THEME.fg });
      } else {
        toks.push({ text: t, color: THEME.subtle });
      }
      rest = rest.slice(t.length);
    }
  };
  pushDefault(code);
  if (comment) toks.push({ text: comment, color: THEME.muted, italic: true });
  return toks;
};

const Code: React.FC<{
  lines: string[];
  x: number;
  y: number;
  highlight?: number[];
  opacity?: number;
}> = ({ lines, x, y, highlight = [], opacity = 1 }) => (
  <pre
    style={{
      position: "absolute",
      left: x,
      top: y,
      fontFamily: THEME.fontFamilyMono,
      fontSize: 21,
      lineHeight: "32px",
      margin: 0,
      whiteSpace: "pre",
      opacity,
      padding: "14px 18px",
      borderRadius: 12,
      background: THEME.mantle,
      border: `1px solid ${THEME.border}`,
    }}
  >
    {lines.map((l, i) => (
      <div
        key={i}
        style={{
          background: highlight.includes(i) ? "rgba(138,170,238,0.16)" : "transparent",
          borderRadius: 4,
          padding: "0 6px",
        }}
      >
        {hlLine(l).map((t, j) => (
          <span key={j} style={{ color: t.color, fontStyle: t.italic ? "italic" : "normal" }}>
            {t.text}
          </span>
        ))}
      </div>
    ))}
  </pre>
);

// ================================================================ 子组件

/** 单个 lane 的格子：显示 data、predicate、在 ballot 位上的状态 */
const LaneCell: React.FC<{
  lane: number;
  data: number;
  pred: number | null; // null = 未显示
  active: boolean; // 是否在 mask 中
  showExit: boolean; // Case B：显示"已退出"标记
  x: number;
  y: number;
  ballotBit: number; // 该 lane 在 ballot 中的位（0/1）
  ballotReveal: number; // 0..1 位飞入进度
}> = ({ data, pred, active, showExit, x, y, ballotBit, ballotReveal }) => {
  const notInMask = showExit && !active;
  const lit = ballotReveal > 0.5 && ballotBit === 1;
  const cellBorder = notInMask
    ? THEME.dead
    : lit
      ? THEME.green
      : THEME.border;
  return (
    <div
      style={{
        position: "absolute",
        left: x,
        top: y,
        width: 34,
        height: 44,
        borderRadius: 7,
        background: notInMask
          ? "transparent"
          : pred === 1
            ? "rgba(166,209,137,0.22)"
            : THEME.surface,
        border: `1.5px solid ${cellBorder}`,
        display: "flex",
        flexDirection: "column",
        alignItems: "center",
        justifyContent: "center",
        fontFamily: THEME.fontFamilyMono,
        opacity: notInMask ? 0.5 : 1,
      }}
    >
      {/* 上行：data 值，全程常显 */}
      <div
        style={{
          fontSize: 12,
          lineHeight: "14px",
          color: notInMask ? THEME.dead : THEME.subtle,
        }}
      >
        {data}
      </div>
      {/* 下行：predicate 出现后显示 0/1，之前显示 data 占位 */}
      <div
        style={{
          fontSize: 14,
          lineHeight: "16px",
          fontWeight: 700,
          color: notInMask ? THEME.dead : pred === 1 ? THEME.green : pred === 0 ? THEME.muted : THEME.fg,
        }}
      >
        {pred === null ? "·" : pred}
      </div>
    </div>
  );
};

// ================================================================ Case 组件

const CaseScene: React.FC<{
  title: string;
  maskLabel: string;
  exitAtLane: number | null; // Case B: 8；Case A: null
  tData: number;
  tPred: number;
  tBallot: number;
  tCount: number;
  ballotHex: string;
  count: number;
  codeLines: string[];
  highlightLines: number[];
}> = ({
  title,
  maskLabel,
  exitAtLane,
  tData,
  tPred,
  tBallot,
  tCount,
  ballotHex,
  count,
  codeLines,
  highlightLines,
}) => {
  const frame = useCurrentFrame();

  const pTitle = range(frame, tData - 50, tData - 20);
  const pCells = ease(frame, tData, tData + 50);
  const pPred = ease(frame, tPred, tPred + 60);
  const pBallot = ease(frame, tBallot, tBallot + 80);
  const pCount = range(frame, tCount, tCount + 40);

  // predicate 错峰点亮
  const predIn = (lane: number) => ease(frame, tPred + lane * 1.2, tPred + lane * 1.2 + 18);
  // ballot 位错峰点亮（高位先入）
  const bitIn = (lane: number) =>
    ease(frame, tBallot + (LANES - 1 - lane) * 2.0, tBallot + (LANES - 1 - lane) * 2.0 + 18);

  const cellW = 34, gap = 2.8;
  const gridW = LANES * (cellW + gap) - gap;
  const x0 = 640 - gridW / 2;
  const gridY = 372; // 线程格子所在 y（在代码下方，留足代码块空间）

  const bitVal = (lane: number) => (exitAtLane === null ? ballotA(lane) : ballotB(lane));
  const predVal = (lane: number) =>
    predIn(lane) > 0.05 ? (exitAtLane === null ? predA(lane) : predB(lane)) : null;
  const isActive = (lane: number) => exitAtLane === null || lane < (exitAtLane ?? 0);

  return (
    <AbsoluteFill>
      {/* 标题 */}
      <div
        style={{
          position: "absolute",
          top: 22,
          left: 0,
          right: 0,
          textAlign: "center",
          fontSize: 30,
          fontWeight: 800,
          color: THEME.fg,
          opacity: pTitle,
        }}
      >
        {title}
        <div
          style={{
            fontSize: 18,
            color: THEME.muted,
            marginTop: 4,
            fontFamily: THEME.fontFamilyMono,
          }}
        >
          {maskLabel}
        </div>
      </div>

      {/* 代码块：在上方 */}
      <Code lines={codeLines} x={110} y={108} opacity={pTitle} highlight={highlightLines} />

      {/* 32 个 lane 格子：在代码下方 */}
      <div style={{ position: "absolute", top: gridY, left: 0, right: 0 }}>
        {/* 上方分区标注 */}
        {/* Case B：右侧大括号标出退出区域 */}
        {exitAtLane !== null && (
          <div
            style={{
              position: "absolute",
              left: x0 + gridW + 14,
              top: -6,
              width: 30,
              height: (LANES - (exitAtLane ?? 0)) * (cellW + gap) - gap + 8,
              opacity: pCells,
            }}
          >
            {/* 用两个圆弧模拟大括号右半 } */}
            <svg width={30} height={(LANES - (exitAtLane ?? 0)) * (cellW + gap) - gap + 8}>
              <path
                d={`M 2 0 C 12 0 12 6 12 ${((LANES - (exitAtLane ?? 0)) * (cellW + gap) - gap) / 2 - 8} C 12 ${((LANES - (exitAtLane ?? 0)) * (cellW + gap) - gap) / 2 - 2} 18 ${((LANES - (exitAtLane ?? 0)) * (cellW + gap) - gap) / 2} 26 ${((LANES - (exitAtLane ?? 0)) * (cellW + gap) - gap) / 2} C 18 ${((LANES - (exitAtLane ?? 0)) * (cellW + gap) - gap) / 2} 12 ${((LANES - (exitAtLane ?? 0)) * (cellW + gap) - gap) / 2 + 2} 12 ${((LANES - (exitAtLane ?? 0)) * (cellW + gap) - gap) / 2 + 8} C 12 ${((LANES - (exitAtLane ?? 0)) * (cellW + gap) - gap) - 6 + 6} 12 ${((LANES - (exitAtLane ?? 0)) * (cellW + gap) - gap) - 0} 2 ${((LANES - (exitAtLane ?? 0)) * (cellW + gap) - gap)}`}
                fill="none"
                stroke={THEME.red}
                strokeWidth={2}
              />
            </svg>
            <div
              style={{
                position: "absolute",
                left: 32,
                top: ((LANES - (exitAtLane ?? 0)) * (cellW + gap) - gap) / 2 - 10,
                width: 130,
                fontSize: 12,
                color: THEME.red,
                whiteSpace: "nowrap",
              }}
            >
              已提前 return
              <br />
              不在 mask 中
            </div>
          </div>
        )}

        {/* Case A：整行居中标注 */}
        {exitAtLane === null && (
          <div
            style={{
              position: "absolute",
              left: x0,
              top: -24,
              width: gridW,
              height: 20,
              color: THEME.teal,
              fontSize: 12,
              textAlign: "center",
              opacity: pCells,
            }}
          >
            全部 32 个线程活跃 → mask = 0xffffffff
          </div>
        )}

        {Array.from({ length: LANES }, (_, lane) => (
          <LaneCell
            key={lane}
            lane={lane}
            data={lane * 2}
            pred={predVal(lane)}
            active={isActive(lane)}
            showExit={exitAtLane !== null}
            x={x0 + lane * (cellW + gap)}
            y={0}
            ballotBit={bitVal(lane)}
            ballotReveal={bitIn(lane)}
          />
        ))}
        {/* 映射说明：格子上行 = data[tid]，下行 = predicate */}
        <div
          style={{
            position: "absolute",
            left: x0,
            top: 78,
            width: gridW,
            textAlign: "center",
            fontSize: 13,
            fontFamily: THEME.fontFamilyMono,
            color: THEME.sapphire,
            opacity: pCells,
          }}
        >
          ↑ data[tid]（每线程寄存器数据）　↓ predicate
        </div>
        {Array.from({ length: LANES }, (_, lane) => (
          <div
            key={`lbl${lane}`}
            style={{
              position: "absolute",
              left: x0 + lane * (cellW + gap),
              top: 50,
              width: cellW,
              textAlign: "center",
              fontSize: 10,
              color: THEME.muted,
              fontFamily: THEME.fontFamilyMono,
              opacity: pCells * (exitAtLane !== null && !isActive(lane) ? 0.45 : 1),
            }}
          >
            {lane}
          </div>
        ))}
      </div>

      {/* ballot 寄存器 */}
      <div
        style={{
          position: "absolute",
          top: 488,
          left: 0,
          right: 0,
          textAlign: "center",
          opacity: pBallot,
        }}
      >
        <div style={{ fontSize: 16, color: THEME.blue, fontWeight: 700, marginBottom: 8 }}>
          ballot 寄存器（32 位）
        </div>
        <div
          style={{
            display: "inline-flex",
            gap: 3,
            padding: 10,
            borderRadius: 10,
            background: THEME.mantle,
            border: `1px solid ${THEME.border}`,
          }}
        >
          {Array.from({ length: LANES }, (_, lane) => {
            const v = bitVal(lane);
            const lit = bitIn(lane) > 0.5;
            return (
              <div
                key={lane}
                style={{
                  width: 21,
                  height: 28,
                  borderRadius: 5,
                  background: lit && v === 1 ? "rgba(166,209,137,0.3)" : THEME.crust,
                  border: `1px solid ${lit && v === 1 ? THEME.green : THEME.border}`,
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "center",
                  fontFamily: THEME.fontFamilyMono,
                  fontSize: 13,
                  color: lit ? (v === 1 ? THEME.green : THEME.muted) : "transparent",
                }}
              >
                {v}
              </div>
            );
          })}
        </div>
        <div
          style={{
            marginTop: 8,
            fontFamily: THEME.fontFamilyMono,
            fontSize: 24,
            color: THEME.green,
            fontWeight: 700,
          }}
        >
          = {ballotHex}
        </div>
      </div>

      {/* __popc 计数 */}
      <div
        style={{
          position: "absolute",
          top: 676,
          left: 0,
          right: 0,
          textAlign: "center",
          opacity: pCount,
        }}
      >
        <span style={{ fontFamily: THEME.fontFamilyMono, fontSize: 19, color: THEME.muted }}>
          __popc(ballot) =
        </span>
        <span
          style={{
            fontFamily: THEME.fontFamilyMono,
            fontSize: 42,
            color: THEME.peach,
            fontWeight: 800,
            marginLeft: 16,
          }}
        >
          {count}
        </span>
        <span style={{ fontSize: 15, color: THEME.muted, marginLeft: 14 }}>
          {exitAtLane === null
            ? "个线程 data > 10"
            : `个线程 data > 10（退出的 ${32 - (exitAtLane ?? 0)} 个即使 data > 10 也不计入）`}
        </span>
      </div>
    </AbsoluteFill>
  );
};

// ================================================================ 主组件

export const BallotVis: React.FC = () => {
  const frame = useCurrentFrame();

  const pIntro = range(frame, 0, 40);
  const aFade = range(frame, T.aEnter - 20, T.aEnter);
  const bFade = range(frame, T.bEnter + 20, T.bEnter + 50) * (1 - range(frame, DURATION - 160, DURATION - 120));

  const codeA = [
    "unsigned pred = data[tid] > 10;        // predicate：每线程各自的条件",
    "unsigned ballot = __ballot_sync(",
    "    0xffffffff,                        // mask：全员参与",
    "    pred);",
    "int count = __popc(ballot);            // 数出有多少个 1",
  ];
  const codeB = [
    "if (lane >= 8) return;                 // 提前退出：8..31 不在场",
    "unsigned ballot = __ballot_sync(",
    "    __activemask(),                    // mask：仅当前活跃者",
    "    data[tid] > 10);                   // predicate：退出者不投票",
    "int count = __popc(ballot);",
  ];

  return (
    <AbsoluteFill>
      {/* 片头 */}
      <AbsoluteFill style={{ opacity: pIntro * (1 - Math.min(1, frame / T.aEnter)) }}>
        <div style={{ position: "absolute", top: 240, left: 0, right: 0, textAlign: "center" }}>
          <div style={{ fontSize: 46, fontWeight: 800, color: THEME.fg }}>
            __ballot_sync 的两个参数
          </div>
          <div style={{ fontSize: 24, color: THEME.muted, marginTop: 26, lineHeight: 1.8 }}>
            <span style={{ color: THEME.blue }}>mask</span>
            ：谁有资格投票（参与资格，结构性的）
            <br />
            <span style={{ color: THEME.green }}>predicate</span>
            ：每个人投的是什么（每线程各自的数据判断）
          </div>
        </div>
      </AbsoluteFill>

      {/* Case A */}
      <AbsoluteFill style={{ opacity: aFade * (1 - range(frame, T.aEnd, T.aEnd + 40)) }}>
        <CaseScene
          title="Case A：全 warp 参与（32 个线程都在场）"
          maskLabel="mask = 0xffffffff　predicate = data > 10"
          exitAtLane={null}
          tData={T.aData}
          tPred={T.aPred}
          tBallot={T.aBallot}
          tCount={T.aCount}
          ballotHex={BALLOT_A}
          count={COUNT_A}
          codeLines={codeA}
          highlightLines={[0, 1, 2, 3]}
        />
      </AbsoluteFill>

      {/* Case B */}
      <AbsoluteFill style={{ opacity: bFade }}>
        <CaseScene
          title="Case B：divergent 分支，部分线程已退出"
          maskLabel="mask = __activemask() = 0x000000FF　退出者不投票"
          exitAtLane={8}
          tData={T.bData}
          tPred={T.bPred}
          tBallot={T.bBallot}
          tCount={T.bCount}
          ballotHex={BALLOT_B}
          count={COUNT_B}
          codeLines={codeB}
          highlightLines={[0, 3, 4, 5]}
        />
      </AbsoluteFill>

      {/* 片尾总结 */}
      <AbsoluteFill
        style={{
          opacity: range(frame, DURATION - 100, DURATION - 40),
          background: THEME.bg,
        }}
      >
        <div style={{ position: "absolute", top: 240, left: 0, right: 0, textAlign: "center" }}>
          <div style={{ fontSize: 38, fontWeight: 800, marginBottom: 30 }}>
            mask 管"谁到场"，predicate 管"怎么说"
          </div>
          <div style={{ fontSize: 22, color: THEME.subtle, lineHeight: 2 }}>
            结果位 i = mask 第 i 位（在场） AND lane i 自己的 predicate 非零（赞成）
            <br />
            mask 携带结构信息（必须覆盖全部活跃线程），predicate 携带数据信息（每线程独立求值）
          </div>
        </div>
      </AbsoluteFill>
    </AbsoluteFill>
  );
};
