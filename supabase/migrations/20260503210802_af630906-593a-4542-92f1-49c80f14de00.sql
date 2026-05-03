
-- 1. Tier enum
CREATE TYPE public.access_tier AS ENUM ('free', 'basic', 'premium');

-- 2. Modules table
CREATE TABLE public.modules (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  category_id uuid NOT NULL REFERENCES public.categories(id) ON DELETE CASCADE,
  title text NOT NULL,
  description text,
  cover_url text,
  sort_order integer NOT NULL DEFAULT 0,
  access_tier public.access_tier NOT NULL DEFAULT 'free',
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

-- 3. Add access_tier to categories and lessons; module_id to lessons
ALTER TABLE public.categories ADD COLUMN access_tier public.access_tier NOT NULL DEFAULT 'free';
ALTER TABLE public.lessons ADD COLUMN access_tier public.access_tier NOT NULL DEFAULT 'free';
ALTER TABLE public.lessons ADD COLUMN module_id uuid REFERENCES public.modules(id) ON DELETE SET NULL;

-- 4. user_subscriptions
CREATE TABLE public.user_subscriptions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL UNIQUE,
  tier public.access_tier NOT NULL DEFAULT 'free',
  status text NOT NULL DEFAULT 'active', -- active | expired | canceled
  started_at timestamptz NOT NULL DEFAULT now(),
  expires_at timestamptz,
  payment_provider text,
  external_id text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

-- 5. Tier helper
CREATE OR REPLACE FUNCTION public.get_user_tier(_user_id uuid)
RETURNS public.access_tier
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT COALESCE(
    (SELECT tier FROM public.user_subscriptions
     WHERE user_id = _user_id
       AND status = 'active'
       AND (expires_at IS NULL OR expires_at > now())
     LIMIT 1),
    'free'::public.access_tier
  );
$$;

CREATE OR REPLACE FUNCTION public.tier_allows(_user_id uuid, _required public.access_tier)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT CASE
    WHEN _required = 'free' THEN true
    WHEN _required = 'basic' THEN public.get_user_tier(_user_id) IN ('basic','premium')
    WHEN _required = 'premium' THEN public.get_user_tier(_user_id) = 'premium'
  END;
$$;

-- 6. Progress + favorites
CREATE TABLE public.lesson_progress (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL,
  lesson_id uuid NOT NULL REFERENCES public.lessons(id) ON DELETE CASCADE,
  completed_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (user_id, lesson_id)
);

CREATE TABLE public.lesson_favorites (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL,
  lesson_id uuid NOT NULL REFERENCES public.lessons(id) ON DELETE CASCADE,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (user_id, lesson_id)
);

-- 7. RLS
ALTER TABLE public.modules ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.user_subscriptions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.lesson_progress ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.lesson_favorites ENABLE ROW LEVEL SECURITY;

-- Modules
CREATE POLICY "Modules viewable by authenticated"
ON public.modules FOR SELECT TO authenticated
USING (public.tier_allows(auth.uid(), access_tier) OR public.has_role(auth.uid(),'admin'));

CREATE POLICY "Admins manage modules"
ON public.modules FOR ALL TO authenticated
USING (public.has_role(auth.uid(),'admin'))
WITH CHECK (public.has_role(auth.uid(),'admin'));

-- Lessons: tighten existing policy to consider tier
DROP POLICY IF EXISTS "Lessons viewable by authenticated" ON public.lessons;
CREATE POLICY "Lessons viewable by authenticated"
ON public.lessons FOR SELECT TO authenticated
USING (
  (published AND public.tier_allows(auth.uid(), access_tier))
  OR public.has_role(auth.uid(),'admin')
);

-- user_subscriptions
CREATE POLICY "Users see own subscription"
ON public.user_subscriptions FOR SELECT TO authenticated
USING (auth.uid() = user_id OR public.has_role(auth.uid(),'admin'));

CREATE POLICY "Admins manage subscriptions"
ON public.user_subscriptions FOR ALL TO authenticated
USING (public.has_role(auth.uid(),'admin'))
WITH CHECK (public.has_role(auth.uid(),'admin'));

-- lesson_progress
CREATE POLICY "Users manage own progress"
ON public.lesson_progress FOR ALL TO authenticated
USING (auth.uid() = user_id)
WITH CHECK (auth.uid() = user_id);

-- lesson_favorites
CREATE POLICY "Users manage own favorites"
ON public.lesson_favorites FOR ALL TO authenticated
USING (auth.uid() = user_id)
WITH CHECK (auth.uid() = user_id);

-- 8. updated_at triggers
CREATE TRIGGER update_modules_updated_at
BEFORE UPDATE ON public.modules
FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

CREATE TRIGGER update_user_subscriptions_updated_at
BEFORE UPDATE ON public.user_subscriptions
FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

-- 9. Indexes
CREATE INDEX idx_modules_category ON public.modules(category_id, sort_order);
CREATE INDEX idx_lessons_module ON public.lessons(module_id, sort_order);
CREATE INDEX idx_progress_user ON public.lesson_progress(user_id);
CREATE INDEX idx_favorites_user ON public.lesson_favorites(user_id);
