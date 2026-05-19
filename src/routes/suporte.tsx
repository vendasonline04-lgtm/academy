import { createFileRoute } from "@tanstack/react-router";
import { SiteHeader } from "@/components/SiteHeader";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { LifeBuoy, Mail } from "lucide-react";

export const Route = createFileRoute("/suporte")({
  head: () => ({ meta: [{ title: "Suporte — Área de Membros" }] }),
  component: SuportePage,
});

function SuportePage() {
  return (
    <div className="min-h-screen">
      <SiteHeader />
      <main className="container mx-auto px-4 py-8">
        <h1 className="mb-6 text-3xl font-bold tracking-tight md:text-4xl" style={{ fontFamily: "Space Grotesk, sans-serif" }}>
          <LifeBuoy className="mr-2 inline h-7 w-7 text-primary" /> <span className="text-gradient">Suporte</span>
        </h1>
        <p className="mb-8 max-w-xl text-muted-foreground">
          Precisa de ajuda? Envie um e-mail e responderemos em até 24h em dias úteis.
        </p>
        <div className="max-w-sm">
          <Card className="bg-gradient-card p-6">
            <Mail className="mb-3 h-8 w-8 text-primary" />
            <h2 className="text-lg font-bold">E-mail</h2>
            <p className="mt-1 text-sm text-muted-foreground">Envie sua dúvida e responderemos por e-mail.</p>
            <Button asChild className="mt-4 bg-gradient-primary text-primary-foreground">
              <a href="mailto:suporte@valentialearning.com.br">Enviar e-mail</a>
            </Button>
          </Card>
        </div>
      </main>
    </div>
  );
}
