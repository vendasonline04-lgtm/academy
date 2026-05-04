import { useEffect, useRef, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import type { Tier } from "@/lib/tier";

type TierState = { tier: Tier; userId: string | null };
const tierCache = new Map<string, TierState>();
const tierPending = new Map<string, Promise<TierState>>();

function withTimeout<T>(promise: PromiseLike<T>, ms = 3500): Promise<T | null> {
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

export function useUserTier() {
  const [tier, setTier] = useState<Tier>("free");
  const [userId, setUserId] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const lastLoadedUserId = useRef<string | null | undefined>(undefined);

  useEffect(() => {
    let mounted = true;
    const load = async (uid: string | null) => {
      if (lastLoadedUserId.current === uid) return;
      lastLoadedUserId.current = uid;
      if (!uid) { if (mounted) { setTier("free"); setUserId(null); setLoading(false); } return; }
      let cached = tierCache.get(uid);
      if (!cached) {
        const pending = tierPending.get(uid) ?? withTimeout(
          supabase.from("user_subscriptions").select("tier,status,expires_at").eq("user_id", uid).maybeSingle(),
        ).then((result) => {
          const data = result?.data;
          const state: TierState = {
            userId: uid,
            tier: data && data.status === "active" && (!data.expires_at || new Date(data.expires_at) > new Date())
              ? data.tier as Tier
              : "free",
          };
          tierCache.set(uid, state);
          tierPending.delete(uid);
          return state;
        });
        tierPending.set(uid, pending);
        cached = await pending;
      }
      if (!mounted) return;
      setUserId(cached.userId);
      setTier(cached.tier);
      setLoading(false);
    };
    withTimeout(supabase.auth.getSession()).then((result) => load(result?.data.session?.user.id ?? null));
    const { data: sub } = supabase.auth.onAuthStateChange((_e, s) => load(s?.user.id ?? null));
    return () => { mounted = false; sub.subscription.unsubscribe(); };
  }, []);

  return { tier, userId, loading };
}
