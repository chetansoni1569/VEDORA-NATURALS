import {NextResponse} from "next/server";
import {getSupabasePublicConfig} from "@/lib/supabase/config";
import {getServerSupabaseClient} from "@/lib/supabase/server";
import {hydrateCatalogProducts} from "@/lib/supabase/catalog";

export async function GET(_request:Request,{params}:{params:Promise<{slug:string}>}){
 if(!getSupabasePublicConfig())return NextResponse.json({error:"Product catalog is not configured."},{status:503});
 const {slug}=await params;
 if(!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(slug))return NextResponse.json({error:"Product was not found."},{status:404});
 const client=await getServerSupabaseClient();
 if(!client)return NextResponse.json({error:"Product catalog is not configured."},{status:503});
 const {data,error}=await client.from("products").select("id,slug,name,category_id,subcategory_id,description,details,price,availability,is_sample,information_verified,published,tags,specifications").eq("slug",slug).eq("published",true).eq("availability","available").eq("is_sample",false).eq("information_verified",true).maybeSingle();
 if(error)return NextResponse.json({error:"Product details are unavailable."},{status:503});
 if(!data)return NextResponse.json({error:"Product was not found or is not currently available."},{status:404});
 const hydrated=await hydrateCatalogProducts(client,[data]);
 if(!hydrated.ok)return NextResponse.json({error:"Product details could not be loaded."},{status:503});
 return NextResponse.json({product:hydrated.products[0]});
}
