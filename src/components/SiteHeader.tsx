import { Link, useNavigate, useRouterState } from "@tanstack/react-router";
import { Button } from "@/components/ui/button";
import { Sparkles, LogOut, Shield, Home, Heart, History, LifeBuoy } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { Badge } from "@/components/ui/badge";

type HeaderState = { isAdmin: boolean; tier: "free" | "basic" | "premium" };
const headerCache = new Map<string, HeaderState>();
const headerPending = new Map<string, Promise<HeaderState>>();

export function SiteHeader() {
  const navigate = useNavigate();
  const pathname = useRouterState({ select: (s) => s.location.pathname });
  const [isAuthed, setIsAuthed] = useState(false);
  const [isAdmin, setIsAdmin] = useState(false);
  const [tier, setTier] = useState<"free" | "basic" | "premium">("free");
  const lastCheckedUserId = useRef<string | null | undefined>(undefined);

  useEffect(() => {
    const check = async (uid?: string) => {
      if (lastCheckedUserId.current === uid) return;
      lastCheckedUserId.current = uid;
      if (!uid) { setIsAdmin(false); setTier("free"); return; }
      let cached = headerCache.get(uid);
      if (!cached) {
        const pending = headerPending.get(uid) ?? Promise.all([
          supabase.from("user_roles").select("role").eq("user_id", uid).eq("role", "admin").maybeSingle(),
          supabase.from("user_subscriptions").select("tier,status,expires_at").eq("user_id", uid).maybeSingle(),
        ]).then(([{ data: r }, { data: sub }]) => {
          const state: HeaderState = {
            isAdmin: !!r,
            tier: sub && sub.status === "active" && (!sub.expires_at || new Date(sub.expires_at) > new Date())
              ? sub.tier as "basic" | "premium"
              : "free",
          };
          headerCache.set(uid, state);
          headerPending.delete(uid);
          return state;
        });
        headerPending.set(uid, pending);
        cached = await pending;
      }
      setIsAdmin(cached.isAdmin);
      setTier(cached.tier);
    };
    supabase.auth.getSession().then(({ data }) => {
      setIsAuthed(!!data.session);
      check(data.session?.user.id);
    });
    const { data: sub } = supabase.auth.onAuthStateChange((_e, s) => {
      setIsAuthed(!!s);
      check(s?.user.id);
    });
    return () => sub.subscription.unsubscribe();
  }, []);

  const handleLogout = async () => {
    await supabase.auth.signOut();
    navigate({ to: "/" });
  };

  const navItems = [
    { to: "/dashboard", label: "Início", icon: Home },
    { to: "/favoritos", label: "Favoritos", icon: Heart },
    { to: "/historico", label: "Histórico", icon: History },
    { to: "/suporte", label: "Suporte", icon: LifeBuoy },
  ] as const;

  return (
    <header className="sticky top-0 z-40 w-full border-b border-border/60 bg-background/80 backdrop-blur-md">
      <div className="container mx-auto flex h-16 items-center justify-between gap-4 px-4">
        <Link to={isAuthed ? "/dashboard" : "/"} className="flex items-center gap-2 shrink-0">
          <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-gradient-primary shadow-glow">
            <Sparkles className="h-5 w-5 text-primary-foreground" />
          </div>
          <span className="hidden text-lg font-bold tracking-tight sm:inline" style={{ fontFamily: "Space Grotesk, sans-serif" }}>
            Área<span className="text-gradient">Membros</span>
          </span>
        </Link>

        {isAuthed && (
          <nav className="hidden items-center gap-1 md:flex">
            {navItems.map((item) => {
              const active = pathname === item.to || (item.to === "/dashboard" && pathname.startsWith("/temas"));
              const Icon = item.icon;
              return (
                <Link key={item.to} to={item.to} className={`flex items-center gap-2 rounded-lg px-3 py-2 text-sm font-medium transition-colors ${active ? "text-primary" : "text-muted-foreground hover:text-foreground"}`}>
                  <Icon className="h-4 w-4" />
                  {item.label}
                </Link>
              );
            })}
          </nav>
        )}

        <div className="flex items-center gap-2">
          {isAuthed ? (
            <>
              {tier !== "free" && (
                <Badge className={tier === "premium" ? "bg-gradient-primary text-primary-foreground" : "bg-secondary"}>
                  {tier === "premium" ? "✨ Premium" : "Básico"}
                </Badge>
              )}
              {tier === "free" && (
                <Button size="sm" onClick={() => navigate({ to: "/upgrade" })} className="bg-gradient-primary text-primary-foreground hidden sm:inline-flex">
                  Fazer Upgrade
                </Button>
              )}
              {isAdmin && (
                <Button variant="ghost" size="sm" onClick={() => navigate({ to: "/admin" })}>
                  <Shield className="h-4 w-4 sm:mr-2" /> <span className="hidden sm:inline">Admin</span>
                </Button>
              )}
              <Button variant="ghost" size="sm" onClick={handleLogout}>
                <LogOut className="h-4 w-4 sm:mr-2" /> <span className="hidden sm:inline">Sair</span>
              </Button>
            </>
          ) : (
            <Button onClick={() => navigate({ to: "/auth", search: { mode: "login" } as never })}>Entrar</Button>
          )}
        </div>
      </div>

      {/* Mobile nav */}
      {isAuthed && (
        <nav className="flex items-center justify-around border-t border-border/60 bg-background/80 px-2 py-1 md:hidden">
          {navItems.map((item) => {
            const active = pathname === item.to || (item.to === "/dashboard" && pathname.startsWith("/temas"));
            const Icon = item.icon;
            return (
              <Link key={item.to} to={item.to} className={`flex flex-1 flex-col items-center gap-0.5 rounded-md px-2 py-1.5 text-[11px] font-medium transition-colors ${active ? "text-primary" : "text-muted-foreground"}`}>
                <Icon className="h-4 w-4" />
                {item.label}
              </Link>
            );
          })}
        </nav>
      )}
    </header>
  );
}
