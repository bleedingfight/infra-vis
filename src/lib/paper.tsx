import React from "react";
import { useCurrentFrame } from "remotion";
import katex from "katex";
import "katex/dist/katex.min.css";
import { THEME as C } from "./theme";

export { ease, clamp01 } from "./motion";

/** KaTeX 公式（支持 inline） */
export const Tex: React.FC<{
  tex: string;
  size?: number;
  color?: string;
  inline?: boolean;
}> = ({ tex, size = 40, color, inline }) => (
  <div
    style={{
      fontSize: size,
      color: color ?? C.fg,
      ...(inline ? { display: "inline-block", verticalAlign: "middle" } : {}),
    }}
    dangerouslySetInnerHTML={{ __html: katex.renderToString(tex, { throwOnError: false }) }}
  />
);

export const Title: React.FC<{ text: string; sub?: React.ReactNode }> = ({ text, sub }) => (
  <div style={{ textAlign: "center" }}>
    <div style={{ fontSize: 52, fontWeight: 700, color: C.fg }}>{text}</div>
    {sub ? <div style={{ fontSize: 26, color: C.muted, marginTop: 8 }}>{sub}</div> : null}
  </div>
);

export const SceneTitle: React.FC<{ text: string; sub?: React.ReactNode }> = ({ text, sub }) => (
  <div style={{ position: "absolute", top: 48, left: 0, right: 0, textAlign: "center" }}>
    <Title text={text} sub={sub} />
  </div>
);

/** 底部字幕：lines 逐行延迟淡入（支持混排 JSX / inline LaTeX） */
export const Caption: React.FC<{ lines: React.ReactNode[]; start: number; gap?: number }> = ({
  lines,
  start,
  gap = 18,
}) => {
  const f = useCurrentFrame();
  return (
    <div
      style={{
        position: "absolute",
        bottom: 46,
        left: 0,
        right: 0,
        display: "flex",
        flexDirection: "column",
        alignItems: "center",
        gap: 10,
      }}
    >
      {lines.map((l, i) => {
        const t = Math.max(0, Math.min(1, (f - (start + i * gap)) / 14));
        const o = 1 - Math.pow(1 - t, 3);
        return (
          <div
            key={i}
            style={{
              fontSize: i === 0 ? 34 : 27,
              fontWeight: i === 0 ? 700 : 400,
              color: i === 0 ? C.fg : C.muted,
              opacity: o,
              transform: `translateY(${(1 - o) * 10}px)`,
            }}
          >
            {l}
          </div>
        );
      })}
    </div>
  );
};
