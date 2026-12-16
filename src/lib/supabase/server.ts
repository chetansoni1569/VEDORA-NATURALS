import {createServerClient} from "@supabase/ssr";
import {cookies} from "next/headers";
import {getSupabasePublicConfig} from "@/lib/supabase/config";
import type {User} from "@supabase/supabase-js";
export async function getServerSupabaseClient(){
 const config=getSupabasePublicConfig();if(!config)return null;
 const cookieStore=await cookies();
 return createServerClient(config.url,config.key,{
  cookies:{
   getAll(){return cookieStore.getAll()},
   setAll(cookiesToSet){try{for(const {name,value,options} of cookiesToSet)cookieStore.set(name,value,options)}catch{/* Server Components cannot write cookies; middleware refreshes sessions. */}}
  }
 });
}
export async function getAuthenticatedSupabaseUser():Promise<{client:NonNullable<Awaited<ReturnType<typeof getServerSupabaseClient>>>;user:User}|null>{
 const client=await getServerSupabaseClient();if(!client)return null;
 const {data,error}=await client.auth.getUser();if(error||!data.user)return null;
 return {client,user:data.user};
}
