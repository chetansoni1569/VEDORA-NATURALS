import {NextResponse} from "next/server";
import {getSupabasePublicConfig} from "@/lib/supabase/config";
import {getServerSupabaseClient} from "@/lib/supabase/server";
export const runtime="nodejs";
export async function GET(){
 if(!getSupabasePublicConfig())return NextResponse.json({ok:false,configured:false,error:"Supabase credentials are not configured on this server."},{status:503});
 const supabase=await getServerSupabaseClient();if(!supabase)return NextResponse.json({ok:false,configured:false,error:"Supabase client could not be created."},{status:503});
 const [{error:dbError,count:catalogRows},{data:userData,error:authError}]=await Promise.all([supabase.from("products").select("id",{count:"exact"}).limit(1),supabase.auth.getUser()]);
 const authStatus=authError?.name==="AuthSessionMissingError"||authError?.status===401?"available (signed out)":authError?"unavailable":"authenticated";
 if(dbError)return NextResponse.json({ok:false,configured:true,database:"unavailable",auth:authStatus,error:dbError.code==="42P01"||dbError.code==="PGRST205"?"Supabase is reachable, but the VEDORA migrations are not applied yet.":"Supabase database request failed."},{status:503});
 return NextResponse.json({ok:true,configured:true,database:"connected",catalogRows:catalogRows??0,auth:authStatus,userAuthenticated:Boolean(userData.user)});
}
