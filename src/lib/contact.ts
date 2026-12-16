export const VEDORA_CONTACT_EMAIL=process.env.NEXT_PUBLIC_CONTACT_EMAIL?.trim()||"hello@vedora.example";

export type ContactFields={name:string;email:string;subject:string;message:string};
export type ContactValidation={ok:true;fields:ContactFields}|{ok:false;error:string};

export function validateContactFields(input:ContactFields):ContactValidation{
 const fields={name:input.name.trim(),email:input.email.trim(),subject:input.subject.trim(),message:input.message.trim()};
 if(!fields.name||!fields.email||!fields.subject||!fields.message)return {ok:false,error:"Please complete all fields before continuing."};
 if(!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(fields.email))return {ok:false,error:"Enter a valid email address."};
 return {ok:true,fields};
}

export function createContactMailto(fields:ContactFields,email=VEDORA_CONTACT_EMAIL){
 const subject=encodeURIComponent(fields.subject);
 const body=encodeURIComponent(`Name: ${fields.name}\nEmail: ${fields.email}\n\n${fields.message}`);
 return `mailto:${email}?subject=${subject}&body=${body}`;
}
