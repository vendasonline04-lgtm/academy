import { createFileRoute, useNavigate, Link } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Card } from "@/components/ui/card";
import { Sparkles, Loader2, Eye, EyeOff } from "lucide-react";
import { toast } from "sonner";
import { Check, X } from "lucide-react";

function getPasswordChecks(pwd: string) {
  return {
    length: pwd.length >= 6,
    letter: /[a-zA-Z]/.test(pwd),
    number: /\d/.test(pwd),
    symbol: /[^a-zA-Z0-9]/.test(pwd),
  };
}

type AuthSearch = { mode?: "login" | "signup" };

export const Route = createFileRoute("/auth")({
  validateSearch: (s: Record<string, unknown>): AuthSearch => ({
    mode: s.mode === "signup" ? "signup" : "login",
  }),
  head: () => ({ meta: [{ title: "Entrar — Área de Membros" }] }),
  component: AuthPage,
});

function AuthPage() {
  const { mode } = Route.useSearch();
  const navigate = useNavigate();
  const [isSignup, setIsSignup] = useState(mode === "signup");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [loading, setLoading] = useState(false);
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirm, setShowConfirm] = useState(false);
  const checks = getPasswordChecks(password);
  const score = Object.values(checks).filter(Boolean).length;
  const passwordValid = score === 4;

  useEffect(() => { setIsSignup(mode === "signup"); }, [mode]);

  useEffect(() => {
    supabase.auth.getSession().then(({ data }) => {
      if (data.session) navigate({ to: "/dashboard" });
    });
  }, [navigate]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isSignup && password !== confirmPassword) {
      toast.error("As senhas não coincidem");
      return;
    }
    if (isSignup && !passwordValid) {
      toast.error("A senha não atende aos requisitos.");
      return;
    }
    setLoading(true);
    try {
      if (isSignup) {
        const { error } = await supabase.auth.signUp({
          email, password,
          options: {
            emailRedirectTo: `${window.location.origin}/dashboard`,
          },
        });
        if (error) throw error;
        toast.success("Conta criada!");
        navigate({ to: "/dashboard" });
      } else {
        const { error } = await supabase.auth.signInWithPassword({ email, password });
        if (error) throw error;
        toast.success("Bem-vindo!");
        navigate({ to: "/dashboard" });
      }
    } catch (err) {
      toast.error(translateAuthError(err));
    } finally { setLoading(false); }
  };

  function translateAuthError(err: unknown): string {
    const msg = err instanceof Error ? err.message : String(err ?? "");
    const m = msg.toLowerCase();
    if (m.includes("weak") || m.includes("easy to guess") || m.includes("pwned")) {
      return "Esta senha é fraca ou foi encontrada em vazamentos. Escolha outra mais forte.";
    }
    if (m.includes("password should be at least")) return "A senha deve ter pelo menos 6 caracteres.";
    if (m.includes("invalid login credentials")) return "Email ou senha inválidos.";
    if (m.includes("email not confirmed")) return "Confirme seu email antes de entrar.";
    if (m.includes("user already registered") || m.includes("already been registered")) return "Este email já está cadastrado.";
    if (m.includes("invalid email")) return "Email inválido.";
    if (m.includes("rate limit") || m.includes("too many")) return "Muitas tentativas. Aguarde um momento e tente novamente.";
    if (m.includes("network")) return "Erro de conexão. Verifique sua internet.";
    return "Ocorreu um erro. Tente novamente.";
  }

  return (
    <div className="flex min-h-screen items-center justify-center px-4 py-12">
      <div className="absolute inset-0 -z-10">
        <div className="absolute right-1/4 top-10 h-[400px] w-[400px] rounded-full bg-primary/10 blur-3xl" />
        <div className="absolute bottom-10 left-1/4 h-[400px] w-[400px] rounded-full bg-accent/30 blur-3xl" />
      </div>

      <Card className="w-full max-w-md border-border/60 bg-card/95 p-8 shadow-glow backdrop-blur">
        <Link to="/" className="mb-6 flex items-center justify-center gap-2">
          <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-gradient-primary shadow-glow">
            <Sparkles className="h-5 w-5 text-primary-foreground" />
          </div>
          <span className="text-xl font-bold tracking-tight" style={{ fontFamily: "Space Grotesk, sans-serif" }}>
            Área<span className="text-gradient">Membros</span>
          </span>
        </Link>

        <h1 className="mb-1 text-center text-2xl font-bold">{isSignup ? "Criar conta" : "Entrar"}</h1>
        <p className="mb-6 text-center text-sm text-muted-foreground">
          {isSignup ? "Comece sua jornada" : "Acesse sua área de membros"}
        </p>

        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <Label htmlFor="email">Email</Label>
            <Input id="email" type="email" value={email} onChange={(e) => setEmail(e.target.value)} required />
          </div>
          <div>
            <Label htmlFor="password">{isSignup ? "Criar Senha" : "Senha"}</Label>
            <div className="relative">
              <Input id="password" type={showPassword ? "text" : "password"} value={password} onChange={(e) => setPassword(e.target.value)} minLength={6} required className="pr-10" />
              <button type="button" onClick={() => setShowPassword((v) => !v)} aria-label={showPassword ? "Ocultar senha" : "Mostrar senha"} className="absolute inset-y-0 right-0 flex items-center px-3 text-muted-foreground hover:text-foreground">
                {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
              </button>
            </div>
            {isSignup && (
              <div className="mt-2 space-y-2">
                <div className="h-1.5 w-full overflow-hidden rounded-full bg-muted">
                  <div
                    className={`h-full transition-all duration-300 ${
                      score <= 1 ? "bg-destructive" : score === 2 ? "bg-orange-500" : score === 3 ? "bg-yellow-500" : "bg-green-500"
                    }`}
                    style={{ width: `${(score / 4) * 100}%` }}
                  />
                </div>
                <ul className="space-y-1 text-xs">
                  {[
                    { ok: checks.length, label: "Mínimo de 6 caracteres" },
                    { ok: checks.letter, label: "Pelo menos uma letra" },
                    { ok: checks.number, label: "Pelo menos um número" },
                    { ok: checks.symbol, label: "Pelo menos um símbolo (!@#$...)" },
                  ].map((r) => (
                    <li key={r.label} className={`flex items-center gap-2 ${r.ok ? "text-green-600 dark:text-green-500" : "text-muted-foreground"}`}>
                      {r.ok ? <Check className="h-3.5 w-3.5" /> : <X className="h-3.5 w-3.5" />}
                      {r.label}
                    </li>
                  ))}
                </ul>
              </div>
            )}
          </div>
          {isSignup && (
            <div>
              <Label htmlFor="confirmPassword">Confirme sua senha</Label>
              <div className="relative">
                <Input id="confirmPassword" type={showConfirm ? "text" : "password"} value={confirmPassword} onChange={(e) => setConfirmPassword(e.target.value)} minLength={6} required className="pr-10" />
                <button type="button" onClick={() => setShowConfirm((v) => !v)} aria-label={showConfirm ? "Ocultar senha" : "Mostrar senha"} className="absolute inset-y-0 right-0 flex items-center px-3 text-muted-foreground hover:text-foreground">
                  {showConfirm ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                </button>
              </div>
            </div>
          )}

          <Button type="submit" disabled={loading} className="w-full bg-gradient-primary text-primary-foreground shadow-glow hover:opacity-90">
            {loading && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
            {isSignup ? "Criar conta" : "Entrar"}
          </Button>
        </form>

        <p className="mt-6 text-center text-sm text-muted-foreground">
          {isSignup ? "Já tem conta?" : "Não tem conta?"}{" "}
          <button type="button" onClick={() => navigate({ to: "/auth", search: { mode: isSignup ? "login" : "signup" } })} className="font-semibold text-primary hover:underline">
            {isSignup ? "Entrar" : "Criar conta"}
          </button>
        </p>
        <p className="mt-3 text-center text-sm">
          <a href="mailto:contato@areamembros.com" className="font-semibold text-primary hover:underline">
            Precisa de Ajuda?
          </a>
        </p>
      </Card>
    </div>
  );
}