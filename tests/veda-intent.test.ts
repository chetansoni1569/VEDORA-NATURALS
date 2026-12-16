import test from "node:test";
import assert from "node:assert/strict";
import {detectVedaIntent,parseVedaGeneration,resolveVedaDisplay} from "../src/lib/veda-intent";

test("simple greetings and everyday questions stay conversational",()=>{
 const greeting=detectVedaIntent("hi");assert.equal(greeting.type,"greeting");assert.equal(greeting.useRag,false);assert.equal(greeting.useTavily,false);
 const general=detectVedaIntent("What is the capital of France?");assert.ok(["general","education"].includes(general.type));assert.equal(general.wellness,false);assert.equal(general.useRag,false);
 assert.equal(detectVedaIntent("thanks!").wellness,false);
});

test("coding and education questions do not trigger wellness sections or retrieval",()=>{
 const coding=detectVedaIntent("Can you explain this Python function?");assert.equal(coding.type,"coding");assert.equal(coding.useRag,false);
 const education=detectVedaIntent("What is photosynthesis?");assert.equal(education.type,"education");assert.equal(education.wellness,false);
});

test("English, Hindi, Hinglish, and common typos detect wellness intent",()=>{
 assert.equal(detectVedaIntent("What can I do about hair fall?").concernType,"hair-fall");
 assert.equal(detectVedaIntent("mere baal bahut jhad rahe hain").wellness,true);
 assert.equal(detectVedaIntent("meri skin dry hai, kya karun?").wellness,true);
 assert.equal(detectVedaIntent("fairfall solutions").concernType,"hair-fall");
});

test("contextual follow-ups preserve previous user context",()=>{
 const intent=detectVedaIntent("Can I use it daily?",[{role:"user",content:"My scalp has dandruff"},{role:"assistant",content:"Try gentle scalp care"}]);
 assert.equal(intent.contextualFollowUp,true);assert.match(intent.contextQuery,/dandruff.*daily/i);assert.equal(intent.concernType,"dandruff");
});

test("external search runs for current facts or an explicit source request only",()=>{
 const ayurveda=detectVedaIntent("What is Ayurveda?");assert.equal(ayurveda.useTavily,false);assert.equal(ayurveda.useRag,true);
 assert.equal(detectVedaIntent("What is the latest safety guidance for this herb?").useTavily,true);
 assert.equal(detectVedaIntent("Explain Ayurveda and give me sources").explicitSources,true);
});

test("mocked Gemini and Groq JSON replies share the same natural chat contract",()=>{
 const geminiReply=JSON.stringify({answer:"Python is a programming language.",followUpQuestion:"",showWellnessDetails:false,showProducts:false,showSources:false});
 const groqReply=JSON.stringify({answer:"Python ek programming language hai.",followUpQuestion:"",showWellnessDetails:false,showProducts:false,showSources:false});
 assert.equal(parseVedaGeneration(geminiReply)?.answer,"Python is a programming language.");
 assert.equal(parseVedaGeneration(groqReply)?.answer,"Python ek programming language hai.");
});

test("provider JSON is validated and optional UI sections are intent-gated",()=>{
 const generation=parseVedaGeneration(JSON.stringify({answer:"Hello!",followUpQuestion:"",showWellnessDetails:true,showProducts:true,showSources:true}));assert.ok(generation);
 assert.equal(parseVedaGeneration("not json"),null);
 const casual=resolveVedaDisplay(detectVedaIntent("hi"),generation!,0);assert.equal(casual.wellnessDetails,false);assert.equal(casual.products,false);assert.equal(casual.sources,false);
 const product=resolveVedaDisplay(detectVedaIntent("Can you recommend products for dry skin?"),generation!,0);assert.equal(product.products,false);
 const listedProduct=resolveVedaDisplay(detectVedaIntent("Can you recommend products for dry skin?"),generation!,1);assert.equal(listedProduct.products,true);
 const concernIntent=detectVedaIntent("I have been dealing with hair fall");
 assert.equal(resolveVedaDisplay(concernIntent,{...generation!,showProducts:false},1).products,true);
 assert.equal(resolveVedaDisplay(concernIntent,{...generation!,showProducts:true},0).products,false);
 assert.equal(resolveVedaDisplay(detectVedaIntent("Explain recursion in Python"),generation!,1).products,false);
 const source=resolveVedaDisplay(detectVedaIntent("What is Ayurveda? cite sources"),generation!,0);assert.equal(source.sources,true);
});
