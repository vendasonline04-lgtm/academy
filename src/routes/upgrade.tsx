import { createFileRoute, Link } from "@tanstack/react-router";
import { SiteHeader } from "@/components/SiteHeader";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Check, Sparkles, ArrowLeft } from "lucide-react";

export const Route = createFileRoute("/upgrade")({
  head: () => ({ meta: [{ title: "Planos — Área de Membros" }] }),
  component: UpgradePage,
});

function UpgradePage() {
  return (
    <div className="min-h-screen">
      <SiteHeader />
      <main className="container mx-auto px-4 py-10">
        <Button asChild variant="ghost" size="sm" className="mb-4"><Link to="/dashboard"><ArrowLeft className="mr-2 h-4 w-4" />Voltar</Link></Button>
        <div className="mx-auto max-w-3xl text-center">
          <h1 className="text-4xl font-bold tracking-tight md:text-5xl" style={{ fontFamily: "Space Grotesk, sans-serif" }}>
            Escolha seu <span className="text-gradient">plano</span>
          </h1>
          <p className="mt-3 text-muted-foreground">Acesse mais conteúdo e acelere seu aprendizado.</p>
        </div>

        <div className="mx-auto mt-10 grid max-w-4xl gap-6 md:grid-cols-2">
          <Card className="border-border/60 bg-gradient-card p-8">
            <h2 className="text-2xl font-bold">Básico</h2>
            <p className="mt-1 text-muted-foreground">Conteúdo essencial para começar</p>
            <div className="mt-4 text-3xl font-bold">R$ 29<span className="text-base font-normal text-muted-foreground">/mês</span></div>
            <ul className="mt-6 space-y-2 text-sm">
              <li className="flex gap-2"><Check className="h-5 w-5 shrink-0 text-primary" /> Acesso a todos os cursos básicos</li>
              <li className="flex gap-2"><Check className="h-5 w-5 shrink-0 text-primary" /> Favoritos e histórico</li>
              <li className="flex gap-2"><Check className="h-5 w-5 shrink-0 text-primary" /> Suporte por e-mail</li>
            </ul>
            <Button className="mt-6 w-full" variant="outline" disabled>
              Em breve
            </Button>
          </Card>

          <Card className="relative border-primary bg-gradient-card p-8 shadow-glow">
            <div className="absolute -top-3 left-1/2 -translate-x-1/2">
              <span className="rounded-full bg-gradient-primary px-3 py-1 text-xs font-bold text-primary-foreground">MAIS POPULAR</span>
            </div>
            <h2 className="flex items-center gap-2 text-2xl font-bold">
              <Sparkles className="h-6 w-6 text-primary" /> Premium
            </h2>
            <p className="mt-1 text-muted-foreground">Acesso completo, sem limites</p>
            <div className="mt-4 text-3xl font-bold">R$ 79<span className="text-base font-normal text-muted-foreground">/mês</span></div>
            <ul className="mt-6 space-y-2 text-sm">
              <li className="flex gap-2"><Check className="h-5 w-5 shrink-0 text-primary" /> Tudo do plano Básico</li>
              <li className="flex gap-2"><Check className="h-5 w-5 shrink-0 text-primary" /> Acesso a todos os cursos Premium</li>
              <li className="flex gap-2"><Check className="h-5 w-5 shrink-0 text-primary" /> Conteúdos exclusivos</li>
              <li className="flex gap-2"><Check className="h-5 w-5 shrink-0 text-primary" /> Suporte prioritário (WhatsApp)</li>
            </ul>
            <Button className="mt-6 w-full bg-gradient-primary text-primary-foreground" disabled>
              Em breve
            </Button>
          </Card>
        </div>

        <p className="mx-auto mt-8 max-w-xl text-center text-sm text-muted-foreground">
          O checkout via Cakto será ativado em breve. Por enquanto, o admin pode liberar planos manualmente para testes.
        </p>
      </main>
    </div>
  );
}
