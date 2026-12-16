const TRUSTED_HOSTS=["ayush.gov.in","www.ayush.gov.in","ccras.nic.in","www.ccras.nic.in","nmpb.nic.in","www.nmpb.nic.in","who.int","www.who.int","pubmed.ncbi.nlm.nih.gov","ncbi.nlm.nih.gov","www.ncbi.nlm.nih.gov"];
const MAX_BYTES=20*1024*1024;
export type WebKnowledgePayload={fileName:string;mimeType:string;bytes:Uint8Array;retrievedAt:string;sourceUrl:string};
export function isApprovedKnowledgeHost(hostname:string){const host=hostname.toLowerCase().replace(/\.$/,"");return TRUSTED_HOSTS.includes(host);}
export async function fetchApprovedKnowledgeUrl(sourceUrl:string,fetcher:typeof fetch=fetch):Promise<WebKnowledgePayload>{
 let url:URL;try{url=new URL(sourceUrl);}catch{throw new Error("Approved source URL is invalid.");}
 if(url.protocol!=="https:"||url.username||url.password||!isApprovedKnowledgeHost(url.hostname)||url.port&&url.port!=="443")throw new Error("Only HTTPS URLs on the approved knowledge-source host list can be fetched.");
 let response:Response;try{response=await fetcher(url.toString(),{method:"GET",redirect:"error",signal:AbortSignal.timeout(15_000),headers:{accept:"text/html, text/plain, application/pdf"}});}catch{throw new Error("The approved source could not be fetched safely.");}
 if(!response.ok)throw new Error(`The approved source returned HTTP ${response.status}.`);
 const mimeType=(response.headers.get("content-type")||"").split(";")[0].trim().toLowerCase();
 const accepted=mimeType==="application/pdf"||mimeType==="text/html"||mimeType==="application/xhtml+xml"||mimeType==="text/plain";
 if(!accepted)throw new Error("Only PDF, plain text, and HTML sources are supported.");
 const declared=Number(response.headers.get("content-length")||0);if(declared>MAX_BYTES)throw new Error("The approved source is larger than 20 MB.");
 if(!response.body)throw new Error("The approved source returned no content.");
 const reader=response.body.getReader(),parts:Uint8Array[]=[];let total=0;
 try{while(true){const {done,value}=await reader.read();if(done)break;total+=value.byteLength;if(total>MAX_BYTES){await reader.cancel();throw new Error("The approved source is larger than 20 MB.");}parts.push(value);}}catch(error){await reader.cancel().catch(()=>{});throw error;}
 if(!total)throw new Error("The approved source is empty.");
 const bytes=new Uint8Array(total);let offset=0;for(const part of parts){bytes.set(part,offset);offset+=part.byteLength;}
 const type=mimeType==="application/xhtml+xml"?"text/html":mimeType,extension=type==="application/pdf"?"pdf":type==="text/plain"?"txt":"html";
 return {fileName:`approved-source.${extension}`,mimeType:type,bytes,retrievedAt:new Date().toISOString(),sourceUrl:url.toString()};
}
