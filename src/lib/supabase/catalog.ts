import {isVerifiedAvailableProduct,type Product} from "@/lib/products";
import {getServerSupabaseClient} from "@/lib/supabase/server";

type ServerClient=NonNullable<Awaited<ReturnType<typeof getServerSupabaseClient>>>;
type ProductRow={id:string;slug:string;name:string;category_id:string;subcategory_id:string|null;description:string;details:string;price:number|string;availability:string;is_sample:boolean;information_verified:boolean;published:boolean;tags:string[];specifications:Record<string,string>};

export async function hydrateCatalogProducts(client:ServerClient,rows:ProductRow[]):Promise<{ok:true;products:Product[]}|{ok:false}> {
 const ids=rows.map(row=>row.id);
 if(!ids.length)return {ok:true,products:[]};
 const [categories,subcategories,ingredients,safety,images]=await Promise.all([
  client.from("categories").select("id,name,slug").in("id",[...new Set(rows.map(row=>row.category_id))]),
  client.from("subcategories").select("id,name").in("id",[...new Set(rows.map(row=>row.subcategory_id).filter((id):id is string=>Boolean(id)))]),
  client.from("product_ingredients").select("product_id,display_order,ingredient_statement,ingredients(name,information_verified)").in("product_id",ids).order("display_order"),
  client.from("product_safety_information").select("product_id,safety_summary,allergens,contraindications,usage_instructions,information_verified").in("product_id",ids),
  client.from("product_images").select("product_id,image_url,storage_path,alt_text,is_primary,display_order").in("product_id",ids).order("is_primary",{ascending:false}).order("display_order")
 ]);
 if(categories.error||subcategories.error||ingredients.error||safety.error||images.error)return {ok:false};
 const categoryById=new Map((categories.data||[]).map(item=>[item.id,item]));
 const subcategoryById=new Map((subcategories.data||[]).map(item=>[item.id,item]));
 const products=await Promise.all(rows.map(async row=>{
  const productIngredients=(ingredients.data||[]).filter(item=>item.product_id===row.id).flatMap(item=>{
   const ingredient=Array.isArray(item.ingredients)?item.ingredients[0]:item.ingredients;
   if(!ingredient?.information_verified)return [];
   return [item.ingredient_statement||ingredient.name];
  });
  const safetyInfo=(safety.data||[]).find(item=>item.product_id===row.id);
  const productImages=await Promise.all((images.data||[]).filter(item=>item.product_id===row.id).map(async image=>{
   let url=image.image_url||"";
   if(!url&&image.storage_path){
    const {data,error}=await client.storage.from("product-images").createSignedUrl(image.storage_path,900);
    if(!error)url=data.signedUrl;
   }
   return {url,alt:image.alt_text,primary:image.is_primary};
  }));
  const category=categoryById.get(row.category_id);
  const subcategory=row.subcategory_id?subcategoryById.get(row.subcategory_id):null;
  const product:Product={
   id:row.id,slug:row.slug,name:row.name,category:category?.name||"",subcategory:subcategory?.name||"",
   description:row.description,details:row.details,price:Number(row.price),image:productImages.find(image=>image.primary&&image.url)?.url||productImages.find(image=>image.url)?.url||"",
   ingredients:productIngredients,tags:row.tags||[],availability:row.availability,sample:row.is_sample,published:row.published,
   safety:safetyInfo?.safety_summary||"Product safety details have not been supplied.",allergens:safetyInfo?.allergens||[],usage:safetyInfo?.usage_instructions||undefined,
   specifications:row.specifications||{},informationVerified:row.information_verified,safetyVerified:Boolean(safetyInfo?.information_verified)
  };
  return product;
 }));
 return {ok:true,products};
}

export async function getWellnessCatalogProducts(categorySlug:string,tags:string[]):Promise<Product[]>{
 const client=await getServerSupabaseClient();if(!client)return [];
 const {data,error}=await client.rpc("search_products",{search_query:null,category_slug:categorySlug,subcategory_slug:null,available_only:true,result_limit:100});
 if(error)throw new Error(`Catalog recommendation query failed (${error.code||"database_error"}).`);
 const hydrated=await hydrateCatalogProducts(client,data||[]);
 if(!hydrated.ok)throw new Error("Catalog recommendation details could not be loaded.");
 return hydrated.products.filter(product=>isVerifiedAvailableProduct(product)&&tags.some(tag=>product.tags.includes(tag)));
}

export async function searchVerifiedCatalogProducts(query:string,limit=8):Promise<Product[]>{
 const client=await getServerSupabaseClient();if(!client)return [];
 const {data,error}=await client.rpc("search_products",{search_query:query.trim().slice(0,120)||null,category_slug:null,subcategory_slug:null,available_only:true,result_limit:Math.max(1,Math.min(limit,20))});
 if(error)throw new Error(`Catalog product search failed (${error.code||"database_error"}).`);
 const hydrated=await hydrateCatalogProducts(client,data||[]);if(!hydrated.ok)throw new Error("Catalog product details could not be loaded.");
 return hydrated.products.filter(isVerifiedAvailableProduct).slice(0,limit);
}
