import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { SiteHeader } from "@/components/SiteHeader";
import { Plus, Trash2, Pencil, X, Save } from "lucide-react";
import { toast } from "sonner";

type Category = { id: string; title: string; slug: string; description: string | null; cover_url: string | null; sort_order: number };
type Lesson = { id: string; category_id: string; title: string; description: string | null; panda_embed_url: string; duration_seconds: number | null; sort_order: number; published: boolean };

export const Route = createFileRoute("/admin")({
  head: () => ({ meta: [{ title: "Admin — Área de Membros" }] }),
  component: AdminPage,
});

function slugify(s: string) {
  return s.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/[^a-z0-9]+/g, "-").replace(/(^-|-$)/g, "");
}

function AdminPage() {
  const navigate = useNavigate();
  const [authorized, setAuthorized] = useState<boolean | null>(null);
  const [categories, setCategories] = useState<Category[]>([]);
  const [lessons, setLessons] = useState<Lesson[]>([]);
  const [selectedCat, setSelectedCat] = useState<string | null>(null);

  // category form
  const [editCat, setEditCat] = useState<Partial<Category> | null>(null);
  // lesson form
  const [editLesson, setEditLesson] = useState<Partial<Lesson> | null>(null);

  useEffect(() => {
    const check = async () => {
      const { data: s } = await supabase.auth.getSession();
      if (!s.session) { navigate({ to: "/auth", search: { mode: "login" } }); return; }
      const { data: r } = await supabase.from("user_roles").select("role").eq("user_id", s.session.user.id).eq("role", "admin").maybeSingle();
      if (!r) { setAuthorized(false); return; }
      setAuthorized(true);
      reload();
    };
    check();
  }, [navigate]);

  const reload = async () => {
    const { data: cats } = await supabase.from("categories").select("*").order("sort_order");
    setCategories(cats ?? []);
    const { data: ls } = await supabase.from("lessons").select("*").order("sort_order");
    setLessons(ls ?? []);
  };

  const saveCategory = async () => {
    if (!editCat?.title) return toast.error("Título obrigatório");
    const payload = {
      title: editCat.title,
      slug: editCat.slug || slugify(editCat.title),
      description: editCat.description ?? null,
      cover_url: editCat.cover_url ?? null,
      sort_order: editCat.sort_order ?? 0,
    };
    if (editCat.id) {
      const { error } = await supabase.from("categories").update(payload).eq("id", editCat.id);
      if (error) return toast.error(error.message);
      toast.success("Tema atualizado");
    } else {
      const { error } = await supabase.from("categories").insert(payload);
      if (error) return toast.error(error.message);
      toast.success("Tema criado");
    }
    setEditCat(null);
    reload();
  };

  const deleteCategory = async (id: string) => {
    if (!confirm("Excluir este tema e todas as aulas?")) return;
    const { error } = await supabase.from("categories").delete().eq("id", id);
    if (error) return toast.error(error.message);
    toast.success("Tema excluído");
    reload();
  };

  const saveLesson = async () => {
    if (!editLesson?.title || !editLesson.panda_embed_url || !editLesson.category_id) return toast.error("Título, URL do Pandavideo e tema obrigatórios");
    const payload = {
      category_id: editLesson.category_id,
      title: editLesson.title,
      description: editLesson.description ?? null,
      panda_embed_url: editLesson.panda_embed_url,
      duration_seconds: editLesson.duration_seconds ?? null,
      sort_order: editLesson.sort_order ?? 0,
      published: editLesson.published ?? true,
    };
    if (editLesson.id) {
      const { error } = await supabase.from("lessons").update(payload).eq("id", editLesson.id);
      if (error) return toast.error(error.message);
      toast.success("Aula atualizada");
    } else {
      const { error } = await supabase.from("lessons").insert(payload);
      if (error) return toast.error(error.message);
      toast.success("Aula criada");
    }
    setEditLesson(null);
    reload();
  };

  const deleteLesson = async (id: string) => {
    if (!confirm("Excluir esta aula?")) return;
    const { error } = await supabase.from("lessons").delete().eq("id", id);
    if (error) return toast.error(error.message);
    toast.success("Aula excluída");
    reload();
  };

  if (authorized === null) return <div className="flex min-h-screen items-center justify-center text-muted-foreground">Carregando...</div>;
  if (!authorized) return (
    <div className="min-h-screen"><SiteHeader />
      <div className="container mx-auto px-4 py-20 text-center">
        <h1 className="text-2xl font-bold">Acesso negado</h1>
        <p className="mt-2 text-muted-foreground">Apenas administradores podem acessar esta área.</p>
      </div>
    </div>
  );

  const lessonsForSelected = lessons.filter((l) => l.category_id === selectedCat);

  return (
    <div className="min-h-screen">
      <SiteHeader />
      <main className="container mx-auto px-4 py-8">
        <h1 className="mb-6 text-3xl font-bold tracking-tight" style={{ fontFamily: "Space Grotesk, sans-serif" }}>Painel <span className="text-gradient">Admin</span></h1>

        <div className="grid gap-6 lg:grid-cols-2">
          {/* Categories */}
          <Card className="border-border/60 bg-gradient-card p-5">
            <div className="mb-4 flex items-center justify-between">
              <h2 className="text-xl font-bold">Temas</h2>
              <Button size="sm" onClick={() => setEditCat({ sort_order: categories.length })} className="bg-gradient-primary text-primary-foreground"><Plus className="mr-1 h-4 w-4" />Novo tema</Button>
            </div>
            {editCat && (
              <Card className="mb-4 border-primary/40 p-4">
                <div className="space-y-3">
                  <div><Label>Título</Label><Input value={editCat.title ?? ""} onChange={(e) => setEditCat({ ...editCat, title: e.target.value, slug: editCat.id ? editCat.slug : slugify(e.target.value) })} /></div>
                  <div><Label>Slug (URL)</Label><Input value={editCat.slug ?? ""} onChange={(e) => setEditCat({ ...editCat, slug: e.target.value })} /></div>
                  <div><Label>Descrição</Label><Textarea value={editCat.description ?? ""} onChange={(e) => setEditCat({ ...editCat, description: e.target.value })} /></div>
                  <div><Label>Imagem de capa (URL)</Label><Input value={editCat.cover_url ?? ""} onChange={(e) => setEditCat({ ...editCat, cover_url: e.target.value })} /></div>
                  <div><Label>Ordem</Label><Input type="number" value={editCat.sort_order ?? 0} onChange={(e) => setEditCat({ ...editCat, sort_order: Number(e.target.value) })} /></div>
                  <div className="flex gap-2"><Button onClick={saveCategory} className="bg-gradient-primary text-primary-foreground"><Save className="mr-1 h-4 w-4" />Salvar</Button><Button variant="ghost" onClick={() => setEditCat(null)}><X className="mr-1 h-4 w-4" />Cancelar</Button></div>
                </div>
              </Card>
            )}
            <div className="space-y-2">
              {categories.map((c) => (
                <div key={c.id} className={`flex items-center gap-2 rounded-lg border p-3 ${selectedCat === c.id ? "border-primary bg-primary/5" : "border-border/60"}`}>
                  <button onClick={() => setSelectedCat(c.id)} className="flex-1 text-left">
                    <div className="font-semibold">{c.title}</div>
                    <div className="text-xs text-muted-foreground">/{c.slug}</div>
                  </button>
                  <Button size="icon" variant="ghost" onClick={() => setEditCat(c)}><Pencil className="h-4 w-4" /></Button>
                  <Button size="icon" variant="ghost" onClick={() => deleteCategory(c.id)}><Trash2 className="h-4 w-4 text-destructive" /></Button>
                </div>
              ))}
              {categories.length === 0 && <p className="text-sm text-muted-foreground">Nenhum tema. Crie o primeiro.</p>}
            </div>
          </Card>

          {/* Lessons */}
          <Card className="border-border/60 bg-gradient-card p-5">
            <div className="mb-4 flex items-center justify-between">
              <h2 className="text-xl font-bold">Aulas {selectedCat && `· ${categories.find((c) => c.id === selectedCat)?.title}`}</h2>
              <Button size="sm" disabled={!selectedCat} onClick={() => setEditLesson({ category_id: selectedCat!, sort_order: lessonsForSelected.length, published: true })} className="bg-gradient-primary text-primary-foreground"><Plus className="mr-1 h-4 w-4" />Nova aula</Button>
            </div>
            {!selectedCat && <p className="text-sm text-muted-foreground">Selecione um tema à esquerda para ver as aulas.</p>}
            {editLesson && (
              <Card className="mb-4 border-primary/40 p-4">
                <div className="space-y-3">
                  <div><Label>Título</Label><Input value={editLesson.title ?? ""} onChange={(e) => setEditLesson({ ...editLesson, title: e.target.value })} /></div>
                  <div><Label>URL do embed Pandavideo</Label><Input placeholder="https://player-vz-xxx.tv.pandavideo.com.br/embed/?v=..." value={editLesson.panda_embed_url ?? ""} onChange={(e) => setEditLesson({ ...editLesson, panda_embed_url: e.target.value })} /></div>
                  <div><Label>Descrição</Label><Textarea value={editLesson.description ?? ""} onChange={(e) => setEditLesson({ ...editLesson, description: e.target.value })} /></div>
                  <div className="grid grid-cols-2 gap-3">
                    <div><Label>Duração (segundos)</Label><Input type="number" value={editLesson.duration_seconds ?? ""} onChange={(e) => setEditLesson({ ...editLesson, duration_seconds: e.target.value ? Number(e.target.value) : null })} /></div>
                    <div><Label>Ordem</Label><Input type="number" value={editLesson.sort_order ?? 0} onChange={(e) => setEditLesson({ ...editLesson, sort_order: Number(e.target.value) })} /></div>
                  </div>
                  <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={editLesson.published ?? true} onChange={(e) => setEditLesson({ ...editLesson, published: e.target.checked })} />Publicada</label>
                  <div className="flex gap-2"><Button onClick={saveLesson} className="bg-gradient-primary text-primary-foreground"><Save className="mr-1 h-4 w-4" />Salvar</Button><Button variant="ghost" onClick={() => setEditLesson(null)}><X className="mr-1 h-4 w-4" />Cancelar</Button></div>
                </div>
              </Card>
            )}
            <div className="space-y-2">
              {selectedCat && lessonsForSelected.map((l) => (
                <div key={l.id} className="flex items-center gap-2 rounded-lg border border-border/60 p-3">
                  <div className="flex-1">
                    <div className="font-semibold">{l.title}</div>
                    <div className="truncate text-xs text-muted-foreground">{l.panda_embed_url}</div>
                    {!l.published && <span className="mt-1 inline-block rounded bg-muted px-2 py-0.5 text-xs">Rascunho</span>}
                  </div>
                  <Button size="icon" variant="ghost" onClick={() => setEditLesson(l)}><Pencil className="h-4 w-4" /></Button>
                  <Button size="icon" variant="ghost" onClick={() => deleteLesson(l.id)}><Trash2 className="h-4 w-4 text-destructive" /></Button>
                </div>
              ))}
              {selectedCat && lessonsForSelected.length === 0 && <p className="text-sm text-muted-foreground">Nenhuma aula neste tema.</p>}
            </div>
          </Card>
        </div>
      </main>
    </div>
  );
}