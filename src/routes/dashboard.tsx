import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import type { User } from "@supabase/supabase-js";
import { SiteHeader } from "@/components/SiteHeader";
import { CourseCard, CourseCarousel } from "@/components/CourseCard";
import { useUserTier } from "@/hooks/useUserTier";
import { tierAllows, type Tier } from "@/lib/tier";
import { Card } from "@/components/ui/card";
import { BookOpen } from "lucide-react";

function withTimeout<T>(promise: PromiseLike<T>, ms = 5000): Promise<T | null> {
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

type Category = {
  id: string;
  title: string;
  slug: string;
  description: string | null;
  cover_url: string | null;
  access_tier: Tier;
  modules: {
    id: string;
    title: string;
    cover_url: string | null;
    access_tier: Tier;
    lessons_count: number;
  }[];
};

export const Route = createFileRoute("/dashboard")({
  head: () => ({ meta: [{ title: "Início — Área de Membros" }] }),
  component: Dashboard,
});

function Dashboard() {
  const navigate = useNavigate();
  const { tier } = useUserTier();
  const [user, setUser] = useState<User | null>(null);
  const [categories, setCategories] = useState<Category[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const init = async () => {
      setLoading(true);
      const sessionResult = await withTimeout(supabase.auth.getSession(), 3500);
      if (!sessionResult?.data.session) {
        setLoading(false);
        navigate({ to: "/auth", search: { mode: "login" } as never });
        return;
      }
      setUser(sessionResult.data.session.user);

      const [catsResult, modulesResult, lessonsResult] = await Promise.all([
        withTimeout(
          supabase
            .from("categories")
            .select("id, title, slug, description, cover_url, access_tier, sort_order")
            .order("sort_order"),
        ),
        withTimeout(
          supabase
            .from("modules")
            .select("id, category_id, title, cover_url, access_tier, sort_order")
            .order("sort_order"),
        ),
        withTimeout(supabase.from("lessons").select("module_id").eq("published", true)),
      ]);

      const lessonCounts = new Map<string, number>();
      (lessonsResult?.data ?? []).forEach((lesson) => {
        if (lesson.module_id) lessonCounts.set(lesson.module_id, (lessonCounts.get(lesson.module_id) ?? 0) + 1);
      });
      const modulesByCategory = new Map<string, Category["modules"]>();
      (modulesResult?.data ?? []).forEach((m) => {
        const list = modulesByCategory.get(m.category_id) ?? [];
        list.push({
          id: m.id,
          title: m.title,
          cover_url: m.cover_url,
          access_tier: m.access_tier as Tier,
          lessons_count: lessonCounts.get(m.id) ?? 0,
        });
        modulesByCategory.set(m.category_id, list);
      });

      const formatted: Category[] = (catsResult?.data ?? []).map((c) => ({
        id: c.id,
        title: c.title,
        slug: c.slug,
        description: c.description,
        cover_url: c.cover_url,
        access_tier: c.access_tier as Tier,
        modules: modulesByCategory.get(c.id) ?? [],
      }));
      setCategories(formatted);
      setLoading(false);
    };
    init();
    const { data: sub } = supabase.auth.onAuthStateChange((_e, s) => {
      if (!s) navigate({ to: "/auth", search: { mode: "login" } as never });
    });
    return () => sub.subscription.unsubscribe();
  }, [navigate]);

  if (loading)
    return (
      <div className="flex min-h-screen items-center justify-center text-muted-foreground">
        Carregando...
      </div>
    );

  const name =
    (user?.user_metadata?.full_name as string | undefined) || user?.email?.split("@")[0] || "aluno";
  const visibleCategories = categories.filter(
    (c) => c.modules.length > 0 || tierAllows(tier, c.access_tier),
  );

  return (
    <div className="min-h-screen">
      <SiteHeader />
      <main className="container mx-auto px-4 py-8">
        <div className="mb-8">
          <h1
            className="text-3xl font-bold tracking-tight md:text-4xl"
            style={{ fontFamily: "Space Grotesk, sans-serif" }}
          >
            Olá, <span className="text-gradient">{name}</span> 👋
          </h1>
          <p className="mt-2 text-muted-foreground">Escolha um curso para começar a estudar.</p>
        </div>

        {visibleCategories.length === 0 ? (
          <Card className="bg-gradient-card p-10 text-center">
            <BookOpen className="mx-auto mb-3 h-10 w-10 text-primary" />
            <h3 className="text-lg font-bold">Nenhum curso disponível ainda</h3>
            <p className="mt-1 text-sm text-muted-foreground">
              Aguarde — em breve novas aulas serão publicadas.
            </p>
          </Card>
        ) : (
          visibleCategories.map((c) => (
            <CourseCarousel key={c.id} title={c.title}>
              {c.modules.length === 0 ? (
                <p className="px-2 py-8 text-sm text-muted-foreground">
                  Nenhum módulo neste tema ainda.
                </p>
              ) : (
                c.modules.map((m) => {
                  const locked = !tierAllows(tier, m.access_tier);
                  return (
                    <CourseCard
                      key={m.id}
                      to="/modulos/$id"
                      params={{ id: m.id }}
                      title={m.title}
                      subtitle={`${m.lessons_count} aula${m.lessons_count === 1 ? "" : "s"}`}
                      cover_url={m.cover_url || c.cover_url}
                      tier={m.access_tier}
                      locked={locked}
                    />
                  );
                })
              )}
            </CourseCarousel>
          ))
        )}
      </main>
    </div>
  );
}
