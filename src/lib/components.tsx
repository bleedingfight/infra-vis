import React from "react";
import { interpolate, Sequence, useCurrentFrame } from "remotion";
import katex from "katex";
import "katex/dist/katex.min.css";
import { CATPPUCCIN } from "./theme";

/** KaTeX 公式渲染 */
export const Latex: React.FC<{
  tex: string;
  color?: string;
  fontSize?: number;
  colorIsTextColor?: boolean;
}> = ({ tex, color = CATPPUCCIN.fg, fontSize = 30, colorIsTextColor = false }) => {
  const html = React.useMemo(
    () =>
      katex.renderToString(tex, {
        throwOnError: false,
        output: "html",
        colorIsTextColor,
      }),
    [tex, colorIsTextColor]
  );
  return <div style={{ fontSize, color }} dangerouslySetInnerHTML={{ __html: html }} />;
};

/** 等宽形状标注，如 [T, 7168] */
export const ShapeLabel: React.FC<{ text: string; color?: string; fontSize?: number }> = ({
  text,
  color = CATPPUCCIN.muted,
  fontSize = 20,
}) => <div style={{ fontFamily: "Menlo, monospace", fontSize, color }}>{text}</div>;

/** 绝对定位的标题 */
export const Title: React.FC<{
  text: string;
  sub?: React.ReactNode;
  top?: number;
  color?: string;
  subColor?: string;
}> = ({ text, sub, top = 60, color = CATPPUCCIN.fg, subColor = CATPPUCCIN.muted }) => (
  <div style={{ position: "absolute", top, left: 0, right: 0, textAlign: "center" }}>
    <div style={{ fontSize: 52, fontWeight: 700, color }}>{text}</div>
    {sub ? <div style={{ fontSize: 26, color: subColor, marginTop: 8 }}>{sub}</div> : null}
  </div>
);

/** 底部字幕：进入/退出淡入淡出，随 Sequence 出现 */
export const Caption: React.FC<{
  from: number;
  durationInFrames: number;
  text: React.ReactNode;
  sub?: React.ReactNode;
  bottom?: number;
  textSize?: number;
  subSize?: number;
  color?: string;
  subColor?: string;
}> = ({
  from,
  durationInFrames,
  text,
  sub,
  bottom = 60,
  textSize = 32,
  subSize = 24,
  color = CATPPUCCIN.fg,
  subColor = CATPPUCCIN.muted,
}) => {
  const frame = useCurrentFrame();
  const opacity = interpolate(
    frame,
    [0, 12, durationInFrames - 12, durationInFrames],
    [0, 1, 1, 0],
    { extrapolateLeft: "clamp", extrapolateRight: "clamp" }
  );
  return (
    <Sequence from={from} durationInFrames={durationInFrames}>
      <div style={{ position: "absolute", bottom, width: "100%", textAlign: "center", opacity }}>
        <div style={{ fontSize: textSize, color, fontWeight: 600 }}>{text}</div>
        {sub ? <div style={{ fontSize: subSize, color: subColor, marginTop: 6 }}>{sub}</div> : null}
      </div>
    </Sequence>
  );
};
