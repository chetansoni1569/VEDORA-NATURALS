import {getGeminiProviderError} from "@/lib/gemini-error";
import type {WebFallbackResult} from "@/lib/ai-fallback";
import type {KnowledgeEvidence} from "@/lib/wellness";

/** RAG is a last resort for provider failures that may clear or quota exhaustion. */
export function shouldUseVerifiedRagFallback(error:unknown):boolean{
 const info=getGeminiProviderError(error),message=info.message.toLowerCase();
 return /gemini_not_configured/.test(message)||info.httpStatus===429||info.httpStatus>=500||/timeout|fetch failed|network|connection reset/.test(message);
}

export function buildVerifiedRagSummary(evidence:KnowledgeEvidence[]):{summary:string;followUpQuestions:string[]}|null{
 if(!evidence.length)return null;
 return {
  summary:"I found reviewed source material that may relate to your question. The source excerpts and links below show what the material says; they may not apply to your individual situation.",
  followUpQuestions:["Which part of the cited material would you like help understanding?"]
 };
}

export function shouldRetrieveForQuestion(query:string,concernType:string):boolean{
 return concernType!=="general"||/\b(ayurved\w*|herb\w*|ingredient\w*|remed\w*|safety|side effect|allerg\w*|contraindicat\w*|interaction\w*|pregnan\w*|breastfeed\w*|evidence|research|source|product|recommend\w*|hair|skin|scalp|wellness)\b/i.test(query);
}

export async function runGeminiWithVerifiedRagFallback<T,G=T>(input:{generate:()=>Promise<T>;currentEvidence:KnowledgeEvidence[];retrieve:()=>Promise<KnowledgeEvidence[]>;groqFallback?:()=>Promise<G>;webFallback?:()=>Promise<WebFallbackResult|null>;allowFallback?:boolean}):Promise<{mode:"gemini";value:T}|{mode:"groq_structured";value:G;providerError:unknown}|{mode:"verified_rag";evidence:KnowledgeEvidence[];summary:{summary:string;followUpQuestions:string[]};providerError:unknown}|{mode:"groq";fallback:WebFallbackResult;providerError:unknown}|{mode:"extractive";fallback:WebFallbackResult;providerError:unknown}>{
 try{return {mode:"gemini",value:await input.generate()};}
 catch(providerError){
  if(!shouldUseVerifiedRagFallback(providerError))throw providerError;
  if(input.allowFallback===false)throw providerError;
  if(input.groqFallback){try{return {mode:"groq_structured",value:await input.groqFallback(),providerError};}catch(error){const message=error instanceof Error?error.message:"";console.warn("[VEDA] Groq backup unavailable",JSON.stringify({provider:"groq",code:message.match(/GROQ_PROVIDER_FAILURE_\d+|GROQ_NOT_CONFIGURED/)?.[0]||"provider_unavailable"}));}}
  if(input.webFallback){try{const fallback=await input.webFallback();if(fallback)return {mode:fallback.mode,fallback,providerError};}catch{/* Continue to the existing private verified knowledge fallback. */}}
  const evidence=input.currentEvidence.length?input.currentEvidence:await input.retrieve();
  const summary=buildVerifiedRagSummary(evidence);
  if(!summary)throw providerError;
  return {mode:"verified_rag",evidence,summary,providerError};
 }
}
