import {NextResponse} from "next/server";
import {getSupabasePublicConfig} from "@/lib/supabase/config";
import {getServerSupabaseClient} from "@/lib/supabase/server";

export async function GET(){
 if(!getSupabasePublicConfig())return NextResponse.json({error:"Product catalog is not configured."},{status:503});
 const client=await getServerSupabaseClient();
 if(!client)return NextResponse.json({error:"Product catalog is not configured."},{status:503});
 const {data,error}=await client.from("categories").select("id,name,slug,description,image_ref,display_order,subcategories(id,name,slug,display_order,published)").eq("published",true).order("display_order");
 if(error)return NextResponse.json({error:"Product categories are unavailable. Check the database migrations."},{status:503});
 const categories=(data||[]).map(category=>({...category,subcategories:(category.subcategories||[]).filter((subcategory:{published:boolean})=>subcategory.published)}));
 return NextResponse.json({categories});
}
