import { createFileRoute, Link } from "@tanstack/react-router";
import { Button } from "@/components/ui/button";
import { ArrowRight, PlayCircle, Lock, Sparkles } from "lucide-react";
import { SiteHeader } from "@/components/SiteHeader";
import valentina from "@/assets/valentina.png";

export const Route = createFileRoute("/")({
  head: () => ({
    meta: [
      { title: "Área de Membros — Aulas em Vídeo" },
      { name: "description", content: "Acesse aulas em vídeo organizadas por temas. Plataforma exclusiva de membros." },
    ],
  }),
  component: LandingPage,
});

function LandingPage() {
  return (
    <div className="flex min-h-screen flex-col">
      <SiteHeader />
      <section className="relative flex-1 overflow-hidden">
        <div className="absolute inset-0 -z-10">
          <div className="absolute right-0 top-0 h-[600px] w-[600px] rounded-full bg-primary/15 blur-3xl" />
          <div className="absolute left-1/4 top-1/3 h-[400px] w-[400px] rounded-full bg-accent/40 blur-3xl" />
        </div>

        <div className="container mx-auto px-4 py-16 md:py-24">
          <div className="mx-auto max-w-3xl text-center animate-fade-up">
            <span className="inline-flex items-center gap-2 rounded-full border border-primary/30 bg-primary/5 px-4 py-2 text-xs font-semibold uppercase tracking-widest text-primary backdrop-blur">
              <Lock className="h-4 w-4" /> Acesso Exclusivo
            </span>
            <h1
              className="mt-5 text-5xl font-extrabold leading-[0.95] tracking-tight sm:text-6xl lg:text-7xl"
              style={{ fontFamily: "Space Grotesk, sans-serif" }}
            >
              Sua <span className="text-gradient">área de membros</span><br />
              em um só lugar
            </h1>
            <p className="mt-6 text-base text-muted-foreground sm:text-lg">
              Aulas em vídeo organizadas por temas, com player profissional e acesso seguro.
            </p>
            <div className="mt-8 flex flex-col items-center justify-center gap-3 sm:flex-row">
              <Button asChild size="lg" className="bg-gradient-primary text-primary-foreground shadow-glow hover:opacity-90">
                <Link to="/auth" search={{ mode: "signup" } as never}>
                  Acessar agora <ArrowRight className="ml-2 h-5 w-5" />
                </Link>
              </Button>
              <Button asChild size="lg" variant="outline">
                <Link to="/auth" search={{ mode: "login" } as never}>Já sou aluno</Link>
              </Button>
            </div>
          </div>

          <div className="mx-auto mt-16 grid max-w-5xl gap-4 md:grid-cols-3">
            {[
              { icon: PlayCircle, title: "Aulas em vídeo", desc: "Player profissional Pandavideo, sem anúncios." },
              { icon: Sparkles, title: "Por temas", desc: "Conteúdo organizado em trilhas claras e objetivas." },
              { icon: Lock, title: "Acesso seguro", desc: "Login protegido. Apenas membros aprovados." },
            ].map(({ icon: Icon, title, desc }) => (
              <div key={title} className="rounded-2xl border border-border/60 bg-gradient-card p-6 shadow-soft">
                <div className="mb-3 flex h-10 w-10 items-center justify-center rounded-lg bg-gradient-primary shadow-glow">
                  <Icon className="h-5 w-5 text-primary-foreground" />
                </div>
                <h3 className="mb-1 font-bold">{title}</h3>
                <p className="text-sm text-muted-foreground">{desc}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      <footer className="border-t border-border/60 py-6 text-center text-sm text-muted-foreground">
        © {new Date().getFullYear()} Área de Membros
      </footer>
      <img src={valentina} alt="" className="hidden" />
    </div>
  );
}
