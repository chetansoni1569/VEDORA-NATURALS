import {NextRequest,NextResponse} from "next/server";
import {getAuthenticatedSupabaseUser} from "@/lib/supabase/server";
import {getSupabasePublicConfig} from "@/lib/supabase/config";

export async function GET(){
 if(!getSupabasePublicConfig())return NextResponse.json({error:"Supabase is not configured."},{status:503});
 const auth=await getAuthenticatedSupabaseUser();if(!auth)return NextResponse.json({error:"Sign in to view your profile."},{status:401});
 const {data,error}=await auth.client.from("profiles").select("id,display_name,locale,created_at,updated_at").eq("id",auth.user.id).maybeSingle();
 if(error)return NextResponse.json({error:"Profile could not be loaded. Check the database migrations."},{status:503});
 return NextResponse.json({profile:data});
}
export async function PATCH(request:NextRequest){
 if(!getSupabasePublicConfig())return NextResponse.json({error:"Supabase is not configured."},{status:503});
 const auth=await getAuthenticatedSupabaseUser();if(!auth)return NextResponse.json({error:"Sign in to update your profile."},{status:401});
 let body:unknown;try{body=await request.json()}catch{return NextResponse.json({error:"Invalid profile request."},{status:400})}
 if(!body||typeof body!=="object")return NextResponse.json({error:"Invalid profile request."},{status:400});
 const input=body as {displayName?:unknown;locale?:unknown};
 if(typeof input.displayName!=="string"||input.displayName.trim().length>100||typeof input.locale!=="string"||!/^[a-z]{2}(?:-[A-Z]{2})?$/.test(input.locale))return NextResponse.json({error:"Provide a display name up to 100 characters and a valid locale."},{status:400});
 const {data,error}=await auth.client.from("profiles").update({display_name:input.displayName.trim(),locale:input.locale}).eq("id",auth.user.id).select("id,display_name,locale,created_at,updated_at").maybeSingle();
 if(error)return NextResponse.json({error:"Profile could not be saved."},{status:503});
 if(!data)return NextResponse.json({error:"Your profile is not ready yet. Sign out and sign in again after the auth profile trigger is available."},{status:409});
 return NextResponse.json({profile:data});
}
