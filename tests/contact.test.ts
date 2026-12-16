import test from "node:test";
import assert from "node:assert/strict";
import {createContactMailto,validateContactFields} from "../src/lib/contact";

const valid={name:"Asha Nair",email:"asha@example.com",subject:"A question about VEDORA",message:"Hello from the storefront."};

test("contact form validates all fields and email format",()=>{
 assert.equal(validateContactFields(valid).ok,true);
 assert.deepEqual(validateContactFields({...valid,message:"  "}),{ok:false,error:"Please complete all fields before continuing."});
 assert.deepEqual(validateContactFields({...valid,email:"not-an-email"}),{ok:false,error:"Enter a valid email address."});
});

test("contact form prepares a mailto draft without sending or persisting it",()=>{
 const result=validateContactFields(valid);
 assert.equal(result.ok,true);
 if(!result.ok)return;
 const uri=createContactMailto(result.fields,"team@example.com");
 assert.match(uri,/^mailto:team@example\.com\?/);
 assert.ok(decodeURIComponent(uri).includes("Name: Asha Nair"));
 assert.ok(decodeURIComponent(uri).includes("Email: asha@example.com"));
 assert.ok(decodeURIComponent(uri).includes("Hello from the storefront."));
});
