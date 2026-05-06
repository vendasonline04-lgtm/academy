import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useEffect, useState, lazy, Suspense } from "react";
import { supabase } from "@/integrations/supabase/client";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { SiteHeader } from "@/components/SiteHeader";
import { Plus, Trash2, Pencil, X, Save, Users, GitBranch } from "lucide-react";
import { toast } from "sonner";
import type { Tier } from "@/lib/tier";
import { CoverUpload } from "@/components/CoverUpload";
import { LessonExtras } from "@/components/LessonExtras";
const FlowBuilder = lazy(() => import("@/components/FlowBuilder").then((m) => ({ default: m.FlowBuilder })));

type Category = { id: string; title: string; slug: string; description: string | null; cover_url: string | null; sort_order: number; access_tier: Tier };
type ModuleRow = { id: string; category_id: string; title: string; description: string | null; cover_url: string | null; sort_order: number; access_tier: Tier };
type Lesson = { id: string; module_id: string | null; category_id: string; title: string; description: string | null; panda_embed_url: string; duration_seconds: number | null; sort_order: number; published: boolean; access_tier: Tier };
type Subscription = { id: string; user_id: string; tier: Tier; status: string; expires_at: string | null };
type Profile = { user_id: string; full_name: string | null };

export const Route = createFileRoute("/admin")({
  head: () => ({ meta: [{ title: "Admin — Área de Membros" }] }),
  component: AdminPage,
});

function slugify(s: string) {
  return s.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/[^a-z0-9]+/g, "-").replace(/(^-|-$)/g, "");
}

const TIER_OPTIONS: Tier[] = ["free", "basic", "premium"];

function LessonVideoFieldAdmin({ value, onChange }: { value: string; onChange: (v: string) => void }) {
  const detected: "url" | "embed" = value.trim().startsWith("<") ? "embed" : "url";
  const [mode, setMode] = useState<"url" | "embed">(detected);
  return (
    <div>
      <Label>Vídeo da aula</Label>
      <div className="mt-2 mb-2 flex gap-2">
        {(["url", "embed"] as const).map((m) => (
          <button key={m} type="button" onClick={() => setMode(m)}
            className={`flex-1 rounded-md border px-2 py-1 text-xs font-semibold ${mode === m ? "border-primary bg-primary/10 text-primary" : "border-border text-muted-foreground"}`}>
            {m === "url" ? "URL" : "Incorporar (Embed)"}
          </button>
        ))}
      </div>
      {mode === "url"
        ? <Input placeholder="https://player-vz-... ou https://youtube.com/..." value={value} onChange={(e) => onChange(e.target.value)} />
        : <Textarea rows={4} placeholder='<iframe src="..." allowfullscreen></iframe>' value={value} onChange={(e) => onChange(e.target.value)} className="font-mono text-xs" />}
    </div>
  );
}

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
  const [activeTab, setActiveTab] = useState<string>("content");

  const [editCat, setEditCat] = useState<Partial<Category> | null>(null);
  const [editMod, setEditMod] = useState<Partial<ModuleRow> | null>(null);
  const [editLesson, setEditLesson] = useState<Partial<Lesson> | null>(null);
  const [editSub, setEditSub] = useState<{ user_id: string; tier: Tier; expires_at: string } | null>(null);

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
  }, [navigate]);

  const reload = async () => {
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
  };

  // ---- Categories
  const saveCategory = async () => {
    if (!editCat?.title) return toast.error("Título obrigatório");
    const payload = {
      title: editCat.title,
      slug: editCat.slug || slugify(editCat.title),
      description: editCat.description ?? null,
      cover_url: editCat.cover_url ?? null,
      sort_order: editCat.sort_order ?? 0,
      access_tier: (editCat.access_tier ?? "free") as Tier,
    };
    const { error } = editCat.id
      ? await supabase.from("categories").update(payload).eq("id", editCat.id)
      : await supabase.from("categories").insert(payload);
    if (error) return toast.error(error.message);
    toast.success(editCat.id ? "Tema atualizado" : "Tema criado");
    setEditCat(null); reload();
  };
  const deleteCategory = async (id: string) => {
    if (!confirm("Excluir tema, módulos e aulas?")) return;
    const { error } = await supabase.from("categories").delete().eq("id", id);
    if (error) return toast.error(error.message);
    toast.success("Tema excluído"); reload();
  };

  // ---- Modules
  const saveModule = async () => {
    if (!editMod?.title || !editMod?.category_id) return toast.error("Título e tema obrigatórios");
    const payload = {
      category_id: editMod.category_id,
      title: editMod.title,
      description: editMod.description ?? null,
      cover_url: editMod.cover_url ?? null,
      sort_order: editMod.sort_order ?? 0,
      access_tier: (editMod.access_tier ?? "free") as Tier,
    };
    const { error } = editMod.id
      ? await supabase.from("modules").update(payload).eq("id", editMod.id)
      : await supabase.from("modules").insert(payload);
    if (error) return toast.error(error.message);
    toast.success(editMod.id ? "Módulo atualizado" : "Módulo criado");
    setEditMod(null); reload();
  };
  const deleteModule = async (id: string) => {
    if (!confirm("Excluir módulo e suas aulas?")) return;
    const { error } = await supabase.from("modules").delete().eq("id", id);
    if (error) return toast.error(error.message);
    toast.success("Módulo excluído"); reload();
  };

  // ---- Lessons
  const saveLesson = async () => {
    if (!editLesson?.title || !editLesson.panda_embed_url || !editLesson.module_id || !editLesson.category_id)
      return toast.error("Título, vídeo, tema e módulo obrigatórios");
    const payload = {
      category_id: editLesson.category_id,
      module_id: editLesson.module_id,
      title: editLesson.title,
      description: editLesson.description ?? null,
      panda_embed_url: editLesson.panda_embed_url,
      duration_seconds: editLesson.duration_seconds ?? null,
      sort_order: editLesson.sort_order ?? 0,
      published: editLesson.published ?? true,
      access_tier: (editLesson.access_tier ?? "free") as Tier,
    };
    const { error } = editLesson.id
      ? await supabase.from("lessons").update(payload).eq("id", editLesson.id)
      : await supabase.from("lessons").insert(payload);
    if (error) return toast.error(error.message);
    toast.success(editLesson.id ? "Aula atualizada" : "Aula criada");
    setEditLesson(null); reload();
  };
  const deleteLesson = async (id: string) => {
    if (!confirm("Excluir esta aula?")) return;
    const { error } = await supabase.from("lessons").delete().eq("id", id);
    if (error) return toast.error(error.message);
    toast.success("Aula excluída"); reload();
  };

  // ---- Subscriptions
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
            <TabsTrigger value="flow"><GitBranch className="mr-2 h-4 w-4" />Visualização</TabsTrigger>
          </TabsList>

          <TabsContent value="content" className="mt-6">
            <div className="grid gap-6 lg:grid-cols-3">
              {/* ===== Categories ===== */}
              <Card className="border-border/60 bg-gradient-card p-5">
                <div className="mb-4 flex items-center justify-between">
                  <h2 className="text-lg font-bold">Temas</h2>
                  <Button size="sm" onClick={() => setEditCat({ sort_order: categories.length, access_tier: "free" })} className="bg-gradient-primary text-primary-foreground"><Plus className="mr-1 h-4 w-4" />Novo</Button>
                </div>
                {editCat && (
                  <Card className="mb-4 border-primary/40 p-4">
                    <div className="space-y-3">
                      <div><Label>Título</Label><Input value={editCat.title ?? ""} onChange={(e) => setEditCat({ ...editCat, title: e.target.value, slug: editCat.id ? editCat.slug : slugify(e.target.value) })} /></div>
                      <div><Label>Slug</Label><Input value={editCat.slug ?? ""} onChange={(e) => setEditCat({ ...editCat, slug: e.target.value })} /></div>
                      <div><Label>Descrição</Label><Textarea rows={2} value={editCat.description ?? ""} onChange={(e) => setEditCat({ ...editCat, description: e.target.value })} /></div>
                      <div><Label>Capa</Label><CoverUpload value={editCat.cover_url} onChange={async (url) => {
                        setEditCat({ ...editCat, cover_url: url });
                        if (editCat.id) {
                          const { error } = await supabase.from("categories").update({ cover_url: url }).eq("id", editCat.id);
                          if (error) toast.error(error.message); else { toast.success("Capa salva"); reload(); }
                        }
                      }} folder="categories" /></div>
                      <div className="grid grid-cols-2 gap-2">
                        <div><Label>Ordem</Label><Input type="number" value={editCat.sort_order ?? 0} onChange={(e) => setEditCat({ ...editCat, sort_order: Number(e.target.value) })} /></div>
                        <div><Label>Acesso</Label><TierSelect value={editCat.access_tier ?? "free"} onChange={(v) => setEditCat({ ...editCat, access_tier: v })} /></div>
                      </div>
                      <div className="flex gap-2"><Button onClick={saveCategory} className="bg-gradient-primary text-primary-foreground"><Save className="mr-1 h-4 w-4" />Salvar</Button><Button variant="ghost" onClick={() => setEditCat(null)}><X className="h-4 w-4" /></Button></div>
                    </div>
                  </Card>
                )}
                <div className="space-y-2">
                  {categories.map((c) => (
                    <div key={c.id} className={`flex items-center gap-2 rounded-lg border p-2 ${selectedCat === c.id ? "border-primary bg-primary/5" : "border-border/60"}`}>
                      <button onClick={() => { setSelectedCat(c.id); setSelectedMod(null); setEditMod(null); setEditLesson(null); }} className="flex-1 text-left">
                        <div className="font-semibold text-sm">{c.title}</div>
                        <div className="text-xs text-muted-foreground">{c.access_tier !== "free" && `[${c.access_tier}] `}{modules.filter(m => m.category_id === c.id).length} mód.</div>
                      </button>
                      <Button size="icon" variant="ghost" onClick={(e) => { e.stopPropagation(); setSelectedCat(c.id); setSelectedMod(null); setEditMod(null); setEditLesson(null); setEditCat(c); }}><Pencil className="h-3 w-3" /></Button>
                      <Button size="icon" variant="ghost" onClick={(e) => { e.stopPropagation(); deleteCategory(c.id); }}><Trash2 className="h-3 w-3 text-destructive" /></Button>
                    </div>
                  ))}
                  {categories.length === 0 && <p className="text-sm text-muted-foreground">Nenhum tema.</p>}
                </div>
              </Card>

              {/* ===== Modules ===== */}
              <Card className="border-border/60 bg-gradient-card p-5">
                <div className="mb-4 flex items-center justify-between">
                  <h2 className="text-lg font-bold">Módulos</h2>
                  <Button size="sm" disabled={!selectedCat} onClick={() => setEditMod({ category_id: selectedCat!, sort_order: modulesForSelected.length, access_tier: "free" })} className="bg-gradient-primary text-primary-foreground"><Plus className="mr-1 h-4 w-4" />Novo</Button>
                </div>
                {!selectedCat && <p className="text-sm text-muted-foreground">Selecione um tema.</p>}
                {editMod && (
                  <Card className="mb-4 border-primary/40 p-4">
                    <div className="space-y-3">
                      <div><Label>Título</Label><Input value={editMod.title ?? ""} onChange={(e) => setEditMod({ ...editMod, title: e.target.value })} /></div>
                      <div><Label>Descrição</Label><Textarea rows={2} value={editMod.description ?? ""} onChange={(e) => setEditMod({ ...editMod, description: e.target.value })} /></div>
                      <div className="grid grid-cols-2 gap-2">
                        <div><Label>Ordem</Label><Input type="number" value={editMod.sort_order ?? 0} onChange={(e) => setEditMod({ ...editMod, sort_order: Number(e.target.value) })} /></div>
                        <div><Label>Acesso</Label><TierSelect value={editMod.access_tier ?? "free"} onChange={(v) => setEditMod({ ...editMod, access_tier: v })} /></div>
                      </div>
                      <div className="flex gap-2"><Button onClick={saveModule} className="bg-gradient-primary text-primary-foreground"><Save className="mr-1 h-4 w-4" />Salvar</Button><Button variant="ghost" onClick={() => setEditMod(null)}><X className="h-4 w-4" /></Button></div>
                    </div>
                  </Card>
                )}
                <div className="space-y-2">
                  {selectedCat && modulesForSelected.map((m) => (
                    <div key={m.id} className={`flex items-center gap-2 rounded-lg border p-2 ${selectedMod === m.id ? "border-primary bg-primary/5" : "border-border/60"}`}>
                      <button onClick={() => { setSelectedMod(m.id); setEditCat(null); setEditLesson(null); }} className="flex-1 text-left">
                        <div className="font-semibold text-sm">{m.title}</div>
                        <div className="text-xs text-muted-foreground">{m.access_tier !== "free" && `[${m.access_tier}] `}{lessons.filter(l => l.module_id === m.id).length} aulas</div>
                      </button>
                      <Button size="icon" variant="ghost" onClick={(e) => { e.stopPropagation(); setSelectedCat(m.category_id); setSelectedMod(m.id); setEditCat(null); setEditLesson(null); setEditMod(m); }}><Pencil className="h-3 w-3" /></Button>
                      <Button size="icon" variant="ghost" onClick={(e) => { e.stopPropagation(); deleteModule(m.id); }}><Trash2 className="h-3 w-3 text-destructive" /></Button>
                    </div>
                  ))}
                  {selectedCat && modulesForSelected.length === 0 && <p className="text-sm text-muted-foreground">Nenhum módulo.</p>}
                </div>
              </Card>

              {/* ===== Lessons ===== */}
              <Card className="border-border/60 bg-gradient-card p-5">
                <div className="mb-4 flex items-center justify-between">
                  <h2 className="text-lg font-bold">Aulas</h2>
                  <Button size="sm" disabled={!selectedMod} onClick={() => setEditLesson({ module_id: selectedMod!, category_id: selectedCat!, sort_order: lessonsForSelected.length, published: true, access_tier: "free" })} className="bg-gradient-primary text-primary-foreground"><Plus className="mr-1 h-4 w-4" />Nova</Button>
                </div>
                {!selectedMod && <p className="text-sm text-muted-foreground">Selecione um módulo.</p>}
                {editLesson && (
                  <Card className="mb-4 border-primary/40 p-4">
                    <div className="space-y-3">
                      <div><Label>Título</Label><Input value={editLesson.title ?? ""} onChange={(e) => setEditLesson({ ...editLesson, title: e.target.value })} /></div>
                      <LessonVideoFieldAdmin value={editLesson.panda_embed_url ?? ""} onChange={(v) => setEditLesson({ ...editLesson, panda_embed_url: v })} />
                      <div><Label>Descrição</Label><Textarea rows={2} value={editLesson.description ?? ""} onChange={(e) => setEditLesson({ ...editLesson, description: e.target.value })} /></div>
                      <div className="grid grid-cols-2 gap-2">
                        <div><Label>Duração (s)</Label><Input type="number" value={editLesson.duration_seconds ?? ""} onChange={(e) => setEditLesson({ ...editLesson, duration_seconds: e.target.value ? Number(e.target.value) : null })} /></div>
                        <div><Label>Ordem</Label><Input type="number" value={editLesson.sort_order ?? 0} onChange={(e) => setEditLesson({ ...editLesson, sort_order: Number(e.target.value) })} /></div>
                      </div>
                      {editLesson.id && currentUserId && (
                        <div className="rounded-lg border border-border/60 bg-card/40 p-3">
                          <LessonExtras lessonId={editLesson.id} userId={currentUserId} isAdmin={true} showQA={false} layout="stacked" />
                        </div>
                      )}
                      <div><Label>Acesso</Label><TierSelect value={editLesson.access_tier ?? "free"} onChange={(v) => setEditLesson({ ...editLesson, access_tier: v })} /></div>
                      <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={editLesson.published ?? true} onChange={(e) => setEditLesson({ ...editLesson, published: e.target.checked })} />Publicada</label>
                      <div className="flex gap-2"><Button onClick={saveLesson} className="bg-gradient-primary text-primary-foreground"><Save className="mr-1 h-4 w-4" />Salvar</Button><Button variant="ghost" onClick={() => setEditLesson(null)}><X className="h-4 w-4" /></Button></div>
                    </div>
                  </Card>
                )}
                <div className="space-y-2">
                  {selectedMod && lessonsForSelected.map((l) => (
                    <div key={l.id} className="flex items-center gap-2 rounded-lg border border-border/60 p-2">
                      <div className="flex-1 min-w-0">
                        <div className="font-semibold text-sm">{l.title}</div>
                        <div className="text-xs text-muted-foreground">{l.access_tier !== "free" && `[${l.access_tier}] `}{!l.published && "Rascunho"}</div>
                      </div>
                      <Button size="icon" variant="ghost" onClick={(e) => { e.stopPropagation(); setSelectedCat(l.category_id); setSelectedMod(l.module_id); setEditCat(null); setEditMod(null); setEditLesson(l); }}><Pencil className="h-3 w-3" /></Button>
                      <Button size="icon" variant="ghost" onClick={(e) => { e.stopPropagation(); deleteLesson(l.id); }}><Trash2 className="h-3 w-3 text-destructive" /></Button>
                    </div>
                  ))}
                  {selectedMod && lessonsForSelected.length === 0 && <p className="text-sm text-muted-foreground">Nenhuma aula.</p>}
                </div>
              </Card>
            </div>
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

          <TabsContent value="flow" className="mt-6">
            <Suspense fallback={<div className="p-6 text-sm text-muted-foreground">Carregando...</div>}>
              <FlowBuilder onRefresh={async (created) => {
                await reload();
                if (!created) return;
                if (created.kind === "category") { setSelectedCat(created.id); setSelectedMod(null); }
                else if (created.kind === "module") { setSelectedCat(created.categoryId ?? null); setSelectedMod(created.id); }
                else if (created.kind === "lesson") { setSelectedCat(created.categoryId ?? null); setSelectedMod(created.moduleId ?? null); }
              }} />
            </Suspense>
          </TabsContent>

        </Tabs>
      </main>
    </div>
  );
}
