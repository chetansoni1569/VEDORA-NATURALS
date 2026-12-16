"use client";
import {FormEvent,useEffect,useState} from "react";
import Link from "next/link";
import {getBrowserSupabaseClient} from "@/lib/supabase/client";
type Session={id:string;title:string;updated_at:string};
type Message={id:string;role:string;content:string;image_attached:boolean};
type Profile={display_name:string;locale:string};
export default function AccountPage(){
 const [email,setEmail]=useState(""),[signedIn,setSignedIn]=useState(false),[configured,setConfigured]=useState(false),[sessions,setSessions]=useState<Session[]>([]),[selected,setSelected]=useState<Session|null>(null),[messages,setMessages]=useState<Message[]>([]),[status,setStatus]=useState("Loading account…"),[busy,setBusy]=useState(false),[profile,setProfile]=useState<Profile>({display_name:"",locale:"en"});
 async function load(){
  try{
   const who=await fetch("/api/auth/user").then(response=>response.json());setConfigured(Boolean(who.configured));setSignedIn(Boolean(who.authenticated));
   if(!who.configured){setStatus("Supabase account features are not configured yet.");return;}
   if(!who.authenticated){setStatus("Sign in to view or delete your private VEDA history.");return;}
   const [history,profileResult]=await Promise.all([fetch("/api/veda/sessions").then(response=>response.json()),fetch("/api/account/profile").then(response=>response.json())]);
   if(Array.isArray(history.sessions)){setSessions(history.sessions);setStatus(history.sessions.length?"Your saved conversations":"No saved conversations yet.");}
   else setStatus(history.error||"Conversation history is unavailable.");
   if(profileResult.profile)setProfile({display_name:profileResult.profile.display_name||"",locale:profileResult.profile.locale||"en"});
   else if(profileResult.error)setStatus(profileResult.error);
  }catch{setStatus("Account service is temporarily unavailable.");}
 }
 useEffect(()=>{const params=new URLSearchParams(window.location.search);if(params.has("auth_error"))setStatus("Your secure sign-in link could not be completed. Request a fresh link and try again.");void load();},[]);
 async function signIn(event:FormEvent){
  event.preventDefault();setBusy(true);
  try{const supabase=getBrowserSupabaseClient();if(!supabase)throw new Error("Supabase is not configured.");const {error}=await supabase.auth.signInWithOtp({email,options:{emailRedirectTo:`${window.location.origin}/auth/callback?next=%2Faccount`,shouldCreateUser:true}});if(error)throw error;setStatus("Check your email for a secure sign-in link. New accounts are created through this link.");}
  catch(cause){setStatus(cause instanceof Error?cause.message:"Could not send sign-in link.");}
  finally{setBusy(false);}
 }
 async function saveProfile(event:FormEvent){
  event.preventDefault();setBusy(true);
  try{const response=await fetch("/api/account/profile",{method:"PATCH",headers:{"Content-Type":"application/json"},body:JSON.stringify({displayName:profile.display_name,locale:profile.locale})});const data=await response.json();if(!response.ok)throw new Error(data.error||"Profile could not be saved.");setProfile({display_name:data.profile.display_name,locale:data.profile.locale});setStatus("Profile saved.");}
  catch(cause){setStatus(cause instanceof Error?cause.message:"Profile could not be saved.");}
  finally{setBusy(false);}
 }
 async function showSession(session:Session){setSelected(session);try{const data=await fetch(`/api/veda/sessions/${session.id}`).then(response=>response.json());if(!Array.isArray(data.messages))throw new Error(data.error||"Could not load conversation.");setMessages(data.messages);}catch(cause){setStatus(cause instanceof Error?cause.message:"Could not load conversation.");}}
 async function deleteSession(session:Session){if(!window.confirm("Delete this saved VEDA conversation? This cannot be undone."))return;setBusy(true);try{const response=await fetch(`/api/veda/sessions/${session.id}`,{method:"DELETE"});if(!response.ok)throw new Error("Conversation could not be deleted.");setSessions(items=>items.filter(item=>item.id!==session.id));if(selected?.id===session.id){setSelected(null);setMessages([]);}setStatus("Conversation deleted.");}catch(cause){setStatus(cause instanceof Error?cause.message:"Conversation could not be deleted.");}finally{setBusy(false);}}
 async function signOut(){const supabase=getBrowserSupabaseClient();if(supabase)await supabase.auth.signOut();await fetch("/api/auth/signout",{method:"POST"});setSignedIn(false);setSessions([]);setSelected(null);setMessages([]);setStatus("You are signed out.");}
 return <main className="section account-page"><div className="eyebrow">VEDORA · PRIVATE WELLNESS HISTORY</div><h1>Your <em>account.</em></h1><p>Conversation history is saved only after you opt in from VEDA AI. Uploaded image data is never saved.</p>{!signedIn&&configured&&<form className="account-signin" onSubmit={signIn}><label htmlFor="account-email">Email address</label><div><input id="account-email" type="email" value={email} onChange={event=>setEmail(event.target.value)} required autoComplete="email"/><button disabled={busy}>Email me a secure link</button></div></form>}{signedIn&&<><div className="account-toolbar"><p>Signed in. Your history is private to your account.</p><button onClick={()=>void signOut()}>Sign out</button></div><form className="account-signin" onSubmit={saveProfile}><h2>Profile</h2><label htmlFor="profile-name">Display name</label><div><input id="profile-name" value={profile.display_name} maxLength={100} onChange={event=>setProfile(value=>({...value,display_name:event.target.value}))}/><select aria-label="Language" value={profile.locale} onChange={event=>setProfile(value=>({...value,locale:event.target.value}))}><option value="en">English</option><option value="hi">हिन्दी</option></select><button disabled={busy}>Save profile</button></div></form></>}<p role="status" className="account-status">{status}</p>{signedIn&&<div className="account-layout"><section><h2>Saved conversations</h2>{sessions.map(session=><article className="account-session" key={session.id}><button className="account-session-open" onClick={()=>void showSession(session)}><strong>{session.title}</strong><small>{new Date(session.updated_at).toLocaleString()}</small></button><button onClick={()=>void deleteSession(session)} disabled={busy}>Delete</button></article>)}</section>{selected&&<section className="account-transcript"><h2>{selected.title}</h2>{messages.map(message=><article key={message.id}><strong>{message.role==="user"?"You":"VEDA AI"}</strong><p>{message.content}</p>{message.image_attached&&<small>Image attached in the original request; image bytes are not stored.</small>}</article>)}</section>}</div>}<Link href="/veda-ai" className="account-back">Return to VEDA AI</Link></main>;
}
