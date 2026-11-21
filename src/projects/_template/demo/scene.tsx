import React from "react";
import { AbsoluteFill, useCurrentFrame, useVideoConfig } from "remotion";
import { CATPPUCCIN } from "../../../lib/theme";
import { popIn, springIn } from "../../../lib/motion";
import { Latex, ShapeLabel, Title } from "../../../lib/components";

/**
 * 模板场景：只写「本动画独有」的分镜数据与排版，
 * 通用绘制原语（Latex / Title / Caption / 缓动 / 几何）全部从 lib 复用。
 */
export const Template: React.FC = () => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();

  const cards = ["输入 [T, H]", "Router", "Experts", "输出 [T, H]"];
  const appear = (i: number) =>
    springIn({ frame, fps, delay: 20 + i * 8, damping: 20 });

  return (
    <AbsoluteFill style={{ background: CATPPUCCIN.bg, fontFamily: "sans-serif" }}>
      <Title text="模板动画" sub="加一个目录 / 一个文件，就多一个动画" />
      <div
        style={{
          position: "absolute",
          top: 380,
          left: 0,
          right: 0,
          display: "flex",
          justifyContent: "center",
          gap: 24,
        }}
      >
        {cards.map((c, i) => {
          const s = appear(i);
          const pop = popIn(frame, 20 + i * 8);
          return (
            <div
              key={c}
              style={{
                padding: "18px 26px",
                borderRadius: 14,
                background: "#292C3C",
                border: `2px solid ${CATPPUCCIN.token}`,
                color: CATPPUCCIN.fg,
                transform: `scale(${0.85 + 0.15 * s})`,
                opacity: pop,
              }}
            >
              <ShapeLabel text={c} color={CATPPUCCIN.fg} fontSize={22} />
            </div>
          );
        })}
      </div>
      <div style={{ position: "absolute", bottom: 120, width: "100%", textAlign: "center" }}>
        <Latex tex={"y = \\sum_{i} w_i\\, E_i(x)"} color={CATPPUCCIN.out} fontSize={40} />
      </div>
    </AbsoluteFill>
  );
};
