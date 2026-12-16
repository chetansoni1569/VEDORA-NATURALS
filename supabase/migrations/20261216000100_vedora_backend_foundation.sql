-- VEDORA NATURALS backend foundation. Apply with Supabase CLI after creating a project.
begin;

create schema if not exists extensions;
create extension if not exists vector with schema extensions;

create or replace function public.set_updated_at()
returns trigger language plpgsql set search_path = '' as $$
begin new.updated_at = now(); return new; end;
$$;

-- Admin authorization comes from Supabase Auth app_metadata, never user_metadata.
create or replace function public.is_admin()
returns boolean language sql stable set search_path = '' as $$
  select coalesce(auth.jwt() -> 'app_metadata' ->> 'role' = 'admin', false);
$$;

create table public.categories (
  id uuid primary key default gen_random_uuid(),
  name text not null unique,
  slug text not null unique check (slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$'),
  description text not null default '',
  image_ref text,
  display_order integer not null default 0,
  published boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.subcategories (
  id uuid primary key default gen_random_uuid(),
  category_id uuid not null references public.categories(id) on delete cascade,
  name text not null,
  slug text not null check (slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$'),
  description text not null default '',
  display_order integer not null default 0,
  published boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique(category_id, slug),
  unique(id, category_id)
);

create table public.products (
  id uuid primary key default gen_random_uuid(),
  slug text not null unique check (slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$'),
  name text not null,
  category_id uuid not null references public.categories(id) on delete restrict,
  subcategory_id uuid,
  description text not null default '',
  details text not null default '',
  price numeric(12,2) not null check (price >= 0),
  currency char(3) not null default 'INR',
  availability text not null default 'unavailable' check (availability in ('available','unavailable','preorder','sample')),
  is_sample boolean not null default false,
  information_verified boolean not null default false,
  published boolean not null default false,
  tags text[] not null default '{}',
  specifications jsonb not null default '{}',
  search_vector tsvector not null default ''::tsvector,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique(id, category_id),
  foreign key (subcategory_id, category_id) references public.subcategories(id, category_id) on delete restrict,
  check (not is_sample or (not information_verified and availability in ('unavailable','sample') and not published)),
  check (not published or (availability = 'available' and not is_sample and information_verified))
);
create or replace function public.refresh_product_search_vector()
returns trigger language plpgsql set search_path = '' as $$
begin
  new.search_vector :=
    setweight(to_tsvector('english'::regconfig, coalesce(new.name,'')), 'A') ||
    setweight(to_tsvector('english'::regconfig, coalesce(new.description,'')), 'B') ||
    setweight(to_tsvector('english'::regconfig, coalesce(new.details,'')), 'C') ||
    setweight(to_tsvector('english'::regconfig, coalesce(array_to_string(new.tags,' '),'')), 'D');
  return new;
end;
$$;
create trigger products_refresh_search_vector before insert or update of name,description,details,tags on public.products
for each row execute procedure public.refresh_product_search_vector();
create index products_search_vector_gin on public.products using gin(search_vector);

create table public.ingredients (
  id uuid primary key default gen_random_uuid(),
  slug text not null unique check (slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$'),
  name text not null unique,
  botanical_name text,
  description text not null default '',
  information_verified boolean not null default false,
  is_sample boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.product_ingredients (
  product_id uuid not null references public.products(id) on delete cascade,
  ingredient_id uuid not null references public.ingredients(id) on delete restrict,
  display_order integer not null default 0,
  ingredient_statement text not null default '',
  primary key(product_id, ingredient_id)
);

create table public.product_safety_information (
  product_id uuid primary key references public.products(id) on delete cascade,
  safety_summary text not null default '',
  allergens text[] not null default '{}',
  contraindications text not null default '',
  usage_instructions text not null default '',
  source_url text,
  information_verified boolean not null default false,
  reviewed_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.product_images (
  id uuid primary key default gen_random_uuid(),
  product_id uuid not null references public.products(id) on delete cascade,
  storage_path text,
  image_url text,
  alt_text text not null default '',
  display_order integer not null default 0,
  is_primary boolean not null default false,
  created_at timestamptz not null default now(),
  check (num_nonnulls(storage_path, image_url) = 1)
);
create unique index product_images_one_primary on public.product_images(product_id) where is_primary;

create table public.knowledge_sources (
  id uuid primary key default gen_random_uuid(),
  title text not null,
  source_url text not null unique,
  domain text not null,
  publisher text,
  access_status text not null default 'pending' check (access_status in ('pending','approved','blocked')),
  license_name text,
  license_url text,
  terms_reviewed_at timestamptz,
  approved_for_ingestion boolean not null default false,
  created_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (not approved_for_ingestion or (access_status = 'approved' and license_name is not null and terms_reviewed_at is not null))
);

create table public.knowledge_documents (
  id uuid primary key default gen_random_uuid(),
  source_id uuid not null references public.knowledge_sources(id) on delete restrict,
  title text not null,
  source_url text not null,
  publication_date date,
  document_type text not null check (document_type in ('pdf','text','html')),
  storage_path text,
  extracted_text text,
  content_sha256 char(64) not null check (content_sha256 ~ '^[a-f0-9]{64}$'),
  license_name text not null,
  verification_status text not null default 'unverified' check (verification_status in ('unverified','in_review','verified','rejected','archived')),
  evidence_category text not null default 'general' check (evidence_category in ('clinical_guideline','systematic_review','clinical_study','traditional_context','safety','general')),
  verified_by uuid references auth.users(id) on delete set null,
  verified_at timestamptz,
  active boolean not null default false,
  created_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique(source_id, content_sha256),
  check (not active or verification_status = 'verified'),
  check (verification_status <> 'verified' or (verified_at is not null and verified_by is not null))
);

create table public.document_ingestion_jobs (
  id uuid primary key default gen_random_uuid(),
  document_id uuid not null references public.knowledge_documents(id) on delete cascade,
  status text not null default 'queued' check (status in ('queued','processing','complete','failed','cancelled')),
  attempt_count integer not null default 0 check (attempt_count >= 0),
  max_attempts integer not null default 3 check (max_attempts between 1 and 10),
  last_error_code text,
  requested_by uuid references auth.users(id) on delete set null,
  started_at timestamptz,
  completed_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index document_ingestion_jobs_queue on public.document_ingestion_jobs(status, created_at) where status in ('queued','failed');

-- Embedding configuration is centralized in src/lib/knowledge/embeddings.ts:
-- Gemini gemini-embedding-001, outputDimensionality=768, RETRIEVAL_DOCUMENT / RETRIEVAL_QUERY.
create table public.document_chunks (
  id uuid primary key default gen_random_uuid(),
  document_id uuid not null references public.knowledge_documents(id) on delete cascade,
  source_id uuid not null references public.knowledge_sources(id) on delete restrict,
  chunk_index integer not null check (chunk_index >= 0),
  chunk_text text not null check (length(chunk_text) between 1 and 12000),
  content_sha256 char(64) not null check (content_sha256 ~ '^[a-f0-9]{64}$'),
  embedding extensions.vector(768),
  embedding_model text not null default 'gemini-embedding-001',
  embedding_dimensions smallint not null default 768 check (embedding_dimensions = 768),
  document_title text not null,
  source_url text not null,
  publication_date date,
  verification_status text not null default 'unverified' check (verification_status in ('unverified','in_review','verified','rejected','archived')),
  evidence_category text not null default 'general',
  created_at timestamptz not null default now(),
  unique(document_id, chunk_index),
  unique(document_id, content_sha256)
);
create index document_chunks_embedding_hnsw on public.document_chunks using hnsw (embedding extensions.vector_cosine_ops) where embedding is not null;
create index document_chunks_document_idx on public.document_chunks(document_id, chunk_index);
create index document_chunks_verified_idx on public.document_chunks(verification_status, evidence_category) where verification_status = 'verified';

create table public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  display_name text not null default '',
  locale text not null default 'en' check (locale ~ '^[a-z]{2}(-[A-Z]{2})?$'),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create table public.user_preferences (
  user_id uuid primary key references auth.users(id) on delete cascade,
  preferences jsonb not null default '{}',
  wellness_chat_storage_consent_at timestamptz,
  updated_at timestamptz not null default now()
);

create table public.chat_sessions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  title text not null default 'VEDA AI conversation' check (length(title) <= 160),
  persistence_consent_at timestamptz not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index chat_sessions_owner_updated on public.chat_sessions(user_id, updated_at desc);
create table public.chat_messages (
  id uuid primary key default gen_random_uuid(),
  session_id uuid not null references public.chat_sessions(id) on delete cascade,
  role text not null check (role in ('user','assistant')),
  body text not null check (length(body) <= 16000),
  structured_response jsonb,
  image_attached boolean not null default false,
  created_at timestamptz not null default now()
);
create index chat_messages_session_created on public.chat_messages(session_id, created_at);
create table public.image_analysis_records (
  id uuid primary key default gen_random_uuid(),
  session_id uuid not null references public.chat_sessions(id) on delete cascade,
  consent_at timestamptz not null,
  mime_type text not null check (mime_type in ('image/jpeg','image/png','image/webp')),
  image_width integer check (image_width is null or image_width > 0),
  image_height integer check (image_height is null or image_height > 0),
  metadata jsonb not null default '{}',
  retention_until timestamptz,
  created_at timestamptz not null default now()
);
-- No image bytes, public URL, or storage path are stored by default.

create table public.carts (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null unique references auth.users(id) on delete cascade,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create table public.cart_items (
  id uuid primary key default gen_random_uuid(),
  cart_id uuid not null references public.carts(id) on delete cascade,
  product_id uuid not null references public.products(id) on delete restrict,
  quantity integer not null default 1 check (quantity between 1 and 99),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique(cart_id, product_id)
);
create table public.orders (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete restrict,
  status text not null default 'pending' check (status in ('pending','paid','processing','shipped','delivered','cancelled','refunded')),
  currency char(3) not null default 'INR',
  subtotal numeric(12,2) not null check (subtotal >= 0),
  shipping_address jsonb not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index orders_owner_created on public.orders(user_id, created_at desc);
create table public.order_items (
  id uuid primary key default gen_random_uuid(),
  order_id uuid not null references public.orders(id) on delete cascade,
  product_id uuid references public.products(id) on delete set null,
  product_name_snapshot text not null,
  unit_price numeric(12,2) not null check (unit_price >= 0),
  quantity integer not null check (quantity between 1 and 99),
  created_at timestamptz not null default now()
);
create index order_items_order_idx on public.order_items(order_id);

-- Search is full-text and only returns published, verified, available, non-sample products.
create or replace function public.search_products(
  search_query text default null,
  category_slug text default null,
  subcategory_slug text default null,
  available_only boolean default true,
  result_limit integer default 30
) returns setof public.products
language sql stable security invoker set search_path = '' as $$
  select p.* from public.products p
  join public.categories c on c.id = p.category_id
  left join public.subcategories s on s.id = p.subcategory_id
  where p.published and c.published
    and p.availability = 'available' and not p.is_sample and p.information_verified
    and (category_slug is null or c.slug = category_slug)
    and (subcategory_slug is null or s.slug = subcategory_slug)
    and (not available_only or (p.availability = 'available' and not p.is_sample and p.information_verified))
    and (nullif(trim(search_query),'') is null or p.search_vector @@ websearch_to_tsquery('english', search_query))
  order by case when nullif(trim(search_query),'') is null then 0 else ts_rank(p.search_vector, websearch_to_tsquery('english', search_query)) end desc,
           p.created_at desc
  limit greatest(1, least(coalesce(result_limit,30), 100));
$$;

-- New Supabase Auth users get an unprivileged profile. Admin role is never user-editable here.
create or replace function public.handle_new_auth_user()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  insert into public.profiles(id, display_name)
  values (new.id, coalesce(new.raw_user_meta_data ->> 'full_name', ''))
  on conflict (id) do nothing;
  return new;
end;
$$;
create trigger on_auth_user_created after insert on auth.users
for each row execute procedure public.handle_new_auth_user();

-- updated_at maintenance
DO $$
DECLARE t text;
BEGIN
  FOREACH t IN ARRAY ARRAY['categories','subcategories','products','ingredients','product_safety_information','knowledge_sources','knowledge_documents','document_ingestion_jobs','profiles','user_preferences','chat_sessions','carts','cart_items','orders'] LOOP
    EXECUTE format('create trigger set_updated_at before update on public.%I for each row execute procedure public.set_updated_at()', t);
  END LOOP;
END $$;

-- RLS is enabled for every exposed application table.
DO $$
DECLARE t text;
BEGIN
  FOREACH t IN ARRAY ARRAY['categories','subcategories','products','ingredients','product_ingredients','product_safety_information','product_images','knowledge_sources','knowledge_documents','document_ingestion_jobs','document_chunks','profiles','user_preferences','chat_sessions','chat_messages','image_analysis_records','carts','cart_items','orders','order_items'] LOOP
    EXECUTE format('alter table public.%I enable row level security', t);
  END LOOP;
END $$;

-- Public catalogue reads. Admin-only mutation uses auth app_metadata.role='admin'.
create policy categories_public_read on public.categories for select to anon, authenticated using (published or public.is_admin());
create policy categories_admin_manage on public.categories for all to authenticated using (public.is_admin()) with check (public.is_admin());
create policy subcategories_public_read on public.subcategories for select to anon, authenticated using (published or public.is_admin());
create policy subcategories_admin_manage on public.subcategories for all to authenticated using (public.is_admin()) with check (public.is_admin());
create policy products_public_read on public.products for select to anon, authenticated using ((published and availability='available' and not is_sample and information_verified) or public.is_admin());
create policy products_admin_manage on public.products for all to authenticated using (public.is_admin()) with check (public.is_admin());
create policy ingredients_public_read on public.ingredients for select to anon, authenticated using (
  public.is_admin() or exists(select 1 from public.product_ingredients pi join public.products p on p.id=pi.product_id where pi.ingredient_id=ingredients.id and p.published and p.availability='available' and not p.is_sample and p.information_verified)
);
create policy ingredients_admin_manage on public.ingredients for all to authenticated using (public.is_admin()) with check (public.is_admin());
create policy product_ingredients_public_read on public.product_ingredients for select to anon, authenticated using (
  public.is_admin() or exists(select 1 from public.products p where p.id=product_id and p.published and p.availability='available' and not p.is_sample and p.information_verified)
);
create policy product_ingredients_admin_manage on public.product_ingredients for all to authenticated using (public.is_admin()) with check (public.is_admin());
create policy product_safety_public_read on public.product_safety_information for select to anon, authenticated using (
  public.is_admin() or exists(select 1 from public.products p where p.id=product_id and p.published and p.availability='available' and not p.is_sample and p.information_verified)
);
create policy product_safety_admin_manage on public.product_safety_information for all to authenticated using (public.is_admin()) with check (public.is_admin());
create policy product_images_public_read on public.product_images for select to anon, authenticated using (
  public.is_admin() or exists(select 1 from public.products p where p.id=product_id and p.published and p.availability='available' and not p.is_sample and p.information_verified)
);
create policy product_images_admin_manage on public.product_images for all to authenticated using (public.is_admin()) with check (public.is_admin());

-- Knowledge sources, document approval, and ingestion jobs are administrator-only.
create policy knowledge_sources_verified_read on public.knowledge_sources for select to anon, authenticated using (exists(select 1 from public.knowledge_documents d where d.source_id=knowledge_sources.id and d.active and d.verification_status='verified'));
create policy knowledge_sources_admin_only on public.knowledge_sources for all to authenticated using (public.is_admin()) with check (public.is_admin());
create policy knowledge_documents_admin_manage on public.knowledge_documents for all to authenticated using (public.is_admin()) with check (public.is_admin());
create policy knowledge_documents_verified_read on public.knowledge_documents for select to anon, authenticated using (active and verification_status='verified');
create policy ingestion_jobs_admin_only on public.document_ingestion_jobs for all to authenticated using (public.is_admin()) with check (public.is_admin());
create policy document_chunks_admin_manage on public.document_chunks for all to authenticated using (public.is_admin()) with check (public.is_admin());
create policy document_chunks_verified_read on public.document_chunks for select to anon, authenticated using (
  verification_status='verified' and exists(select 1 from public.knowledge_documents d where d.id=document_id and d.active and d.verification_status='verified')
);

-- User-owned data, always checked against auth.uid().
create policy profiles_select_own on public.profiles for select to authenticated using (id=auth.uid() or public.is_admin());
create policy profiles_update_own on public.profiles for update to authenticated using (id=auth.uid() or public.is_admin()) with check (id=auth.uid() or public.is_admin());
create policy preferences_manage_own on public.user_preferences for all to authenticated using (user_id=auth.uid() or public.is_admin()) with check (user_id=auth.uid() or public.is_admin());
create policy chat_sessions_manage_own on public.chat_sessions for all to authenticated using (user_id=auth.uid() or public.is_admin()) with check (user_id=auth.uid() or public.is_admin());
create policy chat_messages_manage_own on public.chat_messages for all to authenticated using (
  public.is_admin() or exists(select 1 from public.chat_sessions s where s.id=session_id and s.user_id=auth.uid())
) with check (public.is_admin() or exists(select 1 from public.chat_sessions s where s.id=session_id and s.user_id=auth.uid()));
create policy image_records_manage_own on public.image_analysis_records for all to authenticated using (
  public.is_admin() or exists(select 1 from public.chat_sessions s where s.id=session_id and s.user_id=auth.uid())
) with check (public.is_admin() or exists(select 1 from public.chat_sessions s where s.id=session_id and s.user_id=auth.uid()));
create policy carts_manage_own on public.carts for all to authenticated using (user_id=auth.uid() or public.is_admin()) with check (user_id=auth.uid() or public.is_admin());
create policy cart_items_manage_own on public.cart_items for all to authenticated using (
  public.is_admin() or exists(select 1 from public.carts c where c.id=cart_id and c.user_id=auth.uid())
) with check (public.is_admin() or exists(select 1 from public.carts c where c.id=cart_id and c.user_id=auth.uid()));
create policy orders_select_own on public.orders for select to authenticated using (user_id=auth.uid() or public.is_admin());
create policy order_items_select_own on public.order_items for select to authenticated using (
  public.is_admin() or exists(select 1 from public.orders o where o.id=order_id and o.user_id=auth.uid())
);
-- No client INSERT/UPDATE policies for orders or order_items; checkout must be server-authorized.

grant usage on schema public to anon, authenticated;
grant select on public.categories, public.subcategories, public.products, public.ingredients, public.product_ingredients, public.product_safety_information, public.product_images, public.knowledge_sources, public.knowledge_documents, public.document_chunks to anon, authenticated;
grant select, insert, update, delete on public.profiles, public.user_preferences, public.chat_sessions, public.chat_messages, public.image_analysis_records, public.carts, public.cart_items to authenticated;
grant select on public.orders, public.order_items to authenticated;
grant insert, update, delete on public.categories, public.subcategories, public.products, public.ingredients, public.product_ingredients, public.product_safety_information, public.product_images, public.knowledge_sources, public.knowledge_documents, public.document_ingestion_jobs, public.document_chunks to authenticated;
grant execute on function public.search_products(text,text,text,boolean,integer) to anon, authenticated;
grant execute on function public.is_admin() to authenticated;

-- Product photography is public only for approved catalog images. Source documents are private/admin-only.
insert into storage.buckets(id,name,public,file_size_limit,allowed_mime_types)
values ('product-images','product-images',false,10485760,array['image/jpeg','image/png','image/webp']),
       ('knowledge-documents','knowledge-documents',false,52428800,array['application/pdf','text/plain','text/html'])
on conflict (id) do update set public=excluded.public, file_size_limit=excluded.file_size_limit, allowed_mime_types=excluded.allowed_mime_types;
create policy product_images_public_storage_read on storage.objects for select to anon, authenticated using (
  bucket_id='product-images' and exists(
    select 1 from public.product_images pi join public.products p on p.id=pi.product_id
    where pi.storage_path=name and p.published and p.availability='available' and not p.is_sample and p.information_verified
  )
);
create policy product_images_admin_storage_write on storage.objects for all to authenticated using (bucket_id='product-images' and public.is_admin()) with check (bucket_id='product-images' and public.is_admin());
create policy knowledge_documents_admin_storage_only on storage.objects for all to authenticated using (bucket_id='knowledge-documents' and public.is_admin()) with check (bucket_id='knowledge-documents' and public.is_admin());

-- Only verified, active source material is searchable. Embedding dimensions must match 768 exactly.
create or replace function public.match_verified_knowledge_chunks(
  query_embedding extensions.vector(768), match_threshold real default 0.55,
  match_count integer default 5, evidence_filter text default null, source_filter uuid default null
) returns table (
  chunk_id uuid, document_id uuid, document_title text, source_id uuid,
  source_title text, source_url text, publication_date date,
  verification_status text, evidence_category text, chunk_text text, similarity real
)
language sql stable security invoker set search_path = '' as $$
  select ch.id,d.id,d.title,src.id,src.title,d.source_url,d.publication_date,d.verification_status,d.evidence_category,
         ch.chunk_text,(1-(ch.embedding OPERATOR(extensions.<=>) query_embedding))::real
  from public.document_chunks ch
  join public.knowledge_documents d on d.id=ch.document_id
  join public.knowledge_sources src on src.id=d.source_id
  where d.active and d.verification_status='verified'
    and ch.verification_status='verified' and ch.embedding is not null
    and (evidence_filter is null or d.evidence_category=evidence_filter)
    and (source_filter is null or d.source_id=source_filter)
    and 1-(ch.embedding OPERATOR(extensions.<=>) query_embedding) >= greatest(0,least(match_threshold,1))
  order by ch.embedding OPERATOR(extensions.<=>) query_embedding
  limit greatest(1,least(coalesce(match_count,5),20));
$$;

DO $$
DECLARE function_signature regprocedure;
BEGIN
  SELECT p.oid::regprocedure INTO STRICT function_signature
  FROM pg_proc p JOIN pg_namespace n ON n.oid=p.pronamespace
  WHERE n.nspname='public' AND p.proname='match_verified_knowledge_chunks' AND p.pronargs=5;
  EXECUTE format('GRANT EXECUTE ON FUNCTION %s TO anon, authenticated',function_signature);
END $$;

commit;
