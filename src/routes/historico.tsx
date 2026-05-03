import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { SiteHeader } from "@/components/SiteHeader";
import { Card } from "@/components/ui/card";
import { History, Check } from "lucide-react";

type HistItem = { id: string; title: string; module_id: string | null; module_title: string | null; completed_at: string };

export const Route = createFileRoute("/historico")({
  head: () => ({ meta: [{ title: "Histórico — Área de Membros" }] }),
  component: HistoricoPage,
});

function HistoricoPage() {
  const navigate = useNavigate();
  const [items, setItems] = useState<HistItem[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const init = async () => {
      const { data: s } = await supabase.auth.getSession();
      if (!s.session) { navigate({ to: "/auth", search: { mode: "login" } as never }); return; }
      const { data } = await supabase
        .from("lesson_progress")
        .select("completed_at, lesson:lessons(id, title, module_id, modules(title))")
        .eq("user_id", s.session.user.id)
        .order("completed_at", { ascending: false });
      setItems(((data ?? []) as { completed_at: string; lesson: { id: string; title: string; module_id: string | null; modules: { title: string } | null } | null }[])
        .filter((r) => r.lesson)
        .map((r) => ({ id: r.lesson!.id, title: r.lesson!.title, module_id: r.lesson!.module_id, module_title: r.lesson!.modules?.title ?? null, completed_at: r.completed_at })));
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
          <History className="mr-2 inline h-7 w-7 text-primary" /> Meu <span className="text-gradient">Histórico</span>
        </h1>
        {items.length === 0 ? (
          <Card className="bg-gradient-card p-10 text-center">
            <History className="mx-auto mb-3 h-10 w-10 text-primary" />
            <p className="text-muted-foreground">Você ainda não concluiu nenhuma aula.</p>
          </Card>
        ) : (
          <div className="grid gap-3">
            {items.map((l) => (
              <Link key={`${l.id}-${l.completed_at}`} to="/modulos/$id" params={{ id: l.module_id ?? "" }} className="group">
                <Card className="flex items-center gap-4 border-border/60 bg-gradient-card p-4 transition-all hover:border-primary/60">
                  <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-gradient-primary shadow-glow">
                    <Check className="h-5 w-5 text-primary-foreground" />
                  </div>
                  <div className="flex-1 min-w-0">
                    <div className="font-semibold">{l.title}</div>
                    {l.module_title && <div className="truncate text-sm text-muted-foreground">{l.module_title}</div>}
                  </div>
                  <div className="text-xs text-muted-foreground shrink-0">
                    {new Date(l.completed_at).toLocaleDateString("pt-BR")}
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
