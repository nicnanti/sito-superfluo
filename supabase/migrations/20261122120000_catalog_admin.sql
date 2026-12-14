-- =====================================================================
-- Catalogo stile Shopify: stati, SEO, etichette, foto su Storage,
-- salvataggio atomico e azioni admin transazionali.
-- =====================================================================

-- ---------------------------------------------------------------------
-- 1. Colonne nuove
-- ---------------------------------------------------------------------
ALTER TABLE public.products
  ADD COLUMN meta_title text,
  ADD COLUMN meta_description text,
  ADD COLUMN label_new boolean NOT NULL DEFAULT false;
ALTER TABLE public.products
  ADD CONSTRAINT products_status_check CHECK (status IN ('active', 'draft', 'archived')),
  ADD CONSTRAINT products_price_check CHECK (price_cents >= 0),
  ADD CONSTRAINT products_compare_check CHECK (compare_at_cents IS NULL OR compare_at_cents > price_cents),
  ADD CONSTRAINT products_handle_format CHECK (handle ~ '^[a-z0-9]+(-[a-z0-9]+)*$');
CREATE INDEX products_status_position_idx ON public.products (status, position);

ALTER TABLE public.product_images
  ADD COLUMN storage_path text,
  ADD COLUMN thumb_url text,
  ADD COLUMN thumb_path text,
  ADD COLUMN width integer,
  ADD COLUMN height integer;
CREATE INDEX product_images_product_idx ON public.product_images (product_id, position);
CREATE INDEX product_images_storage_path_idx ON public.product_images (storage_path);

ALTER TABLE public.product_variants
  ADD CONSTRAINT product_variants_stock_check CHECK (stock >= 0);
CREATE UNIQUE INDEX product_variants_sku_unique ON public.product_variants (lower(sku)) WHERE sku IS NOT NULL AND sku <> '';
CREATE UNIQUE INDEX product_variants_product_size_unique ON public.product_variants (product_id, size);
CREATE INDEX product_variants_product_idx ON public.product_variants (product_id, position);

-- ---------------------------------------------------------------------
-- 2. File di Storage non più referenziati da nessuna foto
--    (un duplicato condivide i file con l'originale: si cancellano solo quando nessuno li usa più)
-- ---------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public._unreferenced_paths(paths text[])
RETURNS text[] LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT COALESCE(array_agg(DISTINCT p), '{}') FROM unnest(paths) AS p
  WHERE p IS NOT NULL
    AND NOT EXISTS (SELECT 1 FROM public.product_images i WHERE i.storage_path = p OR i.thumb_path = p);
$$;
REVOKE EXECUTE ON FUNCTION public._unreferenced_paths(text[]) FROM PUBLIC, anon, authenticated;

-- ---------------------------------------------------------------------
-- 3. admin_save_product(payload): prodotto, foto e varianti in una transazione.
--    Restituisce { product, removed_paths } — i file in removed_paths vanno cancellati dallo Storage.
-- ---------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.admin_save_product(payload jsonb)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  pid uuid := COALESCE(NULLIF(payload->>'id', '')::uuid, gen_random_uuid());
  is_new boolean;
  v_status text := COALESCE(payload->>'status', 'draft');
  v_title text := trim(COALESCE(payload->>'title', ''));
  v_handle text := lower(trim(COALESCE(payload->>'handle', '')));
  v_price integer := (payload->>'price_cents')::integer;
  v_compare integer := NULLIF(payload->>'compare_at_cents', '')::integer;
  img jsonb;
  var jsonb;
  old_paths text[];
  kept_image_ids uuid[] := '{}';
  kept_variant_ids uuid[] := '{}';
  vid uuid;
  old_stock integer;
  new_stock integer;
  n_images integer;
  n_variants integer;
  result jsonb;
BEGIN
  IF NOT public.is_admin_unlocked() THEN RAISE EXCEPTION 'forbidden' USING ERRCODE = '42501'; END IF;

  -- Validazione (la UI valida campo per campo, qui è la garanzia)
  IF v_title = '' THEN RAISE EXCEPTION 'serve un titolo' USING ERRCODE = '22023'; END IF;
  IF v_handle !~ '^[a-z0-9]+(-[a-z0-9]+)*$' THEN RAISE EXCEPTION 'indirizzo pagina non valido' USING ERRCODE = '22023'; END IF;
  IF v_price IS NULL OR v_price < 50 THEN RAISE EXCEPTION 'il prezzo minimo è 0,50€' USING ERRCODE = '22023'; END IF;
  IF v_compare IS NOT NULL AND v_compare <= v_price THEN RAISE EXCEPTION 'il prezzo barrato deve essere maggiore del prezzo' USING ERRCODE = '22023'; END IF;
  IF v_status NOT IN ('active', 'draft', 'archived') THEN RAISE EXCEPTION 'stato non valido' USING ERRCODE = '22023'; END IF;
  n_images := jsonb_array_length(COALESCE(payload->'images', '[]'));
  n_variants := jsonb_array_length(COALESCE(payload->'variants', '[]'));
  IF v_status = 'active' AND n_variants = 0 THEN RAISE EXCEPTION 'per pubblicare serve almeno una taglia' USING ERRCODE = '22023'; END IF;
  IF v_status = 'active' AND n_images = 0 THEN RAISE EXCEPTION 'per pubblicare serve almeno una foto' USING ERRCODE = '22023'; END IF;
  IF EXISTS (SELECT 1 FROM public.products WHERE handle = v_handle AND id <> pid) THEN
    RAISE EXCEPTION 'esiste già un prodotto con questo indirizzo' USING ERRCODE = '23505';
  END IF;

  is_new := NOT EXISTS (SELECT 1 FROM public.products WHERE id = pid);
  IF is_new THEN
    INSERT INTO public.products (id, handle, title, position)
    VALUES (pid, v_handle, v_title, COALESCE((SELECT max(position) + 1 FROM public.products), 0));
  END IF;

  UPDATE public.products SET
    handle = v_handle,
    title = v_title,
    description = COALESCE(payload->>'description', ''),
    status = v_status,
    price_cents = v_price,
    compare_at_cents = v_compare,
    color = NULLIF(trim(payload->>'color'), ''),
    material = NULLIF(trim(payload->>'material'), ''),
    fit = NULLIF(trim(payload->>'fit'), ''),
    care = NULLIF(trim(payload->>'care'), ''),
    size_guide = NULLIF(trim(payload->>'size_guide'), ''),
    weight_grams = NULLIF(payload->>'weight_grams', '')::integer,
    meta_title = NULLIF(trim(payload->>'meta_title'), ''),
    meta_description = NULLIF(trim(payload->>'meta_description'), ''),
    label_new = COALESCE((payload->>'label_new')::boolean, false)
  WHERE id = pid;

  -- FOTO: quelle non più presenti vengono rimosse, le altre aggiornate o inserite nell'ordine ricevuto
  SELECT COALESCE(array_agg(x), '{}') INTO old_paths FROM (
    SELECT storage_path AS x FROM public.product_images WHERE product_id = pid
    UNION ALL SELECT thumb_path FROM public.product_images WHERE product_id = pid
  ) s WHERE x IS NOT NULL;

  FOR img IN SELECT value FROM jsonb_array_elements(COALESCE(payload->'images', '[]')) WITH ORDINALITY ORDER BY ordinality LOOP
    vid := COALESCE(NULLIF(img->>'id', '')::uuid, gen_random_uuid());
    INSERT INTO public.product_images (id, product_id, url, alt, position, storage_path, thumb_url, thumb_path, width, height)
    VALUES (vid, pid, img->>'url', NULLIF(trim(img->>'alt'), ''), cardinality(kept_image_ids),
            NULLIF(img->>'storage_path', ''), NULLIF(img->>'thumb_url', ''), NULLIF(img->>'thumb_path', ''),
            NULLIF(img->>'width', '')::integer, NULLIF(img->>'height', '')::integer)
    ON CONFLICT (id) DO UPDATE SET
      url = EXCLUDED.url, alt = EXCLUDED.alt, position = EXCLUDED.position,
      storage_path = EXCLUDED.storage_path, thumb_url = EXCLUDED.thumb_url, thumb_path = EXCLUDED.thumb_path,
      width = EXCLUDED.width, height = EXCLUDED.height
    WHERE public.product_images.product_id = pid;
    kept_image_ids := kept_image_ids || vid;
  END LOOP;
  DELETE FROM public.product_images WHERE product_id = pid AND NOT (id = ANY (kept_image_ids));

  -- VARIANTI: le modifiche di stock finiscono nello storico come "modifica manuale"
  FOR var IN SELECT value FROM jsonb_array_elements(COALESCE(payload->'variants', '[]')) WITH ORDINALITY ORDER BY ordinality LOOP
    vid := NULLIF(var->>'id', '')::uuid;
    new_stock := GREATEST(0, COALESCE((var->>'stock')::integer, 0));
    IF vid IS NOT NULL AND EXISTS (SELECT 1 FROM public.product_variants WHERE id = vid AND product_id = pid) THEN
      SELECT stock INTO old_stock FROM public.product_variants WHERE id = vid FOR UPDATE;
      UPDATE public.product_variants SET
        size = upper(trim(var->>'size')), sku = NULLIF(trim(var->>'sku'), ''), stock = new_stock,
        position = cardinality(kept_variant_ids)
      WHERE id = vid;
    ELSE
      old_stock := 0;
      INSERT INTO public.product_variants (product_id, size, sku, stock, position)
      VALUES (pid, upper(trim(var->>'size')), NULLIF(trim(var->>'sku'), ''), new_stock, cardinality(kept_variant_ids))
      RETURNING id INTO vid;
    END IF;
    IF new_stock <> old_stock THEN
      INSERT INTO public.inventory_movements (variant_id, product_title, size, quantity_change, stock_after, reason, note, created_by)
      VALUES (vid, v_title, upper(trim(var->>'size')), new_stock - old_stock, new_stock, 'manual', 'editor prodotto', auth.uid());
    END IF;
    kept_variant_ids := kept_variant_ids || vid;
  END LOOP;
  DELETE FROM public.product_variants WHERE product_id = pid AND NOT (id = ANY (kept_variant_ids));

  SELECT jsonb_build_object(
    'product', to_jsonb(p) || jsonb_build_object(
      'images', COALESCE((SELECT jsonb_agg(to_jsonb(i) ORDER BY i.position) FROM public.product_images i WHERE i.product_id = pid), '[]'),
      'variants', COALESCE((SELECT jsonb_agg(to_jsonb(v) ORDER BY v.position) FROM public.product_variants v WHERE v.product_id = pid), '[]')),
    'removed_paths', to_jsonb(public._unreferenced_paths(old_paths)),
    'created', is_new)
  INTO result FROM public.products p WHERE p.id = pid;
  RETURN result;
EXCEPTION
  WHEN unique_violation THEN
    IF SQLERRM LIKE '%sku%' THEN RAISE EXCEPTION 'codice SKU già usato da un altro prodotto' USING ERRCODE = '23505'; END IF;
    IF SQLERRM LIKE '%size%' THEN RAISE EXCEPTION 'la stessa taglia compare due volte' USING ERRCODE = '23505'; END IF;
    RAISE;
END $$;
REVOKE EXECUTE ON FUNCTION public.admin_save_product(jsonb) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.admin_save_product(jsonb) TO authenticated;

-- ---------------------------------------------------------------------
-- 4. Eliminazione (anche multipla): restituisce i file da togliere dallo Storage
-- ---------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.admin_delete_products(ids uuid[])
RETURNS text[] LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE paths text[];
BEGIN
  IF NOT public.is_admin_unlocked() THEN RAISE EXCEPTION 'forbidden' USING ERRCODE = '42501'; END IF;
  SELECT COALESCE(array_agg(x), '{}') INTO paths FROM (
    SELECT storage_path AS x FROM public.product_images WHERE product_id = ANY (ids)
    UNION ALL SELECT thumb_path FROM public.product_images WHERE product_id = ANY (ids)
  ) s WHERE x IS NOT NULL;
  DELETE FROM public.products WHERE id = ANY (ids);  -- foto, varianti e righe di carrello in cascata
  RETURN public._unreferenced_paths(paths);
END $$;
REVOKE EXECUTE ON FUNCTION public.admin_delete_products(uuid[]) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.admin_delete_products(uuid[]) TO authenticated;

-- Cambio di stato multiplo. Pubblicare richiede almeno una taglia e una foto.
CREATE OR REPLACE FUNCTION public.admin_set_products_status(ids uuid[], new_status text)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE updated integer; skipped text[];
BEGIN
  IF NOT public.is_admin_unlocked() THEN RAISE EXCEPTION 'forbidden' USING ERRCODE = '42501'; END IF;
  IF new_status NOT IN ('active', 'draft', 'archived') THEN RAISE EXCEPTION 'stato non valido' USING ERRCODE = '22023'; END IF;
  IF new_status = 'active' THEN
    SELECT COALESCE(array_agg(p.title), '{}') INTO skipped FROM public.products p
    WHERE p.id = ANY (ids) AND (NOT EXISTS (SELECT 1 FROM public.product_images i WHERE i.product_id = p.id)
                             OR NOT EXISTS (SELECT 1 FROM public.product_variants v WHERE v.product_id = p.id));
  ELSE skipped := '{}';
  END IF;
  UPDATE public.products SET status = new_status
  WHERE id = ANY (ids) AND NOT (title = ANY (skipped));
  GET DIAGNOSTICS updated = ROW_COUNT;
  RETURN jsonb_build_object('updated', updated, 'skipped', to_jsonb(skipped));
END $$;
REVOKE EXECUTE ON FUNCTION public.admin_set_products_status(uuid[], text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.admin_set_products_status(uuid[], text) TO authenticated;

-- Ordine nello shop (drag & drop della lista): position = indice nell'array.
CREATE OR REPLACE FUNCTION public.admin_reorder_products(ids uuid[])
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF NOT public.is_admin_unlocked() THEN RAISE EXCEPTION 'forbidden' USING ERRCODE = '42501'; END IF;
  UPDATE public.products p SET position = o.ord - 1
  FROM unnest(ids) WITH ORDINALITY AS o(id, ord) WHERE p.id = o.id;
END $$;
REVOKE EXECUTE ON FUNCTION public.admin_reorder_products(uuid[]) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.admin_reorder_products(uuid[]) TO authenticated;

-- Duplica: bozza con stesse foto (file condivisi) e varianti con giacenza zero.
CREATE OR REPLACE FUNCTION public.admin_duplicate_product(src uuid)
RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  o public.products;
  new_id uuid := gen_random_uuid();
  base text;
  candidate text;
  i integer := 1;
BEGIN
  IF NOT public.is_admin_unlocked() THEN RAISE EXCEPTION 'forbidden' USING ERRCODE = '42501'; END IF;
  SELECT * INTO o FROM public.products WHERE id = src;
  IF NOT FOUND THEN RAISE EXCEPTION 'prodotto non trovato'; END IF;
  base := left(o.handle, 70) || '-copia';
  candidate := base;
  WHILE EXISTS (SELECT 1 FROM public.products WHERE handle = candidate) LOOP
    i := i + 1; candidate := base || '-' || i;
  END LOOP;
  INSERT INTO public.products (id, handle, title, description, status, price_cents, compare_at_cents, color, material, fit,
    weight_grams, size_guide, care, position, meta_title, meta_description, label_new)
  VALUES (new_id, candidate, o.title || ' (copia)', o.description, 'draft', o.price_cents, o.compare_at_cents, o.color, o.material, o.fit,
    o.weight_grams, o.size_guide, o.care, COALESCE((SELECT max(position) + 1 FROM public.products), 0), o.meta_title, o.meta_description, o.label_new);
  INSERT INTO public.product_images (product_id, url, alt, position, storage_path, thumb_url, thumb_path, width, height)
    SELECT new_id, url, alt, position, storage_path, thumb_url, thumb_path, width, height FROM public.product_images WHERE product_id = src;
  INSERT INTO public.product_variants (product_id, size, sku, stock, position)
    SELECT new_id, size, NULL, 0, position FROM public.product_variants WHERE product_id = src;
  RETURN new_id;
END $$;
REVOKE EXECUTE ON FUNCTION public.admin_duplicate_product(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.admin_duplicate_product(uuid) TO authenticated;

-- ---------------------------------------------------------------------
-- 5. Inventario: modifica stock inline con storico
-- ---------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.admin_set_stock(p_variant_id uuid, p_stock integer, p_note text DEFAULT NULL)
RETURNS integer LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE old_stock integer; v_title text; v_size text;
BEGIN
  IF NOT public.is_admin_unlocked() THEN RAISE EXCEPTION 'forbidden' USING ERRCODE = '42501'; END IF;
  IF p_stock IS NULL OR p_stock < 0 THEN RAISE EXCEPTION 'lo stock non può essere negativo' USING ERRCODE = '22023'; END IF;
  SELECT v.stock, p.title, v.size INTO old_stock, v_title, v_size
    FROM public.product_variants v JOIN public.products p ON p.id = v.product_id
    WHERE v.id = p_variant_id FOR UPDATE OF v;
  IF NOT FOUND THEN RAISE EXCEPTION 'variante non trovata'; END IF;
  IF old_stock = p_stock THEN RETURN p_stock; END IF;
  UPDATE public.product_variants SET stock = p_stock WHERE id = p_variant_id;
  INSERT INTO public.inventory_movements (variant_id, product_title, size, quantity_change, stock_after, reason, note, created_by)
  VALUES (p_variant_id, v_title, v_size, p_stock - old_stock, p_stock, 'manual', NULLIF(trim(p_note), ''), auth.uid());
  RETURN p_stock;
END $$;
REVOKE EXECUTE ON FUNCTION public.admin_set_stock(uuid, integer, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.admin_set_stock(uuid, integer, text) TO authenticated;

-- ---------------------------------------------------------------------
-- 6. Foto orfane: file in products/ che nessuna foto usa, più vecchi di un'ora
--    (un'ora di margine per i caricamenti di un prodotto non ancora salvato)
-- ---------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.admin_orphan_image_paths()
RETURNS TABLE(path text, size_bytes bigint, created_at timestamptz)
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public, storage AS $$
BEGIN
  IF NOT public.is_admin_unlocked() THEN RAISE EXCEPTION 'forbidden' USING ERRCODE = '42501'; END IF;
  RETURN QUERY
  SELECT o.name, COALESCE((o.metadata->>'size')::bigint, 0), o.created_at
  FROM storage.objects o
  WHERE o.bucket_id = 'product-images'
    AND o.name LIKE 'products/%'
    AND o.created_at < now() - interval '1 hour'
    AND NOT EXISTS (SELECT 1 FROM public.product_images i WHERE i.storage_path = o.name OR i.thumb_path = o.name)
  ORDER BY o.created_at;
END $$;
REVOKE EXECUTE ON FUNCTION public.admin_orphan_image_paths() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.admin_orphan_image_paths() TO authenticated;
