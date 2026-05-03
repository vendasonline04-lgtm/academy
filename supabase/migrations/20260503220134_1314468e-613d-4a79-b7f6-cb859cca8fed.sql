
-- Storage bucket for lesson files
INSERT INTO storage.buckets (id, name, public) VALUES ('lesson-files', 'lesson-files', true)
ON CONFLICT (id) DO NOTHING;

CREATE POLICY "Lesson files public read"
  ON storage.objects FOR SELECT
  USING (bucket_id = 'lesson-files');

CREATE POLICY "Admins upload lesson files"
  ON storage.objects FOR INSERT TO authenticated
  WITH CHECK (bucket_id = 'lesson-files' AND has_role(auth.uid(), 'admin'));

CREATE POLICY "Admins update lesson files"
  ON storage.objects FOR UPDATE TO authenticated
  USING (bucket_id = 'lesson-files' AND has_role(auth.uid(), 'admin'));

CREATE POLICY "Admins delete lesson files"
  ON storage.objects FOR DELETE TO authenticated
  USING (bucket_id = 'lesson-files' AND has_role(auth.uid(), 'admin'));

-- Resources (files/links) attached to a lesson by admin
CREATE TABLE public.lesson_resources (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  lesson_id uuid NOT NULL,
  kind text NOT NULL CHECK (kind IN ('file','link')),
  title text NOT NULL,
  url text NOT NULL,
  sort_order int NOT NULL DEFAULT 0,
  created_at timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE public.lesson_resources ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Resources viewable by authenticated"
  ON public.lesson_resources FOR SELECT TO authenticated USING (true);
CREATE POLICY "Admins manage resources"
  ON public.lesson_resources FOR ALL TO authenticated
  USING (has_role(auth.uid(), 'admin')) WITH CHECK (has_role(auth.uid(), 'admin'));

-- Admin notes / announcements visible to students under the lesson
CREATE TABLE public.lesson_admin_notes (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  lesson_id uuid NOT NULL,
  body text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE public.lesson_admin_notes ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Admin notes viewable by authenticated"
  ON public.lesson_admin_notes FOR SELECT TO authenticated USING (true);
CREATE POLICY "Admins manage admin notes"
  ON public.lesson_admin_notes FOR ALL TO authenticated
  USING (has_role(auth.uid(), 'admin')) WITH CHECK (has_role(auth.uid(), 'admin'));
CREATE TRIGGER trg_admin_notes_updated BEFORE UPDATE ON public.lesson_admin_notes
  FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

-- Student questions / comments under a lesson, with threaded replies
CREATE TABLE public.lesson_comments (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  lesson_id uuid NOT NULL,
  user_id uuid NOT NULL,
  parent_id uuid REFERENCES public.lesson_comments(id) ON DELETE CASCADE,
  body text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE public.lesson_comments ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Comments viewable by authenticated"
  ON public.lesson_comments FOR SELECT TO authenticated USING (true);
CREATE POLICY "Users insert own comments"
  ON public.lesson_comments FOR INSERT TO authenticated
  WITH CHECK (auth.uid() = user_id);
CREATE POLICY "Users update own comments"
  ON public.lesson_comments FOR UPDATE TO authenticated
  USING (auth.uid() = user_id OR has_role(auth.uid(), 'admin'));
CREATE POLICY "Users delete own comments or admin"
  ON public.lesson_comments FOR DELETE TO authenticated
  USING (auth.uid() = user_id OR has_role(auth.uid(), 'admin'));
CREATE TRIGGER trg_comments_updated BEFORE UPDATE ON public.lesson_comments
  FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

CREATE INDEX idx_resources_lesson ON public.lesson_resources(lesson_id);
CREATE INDEX idx_admin_notes_lesson ON public.lesson_admin_notes(lesson_id);
CREATE INDEX idx_comments_lesson ON public.lesson_comments(lesson_id);
CREATE INDEX idx_comments_parent ON public.lesson_comments(parent_id);
