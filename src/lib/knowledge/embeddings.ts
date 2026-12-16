import {GoogleGenAI} from "@google/genai";

export const EMBEDDING_MODEL=process.env.GEMINI_EMBEDDING_MODEL||"gemini-embedding-001";
export const EMBEDDING_DIMENSIONS=Number(process.env.GEMINI_EMBEDDING_DIMENSIONS||768);
export type EmbeddingTask="RETRIEVAL_DOCUMENT"|"RETRIEVAL_QUERY";
let gemini:GoogleGenAI|undefined;
function getGemini(){const key=process.env.GEMINI_API_KEY;if(!key)throw new Error("GEMINI_API_KEY is required for embedding generation.");gemini??=new GoogleGenAI({apiKey:key,httpOptions:{timeout:30000,retryOptions:{attempts:2,initialDelay:0.5,maxDelay:2,expBase:2,jitter:0.2,httpStatusCodes:[408,500,502,503,504]}}});return gemini;}
export async function embedText(text:string,taskType:EmbeddingTask):Promise<number[]>{
 if(!text.trim())throw new Error("Embedding input must not be empty.");
 if(!Number.isInteger(EMBEDDING_DIMENSIONS)||EMBEDDING_DIMENSIONS<128||EMBEDDING_DIMENSIONS>3072)throw new Error("GEMINI_EMBEDDING_DIMENSIONS must be an integer from 128 to 3072.");
 const response=await getGemini().models.embedContent({model:EMBEDDING_MODEL,contents:text,config:{taskType,outputDimensionality:EMBEDDING_DIMENSIONS}});
 const vector=response.embeddings?.[0]?.values;
 if(!vector||vector.length!==EMBEDDING_DIMENSIONS||vector.some(n=>!Number.isFinite(n)))throw new Error(`Embedding dimension mismatch. Expected ${EMBEDDING_DIMENSIONS}.`);
 return vector;
}
export async function embedTexts(texts:string[],taskType:EmbeddingTask):Promise<number[][]>{
 const vectors:number[][]=[];for(let i=0;i<texts.length;i+=16){const batch=texts.slice(i,i+16);const response=await getGemini().models.embedContent({model:EMBEDDING_MODEL,contents:batch,config:{taskType,outputDimensionality:EMBEDDING_DIMENSIONS}});const outputs=response.embeddings||[];if(outputs.length!==batch.length)throw new Error("Embedding provider returned an unexpected batch size.");for(const output of outputs){const vector=output.values;if(!vector||vector.length!==EMBEDDING_DIMENSIONS||vector.some(n=>!Number.isFinite(n)))throw new Error(`Embedding dimension mismatch. Expected ${EMBEDDING_DIMENSIONS}.`);vectors.push(vector);}}
 return vectors;
}
