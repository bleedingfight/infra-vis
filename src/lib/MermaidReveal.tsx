import React from "react";
import { useCurrentFrame } from "remotion";
import { render } from "pele";

/**
 * 用 pele（同步 Mermaid→SVG）渲染流程图，并支持"逐元素浮现"：
 * 节点按 source 顺序出现，边在其两个端点都出现后出现。
 * pele 的 SVG 自带 --pele-* CSS 变量主题，由容器提供。
 */

type Parsed = {
  svg: string;
  nodes: string[]; // data-id，按 source 顺序
  edges: { id: string; from: string; to: string }[];
};

const parsePele = (code: string): Parsed => {
  const { svg } = render(code);
  const doc = new DOMParser().parseFromString(svg, "image/svg+xml");
  const nodes = Array.from(doc.querySelectorAll(".pele-node")).map(
    (el) => el.getAttribute("data-id") ?? ""
  );
  const edges = Array.from(doc.querySelectorAll(".pele-edge")).map((el) => {
    const id = el.getAttribute("data-id") ?? "";
    // data-id 形如 "L_<from>_<to>_<i>"（节点 id 不含下划线时可安全解析）
    const m = id.match(/^L_(.*)_([^_]*)_\d+$/);
    return { id, from: m ? m[1] : "", to: m ? m[2] : "" };
  });
  return { svg, nodes, edges };
};

export const MermaidReveal: React.FC<{
  code: string;
  start: number; // 浮现起始帧
  per?: number; // 每个元素的间隔帧
  width?: number;
  vars?: React.CSSProperties;
}> = ({ code, start, per = 16, width, vars }) => {
  const f = useCurrentFrame();
  const ref = React.useRef<HTMLDivElement>(null);
  const parsed = React.useMemo(() => parsePele(code), [code]);
  const nodeOrder = React.useMemo(
    () => new Map(parsed.nodes.map((id, i) => [id, i])),
    [parsed]
  );
  // 元素出现时刻：节点按序，边在两端点都出现后
  const appearAt = React.useMemo(() => {
    const at = new Map<string, number>();
    parsed.nodes.forEach((id, i) => at.set(id, start + i * per));
    parsed.edges.forEach((e) => {
      const a = nodeOrder.get(e.from) ?? 0;
      const b = nodeOrder.get(e.to) ?? 0;
      at.set(e.id, start + (Math.max(a, b) + 1) * per);
    });
    return at;
  }, [parsed, nodeOrder, start, per]);

  React.useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const svgEl = el.querySelector("svg");
    if (!svgEl) return;
    svgEl.style.width = "100%";
    svgEl.style.height = "auto";
    el.querySelectorAll<SVGGElement>(".pele-node, .pele-edge").forEach((g) => {
      const id = g.getAttribute("data-id") ?? "";
      const at = appearAt.get(id) ?? start;
      g.style.opacity = f >= at ? "1" : "0";
      g.style.transition = "none";
    });
  });

  return (
    <div
      ref={ref}
      style={{ width, ...((vars ?? {}) as React.CSSProperties) }}
      dangerouslySetInnerHTML={{ __html: parsed.svg }}
    />
  );
};
