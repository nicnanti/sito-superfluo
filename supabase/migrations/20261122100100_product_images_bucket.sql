-- Foto prodotti su Supabase Storage (sostituisce Cloudinary).
-- Path: products/<product_id>/<uuid>.webp
-- Lettura pubblica via URL pubblico; scrittura, modifica, cancellazione e listing solo admin sbloccato.
INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES ('product-images', 'product-images', true, 15728640,
        ARRAY['image/webp', 'image/jpeg', 'image/png', 'image/avif'])
ON CONFLICT (id) DO UPDATE
  SET public = EXCLUDED.public,
      file_size_limit = EXCLUDED.file_size_limit,
      allowed_mime_types = EXCLUDED.allowed_mime_types;

CREATE POLICY "Product images admin list"
  ON storage.objects FOR SELECT TO authenticated
  USING (bucket_id = 'product-images' AND public.is_admin_unlocked());

CREATE POLICY "Product images admin insert"
  ON storage.objects FOR INSERT TO authenticated
  WITH CHECK (bucket_id = 'product-images' AND (storage.foldername(name))[1] = 'products' AND public.is_admin_unlocked());

CREATE POLICY "Product images admin update"
  ON storage.objects FOR UPDATE TO authenticated
  USING (bucket_id = 'product-images' AND public.is_admin_unlocked())
  WITH CHECK (bucket_id = 'product-images' AND (storage.foldername(name))[1] = 'products' AND public.is_admin_unlocked());

CREATE POLICY "Product images admin delete"
  ON storage.objects FOR DELETE TO authenticated
  USING (bucket_id = 'product-images' AND public.is_admin_unlocked());
