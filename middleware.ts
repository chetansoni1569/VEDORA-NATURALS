import {createServerClient} from "@supabase/ssr";
import {NextResponse,type NextRequest} from "next/server";
import {getSupabasePublicConfig} from "@/lib/supabase/config";
export async function middleware(request:NextRequest){
 const config=getSupabasePublicConfig();if(!config)return NextResponse.next({request});
 let response=NextResponse.next({request});
 const supabase=createServerClient(config.url,config.key,{
  cookies:{
   getAll(){return request.cookies.getAll()},
   setAll(cookiesToSet){
    for(const {name,value} of cookiesToSet)request.cookies.set(name,value);
    response=NextResponse.next({request});
    for(const {name,value,options} of cookiesToSet)response.cookies.set(name,value,options);
   }
  }
 });
 // getUser performs a server-verified session lookup and refreshes auth cookies.
 await supabase.auth.getUser();
 return response;
}
export const config={matcher:["/((?!_next/static|_next/image|favicon.ico|.*\\.(?:svg|png|jpg|jpeg|gif|webp)$).*)"]};
