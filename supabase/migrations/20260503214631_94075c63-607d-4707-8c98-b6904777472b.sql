-- Create public storage bucket for cover images
INSERT INTO storage.buckets (id, name, public) VALUES ('covers', 'covers', true)
ON CONFLICT (id) DO UPDATE SET public = true;

-- Public read
CREATE POLICY "Covers are publicly readable"
ON storage.objects FOR SELECT
USING (bucket_id = 'covers');

-- Only admins can upload/update/delete
CREATE POLICY "Admins can upload covers"
ON storage.objects FOR INSERT
TO authenticated
WITH CHECK (bucket_id = 'covers' AND public.has_role(auth.uid(), 'admin'));

CREATE POLICY "Admins can update covers"
ON storage.objects FOR UPDATE
TO authenticated
USING (bucket_id = 'covers' AND public.has_role(auth.uid(), 'admin'));

CREATE POLICY "Admins can delete covers"
ON storage.objects FOR DELETE
TO authenticated
USING (bucket_id = 'covers' AND public.has_role(auth.uid(), 'admin'));