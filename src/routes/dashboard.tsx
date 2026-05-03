import { createFileRoute, useNavigate, Link } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import type { User } from "@supabase/supabase-js";
import { Card } from "@/components/ui/card";
import { SiteHeader } from "@/components/SiteHeader";
import { BookOpen, ArrowRight, PlayCircle } from "lucide-react";

type Category = { id: string; title: string; slug: string; description: string | null; cover_url: string | null; lesson_count: number };

export const Route = createFileRoute("/dashboard")({
  head: () => ({ meta: [{ title: "Cursos — Área de Membros" }] }),
  component: Dashboard,
});

function Dashboard() {
  const navigate = useNavigate();
  const [user, setUser] = useState<User | null>(null);
  const [categories, setCategories] = useState<Category[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const init = async () => {
      const { data } = await supabase.auth.getSession();
      if (!data.session) { navigate({ to: "/auth", search: { mode: "login" } }); return; }
      setUser(data.session.user);
      const { data: cats } = await supabase
        .from("categories")
        .select("id, title, slug, description, cover_url, lessons(count)")
        .order("sort_order");
      setCategories(
        (cats ?? []).map((c: { id: string; title: string; slug: string; description: string | null; cover_url: string | null; lessons: { count: number }[] }) => ({
          id: c.id, title: c.title, slug: c.slug, description: c.description, cover_url: c.cover_url,
          lesson_count: c.lessons?.[0]?.count ?? 0,
        }))
      );
      setLoading(false);
    };
    init();
    const { data: sub } = supabase.auth.onAuthStateChange((_e, s) => {
      if (!s) navigate({ to: "/auth", search: { mode: "login" } });
    });
    return () => sub.subscription.unsubscribe();
  }, [navigate]);

  if (loading) return <div className="flex min-h-screen items-center justify-center text-muted-foreground">Carregando...</div>;

  const name = (user?.user_metadata?.full_name as string | undefined) || user?.email?.split("@")[0] || "aluno";

  return (
    <div className="min-h-screen">
      <SiteHeader />
      <main className="container mx-auto px-4 py-10">
        <div className="mb-10">
          <h1 className="text-4xl font-bold tracking-tight" style={{ fontFamily: "Space Grotesk, sans-serif" }}>
            Olá, <span className="text-gradient">{name}</span> 👋
          </h1>
          <p className="mt-2 text-muted-foreground">Escolha um tema para começar a estudar.</p>
        </div>

        {categories.length === 0 ? (
          <Card className="bg-gradient-card p-10 text-center">
            <BookOpen className="mx-auto mb-3 h-10 w-10 text-primary" />
            <h3 className="text-lg font-bold">Nenhum tema disponível ainda</h3>
            <p className="mt-1 text-sm text-muted-foreground">Aguarde — em breve novas aulas serão publicadas.</p>
          </Card>
        ) : (
          <div className="grid gap-5 md:grid-cols-2 lg:grid-cols-3">
            {categories.map((c) => (
              <Link key={c.id} to="/temas/$slug" params={{ slug: c.slug }} className="group">
                <Card className="overflow-hidden border-border/60 bg-gradient-card transition-all hover:-translate-y-1 hover:shadow-glow">
                  <div className="relative aspect-[16/9] w-full bg-gradient-primary">
                    {c.cover_url ? (
                      <img src={c.cover_url} alt={c.title} className="h-full w-full object-cover" />
                    ) : (
                      <div className="flex h-full items-center justify-center">
                        <PlayCircle className="h-14 w-14 text-primary-foreground/80" />
                      </div>
                    )}
                  </div>
                  <div className="p-5">
                    <div className="mb-1 text-xs font-semibold uppercase tracking-wider text-primary">{c.lesson_count} aula{c.lesson_count === 1 ? "" : "s"}</div>
                    <h3 className="text-lg font-bold">{c.title}</h3>
                    {c.description && <p className="mt-1 line-clamp-2 text-sm text-muted-foreground">{c.description}</p>}
                    <div className="mt-3 flex items-center gap-1 text-sm font-semibold text-primary">
                      Acessar <ArrowRight className="h-4 w-4 transition-transform group-hover:translate-x-1" />
                    </div>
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