import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {buildExtractiveWebAnswer,configuredGroqModel,DEFAULT_GROQ_MODEL,generateGroqGroundedAnswer,generateGroqVedaResponse,needsTrustedWebSearch,runTavilyGroqFallback,searchTrustedHealthWeb,selectTrustedTavilyResults,TRUSTED_HEALTH_DOMAINS,validateGroundedGroqAnswer} from "../src/lib/ai-fallback";

const source={title:"WHO herbal medicine guidance",url:"https://www.who.int/example",domain:"www.who.int",content:"The source explains that herbal products may interact with prescribed medicines and people should consult qualified health professionals for individual advice. ".repeat(3),excerpt:"The source explains that herbal products may interact with prescribed medicines and people should consult qualified health professionals for individual advice. ".repeat(3),score:.83};

test("Tavily results retain reputable HTTPS sources, discard unsafe results, and cap sources at three",()=>{
 const results=selectTrustedTavilyResults({results:[source,{...source,url:"https://affiliate.example/blog"},{...source,url:"http://www.who.int/example"},{...source,score:.02}]});
 assert.equal(results.length,1);assert.equal(results[0].url,source.url);assert.equal(results[0].domain,"www.who.int");
 const many=selectTrustedTavilyResults({results:Array.from({length:6},(_,i)=>({...source,url:`https://www.who.int/${i}`}))});assert.equal(many.length,3);
});

test("Tavily Search uses server-side bearer auth and a fixed trusted-domain filter",async()=>{
 const secret="tavily-test-secret";let requestBody:Record<string,unknown>|undefined,authorization="";
 const fetcher=(async(_url:URL|string|Request,init?:RequestInit)=>{authorization=new Headers(init?.headers).get("authorization")||"";requestBody=JSON.parse(String(init?.body));return new Response(JSON.stringify({results:[source]}),{status:200});}) as typeof fetch;
 const results=await searchTrustedHealthWeb("Ayurveda safety",secret,fetcher);
 assert.equal(authorization,`Bearer ${secret}`);assert.deepEqual(requestBody?.include_domains,TRUSTED_HEALTH_DOMAINS);assert.equal(requestBody?.include_domains_mode,"restrict");assert.equal(results.length,1);assert.ok(!JSON.stringify(results).includes(secret));
});

test("Groq answer is generated from supplied excerpts and returns only answer text",async()=>{
 let body:Record<string,unknown>|undefined;const fetcher=(async(_url:URL|string|Request,init?:RequestInit)=>{body=JSON.parse(String(init?.body));return new Response(JSON.stringify({choices:[{message:{content:"The provided source notes possible herb–medicine interactions. Ask a pharmacist about your specific medicines."}}]}),{status:200});}) as typeof fetch;
 const answer=await generateGroqGroundedAnswer("Can herbs interact with medicine?",[{role:"user",content:"I take a medicine."}],[source],"groq-test-secret","openai/gpt-oss-20b",fetcher);
 assert.match(answer,/possible herb/);const messages=body?.messages as Array<{role:string;content:string}>;assert.match(messages[0].content,/Never invent/);assert.match(messages[0].content,/100–180 words/);assert.match(messages[1].content,/Relevant source statements/);assert.equal(body?.model,"openai/gpt-oss-20b");assert.ok(!answer.includes("groq-test-secret"));
});

test("structured Groq backup keeps history, shares VEDA instructions, and uses RAG without Tavily",async()=>{
 let body:Record<string,unknown>|undefined;const fetcher=(async(_url:URL|string|Request,init?:RequestInit)=>{body=JSON.parse(String(init?.body));return new Response(JSON.stringify({choices:[{message:{content:JSON.stringify({answer:"Some herbs may interact with prescribed medicines. Ask a pharmacist about your specific combination.",followUpQuestion:"Which herb are you considering?",showWellnessDetails:false,showProducts:false,showSources:false})}}]}),{status:200});}) as typeof fetch;
 const answer=await generateGroqVedaResponse({query:"Can I use it with medicine?",history:[{role:"user",content:"I am considering ashwagandha."},{role:"assistant",content:"What else do you take?"},{role:"user",content:"Can I use it with medicine?"}],systemInstruction:"VEDA shared safety and persona instructions",intent:"wellness",concernType:"general",careContext:"No dosing guidance",evidence:[{title:"Herb safety",sourceTitle:"WHO",sourceUrl:"https://www.who.int/example",evidenceCategory:"safety",excerpt:source.excerpt}],apiKey:"groq-test-secret",fetcher});
 const messages=body?.messages as Array<{role:string;content:string}>;assert.equal(body?.model,DEFAULT_GROQ_MODEL);assert.ok(messages.some(m=>m.role==="assistant"&&m.content.includes("What else")));assert.ok(messages[0].content.includes("VEDA shared safety"));assert.ok(messages[0].content.includes("Verified knowledge"));assert.doesNotMatch(JSON.stringify(answer),/groq-test-secret/);
 const responseFormat=body?.response_format as {type:string;json_schema:{strict:boolean;schema:{required:string[];additionalProperties:boolean}}};assert.equal(responseFormat.type,"json_schema");assert.equal(responseFormat.json_schema.strict,true);assert.deepEqual(responseFormat.json_schema.schema.required,["answer","followUpQuestion","showWellnessDetails","showProducts","showSources"]);assert.equal(responseFormat.json_schema.schema.additionalProperties,false);
});

test("Groq model is configurable and Tavily is reserved for explicit freshness needs",()=>{
 const previous=process.env.GROQ_MODEL;process.env.GROQ_MODEL="test-model";assert.equal(configuredGroqModel(),"test-model");if(previous===undefined)delete process.env.GROQ_MODEL;else process.env.GROQ_MODEL=previous;
 assert.equal(needsTrustedWebSearch("What is the latest guidance?"),true);assert.equal(needsTrustedWebSearch("What is Ayurveda?"),false);
});

test("current-source requests can pass concise external evidence into the shared structured Groq prompt",async()=>{
 let body:Record<string,unknown>|undefined;const fetcher=(async(_url:URL|string|Request,init?:RequestInit)=>{body=JSON.parse(String(init?.body));return new Response(JSON.stringify({choices:[{message:{content:"{\"answer\":\"Current information is summarized here.\",\"followUpQuestion\":\"\",\"showWellnessDetails\":false,\"showProducts\":false,\"showSources\":true}"}}]}),{status:200});}) as typeof fetch;
 await generateGroqVedaResponse({query:"latest guidance",history:[{role:"user",content:"latest guidance"}],systemInstruction:"Shared VEDA system",intent:"current",concernType:"general",careContext:"care",evidence:[{title:"Fresh guidance",sourceTitle:"www.who.int",sourceUrl:source.url,evidenceCategory:"external information",excerpt:source.excerpt,kind:"external"}],apiKey:"test-secret",fetcher});
 const messages=body?.messages as Array<{role:string;content:string}>;assert.match(messages[0].content,/Trusted external source/);assert.match(messages[0].content,/same VEDA|Shared VEDA/i);assert.equal(messages.filter(message=>message.role==="user").at(-1)?.content,"latest guidance");
});

test("Groq failure returns only concise query-relevant facts and source URLs",async()=>{
 const result=await runTavilyGroqFallback({query:"herbal medicine interactions",history:[],search:async()=>[source],generate:async()=>{throw new Error("GROQ_PROVIDER_FAILURE_503");}});
 assert.equal(result?.mode,"extractive");assert.match(result?.answer||"",/\[S1\]/);assert.doesNotMatch(result?.answer||"",/Source 1 \(www\.who\.int\)/);assert.ok((result?.answer||"").split(/\s+/).length<60);assert.equal(result?.sources[0].url,source.url);
});

test("Groq claims need valid source markers and excerpt overlap or become extractive",async()=>{
 assert.equal(validateGroundedGroqAnswer("Herbal products may interact with prescribed medicines [S1].",[source]),true);
 assert.equal(validateGroundedGroqAnswer("Herbal remedies may affect prescribed drugs [S1].",[source]),true);
 assert.equal(validateGroundedGroqAnswer("कुछ जड़ी-बूटियाँ दवाइयों के साथ असर कर सकती हैं [S1]।",[source]),true);
 assert.equal(validateGroundedGroqAnswer("This treatment cures every disease [S1].",[source]),false);
 assert.equal(validateGroundedGroqAnswer("Herbal products may interact with prescribed medicines [S9].",[source]),false);
 const result=await runTavilyGroqFallback({query:"herbal medicine interactions",history:[],search:async()=>[source],generate:async()=>"This remedy cures a serious disease [S1]."});
 assert.equal(result?.mode,"extractive");
});

test("empty search and unavailable search return no fabricated answer",async()=>{
 assert.equal(await runTavilyGroqFallback({query:"unknown",history:[],search:async()=>[],generate:async()=>"should not be called"}),null);
 assert.equal(await runTavilyGroqFallback({query:"unknown",history:[],search:async()=>{throw new Error("TAVILY_PROVIDER_FAILURE_503");}}),null);
 assert.equal(buildExtractiveWebAnswer([]),null);
 const concise=buildExtractiveWebAnswer([source],"herbal medicine interaction");assert.ok(concise);assert.ok(concise!.length<300);assert.match(concise!,/\[S1\]/);
});

test("grounded Groq output is limited to one follow-up and 220 words",()=>{
 assert.equal(validateGroundedGroqAnswer("Herbal products may interact with prescribed medicines [S1].",[source]),true);
 assert.equal(validateGroundedGroqAnswer("Herbal products may interact with prescribed medicines [S1]. Is this for an adult? [S1]. Are you taking medicines? [S1].",[source]),false);
 assert.equal(validateGroundedGroqAnswer(("Herbal products may interact with prescribed medicines [S1]. ").repeat(230),[source]),false);
});

test("missing Tavily or Groq keys fail without returning the credential value",async()=>{
 await assert.rejects(()=>searchTrustedHealthWeb("query"," "),/TAVILY_NOT_CONFIGURED/);
 await assert.rejects(()=>generateGroqGroundedAnswer("query",[],[source]," "),/GROQ_NOT_CONFIGURED/);
});

test("provider secrets remain server-side and safety rules apply to Groq prompts",async()=>{
 const clientFiles=["src/components/AdvancedChat.tsx","src/components/WellnessResponse.tsx"].map(path=>readFileSync(path,"utf8")).join("\n");
 assert.doesNotMatch(clientFiles,/\b(?:GEMINI|TAVILY|GROQ)_API_KEY\b/);
 let body:Record<string,unknown>|undefined;const fetcher=(async(_url:URL|string|Request,init?:RequestInit)=>{body=JSON.parse(String(init?.body));return new Response(JSON.stringify({choices:[{message:{content:"A source-grounded answer with adequate explanatory detail."}}]}),{status:200});}) as typeof fetch;
 await generateGroqGroundedAnswer("question",[],[source],"test-secret","openai/gpt-oss-20b",fetcher);
 const system=(body?.messages as Array<{role:string;content:string}>)[0].content;assert.match(system,/Never invent/);assert.match(system,/Do not recommend stopping medicines/);assert.match(system,/urgent care/);
});
