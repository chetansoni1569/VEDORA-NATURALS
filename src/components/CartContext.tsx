"use client";
import {createContext,useCallback,useContext,useEffect,useRef,useState} from "react";
import type {Product} from "@/lib/products";
import {isPublicCatalogProduct} from "@/lib/products";
import {getBrowserSupabaseClient} from "@/lib/supabase/client";

type Line={id:string;qty:number;product:Product;demo?:boolean};
type CartApi={items:Line[];add:(product:Product)=>Promise<boolean>;change:(id:string,delta:number)=>Promise<void>;remove:(id:string)=>Promise<void>;count:number;error:string|null;clearError:()=>void;ready:boolean};
const CartContext=createContext<CartApi|null>(null);
const storageKey="vedora-cart";
function readGuestCart():Line[]{
 try{
  const value=JSON.parse(localStorage.getItem(storageKey)||"[]");
  return Array.isArray(value)?value.filter((item):item is Line=>Boolean(item&&typeof item.id==="string"&&Number.isInteger(item.qty)&&item.qty>0&&item.product&&isPublicCatalogProduct(item.product))):[];
 }catch{return []}
}
export function CartProvider({children}:{children:React.ReactNode}){
 const [items,setItems]=useState<Line[]>([]),[demoItems,setDemoItems]=useState<Line[]>([]),[ready,setReady]=useState(false),[error,setError]=useState<string|null>(null);
 const remote=useRef(false),itemsRef=useRef<Line[]>([]),demoItemsRef=useRef<Line[]>([]);
 const update=(next:Line[])=>{itemsRef.current=next;setItems(next);if(!remote.current)try{localStorage.setItem(storageKey,JSON.stringify(next))}catch{setError("Your guest cart could not be saved in this browser.")}};
 const updateDemo=useCallback((next:Line[])=>{demoItemsRef.current=next;setDemoItems(next)},[]);
 const acceptRemote=(data:unknown)=>{
  if(!data||typeof data!=="object"||!Array.isArray((data as {items?:unknown}).items))return false;
  const valid=(data as {items:unknown[]}).items.filter((item):item is Line=>Boolean(item&&typeof item==="object"&&typeof (item as Line).id==="string"&&Number.isInteger((item as Line).qty)&&(item as Line).product&&isPublicCatalogProduct((item as Line).product)));
  remote.current=true;itemsRef.current=valid;setItems(valid);try{localStorage.removeItem(storageKey)}catch{}return true;
 };
 const syncRemote=useCallback(async(guest=readGuestCart())=>{
  try{
   const response=await fetch("/api/cart",{cache:"no-store"});
   if(!response.ok)return false;
   const data=await response.json();
   if(data.authenticated!==true)return false;
   remote.current=true;
   for(const line of guest){await fetch("/api/cart",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({productId:line.id,quantity:line.qty})});}
   const latest=await fetch("/api/cart",{cache:"no-store"});
   if(!latest.ok)return false;
   return acceptRemote(await latest.json());
  }catch{return false}
 },[]);
 useEffect(()=>{
  const guest=readGuestCart();itemsRef.current=guest;setItems(guest);setReady(true);
  void syncRemote(guest);
  const supabase=getBrowserSupabaseClient();
  const subscription=supabase?.auth.onAuthStateChange((event,session)=>{
   if(event==="SIGNED_IN"&&session)void syncRemote(readGuestCart());
   if(event==="SIGNED_OUT"){remote.current=false;update(readGuestCart());}
  }).data.subscription;
  return ()=>subscription?.unsubscribe();
 },[syncRemote]);
 const add=useCallback(async(product:Product):Promise<boolean>=>{
  setError(null);
  if(product.sample){const existing=demoItemsRef.current.find(item=>item.id===product.id);updateDemo(existing?demoItemsRef.current.map(item=>item.id===product.id?{...item,qty:Math.min(99,item.qty+1)}:item):[...demoItemsRef.current,{id:product.id,qty:1,product,demo:true}]);return true;}
  if(!isPublicCatalogProduct(product)){setError("This product is not verified and available for purchase.");return false;}
  if(remote.current){
   try{const response=await fetch("/api/cart",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({productId:product.id,quantity:1})});const data=await response.json();if(!response.ok)throw new Error(data.error||"Product could not be added.");if(!acceptRemote(data))throw new Error("Saved cart response was invalid.");return true;}
   catch(cause){setError(cause instanceof Error?cause.message:"Saved cart is unavailable.");return false;}
  }
  const existing=itemsRef.current.find(item=>item.id===product.id);
  update(existing?itemsRef.current.map(item=>item.id===product.id?{...item,qty:Math.min(99,item.qty+1)}:item):[...itemsRef.current,{id:product.id,qty:1,product}]);
  return true;
 },[updateDemo]);
 const change=useCallback(async(id:string,delta:number)=>{
  setError(null);
  if(demoItemsRef.current.some(item=>item.id===id)){updateDemo(demoItemsRef.current.map(item=>item.id===id?{...item,qty:Math.min(99,item.qty+delta)}:item).filter(item=>item.qty>0));return;}
  if(remote.current){
   const line=itemsRef.current.find(item=>item.id===id);if(!line)return;
   try{const response=await fetch("/api/cart",{method:"PATCH",headers:{"Content-Type":"application/json"},body:JSON.stringify({productId:id,quantity:Math.max(0,Math.min(99,line.qty+delta))})});const data=await response.json();if(!response.ok)throw new Error(data.error||"Saved cart could not be updated.");acceptRemote(data);}
   catch(cause){setError(cause instanceof Error?cause.message:"Saved cart is unavailable.");}
   return;
  }
  update(itemsRef.current.map(item=>item.id===id?{...item,qty:Math.min(99,item.qty+delta)}:item).filter(item=>item.qty>0));
 },[updateDemo]);
 const remove=useCallback(async(id:string)=>{
  setError(null);
  if(demoItemsRef.current.some(item=>item.id===id)){updateDemo(demoItemsRef.current.filter(item=>item.id!==id));return;}
  if(remote.current){
   try{const response=await fetch("/api/cart",{method:"DELETE",headers:{"Content-Type":"application/json"},body:JSON.stringify({productId:id})});const data=await response.json();if(!response.ok)throw new Error(data.error||"Cart item could not be removed.");acceptRemote(data);}
   catch(cause){setError(cause instanceof Error?cause.message:"Saved cart is unavailable.");}
   return;
  }
  update(itemsRef.current.filter(item=>item.id!==id));
 },[updateDemo]);
 const allItems=[...items,...demoItems];
 const value={items:allItems,add,change,remove,count:allItems.reduce((sum,item)=>sum+item.qty,0),error,clearError:()=>setError(null),ready};
 return <CartContext.Provider value={value}>{children}</CartContext.Provider>;
}
export function useCart(){const context=useContext(CartContext);if(!context)throw new Error("Cart must be rendered within CartProvider");return context;}
