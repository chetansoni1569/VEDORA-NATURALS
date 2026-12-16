import {NextResponse} from "next/server";
import {getSupabasePublicConfig} from "@/lib/supabase/config";
import {getServerSupabaseClient} from "@/lib/supabase/server";
export async function POST(){
 if(!getSupabasePublicConfig())return NextResponse.json({error:"Supabase is not configured."},{status:503});
 const client=await getServerSupabaseClient();if(!client)return NextResponse.json({error:"Supabase is not configured."},{status:503});
 const {error}=await client.auth.signOut();if(error)return NextResponse.json({error:"Sign out could not be completed."},{status:503});
 return NextResponse.json({ok:true});
}
