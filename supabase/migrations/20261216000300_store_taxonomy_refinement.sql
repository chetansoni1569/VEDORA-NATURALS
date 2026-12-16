-- Publish the four VEDORA collections while retaining legacy category rows and all product records.
-- Legacy categories/subcategories are archived instead of deleted so foreign keys remain intact.
begin;

update public.categories set name='Herbal Medicines', slug='herbal-medicines', description='Traditional formulations presented with clear information and care.', display_order=3, published=true
where slug='medicines';
update public.categories set name='Herbs', description='Explore familiar botanicals and traditional herbal ingredients.', display_order=2, published=true
where slug='herbs';
update public.categories set name='Skincare', description='Thoughtful plant-based care for skin, body, and hair.', display_order=1, published=true
where slug='skincare';
update public.categories set name='Wellness Kits & Combos', slug='wellness-kits-combos', description='Curated kits and combinations for considered daily rituals.', display_order=4, published=true
where slug='kits';

-- Preserve product-to-category relationships when moving hair-care and natural-soap collections.
update public.subcategories set published=false
where category_id in (select id from public.categories where slug in ('skincare','herbs','herbal-medicines','wellness-kits-combos'));

insert into public.subcategories(category_id,name,slug,description,display_order,published)
select c.id,v.name,v.slug,'',v.display_order,true
from (values
 ('skincare','Soaps & Cleansers','soaps-cleansers',1),('skincare','Moisturizers','moisturizers',2),('skincare','Face Oils & Serums','face-oils-serums',3),('skincare','Face Masks','face-masks',4),('skincare','Hair Care','hair-care',5),
 ('herbs','Ashwagandha','ashwagandha',1),('herbs','Giloy','giloy',2),('herbs','Amla','amla',3),('herbs','Neem','neem',4),('herbs','Tulsi','tulsi',5),('herbs','Herbal Powders & Extracts','herbal-powders-extracts',6),
 ('herbal-medicines','Herbal Tablets','herbal-tablets',1),('herbal-medicines','Herbal Capsules','herbal-capsules',2),('herbal-medicines','Churnas','churnas',3),('herbal-medicines','Herbal Syrups','herbal-syrups',4),('herbal-medicines','Traditional Formulations','traditional-formulations',5),
 ('wellness-kits-combos','Skincare Kits','skincare-kits',1),('wellness-kits-combos','Hair Care Kits','hair-care-kits',2),('wellness-kits-combos','Daily Wellness Kits','daily-wellness-kits',3),('wellness-kits-combos','Herbal Combos','herbal-combos',4),('wellness-kits-combos','Gift Boxes','gift-boxes',5)
) as v(category_slug,name,slug,display_order)
join public.categories c on c.slug=v.category_slug
on conflict(category_id,slug) do update set name=excluded.name,display_order=excluded.display_order,published=true,updated_at=now();

-- Repoint existing sample records without changing IDs or dependent ingredient, safety, image, or cart relationships.
update public.products p set
 category_id=c.id,
 subcategory_id=s.id
from (values
 ('botanical-hair-oil','skincare','hair-care'),
 ('herbal-soap','skincare','soaps-cleansers'),
 ('rose-face-oil','skincare','face-oils-serums'),
 ('aloe-gel','skincare','moisturizers'),
 ('neem-powder','herbs','neem'),
 ('amla-powder','herbs','amla'),
 ('triphala-concept','herbal-medicines','churnas'),
 ('ritual-kit','wellness-kits-combos','daily-wellness-kits')
) as v(product_slug,category_slug,subcategory_slug)
join public.categories c on c.slug=v.category_slug
join public.subcategories s on s.category_id=c.id and s.slug=v.subcategory_slug
where p.slug=v.product_slug;

-- Hide superseded top-level collections; keep their records and dependent rows intact.
update public.categories set published=false,display_order=100
where slug in ('hair-care','wellness','personal-care');

-- Retain old subcategories for referential integrity, but remove them from public collection navigation.
update public.subcategories set published=false,updated_at=now()
where category_id in (select id from public.categories where published=false);

-- Public search must also respect subcategory publication state.
create or replace function public.search_products(
  search_query text default null,
  category_slug text default null,
  subcategory_slug text default null,
  available_only boolean default true,
  result_limit integer default 30
) returns setof public.products
language sql stable security invoker set search_path = '' as $$
  select p.* from public.products p
  join public.categories c on c.id=p.category_id
  left join public.subcategories s on s.id=p.subcategory_id
  where p.published and c.published and (p.subcategory_id is null or s.published)
    and p.availability='available' and not p.is_sample and p.information_verified
    and (category_slug is null or c.slug=category_slug)
    and (subcategory_slug is null or s.slug=subcategory_slug)
    and (not available_only or (p.availability='available' and not p.is_sample and p.information_verified))
    and (nullif(trim(search_query),'') is null or p.search_vector @@ websearch_to_tsquery('english',search_query))
  order by case when nullif(trim(search_query),'') is null then 0 else ts_rank(p.search_vector,websearch_to_tsquery('english',search_query)) end desc,p.created_at desc
  limit greatest(1,least(coalesce(result_limit,30),100));
$$;

do $$
begin
  if (select count(*) from public.categories where published) <> 4 then
    raise exception 'Expected exactly four published VEDORA collections after taxonomy migration';
  end if;
  if exists(select 1 from public.products where is_sample and (published or information_verified or availability not in ('unavailable','sample'))) then
    raise exception 'Sample product publication/safety invariant failed';
  end if;
end $$;

commit;
