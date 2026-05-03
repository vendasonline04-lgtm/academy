export type Tier = "free" | "basic" | "premium";

const RANK: Record<Tier, number> = { free: 0, basic: 1, premium: 2 };

export function tierAllows(userTier: Tier, requiredTier: Tier): boolean {
  return RANK[userTier] >= RANK[requiredTier];
}

export function tierLabel(t: Tier): string {
  return t === "premium" ? "Premium" : t === "basic" ? "Básico" : "Free";
}
