export type GeminiProviderError={httpStatus:number;providerStatus:string;message:string;quotaIds:string[];quotaMetrics:string[]};
type ErrorShape={status?:number;code?:number;name?:string;message?:string};
function safeText(value:unknown,apiKey?:string){let text=String(value||"");if(apiKey)text=text.replaceAll(apiKey,"[REDACTED]");return text.replace(/AIza[\w-]{20,}/g,"[REDACTED]").replace(/[\r\n\t]+/g," ").slice(0,1000);}
export function getGeminiProviderError(error:unknown,apiKey?:string):GeminiProviderError{
 const err=error as ErrorShape;let body:Record<string,unknown>={};try{const parsed=JSON.parse(String(err?.message||""));if(parsed&&typeof parsed==="object")body=parsed as Record<string,unknown>;}catch{}
 const payload=body.error&&typeof body.error==="object"?body.error as Record<string,unknown>:body;
 const details=Array.isArray(payload.details)?payload.details as Record<string,unknown>[]:[];
 const violations=details.flatMap(detail=>Array.isArray(detail.violations)?detail.violations as Record<string,unknown>[]:[]);
 return {httpStatus:Number(err?.status||payload.code||err?.code||0),providerStatus:safeText(payload.status||"",apiKey),message:safeText(payload.message||err?.message||err?.name||"Unknown provider error",apiKey),quotaIds:violations.map(item=>safeText(item.quotaId,apiKey)).filter(Boolean).slice(0,8),quotaMetrics:violations.map(item=>safeText(item.quotaMetric,apiKey)).filter(Boolean).slice(0,8)};
}
export function classifyGeminiError(error:unknown,model:string,apiKey?:string){
 const info=getGeminiProviderError(error,apiKey),lower=info.message.toLowerCase(),quota=(info.quotaIds.join(" ")+" "+info.quotaMetrics.join(" ")).toLowerCase();
 if(info.httpStatus===401||info.httpStatus===403||/api[_ ]key[_ ]invalid|invalid api key|unauthorized/.test(lower)||info.providerStatus==="UNAUTHENTICATED")return {status:503,category:"credentials",message:"Gemini rejected the configured credentials or this key lacks permission for the selected model. Check the key and model access in Google AI Studio."};
 if(info.httpStatus===429){const daily=/per.?day|daily|requestsperday|tokensperday/.test(quota);return daily?{status:429,category:"daily_quota",message:"The selected Gemini model has exhausted its daily quota for this project. No additional Gemini generation request was sent. Check the model’s quota and billing in Google AI Studio, or wait for its reset."}:{status:429,category:"rate_limit",message:"The selected Gemini model is temporarily rate-limited. No additional Gemini generation request was sent; wait briefly before trying again."};}
 if(info.httpStatus===404)return {status:503,category:"model_unavailable",message:`The configured Gemini model (${model}) was not found or is unavailable to this key. Check the exact model ID and access in Google AI Studio.`};
 if(info.httpStatus===503||info.httpStatus===504)return {status:503,category:"provider_unavailable",message:"Gemini is temporarily unavailable. Please try again shortly."};
 if(/timeout|fetch failed|network/.test(lower))return {status:503,category:"network",message:"Gemini could not be reached. Check your connection and try again."};
 return {status:502,category:"provider_error",message:"Gemini could not complete this request. Please try again in a moment."};
}
export function shouldFallbackGemini(error:unknown,apiKey?:string){const info=getGeminiProviderError(error,apiKey),name=String((error as ErrorShape)?.name||"").toLowerCase();return info.httpStatus===503||info.httpStatus===504||name.includes("timeout")||name.includes("connection")||/fetch failed|network/.test(info.message.toLowerCase());}
