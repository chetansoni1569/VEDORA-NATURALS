import {createHash} from "node:crypto";
import {cleanText,extractHtml} from "@/lib/rag";
import {embedTexts} from "@/lib/knowledge/embeddings";

export type IngestionDocumentType="pdf"|"text"|"html";
export type IngestionChunk={index:number;text:string;sha256:string;embedding:number[]};
const MAX_FILE_BYTES=20*1024*1024;
const ACCEPTED:Record<string,IngestionDocumentType>={"application/pdf":"pdf","text/plain":"text","text/html":"html"};
export function sha256(content:string|Uint8Array){return createHash("sha256").update(content).digest("hex");}
export function splitKnowledgeText(input:string,chunkChars=3600,overlapChars=300){
 const text=cleanText(input);if(!text)return [];
 if(!Number.isInteger(chunkChars)||chunkChars<500||chunkChars>8000||overlapChars<0||overlapChars>=chunkChars)throw new Error("Invalid chunking configuration.");
 const chunks:string[]=[];let start=0;
 while(start<text.length){let end=Math.min(text.length,start+chunkChars);if(end<text.length){const paragraph=text.lastIndexOf("\n",end);const space=text.lastIndexOf(" ",end);const boundary=Math.max(paragraph,space);if(boundary>start+Math.floor(chunkChars*.65))end=boundary;}
  const chunk=text.slice(start,end).trim();if(chunk)chunks.push(chunk);if(end>=text.length)break;start=Math.max(start+1,end-overlapChars);
 }
 return chunks;
}
async function extractPdfText(data:Uint8Array){
 const {PDFParse}=await import("pdf-parse");const parser=new PDFParse({data});try{const result=await parser.getText();return cleanText(result.text);}finally{await parser.destroy();}
}
export async function extractKnowledgeText(input:{fileName:string;mimeType:string;bytes:Uint8Array}){
 const {mimeType,bytes}=input;if(bytes.byteLength===0||bytes.byteLength>MAX_FILE_BYTES)throw new Error("Document must be between 1 byte and 20 MB.");
 const type=ACCEPTED[mimeType];if(!type)throw new Error("Only PDF, plain text, and HTML documents are accepted.");
 if(type==="pdf"){
  if(bytes[0]!==0x25||bytes[1]!==0x50||bytes[2]!==0x44||bytes[3]!==0x46)throw new Error("PDF signature is invalid.");
  const text=await extractPdfText(bytes);if(!text)throw new Error("No extractable text was found in this PDF; OCR is not enabled.");return {type,text};
 }
 const decoded=new TextDecoder("utf-8",{fatal:true}).decode(bytes);
 const text=type==="html"?extractHtml(decoded):cleanText(decoded);
 if(!text)throw new Error("The document contains no extractable text.");
 return {type,text};
}
export async function createEmbeddedChunks(text:string){
 const chunks=splitKnowledgeText(text);if(!chunks.length)throw new Error("No document chunks were produced.");
 const vectors=await embedTexts(chunks,"RETRIEVAL_DOCUMENT");
 if(vectors.length!==chunks.length)throw new Error("Embedding batch did not match chunk count.");
 return chunks.map((chunk,index)=>({index,text:chunk,sha256:sha256(chunk),embedding:vectors[index]} satisfies IngestionChunk));
}
