/**
 * 可视化视频统一配色：Catppuccin Frappe（暗色）。
 *
 * 所有 scene 的背景、文字、面板、边框与语义强调色都应从这里取，
 * 不要在各动画里再写死颜色，保证所有输出保持同一套视觉语言。
 */
export const THEME = {
  // 背景层级：bg 是视频底色，mantle 用于内嵌卡片，surface 用于面板
  bg: "#303446",
  mantle: "#292c3c",
  crust: "#232634",
  surface: "#414559",
  track: "#414559",
  border: "#51576d",
  shadow: "rgba(0, 0, 0, 0.35)",
  textShadow: "0 0 6px rgba(0, 0, 0, 0.65)",

  // 文本
  fg: "#c6d0f5",
  muted: "#838ba7",
  subtle: "#a5adce",
  onAccent: "#232634",

  // 字体：正文/CJK 与等宽
  fontFamily:
    '"Noto Sans", "Source Han Sans CN", "思源黑体 CN", "Noto Sans CJK SC", "PingFang SC", "Microsoft YaHei", "Helvetica Neue", Arial, sans-serif',
  fontFamilyMono:
    '"JetBrains Mono", "Fira Code", Menlo, "SFMono-Regular", Consolas, "Liberation Mono", monospace',

  // 基础强调色
  blue: "#8caaee",
  sapphire: "#85c1dc",
  sky: "#99d1db",
  teal: "#81c8be",
  green: "#a6d189",
  yellow: "#e5c890",
  peach: "#ef9f76",
  mauve: "#ca9ee6",
  red: "#e78284",
  pink: "#f4b8e4",

  // megamoe 语义角色
  token: "#8caaee",
  out: "#ef9f76",
  gate: "#e5c890",
  shared: "#81c8be",
  expertOn: "#a6d189",
  expertOff: "#51576d",
  weight: "#ca9ee6",
  expertColors: ["#a6d189", "#e5c890", "#ca9ee6", "#e78284"],
  surfaceGreen: "#3a4a3f",
  surfaceTeal: "#2f4247",
  cellOn: "#3f4a4a",

  // KDA / MTP 语义角色
  target: "#ca9ee6",
  draft: "#81c8be",
  neutral: "#85c1dc",
  dead: "#51576d",
  hot: "#e78284",
  diffStroke: "#ef9f76",
  diffFill: "#3b3340",
  kBlue: "#8caaee",
  vGreen: "#a6d189",
  qPurple: "#ca9ee6",
  decay: "#99d1db",
} as const;

export type Theme = typeof THEME;

/** 十六进制颜色 -> [r, g, b]，供需要逐通道插值/计算的场景使用。 */
export const hexToRgb = (hex: string): [number, number, number] => {
  const value = hex.replace("#", "");
  const full =
    value.length === 3
      ? value
          .split("")
          .map((char) => char + char)
          .join("")
      : value;
  const number = Number.parseInt(full, 16);
  return [(number >> 16) & 255, (number >> 8) & 255, number & 255];
};

/** 给主题色加透明度，返回 rgba() 字符串。 */
export const alpha = (hex: string, opacity: number): string => {
  const [r, g, b] = hexToRgb(hex);
  return `rgba(${r}, ${g}, ${b}, ${opacity})`;
};
