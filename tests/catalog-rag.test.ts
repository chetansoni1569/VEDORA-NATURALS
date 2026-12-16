import test from "node:test";
import assert from "node:assert/strict";
import {existsSync} from "node:fs";
import {join} from "node:path";
import {catalogSlugForRoute,categories,getDemoProducts,getDevelopmentProducts,getPublicProducts,isPublicCatalogProduct,isVerifiedAvailableProduct,products,subcategorySlugForRoute} from "../src/lib/products";
import {chunkDocument,cleanText,extractHtml,recommendVerifiedProducts,retrieve,safetyCheck,searchCatalog,documents} from "../src/lib/rag";
import {isValidImagePayload} from "../src/lib/image-validation";

test("catalog exposes only the four requested top-level collections",()=>{
 assert.deepEqual(categories.map(c=>[c.name,c.slug]),[
  ["Ayurvedic Skincare","skincare"],["Herbs & Ingredients","herbs"],["Herbal Medicines","medicines"],["Wellness Kits & Combos","kits"]
 ]);
 assert.equal(new Set(categories.map(c=>c.slug)).size,4);
 assert.deepEqual(categories.map(c=>c.subcategories),[
  ["Soaps & Cleansers","Moisturizers","Lip Care","Face Oils","Serums","Face Masks & Ubtan","Hair Care","Body Lotions"],
  ["Ashwagandha","Giloy","Amla","Neem","Tulsi","Herbal Powders","Botanical Extracts"],
  ["Herbal Tablets","Herbal Capsules","Churnas","Herbal Syrups","Traditional Formulations"],
  ["Skincare Kits","Hair Care Kits","Daily Wellness Kits","Herbal Combos","Gift Boxes"]
 ]);
});

test("current storefront routes map to legacy catalog slugs without changing the database",()=>{
 assert.equal(catalogSlugForRoute("herbal-medicines"),"medicines");
 assert.equal(catalogSlugForRoute("wellness-kits-combos"),"kits");
 assert.equal(catalogSlugForRoute("skincare"),"skincare");
 assert.equal(catalogSlugForRoute("herbs"),"herbs");
 assert.equal(subcategorySlugForRoute("herbs","Ashwagandha"),"single-herbs");
 assert.equal(subcategorySlugForRoute("medicines","Churnas"),"churna-powders");
});

test("frontend demo catalog provides at least three clearly separate samples per collection",()=>{
 for(const category of categories){
  const demo=getDemoProducts({categorySlug:category.slug});
  assert.ok(demo.length>=3,category.name);
  assert.ok(demo.every(product=>product.category===category.name&&product.sample&&!product.published&&!product.informationVerified&&product.availability!=="available"));
 }
 assert.equal(getDemoProducts({categorySlug:"herbs",subcategorySlug:"ashwagandha"})[0]?.id,"demo-ashwagandha-powder");
 assert.equal(getDemoProducts({categorySlug:"herbs",query:"giloy"})[0]?.id,"demo-giloy-powder");
});

test("every sample product uses an existing product-specific local placeholder image",()=>{
 for(const product of products){
  assert.match(product.image,/^\/products\/[a-z0-9-]+\.svg$/);
  assert.equal(existsSync(join(process.cwd(),"public",product.image.slice(1))),true,product.name);
 }
 const amla=products.find(product=>product.id==="amla-powder");
 assert.equal(amla?.image,"/products/amla-fruit-powder.svg");
});

test("all demo products declare sample status, allergen, and safety data",()=>{
 assert.ok(products.length>=9);
 for(const product of products){assert.equal(product.sample,true);assert.equal(product.published,false);assert.equal(product.informationVerified,false);assert.ok(product.subcategory);assert.ok(product.allergens.length);assert.ok(product.safety);}
});

test("public product queries exclude unpublished, sample, unverified, and unavailable records by default",()=>{
 const eligible={...products[0],id:"verified-oil",published:true,sample:false,informationVerified:true,availability:"available"};
 const records=[eligible,{...eligible,id:"draft",published:false},{...eligible,id:"sample",sample:true},{...eligible,id:"unverified",informationVerified:false},{...eligible,id:"unavailable",availability:"unavailable"}];
 assert.deepEqual(records.filter(isPublicCatalogProduct).map(p=>p.id),["verified-oil"]);
 assert.deepEqual(getPublicProducts(),[]);
 assert.equal(getDevelopmentProducts().length,16);
 assert.deepEqual(searchCatalog("face oil"),[]);
 assert.equal(searchCatalog("face oil",{includeDevelopmentSamples:true})[0]?.id,"rose-face-oil");
});

test("wellness recommendations require published, available, verified products with a real image",()=>{
 const eligible={...products[0],published:true,sample:false,informationVerified:true,safetyVerified:true,availability:"available",price:490,image:"/products/verified-item.jpg",ingredients:["Verified botanical"],allergens:["None listed"],safety:"Verified safety information."};
 assert.equal(isVerifiedAvailableProduct(eligible),true);
 for(const product of [
  {...eligible,published:false},{...eligible,sample:true},{...eligible,informationVerified:false},
  {...eligible,safetyVerified:false},{...eligible,availability:"unavailable"},{...eligible,image:""},
  {...eligible,ingredients:["Unverified ingredient"]},{...eligible,price:Number.NaN}
 ])assert.equal(isVerifiedAvailableProduct(product),false);
});

test("product search and recommendations require verified records",()=>{
 assert.deepEqual(recommendVerifiedProducts("skincare"),[]);
});

test("safety rules escalate emergencies and caution medicine questions",()=>{
 assert.equal(safetyCheck("rapidly spreading redness and fever"),"urgent");
 assert.equal(safetyCheck("Can I take this with my medication?"),"caution");
 assert.equal(safetyCheck("What is a traditional skincare ingredient?"),"general");
 assert.equal(safetyCheck("I am vomiting blood and have severe abdominal pain"),"urgent");
 assert.equal(safetyCheck("I have mild bloating after dinner"),"general");
});

test("local retrieval reports demo provenance rather than implying verified sources",()=>{
 const hits=retrieve("traditional wellness evidence");
 assert.ok(hits.length>0);
 assert.ok(hits.every(x=>x.status==="demo"&&x.source.includes("Local")));
});

test("text cleaning, HTML extraction, and chunk metadata preserve provenance",()=>{
 assert.equal(cleanText("one\u0000  two\n\n\nthree"),"one two\n\nthree");
 assert.equal(extractHtml("<h1>Herb</h1><script>secret()</script><p>Context &amp; caution</p>"),"Herb Context & caution");
 const doc={...documents[0],text:"Ayurveda ".repeat(240)};
 const chunks=chunkDocument(doc,120,20);
 assert.ok(chunks.length>1);
 assert.ok(chunks.every(c=>c.documentId===doc.id&&c.source===doc.source&&c.license===doc.license));
});

test("image payload validation checks supported MIME and file signatures",()=>{
 const png=Buffer.from([137,80,78,71,13,10,26,10]).toString("base64");
 assert.equal(isValidImagePayload(png,"image/png"),true);
 assert.equal(isValidImagePayload(png,"image/jpeg"),false);
 assert.equal(isValidImagePayload("not-base64!","image/png"),false);
 assert.equal(isValidImagePayload("AAAA","image/gif"),false);
});

import {buildWellnessEnvelope,detectConcern,getConcernGuidance,parseStructuredSummary,verifiedProductMatches} from "../src/lib/wellness";

test("wellness concern profiles select grounded care guidance for requested examples",()=>{
 for(const [prompt,expected] of [["I have hair fall","hair-fall"],["My skin is very dry","dry-skin"],["I have acne and pimples","acne"],["My scalp has dandruff and itching","dandruff"]] as const){
  assert.equal(detectConcern(prompt),expected);
  const profile=getConcernGuidance(expected);
  assert.ok(profile.references.length>0);
  assert.ok(profile.care.every(item=>item.evidence&&item.risks&&item.avoidIf&&item.howToUse&&item.frequency&&item.patchTest));
 }
});

test("oily skin and digestion concerns get tailored conservative guidance",()=>{
 assert.equal(detectConcern("My face is very oily"),"oily-skin");
 assert.equal(detectConcern("I have bloating and indigestion"),"digestion");
 const oily=getConcernGuidance("oily-skin");assert.match(oily.care[0].howToUse,/oil-free/i);assert.equal(oily.routine.length>0,true);
 const digestion=getConcernGuidance("digestion");assert.equal(digestion.care.length,0);assert.ok(digestion.references.some(ref=>ref.url.includes("nhs.uk")));assert.equal(digestion.followUp.length>0,true);
});

test("hair care does not claim household ingredients regrow hair",()=>{
 const care=getConcernGuidance("hair-fall").care;
 assert.equal(care.some(item=>/onion|amla|egg/i.test(item.name)),false);
 assert.ok(care.every(item=>!/(proven|guaranteed).{0,30}(regrow|hair growth)/i.test(item.evidence)));
});

test("recommendations never include sample or unverified catalogue records",()=>{
 for(const concern of ["hair-fall","dry-skin","acne","dandruff","general"] as const){
  const matches=verifiedProductMatches(concern);
  assert.ok(matches.every(p=>!p.sample&&p.informationVerified&&p.availability.toLowerCase()==="available"));
 }
 assert.deepEqual(verifiedProductMatches("hair-fall"),[]);
});

test("wellness response is structured and reports catalog/source state explicitly",()=>{
 const response=buildWellnessEnvelope("acne",{summary:"You described acne-like breakouts.",followUpQuestions:["How long has this been happening?"]});
 assert.equal(response.concernType,"acne");
 assert.equal(response.homeCare.length,1);
 assert.equal(response.products.length,0);
 assert.ok(response.references.some(r=>r.url.includes("aad.org")));
 assert.equal(response.followUpQuestions.length,1);
 assert.ok(response.dailyRoutine.length>0);assert.ok(response.whatToAvoid.length>0);
 assert.ok(response.references.length<=3);
});

test("structured Gemini summary parsing rejects malformed content",()=>{
 assert.deepEqual(parseStructuredSummary(JSON.stringify({summary:"Dry skin concern.",followUpQuestions:["How long?"]})),{summary:"Dry skin concern.",followUpQuestions:["How long?"]});
 assert.equal(parseStructuredSummary("not json"),null);
 assert.equal(parseStructuredSummary(JSON.stringify({summary:"x",followUpQuestions:[]})),null);
});

test("safety escalation does not treat ordinary facial skin concerns as emergencies",()=>{
 assert.equal(safetyCheck("I have dry skin on my face"),"general");
 assert.equal(safetyCheck("My face is swelling and I am having difficulty breathing"),"urgent");
});
