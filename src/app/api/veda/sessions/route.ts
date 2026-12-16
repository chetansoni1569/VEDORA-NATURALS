import {NextRequest,NextResponse} from "next/server";
import {getAuthenticatedSupabaseUser} from "@/lib/supabase/server";
import {getSupabasePublicConfig} from "@/lib/supabase/config";
export const runtime="nodejs";
export async function GET(){
 if(!getSupabasePublicConfig())return NextResponse.json({error:"Supabase is not configured."},{status:503});
 const auth=await getAuthenticatedSupabaseUser();if(!auth)return NextResponse.json({error:"Sign in to view private conversations."},{status:401});
 const {data,error}=await auth.client.from("chat_sessions").select("id,title,created_at,updated_at").order("updated_at",{ascending:false}).limit(50);
 if(error)return NextResponse.json({error:"Conversation history is unavailable."},{status:503});
 return NextResponse.json({sessions:data||[]});
}
export async function POST(request:NextRequest){
 if(!getSupabasePublicConfig())return NextResponse.json({error:"Supabase is not configured."},{status:503});
 const auth=await getAuthenticatedSupabaseUser();if(!auth)return NextResponse.json({error:"Sign in before saving a conversation."},{status:401});
 let body:unknown;try{body=await request.json()}catch{return NextResponse.json({error:"Invalid request body."},{status:400})}
 if(!body||typeof body!=="object"||(body as {consent?:unknown}).consent!==true)return NextResponse.json({error:"Explicit consent is required to save a conversation."},{status:400});
 const title=typeof (body as {title?:unknown}).title==="string"?(body as {title:string}).title.trim().slice(0,160):"VEDA AI conversation";
 const {data,error}=await auth.client.from("chat_sessions").insert({user_id:auth.user.id,title:title||"VEDA AI conversation",persistence_consent_at:new Date().toISOString()}).select("id,title,created_at").single();
 if(error)return NextResponse.json({error:"Conversation could not be saved. Check database migrations and your account."},{status:503});
 return NextResponse.json({session:data}, {status:201});
}
