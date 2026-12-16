"use client";
import {createBrowserClient} from "@supabase/ssr";
import {getSupabasePublicConfig} from "@/lib/supabase/config";
import type {SupabaseClient} from "@supabase/supabase-js";
let client:SupabaseClient|null|undefined;
export function getBrowserSupabaseClient(){
 if(client!==undefined)return client;
 const config=getSupabasePublicConfig();
 client=config?createBrowserClient(config.url,config.key):null;
 return client;
}
