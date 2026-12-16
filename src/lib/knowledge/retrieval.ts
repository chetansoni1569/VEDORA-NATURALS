import {EMBEDDING_DIMENSIONS,embedText} from "@/lib/knowledge/embeddings";
import {getSupabasePublicConfig} from "@/lib/supabase/config";
import {getServerSupabaseClient} from "@/lib/supabase/server";

export type RetrievedKnowledge={chunkId:string;documentId:string;title:string;sourceId:string;sourceTitle:string;sourceUrl:string;publicationDate:string|null;verificationStatus:"verified";evidenceCategory:string;excerpt:string;similarity:number;retrievalMethod:"semantic"|"keyword"};
export function isVerifiedKnowledgeRow(row:Record<string,unknown>){return row.verification_status==="verified"&&typeof row.chunk_text==="string"&&row.chunk_text.length>0&&typeof row.source_url==="string"&&safeSourceUrl(row.source_url)&&Number.isFinite(Number(row.similarity))&&Number(row.similarity)>=0.48;}
function safeSourceUrl(value:string){try{return new URL(value).protocol==="https:";}catch{return false;}}
function queryTerms(query:string){const stop=new Set(["the","and","for","with","what","how","does","from","this","that","can","you","your","about","have","has","are","is","use","using","into","when","which","would","could","should","will","please","help"]);return [...new Set(query.toLowerCase().match(/[\p{L}\p{N}]{3,}/gu)||[])].filter(term=>!stop.has(term)).slice(0,8);}
function publicSourceMap(rows:Record<string,unknown>[]){return new Map(rows.filter(row=>row.access_status==="approved"&&row.approved_for_ingestion===true&&typeof row.source_url==="string"&&safeSourceUrl(row.source_url)).map(row=>[String(row.id),{title:String(row.title),url:String(row.source_url)}]));}
async function approvedSources(client:NonNullable<Awaited<ReturnType<typeof getServerSupabaseClient>>>,sourceIds:string[]){
 if(!sourceIds.length)return new Map<string,{title:string;url:string}>();
 const {data,error}=await client.from("knowledge_sources").select("id,title,source_url,access_status,approved_for_ingestion").in("id",sourceIds);
 if(error)throw new Error(`Knowledge source validation failed (${error.code||"database_error"}).`);
 return publicSourceMap((data||[]) as Record<string,unknown>[]);
}
async function retrieveByKeywords(client:NonNullable<Awaited<ReturnType<typeof getServerSupabaseClient>>>,query:string,limit:number):Promise<RetrievedKnowledge[]>{
 const terms=queryTerms(query);if(!terms.length)return [];
 const filters=terms.map(term=>`chunk_text.ilike.%${term}%`).join(",");
 const {data:chunks,error:chunkError}=await client.from("document_chunks").select("id,document_id,chunk_text,verification_status").eq("verification_status","verified").or(filters).limit(40);
 if(chunkError)throw new Error(`Verified keyword retrieval failed (${chunkError.code||"database_error"}).`);
 const candidates=(chunks||[]) as Record<string,unknown>[],documentIds=[...new Set(candidates.map(row=>String(row.document_id)))];if(!documentIds.length)return [];
 const {data:documents,error:documentError}=await client.from("knowledge_documents").select("id,title,source_id,source_url,publication_date,evidence_category,verification_status,active").in("id",documentIds).eq("verification_status","verified").eq("active",true);
 if(documentError)throw new Error(`Verified document validation failed (${documentError.code||"database_error"}).`);
 const docMap=new Map(((documents||[]) as Record<string,unknown>[]).map(row=>[String(row.id),row]));
 const sourceIds=[...new Set([...docMap.values()].map(row=>String(row.source_id)))],sources=await approvedSources(client,sourceIds),ranked=candidates.flatMap(chunk=>{
  const doc=docMap.get(String(chunk.document_id));if(!doc||doc.verification_status!=="verified"||doc.active!==true||typeof doc.source_url!=="string"||!safeSourceUrl(doc.source_url)||typeof chunk.chunk_text!=="string")return [];
  const source=sources.get(String(doc.source_id));if(!source||source.url!==doc.source_url)return [];
  const text=chunk.chunk_text.toLowerCase(),score=terms.reduce((count,term)=>count+(text.includes(term)?1:0),0);if(!score)return [];
  return [{chunk,doc,source,score}];
 }).sort((a,b)=>b.score-a.score).slice(0,Math.max(1,Math.min(limit,20)));
 return ranked.map(({chunk,doc,source,score})=>({chunkId:String(chunk.id),documentId:String(doc.id),title:String(doc.title),sourceId:String(doc.source_id),sourceTitle:source.title,sourceUrl:source.url,publicationDate:typeof doc.publication_date==="string"?doc.publication_date:null,verificationStatus:"verified",evidenceCategory:String(doc.evidence_category),excerpt:String(chunk.chunk_text),similarity:score/terms.length,retrievalMethod:"keyword"}));
}

export async function retrieveVerifiedKnowledge(query:string,filters:{evidenceCategory?:string;sourceId?:string;limit?:number}={}):Promise<RetrievedKnowledge[]>{
 if(!getSupabasePublicConfig())return [];
 const supabase=await getServerSupabaseClient();if(!supabase)return [];
 let semanticError:unknown;
 try{
  const embedding=await embedText(query,"RETRIEVAL_QUERY");if(embedding.length!==EMBEDDING_DIMENSIONS)throw new Error("Query embedding dimension mismatch.");
  const {data,error}=await supabase.rpc("match_verified_knowledge_chunks",{query_embedding:embedding,match_threshold:0.48,match_count:filters.limit??5,evidence_filter:filters.evidenceCategory??null,source_filter:filters.sourceId??null});
  if(error)throw new Error(`Semantic retrieval failed (${error.code||"database_error"}).`);
  const rows=(data||[]).filter((row:Record<string,unknown>)=>isVerifiedKnowledgeRow(row)) as Record<string,unknown>[];
  const sources=await approvedSources(supabase,[...new Set(rows.map(row=>String(row.source_id)))]);
  const results=rows.flatMap(row=>{const source=sources.get(String(row.source_id));if(!source||source.url!==row.source_url)return [];return [{chunkId:String(row.chunk_id),documentId:String(row.document_id),title:String(row.document_title),sourceId:String(row.source_id),sourceTitle:source.title,sourceUrl:source.url,publicationDate:typeof row.publication_date==="string"?row.publication_date:null,verificationStatus:"verified" as const,evidenceCategory:String(row.evidence_category),excerpt:String(row.chunk_text),similarity:Number(row.similarity),retrievalMethod:"semantic" as const}];});
  if(results.length)return results;
 }catch(error){semanticError=error;const err=error as {message?:string};console.warn("[VEDA] Semantic retrieval unavailable; trying verified keyword retrieval",JSON.stringify({code:err?.message?.match(/\(([^)]+)\)/)?.[1]||"semantic_unavailable"}));}
 try{return await retrieveByKeywords(supabase,query,filters.limit??5);}catch(error){if(semanticError)throw semanticError;throw error;}
}
