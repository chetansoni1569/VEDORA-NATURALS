import {detectConcern,getConcernProductCriteria,type ConcernType} from "@/lib/wellness";
import {needsTrustedWebSearch} from "@/lib/ai-fallback";

export type VedaIntentType="greeting"|"general"|"coding"|"education"|"wellness"|"product"|"current";
export type VedaIntent={type:VedaIntentType;concernType:ConcernType;contextQuery:string;contextualFollowUp:boolean;useRag:boolean;useTavily:boolean;explicitSources:boolean;productRequest:boolean;wellness:boolean;};
type HistoryItem={role:"user"|"assistant";content:string};

const greeting=/^(?:hi|hello|hey|hiya|howdy|namaste|नमस्ते|नमस्कार|good\s+(?:morning|afternoon|evening)|how are you)[\s😊👋!.?,]*$/i;
const contextualFollowUpPattern=/^(?:(?:and\s+)?(?:what about|how about|can i use|is it|will it|any|what if|explain|tell me more|why|how often|how long|what else|side effects?|daily|weekly|it|this|that|same)\b|.{0,45}\b(?:it|this|that|daily|weekly|side effects?)\b)[?!.\s]*$/i;
const productRequest=/\b(products?|recommend(?:ations?)?|what should i buy|what can i buy|available to buy|catalog(?:ue)?|price|shopping|buy|purchase|do you (?:sell|carry|stock)|where can i (?:buy|get)|show me (?:products?|moisturizers?|face oils?|serums?|soaps?|cleansers?|kits?))\b/i;
const sourceRequest=/\b(sources?|citations?|references?|research papers?|links?)\b/i;
const wellnessTerms=/\b(ayurved\w*|dosha\w*|wellness|remed(?:y|ies)|herb\w*|ingredient\w*|skin\s*care|hair\s*care|scalp|coconut oil|aloe|amla|neem|acne|dandruff|dry skin|oily skin|hair ?fall|hair ?loss|digestion|indigestion|rash|itch(?:y|ing)|baal|jhad|gir(?:na|te)|twacha|chehra|khujli|muhase|daane|rusi|pet.{0,12}gas|bad.?hazmi)\b/i;
const codingTerms=/\b(code|coding|program(?:ming)?|python|javascript|typescript|react|next\.js|debug|algorithm|function|compiler|database query|sql)\b/i;
const educationTerms=/\b(explain|teach me|study|homework|for school|for class|beginner|what is|how does|why does|define|meaning of)\b/i;

export function detectVedaIntent(message:string,history:HistoryItem[]=[]):VedaIntent{
 const latest=message.trim(),previousUser=history.filter(item=>item.role==="user").slice(-5).map(item=>item.content).join(" ");
 const greetingOnly=greeting.test(latest);
 const contextualFollowUp=!greetingOnly&&previousUser.length>0&&contextualFollowUpPattern.test(latest);
 const contextQuery=contextualFollowUp?`${previousUser} ${latest}`:latest;
 const recentContext=history.slice(-8).map(item=>item.content).join(" ");
 let concernType=detectConcern(latest);
 if(concernType==="general"&&(contextualFollowUp||/\b(?:coconut|olive|tea tree|aloe|amla|neem)\s+oil\b/i.test(latest)))concernType=detectConcern(recentContext);
 const current=needsTrustedWebSearch(latest);
 const explicitProduct=productRequest.test(latest);
 const explicitSources=sourceRequest.test(latest);
 const wellness=concernType!=="general"||wellnessTerms.test(latest)||contextualFollowUp&&wellnessTerms.test(contextQuery);
 const type:VedaIntentType=greetingOnly?"greeting":current?"current":explicitProduct?"product":wellness?"wellness":codingTerms.test(latest)?"coding":educationTerms.test(latest)?"education":"general";
 const useRag=!greetingOnly&&wellness&&(/\b(ayurved\w*|herb\w*|remed\w*|ingredient\w*|safety|side effects?|allerg\w*|interaction\w*|evidence|research|source|hair|skin|scalp|dosha)\b/i.test(contextQuery));
 return {type,concernType,contextQuery,contextualFollowUp,useRag,useTavily:current||explicitSources,explicitSources,productRequest:explicitProduct,wellness};
}

export type VedaGeneration={answer:string;followUpQuestion:string;showWellnessDetails:boolean;showProducts:boolean;showSources:boolean};
export function parseVedaGeneration(raw:string):VedaGeneration|null{
 try{const cleaned=raw.trim().replace(/^```(?:json)?\s*/i,"").replace(/\s*```$/i,"");const value=JSON.parse(cleaned) as Record<string,unknown>;
  if(typeof value.answer!=="string"||value.answer.trim().length<2||value.answer.length>4000)return null;
  if(typeof value.followUpQuestion!=="string"||value.followUpQuestion.length>240)return null;
  if(typeof value.showWellnessDetails!=="boolean"||typeof value.showProducts!=="boolean"||typeof value.showSources!=="boolean")return null;
  return {answer:value.answer.trim(),followUpQuestion:value.followUpQuestion.trim(),showWellnessDetails:value.showWellnessDetails,showProducts:value.showProducts,showSources:value.showSources};
 }catch{return null;}
}

export function resolveVedaDisplay(intent:VedaIntent,generation:VedaGeneration,verifiedProductCount:number){
 const concernHasRelevantCollection=intent.wellness&&Boolean(getConcernProductCriteria(intent.concernType).category);
 return {
  wellnessDetails:intent.wellness&&generation.showWellnessDetails,
  products:verifiedProductCount>0&&(intent.productRequest||concernHasRelevantCollection),
  sources:intent.explicitSources||intent.useTavily||generation.showSources&&intent.wellness,
  followUp:intent.type!=="greeting"&&generation.followUpQuestion.length>0?generation.followUpQuestion:undefined,
 };
}
