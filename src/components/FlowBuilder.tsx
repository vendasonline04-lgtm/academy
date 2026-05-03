import { useEffect, useRef, useState, useCallback } from "react";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Maximize2, RotateCcw, Plus, X, Save, GitBranch, Loader2 } from "lucide-react";
import { toast } from "sonner";

type Tier = "free" | "basic" | "premium";

type Category = {
  id: string; title: string; slug: string;
  description: string | null; sort_order: number; access_tier: Tier;
};
type ModuleRow = {
  id: string; category_id: string; title: string;
  description: string | null; sort_order: number; access_tier: Tier;
};
type Lesson = {
  id: string; module_id: string | null; category_id: string;
  title: string; duration_seconds: number | null; sort_order: number;
  published: boolean; access_tier: Tier; panda_embed_url: string;
};

const NODE_W = 200;
const NODE_H = 72;
const COL_X = [60, 330, 600];
const ROW_GAP = 110;

type FlowNode = {
  id: string; kind: "category" | "module" | "lesson";
  label: string; tier: Tier; published?: boolean;
  childCount: number; x: number; y: number;
};
type FlowEdge = { fromId: string; toId: string };
type FormState = {
  kind: "category" | "module" | "lesson";
  parentId?: string; categoryId?: string;
  title: string; tier: Tier; panda_embed_url?: string;
};

const KIND_STYLE = {
  category: { bg: "#f5f3ff", border: "#7c3aed", accent: "#7c3aed", icon: "📚", label: "Tema" },
  module:   { bg: "#eff6ff", border: "#2563eb", accent: "#2563eb", icon: "📦", label: "Módulo" },
  lesson:   { bg: "#f0fdf4", border: "#16a34a", accent: "#16a34a", icon: "🎬", label: "Aula" },
};
const TIER_LABEL: Record<Tier, string> = { free: "Free", basic: "Básico", premium: "Premium" };
const TIER_COLOR: Record<Tier, string> = { free: "#6b7280", basic: "#2563eb", premium: "#d97706" };

function slugify(s: string) {
  return s.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/[^a-z0-9]+/g, "-").replace(/(^-|-$)/g, "");
}

function buildLayout(cats: Category[], mods: ModuleRow[], lsns: Lesson[]) {
  const nodes: FlowNode[] = [];
  const edges: FlowEdge[] = [];
  let catY = 40;

  cats.forEach((cat) => {
    const catMods = mods.filter((m) => m.category_id === cat.id);
    const totalRows = catMods.reduce((acc, mod) => {
      const c = lsns.filter((l) => l.module_id === mod.id).length;
      return acc + Math.max(c, 1);
    }, Math.max(catMods.length === 0 ? 1 : 0, 0));

    nodes.push({
      id: `cat-${cat.id}`, kind: "category", label: cat.title,
      tier: cat.access_tier, childCount: catMods.length,
      x: COL_X[0], y: catY,
    });

    let modY = catY;
    catMods.forEach((mod) => {
      const modLessons = lsns.filter((l) => l.module_id === mod.id);
      nodes.push({
        id: `mod-${mod.id}`, kind: "module", label: mod.title,
        tier: mod.access_tier, childCount: modLessons.length,
        x: COL_X[1], y: modY,
      });
      edges.push({ fromId: `cat-${cat.id}`, toId: `mod-${mod.id}` });

      let lsnY = modY;
      modLessons.forEach((lsn) => {
        nodes.push({
          id: `lsn-${lsn.id}`, kind: "lesson", label: lsn.title,
          tier: lsn.access_tier, published: lsn.published, childCount: 0,
          x: COL_X[2], y: lsnY,
        });
        edges.push({ fromId: `mod-${mod.id}`, toId: `lsn-${lsn.id}` });
        lsnY += ROW_GAP;
      });
      modY += Math.max(modLessons.length, 1) * ROW_GAP;
    });

    catY += Math.max(totalRows, 1) * ROW_GAP;
  });

  return { nodes, edges };
}

function curvePath(x1: number, y1: number, x2: number, y2: number) {
  const mx = (x1 + x2) / 2;
  return `M${x1},${y1} C${mx},${y1} ${mx},${y2} ${x2},${y2}`;
}

function NodeForm({ form, onSave, onClose, saving }: {
  form: FormState; onSave: (f: FormState) => void;
  onClose: () => void; saving: boolean;
}) {
  const [local, setLocal] = useState(form);
  const s = KIND_STYLE[form.kind];
  return (
    <div style={{
      position: "absolute", top: 16, right: 16, width: 272,
      background: "#fff", border: `2px solid ${s.border}`,
      borderRadius: 14, padding: 18,
      boxShadow: "0 8px 32px rgba(0,0,0,0.13)", zIndex: 100,
    }}>
      <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginBottom: 14 }}>
        <span style={{ fontWeight: 700, fontSize: 14, color: s.accent, display: "flex", alignItems: "center", gap: 6 }}>
          {s.icon} Novo {s.label}
        </span>
        <button onClick={onClose} style={{ background: "none", border: "none", cursor: "pointer", color: "#9ca3af" }}>
          <X size={15} />
        </button>
      </div>

      <div style={{ marginBottom: 10 }}>
        <Label style={{ fontSize: 12, color: "#6b7280" }}>Título</Label>
        <Input autoFocus value={local.title}
          onChange={(e) => setLocal({ ...local, title: e.target.value })}
          onKeyDown={(e) => e.key === "Enter" && onSave(local)}
          style={{ marginTop: 4, fontSize: 13 }}
          placeholder={`Nome do ${s.label.toLowerCase()}...`} />
      </div>

      {form.kind === "lesson" && (
        <div style={{ marginBottom: 10 }}>
          <Label style={{ fontSize: 12, color: "#6b7280" }}>URL Pandavideo</Label>
          <Input value={local.panda_embed_url ?? ""}
            onChange={(e) => setLocal({ ...local, panda_embed_url: e.target.value })}
            style={{ marginTop: 4, fontSize: 13 }} placeholder="https://player-vz-..." />
        </div>
      )}

      <div style={{ marginBottom: 14 }}>
        <Label style={{ fontSize: 12, color: "#6b7280" }}>Acesso</Label>
        <div style={{ display: "flex", gap: 5, marginTop: 6 }}>
          {(["free", "basic", "premium"] as Tier[]).map((t) => (
            <button key={t} onClick={() => setLocal({ ...local, tier: t })} style={{
              flex: 1, padding: "4px 0", borderRadius: 6,
              border: `1.5px solid ${local.tier === t ? TIER_COLOR[t] : "#e5e7eb"}`,
              background: local.tier === t ? `${TIER_COLOR[t]}18` : "#f9fafb",
              color: local.tier === t ? TIER_COLOR[t] : "#9ca3af",
              fontSize: 11, fontWeight: 600, cursor: "pointer",
            }}>
              {TIER_LABEL[t]}
            </button>
          ))}
        </div>
      </div>

      <Button onClick={() => onSave(local)} disabled={saving || !local.title.trim()}
        style={{ width: "100%", background: s.accent, color: "#fff", fontSize: 13 }}>
        {saving ? <Loader2 size={13} className="animate-spin mr-1" /> : <Save size={13} className="mr-1" />}
        Salvar {s.label}
      </Button>
    </div>
  );
}

export function FlowBuilder() {
  const [cats, setCats] = useState<Category[]>([]);
  const [mods, setMods] = useState<ModuleRow[]>([]);
  const [lsns, setLsns] = useState<Lesson[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [nodes, setNodes] = useState<FlowNode[]>([]);
  const [edges, setEdges] = useState<FlowEdge[]>([]);
  const [pan, setPan] = useState({ x: 40, y: 20 });
  const [zoom, setZoom] = useState(1);
  const [form, setForm] = useState<FormState | null>(null);

  const dragging = useRef<{ id: string; ox: number; oy: number; mx: number; my: number } | null>(null);
  const panning = useRef<{ sx: number; sy: number; px: number; py: number } | null>(null);
  const svgRef = useRef<SVGSVGElement>(null);

  const load = useCallback(async () => {
    setLoading(true);
    const [{ data: c }, { data: m }, { data: l }] = await Promise.all([
      supabase.from("categories").select("*").order("sort_order"),
      supabase.from("modules").select("*").order("sort_order"),
      supabase.from("lessons").select("*").order("sort_order"),
    ]);
    const C = (c ?? []) as Category[];
    const M = (m ?? []) as ModuleRow[];
    const L = (l ?? []) as Lesson[];
    setCats(C); setMods(M); setLsns(L);
    const { nodes: n, edges: e } = buildLayout(C, M, L);
    setNodes(n); setEdges(e);
    setLoading(false);
  }, []);

  useEffect(() => { load(); }, [load]);

  const resetLayout = useCallback(() => {
    const { nodes: n, edges: e } = buildLayout(cats, mods, lsns);
    setNodes(n); setEdges(e); setPan({ x: 40, y: 20 }); setZoom(1);
  }, [cats, mods, lsns]);

  const fitView = useCallback(() => {
    if (!nodes.length || !svgRef.current) return;
    const W = svgRef.current.clientWidth, H = svgRef.current.clientHeight;
    const minX = Math.min(...nodes.map((n) => n.x)) - 20;
    const maxX = Math.max(...nodes.map((n) => n.x + NODE_W)) + 20;
    const minY = Math.min(...nodes.map((n) => n.y)) - 20;
    const maxY = Math.max(...nodes.map((n) => n.y + NODE_H)) + 20;
    const z = Math.min(W / (maxX - minX), H / (maxY - minY), 1.4);
    setZoom(z);
    setPan({ x: -minX * z + (W - (maxX - minX) * z) / 2, y: -minY * z + (H - (maxY - minY) * z) / 2 });
  }, [nodes]);

  const handleSave = useCallback(async (f: FormState) => {
    if (!f.title.trim()) return;
    setSaving(true);
    try {
      if (f.kind === "category") {
        const { error } = await supabase.from("categories").insert({
          title: f.title, slug: slugify(f.title),
          sort_order: cats.length, access_tier: f.tier,
        });
        if (error) throw error;
        toast.success("Tema criado!");
      } else if (f.kind === "module") {
        const { error } = await supabase.from("modules").insert({
          title: f.title, category_id: f.parentId!,
          sort_order: mods.filter((m) => m.category_id === f.parentId).length,
          access_tier: f.tier,
        });
        if (error) throw error;
        toast.success("Módulo criado!");
      } else {
        const { error } = await supabase.from("lessons").insert({
          title: f.title, module_id: f.parentId!, category_id: f.categoryId!,
          panda_embed_url: f.panda_embed_url ?? "",
          sort_order: lsns.filter((l) => l.module_id === f.parentId).length,
          published: true, access_tier: f.tier,
        });
        if (error) throw error;
        toast.success("Aula criada!");
      }
      setForm(null);
      await load();
    } catch (e: any) {
      toast.error(e.message ?? "Erro ao salvar");
    } finally {
      setSaving(false);
    }
  }, [cats, mods, lsns, load]);

  const openForm = useCallback((kind: FormState["kind"], parentId?: string, categoryId?: string) => {
    setForm({ kind, parentId, categoryId, title: "", tier: "free", panda_embed_url: "" });
  }, []);

  const onNodeDown = useCallback((e: React.MouseEvent, id: string) => {
    e.stopPropagation();
    const node = nodes.find((n) => n.id === id)!;
    dragging.current = { id, ox: node.x, oy: node.y, mx: e.clientX, my: e.clientY };
  }, [nodes]);

  const onSvgDown = useCallback((e: React.MouseEvent) => {
    panning.current = { sx: e.clientX, sy: e.clientY, px: pan.x, py: pan.y };
  }, [pan]);

  const onMouseMove = useCallback((e: React.MouseEvent) => {
    if (dragging.current) {
      const dx = (e.clientX - dragging.current.mx) / zoom;
      const dy = (e.clientY - dragging.current.my) / zoom;
      setNodes((prev) => prev.map((n) =>
        n.id === dragging.current!.id
          ? { ...n, x: dragging.current!.ox + dx, y: dragging.current!.oy + dy }
          : n
      ));
    } else if (panning.current) {
      setPan({
        x: panning.current.px + (e.clientX - panning.current.sx),
        y: panning.current.py + (e.clientY - panning.current.sy),
      });
    }
  }, [zoom]);

  const onMouseUp = useCallback(() => { dragging.current = null; panning.current = null; }, []);
  const onWheel = useCallback((e: React.WheelEvent) => {
    e.preventDefault();
    setZoom((z) => Math.min(2, Math.max(0.3, z - e.deltaY * 0.001)));
  }, []);

  const nodeMap = Object.fromEntries(nodes.map((n) => [n.id, n]));
  const rawId = (nodeId: string) => nodeId.replace(/^(cat|mod|lsn)-/, "");

  if (loading) {
    return (
      <div className="flex h-96 items-center justify-center text-muted-foreground">
        <Loader2 className="h-5 w-5 animate-spin mr-2" /> Carregando fluxo...
      </div>
    );
  }

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
      {/* Toolbar */}
      <div style={{ display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
        <div style={{
          display: "flex", gap: 14, padding: "6px 14px",
          background: "#f9fafb", border: "1px solid #e5e7eb",
          borderRadius: 8, fontSize: 12, color: "#6b7280",
        }}>
          {(["category", "module", "lesson"] as const).map((k) => (
            <span key={k} style={{ display: "flex", alignItems: "center", gap: 5 }}>
              <span style={{ width: 8, height: 8, borderRadius: 2, background: KIND_STYLE[k].accent, display: "inline-block" }} />
              {KIND_STYLE[k].label}s: <strong style={{ color: "#374151", marginLeft: 2 }}>
                {k === "category" ? cats.length : k === "module" ? mods.length : lsns.length}
              </strong>
            </span>
          ))}
        </div>
        <div style={{ marginLeft: "auto", display: "flex", gap: 8 }}>
          <Button size="sm" variant="outline" onClick={() => openForm("category")}>
            <Plus size={13} className="mr-1" style={{ color: KIND_STYLE.category.accent }} /> Novo Tema
          </Button>
          <Button size="sm" variant="outline" onClick={resetLayout}>
            <RotateCcw size={13} className="mr-1" /> Reorganizar
          </Button>
          <Button size="sm" variant="outline" onClick={fitView}>
            <Maximize2 size={13} className="mr-1" /> Ajustar tela
          </Button>
        </div>
      </div>

      {/* Column headers */}
      <div style={{ display: "flex", paddingLeft: pan.x + 4, gap: 0 }}>
        {(["category", "module", "lesson"] as const).map((k, i) => (
          <div key={k} style={{
            width: NODE_W * zoom,
            marginLeft: i === 0 ? 0 : (COL_X[i] - COL_X[i - 1] - NODE_W) * zoom,
            fontSize: 10, fontWeight: 800, letterSpacing: "0.1em",
            color: KIND_STYLE[k].accent, textTransform: "uppercase",
          }}>
            {KIND_STYLE[k].label}s
          </div>
        ))}
      </div>

      {/* Canvas */}
      <div style={{
        position: "relative", height: 540,
        background: "#f8fafc", border: "1.5px solid #e2e8f0",
        borderRadius: 16, overflow: "hidden", cursor: "grab",
      }}>
        {/* dot grid */}
        <svg style={{ position: "absolute", inset: 0, width: "100%", height: "100%", pointerEvents: "none" }}>
          <defs>
            <pattern id="dotgrid"
              x={pan.x % (24 * zoom)} y={pan.y % (24 * zoom)}
              width={24 * zoom} height={24 * zoom} patternUnits="userSpaceOnUse">
              <circle cx={1.5} cy={1.5} r={1.2} fill="#cbd5e1" />
            </pattern>
          </defs>
          <rect width="100%" height="100%" fill="url(#dotgrid)" />
        </svg>

        {/* Flow SVG */}
        <svg ref={svgRef} style={{ width: "100%", height: "100%", userSelect: "none" }}
          onMouseDown={onSvgDown} onMouseMove={onMouseMove}
          onMouseUp={onMouseUp} onMouseLeave={onMouseUp} onWheel={onWheel}>
          <g transform={`translate(${pan.x},${pan.y}) scale(${zoom})`}>

            {/* Edges */}
            {edges.map((edge, i) => {
              const from = nodeMap[edge.fromId];
              const to = nodeMap[edge.toId];
              if (!from || !to) return null;
              const x1 = from.x + NODE_W + 24; // after the + button
              const y1 = from.y + NODE_H / 2;
              const x2 = to.x;
              const y2 = to.y + NODE_H / 2;
              const color = KIND_STYLE[to.kind].border;
              return (
                <g key={i}>
                  <path d={curvePath(x1, y1, x2, y2)}
                    fill="none" stroke={color} strokeWidth={1.8} strokeOpacity={0.4} />
                  <polygon
                    points={`${x2},${y2} ${x2 - 8},${y2 - 4} ${x2 - 8},${y2 + 4}`}
                    fill={color} opacity={0.55} />
                </g>
              );
            })}

            {/* Nodes */}
            {nodes.map((node) => {
              const s = KIND_STYLE[node.kind];
              const rid = rawId(node.id);
              const bx = node.x + NODE_W + 2;
              const by = node.y + (NODE_H - 24) / 2;

              return (
                <g key={node.id}>
                  {/* draggable card */}
                  <g onMouseDown={(e) => onNodeDown(e, node.id)} style={{ cursor: "grab" }}>
                    {/* shadow */}
                    <rect x={node.x + 2} y={node.y + 3} width={NODE_W} height={NODE_H}
                      rx={10} fill="rgba(0,0,0,0.05)" />
                    {/* body */}
                    <rect x={node.x} y={node.y} width={NODE_W} height={NODE_H}
                      rx={10} fill={s.bg} stroke={s.border} strokeWidth={1.5} />
                    {/* left bar */}
                    <rect x={node.x} y={node.y} width={5} height={NODE_H} rx={2} fill={s.accent} />
                    {/* icon */}
                    <text x={node.x + 18} y={node.y + NODE_H / 2 + 1}
                      fontSize={17} dominantBaseline="middle" textAnchor="middle">{s.icon}</text>
                    {/* title */}
                    <foreignObject x={node.x + 32} y={node.y + 7} width={NODE_W - 40} height={34}>
                      <div style={{
                        fontSize: 12, fontWeight: 700, color: "#1e293b",
                        lineHeight: "1.3", overflow: "hidden",
                        display: "-webkit-box", WebkitLineClamp: 2, WebkitBoxOrient: "vertical",
                        fontFamily: "Space Grotesk, sans-serif",
                      }}>
                        {node.label}
                      </div>
                    </foreignObject>
                    {/* tier badge */}
                    <rect x={node.x + 32} y={node.y + NODE_H - 21} width={46} height={13} rx={4}
                      fill={`${TIER_COLOR[node.tier]}20`} stroke={`${TIER_COLOR[node.tier]}55`} strokeWidth={0.8} />
                    <text x={node.x + 55} y={node.y + NODE_H - 12} fontSize={8.5} textAnchor="middle"
                      fill={TIER_COLOR[node.tier]} fontWeight={700} fontFamily="Space Grotesk, sans-serif">
                      {TIER_LABEL[node.tier]}
                    </text>
                    {/* published dot */}
                    {node.kind === "lesson" && (
                      <circle cx={node.x + NODE_W - 12} cy={node.y + 13} r={4.5}
                        fill={node.published ? "#16a34a" : "#dc2626"} opacity={0.85} />
                    )}
                    {/* child count */}
                    {node.kind !== "lesson" && (
                      <text x={node.x + NODE_W - 12} y={node.y + 15}
                        fontSize={9} textAnchor="middle" dominantBaseline="middle"
                        fill={s.accent} fontWeight={800} fontFamily="monospace">
                        {node.childCount}
                      </text>
                    )}
                  </g>

                  {/* + button (outside drag group so it gets its own click) */}
                  {node.kind !== "lesson" && (() => {
                    const childKind = node.kind === "category" ? "module" : "lesson";
                    const catId = node.kind === "category"
                      ? rid
                      : mods.find((m) => m.id === rid)?.category_id ?? "";
                    return (
                      <g onClick={(e) => { e.stopPropagation(); openForm(childKind as FormState["kind"], rid, catId); }}
                        style={{ cursor: "pointer" }}>
                        <rect x={bx} y={by} width={24} height={24} rx={7}
                          fill={s.accent} />
                        <text x={bx + 12} y={by + 13} fontSize={17} textAnchor="middle"
                          dominantBaseline="middle" fill="#fff" fontWeight={300}>+</text>
                      </g>
                    );
                  })()}
                </g>
              );
            })}
          </g>
        </svg>

        {/* Form panel */}
        {form && (
          <NodeForm form={form} saving={saving} onSave={handleSave} onClose={() => setForm(null)} />
        )}

        {/* Empty state */}
        {nodes.length === 0 && (
          <div style={{
            position: "absolute", inset: 0, display: "flex",
            flexDirection: "column", alignItems: "center", justifyContent: "center",
            color: "#94a3b8", gap: 10, pointerEvents: "none",
          }}>
            <GitBranch size={34} opacity={0.4} />
            <p style={{ fontSize: 15, fontWeight: 600, color: "#64748b" }}>Nenhum conteúdo ainda</p>
            <p style={{ fontSize: 13 }}>Clique em "Novo Tema" na barra acima para começar</p>
          </div>
        )}

        {/* Zoom */}
        <div style={{
          position: "absolute", bottom: 12, right: 12,
          background: "rgba(255,255,255,0.92)", border: "1px solid #e2e8f0",
          borderRadius: 6, padding: "3px 9px", fontSize: 11,
          color: "#64748b", fontFamily: "monospace",
        }}>
          {Math.round(zoom * 100)}%
        </div>

        {/* Hint */}
        <div style={{
          position: "absolute", bottom: 12, left: 12,
          background: "rgba(255,255,255,0.92)", border: "1px solid #e2e8f0",
          borderRadius: 6, padding: "4px 10px", fontSize: 10,
          color: "#94a3b8", display: "flex", gap: 10,
        }}>
          <span>🖱 Arrastar nó</span>
          <span>✋ Pan canvas</span>
          <span>🔎 Scroll = zoom</span>
          <span><span style={{ color: "#16a34a" }}>●</span> publicado</span>
          <span><span style={{ color: "#dc2626" }}>●</span> rascunho</span>
        </div>
      </div>
    </div>
  );
}
