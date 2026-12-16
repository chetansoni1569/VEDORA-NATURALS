import {ContactForm} from "@/components/ContactForm";
import {VEDORA_CONTACT_EMAIL} from "@/lib/contact";

export default function ContactPage(){
 return <section className="section contact-page"><div className="contact-intro"><div className="eyebrow">SAY HELLO</div><h1>We’d love to <em>hear from you.</em></h1><p className="lead">Questions, feedback, or a note for the VEDORA team? Write to us using the form.</p><div className="notice"><b>How this works</b><p>Your message is prepared in your device’s default email application. Nothing is sent or stored by this website.</p></div><p className="contact-direct">Or email us at <a href={`mailto:${VEDORA_CONTACT_EMAIL}`}>{VEDORA_CONTACT_EMAIL}</a>{VEDORA_CONTACT_EMAIL.endsWith(".example")&&<small> — placeholder, not monitored</small>}</p></div><ContactForm/></section>;
}
