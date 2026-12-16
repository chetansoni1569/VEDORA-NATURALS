import test from "node:test";
import assert from "node:assert/strict";
import {buildVerifiedRagSummary,runGeminiWithVerifiedRagFallback,shouldRetrieveForQuestion} from "../src/lib/veda-hybrid";
import {isVerifiedKnowledgeRow} from "../src/lib/knowledge/retrieval";

const verified={chunkId:"chunk-1",documentId:"doc-1",title:"Herbal safety review",sourceId:"source-1",sourceTitle:"Trusted medical source",sourceUrl:"https://www.who.int/example",publicationDate:null,verificationStatus:"verified" as const,evidenceCategory:"safety",excerpt:"The reviewed source says to seek professional advice for possible interactions.",similarity:.81};
const providerError=(status:number,message="provider unavailable")=>Object.assign(new Error(message),{status});

test("Gemini success returns its genuine result and avoids unnecessary retrieval",async()=>{
 let retrievals=0;const result=await runGeminiWithVerifiedRagFallback({generate:async()=>"genuine Gemini answer",currentEvidence:[],retrieve:async()=>{retrievals++;return [verified];}});
 assert.deepEqual(result,{mode:"gemini",value:"genuine Gemini answer"});assert.equal(retrievals,0);
});

test("Gemini quota retains verified RAG as the final recovery when no Groq path is configured",async()=>{
 let generations=0,retrievals=0;const result=await runGeminiWithVerifiedRagFallback({generate:async()=>{generations++;throw providerError(429,"quota exhausted");},currentEvidence:[],retrieve:async()=>{retrievals++;return [verified];}});
 assert.equal(result.mode,"verified_rag");assert.equal(generations,1);assert.equal(retrievals,1);if(result.mode==="verified_rag")assert.equal(result.evidence[0].chunkId,"chunk-1");
});

test("Gemini quota invokes Groq before Tavily and supplies already retrieved context",async()=>{
 let groqCalls=0,webCalls=0;const result=await runGeminiWithVerifiedRagFallback({generate:async()=>{throw providerError(429,"quota exhausted");},currentEvidence:[verified],retrieve:async()=>{throw new Error("should reuse current retrieval");},groqFallback:async()=>{groqCalls++;return "structured Groq summary";},webFallback:async()=>{webCalls++;return null;}});
 assert.equal(result.mode,"groq_structured");assert.equal(groqCalls,1);assert.equal(webCalls,0);if(result.mode==="groq_structured")assert.equal(result.value,"structured Groq summary");
});

test("Groq failure can move on to external search only when route policy requests it",async()=>{
 let webCalls=0;const result=await runGeminiWithVerifiedRagFallback({generate:async()=>{throw providerError(429);},currentEvidence:[verified],retrieve:async()=>[],groqFallback:async()=>{throw new Error("GROQ_PROVIDER_FAILURE_503");},webFallback:async()=>{webCalls++;return null;}});
 assert.equal(result.mode,"verified_rag");assert.equal(webCalls,1);
});

test("a temporary Gemini failure uses verified RAG",async()=>{
 const result=await runGeminiWithVerifiedRagFallback({generate:async()=>{throw providerError(503);},currentEvidence:[verified],retrieve:async()=>{throw new Error("should not query twice");}});
 assert.equal(result.mode,"verified_rag");
});

test("missing Gemini configuration can still use configured web fallback providers",async()=>{
 const result=await runGeminiWithVerifiedRagFallback({generate:async()=>{throw new Error("GEMINI_NOT_CONFIGURED");},currentEvidence:[],retrieve:async()=>[],webFallback:async()=>({mode:"groq",answer:"A grounded answer with enough content for the user.",sources:[{title:"source",url:"https://www.who.int/example",domain:"www.who.int",excerpt:"Reviewed source excerpt text",score:.8}]})});
 assert.equal(result.mode,"groq");
});

test("invalid credentials, request, and model errors are not hidden by provider switching",async()=>{
 for(const status of [400,401,403,404]){let groqCalls=0;await assert.rejects(()=>runGeminiWithVerifiedRagFallback({generate:async()=>{throw providerError(status);},currentEvidence:[verified],retrieve:async()=>[],groqFallback:async()=>{groqCalls++;return "should not be called";}}));assert.equal(groqCalls,0);}
});

test("no relevant verified knowledge yields no synthetic answer",async()=>{
 let retrieved=0;await assert.rejects(()=>runGeminiWithVerifiedRagFallback({generate:async()=>{throw providerError(429);},currentEvidence:[],retrieve:async()=>{retrieved++;return [];}}));
 assert.equal(retrieved,1);assert.equal(buildVerifiedRagSummary([]),null);
});

test("unverified, low-similarity, or non-HTTPS chunks are rejected",()=>{
 const row={verification_status:"verified",chunk_text:"source text",source_url:verified.sourceUrl,similarity:.8};
 assert.equal(isVerifiedKnowledgeRow(row),true);
 assert.equal(isVerifiedKnowledgeRow({...row,verification_status:"unverified"}),false);
 assert.equal(isVerifiedKnowledgeRow({...row,similarity:.2}),false);
 assert.equal(isVerifiedKnowledgeRow({...row,source_url:"http://example.org"}),false);
});

test("knowledge retrieval is selective and engages for wellness topics",()=>{
 assert.equal(shouldRetrieveForQuestion("Hello","general"),false);
 assert.equal(shouldRetrieveForQuestion("What is Ayurveda?","general"),true);
 assert.equal(shouldRetrieveForQuestion("My scalp is itchy","dandruff"),true);
});

test("RAG fallback paraphrase is only a source locator, with citations supplied separately",()=>{
 const result=buildVerifiedRagSummary([verified]);assert.ok(result);assert.match(result!.summary,/reviewed source material/);assert.equal(result!.followUpQuestions.length,1);
 assert.equal(buildVerifiedRagSummary([]),null);
});
