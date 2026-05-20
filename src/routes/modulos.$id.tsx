import { createFileRoute, useNavigate, Link } from "@tanstack/react-router";
import { useEffect, useState, useCallback, useRef, lazy, Suspense } from "react";

declare global { interface Window { __pandaEnded?: () => void; } }
import { supabase } from "@/integrations/supabase/client";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Progress } from "@/components/ui/progress";
import { SiteHeader } from "@/components/SiteHeader";
import { ArrowLeft, PlayCircle, Clock, Check, Heart, Lock, Sparkles, Menu, X } from "lucide-react";
import { useUserTier } from "@/hooks/useUserTier";
import { tierAllows, type Tier } from "@/lib/tier";
import { toast } from "sonner";
const LessonExtras = lazy(() => import("@/components/LessonExtras").then((m) => ({ default: m.LessonExtras })));

type Lesson = {
  id: string; title: string; description: string | null;
  panda_embed_url: string; duration_seconds: number | null;
  sort_order: number; access_tier: Tier;
};
type ModuleRow = {
  id: string; title: string; description: string | null;
  access_tier: Tier; category_id: string | null;
  category: { title: string; slug: string } | null;
};
type NextModule = { id: string; title: string };

function withTimeout<T>(promise: PromiseLike<T>, ms = 4000): Promise<T | null> {
  return new Promise((resolve) => {
    const timer = window.setTimeout(() => resolve(null), ms);
    Promise.resolve(promise)
      .then((value) => {
        window.clearTimeout(timer);
        resolve(value);
      })
      .catch(() => {
        window.clearTimeout(timer);
        resolve(null);
      });
  });
}

function getSafeVideo(value: string | null | undefined) {
  const raw = (value ?? "").trim();
  if (!raw) return null;
  const isEmbed = raw.startsWith("<");
  if (!isEmbed) return { raw, isEmbed, aspectPct: 56.25 };
  // Extrai width/height do embed para calcular o aspect ratio correto
  const w = raw.match(/width="(\d+)"/)?.[1];
  const h = raw.match(/height="(\d+)"/)?.[1];
  const aspectPct = w && h ? (parseInt(h) / parseInt(w)) * 100 : 56.25;
  // Remove dimensões fixas e força o iframe a preencher o container
  const responsive = raw
    .replace(/\s+width="\d+"/g, "")
    .replace(/\s+height="\d+"/g, "")
    .replace(/style="[^"]*"/, 'style="position:absolute;top:0;left:0;width:100%;height:100%;border:none;"')
    // Injeta callback onEnded no PandaPlayer
    .replace(/(onReady\(\)\{[^}]*\})/, '$1,onEnded(){window.__pandaEnded&&window.__pandaEnded();}');
  return { raw: responsive, isEmbed, aspectPct };
}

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
  const { tier, userId, loading: tierLoading } = useUserTier();
  const [mod, setMod] = useState<ModuleRow | null>(null);
  const [lessons, setLessons] = useState<Lesson[]>([]);
  const [active, setActive] = useState<Lesson | null>(null);
  const [completed, setCompleted] = useState<Set<string>>(new Set());
  const [favorites, setFavorites] = useState<Set<string>>(new Set());
  const [loading, setLoading] = useState(true);
  const [isAdmin, setIsAdmin] = useState(false);
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [nextModule, setNextModule] = useState<NextModule | null>(null);
  const [countdown, setCountdown] = useState<number | null>(null);
  const countdownRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const reload = useCallback(async () => {
    setLoading(true);
    const [moduleResult, lessonsResult] = await Promise.all([
      withTimeout(
        supabase
          .from("modules")
          .select("id, title, description, access_tier, category_id, category:categories(title, slug)")
          .eq("id", id)
          .maybeSingle(),
      ),
      withTimeout(
        supabase
          .from("lessons")
          .select("id, title, description, panda_embed_url, duration_seconds, sort_order, access_tier")
          .eq("module_id", id)
          .eq("published", true)
          .order("sort_order"),
      ),
    ]);

    const m = moduleResult?.data;
    if (!m) { setLoading(false); return; }

    const nextLessons = ((lessonsResult?.data ?? []) as Lesson[]).filter((lesson) => lesson.id);
    setMod(m as ModuleRow);
    setLessons(nextLessons);
    setActive((current) => nextLessons.find((lesson) => lesson.id === current?.id) ?? nextLessons[0] ?? null);
    setLoading(false);

    // Busca próximo módulo da mesma categoria
    const catId = (m as any).category_id;
    if (catId) {
      withTimeout(
        supabase.from("modules").select("id, title, sort_order").eq("category_id", catId).order("sort_order"),
        2000,
      ).then((res) => {
        const siblings = res?.data ?? [];
        const idx = siblings.findIndex((s) => s.id === id);
        setNextModule(idx >= 0 && idx < siblings.length - 1 ? { id: siblings[idx + 1].id, title: siblings[idx + 1].title } : null);
      });
    }
  }, [id]);

  useEffect(() => {
    const fallback = window.setTimeout(() => setLoading(false), 5000);
    reload().finally(() => window.clearTimeout(fallback));
    return () => window.clearTimeout(fallback);
  }, [reload]);

  useEffect(() => {
    if (!tierLoading && !userId) navigate({ to: "/auth", search: { mode: "login" } as never });
  }, [navigate, tierLoading, userId]);

  useEffect(() => {
    if (!userId) { setIsAdmin(false); return; }
    void withTimeout(
      supabase.from("user_roles").select("role")
        .eq("user_id", userId).eq("role", "admin").maybeSingle(),
      1800,
    ).then((roleResult) => setIsAdmin(!!roleResult?.data));
  }, [userId]);

  useEffect(() => {
    const lessonIds = lessons.map((lesson) => lesson.id);
    if (!userId || !lessonIds.length) {
      setCompleted(new Set());
      setFavorites(new Set());
      return;
    }

    void Promise.all([
      withTimeout(supabase.from("lesson_progress").select("lesson_id").eq("user_id", userId).in("lesson_id", lessonIds), 2500),
      withTimeout(supabase.from("lesson_favorites").select("lesson_id").eq("user_id", userId).in("lesson_id", lessonIds), 2500),
    ]).then(([progressResult, favsResult]) => {
      setCompleted(new Set((progressResult?.data ?? []).map((p) => p.lesson_id)));
      setFavorites(new Set((favsResult?.data ?? []).map((f) => f.lesson_id)));
    });
  }, [lessons, userId]);

  // ── Auto-avanço ao terminar o vídeo ──
  const handleVideoEnd = useCallback(async () => {
    if (!active || !userId) return;
    // Marca aula como concluída automaticamente
    if (!completed.has(active.id)) {
      await supabase.from("lesson_progress").insert({ user_id: userId, lesson_id: active.id });
      setCompleted((prev) => new Set(prev).add(active.id));
      toast.success("Aula concluída! 🎉");
      const { default: confetti } = await import("canvas-confetti");
      confetti({ particleCount: 100, spread: 80, origin: { x: 0.5, y: 0.6 }, colors: ["#a78bfa", "#ec4899", "#22d3ee"] });
    }
    // Inicia contagem regressiva para próxima aula/módulo
    const idx = lessons.findIndex((l) => l.id === active.id);
    const hasNext = idx < lessons.length - 1 || !!nextModule;
    if (hasNext) setCountdown(5);
  }, [active, userId, completed, lessons, nextModule]);

  // Contagem regressiva
  useEffect(() => {
    if (countdown === null) return;
    if (countdown === 0) {
      const idx = lessons.findIndex((l) => l.id === active?.id);
      if (idx < lessons.length - 1) {
        setActive(lessons[idx + 1]);
      } else if (nextModule) {
        navigate({ to: "/modulos/$id", params: { id: nextModule.id } });
      }
      setCountdown(null);
      return;
    }
    const t = setTimeout(() => setCountdown((c) => (c ?? 1) - 1), 1000);
    return () => clearTimeout(t);
  }, [countdown, lessons, active, nextModule, navigate]);

  // Listener Panda (postMessage) + callback global
  useEffect(() => {
    window.__pandaEnded = () => handleVideoEnd();
    const onMsg = (e: MessageEvent) => {
      const d = e.data;
      if (d === "ended" || d?.event === "ended" || d?.name === "ended" || d?.type === "ended") {
        handleVideoEnd();
      }
    };
    window.addEventListener("message", onMsg);
    return () => { delete window.__pandaEnded; window.removeEventListener("message", onMsg); };
  }, [handleVideoEnd]);

  const toggleComplete = async () => {
    if (!active || !userId) return;
    if (completed.has(active.id)) {
      await supabase.from("lesson_progress").delete().eq("user_id", userId).eq("lesson_id", active.id);
      const next = new Set(completed); next.delete(active.id); setCompleted(next);
    } else {
      await supabase.from("lesson_progress").insert({ user_id: userId, lesson_id: active.id });
      setCompleted(new Set(completed).add(active.id));
      toast.success("Aula concluída! 🎉");
      const { default: confetti } = await import("canvas-confetti");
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

  const goNext = () => {
    if (!active) return;
    const idx = lessons.findIndex((l) => l.id === active.id);
    if (idx < lessons.length - 1) setActive(lessons[idx + 1]);
  };

  if (loading) return (
    <div className="flex min-h-screen items-center justify-center text-muted-foreground">
      Carregando...
    </div>
  );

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
  const progressPct = lessons.length
    ? (lessons.filter((l) => completed.has(l.id)).length / lessons.length) * 100
    : 0;
  const activeVideo = getSafeVideo(active?.panda_embed_url);

  if (moduleLocked) return (
    <div className="min-h-screen"><SiteHeader />
      <main className="container mx-auto px-4 py-12">
        <Card className="mx-auto max-w-lg bg-gradient-card p-8 text-center">
          <div className="mx-auto mb-4 flex h-16 w-16 items-center justify-center rounded-full bg-gradient-primary shadow-glow">
            <Lock className="h-8 w-8 text-primary-foreground" />
          </div>
          <h1 className="text-2xl font-bold">
            Conteúdo {mod.access_tier === "premium" ? "Premium" : "Básico"}
          </h1>
          <p className="mt-2 text-muted-foreground">Faça upgrade do seu plano para acessar este módulo.</p>
          <Button onClick={() => navigate({ to: "/upgrade" })} className="mt-6 bg-gradient-primary text-primary-foreground">
            <Sparkles className="mr-2 h-4 w-4" /> Fazer Upgrade
          </Button>
          <Button asChild variant="ghost" className="mt-2">
            <Link to="/dashboard"><ArrowLeft className="mr-2 h-4 w-4" />Voltar</Link>
          </Button>
        </Card>
      </main>
    </div>
  );

  return (
    <div className="flex min-h-screen flex-col">
      <SiteHeader />

      <main className="flex flex-1 flex-col overflow-hidden">
        {/* ── Top breadcrumb bar ── */}
        <div className="border-b border-border/40 bg-background/80 px-4 py-2 backdrop-blur">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2 text-sm">
              <Button asChild variant="ghost" size="sm" className="h-8 px-2">
                <Link to="/dashboard"><ArrowLeft className="mr-1 h-4 w-4" />Início</Link>
              </Button>
              {mod.category && (
                <>
                  <span className="text-muted-foreground">/</span>
                  <span className="text-muted-foreground">{mod.category.title}</span>
                  <span className="text-muted-foreground">/</span>
                </>
              )}
              <span className="font-semibold text-foreground truncate max-w-[180px] sm:max-w-xs">
                {mod.title}
              </span>
            </div>

            {/* mobile sidebar toggle */}
            <button
              className="flex items-center gap-1 rounded-lg border border-border/60 px-3 py-1.5 text-xs font-medium lg:hidden"
              onClick={() => setSidebarOpen((v) => !v)}
            >
              {sidebarOpen ? <X size={14} /> : <Menu size={14} />}
              <span>Aulas</span>
            </button>
          </div>
        </div>

        {lessons.length === 0 ? (
          <div className="flex flex-1 items-center justify-center">
            <Card className="bg-gradient-card p-10 text-center">
              <p className="text-muted-foreground">Ainda não há aulas neste módulo.</p>
            </Card>
          </div>
        ) : (
          <div className="flex flex-1 overflow-hidden">
            {/* ── Main video area ── */}
            <div className="flex flex-1 flex-col overflow-y-auto">

              {/* ── Video section com fundo temático ── */}
              <div className="w-full bg-gradient-to-b from-primary/10 via-primary/5 to-background px-4 pt-5 pb-6">
                <div className="mx-auto max-w-3xl">

                  {/* "Aula X de Y" acima da barra de progresso */}
                  {active && (
                    <div className="mb-3 flex items-center justify-between">
                      <p className="text-xs font-bold uppercase tracking-widest text-primary">
                        Aula {lessons.findIndex((l) => l.id === active.id) + 1} de {lessons.length}
                      </p>
                      <div className="flex items-center gap-2">
                        <div className="h-1.5 w-28 overflow-hidden rounded-full bg-primary/15">
                          <div
                            className="h-full rounded-full bg-gradient-to-r from-primary to-violet-400 transition-all duration-500"
                            style={{ width: `${progressPct}%` }}
                          />
                        </div>
                        <span className="text-xs text-muted-foreground">{Math.round(progressPct)}%</span>
                      </div>
                    </div>
                  )}

                  {/* Video card centralizado */}
                  <Card className="overflow-hidden rounded-2xl border border-primary/20 bg-zinc-950 p-0 shadow-lg" style={{ position: "relative" }}>
                    {/* Overlay de contagem regressiva */}
                    {countdown !== null && (
                      <div className="absolute inset-0 z-20 flex flex-col items-center justify-center bg-black/85 rounded-2xl">
                        <p className="text-sm font-semibold text-white/70 mb-1">
                          {lessons.findIndex((l) => l.id === active?.id) < lessons.length - 1
                            ? "Próxima aula em"
                            : nextModule
                              ? `Próximo módulo: ${nextModule.title}`
                              : "Módulo concluído!"}
                        </p>
                        {(lessons.findIndex((l) => l.id === active?.id) < lessons.length - 1 || nextModule) && (
                          <div className="text-7xl font-black text-primary my-3">{countdown}</div>
                        )}
                        <div className="flex gap-3 mt-2">
                          <Button onClick={() => setCountdown(0)} className="bg-gradient-primary text-primary-foreground">
                            Avançar agora →
                          </Button>
                          <Button variant="outline" className="border-white/30 text-white hover:bg-white/10" onClick={() => setCountdown(null)}>
                            Cancelar
                          </Button>
                        </div>
                      </div>
                    )}
                    <div style={{ position: "relative", paddingBottom: `${activeVideo?.aspectPct ?? 56.25}%`, height: 0, width: "100%" }}>
                      {active && !activeLocked && activeVideo ? (
                        activeVideo.isEmbed ? (
                          <div
                            key={active.id}
                            style={{ position: "absolute", top: 0, left: 0, width: "100%", height: "100%" }}
                            dangerouslySetInnerHTML={{ __html: activeVideo.raw }}
                          />
                        ) : (
                          <iframe
                            key={active.id}
                            src={activeVideo.raw}
                            title={active.title}
                            style={{ position: "absolute", top: 0, left: 0, width: "100%", height: "100%", border: "none" }}
                            allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; fullscreen"
                            allowFullScreen
                          />
                        )
                      ) : active && !activeLocked ? (
                        <div
                          style={{ position: "absolute", top: 0, left: 0, width: "100%", height: "100%" }}
                          className="flex items-center justify-center bg-muted text-sm text-muted-foreground"
                        >
                          Vídeo não configurado.
                        </div>
                      ) : active && activeLocked ? (
                        <div
                          style={{ position: "absolute", top: 0, left: 0, width: "100%", height: "100%" }}
                          className="flex flex-col items-center justify-center gap-3 bg-gradient-card"
                        >
                          <Lock className="h-10 w-10 text-primary" />
                          <p className="font-semibold">Aula {active.access_tier === "premium" ? "Premium" : "Básica"}</p>
                          <Button onClick={() => navigate({ to: "/upgrade" })} className="bg-gradient-primary text-primary-foreground">
                            <Sparkles className="mr-2 h-4 w-4" /> Fazer Upgrade
                          </Button>
                        </div>
                      ) : null}
                    </div>
                  </Card>

                  {/* Título + botões abaixo do vídeo */}
                  {active && (
                    <div className="mt-4 flex flex-wrap items-start justify-between gap-3">
                      <h2 className="text-lg font-bold sm:text-xl">{active.title}</h2>
                      {!activeLocked && (
                        <div className="flex flex-wrap gap-2">
                          <Button
                            size="sm"
                            variant={completed.has(active.id) ? "default" : "outline"}
                            onClick={toggleComplete}
                            className={completed.has(active.id) ? "bg-gradient-primary text-primary-foreground" : ""}
                          >
                            <Check className="mr-1 h-4 w-4" />
                            {completed.has(active.id) ? "Concluída" : "Marcar concluída"}
                          </Button>
                          <Button size="sm" variant="outline" onClick={toggleFavorite}>
                            <Heart className={`mr-1 h-4 w-4 ${favorites.has(active.id) ? "fill-current text-primary" : ""}`} />
                            {favorites.has(active.id) ? "Favoritada" : "Favoritar"}
                          </Button>
                          {lessons.findIndex((l) => l.id === active.id) < lessons.length - 1 && (
                            <Button size="sm" onClick={goNext} className="bg-gradient-primary text-primary-foreground">
                              Próxima aula →
                            </Button>
                          )}
                        </div>
                      )}
                    </div>
                  )}
                </div>
              </div>

              {/* Descrição + extras */}
              {active && (
                <div className="mx-auto w-full max-w-3xl px-4 py-4">
                  {active.description && (
                    <p className="mb-4 whitespace-pre-line text-muted-foreground text-sm leading-relaxed">
                      {active.description}
                    </p>
                  )}
                  {/* Progress — mobile only */}
                  <div className="mb-4 lg:hidden">
                    <Card className="border-border/60 bg-gradient-card p-4">
                      <p className="text-xs font-bold uppercase tracking-wider text-muted-foreground">Progresso do módulo</p>
                      <Progress value={progressPct} className="mt-2" />
                      <p className="mt-1.5 text-xs text-muted-foreground">
                        {lessons.filter((l) => completed.has(l.id)).length} de {lessons.length} aulas concluídas
                      </p>
                    </Card>
                  </div>
                  {!activeLocked && userId && (
                    <Suspense fallback={null}>
                      <LessonExtras lessonId={active.id} userId={userId} isAdmin={isAdmin} hideIfEmpty />
                    </Suspense>
                  )}
                </div>
              )}
            </div>

            {/* ── Sidebar ── */}
            <aside
              className={`
                flex-shrink-0 border-l border-border/60 bg-background
                overflow-y-auto transition-all duration-300
                ${sidebarOpen ? "w-full absolute inset-0 z-20 pt-14" : "hidden"}
                lg:relative lg:flex lg:w-80 lg:flex-col lg:pt-0
              `}
            >
              {sidebarOpen && (
                <button
                  className="absolute top-3 right-3 lg:hidden rounded-full border border-border/60 p-1.5"
                  onClick={() => setSidebarOpen(false)}
                >
                  <X size={16} />
                </button>
              )}

              <div className="p-4 space-y-4">
                {/* "Aula X de Y" acima do progresso */}
                {active && (
                  <p className="text-xs font-bold uppercase tracking-widest text-primary">
                    Aula {lessons.findIndex((l) => l.id === active.id) + 1} de {lessons.length}
                  </p>
                )}
                {/* Progress card */}
                <Card className="border-border/60 bg-gradient-card p-4">
                  <p className="text-xs font-bold uppercase tracking-wider text-muted-foreground">Progresso do módulo</p>
                  <Progress value={progressPct} className="mt-2" />
                  <p className="mt-1.5 text-xs text-muted-foreground">
                    {lessons.filter((l) => completed.has(l.id)).length} de {lessons.length} aulas concluídas
                  </p>
                </Card>

                {/* Lesson list */}
                <div>
                  <h3 className="mb-2 text-xs font-bold uppercase tracking-wider text-muted-foreground px-1">
                    Aulas ({lessons.length})
                  </h3>
                  <div className="space-y-2">
                    {lessons.map((l, i) => {
                      const isActive = active?.id === l.id;
                      const locked = !tierAllows(tier, l.access_tier);
                      const done = completed.has(l.id);
                      return (
                        <button
                          key={l.id}
                          onClick={() => { setActive(l); setSidebarOpen(false); }}
                          className={`w-full rounded-xl border p-3 text-left transition-all ${
                            isActive ? "border-primary bg-primary/5 shadow-soft" : "border-border/60 bg-card hover:border-primary/40"
                          }`}
                        >
                          <div className="flex items-start gap-3">
                            <div className={`mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-lg ${
                              done ? "bg-gradient-primary shadow-glow" : isActive ? "bg-primary/20" : "bg-muted"
                            }`}>
                              {locked
                                ? <Lock className="h-4 w-4 text-muted-foreground" />
                                : done
                                  ? <Check className="h-4 w-4 text-primary-foreground" />
                                  : <PlayCircle className={`h-4 w-4 ${isActive ? "text-primary" : "text-muted-foreground"}`} />
                              }
                            </div>
                            <div className="min-w-0 flex-1">
                              <div className="flex items-center gap-1.5 flex-wrap">
                                <span className="text-xs font-semibold text-primary">Aula {i + 1}</span>
                                {l.access_tier !== "free" && (
                                  <Badge className={`text-[9px] px-1.5 py-0 ${
                                    l.access_tier === "premium" ? "bg-gradient-primary text-primary-foreground" : "bg-secondary"
                                  }`}>
                                    {l.access_tier === "premium" ? "Premium" : "Básico"}
                                  </Badge>
                                )}
                              </div>
                              <div className="truncate text-sm font-semibold leading-tight mt-0.5">{l.title}</div>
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
                </div>
              </div>
            </aside>
          </div>
        )}
      </main>
    </div>
  );
}
