import {NextRequest,NextResponse} from "next/server";
import {getAuthenticatedSupabaseUser} from "@/lib/supabase/server";
import {getSupabasePublicConfig} from "@/lib/supabase/config";
import {createEmbeddedChunks,extractKnowledgeText,sha256} from "@/lib/knowledge/ingestion";
import {fetchApprovedKnowledgeUrl} from "@/lib/knowledge/web-ingestion";
import {getGeminiProviderError} from "@/lib/gemini-error";
export const runtime="nodejs";
const uuid=/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
function safeCode(error:unknown){return typeof error==="object"&&error&&"code" in error?String((error as {code:unknown}).code).slice(0,80):"INGESTION_ERROR"}
export async function POST(request:NextRequest){
 if(!getSupabasePublicConfig())return NextResponse.json({error:"Supabase is not configured."},{status:503});
 const auth=await getAuthenticatedSupabaseUser();if(!auth)return NextResponse.json({error:"Sign in as a knowledge administrator."},{status:401});
 if(auth.user.app_metadata?.role!=="admin")return NextResponse.json({error:"Knowledge administrator access is required."},{status:403});
 let form:FormData;try{form=await request.formData()}catch{return NextResponse.json({error:"Upload form is invalid."},{status:400})}
 const file=form.get("file"),sourceUrlValue=form.get("sourceUrl"),sourceId=form.get("sourceId"),useUrl=typeof sourceUrlValue==="string"&&sourceUrlValue.trim().length>0;
 if(!(file instanceof File)&&!useUrl||file instanceof File&&useUrl||typeof sourceId!=="string"||!uuid.test(sourceId))return NextResponse.json({error:"Provide either a PDF, TXT, or HTML file, or the exact URL for an approved source, together with its source ID."},{status:400});
 const {data:source,error:sourceError}=await auth.client.from("knowledge_sources").select("id,title,source_url,access_status,approved_for_ingestion,license_name,terms_reviewed_at").eq("id",sourceId).maybeSingle();
 if(sourceError||!source||source.access_status!=="approved"||!source.approved_for_ingestion||!source.license_name||!source.terms_reviewed_at)return NextResponse.json({error:"Source must be approved and have reviewed access terms before ingestion."},{status:422});
 let fileName:string,mimeType:string,bytes:Uint8Array,retrievedAt:string|undefined;
 if(useUrl){if(sourceUrlValue!==source.source_url)return NextResponse.json({error:"URL ingestion must use the exact URL registered for the approved source."},{status:422});try{const fetched=await fetchApprovedKnowledgeUrl(sourceUrlValue);fileName=fetched.fileName;mimeType=fetched.mimeType;bytes=fetched.bytes;retrievedAt=fetched.retrievedAt;}catch(error){return NextResponse.json({error:error instanceof Error?error.message:"Approved source could not be fetched."},{status:422});}}
 else{try{fileName=(file as File).name;mimeType=(file as File).type;bytes=new Uint8Array(await (file as File).arrayBuffer());}catch{return NextResponse.json({error:"Uploaded file could not be read."},{status:400})}}
 let extracted:{type:"pdf"|"text"|"html";text:string};try{extracted=await extractKnowledgeText({fileName,mimeType,bytes});}catch(error){return NextResponse.json({error:error instanceof Error?error.message:"Document could not be extracted."},{status:422})}
 const digest=sha256(bytes);const {data:duplicate,error:duplicateError}=await auth.client.from("knowledge_documents").select("id").eq("source_id",sourceId).eq("content_sha256",digest).maybeSingle();
 if(duplicateError)return NextResponse.json({error:"Duplicate check failed."},{status:503});if(duplicate)return NextResponse.json({error:"This exact document was already ingested for the selected source.",documentId:duplicate.id},{status:409});
 const safeFileName=fileName.replace(/[^a-zA-Z0-9._-]/g,"_").slice(-120)||"source.txt",documentTitle=useUrl?source.title.slice(0,300):fileName.slice(0,300),path=`${sourceId}/${crypto.randomUUID()}-${safeFileName}`;
 const {error:uploadError}=await auth.client.storage.from("knowledge-documents").upload(path,bytes,{contentType:mimeType,upsert:false});if(uploadError)return NextResponse.json({error:"Document upload failed."},{status:503});
 const {data:doc,error:insertError}=await auth.client.from("knowledge_documents").insert({source_id:sourceId,title:documentTitle,document_type:extracted.type,storage_path:path,content_sha256:digest,extracted_text:extracted.text,license_name:source.license_name,source_url:source.source_url,...(retrievedAt?{created_at:retrievedAt}:{}),created_by:auth.user.id,verification_status:"unverified",active:false}).select("id").single();
 if(insertError){await auth.client.storage.from("knowledge-documents").remove([path]);return NextResponse.json({error:"Document record could not be created."},{status:503});}
 const {data:job,error:jobError}=await auth.client.from("document_ingestion_jobs").insert({document_id:doc.id,status:"processing",attempt_count:1,requested_by:auth.user.id,started_at:new Date().toISOString()}).select("id").single();
 if(jobError){await auth.client.from("knowledge_documents").delete().eq("id",doc.id);await auth.client.storage.from("knowledge-documents").remove([path]);return NextResponse.json({error:"Ingestion job could not be created."},{status:503});}
 try{
  let chunks:Awaited<ReturnType<typeof createEmbeddedChunks>>|undefined;let lastError:unknown;
  for(let attempt=0;attempt<3&&!chunks;attempt++){try{chunks=await createEmbeddedChunks(extracted.text)}catch(error){lastError=error;const status=getGeminiProviderError(error,process.env.GEMINI_API_KEY).httpStatus;if(status===429||status===401||status===403||status===400||status===404||attempt===2)break;await new Promise(resolve=>setTimeout(resolve,300*(attempt+1)));}}
  if(!chunks)throw lastError||new Error("Embeddings unavailable.");
  const rows=chunks.map(chunk=>({document_id:doc.id,source_id:sourceId,chunk_index:chunk.index,chunk_text:chunk.text,content_sha256:chunk.sha256,embedding:JSON.stringify(chunk.embedding),document_title:documentTitle,source_url:source.source_url,verification_status:"unverified"}));
  for(let i=0;i<rows.length;i+=50){const {error}=await auth.client.from("document_chunks").insert(rows.slice(i,i+50));if(error)throw error;}
  await auth.client.from("document_ingestion_jobs").update({status:"complete",completed_at:new Date().toISOString(),last_error_code:null}).eq("id",job.id);
  return NextResponse.json({documentId:doc.id,jobId:job.id,chunks:chunks.length,status:"unverified_review",...(retrievedAt?{sourceUrl:source.source_url,retrievedAt}: {})},{status:201});
 }catch(error){await auth.client.from("document_ingestion_jobs").update({status:"failed",completed_at:new Date().toISOString(),last_error_code:safeCode(error)}).eq("id",job.id);console.error("[knowledge-ingestion] failed",{documentId:doc.id,code:safeCode(error)});return NextResponse.json({error:"Text extraction succeeded, but embedding or indexing failed. Retry this document after checking server configuration.",documentId:doc.id,jobId:job.id},{status:502});}
}
