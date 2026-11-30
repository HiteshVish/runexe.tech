import { parseDiagramSpec, type DiagramSpec } from "@/lib/blog/diagrams/schema";

function escapeXml(text: string): string {
  return text
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&apos;");
}

function layout(spec: DiagramSpec) {
  const n = spec.nodes.length;
  const width = Math.max(640, n * 140);
  const height = 220;
  const nodes = spec.nodes.map((node, i) => {
    const x = 40 + (i * (width - 80)) / Math.max(n - 1, 1);
    const y = height / 2;
    return { ...node, x, y };
  });
  const byId = new Map(nodes.map((node) => [node.id, node]));
  const edges = spec.edges
    .map(([from, to]) => {
      const a = byId.get(from);
      const b = byId.get(to);
      if (!a || !b) return null;
      return { x1: a.x + 50, y1: a.y, x2: b.x - 50, y2: b.y };
    })
    .filter((e): e is { x1: number; y1: number; x2: number; y2: number } => Boolean(e));
  return { width, height, nodes, edges };
}

/** Renders a validated DiagramSpec as accessible inline SVG. Never executes model SVG. */
export default function DiagramRenderer({
  spec,
  alt,
}: {
  spec: unknown;
  alt?: string;
}) {
  const parsed = parseDiagramSpec(spec);
  if (!parsed) return null;
  const { width, height, nodes, edges } = layout(parsed);
  const desc = alt || parsed.title;

  return (
    <figure className="ba-diagram" role="group" aria-label={desc}>
      <svg
        viewBox={`0 0 ${width} ${height}`}
        width="100%"
        height="auto"
        role="img"
        aria-label={escapeXml(desc)}
      >
        <title>{escapeXml(parsed.title)}</title>
        <desc>{escapeXml(desc)}</desc>
        {edges.map((e, i) => (
          <line
            key={i}
            x1={e.x1}
            y1={e.y1}
            x2={e.x2}
            y2={e.y2}
            stroke="currentColor"
            strokeWidth={2}
            markerEnd="url(#arrow)"
            opacity={0.55}
          />
        ))}
        <defs>
          <marker id="arrow" markerWidth="8" markerHeight="8" refX="6" refY="3" orient="auto">
            <path d="M0,0 L6,3 L0,6 Z" fill="currentColor" />
          </marker>
        </defs>
        {nodes.map((node) => (
          <g key={node.id} transform={`translate(${node.x - 50}, ${node.y - 28})`}>
            <rect width={100} height={56} rx={10} fill="var(--bg-2, #fff)" stroke="var(--line, #ddd)" strokeWidth={1.5} />
            <text
              x={50}
              y={32}
              textAnchor="middle"
              fontSize={11}
              fill="currentColor"
              style={{ fontFamily: "var(--font-body, sans-serif)" }}
            >
              {escapeXml(node.label).length > 18
                ? `${escapeXml(node.label).slice(0, 16)}…`
                : escapeXml(node.label)}
            </text>
          </g>
        ))}
      </svg>
      <figcaption className="ba-diagram-cap">{parsed.title}</figcaption>
    </figure>
  );
}
