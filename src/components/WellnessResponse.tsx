"use client";
import Link from "next/link";
import {useState} from "react";
import {ArrowUpRight,ChevronDown,Plus,ShieldAlert} from "lucide-react";
import {imageUrl,money,Product} from "@/lib/products";
import {StructuredWellnessResponse} from "@/lib/wellness";
import {useCart} from "@/components/CartContext";

function ResponseSection({title,children,className=""}:{title:string;children:React.ReactNode;className?:string}){
 return <section className={`wellness-section ${className}`}><h3>{title}</h3>{children}</section>;
}
export function UnderstandingSection({data}:{data:StructuredWellnessResponse["understanding"]}){
 return <ResponseSection title="Understanding Your Concern"><p>{data.summary}</p>{data.possibleFactors.length>0&&<><h4>Possible contributing factors</h4><ul>{data.possibleFactors.map(x=><li key={x}>{x}</li>)}</ul></>}</ResponseSection>;
}
export function AyurvedicPerspectiveSection({data}:{data:StructuredWellnessResponse["ayurvedicPerspective"]}){
 return <ResponseSection title="Ayurvedic Perspective"><p>{data.traditionalContext}</p><p className="evidence-note">{data.evidenceContext}</p></ResponseSection>;
}
export function RetrievedEvidenceSection({items}:{items:StructuredWellnessResponse["retrievedEvidence"]}){
 if(!items.length)return null;
 return <ResponseSection title="Related Verified Sources"><ul className="web-fallback-sources">{items.slice(0,3).map(item=><li key={item.chunkId}><a href={item.sourceUrl} target="_blank" rel="noreferrer">{item.sourceTitle||item.title} <ArrowUpRight size={13}/></a><small>{item.evidenceCategory.replaceAll("_"," ")} · verified</small></li>)}</ul></ResponseSection>;
}
function HomeCareCard({item}:{item:StructuredWellnessResponse["homeCare"][number]}){
 return <article className="home-care-card"><img src={item.image} alt=""/><div className="home-care-copy"><h4>{item.name}</h4><p>{item.purpose}</p><details><summary>Evidence, safety & how to use <ChevronDown size={15}/></summary><div className="care-details"><p><b>Evidence & limits</b>{item.evidence}</p><p><b>Possible risks</b>{item.risks}</p><p><b>Who should avoid it</b>{item.avoidIf}</p><p><b>How to use</b>{item.howToUse}</p><p><b>Frequency</b>{item.frequency}</p><p><b>Patch test</b>{item.patchTest}</p></div></details></div></article>;
}
export function HomeCareSection({items}:{items:StructuredWellnessResponse["homeCare"]}){
 if(!items.length)return null;
 return <ResponseSection title="Home Remedies & Natural Ingredients"><div className="home-care-list">{items.map(item=><HomeCareCard key={item.name} item={item}/>)}</div></ResponseSection>;
}
export function RoutineSection({routine,avoid}:{routine:StructuredWellnessResponse["dailyRoutine"];avoid:StructuredWellnessResponse["whatToAvoid"]}){
 if(!routine.length&&!avoid.length)return null;
 return <ResponseSection title="Simple Daily Routine">{routine.length>0&&<ul>{routine.slice(0,3).map((item,index)=><li key={`${item.time}-${index}`}><b>{item.time}:</b> {item.instruction}</li>)}</ul>}{avoid.length>0&&<><h4>What to avoid</h4><ul>{avoid.slice(0,3).map((item,index)=><li key={index}>{item}</li>)}</ul></>}</ResponseSection>;
}
function ProductRecommendationCard({product}:{product:Product}){
 const cart=useCart();const[added,setAdded]=useState(false);
 return <article className="wellness-product-card"><Link href={`/product/${encodeURIComponent(product.slug||product.id)}`} className="wellness-product-image">{product.image?<img src={imageUrl(product.image,600)} alt={product.name}/>:<span>Product image unavailable</span>}</Link><div className="wellness-product-info"><div className="wellness-product-heading"><h4>{product.name}</h4><b>{money(product.price)}</b></div><p>{product.description}</p><p><b>Main ingredients:</b> {product.ingredients.join(", ")}</p><p><b>Intended use:</b> {product.category} · {product.subcategory}</p><p><b>Availability:</b> {product.availability}</p><div className="wellness-product-actions"><Link href={`/product/${encodeURIComponent(product.slug||product.id)}`}>View Product <ArrowUpRight size={14}/></Link><button type="button" onClick={()=>void cart.add(product).then(ok=>setAdded(ok))}>{added?"Added to bag":"Add to cart"}<Plus size={14}/></button></div>{cart.error&&<small role="alert">{cart.error}</small>}</div></article>;
}
export function ProductRecommendationsSection({products}:{products:Product[]}){
 if(!products.length)return null;
 return <ResponseSection title="VEDORA NATURALS catalogue match"><p>General wellness guidance above is educational. This optional product match has verified catalogue information; it is not a treatment and does not guarantee a cure.</p><div className="wellness-product-list">{products.map(p=><ProductRecommendationCard key={p.id} product={p}/>)}</div></ResponseSection>;
}
export function WebFallbackResponseView({data}:{data:{mode:"groq"|"extractive";answer:string;sources:Array<{title:string;url:string;domain:string;excerpt:string;score:number}>;products:Product[];safetyNotice:string}}){
 return <div className="wellness-response"><div className="wellness-response-label">VEDA AI · {data.mode==="groq"?"SOURCE-GROUNDED RESPONSE":"EXTRACTIVE SOURCE SUMMARY"}</div><ResponseSection title="Information from Trusted Web Sources"><p className="fallback-answer">{data.answer}</p><small className="web-source-disclaimer">Live search results are educational and have not been independently reviewed by VEDORA.</small><ul className="web-fallback-sources">{data.sources.slice(0,3).map((source,index)=><li key={`${source.url}-${index}`}><a href={source.url} target="_blank" rel="noreferrer">{source.title} <ArrowUpRight size={13}/></a><small>{source.domain}</small></li>)}</ul></ResponseSection><ProductRecommendationsSection products={data.products}/><div className="wellness-safety"><ShieldAlert size={16}/><p>{data.safetyNotice}</p></div></div>;
}
export function FollowUpSection({questions}:{questions:string[]}){
 if(!questions.length)return null;
 return <ResponseSection title="One Follow-up Question"><ul className="follow-up-list">{questions.slice(0,1).map((q,i)=><li key={`${i}-${q}`}>{q}</li>)}</ul></ResponseSection>;
}
export function ReferenceSection({references}:{references:StructuredWellnessResponse["references"]}){
 if(!references.length)return null;
 return <ResponseSection title="Sources" className="reference-section"><ul>{references.slice(0,3).map(r=><li key={r.url}><a href={r.url} target="_blank" rel="noreferrer">{r.title}<ArrowUpRight size={13}/></a></li>)}</ul></ResponseSection>;
}
export function WellnessResponseView({data,answerMode="gemini",display}:{data:StructuredWellnessResponse;answerMode?:"gemini"|"groq"|"verified_rag";display?:{wellnessDetails:boolean;products:boolean;sources:boolean}}){
 if(!display?.wellnessDetails&&!display?.products)return null;
 return <div className="wellness-response">{display?.wellnessDetails&&<><div className="wellness-response-label">{answerMode==="verified_rag"?"VEDA AI · VERIFIED GUIDANCE":answerMode==="groq"?"VEDA AI · WELLNESS GUIDANCE":"VEDA AI · WELLNESS GUIDANCE"}</div>{data.concernType!=="general"&&<AyurvedicPerspectiveSection data={data.ayurvedicPerspective}/>}<HomeCareSection items={data.homeCare}/><RoutineSection routine={data.dailyRoutine} avoid={data.whatToAvoid}/><div className="wellness-safety"><ShieldAlert size={16}/><p>{data.safetyNotice}</p></div></>}{display?.products&&<ProductRecommendationsSection products={data.products}/>}</div>;
}
