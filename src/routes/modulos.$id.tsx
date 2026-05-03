import { createFileRoute, useNavigate, Link } from "@tanstack/react-router";
import { useEffect, useState, useCallback } from "react";
import { supabase } from "@/integrations/supabase/client";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Progress } from "@/components/ui/progress";
import { SiteHeader } from "@/components/SiteHeader";
import { ArrowLeft, PlayCircle, Clock, Check, Heart, Lock, Sparkles } from "lucide-react";
import { useUserTier } from "@/hooks/useUserTier";
import { tierAllows, type Tier } from "@/lib/tier";
import { toast } from "sonner";
import confetti from "canvas-confetti";
import { LessonExtras } from "@/components/LessonExtras";

type Lesson = { id: string; title: string; description: string | null; panda_embed_url: string; duration_seconds: number | null; sort_order: number; access_tier: Tier };
type ModuleRow = { id: string; title: string; description: string | null; access_tier: Tier; category: { title: string; slug: string } | null };

export const Route = createFileRoute("/modulos/$id")({
  head: () => ({ meta: [{ title: "Módulo — Área de Membros" }] }),
  component: ModuloPage,
});

function fmt(s: number | null) {
  if (!s) return null;
  const m = Math.floor(s / 60), r = s % 60;
  return `${m}:${String(r).padStart(2, "0")}`;
}

function ModuloPage() {
  const { id } = Route.useParams();
  const navigate = useNavigate();
  const { tier, userId } = useUserTier();
  const [mod, setMod] = useState<ModuleRow | null>(null);
  const [lessons, setLessons] = useState<Lesson[]>([]);
  const [active, setActive] = useState<Lesson | null>(null);
  const [completed, setCompleted] = useState<Set<string>>(new Set());
  const [favorites, setFavorites] = useState<Set<string>>(new Set());
  const [loading, setLoading] = useState(true);
  const [isAdmin, setIsAdmin] = useState(false);

  const reload = useCallback(async (uid: string) => {
    const { data: m } = await supabase
      .from("modules")
      .select("id, title, description, access_tier, category:categories(title, slug)")
      .eq("id", id)
      .maybeSingle();
    if (!m) { setLoading(false); return; }
    setMod(m as ModuleRow);

    const { data: ls } = await supabase
      .from("lessons")
      .select("id, title, description, panda_embed_url, duration_seconds, sort_order, access_tier")
      .eq("module_id", id)
      .eq("published", true)
      .order("sort_order");
    setLessons((ls ?? []) as Lesson[]);
    setActive((ls ?? [])[0] as Lesson | null ?? null);

    const [{ data: progress }, { data: favs }] = await Promise.all([
      supabase.from("lesson_progress").select("lesson_id").eq("user_id", uid),
      supabase.from("lesson_favorites").select("lesson_id").eq("user_id", uid),
    ]);
    setCompleted(new Set((progress ?? []).map((p) => p.lesson_id)));
    setFavorites(new Set((favs ?? []).map((f) => f.lesson_id)));
    setLoading(false);
  }, [id]);

  useEffect(() => {
    const init = async () => {
      const { data } = await supabase.auth.getSession();
      if (!data.session) { navigate({ to: "/auth", search: { mode: "login" } as never }); return; }
      const { data: r } = await supabase.from("user_roles").select("role").eq("user_id", data.session.user.id).eq("role", "admin").maybeSingle();
      setIsAdmin(!!r);
      reload(data.session.user.id);
    };
    init();
  }, [navigate, reload]);

  const toggleComplete = async () => {
    if (!active || !userId) return;
    if (completed.has(active.id)) {
      await supabase.from("lesson_progress").delete().eq("user_id", userId).eq("lesson_id", active.id);
      const next = new Set(completed); next.delete(active.id); setCompleted(next);
    } else {
      await supabase.from("lesson_progress").insert({ user_id: userId, lesson_id: active.id });
      setCompleted(new Set(completed).add(active.id));
      toast.success("Aula concluída!");
      // 🎉 confetti
      const burst = (origin: { x: number; y: number }) =>
        confetti({ particleCount: 80, spread: 75, startVelocity: 45, origin, colors: ["#a78bfa", "#ec4899", "#22d3ee", "#f59e0b"] });
      burst({ x: 0.2, y: 0.7 });
      burst({ x: 0.8, y: 0.7 });
      setTimeout(() => confetti({ particleCount: 120, spread: 100, origin: { y: 0.6 } }), 200);
    }
  };

  const toggleFavorite = async () => {
    if (!active || !userId) return;
    if (favorites.has(active.id)) {
      await supabase.from("lesson_favorites").delete().eq("user_id", userId).eq("lesson_id", active.id);
      const next = new Set(favorites); next.delete(active.id); setFavorites(next);
    } else {
      await supabase.from("lesson_favorites").insert({ user_id: userId, lesson_id: active.id });
      setFavorites(new Set(favorites).add(active.id));
      toast.success("Adicionado aos favoritos");
    }
  };

  if (loading) return <div className="flex min-h-screen items-center justify-center text-muted-foreground">Carregando...</div>;

  if (!mod) return (
    <div className="min-h-screen"><SiteHeader />
      <div className="container mx-auto px-4 py-20 text-center">
        <h1 className="text-2xl font-bold">Módulo não encontrado</h1>
        <Button asChild className="mt-4"><Link to="/dashboard">Voltar</Link></Button>
      </div>
    </div>
  );

  const moduleLocked = !tierAllows(tier, mod.access_tier);
  const activeLocked = active ? !tierAllows(tier, active.access_tier) : false;

  if (moduleLocked) return (
    <div className="min-h-screen"><SiteHeader />
      <main className="container mx-auto px-4 py-12">
        <Card className="mx-auto max-w-lg bg-gradient-card p-8 text-center">
          <div className="mx-auto mb-4 flex h-16 w-16 items-center justify-center rounded-full bg-gradient-primary shadow-glow">
            <Lock className="h-8 w-8 text-primary-foreground" />
          </div>
          <h1 className="text-2xl font-bold">Conteúdo {mod.access_tier === "premium" ? "Premium" : "Básico"}</h1>
          <p className="mt-2 text-muted-foreground">Faça upgrade do seu plano para acessar este módulo.</p>
          <Button onClick={() => navigate({ to: "/upgrade" })} className="mt-6 bg-gradient-primary text-primary-foreground">
            <Sparkles className="mr-2 h-4 w-4" /> Fazer Upgrade
          </Button>
          <Button asChild variant="ghost" className="mt-2"><Link to="/dashboard"><ArrowLeft className="mr-2 h-4 w-4" />Voltar</Link></Button>
        </Card>
      </main>
    </div>
  );

  return (
    <div className="min-h-screen">
      <SiteHeader />
      <main className="container mx-auto px-4 py-6">
        <Button asChild variant="ghost" size="sm" className="mb-4"><Link to="/dashboard"><ArrowLeft className="mr-2 h-4 w-4" />Voltar ao início</Link></Button>

        <div className="mb-6">
          {mod.category && <p className="text-sm text-muted-foreground">{mod.category.title}</p>}
          <h1 className="text-3xl font-bold tracking-tight md:text-4xl" style={{ fontFamily: "Space Grotesk, sans-serif" }}>
            <span className="text-gradient">{mod.title}</span>
          </h1>
          {mod.description && <p className="mt-2 text-muted-foreground">{mod.description}</p>}
        </div>

        {lessons.length === 0 ? (
          <Card className="bg-gradient-card p-10 text-center">
            <p className="text-muted-foreground">Ainda não há aulas neste módulo.</p>
          </Card>
        ) : (
          <div className="grid gap-6 lg:grid-cols-[1fr,360px]">
            <div>
              <Card className="overflow-hidden border-border/60 shadow-neon">
                <div className="aspect-video w-full bg-black">
                  {active && !activeLocked && (
                    <iframe
                      key={active.id}
                      src={active.panda_embed_url}
                      title={active.title}
                      className="h-full w-full"
                      allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; fullscreen"
                      allowFullScreen
                    />
                  )}
                  {active && activeLocked && (
                    <div className="flex h-full flex-col items-center justify-center gap-3 bg-gradient-card text-center">
                      <Lock className="h-10 w-10 text-primary" />
                      <p className="font-semibold">Aula {active.access_tier === "premium" ? "Premium" : "Básica"}</p>
                      <Button onClick={() => navigate({ to: "/upgrade" })} className="bg-gradient-primary text-primary-foreground">
                        <Sparkles className="mr-2 h-4 w-4" /> Fazer Upgrade
                      </Button>
                    </div>
                  )}
                </div>
              </Card>
              {active && (
                <div className="mt-5">
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <h2 className="text-2xl font-bold">{active.title}</h2>
                    {!activeLocked && (
                      <div className="flex gap-2">
                        <Button size="sm" variant={completed.has(active.id) ? "default" : "outline"} onClick={toggleComplete} className={completed.has(active.id) ? "bg-gradient-primary text-primary-foreground" : ""}>
                          <Check className="mr-1 h-4 w-4" />
                          {completed.has(active.id) ? "Concluída" : "Marcar como concluída"}
                        </Button>
                        <Button size="sm" variant="outline" onClick={toggleFavorite}>
                          <Heart className={`mr-1 h-4 w-4 ${favorites.has(active.id) ? "fill-current text-primary" : ""}`} />
                          {favorites.has(active.id) ? "Favoritada" : "Favoritar"}
                        </Button>
                      </div>
                    )}
                  </div>
                  {active.description && <p className="mt-2 whitespace-pre-line text-muted-foreground">{active.description}</p>}
                  {!activeLocked && userId && <LessonExtras lessonId={active.id} userId={userId} isAdmin={isAdmin} />}
                </div>
              )}
            </div>

            <aside className="space-y-2">
              <Card className="border-border/60 bg-gradient-card p-4">
                <p className="text-xs font-bold uppercase tracking-wider text-muted-foreground">Progresso do módulo</p>
                <Progress value={lessons.length ? (lessons.filter((l) => completed.has(l.id)).length / lessons.length) * 100 : 0} className="mt-3" />
                <p className="mt-2 text-sm text-muted-foreground">{lessons.filter((l) => completed.has(l.id)).length} de {lessons.length} aulas concluídas</p>
              </Card>
              <h3 className="px-1 pt-2 text-xs font-bold uppercase tracking-wider text-muted-foreground">Aulas ({lessons.length})</h3>
              <div className="space-y-2">
                {lessons.map((l, i) => {
                  const isActive = active?.id === l.id;
                  const locked = !tierAllows(tier, l.access_tier);
                  const done = completed.has(l.id);
                  return (
                    <button key={l.id} onClick={() => setActive(l)} className={`w-full rounded-xl border p-3 text-left transition-all ${isActive ? "border-primary bg-primary/5 shadow-soft" : "border-border/60 bg-card hover:border-primary/40"}`}>
                      <div className="flex items-start gap-3">
                        <div className={`mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-lg ${done ? "bg-gradient-primary shadow-glow" : isActive ? "bg-primary/20" : "bg-muted"}`}>
                          {locked ? <Lock className="h-4 w-4 text-muted-foreground" /> : done ? <Check className="h-5 w-5 text-primary-foreground" /> : <PlayCircle className={`h-5 w-5 ${isActive ? "text-primary" : "text-muted-foreground"}`} />}
                        </div>
                        <div className="min-w-0 flex-1">
                          <div className="flex items-center gap-2">
                            <div className="text-xs font-semibold text-primary">Aula {i + 1}</div>
                            {l.access_tier !== "free" && (
                              <Badge className={`text-[10px] px-1.5 py-0 ${l.access_tier === "premium" ? "bg-gradient-primary text-primary-foreground" : "bg-secondary"}`}>
                                {l.access_tier === "premium" ? "Premium" : "Básico"}
                              </Badge>
                            )}
                          </div>
                          <div className="truncate font-semibold">{l.title}</div>
                          {fmt(l.duration_seconds) && (
                            <div className="mt-1 flex items-center gap-1 text-xs text-muted-foreground">
                              <Clock className="h-3 w-3" /> {fmt(l.duration_seconds)}
                            </div>
                          )}
                        </div>
                      </div>
                    </button>
                  );
                })}
              </div>
            </aside>
          </div>
        )}
      </main>
    </div>
  );
}
