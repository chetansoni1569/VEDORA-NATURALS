"use client";
import {FormEvent,useState} from "react";
import {Mail,Send} from "lucide-react";
import {createContactMailto,ContactFields,validateContactFields,VEDORA_CONTACT_EMAIL} from "@/lib/contact";

export function ContactForm(){
 const [status,setStatus]=useState("");
 function submit(event:FormEvent<HTMLFormElement>){
  event.preventDefault();
  const data=new FormData(event.currentTarget);
  const validated=validateContactFields({name:String(data.get("name")||""),email:String(data.get("email")||""),subject:String(data.get("subject")||""),message:String(data.get("message")||"")} as ContactFields);
  if(!validated.ok){setStatus(validated.error);return;}
  setStatus(`Your email app should open with a draft addressed to ${VEDORA_CONTACT_EMAIL}. If it does not, email us directly using the address below.`);
  try{window.location.assign(createContactMailto(validated.fields));}
  catch{setStatus(`We could not open your email app. Please email ${VEDORA_CONTACT_EMAIL} directly.`);}
 }
 return <form className="contact-form" onSubmit={submit} noValidate>
  <label>Full name<input name="name" autoComplete="name" required maxLength={120}/></label>
  <label>Email address<input name="email" type="email" autoComplete="email" required maxLength={254}/></label>
  <label>Subject<input name="subject" required maxLength={160}/></label>
  <label>Message<textarea name="message" rows={6} required maxLength={4000}/></label>
  <button className="button button-dark" type="submit">Prepare email <Send size={16}/></button>
  {status&&<p className="contact-status" role="status">{status}</p>}
  <p className="contact-email"><Mail size={15}/><a href={`mailto:${VEDORA_CONTACT_EMAIL}`}>{VEDORA_CONTACT_EMAIL}</a>{VEDORA_CONTACT_EMAIL.endsWith(".example")&&<small> (placeholder; not monitored)</small>}</p>
 </form>;
}
