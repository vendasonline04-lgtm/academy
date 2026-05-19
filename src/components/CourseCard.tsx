import { Link } from "@tanstack/react-router";
import { Lock, PlayCircle, ArrowRight } from "lucide-react";
import { Badge } from "@/components/ui/badge";

type Tier = "free" | "basic" | "premium";

interface CourseCardProps {
  to: string;
  params?: Record<string, string>;
  title: string;
  subtitle?: string | null;
  cover_url?: string | null;
  tier?: Tier;
  locked?: boolean;
  lockedMessage?: string;
  badge?: string;
}

export function CourseCard({
  to,
  params,
  title,
  subtitle,
  cover_url,
  tier = "free",
  locked = false,
  lockedMessage = "Faça upgrade",
  badge,
}: CourseCardProps) {
  const content = (
    <div className="group relative w-[170px] shrink-0 overflow-hidden rounded-2xl border border-border/60 bg-gradient-card transition-all hover:-translate-y-1 hover:shadow-glow sm:w-[210px]">
      <div className="relative aspect-[9/16] w-full overflow-hidden bg-gradient-primary">
        {cover_url ? (
          <img
            src={cover_url}
            alt={title}
            className="h-full w-full object-cover transition-transform duration-500 group-hover:scale-105"
            loading="lazy"
          />
        ) : (
          <div className="flex h-full items-center justify-center">
            <PlayCircle className="h-14 w-14 text-primary-foreground/80" />
          </div>
        )}
        <div className="absolute inset-0 bg-gradient-to-t from-background/95 via-background/30 to-transparent" />

        {tier !== "free" && (
          <Badge
            className={`absolute left-3 top-3 ${tier === "premium" ? "bg-gradient-primary text-primary-foreground" : "bg-secondary"}`}
          >
            {tier === "premium" ? "✨ Premium" : "Básico"}
          </Badge>
        )}
        {badge && (
          <Badge className="absolute right-3 top-3 bg-background/90 text-foreground backdrop-blur">
            {badge}
          </Badge>
        )}

        {locked && (
          <div className="absolute inset-0 flex flex-col items-center justify-center bg-background/70 backdrop-blur-sm px-3 text-center">
            <div className="flex h-12 w-12 items-center justify-center rounded-full bg-gradient-primary shadow-glow">
              <Lock className="h-6 w-6 text-primary-foreground" />
            </div>
            <p className="mt-2 text-xs font-semibold leading-tight">{lockedMessage}</p>
          </div>
        )}

        <div className="absolute inset-x-0 bottom-0 p-4">
          <h3 className="line-clamp-2 text-base font-bold leading-tight">{title}</h3>
          {subtitle && (
            <p className="mt-1 line-clamp-1 text-xs text-muted-foreground">{subtitle}</p>
          )}
        </div>
      </div>
    </div>
  );

  if (locked) return content;
  return (
    <Link to={to} params={params as never} className="block">
      {content}
    </Link>
  );
}

export function CourseCarousel({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section className="mb-10">
      <h2
        className="mb-4 text-2xl font-bold tracking-tight"
        style={{ fontFamily: "Space Grotesk, sans-serif" }}
      >
        {title}
      </h2>
      <div className="-mx-4 overflow-x-auto px-4 pb-4 [scrollbar-width:thin]">
        <div className="flex gap-4">{children}</div>
      </div>
    </section>
  );
}
