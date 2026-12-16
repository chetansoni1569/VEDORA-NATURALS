import {NextRequest,NextResponse} from "next/server";
import {Content,Part,GenerateContentResponse} from "@google/genai";
import {getGeminiClient,GEMINI_MODEL,VEDA_SYSTEM_INSTRUCTION} from "@/lib/gemini";
import {isValidImagePayload,MAX_IMAGE_BYTES} from "@/lib/image-validation";
import {buildWellnessEnvelope,getConcernGuidance,getConcernProductCriteria,verifiedProductMatches} from "@/lib/wellness";
import {safetyCheck} from "@/lib/rag";
import {getAuthenticatedSupabaseUser} from "@/lib/supabase/server";
import {getSupabasePublicConfig} from "@/lib/supabase/config";
import {retrieveVerifiedKnowledge} from "@/lib/knowledge/retrieval";
import {classifyGeminiError,getGeminiProviderError} from "@/lib/gemini-error";
import {getWellnessCatalogProducts,searchVerifiedCatalogProducts} from "@/lib/supabase/catalog";
import {isVerifiedAvailableProduct} from "@/lib/products";
import {runGeminiWithVerifiedRagFallback,shouldRetrieveForQuestion} from "@/lib/veda-hybrid";
import {configuredGroqModel,generateGroqVedaResponse,searchTrustedHealthWeb} from "@/lib/ai-fallback";
import type {SafeWebSource} from "@/lib/ai-fallback";
import {detectVedaIntent,parseVedaGeneration,resolveVedaDisplay} from "@/lib/veda-intent";
export const runtime="nodejs";
const windows=new Map<string,{start:number;count:number}>();
function limited(key:string){const now=Date.now(),old=windows.get(key);if(!old||now-old.start>60_000){windows.set(key,{start:now,count:1});return false}old.count++;return old.count>12}
function apiError(error:unknown){return classifyGeminiError(error,GEMINI_MODEL,process.env.GEMINI_API_KEY);}
function logGeminiFailure(requestId:string,model:string,stage:string,error:unknown){const info=getGeminiProviderError(error,process.env.GEMINI_API_KEY);console.error("[VEDA] Gemini request failed",JSON.stringify({requestId,model,stage,httpStatus:info.httpStatus,providerStatus:info.providerStatus||null,providerMessage:info.message,quotaIds:info.quotaIds,quotaMetrics:info.quotaMetrics}));}
async function persistOptInMessage(input:{enabled:unknown;sessionId:unknown;text:string;imageAttached:boolean;assistantText:string;response:unknown;requestId:string}):Promise<"saved"|"failed"|undefined>{
 if(input.enabled!==true||typeof input.sessionId!=="string"||!getSupabasePublicConfig())return undefined;
 const auth=await getAuthenticatedSupabaseUser();if(!auth){console.warn("[VEDA] Private conversation persistence skipped",JSON.stringify({requestId:input.requestId,code:"not_authenticated"}));return "failed";}
 const {data:session,error:sessionError}=await auth.client.from("chat_sessions").select("id").eq("id",input.sessionId).maybeSingle();
 if(sessionError||!session){console.warn("[VEDA] Private conversation session unavailable",JSON.stringify({requestId:input.requestId,code:sessionError?.code||"not_found"}));return "failed";}
 const {error:saveError}=await auth.client.from("chat_messages").insert([{session_id:input.sessionId,role:"user",body:input.text,image_attached:input.imageAttached},{session_id:input.sessionId,role:"assistant",body:input.assistantText,structured_response:input.response}]);
 if(saveError){console.warn("[VEDA] Private conversation persistence failed",JSON.stringify({requestId:input.requestId,code:saveError.code||"database_error"}));return "failed";}
 await auth.client.from("chat_sessions").update({updated_at:new Date().toISOString()}).eq("id",input.sessionId);return "saved";
}
async function loadVerifiedProducts(intent:ReturnType<typeof detectVedaIntent>,concernType:ReturnType<typeof detectVedaIntent>["concernType"],query:string,requested:boolean){
 if(!requested)return [];
 if(!getSupabasePublicConfig())return verifiedProductMatches(concernType).filter(isVerifiedAvailableProduct);
 try{
  const criteria=getConcernProductCriteria(concernType);
  if(criteria.category)return await getWellnessCatalogProducts(criteria.category==="Hair Care"?"hair-care":"skincare",criteria.tags);
  return intent.productRequest?await searchVerifiedCatalogProducts(query):[];
 }catch(error){const err=error as {message?:string};console.warn("[VEDA] Verified product lookup unavailable",JSON.stringify({code:err?.message?.match(/\(([^)]+)\)/)?.[1]||"catalog_error"}));return [];}
}
export async function POST(req:NextRequest){
 const ip=req.headers.get("x-forwarded-for")?.split(",")[0]?.trim()||"local";if(limited(ip))return NextResponse.json({error:"Please pause briefly before sending another message."},{status:429});
 let body:unknown;try{body=await req.json()}catch{return NextResponse.json({error:"Invalid request body."},{status:400})}
 if(!body||typeof body!=="object")return NextResponse.json({error:"Invalid request body."},{status:400});
 const input=body as {messages?:unknown;image?:{data?:unknown;mimeType?:unknown};sessionId?:unknown;persistenceConsent?:unknown};
 if(!Array.isArray(input.messages)||input.messages.length<1||input.messages.length>10)return NextResponse.json({error:"Send one to ten conversation messages."},{status:400});
 const messages:{role:"user"|"assistant";content:string}[]=[];
 for(const message of input.messages){if(!message||typeof message!=="object")return NextResponse.json({error:"Invalid conversation message."},{status:400});const m=message as {role?:unknown;content?:unknown};if((m.role!=="user"&&m.role!=="assistant")||typeof m.content!=="string"||m.content.length>3000||/[\u0000-\u0008\u000B\u000C\u000E-\u001F]/.test(m.content))return NextResponse.json({error:"Conversation contains an invalid message."},{status:400});messages.push({role:m.role,content:m.content.trim()});}
 if(messages.reduce((sum,m)=>sum+m.content.length,0)>12000)return NextResponse.json({error:"Conversation history is too long. Start a new chat or shorten your messages."},{status:400});
 const last=messages[messages.length-1];if(last.role!=="user"||(!last.content&&!input.image))return NextResponse.json({error:"Enter a question or attach an image with a short prompt."},{status:400});
 let image:{data:string;mimeType:string}|undefined;if(input.image){const data=input.image.data,mimeType=input.image.mimeType;if(typeof data!=="string"||typeof mimeType!=="string"||!isValidImagePayload(data,mimeType))return NextResponse.json({error:`Image must be a valid JPEG, PNG, or WebP file under ${Math.round(MAX_IMAGE_BYTES/1024/1024)} MB.`},{status:400});image={data,mimeType};}
 const safety=safetyCheck(last.content);if(safety==="urgent")return NextResponse.json({safetyMessage:"Your message may describe an urgent medical problem. Please seek urgent medical care now. VEDA AI cannot assess emergencies through chat or an image."});
 if(safety==="caution")return NextResponse.json({safetyMessage:"I can’t safely advise about pregnancy, breastfeeding, medicine interactions, or dosing. Please check with a qualified healthcare professional or pharmacist, and do not stop prescribed treatment based on this chat."});
 const intent=detectVedaIntent(last.content,messages.slice(0,-1));const concernType=intent.concernType;
 let retrievedEvidence:Awaited<ReturnType<typeof retrieveVerifiedKnowledge>>=[];
 const query=intent.contextQuery;let retrievalAttempted=false;
 const retrieveEvidence=async()=>{retrievalAttempted=true;if(!getSupabasePublicConfig())return;try{retrievedEvidence=await retrieveVerifiedKnowledge(query,{limit:4});}catch(error){const err=error as {message?:string};console.warn("[VEDA] Verified knowledge retrieval unavailable",JSON.stringify({code:err?.message?.match(/\(([^)]+)\)/)?.[1]||"retrieval_error"}));}};
 if(getSupabasePublicConfig()&&intent.useRag&&shouldRetrieveForQuestion(query,concernType))await retrieveEvidence();
 let externalSources:SafeWebSource[]=[];
 if(intent.useTavily&&process.env.TAVILY_API_KEY?.trim())try{externalSources=await searchTrustedHealthWeb(query);}catch(error){const message=error instanceof Error?error.message:"";console.warn("[VEDA] Current-source search unavailable",JSON.stringify({provider:"tavily",code:message.match(/TAVILY_PROVIDER_FAILURE_\d+|TAVILY_NOT_CONFIGURED/)?.[0]||"provider_unavailable"}));}
 const careContext=intent.wellness?JSON.stringify(getConcernGuidance(concernType)):"Not applicable to this request.";
 const evidenceContext=[...retrievedEvidence.map((hit,index)=>`[Verified knowledge ${index+1}] ${hit.title} (${hit.sourceTitle}; ${hit.sourceUrl}; ${hit.publicationDate||"publication date unavailable"}; ${hit.evidenceCategory}): ${hit.excerpt}`),...externalSources.map((source,index)=>`[Trusted current source ${index+1}] ${source.title} (${source.domain}; ${source.url}): ${source.excerpt}`)].join("\n\n")||"No retrieved context. Answer ordinary general questions using your general knowledge; do not claim retrieval occurred.";
 const system=`${VEDA_SYSTEM_INSTRUCTION}\n\nAnswer the latest message naturally, directly and in its language. Use history to resolve follow-up references; do not ask the user to repeat known context. Keep greetings and casual conversation natural and concise. For advice, explanations, and practical steps, prefer clear short bullet points or numbered steps over long paragraphs. Use brief headings only when they help; never force a report structure. You are a general conversational assistant, not a health-only bot.\n\nFor wellness requests, provide useful guidance first. Use relevant verified retrieval and curated guidance when helpful, distinguish traditional Ayurvedic use from clinical evidence, and give only appropriate precautions. Do not diagnose, prescribe, promise cures, invent dosages, or claim products treat medical conditions. When symptoms are serious or persistent, advise appropriate care. Keep health cautions brief and relevant. A separate product card may follow your answer only when the server finds a suitable verified catalog match; do not invent, name, price, or claim benefits for products.\n\nReturn only JSON with exactly: answer (natural assistant reply, normally concise but responsive to the question), followUpQuestion (string, empty if not needed; ask at most one useful question), showWellnessDetails (true only when practical care detail materially helps or is requested), showProducts (true only when the user explicitly requests products; relevant concern matching is handled from the verified catalog), showSources (true when requested or current-source citations materially help). Never output mandatory report headings. Do not include raw retrieved chunks. Product availability is provided only by the verified catalogue, never by model memory. If current facts were requested but no current source is available, state this uncertainty instead of guessing.\n\nDetected intent: ${intent.type}${intent.contextualFollowUp?" (continuing the existing conversation)":""}. Wellness category, if applicable: ${concernType}.\nCurated care context, only for relevant wellness questions:\n${careContext}\nRetrieved evidence, if any:\n${evidenceContext}`;
 const contents:Content[]=messages.map(m=>({role:m.role==="assistant"?"model":"user",parts:[{text:m.content||"Please describe visible skin characteristics in this image."}]}));
 if(image){const user=contents[contents.length-1];const parts:Part[]=user.parts||[];parts.push({inlineData:{mimeType:image.mimeType,data:image.data}});user.parts=parts;}
 const responseJsonSchema={type:"object",properties:{answer:{type:"string",maxLength:4000},followUpQuestion:{type:"string",maxLength:240},showWellnessDetails:{type:"boolean"},showProducts:{type:"boolean"},showSources:{type:"boolean"}},required:["answer","followUpQuestion","showWellnessDetails","showProducts","showSources"],propertyOrdering:["answer","followUpQuestion","showWellnessDetails","showProducts","showSources"]};
 const requestId=crypto.randomUUID(),generation={contents,config:{systemInstruction:system,temperature:0.35,maxOutputTokens:1000,responseMimeType:"application/json",responseJsonSchema}};let attempt:Awaited<ReturnType<typeof runGeminiWithVerifiedRagFallback<GenerateContentResponse,string>>>;
 try{attempt=await runGeminiWithVerifiedRagFallback<GenerateContentResponse,string>({
  generate:async()=>{if(!process.env.GEMINI_API_KEY)throw new Error("GEMINI_NOT_CONFIGURED");return getGeminiClient().models.generateContent({model:GEMINI_MODEL,...generation});},
  groqFallback:async()=>generateGroqVedaResponse({query:last.content,history:messages,systemInstruction:system,intent:intent.type,concernType,careContext,evidence:[...retrievedEvidence,...externalSources.map(source=>({title:source.title,sourceTitle:source.domain,sourceUrl:source.url,evidenceCategory:"external_information",excerpt:source.excerpt,kind:"external" as const}))]}),
  currentEvidence:retrievedEvidence,
  retrieve:async()=>{if(!retrievalAttempted&&getSupabasePublicConfig())await retrieveEvidence();return retrievedEvidence;},
  allowFallback:!image,
 });}
 catch(primaryError){
  logGeminiFailure(requestId,GEMINI_MODEL,"primary",primaryError);
  const mapped=apiError(primaryError),message=image?"Image analysis is temporarily unavailable. Please try again later, or send a text-only question.":primaryError instanceof Error&&primaryError.message==="GEMINI_NOT_CONFIGURED"?"VEDA AI is not configured for this request. Add the required server-side provider keys and restart the application.":mapped.message;return NextResponse.json({error:message,requestId},{status:image?503:primaryError instanceof Error&&primaryError.message==="GEMINI_NOT_CONFIGURED"?503:mapped.status});
 }
 let generated:ReturnType<typeof parseVedaGeneration>,answerMode:"gemini"|"groq"|"verified_rag"="gemini";
 if(attempt.mode==="groq_structured"){generated=parseVedaGeneration(attempt.value);answerMode="groq";if(!generated){console.error("[VEDA] Groq response did not match the chat schema",JSON.stringify({requestId,code:"invalid_response_shape"}));return NextResponse.json({error:"VEDA AI could not prepare a reply just now. Please try again.",requestId},{status:502});}}
 else if(attempt.mode==="gemini"){generated=parseVedaGeneration(attempt.value.text||"");if(!generated)return NextResponse.json({error:"VEDA AI returned an incomplete reply. Please try again.",requestId},{status:502});}
 else if(attempt.mode==="verified_rag"){logGeminiFailure(requestId,GEMINI_MODEL,"verified-rag",attempt.providerError);generated={answer:"I couldn’t generate a reliable answer just now. Please try again shortly.",followUpQuestion:"",showWellnessDetails:false,showProducts:false,showSources:false};answerMode="verified_rag";}
 else {logGeminiFailure(requestId,GEMINI_MODEL,`tavily-${attempt.mode}`,attempt.providerError);generated={answer:attempt.fallback.answer,followUpQuestion:"",showWellnessDetails:false,showProducts:false,showSources:intent.explicitSources||intent.useTavily};}
 const concernHasProductCollection=Boolean(intent.wellness&&getConcernProductCriteria(concernType).category);
 const shouldLoadProducts=intent.productRequest||concernHasProductCollection;
 const catalogProducts=await loadVerifiedProducts(intent,concernType,last.content,shouldLoadProducts);
 const display=resolveVedaDisplay(intent,generated,catalogProducts.length);
 if(intent.productRequest&&!catalogProducts.length)generated.answer+=`${generated.answer.trim()?"\n\n":""}I don’t have a matching verified, available VEDORA product to show right now.`;
 const envelope=display.wellnessDetails||display.products?buildWellnessEnvelope(concernType,{summary:generated.answer,followUpQuestions:display.followUp?[display.followUp]:[]},retrievedEvidence,catalogProducts):undefined;
 const externalReferences=externalSources.map(source=>({title:source.title,url:source.url,note:"Trusted external source consulted for current information."}));
 const response=envelope?{...envelope,products:display.products?catalogProducts:[],references:[],retrievedEvidence:[]}:undefined;
 const sources=display.sources?[...externalReferences,...retrievedEvidence.map(item=>({title:item.sourceTitle||item.title,url:item.sourceUrl}))].filter((reference,index,all)=>all.findIndex(item=>item.url===reference.url)===index).slice(0,3):[];
 const assistantText=[generated.answer,display.followUp].filter(Boolean).join("\n\n");
 const persistenceStatus=await persistOptInMessage({enabled:input.persistenceConsent,sessionId:input.sessionId,text:last.content,imageAttached:Boolean(image),assistantText,response:response||{answer:generated.answer},requestId});
 return NextResponse.json({answer:generated.answer,followUpQuestion:display.followUp,response,sources,display:{wellnessDetails:display.wellnessDetails,products:display.products,sources:display.sources},model:answerMode==="groq"?configuredGroqModel():answerMode==="gemini"?GEMINI_MODEL:null,answerMode,retrievedEvidenceCount:retrievedEvidence.length,persistenceStatus,requestId});
}
