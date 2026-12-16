-- Mirrors the existing src/lib/products.ts sample catalogue exactly in status.
begin;
insert into public.categories(name,slug,description,image_ref,display_order,published) values
 ('Ayurvedic Medicines','medicines','Traditional formulations, presented with clarity and care.','photo-1608571423902-eed4a5ad8108',1,true),
 ('Herbs & Ingredients','herbs','Botanical ingredients for everyday rituals.','photo-1470252649378-9c29740c9fa8',2,true),
 ('Ayurvedic Skincare','skincare','Thoughtful plant-based care for skin and body.','photo-1608248543803-ba4f8c70ae0b',3,true),
 ('Hair Care','hair-care','Botanical rituals for hair and scalp care.','photo-1527799820374-dcf8d9d4a388',4,true),
 ('Health & Wellness','wellness','Simple additions to a balanced wellness routine.','photo-1547887538-e3a2f32cb1cc',5,true),
 ('Personal Care','personal-care','Everyday care, with thoughtful ingredient transparency.','photo-1608248543803-ba4f8c70ae0b',6,true),
 ('Wellness Kits & Combos','kits','Curated sample sets for daily rituals and gifting.','photo-1608571423902-eed4a5ad8108',7,true)
on conflict(slug) do nothing;

insert into public.subcategories(category_id,name,slug,display_order)
select c.id,v.name,lower(regexp_replace(regexp_replace(v.name,'[^a-zA-Z0-9]+','-','g'),'-$','')),v.ord
from (values
 ('medicines','Classical formulations',1),('medicines','Tablets & capsules',2),('medicines','Churna & powders',3),('medicines','Syrups & oils',4),('medicines','Licensed formulations',5),
 ('herbs','Single herbs',1),('herbs','Herbal powders',2),('herbs','Botanical extracts',3),('herbs','Herbal oils',4),('herbs','Natural ingredients',5),
 ('skincare','Cleansers',1),('skincare','Moisturizers',2),('skincare','Face oils',3),('skincare','Masks & ubtan',4),('skincare','Serums',5),('skincare','Body lotions',6),('skincare','Lip care',7),
 ('hair-care','Hair oils',1),('hair-care','Shampoos',2),('hair-care','Hair masks',3),('hair-care','Scalp care',4),('hair-care','Herbal hair powders',5),
 ('wellness','Daily wellness',1),('wellness','Herbal teas',2),('wellness','Digestive wellness',3),('wellness','Sleep & relaxation',4),('wellness','Lifestyle wellness',5),
 ('personal-care','Body care',1),('personal-care','Bath essentials',2),('personal-care','Natural soaps',3),('personal-care','Oral care',4),
 ('kits','Skincare kits',1),('kits','Hair care kits',2),('kits','Daily wellness kits',3),('kits','Gift sets',4)
) as v(category_slug,name,ord)
join public.categories c on c.slug=v.category_slug
on conflict(category_id,slug) do nothing;

insert into public.products(slug,name,category_id,subcategory_id,description,details,price,currency,availability,is_sample,information_verified,published,tags,specifications) values
 ('neem-powder','Neem Leaf Powder',(select id from public.categories where slug='herbs'),(select id from public.subcategories where category_id=(select id from public.categories where slug='herbs') and slug='herbal-powders'),'A single botanical ingredient represented for catalog demonstration.','Product sourcing, processing, purity, and all use guidance require verification before sale.',490,'INR','unavailable',true,false,false,array['botanical','sample'], '{"Record status":"Illustrative sample","Sourcing":"Not verified"}'),
 ('rose-face-oil','Rose & Saffron Face Oil',(select id from public.categories where slug='skincare'),(select id from public.subcategories where category_id=(select id from public.categories where slug='skincare') and slug='face-oils'),'A botanical facial oil concept inspired by traditional beauty rituals.','Illustrative catalog concept only. Formula and ingredient list are not verified; this product is not offered for purchase.',1250,'INR','unavailable',true,false,false,array['skincare','sample'], '{"Record status":"Illustrative sample","Sourcing":"Not verified"}'),
 ('amla-powder','Amla Fruit Powder',(select id from public.categories where slug='herbs'),(select id from public.subcategories where category_id=(select id from public.categories where slug='herbs') and slug='single-herbs'),'A botanical ingredient included as a traditional wellness catalog concept.','Sample product record for catalog demonstration. Origin, processing, and suitability have not been verified.',650,'INR','unavailable',true,false,false,array['botanical','sample'], '{"Record status":"Illustrative sample","Sourcing":"Not verified"}'),
 ('calm-evening-tea','Evening Herbal Blend',(select id from public.categories where slug='wellness'),(select id from public.subcategories where category_id=(select id from public.categories where slug='wellness') and slug='herbal-teas'),'A caffeine-free evening blend concept for a mindful ritual.','Illustrative sample listing. Blend composition and any preparation guidance are unverified.',790,'INR','unavailable',true,false,false,array['ritual','sample'], '{"Record status":"Illustrative sample","Sourcing":"Not verified"}'),
 ('triphala-concept','Triphala Blend',(select id from public.categories where slug='medicines'),(select id from public.subcategories where category_id=(select id from public.categories where slug='medicines') and slug='churna-powders'),'A traditional botanical blend represented here as a sample listing.','No verified formulation, supplier, labeling, licence, or regulatory status. Interface demonstration only.',880,'INR','unavailable',true,false,false,array['traditional','sample'], '{"Record status":"Illustrative sample","Sourcing":"Not verified"}'),
 ('aloe-gel','Aloe Botanical Gel',(select id from public.categories where slug='skincare'),(select id from public.subcategories where category_id=(select id from public.categories where slug='skincare') and slug='moisturizers'),'A skincare concept centered on a familiar botanical.','Sample concept. The actual formulation, supplier, and quality information have not been supplied.',560,'INR','unavailable',true,false,false,array['skincare','sample'], '{"Record status":"Illustrative sample","Sourcing":"Not verified"}'),
 ('botanical-hair-oil','Botanical Hair Oil',(select id from public.categories where slug='hair-care'),(select id from public.subcategories where category_id=(select id from public.categories where slug='hair-care') and slug='hair-oils'),'A sample concept for a botanical hair-care ritual.','Illustrative listing only; actual ingredients and product specifications are not available.',720,'INR','unavailable',true,false,false,array['hair','sample'], '{"Record status":"Illustrative sample","Sourcing":"Not verified"}'),
 ('herbal-soap','Herbal Bath Bar',(select id from public.categories where slug='personal-care'),(select id from public.subcategories where category_id=(select id from public.categories where slug='personal-care') and slug='natural-soaps'),'A personal-care listing concept for the sample storefront.','No verified formulation or product detail supplied.',390,'INR','unavailable',true,false,false,array['personal-care','sample'], '{"Record status":"Illustrative sample","Sourcing":"Not verified"}'),
 ('ritual-kit','Daily Ritual Kit',(select id from public.categories where slug='kits'),(select id from public.subcategories where category_id=(select id from public.categories where slug='kits') and slug='daily-wellness-kits'),'A sample bundle concept; no items or bundle contents are confirmed.','This placeholder demonstrates kit navigation only. Contents, pricing, and product suitability are unverified.',1490,'INR','unavailable',true,false,false,array['kit','sample'], '{"Record status":"Illustrative sample","Sourcing":"Not verified"}')
on conflict(slug) do nothing;

insert into public.ingredients(name,slug,description,information_verified,is_sample) values
 ('Neem leaf (sample record)','neem-leaf-sample-record','Ingredient label from an unverified sample catalogue record.',false,true),
 ('Formula not verified','formula-not-verified','Formula not supplied in the sample catalogue.',false,true),
 ('Amla fruit (sample record)','amla-fruit-sample-record','Ingredient label from an unverified sample catalogue record.',false,true),
 ('Blend not verified','blend-not-verified','Blend composition not supplied in the sample catalogue.',false,true),
 ('Contents not verified','contents-not-verified','Bundle contents not supplied in the sample catalogue.',false,true)
on conflict(name) do nothing;

insert into public.product_ingredients(product_id,ingredient_id,display_order,ingredient_statement)
select p.id,i.id,1,i.name from (values
 ('neem-powder','Neem leaf (sample record)'),('rose-face-oil','Formula not verified'),('amla-powder','Amla fruit (sample record)'),('calm-evening-tea','Blend not verified'),('triphala-concept','Blend not verified'),('aloe-gel','Formula not verified'),('botanical-hair-oil','Formula not verified'),('herbal-soap','Formula not verified'),('ritual-kit','Contents not verified')
) v(product_slug,ingredient_name)
join public.products p on p.slug=v.product_slug join public.ingredients i on i.name=v.ingredient_name
on conflict(product_id,ingredient_id) do nothing;

insert into public.product_safety_information(product_id,safety_summary,allergens,contraindications,usage_instructions,information_verified) values
 ((select id from public.products where slug='neem-powder'),'No verified usage, allergy, or contraindication data supplied. This sample is not recommended for use.',array['Not verified'],'No verified contraindications supplied. This sample is not recommended for use.','Not verified.',false),
 ((select id from public.products where slug='rose-face-oil'),'Formula and allergen information are unverified. Not recommended for use.',array['Not verified'],'Formula and allergy risks are not verified.','Not verified.',false),
 ((select id from public.products where slug='amla-powder'),'No verified dosage or safety data supplied. Do not infer suitability from traditional use.',array['Not verified'],'No verified contraindications supplied.','Not verified.',false),
 ((select id from public.products where slug='calm-evening-tea'),'Ingredients, allergens, interactions, and pregnancy considerations are unknown. Not available for real purchase.',array['Not verified'],'Safety and interactions are unknown.','Not verified.',false),
 ((select id from public.products where slug='triphala-concept'),'No use or dosage guidance is provided. This unverified sample is not an approved medicine listing and is not for sale.',array['Not verified'],'No verified formulation or safety information.','Not verified.',false),
 ((select id from public.products where slug='aloe-gel'),'No verified ingredient or allergen information supplied. Not recommended for use.',array['Not verified'],'No verified formulation or safety information.','Not verified.',false),
 ((select id from public.products where slug='botanical-hair-oil'),'Ingredients, allergens, and safety data are unverified. Not recommended for use.',array['Not verified'],'No verified formulation or safety information.','Not verified.',false),
 ((select id from public.products where slug='herbal-soap'),'Ingredients, allergens, and safety data are unverified. Not recommended for use.',array['Not verified'],'No verified formulation or safety information.','Not verified.',false),
 ((select id from public.products where slug='ritual-kit'),'Bundle contents and safety information are unknown. Not available for purchase.',array['Not verified'],'Bundle contents and safety are unknown.','Not verified.',false)
on conflict(product_id) do nothing;

insert into public.product_images(product_id,image_url,alt_text,display_order,is_primary)
select p.id,'https://images.unsplash.com/'||v.image_ref||'?auto=format&fit=crop&w=900&q=85',p.name||' sample catalogue image',1,true
from (values
 ('neem-powder','photo-1608571423902-eed4a5ad8108'),('rose-face-oil','photo-1608248543803-ba4f8c70ae0b'),('amla-powder','photo-1470252649378-9c29740c9fa8'),('calm-evening-tea','photo-1547887538-e3a2f32cb1cc'),('triphala-concept','photo-1608571423902-eed4a5ad8108'),('aloe-gel','photo-1608248543803-ba4f8c70ae0b'),('botanical-hair-oil','photo-1527799820374-dcf8d9d4a388'),('herbal-soap','photo-1608248543803-ba4f8c70ae0b'),('ritual-kit','photo-1608571423902-eed4a5ad8108')
) v(product_slug,image_ref) join public.products p on p.slug=v.product_slug
where not exists(select 1 from public.product_images pi where pi.product_id=p.id and pi.is_primary);
commit;
