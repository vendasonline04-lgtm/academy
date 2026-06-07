import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useCallback, useEffect, useState, lazy, Suspense } from "react";
import { supabase } from "@/integrations/supabase/client";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { SiteHeader } from "@/components/SiteHeader";
import { Plus, Trash2, Pencil, X, Save, Users, GitBranch, ChevronUp, ChevronDown, ClipboardList } from "lucide-react";
import { toast } from "sonner";
import type { Tier, Category, ModuleRow, Lesson, FormState, CreatedPayload } from "@/components/flow/types";
import { slugify } from "@/components/flow/helpers";
import { NodeForm } from "@/components/flow/NodeForm";
import { SurveyAdmin } from "@/components/admin/SurveyAdmin";
const FlowBuilder = lazy(() => import("@/components/FlowBuilder").then((m) => ({ default: m.FlowBuilder })));

type Subscription = { id: string; user_id: string; tier: Tier; status: string; expires_at: string | null };
type Profile = { user_id: string; full_name: string | null };

export const Route = createFileRoute("/admin")({
  head: () => ({ meta: [{ title: "Admin — Área de Membros" }] }),
  component: AdminPage,
});

const TIER_OPTIONS: Tier[] = ["free", "basic", "premium"];

function TierSelect({ value, onChange }: { value: Tier; onChange: (v: Tier) => void }) {
  return (
    <Select value={value} onValueChange={(v) => onChange(v as Tier)}>
      <SelectTrigger><SelectValue /></SelectTrigger>
      <SelectContent>
        {TIER_OPTIONS.map((t) => <SelectItem key={t} value={t}>{t === "free" ? "Free (todos)" : t === "basic" ? "Básico" : "Premium"}</SelectItem>)}
      </SelectContent>
    </Select>
  );
}

function AdminPage() {
  const navigate = useNavigate();
  const [authorized, setAuthorized] = useState<boolean | null>(null);
  const [currentUserId, setCurrentUserId] = useState<string>("");

  const [categories, setCategories] = useState<Category[]>([]);
  const [modules, setModules] = useState<ModuleRow[]>([]);
  const [lessons, setLessons] = useState<Lesson[]>([]);
  const [subs, setSubs] = useState<Subscription[]>([]);
  const [profiles, setProfiles] = useState<Profile[]>([]);

  const [selectedCat, setSelectedCat] = useState<string | null>(null);
  const [selectedMod, setSelectedMod] = useState<string | null>(null);
  const [expandedCats, setExpandedCats] = useState<Set<string>>(new Set());
  const [expandedMods, setExpandedMods] = useState<Set<string>>(new Set());
  const [activeTab, setActiveTab] = useState<string>("content");

  const toggleCat = (id: string) => setExpandedCats(prev => { const s = new Set(prev); s.has(id) ? s.delete(id) : s.add(id); return s; });
  const toggleMod = (id: string) => setExpandedMods(prev => { const s = new Set(prev); s.has(id) ? s.delete(id) : s.add(id); return s; });

  const [form, setForm] = useState<FormState | null>(null);
  const [saving, setSaving] = useState(false);

  const [editSub, setEditSub] = useState<{ user_id: string; tier: Tier; expires_at: string } | null>(null);

  const reload = useCallback(async () => {
    const [{ data: cats }, { data: mods }, { data: ls }, { data: sb }, { data: pf }] = await Promise.all([
      supabase.from("categories").select("*").order("sort_order"),
      supabase.from("modules").select("*").order("sort_order"),
      supabase.from("lessons").select("*").order("sort_order"),
      supabase.from("user_subscriptions").select("*"),
      supabase.from("profiles").select("user_id, full_name"),
    ]);
    setCategories((cats ?? []) as Category[]);
    setModules((mods ?? []) as ModuleRow[]);
    setLessons((ls ?? []) as Lesson[]);
    setSubs((sb ?? []) as Subscription[]);
    setProfiles((pf ?? []) as Profile[]);
  }, []);

  useEffect(() => {
    const check = async () => {
      const { data: s } = await supabase.auth.getSession();
      if (!s.session) { navigate({ to: "/auth", search: { mode: "login" } as never }); return; }
      setCurrentUserId(s.session.user.id);
      const { data: r } = await supabase.from("user_roles").select("role").eq("user_id", s.session.user.id).eq("role", "admin").maybeSingle();
      if (!r) { setAuthorized(false); return; }
      setAuthorized(true);
      reload();
    };
    check();
  }, [navigate, reload]);

  // ── Form openers ──
  const openCreate = useCallback((kind: FormState["kind"], parentId?: string, categoryId?: string) => {
    const sortOrder = kind === "category" ? categories.length
      : kind === "module" ? modules.filter((m) => m.category_id === parentId).length
      : lessons.filter((l) => l.module_id === parentId).length;
    setForm({
      mode: "create", kind, parentId, categoryId,
      title: "", tier: "free",
      panda_embed_url: "", description: "", cover_url: null, slug: "", sort_order: sortOrder,
      unlock_delay_days: 0,
    });
  }, [categories, modules, lessons]);

  const openEdit = useCallback((kind: FormState["kind"], recordId: string) => {
    if (kind === "category") {
      const cat = categories.find((c) => c.id === recordId); if (!cat) return;
      setForm({ mode: "edit", kind: "category", recordId, title: cat.title, tier: cat.access_tier,
        slug: cat.slug, description: cat.description ?? "", cover_url: cat.cover_url, sort_order: cat.sort_order });
    } else if (kind === "module") {
      const mod = modules.find((m) => m.id === recordId); if (!mod) return;
      setForm({ mode: "edit", kind: "module", recordId, parentId: mod.category_id, title: mod.title, tier: mod.access_tier,
        description: mod.description ?? "", cover_url: mod.cover_url, sort_order: mod.sort_order,
        unlock_delay_days: mod.unlock_delay_days ?? 0 });
    } else {
      const lsn = lessons.find((l) => l.id === recordId); if (!lsn) return;
      setForm({ mode: "edit", kind: "lesson", recordId, parentId: lsn.module_id ?? undefined, categoryId: lsn.category_id,
        title: lsn.title, tier: lsn.access_tier, panda_embed_url: lsn.panda_embed_url, sort_order: lsn.sort_order });
    }
  }, [categories, modules, lessons]);

  // ── Save / Delete ──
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
            sort_order: f.sort_order ?? categories.length, access_tier: f.tier,
          }).select("id").single();
          if (error) throw error;
          if (data) created = { kind: "category", id: data.id };
          toast.success("Tema criado!");
        } else if (f.kind === "module") {
          const { data, error } = await supabase.from("modules").insert({
            title: f.title, category_id: f.parentId!,
            description: f.description || null, cover_url: f.cover_url ?? null,
            sort_order: f.sort_order ?? modules.filter((m) => m.category_id === f.parentId).length,
            access_tier: f.tier,
            unlock_delay_days: f.unlock_delay_days ?? 0,
          }).select("id").single();
          if (error) throw error;
          if (data) created = { kind: "module", id: data.id, categoryId: f.parentId };
          toast.success("Módulo criado!");
        } else {
          const { data, error } = await supabase.from("lessons").insert({
            title: f.title, module_id: f.parentId!, category_id: f.categoryId!,
            panda_embed_url: f.panda_embed_url ?? "",
            sort_order: f.sort_order ?? lessons.filter((l) => l.module_id === f.parentId).length,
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
            unlock_delay_days: f.unlock_delay_days ?? 0,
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
      setForm(null);
      await reload();
      if (created) {
        if (created.kind === "category") { setSelectedCat(created.id); setSelectedMod(null); }
        else if (created.kind === "module") { setSelectedCat(created.categoryId ?? null); setSelectedMod(created.id); }
        else { setSelectedCat(created.categoryId ?? null); setSelectedMod(created.moduleId ?? null); }
      }
    } catch (e: any) { toast.error(e.message ?? "Erro ao salvar"); }
    finally { setSaving(false); }
  }, [categories, modules, lessons, reload]);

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
      setForm(null);
      await reload();
    } catch (e: any) { toast.error(e.message ?? "Erro ao excluir"); }
    finally { setSaving(false); }
  }, [form, reload]);

  // Quick delete (from list-row trash icons) without opening the form
  const quickDelete = useCallback(async (kind: FormState["kind"], recordId: string) => {
    const confirmMsg = kind === "category" ? "Excluir tema e todos os módulos/aulas?" : kind === "module" ? "Excluir módulo e suas aulas?" : "Excluir esta aula?";
    if (!confirm(confirmMsg)) return;
    const table = kind === "category" ? "categories" : kind === "module" ? "modules" : "lessons";
    const { error } = await supabase.from(table).delete().eq("id", recordId);
    if (error) { toast.error(error.message); return; }
    toast.success("Excluído!");
    if (kind === "category" && selectedCat === recordId) { setSelectedCat(null); setSelectedMod(null); }
    if (kind === "module" && selectedMod === recordId) setSelectedMod(null);
    await reload();
  }, [reload, selectedCat, selectedMod]);

  // ── Reorder ──
  const reorder = useCallback(async (
    table: "categories" | "modules",
    list: { id: string }[],
    idx: number,
    dir: -1 | 1,
  ) => {
    const swapIdx = idx + dir;
    if (swapIdx < 0 || swapIdx >= list.length) return;
    const reordered = [...list];
    [reordered[idx], reordered[swapIdx]] = [reordered[swapIdx], reordered[idx]];
    await Promise.all(
      reordered.map((item, i) => supabase.from(table).update({ sort_order: i }).eq("id", item.id))
    );
    reload();
  }, [reload]);

  // ── Subscriptions ──
  const saveSub = async () => {
    if (!editSub?.user_id) return toast.error("Selecione um usuário");
    const payload = {
      user_id: editSub.user_id,
      tier: editSub.tier,
      status: "active",
      expires_at: editSub.expires_at ? new Date(editSub.expires_at).toISOString() : null,
    };
    const { error } = await supabase.from("user_subscriptions").upsert(payload, { onConflict: "user_id" });
    if (error) return toast.error(error.message);
    toast.success("Assinatura atualizada"); setEditSub(null); reload();
  };
  const cancelSub = async (user_id: string) => {
    if (!confirm("Cancelar assinatura?")) return;
    const { error } = await supabase.from("user_subscriptions").update({ status: "canceled" }).eq("user_id", user_id);
    if (error) return toast.error(error.message);
    toast.success("Assinatura cancelada"); reload();
  };

  if (authorized === null) return <div className="flex min-h-screen items-center justify-center text-muted-foreground">Carregando...</div>;
  if (!authorized) return (
    <div className="min-h-screen"><SiteHeader />
      <div className="container mx-auto px-4 py-20 text-center">
        <h1 className="text-2xl font-bold">Acesso negado</h1>
      </div>
    </div>
  );

  const modulesForSelected = modules.filter((m) => m.category_id === selectedCat);
  const lessonsForSelected = lessons.filter((l) => l.module_id === selectedMod);

  return (
    <div className="min-h-screen">
      <SiteHeader />
      <main className="container mx-auto px-4 py-8">
        <h1 className="mb-6 text-3xl font-bold tracking-tight" style={{ fontFamily: "Space Grotesk, sans-serif" }}>Painel <span className="text-gradient">Admin</span></h1>

        <Tabs value={activeTab} onValueChange={setActiveTab}>
          <TabsList>
            <TabsTrigger value="content">Conteúdo</TabsTrigger>
            <TabsTrigger value="users"><Users className="mr-2 h-4 w-4" />Assinaturas</TabsTrigger>
            <TabsTrigger value="surveys"><ClipboardList className="mr-2 h-4 w-4" />Pesquisas</TabsTrigger>
            <TabsTrigger value="flow"><GitBranch className="mr-2 h-4 w-4" />Visualização</TabsTrigger>
          </TabsList>

          <TabsContent value="content" className="mt-6">
            {form && (
              <div className="mb-4 max-w-md">
                <NodeForm
                  form={form}
                  saving={saving}
                  onSave={handleSave}
                  onClose={() => setForm(null)}
                  onDelete={form.mode === "edit" ? handleDelete : undefined}
                  currentUserId={currentUserId}
                  isAdmin={true}
                  embedded
                />
              </div>
            )}

            <Card className="border-border/60 bg-gradient-card p-5">
              <div className="mb-4 flex items-center justify-between">
                <h2 className="text-lg font-bold">Estrutura do Curso</h2>
                <Button size="sm" onClick={() => openCreate("category")} className="bg-gradient-primary text-primary-foreground">
                  <Plus className="mr-1 h-4 w-4" />Novo Tema
                </Button>
              </div>

              <div className="space-y-2">
                {categories.length === 0 && <p className="text-sm text-muted-foreground">Nenhum tema ainda. Clique em "Novo Tema" para começar.</p>}

                {categories.map((cat, catIdx) => {
                  const catMods = modules.filter(m => m.category_id === cat.id);
                  const isOpen = expandedCats.has(cat.id);
                  return (
                    <div key={cat.id} className="rounded-xl border border-border/60 overflow-hidden">
                      {/* ── Tema row ── */}
                      <div className="flex items-center gap-2 bg-primary/5 px-3 py-2">
                        <div className="flex flex-col">
                          <button type="button" disabled={catIdx === 0} onClick={() => reorder("categories", categories, catIdx, -1)} className="flex h-4 w-4 items-center justify-center text-muted-foreground hover:text-foreground disabled:opacity-25"><ChevronUp className="h-3 w-3" /></button>
                          <button type="button" disabled={catIdx === categories.length - 1} onClick={() => reorder("categories", categories, catIdx, 1)} className="flex h-4 w-4 items-center justify-center text-muted-foreground hover:text-foreground disabled:opacity-25"><ChevronDown className="h-3 w-3" /></button>
                        </div>
                        <span className="w-6 text-center text-xs font-bold text-primary">{catIdx + 1}</span>
                        <button
                          type="button"
                          className="flex flex-1 items-center gap-2 text-left"
                          onClick={() => toggleCat(cat.id)}
                        >
                          <span className="text-xs">{isOpen ? "▾" : "▸"}</span>
                          <span className="font-bold text-sm flex-1 truncate">{cat.title}</span>
                          <span className="text-xs text-muted-foreground shrink-0">{cat.access_tier !== "free" ? `[${cat.access_tier}] ` : ""}{catMods.length} módulo{catMods.length !== 1 ? "s" : ""}</span>
                        </button>
                        <Button size="icon" variant="ghost" className="h-7 w-7 shrink-0" onClick={() => openEdit("category", cat.id)}><Pencil className="h-3 w-3" /></Button>
                        <Button size="icon" variant="ghost" className="h-7 w-7 shrink-0" onClick={() => quickDelete("category", cat.id)}><Trash2 className="h-3 w-3 text-destructive" /></Button>
                      </div>

                      {/* ── Módulos (expansível) ── */}
                      {isOpen && (
                        <div className="border-t border-border/40 bg-background/50 px-3 py-2 space-y-1.5">
                          {catMods.length === 0 && (
                            <p className="py-1 text-xs text-muted-foreground">Nenhum módulo. Adicione abaixo.</p>
                          )}
                          {catMods.map((mod, modIdx) => {
                            const modLessons = lessons.filter(l => l.module_id === mod.id);
                            const isModOpen = expandedMods.has(mod.id);
                            return (
                              <div key={mod.id} className="rounded-lg border border-border/50 overflow-hidden">
                                {/* Módulo row */}
                                <div className="flex items-center gap-2 bg-blue-50/50 dark:bg-blue-950/20 px-3 py-1.5">
                                  <div className="flex flex-col">
                                    <button type="button" disabled={modIdx === 0} onClick={() => reorder("modules", catMods, modIdx, -1)} className="flex h-4 w-4 items-center justify-center text-muted-foreground hover:text-foreground disabled:opacity-25"><ChevronUp className="h-3 w-3" /></button>
                                    <button type="button" disabled={modIdx === catMods.length - 1} onClick={() => reorder("modules", catMods, modIdx, 1)} className="flex h-4 w-4 items-center justify-center text-muted-foreground hover:text-foreground disabled:opacity-25"><ChevronDown className="h-3 w-3" /></button>
                                  </div>
                                  <span className="w-5 text-center text-xs font-bold text-blue-600">{modIdx + 1}</span>
                                  <button
                                    type="button"
                                    className="flex flex-1 items-center gap-2 text-left"
                                    onClick={() => toggleMod(mod.id)}
                                  >
                                    <span className="text-xs">{isModOpen ? "▾" : "▸"}</span>
                                    <span className="text-sm font-semibold flex-1 truncate">{mod.title}</span>
                                    <span className="text-xs text-muted-foreground shrink-0">
                                      {modLessons.length} aula{modLessons.length !== 1 ? "s" : ""}
                                      {(mod.unlock_delay_days ?? 0) > 0 && " · ⏰7d"}
                                    </span>
                                  </button>
                                  <Button size="icon" variant="ghost" className="h-7 w-7 shrink-0" onClick={() => { setSelectedCat(cat.id); openEdit("module", mod.id); }}><Pencil className="h-3 w-3" /></Button>
                                  <Button size="icon" variant="ghost" className="h-7 w-7 shrink-0" onClick={() => quickDelete("module", mod.id)}><Trash2 className="h-3 w-3 text-destructive" /></Button>
                                </div>

                                {/* Aulas (expansível) */}
                                {isModOpen && (
                                  <div className="border-t border-border/40 bg-background/80 px-3 py-2 space-y-1">
                                    {modLessons.length === 0 && <p className="py-1 text-xs text-muted-foreground">Nenhuma aula.</p>}
                                    {modLessons.map((lsn, lsnIdx) => (
                                      <div key={lsn.id} className="flex items-center gap-2 rounded-md border border-border/40 bg-green-50/30 dark:bg-green-950/10 px-2 py-1">
                                        <div className="flex flex-col">
                                          <button type="button" disabled={lsnIdx === 0} onClick={() => reorder("lessons" as any, modLessons, lsnIdx, -1)} className="flex h-4 w-4 items-center justify-center text-muted-foreground hover:text-foreground disabled:opacity-25"><ChevronUp className="h-3 w-3" /></button>
                                          <button type="button" disabled={lsnIdx === modLessons.length - 1} onClick={() => reorder("lessons" as any, modLessons, lsnIdx, 1)} className="flex h-4 w-4 items-center justify-center text-muted-foreground hover:text-foreground disabled:opacity-25"><ChevronDown className="h-3 w-3" /></button>
                                        </div>
                                        <span className="w-5 text-center text-xs font-bold text-green-700">{lsnIdx + 1}</span>
                                        <div className="flex-1 min-w-0">
                                          <div className="text-sm truncate">{lsn.title}</div>
                                          <div className="text-xs text-muted-foreground">{lsn.access_tier !== "free" && `[${lsn.access_tier}] `}{!lsn.published && "Rascunho"}</div>
                                        </div>
                                        <Button size="icon" variant="ghost" className="h-7 w-7 shrink-0" onClick={() => openEdit("lesson", lsn.id)}><Pencil className="h-3 w-3" /></Button>
                                        <Button size="icon" variant="ghost" className="h-7 w-7 shrink-0" onClick={() => quickDelete("lesson", lsn.id)}><Trash2 className="h-3 w-3 text-destructive" /></Button>
                                      </div>
                                    ))}
                                    <Button size="sm" variant="outline" className="mt-1 h-7 w-full text-xs" onClick={() => { setSelectedCat(cat.id); setSelectedMod(mod.id); openCreate("lesson", mod.id, cat.id); }}>
                                      <Plus className="mr-1 h-3 w-3" />Nova Aula
                                    </Button>
                                  </div>
                                )}
                              </div>
                            );
                          })}
                          <Button size="sm" variant="outline" className="mt-1 h-7 w-full text-xs" onClick={() => { setSelectedCat(cat.id); openCreate("module", cat.id); }}>
                            <Plus className="mr-1 h-3 w-3" />Novo Módulo
                          </Button>
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            </Card>
          </TabsContent>

          <TabsContent value="users" className="mt-6">
            <Card className="border-border/60 bg-gradient-card p-5">
              <div className="mb-4 flex items-center justify-between">
                <h2 className="text-lg font-bold">Assinaturas dos alunos</h2>
                <Button size="sm" onClick={() => setEditSub({ user_id: "", tier: "premium", expires_at: "" })} className="bg-gradient-primary text-primary-foreground"><Plus className="mr-1 h-4 w-4" />Atribuir plano</Button>
              </div>
              {editSub && (
                <Card className="mb-4 border-primary/40 p-4">
                  <div className="space-y-3">
                    <div>
                      <Label>Usuário</Label>
                      <Select value={editSub.user_id} onValueChange={(v) => setEditSub({ ...editSub, user_id: v })}>
                        <SelectTrigger><SelectValue placeholder="Selecione um usuário" /></SelectTrigger>
                        <SelectContent>
                          {profiles.map((p) => <SelectItem key={p.user_id} value={p.user_id}>{p.full_name ?? p.user_id}</SelectItem>)}
                        </SelectContent>
                      </Select>
                    </div>
                    <div><Label>Plano</Label><TierSelect value={editSub.tier} onChange={(v) => setEditSub({ ...editSub, tier: v })} /></div>
                    <div><Label>Expira em (opcional)</Label><Input type="date" value={editSub.expires_at} onChange={(e) => setEditSub({ ...editSub, expires_at: e.target.value })} /></div>
                    <div className="flex gap-2"><Button onClick={saveSub} className="bg-gradient-primary text-primary-foreground"><Save className="mr-1 h-4 w-4" />Salvar</Button><Button variant="ghost" onClick={() => setEditSub(null)}><X className="h-4 w-4" /></Button></div>
                  </div>
                </Card>
              )}
              <div className="space-y-2">
                {subs.map((s) => {
                  const p = profiles.find((x) => x.user_id === s.user_id);
                  return (
                    <div key={s.id} className="flex items-center gap-3 rounded-lg border border-border/60 p-3">
                      <div className="flex-1 min-w-0">
                        <div className="font-semibold">{p?.full_name ?? s.user_id}</div>
                        <div className="text-xs text-muted-foreground">
                          {s.tier} · {s.status} {s.expires_at && `· expira ${new Date(s.expires_at).toLocaleDateString("pt-BR")}`}
                        </div>
                      </div>
                      <Button size="sm" variant="outline" onClick={() => setEditSub({ user_id: s.user_id, tier: s.tier, expires_at: s.expires_at?.slice(0, 10) ?? "" })}><Pencil className="h-3 w-3" /></Button>
                      <Button size="sm" variant="outline" onClick={() => cancelSub(s.user_id)}>Cancelar</Button>
                    </div>
                  );
                })}
                {subs.length === 0 && <p className="text-sm text-muted-foreground">Nenhum aluno com assinatura paga ainda.</p>}
              </div>
            </Card>
          </TabsContent>

          <TabsContent value="surveys" className="mt-6">
            <SurveyAdmin
              lessons={lessons.map((l) => ({ id: l.id, title: l.title }))}
              profiles={profiles}
            />
          </TabsContent>

          <TabsContent value="flow" className="mt-6">
            <Suspense fallback={<div className="p-6 text-sm text-muted-foreground">Carregando...</div>}>
              <FlowBuilder
                cats={categories}
                mods={modules}
                lsns={lessons}
                form={form}
                saving={saving}
                onOpenCreate={openCreate}
                onOpenEdit={openEdit}
                onCloseForm={() => setForm(null)}
                onSave={handleSave}
                onDelete={handleDelete}
              />
            </Suspense>
          </TabsContent>

        </Tabs>
      </main>
    </div>
  );
}
