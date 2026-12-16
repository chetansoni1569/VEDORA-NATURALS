import {NextResponse} from "next/server";
import {getSupabasePublicConfig} from "@/lib/supabase/config";
import {getServerSupabaseClient} from "@/lib/supabase/server";
export async function GET(){
 if(!getSupabasePublicConfig())return NextResponse.json({configured:false,authenticated:false});
 const client=await getServerSupabaseClient();if(!client)return NextResponse.json({configured:false,authenticated:false});
 const {data,error}=await client.auth.getUser();if(error)return NextResponse.json({configured:true,authenticated:false});
 return NextResponse.json({configured:true,authenticated:Boolean(data.user),user:data.user?{id:data.user.id,email:data.user.email}:null});
}
