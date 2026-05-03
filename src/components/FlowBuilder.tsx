import { useEffect, useRef, useState, useCallback } from "react";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { GitBranch, Maximize2, RotateCcw, Video, Lock, Eye, EyeOff } from "lucide-react";

type Tier = "free" | "basic" | "premium";

type Category = {
  id: string;
  title: string;
  description: string | null;
  sort_order: number;
  access_tier: Tier;
};

type ModuleRow = {
  id: string;
  category_id: string;
  title: string;
  description: string | null;
  sort_order: number;
  access_tier: Tier;
};

type Lesson = {
  id: string;
  module_id: string | null;
  category_id: string;
  title: string;
  duration_seconds: number | null;
  sort_order: number;
  published: boolean;
  access_tier: Tier;
};

type NodeData = {
  id: string;
  type: "category" | "module" | "lesson";
  label: string;
  tier: Tier;
  extra?: string;
  published?: boolean;
};

type Node = NodeData & {
  x: number;
  y: number;
  width: number;
  height: number;
};

type Edge = {
  from: string;
  to: string;
  color: string;
};

const NODE_W = 210;
const NODE_H = 80;
const COL_X = [60, 340, 620];
const ROW_GAP = 100;

const TIER_COLORS: Record<Tier, { bg: string; text: string; label: string }> = {
  free: { bg: "#374151", text: "#9ca3af", label: "Free" },
  basic: { bg: "#1e3a5f", text: "#60a5fa", label: "Básico" },
  premium: { bg: "#3b2400", text: "#fbbf24", label: "Premium" },
};

const TYPE_STYLE: Record<string, { bg: string; accent: string; icon: string }> = {
  category: { bg: "#1e1b4b", accent: "#7c3aed", icon: "📚" },
  module: { bg: "#1e3a5f", accent: "#2563eb", icon: "📦" },
  lesson: { bg: "#022c22", accent: "#059669", icon: "🎬" },
};

function buildLayout(
  categories: Category[],
  modules: ModuleRow[],
  lessons: Lesson[]
): { nodes: Node[]; edges: Edge[] } {
  const nodes: Node[] = [];
  const edges: Edge[] = [];

  const catYMap: Record<string, number> = {};
  const modYMap: Record<string, number> = {};

  let catY = 40;
  categories.forEach((cat) => {
    catYMap[cat.id] = catY;
    const mods = modules.filter((m) => m.category_id === cat.id);
    const lessonsCount = lessons.filter((l) => l.category_id === cat.id).length;
    nodes.push({
      id: `cat-${cat.id}`,
      type: "category",
      label: cat.title,
      tier: cat.access_tier,
      extra: `${mods.length} módulo${mods.length !== 1 ? "s" : ""} · ${lessonsCount} aula${lessonsCount !== 1 ? "s" : ""}`,
      x: COL_X[0],
      y: catY,
      width: NODE_W,
      height: NODE_H,
    });
    catY += Math.max(mods.length, 1) * ROW_GAP + 40;
  });

  let modY = 40;
  modules.forEach((mod) => {
    modYMap[mod.id] = modY;
    const lsn = lessons.filter((l) => l.module_id === mod.id);
    nodes.push({
      id: `mod-${mod.id}`,
      type: "module",
      label: mod.title,
      tier: mod.access_tier,
      extra: `${lsn.length} aula${lsn.length !== 1 ? "s" : ""}`,
      x: COL_X[1],
      y: modY,
      width: NODE_W,
      height: NODE_H,
    });
    edges.push({
      from: `cat-${mod.category_id}`,
      to: `mod-${mod.id}`,
      color: "#7c3aed",
    });
    modY += Math.max(lsn.length, 1) * ROW_GAP + 20;
  });

  let lsnY = 40;
  lessons.forEach((lsn) => {
    const dur = lsn.duration_seconds
      ? `${Math.floor(lsn.duration_seconds / 60)}min`
      : null;
    nodes.push({
      id: `lsn-${lsn.id}`,
      type: "lesson",
      label: lsn.title,
      tier: lsn.access_tier,
      extra: dur ?? undefined,
      published: lsn.published,
      x: COL_X[2],
      y: lsnY,
      width: NODE_W,
      height: NODE_H,
    });
    if (lsn.module_id) {
      edges.push({
        from: `mod-${lsn.module_id}`,
        to: `lsn-${lsn.id}`,
        color: "#2563eb",
      });
    }
    lsnY += ROW_GAP;
  });

  return { nodes, edges };
}

function FlowNode({ node, selected, onMouseDown }: {
  node: Node;
  selected: boolean;
  onMouseDown: (e: React.MouseEvent, id: string) => void;
}) {
  const style = TYPE_STYLE[node.type];
  const tier = TIER_COLORS[node.tier];

  return (
    <g
      transform={`translate(${node.x},${node.y})`}
      onMouseDown={(e) => onMouseDown(e, node.id)}
      style={{ cursor: "grab" }}
    >
      {/* shadow */}
      <rect
        x={3} y={3}
        width={NODE_W} height={NODE_H}
        rx={10}
        fill="rgba(0,0,0,0.4)"
      />
      {/* body */}
      <rect
        width={NODE_W} height={NODE_H}
        rx={10}
        fill={style.bg}
        stroke={selected ? "#fff" : style.accent}
        strokeWidth={selected ? 2 : 1.5}
      />
      {/* left accent bar */}
      <rect x={0} y={0} width={4} height={NODE_H} rx={2} fill={style.accent} />

      {/* icon */}
      <text x={18} y={30} fontSize={16} dominantBaseline="middle">{style.icon}</text>

      {/* title */}
      <foreignObject x={40} y={8} width={NODE_W - 50} height={36}>
        <div
          style={{
            fontSize: 12,
            fontWeight: 600,
            color: "#f1f5f9",
            fontFamily: "Space Grotesk, sans-serif",
            lineHeight: "1.3",
            overflow: "hidden",
            display: "-webkit-box",
            WebkitLineClamp: 2,
            WebkitBoxOrient: "vertical",
          }}
        >
          {node.label}
        </div>
      </foreignObject>

      {/* extra info */}
      {node.extra && (
        <text x={40} y={62} fontSize={10} fill="#94a3b8" fontFamily="Space Grotesk, sans-serif">
          {node.extra}
        </text>
      )}

      {/* published badge for lessons */}
      {node.type === "lesson" && (
        <text x={NODE_W - 12} y={16} fontSize={10} fill={node.published ? "#4ade80" : "#f87171"} textAnchor="end">
          {node.published ? "● pub" : "● rascunho"}
        </text>
      )}

      {/* tier badge */}
      <rect
        x={40} y={NODE_H - 22}
        width={50} height={14}
        rx={4}
        fill={tier.bg}
      />
      <text
        x={65} y={NODE_H - 12}
        fontSize={9}
        fill={tier.text}
        textAnchor="middle"
        fontFamily="Space Grotesk, sans-serif"
      >
        {tier.label}
      </text>
    </g>
  );
}

function getCurvedPath(x1: number, y1: number, x2: number, y2: number) {
  const cx = (x1 + x2) / 2;
  return `M ${x1} ${y1} C ${cx} ${y1}, ${cx} ${y2}, ${x2} ${y2}`;
}

export function FlowBuilder() {
  const [categories, setCategories] = useState<Category[]>([]);
  const [modules, setModules] = useState<ModuleRow[]>([]);
  const [lessons, setLessons] = useState<Lesson[]>([]);
  const [loading, setLoading] = useState(true);

  const [nodes, setNodes] = useState<Node[]>([]);
  const [edges, setEdges] = useState<Edge[]>([]);

  const [pan, setPan] = useState({ x: 0, y: 0 });
  const [zoom, setZoom] = useState(0.85);
  const [selectedId, setSelectedId] = useState<string | null>(null);

  const dragging = useRef<{ id: string; startX: number; startY: number; nodeX: number; nodeY: number } | null>(null);
  const panning = useRef<{ startX: number; startY: number; panX: number; panY: number } | null>(null);
  const svgRef = useRef<SVGSVGElement>(null);

  useEffect(() => {
    const load = async () => {
      setLoading(true);
      const [{ data: cats }, { data: mods }, { data: lsns }] = await Promise.all([
        supabase.from("categories").select("*").order("sort_order"),
        supabase.from("modules").select("*").order("sort_order"),
        supabase.from("lessons").select("*").order("sort_order"),
      ]);
      const c = (cats ?? []) as Category[];
      const m = (mods ?? []) as ModuleRow[];
      const l = (lsns ?? []) as Lesson[];
      setCategories(c);
      setModules(m);
      setLessons(l);
      const { nodes: n, edges: e } = buildLayout(c, m, l);
      setNodes(n);
      setEdges(e);
      setLoading(false);
    };
    load();
  }, []);

  const resetLayout = useCallback(() => {
    const { nodes: n, edges: e } = buildLayout(categories, modules, lessons);
    setNodes(n);
    setEdges(e);
    setPan({ x: 0, y: 0 });
    setZoom(0.85);
  }, [categories, modules, lessons]);

  const fitView = useCallback(() => {
    if (!nodes.length || !svgRef.current) return;
    const svgW = svgRef.current.clientWidth;
    const svgH = svgRef.current.clientHeight;
    const minX = Math.min(...nodes.map((n) => n.x));
    const maxX = Math.max(...nodes.map((n) => n.x + n.width));
    const minY = Math.min(...nodes.map((n) => n.y));
    const maxY = Math.max(...nodes.map((n) => n.y + n.height));
    const contentW = maxX - minX + 80;
    const contentH = maxY - minY + 80;
    const z = Math.min(svgW / contentW, svgH / contentH, 1.2);
    setZoom(z);
    setPan({ x: (svgW - contentW * z) / 2 - minX * z + 40 * z, y: (svgH - contentH * z) / 2 - minY * z + 40 * z });
  }, [nodes]);

  // drag node
  const onNodeMouseDown = useCallback((e: React.MouseEvent, id: string) => {
    e.stopPropagation();
    setSelectedId(id);
    const node = nodes.find((n) => n.id === id);
    if (!node) return;
    dragging.current = { id, startX: e.clientX, startY: e.clientY, nodeX: node.x, nodeY: node.y };
  }, [nodes]);

  // pan canvas
  const onSvgMouseDown = useCallback((e: React.MouseEvent) => {
    setSelectedId(null);
    panning.current = { startX: e.clientX, startY: e.clientY, panX: pan.x, panY: pan.y };
  }, [pan]);

  const onMouseMove = useCallback((e: React.MouseEvent) => {
    if (dragging.current) {
      const dx = (e.clientX - dragging.current.startX) / zoom;
      const dy = (e.clientY - dragging.current.startY) / zoom;
      setNodes((prev) =>
        prev.map((n) =>
          n.id === dragging.current!.id
            ? { ...n, x: dragging.current!.nodeX + dx, y: dragging.current!.nodeY + dy }
            : n
        )
      );
    } else if (panning.current) {
      const dx = e.clientX - panning.current.startX;
      const dy = e.clientY - panning.current.startY;
      setPan({ x: panning.current.panX + dx, y: panning.current.panY + dy });
    }
  }, [zoom]);

  const onMouseUp = useCallback(() => {
    dragging.current = null;
    panning.current = null;
  }, []);

  const onWheel = useCallback((e: React.WheelEvent) => {
    e.preventDefault();
    setZoom((z) => Math.min(2, Math.max(0.3, z - e.deltaY * 0.001)));
  }, []);

  const nodeMap = Object.fromEntries(nodes.map((n) => [n.id, n]));

  if (loading) {
    return (
      <div className="flex h-96 items-center justify-center text-muted-foreground">
        <div className="flex flex-col items-center gap-3">
          <GitBranch className="h-8 w-8 animate-pulse" />
          <p>Carregando fluxo...</p>
        </div>
      </div>
    );
  }

  if (!nodes.length) {
    return (
      <div className="flex h-96 items-center justify-center text-muted-foreground">
        <div className="text-center">
          <GitBranch className="mx-auto mb-3 h-10 w-10 opacity-40" />
          <p className="text-lg font-medium">Nenhum conteúdo ainda</p>
          <p className="text-sm">Crie Temas na aba Conteúdo para visualizar o fluxo.</p>
        </div>
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-3">
      {/* toolbar */}
      <div className="flex items-center gap-2 flex-wrap">
        <div className="flex items-center gap-3 rounded-lg border border-border/60 bg-card px-4 py-2 text-sm text-muted-foreground">
          <span className="flex items-center gap-1"><span style={{ color: "#a855f7" }}>●</span> {categories.length} Temas</span>
          <span className="flex items-center gap-1"><span style={{ color: "#3b82f6" }}>●</span> {modules.length} Módulos</span>
          <span className="flex items-center gap-1"><span style={{ color: "#10b981" }}>●</span> {lessons.length} Aulas</span>
        </div>
        <div className="ml-auto flex gap-2">
          <Button size="sm" variant="outline" onClick={resetLayout}>
            <RotateCcw className="mr-1 h-3 w-3" /> Reorganizar
          </Button>
          <Button size="sm" variant="outline" onClick={fitView}>
            <Maximize2 className="mr-1 h-3 w-3" /> Ajustar tela
          </Button>
        </div>
      </div>

      {/* canvas */}
      <div
        className="relative overflow-hidden rounded-xl border border-border/60"
        style={{ height: 560, background: "#0f172a", cursor: "grab" }}
      >
        {/* dot grid background */}
        <svg style={{ position: "absolute", inset: 0, width: "100%", height: "100%", pointerEvents: "none" }}>
          <defs>
            <pattern id="dots" x={pan.x % (20 * zoom)} y={pan.y % (20 * zoom)} width={20 * zoom} height={20 * zoom} patternUnits="userSpaceOnUse">
              <circle cx={1} cy={1} r={1} fill="#1e293b" />
            </pattern>
          </defs>
          <rect width="100%" height="100%" fill="url(#dots)" />
        </svg>

        {/* column headers */}
        <div style={{ position: "absolute", top: 12, left: 0, width: "100%", pointerEvents: "none" }}>
          {[
            { label: "TEMAS", color: "#7c3aed", x: COL_X[0] * zoom + pan.x },
            { label: "MÓDULOS", color: "#2563eb", x: COL_X[1] * zoom + pan.x },
            { label: "AULAS", color: "#059669", x: COL_X[2] * zoom + pan.x },
          ].map((col) => (
            <span
              key={col.label}
              style={{
                position: "absolute",
                left: col.x,
                fontSize: 10,
                fontWeight: 700,
                color: col.color,
                letterSpacing: "0.1em",
                fontFamily: "Space Grotesk, sans-serif",
              }}
            >
              {col.label}
            </span>
          ))}
        </div>

        {/* main SVG */}
        <svg
          ref={svgRef}
          style={{ width: "100%", height: "100%", userSelect: "none" }}
          onMouseDown={onSvgMouseDown}
          onMouseMove={onMouseMove}
          onMouseUp={onMouseUp}
          onMouseLeave={onMouseUp}
          onWheel={onWheel}
        >
          <g transform={`translate(${pan.x},${pan.y}) scale(${zoom})`}>
            {/* edges */}
            {edges.map((edge, i) => {
              const from = nodeMap[edge.from];
              const to = nodeMap[edge.to];
              if (!from || !to) return null;
              const x1 = from.x + from.width;
              const y1 = from.y + from.height / 2;
              const x2 = to.x;
              const y2 = to.y + to.height / 2;
              return (
                <g key={i}>
                  <path
                    d={getCurvedPath(x1, y1, x2, y2)}
                    fill="none"
                    stroke={edge.color}
                    strokeWidth={1.5}
                    strokeOpacity={0.6}
                    strokeDasharray="6 3"
                  >
                    <animate attributeName="stroke-dashoffset" from="0" to="-18" dur="1s" repeatCount="indefinite" />
                  </path>
                  {/* arrowhead */}
                  <circle cx={x2} cy={y2} r={3} fill={edge.color} opacity={0.8} />
                </g>
              );
            })}

            {/* nodes */}
            {nodes.map((node) => (
              <FlowNode
                key={node.id}
                node={node}
                selected={selectedId === node.id}
                onMouseDown={onNodeMouseDown}
              />
            ))}
          </g>
        </svg>

        {/* zoom indicator */}
        <div style={{
          position: "absolute", bottom: 12, right: 12,
          background: "rgba(15,23,42,0.8)",
          border: "1px solid #1e293b",
          borderRadius: 6,
          padding: "4px 10px",
          fontSize: 11,
          color: "#64748b",
          fontFamily: "monospace",
        }}>
          {Math.round(zoom * 100)}%
        </div>

        {/* legend */}
        <div style={{
          position: "absolute", bottom: 12, left: 12,
          background: "rgba(15,23,42,0.8)",
          border: "1px solid #1e293b",
          borderRadius: 6,
          padding: "6px 10px",
          fontSize: 10,
          color: "#64748b",
          fontFamily: "Space Grotesk, sans-serif",
          display: "flex",
          gap: 12,
        }}>
          <span>🖱 Arrastar nó</span>
          <span>✋ Arrastar canvas</span>
          <span>🔎 Scroll = zoom</span>
        </div>
      </div>
    </div>
  );
}
