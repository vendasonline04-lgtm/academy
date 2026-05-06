import { useEffect, useRef, useState, useCallback } from "react";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { CoverUpload } from "@/components/CoverUpload";
import { LessonExtras } from "@/components/LessonExtras";
import { Maximize2, RotateCcw, Plus, X, Save, GitBranch, Loader2, Trash2 } from "lucide-react";
import { toast } from "sonner";

type Tier = "free" | "basic" | "premium";
type Category = { id: string; title: string; slug: string; description: string | null; cover_url: string | null; sort_order: number; access_tier: Tier };
type ModuleRow = { id: string; category_id: string; title: string; description: string | null; cover_url: string | null; sort_order: number; access_tier: Tier };
type Lesson = { id: string; module_id: string | null; category_id: string; title: string; duration_seconds: number | null; sort_order: number; published: boolean; access_tier: Tier; panda_embed_url: string };

const NODE_W = 210;
const NODE_H = 76;
const COL_X = [60, 340, 620];
const ROW_GAP = 114;
const LAYOUT_KEY = "flow-layout-v1";

type SavedPositions = Record<string, { x: number; y: number }>;
function loadSavedPositions(): SavedPositions {
  if (typeof window === "undefined") return {};
  try {
    const raw = localStorage.getItem(LAYOUT_KEY);
    return raw ? (JSON.parse(raw) as SavedPositions) : {};
  } catch { return {}; }
}
function persistPositions(p: SavedPositions) {
  try { localStorage.setItem(LAYOUT_KEY, JSON.stringify(p)); } catch {}
}
function clearSavedPositions() {
  try { localStorage.removeItem(LAYOUT_KEY); } catch {}
}

type FlowNode = { id: string; kind: "category" | "module" | "lesson"; label: string; tier: Tier; published?: boolean; childCount: number; x: number; y: number };
type FlowEdge = { fromId: string; toId: string };
type FormMode = "create" | "edit";
type FormState = {
  mode: FormMode;
  kind: "category" | "module" | "lesson";
  recordId?: string;
  parentId?: string;
  categoryId?: string;
  title: string;
  tier: Tier;
  slug?: string;
  description?: string;
  cover_url?: string | null;
  sort_order?: number;
  panda_embed_url?: string;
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

function buildLayout(cats: Category[], mods: ModuleRow[], lsns: Lesson[], saved: SavedPositions = {}) {
  const nodes: FlowNode[] = [];
  const edges: FlowEdge[] = [];
  let catY = 40;
  cats.forEach((cat) => {
    const catMods = mods.filter((m) => m.category_id === cat.id);
    const totalRows = catMods.length === 0 ? 1 : catMods.reduce((acc, mod) => acc + Math.max(lsns.filter((l) => l.module_id === mod.id).length, 1), 0);
    const catId = `cat-${cat.id}`;
    const catPos = saved[catId];
    nodes.push({ id: catId, kind: "category", label: cat.title, tier: cat.access_tier, childCount: catMods.length, x: catPos?.x ?? COL_X[0], y: catPos?.y ?? catY });
    let modY = catY;
    catMods.forEach((mod) => {
      const ml = lsns.filter((l) => l.module_id === mod.id);
      const modId = `mod-${mod.id}`;
      const modPos = saved[modId];
      nodes.push({ id: modId, kind: "module", label: mod.title, tier: mod.access_tier, childCount: ml.length, x: modPos?.x ?? COL_X[1], y: modPos?.y ?? modY });
      edges.push({ fromId: `cat-${cat.id}`, toId: `mod-${mod.id}` });
      let lsnY = modY;
      ml.forEach((lsn) => {
        const lsnId = `lsn-${lsn.id}`;
        const lsnPos = saved[lsnId];
        nodes.push({ id: lsnId, kind: "lesson", label: lsn.title, tier: lsn.access_tier, published: lsn.published, childCount: 0, x: lsnPos?.x ?? COL_X[2], y: lsnPos?.y ?? lsnY });
        edges.push({ fromId: `mod-${mod.id}`, toId: `lsn-${lsn.id}` });
        lsnY += ROW_GAP;
      });
      modY += Math.max(ml.length, 1) * ROW_GAP;
    });
    catY += totalRows * ROW_GAP;
  });
  return { nodes, edges };
}

function curvePath(x1: number, y1: number, x2: number, y2: number) {
  const mx = (x1 + x2) / 2;
  return `M${x1},${y1} C${mx},${y1} ${mx},${y2} ${x2},${y2}`;
}

function NodeForm({ form, onSave, onClose, onDelete, saving, currentUserId, isAdmin }: {
  form: FormState; onSave: (f: FormState) => void;
  onClose: () => void; onDelete?: () => void; saving: boolean;
  currentUserId: string; isAdmin: boolean;
}) {
  const [local, setLocal] = useState(form);
  const s = KIND_STYLE[form.kind];
  const isEdit = form.mode === "edit";

  return (
    <div style={{
      position: "absolute", top: 16, right: 16, width: 340, maxHeight: "calc(100% - 32px)", overflowY: "auto",
      background: "#fff", border: `2px solid ${s.border}`,
      borderRadius: 14, padding: 18,
      boxShadow: "0 8px 32px rgba(0,0,0,0.14)", zIndex: 100,
    }}>
      <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginBottom: 14 }}>
        <span style={{ fontWeight: 700, fontSize: 13, color: s.accent, display: "flex", alignItems: "center", gap: 6 }}>
          {s.icon} {isEdit ? "Editar" : "Novo"} {s.label}
        </span>
        <button onClick={onClose} style={{ background: "none", border: "none", cursor: "pointer", color: "#9ca3af" }}>
          <X size={15} />
        </button>
      </div>

      <div style={{ marginBottom: 10 }}>
        <Label style={{ fontSize: 12, color: "#6b7280" }}>Título</Label>
        <Input autoFocus value={local.title}
          onChange={(e) => setLocal({ ...local, title: e.target.value, slug: local.kind === "category" && !isEdit ? slugify(e.target.value) : local.slug })}
          style={{ marginTop: 4, fontSize: 13 }}
          placeholder={`Nome do ${s.label.toLowerCase()}...`} />
      </div>

      {form.kind === "category" && (
        <div style={{ marginBottom: 10 }}>
          <Label style={{ fontSize: 12, color: "#6b7280" }}>Slug</Label>
          <Input value={local.slug ?? ""} onChange={(e) => setLocal({ ...local, slug: e.target.value })}
            style={{ marginTop: 4, fontSize: 12 }} placeholder="meu-tema" />
        </div>
      )}

      {(form.kind === "category" || form.kind === "module") && (
        <div style={{ marginBottom: 10 }}>
          <Label style={{ fontSize: 12, color: "#6b7280" }}>Descrição</Label>
          <Textarea rows={2} value={local.description ?? ""} onChange={(e) => setLocal({ ...local, description: e.target.value })}
            style={{ marginTop: 4, fontSize: 12 }} />
        </div>
      )}
      {form.kind === "category" && (
        <div style={{ marginBottom: 10 }}>
          <Label style={{ fontSize: 12, color: "#6b7280" }}>Capa</Label>
          <div style={{ marginTop: 4 }}>
            <CoverUpload value={local.cover_url ?? null} onChange={(url) => setLocal({ ...local, cover_url: url })}
              folder="categories" />
          </div>
        </div>
      )}

      {form.kind === "lesson" && (
        <LessonVideoField
          value={local.panda_embed_url ?? ""}
          onChange={(v) => setLocal({ ...local, panda_embed_url: v })}
        />
      )}

      <div style={{ marginBottom: 10 }}>
        <Label style={{ fontSize: 12, color: "#6b7280" }}>Ordem</Label>
        <Input type="number" value={local.sort_order ?? 0}
          onChange={(e) => setLocal({ ...local, sort_order: Number(e.target.value) })}
          style={{ marginTop: 4, fontSize: 12 }} />
      </div>

      {isEdit && form.kind === "lesson" && form.recordId && (
        <div style={{ marginBottom: 14, paddingTop: 6, borderTop: "1px solid #e5e7eb", paddingBottom: 6 }}>
          <LessonExtras lessonId={form.recordId} userId={currentUserId} isAdmin={isAdmin} showQA={false} layout="stacked" />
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

      <div style={{ display: "flex", gap: 8 }}>
        <Button onClick={() => onSave(local)} disabled={saving || !local.title.trim()}
          style={{ flex: 1, background: s.accent, color: "#fff", fontSize: 13 }}>
          {saving ? <Loader2 size={13} className="animate-spin mr-1" /> : <Save size={13} className="mr-1" />}
          Salvar
        </Button>
        {isEdit && onDelete && (
          <Button onClick={onDelete} disabled={saving} variant="outline"
            style={{ fontSize: 13, borderColor: "#fca5a5", color: "#dc2626" }}>
            <Trash2 size={13} />
          </Button>
        )}
      </div>

    </div>
  );
}

function LessonVideoField({ value, onChange }: { value: string; onChange: (v: string) => void }) {
  const detected: "url" | "embed" = value.trim().startsWith("<") ? "embed" : "url";
  const [mode, setMode] = useState<"url" | "embed">(detected);
  return (
    <div style={{ marginBottom: 10 }}>
      <Label style={{ fontSize: 12, color: "#6b7280" }}>Vídeo da aula</Label>
      <div style={{ display: "flex", gap: 6, marginTop: 6, marginBottom: 6 }}>
        {(["url", "embed"] as const).map((m) => (
          <button key={m} type="button" onClick={() => setMode(m)} style={{
            flex: 1, padding: "5px 0", borderRadius: 6,
            border: `1.5px solid ${mode === m ? "#16a34a" : "#e5e7eb"}`,
            background: mode === m ? "#16a34a18" : "#f9fafb",
            color: mode === m ? "#16a34a" : "#9ca3af",
            fontSize: 11, fontWeight: 600, cursor: "pointer",
          }}>{m === "url" ? "URL" : "Incorporar (Embed)"}</button>
        ))}
      </div>
      {mode === "url" ? (
        <Input value={value} onChange={(e) => onChange(e.target.value)}
          style={{ fontSize: 12 }} placeholder="https://player-vz-... ou https://youtube.com/..." />
      ) : (
        <Textarea rows={4} value={value} onChange={(e) => onChange(e.target.value)}
          style={{ fontSize: 11, fontFamily: "monospace" }}
          placeholder='<iframe src="..." allowfullscreen></iframe>' />
      )}
    </div>
  );
}

type CreatedPayload = {
  kind: "category" | "module" | "lesson";
  id: string;
  categoryId?: string;
  moduleId?: string;
};

export function FlowBuilder({ onRefresh }: { onRefresh?: (created?: CreatedPayload) => void | Promise<void> } = {}) {
  const [cats, setCats] = useState<Category[]>([]);
  const [mods, setMods] = useState<ModuleRow[]>([]);
  const [lsns, setLsns] = useState<Lesson[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [currentUserId, setCurrentUserId] = useState<string>("");
  const [nodes, setNodes] = useState<FlowNode[]>([]);
  const [edges, setEdges] = useState<FlowEdge[]>([]);
  const [pan, setPan] = useState({ x: 40, y: 20 });
  const [zoom, setZoom] = useState(1);
  const [form, setForm] = useState<FormState | null>(null);
  const [hoveredId, setHoveredId] = useState<string | null>(null);
  const [dirty, setDirty] = useState(false);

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
    const C = (c ?? []) as Category[]; const M = (m ?? []) as ModuleRow[]; const L = (l ?? []) as Lesson[];
    setCats(C); setMods(M); setLsns(L);
    const saved = loadSavedPositions();
    const { nodes: n, edges: e } = buildLayout(C, M, L, saved);
    setNodes(n); setEdges(e); setDirty(false); setLoading(false);
  }, []);

  useEffect(() => { load(); }, [load]);

  useEffect(() => {
    supabase.auth.getUser().then(({ data }) => setCurrentUserId(data.user?.id ?? ""));
  }, []);

  const resetLayout = useCallback(() => {
    clearSavedPositions();
    const { nodes: n, edges: e } = buildLayout(cats, mods, lsns);
    setNodes(n); setEdges(e); setPan({ x: 40, y: 20 }); setZoom(1); setDirty(false);
    toast.success("Layout reorganizado");
  }, [cats, mods, lsns]);

  const saveLayout = useCallback(() => {
    const positions: SavedPositions = {};
    nodes.forEach((n) => { positions[n.id] = { x: n.x, y: n.y }; });
    persistPositions(positions);
    setDirty(false);
    toast.success("Layout salvo!");
  }, [nodes]);

  const fitView = useCallback(() => {
    if (!nodes.length || !svgRef.current) return;
    const W = svgRef.current.clientWidth, H = svgRef.current.clientHeight;
    const minX = Math.min(...nodes.map((n) => n.x)) - 20;
    const maxX = Math.max(...nodes.map((n) => n.x + NODE_W)) + 50;
    const minY = Math.min(...nodes.map((n) => n.y)) - 20;
    const maxY = Math.max(...nodes.map((n) => n.y + NODE_H)) + 20;
    const z = Math.min(W / (maxX - minX), H / (maxY - minY), 1.4);
    setZoom(z);
    setPan({ x: -minX * z + (W - (maxX - minX) * z) / 2, y: -minY * z + (H - (maxY - minY) * z) / 2 });
  }, [nodes]);

  const rawId = (nodeId: string) => nodeId.replace(/^(cat|mod|lsn)-/, "");

  // ── Open CREATE form ──
  const openCreate = useCallback((kind: FormState["kind"], parentId?: string, categoryId?: string) => {
    const sortOrder = kind === "category" ? cats.length
      : kind === "module" ? mods.filter((m) => m.category_id === parentId).length
      : lsns.filter((l) => l.module_id === parentId).length;
    setForm({ mode: "create", kind, parentId, categoryId, title: "", tier: "free",
      panda_embed_url: "", description: "", cover_url: null, slug: "", sort_order: sortOrder });
  }, [cats, mods, lsns]);

  // ── Open EDIT form ──
  const openEdit = useCallback((node: FlowNode) => {
    const rid = rawId(node.id);
    if (node.kind === "category") {
      const cat = cats.find((c) => c.id === rid);
      if (!cat) return;
      setForm({ mode: "edit", kind: "category", recordId: rid, title: cat.title, tier: cat.access_tier,
        slug: cat.slug, description: cat.description ?? "", cover_url: cat.cover_url, sort_order: cat.sort_order });
    } else if (node.kind === "module") {
      const mod = mods.find((m) => m.id === rid);
      if (!mod) return;
      setForm({ mode: "edit", kind: "module", recordId: rid, parentId: mod.category_id, title: mod.title, tier: mod.access_tier,
        description: mod.description ?? "", cover_url: mod.cover_url, sort_order: mod.sort_order });
    } else {
      const lsn = lsns.find((l) => l.id === rid);
      if (!lsn) return;
      setForm({ mode: "edit", kind: "lesson", recordId: rid, parentId: lsn.module_id ?? undefined, categoryId: lsn.category_id,
        title: lsn.title, tier: lsn.access_tier, panda_embed_url: lsn.panda_embed_url, sort_order: lsn.sort_order });
    }
  }, [cats, mods, lsns]);

  // ── Save ──
  const handleSave = useCallback(async (f: FormState) => {
    if (!f.title.trim()) return;
    setSaving(true);
    try {
      let created: CreatedPayload | undefined;
      if (f.mode === "create") {
        if (f.kind === "category") {
          const { data, error } = await supabase.from("categories").insert({
            title: f.title, slug: f.slug || slugify(f.title),
            description: f.description || null, cover_url: f.cover_url ?? null,
            sort_order: f.sort_order ?? cats.length, access_tier: f.tier,
          }).select("id").single();
          if (error) throw error;
          if (data) created = { kind: "category", id: data.id };
          toast.success("Tema criado!");
        } else if (f.kind === "module") {
          const { data, error } = await supabase.from("modules").insert({
            title: f.title, category_id: f.parentId!,
            description: f.description || null, cover_url: f.cover_url ?? null,
            sort_order: f.sort_order ?? mods.filter((m) => m.category_id === f.parentId).length,
            access_tier: f.tier,
          }).select("id").single();
          if (error) throw error;
          if (data) created = { kind: "module", id: data.id, categoryId: f.parentId };
          toast.success("Módulo criado!");
        } else {
          const { data, error } = await supabase.from("lessons").insert({
            title: f.title, module_id: f.parentId!, category_id: f.categoryId!,
            panda_embed_url: f.panda_embed_url ?? "",
            sort_order: f.sort_order ?? lsns.filter((l) => l.module_id === f.parentId).length,
            published: true, access_tier: f.tier,
          }).select("id").single();
          if (error) throw error;
          if (data) created = { kind: "lesson", id: data.id, categoryId: f.categoryId, moduleId: f.parentId };
          toast.success("Aula criada!");
        }
      } else {
        if (f.kind === "category") {
          const { error } = await supabase.from("categories").update({
            title: f.title, access_tier: f.tier,
            slug: f.slug || slugify(f.title),
            description: f.description || null, cover_url: f.cover_url ?? null,
            sort_order: f.sort_order ?? 0,
          }).eq("id", f.recordId!);
          if (error) throw error; toast.success("Tema atualizado!");
        } else if (f.kind === "module") {
          const { error } = await supabase.from("modules").update({
            title: f.title, access_tier: f.tier,
            description: f.description || null, cover_url: f.cover_url ?? null,
            sort_order: f.sort_order ?? 0,
          }).eq("id", f.recordId!);
          if (error) throw error; toast.success("Módulo atualizado!");
        } else {
          const { error } = await supabase.from("lessons").update({
            title: f.title, access_tier: f.tier,
            panda_embed_url: f.panda_embed_url ?? "",
            sort_order: f.sort_order ?? 0,
          }).eq("id", f.recordId!);
          if (error) throw error; toast.success("Aula atualizada!");
        }
      }
      setForm(null); await load(); await onRefresh?.(created);
    } catch (e: any) { toast.error(e.message ?? "Erro ao salvar"); }
    finally { setSaving(false); }
  }, [cats, mods, lsns, load]);

  // ── Delete ──
  const handleDelete = useCallback(async () => {
    if (!form?.recordId) return;
    const confirmMsg = form.kind === "category" ? "Excluir tema e todos os módulos/aulas?" : form.kind === "module" ? "Excluir módulo e suas aulas?" : "Excluir esta aula?";
    if (!confirm(confirmMsg)) return;
    setSaving(true);
    try {
      const table = form.kind === "category" ? "categories" : form.kind === "module" ? "modules" : "lessons";
      const { error } = await supabase.from(table).delete().eq("id", form.recordId);
      if (error) throw error;
      toast.success("Excluído!");
      setForm(null); await load(); await onRefresh?.();
    } catch (e: any) { toast.error(e.message ?? "Erro ao excluir"); }
    finally { setSaving(false); }
  }, [form, load]);

  // ── Drag ──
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
      setNodes((prev) => prev.map((n) => n.id === dragging.current!.id ? { ...n, x: dragging.current!.ox + dx, y: dragging.current!.oy + dy } : n));
    } else if (panning.current) {
      setPan({ x: panning.current.px + (e.clientX - panning.current.sx), y: panning.current.py + (e.clientY - panning.current.sy) });
    }
  }, [zoom]);

  const onMouseUp = useCallback(() => {
    if (dragging.current) setDirty(true);
    dragging.current = null; panning.current = null;
  }, []);
  const onWheel = useCallback((e: React.WheelEvent) => { e.preventDefault(); setZoom((z) => Math.min(2, Math.max(0.3, z - e.deltaY * 0.001))); }, []);

  const nodeMap = Object.fromEntries(nodes.map((n) => [n.id, n]));

  if (loading) return (
    <div className="flex h-96 items-center justify-center text-muted-foreground">
      <Loader2 className="h-5 w-5 animate-spin mr-2" /> Carregando fluxo...
    </div>
  );

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
      {/* Toolbar */}
      <div style={{ display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
        <div style={{ display: "flex", gap: 14, padding: "6px 14px", background: "#f9fafb", border: "1px solid #e5e7eb", borderRadius: 8, fontSize: 12, color: "#6b7280" }}>
          {(["category", "module", "lesson"] as const).map((k) => (
            <span key={k} style={{ display: "flex", alignItems: "center", gap: 5 }}>
              <span style={{ width: 8, height: 8, borderRadius: 2, background: KIND_STYLE[k].accent, display: "inline-block" }} />
              {KIND_STYLE[k].label}s: <strong style={{ color: "#374151", marginLeft: 2 }}>{k === "category" ? cats.length : k === "module" ? mods.length : lsns.length}</strong>
            </span>
          ))}
        </div>
        <div style={{ marginLeft: "auto", display: "flex", gap: 8 }}>
          <Button size="sm" variant="outline" onClick={() => openCreate("category")}>
            <Plus size={13} className="mr-1" style={{ color: KIND_STYLE.category.accent }} /> Novo Tema
          </Button>
          <Button size="sm" variant="outline" onClick={resetLayout}><RotateCcw size={13} className="mr-1" /> Reorganizar</Button>
          <Button size="sm" variant="outline" onClick={fitView}><Maximize2 size={13} className="mr-1" /> Ajustar tela</Button>
        </div>
      </div>

      {/* Column headers */}
      <div style={{ display: "flex", paddingLeft: pan.x + 4 }}>
        {(["category", "module", "lesson"] as const).map((k, i) => (
          <div key={k} style={{ width: NODE_W * zoom, marginLeft: i === 0 ? 0 : (COL_X[i] - COL_X[i - 1] - NODE_W) * zoom, fontSize: 10, fontWeight: 800, letterSpacing: "0.1em", color: KIND_STYLE[k].accent, textTransform: "uppercase" }}>
            {KIND_STYLE[k].label}s
          </div>
        ))}
      </div>

      {/* Canvas */}
      <div style={{ position: "relative", height: 560, background: "#f8fafc", border: "1.5px solid #e2e8f0", borderRadius: 16, overflow: "hidden", cursor: "grab" }}>
        {/* dot grid */}
        <svg style={{ position: "absolute", inset: 0, width: "100%", height: "100%", pointerEvents: "none" }}>
          <defs>
            <pattern id="dotgrid2" x={pan.x % (24 * zoom)} y={pan.y % (24 * zoom)} width={24 * zoom} height={24 * zoom} patternUnits="userSpaceOnUse">
              <circle cx={1.5} cy={1.5} r={1.2} fill="#cbd5e1" />
            </pattern>
          </defs>
          <rect width="100%" height="100%" fill="url(#dotgrid2)" />
        </svg>

        <svg ref={svgRef} style={{ width: "100%", height: "100%", userSelect: "none" }}
          onMouseDown={onSvgDown} onMouseMove={onMouseMove} onMouseUp={onMouseUp} onMouseLeave={onMouseUp} onWheel={onWheel}>
          <g transform={`translate(${pan.x},${pan.y}) scale(${zoom})`}>

            {/* Edges */}
            {edges.map((edge, i) => {
              const from = nodeMap[edge.fromId]; const to = nodeMap[edge.toId];
              if (!from || !to) return null;
              const x1 = from.x + NODE_W + 24, y1 = from.y + NODE_H / 2;
              const x2 = to.x, y2 = to.y + NODE_H / 2;
              const color = KIND_STYLE[to.kind].border;
              return (
                <g key={i}>
                  <path d={curvePath(x1, y1, x2, y2)} fill="none" stroke={color} strokeWidth={1.8} strokeOpacity={0.4} />
                  <polygon points={`${x2},${y2} ${x2 - 8},${y2 - 4} ${x2 - 8},${y2 + 4}`} fill={color} opacity={0.55} />
                </g>
              );
            })}

            {/* Nodes */}
            {nodes.map((node) => {
              const s = KIND_STYLE[node.kind];
              const rid = rawId(node.id);
              const isHovered = hoveredId === node.id;
              const bx = node.x + NODE_W + 2;
              const by = node.y + (NODE_H - 24) / 2;
              const ex = node.x + NODE_W - 26; // edit button inside card top-right
              const ey = node.y + 6;

              return (
                <g key={node.id}
                  onMouseEnter={() => setHoveredId(node.id)}
                  onMouseLeave={() => setHoveredId(null)}>

                  {/* Draggable card */}
                  <g onMouseDown={(e) => onNodeDown(e, node.id)} style={{ cursor: "grab" }}>
                    <rect x={node.x + 2} y={node.y + 3} width={NODE_W} height={NODE_H} rx={10} fill="rgba(0,0,0,0.05)" />
                    <rect x={node.x} y={node.y} width={NODE_W} height={NODE_H} rx={10} fill={s.bg} stroke={isHovered ? s.accent : s.border} strokeWidth={isHovered ? 2 : 1.5} />
                    <rect x={node.x} y={node.y} width={5} height={NODE_H} rx={2} fill={s.accent} />
                    <text x={node.x + 18} y={node.y + NODE_H / 2 + 1} fontSize={17} dominantBaseline="middle" textAnchor="middle">{s.icon}</text>
                    <foreignObject x={node.x + 32} y={node.y + 7} width={NODE_W - 66} height={36}>
                      <div style={{ fontSize: 12, fontWeight: 700, color: "#1e293b", lineHeight: "1.3", overflow: "hidden", display: "-webkit-box", WebkitLineClamp: 2, WebkitBoxOrient: "vertical", fontFamily: "Space Grotesk, sans-serif" }}>
                        {node.label}
                      </div>
                    </foreignObject>
                    <rect x={node.x + 32} y={node.y + NODE_H - 21} width={46} height={13} rx={4} fill={`${TIER_COLOR[node.tier]}20`} stroke={`${TIER_COLOR[node.tier]}55`} strokeWidth={0.8} />
                    <text x={node.x + 55} y={node.y + NODE_H - 12} fontSize={8.5} textAnchor="middle" fill={TIER_COLOR[node.tier]} fontWeight={700} fontFamily="Space Grotesk, sans-serif">{TIER_LABEL[node.tier]}</text>
                    {node.kind === "lesson" && (
                      <circle cx={node.x + NODE_W - 10} cy={node.y + NODE_H - 12} r={4.5} fill={node.published ? "#16a34a" : "#dc2626"} opacity={0.85} />
                    )}
                    {node.kind !== "lesson" && (
                      <text x={node.x + NODE_W - 12} y={node.y + 14} fontSize={9} textAnchor="middle" dominantBaseline="middle" fill={s.accent} fontWeight={800} fontFamily="monospace">{node.childCount}</text>
                    )}
                  </g>

                  {/* ✏️ Edit button — shows on hover */}
                  {isHovered && (
                    <g onClick={(e) => { e.stopPropagation(); openEdit(node); }} style={{ cursor: "pointer" }}>
                      <rect x={ex} y={ey} width={22} height={22} rx={6} fill={s.accent} opacity={0.9} />
                      <text x={ex + 11} y={ey + 12} fontSize={11} textAnchor="middle" dominantBaseline="middle" fill="#fff">✏</text>
                    </g>
                  )}

                  {/* + button to add child */}
                  {node.kind !== "lesson" && (() => {
                    const childKind = node.kind === "category" ? "module" : "lesson";
                    const catId = node.kind === "category" ? rid : mods.find((m) => m.id === rid)?.category_id ?? "";
                    return (
                      <g onClick={(e) => { e.stopPropagation(); openCreate(childKind as FormState["kind"], rid, catId); }} style={{ cursor: "pointer" }}>
                        <rect x={bx} y={by} width={24} height={24} rx={7} fill={s.accent} />
                        <text x={bx + 12} y={by + 13} fontSize={17} textAnchor="middle" dominantBaseline="middle" fill="#fff" fontWeight={300}>+</text>
                      </g>
                    );
                  })()}
                </g>
              );
            })}
          </g>
        </svg>

        {/* Form panel */}
        {form && <NodeForm form={form} saving={saving} onSave={handleSave} onClose={() => setForm(null)} onDelete={form.mode === "edit" ? handleDelete : undefined} currentUserId={currentUserId} isAdmin={true} />}

        {/* Empty state */}
        {nodes.length === 0 && (
          <div style={{ position: "absolute", inset: 0, display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center", color: "#94a3b8", gap: 10, pointerEvents: "none" }}>
            <GitBranch size={34} opacity={0.4} />
            <p style={{ fontSize: 15, fontWeight: 600, color: "#64748b" }}>Nenhum conteúdo ainda</p>
            <p style={{ fontSize: 13 }}>Clique em "Novo Tema" para começar</p>
          </div>
        )}

        {/* Zoom */}
        <div style={{ position: "absolute", bottom: 12, right: 12, background: "rgba(255,255,255,0.92)", border: "1px solid #e2e8f0", borderRadius: 6, padding: "3px 9px", fontSize: 11, color: "#64748b", fontFamily: "monospace" }}>
          {Math.round(zoom * 100)}%
        </div>

        {/* Save layout button */}
        <div style={{ position: "absolute", top: 12, right: 12, zIndex: 50 }}>
          <Button
            size="sm"
            onClick={saveLayout}
            disabled={!dirty}
            style={{
              background: dirty ? "#7c3aed" : "#e5e7eb",
              color: dirty ? "#fff" : "#9ca3af",
              boxShadow: dirty ? "0 4px 14px rgba(124,58,237,0.35)" : "none",
              fontWeight: 600,
            }}
          >
            <Save size={14} className="mr-1" />
            {dirty ? "Salvar layout •" : "Layout salvo"}
          </Button>
        </div>

        {/* Hints */}
        <div style={{ position: "absolute", bottom: 12, left: 12, background: "rgba(255,255,255,0.92)", border: "1px solid #e2e8f0", borderRadius: 6, padding: "4px 10px", fontSize: 10, color: "#94a3b8", display: "flex", gap: 10 }}>
          <span>✏️ hover = editar</span>
          <span>+ = adicionar filho</span>
          <span>scroll = zoom</span>
        </div>
      </div>
    </div>
  );
}
