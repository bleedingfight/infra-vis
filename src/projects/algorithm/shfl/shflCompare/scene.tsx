import React from "react";
import { AbsoluteFill } from "remotion";
import { useCurrentFrame } from "remotion";
import { THEME } from "../../../../lib/theme";
import { ease, range } from "../../../../lib/motion";

// ================================================================ 归约数据（程序化计算）

function reduceDown(init: number[], deltas: number[]): number[][] {
  const v = [...init];
  const snaps: number[][] = [];
  for (const d of deltas) {
    const old = [...v];
    for (let i = 0; i < d; i++) v[i] = old[i] + old[i + d];
    snaps.push([...v]);
  }
  return snaps;
}
function reduceUp(init: number[], deltas: number[]): number[][] {
  const v = [...init];
  const snaps: number[][] = [];
  for (const d of deltas) {
    const old = [...v];
    for (let i = d; i < v.length; i++) v[i] = old[i] + old[i - d];
    snaps.push([...v]);
  }
  return snaps;
}
function reduceXor(init: number[], deltas: number[]): number[][] {
  const v = [...init];
  const snaps: number[][] = [];
  for (const d of deltas) {
    const old = [...v];
    for (let i = 0; i < v.length; i++) v[i] = old[i] + old[i ^ d];
    snaps.push([...v]);
  }
  return snaps;
}

const INIT_A = Array.from({ length: 32 }, (_, i) => i); // 0..31（值 = lane 编号）
const DELTAS_A = [16, 8, 4, 2, 1];
const SNAPS_A = {
  down: reduceDown(INIT_A, DELTAS_A),
  up: reduceUp(INIT_A, DELTAS_A),
  xor: reduceXor(INIT_A, DELTAS_A),
};
const PRE_A = {
  down: [INIT_A, ...SNAPS_A.down.slice(0, -1)],
  up: [INIT_A, ...SNAPS_A.up.slice(0, -1)],
  xor: [INIT_A, ...SNAPS_A.xor.slice(0, -1)],
};

const INIT_B = Array.from({ length: 8 }, (_, i) => i); // 0..7（值 = lane 编号）
const DELTAS_B = [4, 2, 1];
const SNAPS_B = {
  down: reduceDown(INIT_B, DELTAS_B),
  up: reduceUp(INIT_B, DELTAS_B),
  xor: reduceXor(INIT_B, DELTAS_B),
};
const PRE_B = {
  down: [INIT_B, ...SNAPS_B.down.slice(0, -1)],
  up: [INIT_B, ...SNAPS_B.up.slice(0, -1)],
  xor: [INIT_B, ...SNAPS_B.xor.slice(0, -1)],
};

// ================================================================ 路由定义

type RouteName = "down" | "up" | "xor";

const ROUTES: {
  name: RouteName;
  color: string;
  hueLo: number;   // 配对色渐变起点（色相）
  hueSpan: number; // 渐变色相跨度（相邻对只差几度，同一色调家族）
  shflLine: string;
  note: string;
  chips: (d: number, lanes: number) => { dst: number; src: number }[];
  recv: (d: number, lanes: number) => number[];
  srcs: (d: number, lanes: number) => number[];
}[] = [
  {
    name: "down",
    color: THEME.blue,
    hueLo: 195,
    hueSpan: 75, // 青→蓝→紫
    shflLine: "    v[i] += __shfl_down_sync(mask, v[i], offset);",
    note: "lane i 取 lane i+d",
    chips: (d, lanes) => Array.from({ length: d }, (__, i) => ({ dst: i, src: i + d })),
    recv: (d, lanes) => Array.from({ length: d }, (__, i) => i),
    srcs: (d, lanes) => Array.from({ length: d }, (__, i) => i + d),
  },
  {
    name: "up",
    color: THEME.green,
    hueLo: 85,
    hueSpan: 60, // 黄绿→绿→青绿
    shflLine: "    v[i] += __shfl_up_sync(mask, v[i], offset);  ",
    note: "lane i 取 lane i-d",
    chips: (d, lanes) =>
      Array.from({ length: d }, (__, i) => ({ dst: lanes - d + i, src: lanes - 2 * d + i })),
    recv: (d, lanes) => Array.from({ length: d }, (__, i) => lanes - d + i),
    srcs: (d, lanes) => Array.from({ length: d }, (__, i) => lanes - 2 * d + i),
  },
  {
    name: "xor",
    color: THEME.mauve,
    hueLo: 265,
    hueSpan: 75, // 紫→品红→红
    shflLine: "    v[i] += __shfl_xor_sync(mask, v[i], offset); ",
    note: "lane i 取 lane i^d（镜像）",
    chips: (d, lanes) =>
      Array.from({ length: lanes }, (__, lo) => lo)
        .filter((lo) => (lo & d) === 0 && (lo ^ d) > lo)
        .map((lo) => ({ dst: lo, src: lo ^ d })),
    recv: (d, lanes) => Array.from({ length: lanes }, (__, i) => i),
    srcs: (d, lanes) => Array.from({ length: lanes }, (__, i) => i),
  },
];

// ================================================================ 时间轴

const T = {
  intro: 0,
  aEnter: 100,
  aSteps: [280, 430, 580, 730, 880], // Case A 5 步
  aResult: 1050,
  aEnd: 1120,
  bEnter: 1180,
  bSteps: [1330, 1480, 1630], // Case B 3 步
  bResult: 1800,
  bEnd: 1870,
  outro: 1930,
};
const DURATION = 2020;
const STEP_DUR = 140;

// ================================================================ 代码高亮

const KEYWORDS = new Set(["for", "int", "unsigned", "if"]);
const NUM_RE = /^(0[xX][0-9a-fA-F]+|\d+)(?![\w])/;

type Tok = { text: string; color: string; italic?: boolean };
const hlLineFull = (line: string, forceColor?: string): Tok[] => {
  const toks: Tok[] = [];
  const ci = line.indexOf("//");
  const code = ci >= 0 ? line.slice(0, ci) : line;
  const comment = ci >= 0 ? line.slice(ci) : "";
  let rest = code;
  while (rest.length > 0) {
    const m = rest.match(/^([A-Za-z_][\w]*|0[xX][0-9a-fA-F]+|\d+|\s+|[^\w\s]+)/);
    if (!m) break;
    const t = m[0];
    if (/^__shfl_(down|up|xor)_sync$/.test(t)) toks.push({ text: t, color: forceColor ?? THEME.blue });
    else if (KEYWORDS.has(t)) toks.push({ text: t, color: THEME.mauve });
    else if (t === "mask" || t === "offset") toks.push({ text: t, color: THEME.blue });
    else if (NUM_RE.test(t)) toks.push({ text: t, color: THEME.peach });
    else if (/^\s+$/.test(t)) toks.push({ text: t, color: THEME.fg });
    else toks.push({ text: t, color: THEME.subtle });
    rest = rest.slice(t.length);
  }
  if (comment) toks.push({ text: comment, color: forceColor ?? THEME.muted, italic: true });
  return toks;
};

// ================================================================ Case 组件

const CaseScene: React.FC<{
  caseTitle: string;
  maskLine: string;
  forLine: string;
  lanes: number; // 32（Case A）或 8（Case B）
  cell: number;
  gap: number;
  x0: number;
  init: number[];
  snaps: { down: number[][]; up: number[][]; xor: number[][] };
  pre: { down: number[][]; up: number[][]; xor: number[][] };
  deltas: number[];
  stepStarts: number[];
  resultT: number;
  resultExpr: string;
  resultNote: string;
}> = ({
  caseTitle,
  maskLine,
  forLine,
  lanes,
  cell,
  gap,
  x0,
  init,
  snaps,
  pre,
  deltas,
  stepStarts,
  resultT,
  resultExpr,
  resultNote,
}) => {
  const frame = useCurrentFrame();
  const pTitle = range(frame, 0, 30);
  const pCells = ease(frame, 20, 60);

  const stepEnds = stepStarts.map((s) => s + 110);
  const doneCount = deltas.filter((_, i) => frame >= stepEnds[i]).length;

  let activeStep = -1;
  let stepLocal = 0;
  for (let i = 0; i < deltas.length; i++) {
    if (frame >= stepStarts[i] && frame < stepStarts[i] + 140) {
      activeStep = i;
      stepLocal = frame - stepStarts[i];
    }
  }
  const d = activeStep >= 0 ? deltas[activeStep] : null;
  const pResult = range(frame, resultT, resultT + 40);

  const gridW = lanes * (cell + gap) - gap;
  const valueFont = lanes === 32 ? 10 : 16;
  const eqFont = lanes === 32 ? 9 : 13;
  const chipW = cell; // 芯片宽度 = 格子宽度：与格子一一对应，相邻芯片不重叠
  const chipFont = lanes === 32 ? 10 : 12;
  const rowH = lanes === 32 ? 74 : 110;
  const stripY = 262;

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
          fontSize: 26,
          fontWeight: 800,
          color: THEME.fg,
          opacity: pTitle,
        }}
      >
        {caseTitle}
      </div>

      {/* 单代码块（三色调用行） */}
      <pre
        style={{
          position: "absolute",
          left: 150,
          top: 76,
          fontFamily: THEME.fontFamilyMono,
          fontSize: lanes === 32 ? 16 : 17,
          lineHeight: "26px",
          margin: 0,
          whiteSpace: "pre",
          padding: "10px 16px",
          borderRadius: 12,
          background: THEME.mantle,
          border: `1px solid ${THEME.border}`,
          opacity: pTitle,
        }}
      >
        {[
          { line: maskLine, c: undefined as string | undefined },
          { line: forLine, c: undefined as string | undefined },
          { line: ROUTES[0].shflLine + "  // " + ROUTES[0].note, c: ROUTES[0].color },
          { line: ROUTES[1].shflLine + "  // " + ROUTES[1].note, c: ROUTES[1].color },
          { line: ROUTES[2].shflLine + "  // " + ROUTES[2].note, c: ROUTES[2].color },
        ].map(({ line, c }, i) => (
          <div key={i} style={{ borderRadius: 4, padding: "0 6px" }}>
            {hlLineFull(line, c).map((t, j) => (
              <span key={j} style={{ color: t.color, fontStyle: t.italic ? "italic" : "normal" }}>
                {t.text}
              </span>
            ))}
          </div>
        ))}
      </pre>

      {/* 三组矩形框：圈住三条 strip */}
      {pTitle > 0.5 &&
        (() => {
          const frameH = rowH * 2 + cell + 64; // 含 xor 行下方标注
          const bx = x0 - 16;
          const by = stripY - 20;
          const bw = gridW + 32 + 70; // 右侧留路由名
          return (
            <div
              style={{
                position: "absolute",
                left: bx,
                top: by,
                width: bw,
                height: frameH,
                borderRadius: 12,
                border: `1.5px dashed ${THEME.border}`,
                background: "rgba(41, 44, 60, 0.45)",
              }}
            />
          );
        })()}

      {/* offset 指示：矩形框下方居中 */}
      <div
        style={{
          position: "absolute",
          left: x0 - 16,
          top: stripY - 20 + rowH * 2 + cell + 64 + 8,
          width: gridW + 102,
          textAlign: "center",
          fontFamily: THEME.fontFamilyMono,
          fontSize: 24,
          fontWeight: 800,
          color: THEME.peach,
          opacity: pTitle * (d !== null ? 1 : 0.4),
        }}
      >
        {`offset = ${d ?? deltas[doneCount - 1] ?? deltas[0]}`}
        {d === null && doneCount > 0 ? "（已完成）" : ""}
      </div>

      {/* 三条 strip */}
      {ROUTES.map((r, ri) => {
        const rowY = stripY + ri * rowH;
        const values = doneCount > 0 ? snaps[r.name][doneCount - 1] : init;
        const preVals = activeStep >= 0 ? pre[r.name as RouteName][activeStep] : init;
        const dNow = d ?? 0;
        const chips = activeStep >= 0 ? r.chips(dNow, lanes) : [];
        const recvSet = new Set(activeStep >= 0 ? r.recv(dNow, lanes) : []);
        const srcSet = new Set(activeStep >= 0 ? r.srcs(dNow, lanes) : []);
        // 已完成的 lane 消失：down = 高位退出（窗口 0..d-1 收窄），up = 低位退出（镜像），xor 全员到底
        const isXor = r.name === "xor";
        // brace 只在动作期显示（95..108 淡出），值更新后消失，避免与下一步重叠
        const braceOpacity =
          activeStep >= 0 ? Math.max(0, 1 - ease(stepLocal, 92, 108)) : 0;

        return (
          <div key={r.name} style={{ position: "absolute", top: rowY, left: 0, right: 0 }}>
            {/* 路由名（右端） */}
            <div
              style={{
                position: "absolute",
                left: x0 + gridW + 10,
                top: 8,
                fontSize: lanes === 32 ? 13 : 16,
                fontWeight: 800,
                fontFamily: THEME.fontFamilyMono,
                color: r.color,
              }}
            >
              {r.name}
            </div>
            {isXor && activeStep >= 0 && (
              <div
                style={{
                  position: "absolute",
                  left: x0,
                  top: cell + 22,
                  width: gridW,
                  textAlign: "left",
                  fontSize: 12,
                  fontFamily: THEME.fontFamilyMono,
                  color: THEME.muted,
                }}
              >
                xor：全员参与（每轮都有镜像伙伴），无退场——所以没有灰色格
              </div>
            )}

            {/* 参与格子 */}
            {Array.from({ length: lanes }, (_, lane) => {
              const cellIn = ease(frame, 20 + lane * 0.8, 20 + lane * 0.8 + 18);
              const receiving = recvSet.has(lane);
              const sending = srcSet.has(lane) && !isXor;
              // 完成即退场
              const deadDown = doneCount > 0 ? deltas[doneCount - 1] : lanes + 1;
              const deadUp = doneCount > 0 ? lanes - deltas[doneCount - 1] : -1;
              const isDeadLane =
                r.name === "down" ? lane >= deadDown : r.name === "up" ? lane < deadUp : false;
              // 三路统一：镜像对同色（无 brace），配对色随 delta 变化；动作期结束后褪回
              const chipIdx = activeStep >= 0 && stepLocal < 110
                ? chips.findIndex((ch) => ch.dst === lane || ch.src === lane)
                : -1;
              const pairHue =
                chipIdx >= 0
                  ? r.hueLo + (chipIdx / Math.max(1, chips.length - 1)) * r.hueSpan
                  : 0;
              const pairColor = chipIdx >= 0 ? `hsl(${pairHue}, 48%, 58%)` : "";
              const pairBg = chipIdx >= 0 ? `hsla(${pairHue}, 48%, 58%, 0.3)` : "";
              const v = values[lane];
              const changed =
                doneCount > 0 && snaps[r.name][doneCount - 1][lane] !== pre[r.name][doneCount - 1][lane];
              const changeT = stepEnds[doneCount - 1] ?? 0;
              const pop = changed ? ease(frame, changeT - 10, changeT + 12) : 1;
              const isResult =
                pResult > 0 &&
                ((r.name === "down" && lane === 0) ||
                  (r.name === "up" && lane === lanes - 1) ||
                  r.name === "xor");

              if (isDeadLane) {
                return (
                  <div
                    key={lane}
                    style={{
                      position: "absolute",
                      left: x0 + lane * (cell + gap),
                      top: 0,
                      width: cell,
                      height: cell,
                      borderRadius: 6,
                      border: `1px solid ${THEME.dead}`,
                      background: "transparent",
                      display: "flex",
                      alignItems: "center",
                      justifyContent: "center",
                      fontFamily: THEME.fontFamilyMono,
                      fontSize: valueFont,
                      color: THEME.dead,
                      opacity: 0.18,
                    }}
                  >
                    {v}
                  </div>
                );
              }

              return (
                <div key={lane}>
                  <div
                    style={{
                      position: "absolute",
                      left: x0 + lane * (cell + gap),
                      top: 0,
                      width: cell,
                      height: cell,
                      borderRadius: 6,
                      background:
                        chipIdx >= 0
                          ? pairBg
                          : isResult
                            ? "rgba(239,159,118,0.3)"
                            : THEME.surface,
                      border: `2px solid ${
                        chipIdx >= 0
                          ? pairColor
                          : isResult
                            ? THEME.out
                            : THEME.border
                      }`,
                      display: "flex",
                      alignItems: "center",
                      justifyContent: "center",
                      fontFamily: THEME.fontFamilyMono,
                      transform: `scale(${1 + 0.12 * (changed ? pop : 0)})`,
                    }}
                  >
                    {(() => {
                      // 落格算式窗口
                      const inEquation =
                        receiving && stepLocal >= 78 && stepLocal < 110 && activeStep >= 0;
                      if (inEquation) {
                        const chip =
                          chips.find((ch) => ch.dst === lane) ??
                          (isXor ? chips.find((ch) => ch.src === lane) : undefined);
                        if (chip) {
                          const eqText = `${preVals[chip.dst]}+${preVals[chip.src]}`;
                          // 算式过长（如三位数+三位数）时缩小字号以适配格宽，结果值恢复原字号
                          const eqSize = Math.min(
                            eqFont,
                            (cell * 0.92) / (eqText.length * 0.62)
                          );
                          return (
                            <span style={{ fontSize: eqSize, fontWeight: 700, color: THEME.fg }}>
                              {eqText}
                            </span>
                          );
                        }
                      }
                      return (
                        <span style={{ fontSize: valueFont, fontWeight: 800, color: isResult ? THEME.out : THEME.fg }}>
                          {v}
                        </span>
                      );
                    })()}
                  </div>
                  <div
                    style={{
                      position: "absolute",
                      left: x0 + lane * (cell + gap),
                      top: cell + 3,
                      width: cell,
                      textAlign: "center",
                      fontSize: lanes === 32 ? 8 : 9,
                      color: THEME.muted,
                      fontFamily: THEME.fontFamilyMono,
                      opacity: cellIn,
                    }}
                  >
                    {lane}
                  </div>
                </div>
              );
            })}

            {/* 飞行芯片：down/up 单向；xor 双向交换（两格都更新） */}
            {activeStep >= 0 &&
              stepLocal > 25 &&
              stepLocal < 95 &&
              chips.map(({ dst, src }, k) => {
                const dstVal = preVals[dst];
                const srcVal = preVals[src];
                const srcX = x0 + src * (cell + gap) + cell / 2;
                const dstX = x0 + dst * (cell + gap) + cell / 2;
                const t = ease(stepLocal, 25, 85);
                const pairHue = r.hueLo + (k / Math.max(1, chips.length - 1)) * r.hueSpan;
                const chip = (x: number, label: number, key: string) => (
                  <div
                    key={key}
                    style={{
                      position: "absolute",
                      left: x - chipW / 2,
                      top: -13,
                      width: chipW,
                      height: lanes === 32 ? 18 : 21,
                      borderRadius: 5,
                      background: THEME.mantle,
                      border: `1.5px solid hsl(${pairHue}, 48%, 58%)`,
                      color: THEME.fg,
                      display: "flex",
                      alignItems: "center",
                      justifyContent: "center",
                      fontFamily: THEME.fontFamilyMono,
                      fontSize: chipFont,
                      fontWeight: 700,
                      whiteSpace: "nowrap",
                      opacity: 1 - ease(stepLocal, 85, 95),
                    }}
                  >
                    {label}
                  </div>
                );
                if (isXor) {
                  // 双向：srcVal 飞向 dst，dstVal 飞向 src
                  return [chip(srcX + (dstX - srcX) * t, srcVal, `${k}a`), chip(dstX + (srcX - dstX) * t, dstVal, `${k}b`)];
                }
                return [chip(srcX + (dstX - srcX) * t, srcVal, `${k}`)];
              })}
          </div>
        );
      })}

      {/* 结果强调 */}
      <div
        style={{
          position: "absolute",
          top: lanes === 32 ? 545 : 640,
          left: 0,
          right: 0,
          textAlign: "center",
          opacity: pResult,
          fontSize: lanes === 32 ? 19 : 21,
          color: THEME.fg,
          fontFamily: THEME.fontFamilyMono,
        }}
      >
        <span style={{ color: THEME.blue }}>down → lane 0 = {lanes === 32 ? 496 : 28}</span>
        <span style={{ color: THEME.muted }}>　|　</span>
        <span style={{ color: THEME.green }}>up → lane {lanes - 1} = {lanes === 32 ? 496 : 28}</span>
        <span style={{ color: THEME.muted }}>　|　</span>
        <span style={{ color: THEME.mauve }}>xor → 全部 = {lanes === 32 ? 496 : 28}</span>
        <div style={{ fontSize: 14, color: THEME.muted, marginTop: 6 }}>{resultExpr}</div>
      </div>
    </AbsoluteFill>
  );
};

// ================================================================ 主组件

export const ShflVis: React.FC = () => {
  const frame = useCurrentFrame();

  const pIntro = range(frame, 0, 40);
  const aFade = range(frame, T.aEnter, T.aEnter + 30) * (1 - range(frame, T.aEnd - 40, T.aEnd));
  const bFade = range(frame, T.bEnter, T.bEnter + 30) * (1 - range(frame, T.bEnd - 40, T.bEnd));
  const pOutro = range(frame, T.outro + 20, T.outro + 80);
  const pCaption = range(frame, T.aEnter, T.aEnter + 30);

  return (
    <AbsoluteFill>
      {/* 片头 */}
      <AbsoluteFill style={{ opacity: pIntro * (1 - range(frame, 60, 90)) }}>
        <div style={{ position: "absolute", top: 180, left: 0, right: 0, textAlign: "center" }}>
          <div style={{ fontSize: 42, fontWeight: 800 }}>shfl 三方向对比：down / up / xor</div>
          <div style={{ fontSize: 22, color: THEME.muted, marginTop: 24, lineHeight: 1.8 }}>
            Case A：全部 32 个 lane 参与（mask = 0xffffffff，5 步，0+1+…+31 = 496）
            <br />
            Case B：只让 8 个 lane 参与（mask = 0x000000ff，3 步，0+1+…+7 = 28）
            <br />
            每个 case 三路并行：<span style={{ color: THEME.blue }}>down</span> /{" "}
            <span style={{ color: THEME.green }}>up</span> / <span style={{ color: THEME.mauve }}>xor</span>
          </div>
        </div>
      </AbsoluteFill>

      {/* Case A：全部 32 线程参与 */}
      <AbsoluteFill style={{ opacity: aFade }}>
        <CaseScene
          caseTitle="Case A：全部线程参与（mask = 0xffffffff，值 = lane 编号 0..31，delta 16→8→4→2→1）"
          maskLine="unsigned mask = 0xffffffff;                 // 32 个 lane 全部参与"
          forLine="for (int offset = 16; offset > 0; offset >>= 1) // 起点 16 = 32/2"
          lanes={32}
          cell={34}
          gap={2.8}
          x0={53}
          init={INIT_A}
          snaps={SNAPS_A}
          pre={PRE_A}
          deltas={DELTAS_A}
          stepStarts={T.aSteps}
          resultT={T.aResult}
          resultExpr="v[0] = 0 + 1 + ... + 31 = 496（down/up/xor 的差异只在谁持有它）"
          resultNote=""
        />
      </AbsoluteFill>

      {/* Case B：8 线程参与 */}
      <AbsoluteFill style={{ opacity: bFade }}>
        <CaseScene
          caseTitle="Case B：只有 lane 0..7 参与（mask = 0x000000ff，值 = lane 编号 0..7，delta 4→2→1）"
          maskLine="unsigned mask = (1u << 8) - 1;              // 0x000000ff：lane 0..7 参与"
          forLine="for (int offset = 4; offset > 0; offset >>= 1)  // 起点也必须变 4 = 8/2"
          lanes={8}
          cell={62}
          gap={12}
          x0={330}
          init={INIT_B}
          snaps={SNAPS_B}
          pre={PRE_B}
          deltas={DELTAS_B}
          stepStarts={T.bSteps}
          resultT={T.bResult}
          resultExpr="v[0] = 0 + 1 + ... + 7 = 28"
          resultNote=""
        />
      </AbsoluteFill>

      {/* 底部常驻指令标记 */}
      <div
        style={{
          position: "absolute",
          bottom: 12,
          left: 0,
          right: 0,
          textAlign: "center",
          fontFamily: THEME.fontFamilyMono,
          fontSize: 15,
          color: THEME.fg,
          opacity: pCaption,
        }}
      >
        <span style={{ color: THEME.blue }}>__shfl_down_sync</span>
        <span style={{ color: THEME.muted }}> / </span>
        <span style={{ color: THEME.green }}>__shfl_up_sync</span>
        <span style={{ color: THEME.muted }}> / </span>
        <span style={{ color: THEME.mauve }}>__shfl_xor_sync</span>
        <span style={{ color: THEME.muted }}>　·　拉取源：down = i+offset，up = i-offset，xor = i^offset（镜像）</span>
      </div>

      {/* 片尾 */}
      <AbsoluteFill style={{ opacity: pOutro, background: THEME.bg }}>
        <div style={{ position: "absolute", top: 200, left: 0, right: 0, textAlign: "center" }}>
          <div style={{ fontSize: 36, fontWeight: 800, marginBottom: 26 }}>方向不同，结果形态不同</div>
          <div style={{ fontSize: 20, color: THEME.subtle, lineHeight: 2 }}>
            down：lane 0 持有总和 → 归约/reduction
            <br />
            up：最高参与 lane 持有总和 → 前缀/scan 方向
            <br />
            xor：所有参与 lane 持有总和 → 蝴蝶形广播（butterfly）
            <br />
            mask 缩小后 offset 起点也要变（= 参与数/2），否则拉取不在 mask 中的 lane → UB
          </div>
        </div>
      </AbsoluteFill>
    </AbsoluteFill>
  );
};
