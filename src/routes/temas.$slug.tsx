import { createFileRoute, useNavigate, Link } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { SiteHeader } from "@/components/SiteHeader";
import { ArrowLeft, PlayCircle, Clock } from "lucide-react";

type Lesson = { id: string; title: string; description: string | null; panda_embed_url: string; duration_seconds: number | null; sort_order: number };
type Category = { id: string; title: string; description: string | null };

export const Route = createFileRoute("/temas/$slug")({
  head: () => ({ meta: [{ title: "Tema — Área de Membros" }] }),
  component: TemaPage,
});

function fmt(s: number | null) {
  if (!s) return null;
  const m = Math.floor(s / 60), r = s % 60;
  return `${m}:${String(r).padStart(2, "0")}`;
}

function TemaPage() {
  const { slug } = Route.useParams();
  const navigate = useNavigate();
  const [cat, setCat] = useState<Category | null>(null);
  const [lessons, setLessons] = useState<Lesson[]>([]);
  const [active, setActive] = useState<Lesson | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const init = async () => {
      const { data: s } = await supabase.auth.getSession();
      if (!s.session) { navigate({ to: "/auth", search: { mode: "login" } }); return; }
      const { data: c } = await supabase.from("categories").select("id, title, description").eq("slug", slug).maybeSingle();
      if (!c) { setLoading(false); return; }
      setCat(c);
      const { data: ls } = await supabase.from("lessons").select("id, title, description, panda_embed_url, duration_seconds, sort_order").eq("category_id", c.id).eq("published", true).order("sort_order");
      setLessons(ls ?? []);
      setActive((ls ?? [])[0] ?? null);
      setLoading(false);
    };
    init();
  }, [slug, navigate]);

  if (loading) return <div className="flex min-h-screen items-center justify-center text-muted-foreground">Carregando...</div>;
  if (!cat) return (
    <div className="min-h-screen"><SiteHeader />
      <div className="container mx-auto px-4 py-20 text-center">
        <h1 className="text-2xl font-bold">Tema não encontrado</h1>
        <Button asChild className="mt-4"><Link to="/dashboard">Voltar</Link></Button>
      </div>
    </div>
  );

  return (
    <div className="min-h-screen">
      <SiteHeader />
      <main className="container mx-auto px-4 py-8">
        <Button asChild variant="ghost" size="sm" className="mb-4"><Link to="/dashboard"><ArrowLeft className="mr-2 h-4 w-4" />Voltar aos temas</Link></Button>
        <div className="mb-6">
          <h1 className="text-3xl font-bold tracking-tight md:text-4xl" style={{ fontFamily: "Space Grotesk, sans-serif" }}>
            <span className="text-gradient">{cat.title}</span>
          </h1>
          {cat.description && <p className="mt-2 text-muted-foreground">{cat.description}</p>}
        </div>

        {lessons.length === 0 ? (
          <Card className="bg-gradient-card p-10 text-center">
            <p className="text-muted-foreground">Ainda não há aulas neste tema.</p>
          </Card>
        ) : (
          <div className="grid gap-6 lg:grid-cols-[1fr,360px]">
            <div>
              <Card className="overflow-hidden border-border/60 shadow-neon">
                <div className="aspect-video w-full bg-black">
                  {active && (
                    <iframe
                      key={active.id}
                      src={active.panda_embed_url}
                      title={active.title}
                      className="h-full w-full"
                      allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; fullscreen"
                      allowFullScreen
                    />
                  )}
                </div>
              </Card>
              {active && (
                <div className="mt-5">
                  <h2 className="text-2xl font-bold">{active.title}</h2>
                  {active.description && <p className="mt-2 whitespace-pre-line text-muted-foreground">{active.description}</p>}
                </div>
              )}
            </div>

            <aside className="space-y-2">
              <h3 className="px-1 text-xs font-bold uppercase tracking-wider text-muted-foreground">Aulas ({lessons.length})</h3>
              <div className="space-y-2">
                {lessons.map((l, i) => {
                  const isActive = active?.id === l.id;
                  return (
                    <button key={l.id} onClick={() => setActive(l)} className={`w-full rounded-xl border p-3 text-left transition-all ${isActive ? "border-primary bg-primary/5 shadow-soft" : "border-border/60 bg-card hover:border-primary/40"}`}>
                      <div className="flex items-start gap-3">
                        <div className={`mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-lg ${isActive ? "bg-gradient-primary shadow-glow" : "bg-muted"}`}>
                          <PlayCircle className={`h-5 w-5 ${isActive ? "text-primary-foreground" : "text-muted-foreground"}`} />
                        </div>
                        <div className="min-w-0 flex-1">
                          <div className="text-xs font-semibold text-primary">Aula {i + 1}</div>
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