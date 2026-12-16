import {NextRequest,NextResponse} from "next/server";
import {createServerClient} from "@supabase/ssr";
import {getSupabasePublicConfig} from "@/lib/supabase/config";

function safeNextPath(value:string|null){return value&&value.startsWith("/")&&!value.startsWith("//")&&!value.includes("\\")?value:"/account";}
export async function GET(request:NextRequest){
 const config=getSupabasePublicConfig();
 if(!config)return NextResponse.redirect(new URL("/account?auth_error=not_configured",request.url));
 const code=request.nextUrl.searchParams.get("code");
 if(!code)return NextResponse.redirect(new URL("/account?auth_error=missing_code",request.url));
 const destination=new URL(safeNextPath(request.nextUrl.searchParams.get("next")),request.url);
 const response=NextResponse.redirect(destination);
 const supabase=createServerClient(config.url,config.key,{cookies:{getAll:()=>request.cookies.getAll(),setAll(cookies){for(const cookie of cookies){request.cookies.set(cookie.name,cookie.value);response.cookies.set(cookie.name,cookie.value,cookie.options);}}}});
 const {error}=await supabase.auth.exchangeCodeForSession(code);
 if(error)return NextResponse.redirect(new URL("/account?auth_error=callback_failed",request.url));
 return response;
}
