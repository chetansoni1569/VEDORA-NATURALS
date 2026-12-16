import {NextRequest,NextResponse} from "next/server";
import {getSupabasePublicConfig} from "@/lib/supabase/config";
import {getServerSupabaseClient} from "@/lib/supabase/server";
import {hydrateCatalogProducts} from "@/lib/supabase/catalog";
export const runtime="nodejs";
const slugPattern=/^[a-z0-9]+(?:-[a-z0-9]+)*$/;
export async function GET(request:NextRequest){
 if(!getSupabasePublicConfig())return NextResponse.json({error:"Supabase catalogue is not configured. The existing local demo catalogue remains active."},{status:503});
 const params=request.nextUrl.searchParams,query=(params.get("q")||"").trim().slice(0,120),category=params.get("category"),subcategory=params.get("subcategory");
 if(category&&!slugPattern.test(category)||subcategory&&!slugPattern.test(subcategory))return NextResponse.json({error:"Invalid category filter."},{status:400});
 const supabase=await getServerSupabaseClient();if(!supabase)return NextResponse.json({error:"Supabase client is unavailable."},{status:503});
 const {data:rows,error}=await supabase.rpc("search_products",{search_query:query||null,category_slug:category||null,subcategory_slug:subcategory||null,available_only:true,result_limit:30});
 if(error)return NextResponse.json({error:"Supabase product search is unavailable. Check migrations and database logs."},{status:503});
 const ids=(rows||[]).map((p:{id:string})=>p.id);if(!ids.length)return NextResponse.json({products:[],count:0});
 const hydrated=await hydrateCatalogProducts(supabase,rows||[]);
 if(!hydrated.ok)return NextResponse.json({error:"Supabase catalogue details could not be loaded."},{status:503});
 const products=hydrated.products;
 return NextResponse.json({products,count:products.length});
}
