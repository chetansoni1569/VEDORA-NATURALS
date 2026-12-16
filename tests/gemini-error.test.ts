import test from "node:test";
import assert from "node:assert/strict";
import {classifyGeminiError,getGeminiProviderError,shouldFallbackGemini} from "../src/lib/gemini-error";
function apiError(status:number,message:string,statusText:string,details:unknown[]=[]){return Object.assign(new Error(JSON.stringify({error:{code:status,message,status:statusText,details}})),{status});}
test("Gemini 429 daily quota is identified and never triggers fallback",()=>{
 const err=apiError(429,"Quota exceeded","RESOURCE_EXHAUSTED",[{violations:[{quotaId:"GenerateRequestsPerDayPerProjectPerModel-FreeTier",quotaMetric:"generativelanguage.googleapis.com/generate_content_free_tier_requests"}]}]);
 const result=classifyGeminiError(err,"gemini-3.8-flash");assert.equal(result.category,"daily_quota");assert.equal(shouldFallbackGemini(err),false);assert.match(result.message,/daily quota/);assert.match(result.message,/No additional Gemini generation request/);
});
test("Gemini 429 request throttling is distinguished from daily quota",()=>{
 const err=apiError(429,"Too many requests","RESOURCE_EXHAUSTED",[{violations:[{quotaId:"GenerateRequestsPerMinutePerProjectPerModel"}]}]);
 assert.equal(classifyGeminiError(err,"gemini-3.8-flash").category,"rate_limit");assert.equal(shouldFallbackGemini(err),false);
});
test("Gemini errors distinguish credentials and unavailable model",()=>{
 assert.equal(classifyGeminiError(apiError(403,"API key not valid","PERMISSION_DENIED"),"gemini-3.8-flash").category,"credentials");
 assert.equal(classifyGeminiError(apiError(404,"Model not found","NOT_FOUND"),"gemini-3.8-flash").category,"model_unavailable");
});
test("Gemini provider diagnostics redact credentials and retry only transient service failures",()=>{
 const key="test-secret-key";const err=apiError(503,"temporary failure token "+key,"UNAVAILABLE");const info=getGeminiProviderError(err,key);assert.ok(!info.message.includes(key));assert.equal(shouldFallbackGemini(err,key),true);assert.equal(shouldFallbackGemini(apiError(403,"permission denied","PERMISSION_DENIED"),key),false);
});
