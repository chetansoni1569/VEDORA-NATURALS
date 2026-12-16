import {NextRequest,NextResponse} from "next/server";
import {hydrateCatalogProducts} from "@/lib/supabase/catalog";
import {getSupabasePublicConfig} from "@/lib/supabase/config";
import {getAuthenticatedSupabaseUser} from "@/lib/supabase/server";

export const runtime="nodejs";
type Auth=NonNullable<Awaited<ReturnType<typeof getAuthenticatedSupabaseUser>>>;
async function readCart(auth:Auth){
 const {data:cart,error:cartError}=await auth.client.from("carts").select("id").eq("user_id",auth.user.id).maybeSingle();
 if(cartError)return {error:true as const};
 if(!cart)return {error:false as const,items:[]};
 const {data:items,error}=await auth.client.from("cart_items").select("id,product_id,quantity").eq("cart_id",cart.id);
 if(error)return {error:true as const};
 const ids=(items||[]).map(item=>item.product_id);
 if(!ids.length)return {error:false as const,items:[]};
 const {data:products,error:productError}=await auth.client.from("products").select("id,slug,name,category_id,subcategory_id,description,details,price,availability,is_sample,information_verified,published,tags,specifications").in("id",ids).eq("published",true).eq("availability","available").eq("is_sample",false).eq("information_verified",true);
 if(productError)return {error:true as const};
 const hydrated=await hydrateCatalogProducts(auth.client,products||[]);
 if(!hydrated.ok)return {error:true as const};
 const productById=new Map(hydrated.products.map(product=>[product.id,product]));
 return {error:false as const,items:(items||[]).flatMap(item=>{const product=productById.get(item.product_id);return product?[{id:item.product_id,qty:item.quantity,product}]:[]})};
}
async function getAuth(){
 if(!getSupabasePublicConfig())return {response:NextResponse.json({error:"Supabase is not configured."},{status:503})};
 const auth=await getAuthenticatedSupabaseUser();
 if(!auth)return {response:NextResponse.json({error:"Sign in to use a saved cart."},{status:401})};
 return {auth};
}
export async function GET(){
 const result=await getAuth();if("response" in result)return result.response;
 const cart=await readCart(result.auth);if(cart.error)return NextResponse.json({error:"Saved cart could not be loaded."},{status:503});
 return NextResponse.json({authenticated:true,items:cart.items});
}
export async function POST(request:NextRequest){
 const result=await getAuth();if("response" in result)return result.response;
 let body:unknown;try{body=await request.json()}catch{return NextResponse.json({error:"Invalid cart request."},{status:400})}
 if(!body||typeof body!=="object")return NextResponse.json({error:"Invalid cart request."},{status:400});
 const input=body as {productId?:unknown;quantity?:unknown};
 if(typeof input.productId!=="string"||!/^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/i.test(input.productId)||!Number.isInteger(input.quantity)||Number(input.quantity)<1||Number(input.quantity)>99)return NextResponse.json({error:"Choose an available product and quantity from 1 to 99."},{status:400});
 const auth=result.auth;
 const {data:product,error:productError}=await auth.client.from("products").select("id").eq("id",input.productId).eq("published",true).eq("availability","available").eq("is_sample",false).eq("information_verified",true).maybeSingle();
 if(productError)return NextResponse.json({error:"Product availability could not be verified."},{status:503});
 if(!product)return NextResponse.json({error:"This product is unavailable and cannot be added to your cart."},{status:409});
 const {data:cart,error:cartError}=await auth.client.from("carts").upsert({user_id:auth.user.id},{onConflict:"user_id"}).select("id").single();
 if(cartError||!cart)return NextResponse.json({error:"Saved cart could not be created."},{status:503});
 const {data:existing,error:existingError}=await auth.client.from("cart_items").select("quantity").eq("cart_id",cart.id).eq("product_id",product.id).maybeSingle();
 if(existingError)return NextResponse.json({error:"Saved cart item could not be loaded."},{status:503});
 const quantity=Math.min(99,Number(input.quantity)+(existing?.quantity||0));
 const {error:saveError}=await auth.client.from("cart_items").upsert({cart_id:cart.id,product_id:product.id,quantity},{onConflict:"cart_id,product_id"});
 if(saveError)return NextResponse.json({error:"Product could not be added to your saved cart."},{status:503});
 const updated=await readCart(auth);if(updated.error)return NextResponse.json({error:"Product was saved, but the updated cart could not be loaded."},{status:503});
 return NextResponse.json({authenticated:true,items:updated.items});
}
export async function PATCH(request:NextRequest){
 const result=await getAuth();if("response" in result)return result.response;
 let body:unknown;try{body=await request.json()}catch{return NextResponse.json({error:"Invalid cart request."},{status:400})}
 if(!body||typeof body!=="object")return NextResponse.json({error:"Invalid cart request."},{status:400});
 const input=body as {productId?:unknown;quantity?:unknown};
 if(typeof input.productId!=="string"||!/^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/i.test(input.productId)||!Number.isInteger(input.quantity)||Number(input.quantity)<0||Number(input.quantity)>99)return NextResponse.json({error:"Cart quantity must be from 0 to 99."},{status:400});
 const auth=result.auth;
 const {data:cart,error:cartError}=await auth.client.from("carts").select("id").eq("user_id",auth.user.id).maybeSingle();
 if(cartError)return NextResponse.json({error:"Saved cart could not be loaded."},{status:503});
 if(!cart)return NextResponse.json({authenticated:true,items:[]});
 const mutation=Number(input.quantity)===0
  ?await auth.client.from("cart_items").delete().eq("cart_id",cart.id).eq("product_id",input.productId)
  :await auth.client.from("cart_items").update({quantity:Number(input.quantity)}).eq("cart_id",cart.id).eq("product_id",input.productId);
 if(mutation.error)return NextResponse.json({error:"Saved cart could not be updated."},{status:503});
 const updated=await readCart(auth);if(updated.error)return NextResponse.json({error:"Updated cart could not be loaded."},{status:503});
 return NextResponse.json({authenticated:true,items:updated.items});
}
export async function DELETE(request:NextRequest){
 const result=await getAuth();if("response" in result)return result.response;
 let body:unknown;try{body=await request.json()}catch{return NextResponse.json({error:"Invalid cart request."},{status:400})}
 if(!body||typeof body!=="object"||typeof (body as {productId?:unknown}).productId!=="string"||!/^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/i.test((body as {productId:string}).productId))return NextResponse.json({error:"A valid product ID is required."},{status:400});
 const productId=(body as {productId:string}).productId;
 const {data:cart,error:cartError}=await result.auth.client.from("carts").select("id").eq("user_id",result.auth.user.id).maybeSingle();
 if(cartError)return NextResponse.json({error:"Saved cart could not be loaded."},{status:503});
 if(cart){const {error}=await result.auth.client.from("cart_items").delete().eq("cart_id",cart.id).eq("product_id",productId);if(error)return NextResponse.json({error:"Cart item could not be removed."},{status:503});}
 const updated=await readCart(result.auth);if(updated.error)return NextResponse.json({error:"Updated cart could not be loaded."},{status:503});
 return NextResponse.json({authenticated:true,items:updated.items});
}
