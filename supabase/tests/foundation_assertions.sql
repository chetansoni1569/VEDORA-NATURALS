-- Run with `supabase test db` after applying both migrations.
begin;
do $$
declare
  expected_tables text[] := array['categories','subcategories','products','ingredients','product_ingredients','product_safety_information','product_images','knowledge_sources','knowledge_documents','document_ingestion_jobs','document_chunks','profiles','user_preferences','chat_sessions','chat_messages','image_analysis_records','carts','cart_items','orders','order_items'];
  table_name text;
  rel record;
begin
  foreach table_name in array expected_tables loop
    select c.relrowsecurity into rel from pg_class c join pg_namespace n on n.oid=c.relnamespace where n.nspname='public' and c.relname=table_name;
    if not found or rel.relrowsecurity is distinct from true then raise exception 'RLS missing or disabled on public.%', table_name; end if;
  end loop;
  if (select count(*) from public.categories) <> 7 then raise exception 'Expected the 7 seeded catalog categories'; end if;
  if (select count(*) from public.products where is_sample and not information_verified and availability='unavailable' and not published) <> 9 then raise exception 'Expected 9 unpublished, unverified, unavailable sample products'; end if;
  if exists(select 1 from public.products where published and (is_sample or not information_verified or availability <> 'available')) then raise exception 'Public product invariant violated'; end if;
  if exists(select 1 from public.search_products(null,null,null,false,100) where is_sample or not information_verified or availability <> 'available' or not published) then raise exception 'Public product search returned an ineligible product'; end if;
  insert into public.products(slug,name,category_id,price,availability,is_sample,information_verified,published)
  values ('test-unpublished-verified','Test unpublished verified product',(select id from public.categories where slug='skincare'),1,'available',false,true,false);
  if exists(select 1 from public.search_products('Test unpublished verified product',null,null,false,100) where slug='test-unpublished-verified') then raise exception 'Public search returned an unpublished product'; end if;
  begin
    insert into public.products(slug,name,category_id,price,availability,is_sample,information_verified,published)
    values ('test-published-unverified','Test published unverified product',(select id from public.categories where slug='skincare'),1,'available',false,false,true);
    raise exception 'Database accepted a published unverified product';
  exception when check_violation then null;
  end;
  begin
    insert into public.products(slug,name,category_id,price,availability,is_sample,information_verified,published)
    values ('test-published-unavailable','Test published unavailable product',(select id from public.categories where slug='skincare'),1,'unavailable',false,true,true);
    raise exception 'Database accepted a published unavailable product';
  exception when check_violation then null;
  end;
  if (select format_type(atttypid,atttypmod) from pg_attribute where attrelid='public.document_chunks'::regclass and attname='embedding') <> 'vector(768)' then raise exception 'Embedding dimension is not 768'; end if;
  if not exists(select 1 from pg_policies where schemaname='public' and tablename='orders' and cmd='SELECT' and roles @> array['authenticated']::name[]) then raise exception 'Orders must have an authenticated read policy'; end if;
  if exists(select 1 from pg_policies where schemaname='public' and tablename='orders' and cmd in ('INSERT','UPDATE') and roles @> array['authenticated']::name[]) then raise exception 'Clients must not write orders directly'; end if;
  if not exists(select 1 from storage.buckets where id='product-images' and not "public") then raise exception 'Product image bucket must remain private and policy-scoped'; end if;
end $$;
rollback;
