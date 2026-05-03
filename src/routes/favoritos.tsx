import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { SiteHeader } from "@/components/SiteHeader";
import { Card } from "@/components/ui/card";
import { Heart, PlayCircle } from "lucide-react";

type FavLesson = { id: string; title: string; module_id: string | null; module_title: string | null };

export const Route = createFileRoute("/favoritos")({
  head: () => ({ meta: [{ title: "Favoritos — Área de Membros" }] }),
  component: FavoritosPage,
});

function FavoritosPage() {
  const navigate = useNavigate();
  const [items, setItems] = useState<FavLesson[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const init = async () => {
      const { data: s } = await supabase.auth.getSession();
      if (!s.session) { navigate({ to: "/auth", search: { mode: "login" } as never }); return; }
      const { data } = await supabase
        .from("lesson_favorites")
        .select("lesson:lessons(id, title, module_id, modules(title))")
        .eq("user_id", s.session.user.id)
        .order("created_at", { ascending: false });
      setItems(((data ?? []) as { lesson: { id: string; title: string; module_id: string | null; modules: { title: string } | null } | null }[])
        .filter((r) => r.lesson)
        .map((r) => ({ id: r.lesson!.id, title: r.lesson!.title, module_id: r.lesson!.module_id, module_title: r.lesson!.modules?.title ?? null })));
      setLoading(false);
    };
    init();
  }, [navigate]);

  if (loading) return <div className="flex min-h-screen items-center justify-center text-muted-foreground">Carregando...</div>;

  return (
    <div className="min-h-screen">
      <SiteHeader />
      <main className="container mx-auto px-4 py-8">
        <h1 className="mb-6 text-3xl font-bold tracking-tight md:text-4xl" style={{ fontFamily: "Space Grotesk, sans-serif" }}>
          <Heart className="mr-2 inline h-7 w-7 fill-primary text-primary" /> Meus <span className="text-gradient">Favoritos</span>
        </h1>
        {items.length === 0 ? (
          <Card className="bg-gradient-card p-10 text-center">
            <Heart className="mx-auto mb-3 h-10 w-10 text-primary" />
            <p className="text-muted-foreground">Você ainda não favoritou nenhuma aula.</p>
          </Card>
        ) : (
          <div className="grid gap-3">
            {items.map((l) => (
              <Link key={l.id} to="/modulos/$id" params={{ id: l.module_id ?? "" }} className="group">
                <Card className="flex items-center gap-4 border-border/60 bg-gradient-card p-4 transition-all hover:border-primary/60">
                  <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-gradient-primary shadow-glow">
                    <PlayCircle className="h-5 w-5 text-primary-foreground" />
                  </div>
                  <div className="flex-1 min-w-0">
                    <div className="font-semibold">{l.title}</div>
                    {l.module_title && <div className="truncate text-sm text-muted-foreground">{l.module_title}</div>}
                  </div>
                </Card>
              </Link>
            ))}
          </div>
        )}
      </main>
    </div>
  );
}
