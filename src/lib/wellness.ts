import {Product,products} from "@/lib/products";

export type ConcernType="hair-fall"|"dry-skin"|"oily-skin"|"acne"|"dandruff"|"digestion"|"general";
export type WellnessReference={title:string;url:string;note:string};
export type KnowledgeEvidence={chunkId:string;documentId:string;title:string;sourceId:string;sourceTitle:string;sourceUrl:string;publicationDate:string|null;verificationStatus:"verified";evidenceCategory:string;excerpt:string;similarity:number;retrievalMethod?:"semantic"|"keyword"};
export type HomeCareItem={name:string;purpose:string;evidence:string;risks:string;avoidIf:string;howToUse:string;frequency:string;patchTest:string;image:string};
export type StructuredWellnessResponse={
 concernType:ConcernType;
 understanding:{summary:string;possibleFactors:string[]};
 ayurvedicPerspective:{traditionalContext:string;evidenceContext:string};
 homeCare:HomeCareItem[];
 products:Product[];
 followUpQuestions:string[];
 dailyRoutine:Array<{time:"Morning"|"Evening"|"Weekly";instruction:string}>;
 whatToAvoid:string[];
 references:WellnessReference[];
 retrievedEvidence:KnowledgeEvidence[];
 safetyNotice:string;
};

const AAD="American Academy of Dermatology";
const refs={
 ayurveda:{title:"Ayurvedic Medicine: In Depth",url:"https://www.nccih.nih.gov/health/ayurvedic-medicine-in-depth",note:"NCCIH describes Ayurveda as a traditional system and notes limited evidence for many conditions; some preparations may contain toxic metals."},
 hair:{title:"Do you have hair loss or hair shedding?",url:"https://www.aad.org/public/diseases/hair-loss/insider/shedding",note:`${AAD}: shedding can have several causes; a dermatologist can distinguish excess shedding from hair loss and identify causes.`},
 hairCare:{title:"Effect of mineral oil, sunflower oil, and coconut oil on prevention of hair damage",url:"https://pubmed.ncbi.nlm.nih.gov/12715094/",note:"A laboratory hair-fiber study found coconut oil reduced protein loss during grooming; it did not test treatment of follicle-related hair loss or hair regrowth."},
 dry:{title:"Dermatologists’ top tips for relieving dry skin",url:"https://www.aad.org/public/everyday-care/skin-care-basics/dry/dermatologists-tips-relieve-dry-skin",note:`${AAD}: use warm, short showers and apply a fragrance-free cream or ointment while skin is damp and when it feels dry.`},
 acne:{title:"Acne: Tips for managing",url:"https://www.aad.org/public/diseases/acne/skin-care/tips",note:`${AAD}: gentle, non-abrasive cleansing up to twice daily; avoid scrubbing and irritating products.`},
 dandruff:{title:"How to treat dandruff",url:"https://www.aad.org/news/how-to-treat-dandruff",note:`${AAD}: causes include oiliness and hair-care habits; mild cases may improve with regular washing. Persistent symptoms may need dandruff shampoo or clinical advice.`},
 oily:{title:"How to control oily skin",url:"https://www.aad.org/public/everyday-care/skin-care-basics/dry/oily-skin",note:"AAD recommends gentle cleansing up to twice daily and after sweating, without scrubbing."},
 digestion:{title:"Indigestion",url:"https://www.nhs.uk/conditions/indigestion/",note:"NHS self-care: notice personal triggers; limit tea/coffee and rich, spicy or fatty foods if they worsen symptoms, and avoid eating 3–4 hours before bed."},
 patch:{title:"How to test skin care products",url:"https://www.aad.org/public/everyday-care/skin-care-secrets/prevent-skin-problems/test-skin-care-products",note:`${AAD}: test a new product on a small area twice daily for 7–10 days; rinse-off products should stay on only as long as their label directs.`},
};
const guidance:Record<ConcernType,{label:string;factors:string[];care:HomeCareItem[];routine:Array<{time:"Morning"|"Evening"|"Weekly";instruction:string}>;avoid:string[];followUp:string;references:WellnessReference[]}>={
 "hair-fall":{
  label:"hair shedding or hair loss",
  factors:["Increased shedding and hair breakage can have different causes. Recent illness, stress, childbirth, some medicines, hereditary patterns, and scalp conditions are among possibilities; a chat cannot tell which applies."],
  care:[{name:"Coconut oil (optional hair-shaft conditioner)",purpose:"May reduce protein loss from hair fibers during grooming; this is a cosmetic hair-shaft use, not a treatment for shedding or regrowth.",evidence:"One laboratory hair-fiber study found reduced protein loss. It did not test clinical hair growth or treat the causes of hair loss; evidence for regrowth is not established.",risks:"May leave buildup or irritate the scalp; any new product can cause an unwanted reaction.",avoidIf:"Avoid if you have a known coconut allergy, an irritated/broken/infected scalp, or the oil causes itching, burning, or rash. Do not apply to the scalp if it worsens forehead acne.",howToUse:"If you choose to use it, apply a small amount to a small section of hair lengths before washing, following the product label. Do not use it as a scalp treatment for hair loss.",frequency:"No evidence-based frequency for hair loss or regrowth has been established.",patchTest:"For a new leave-on product, test a small area twice daily for 7–10 days; stop and wash it off if irritation develops.",image:"/wellness/coconut.svg"}],
  routine:[{time:"Morning",instruction:"Handle gently; avoid tight styles that pull."},{time:"Evening",instruction:"Note whether loss is patchy, from the roots, or breakage."},{time:"Weekly",instruction:"Arrange medical advice for persistent, patchy, or worsening loss."}],avoid:["Onion juice and supplements are not established hair-regrowth treatments."],followUp:"Is your hair shedding from the roots, or breaking along the strands?",references:[refs.hair,refs.hairCare]
 },
 "dry-skin":{
  label:"dry or flaky skin",
  factors:["Low humidity, hot or long bathing, harsh cleansers, and fragranced products can contribute to dryness. Persistent or painful dryness can have other causes that need assessment."],
  care:[{name:"Fragrance-free cream or ointment (petrolatum is one option)",purpose:"Helps reduce water loss and relieve ordinary dryness; it is skin care, not treatment for an undiagnosed rash.",evidence:"Dermatology guidance supports fragrance-free creams or ointments applied while skin is damp and again when dry. This is better supported than DIY botanical remedies for dry skin.",risks:"A product may sting or cause irritation/allergy; formulas vary. Stop if it burns, itches, or causes a rash.",avoidIf:"Avoid any formula with an ingredient you know you react to. Do not apply a cosmetic to broken, infected, or weeping skin without medical guidance.",howToUse:"After a short warm shower or washing, gently pat skin so it remains slightly damp, then apply a thin layer according to the product label.",frequency:"Apply after bathing and again whenever skin feels dry, as advised by dermatology guidance.",patchTest:"For a new leave-on product, test a quarter-sized area twice daily for 7–10 days; wash it off and stop if irritation develops.",image:"/wellness/moisturizer.svg"}],
  routine:[{time:"Morning",instruction:"Moisturize damp skin; use sunscreen outdoors."},{time:"Evening",instruction:"Use a short warm wash, then moisturize while skin is slightly damp."}],avoid:["Avoid hot long showers, harsh cleansers, and fragrance if they irritate you."],followUp:"Is the dryness on your face only, or elsewhere too?",references:[refs.dry,refs.patch]
 },
 "oily-skin":{
  label:"oily skin",
  factors:["Oiliness varies naturally and can be affected by skin care, weather, and hormones; oiliness alone does not diagnose acne."],
  care:[{name:"Gentle cleanser and oil-free moisturizer",purpose:"Gentle cleansing can reduce surface oil without stripping skin.",evidence:"AAD recommends a gentle foaming wash up to twice daily and after sweating; avoid scrubbing.",risks:"Harsh or alcohol-based cleansers may irritate; stop products that burn or cause rash.",avoidIf:"Avoid known allergens and products on broken or inflamed skin.",howToUse:"Use lukewarm water and fingertips. Choose oil-free, noncomedogenic moisturizer; broad-spectrum SPF 30+ outdoors.",frequency:"Cleanse up to twice daily and after sweating, per AAD guidance.",patchTest:"Try new leave-on products on a small area twice daily for 7–10 days; stop if irritated.",image:"/wellness/cleanser.svg"}],
  routine:[{time:"Morning",instruction:"Gentle cleanse, light oil-free moisturizer, and SPF 30+ outdoors."},{time:"Evening",instruction:"Remove makeup, cleanse gently, then moisturize."}],avoid:["Avoid alcohol-based cleansers, harsh scrubs, and rubbing blotting papers."],followUp:"Do you also have acne, or only excess oil?",references:[refs.oily,refs.patch]
 },
 acne:{
  label:"acne-like breakouts",
  factors:["Breakouts can be affected by hormones, inherited tendency, skin or hair products, and other factors. A text description cannot confirm that bumps are acne."],
  care:[{name:"Gentle, non-abrasive cleanser (not a DIY remedy)",purpose:"Supports gentle cleansing without adding an unverified ingredient treatment.",evidence:"Dermatology guidance recommends gentle cleansing up to twice daily and after sweating, and avoiding scrubbing. Kitchen ingredients are not established acne treatments and can irritate skin.",risks:"Any cleanser can irritate or dry skin; fragrance and harsh scrubbing can worsen irritation.",avoidIf:"Avoid products that have previously caused a reaction. Do not apply onion, lemon, toothpaste, essential oils, or abrasive scrubs to facial skin.",howToUse:"Use fingertips with lukewarm water, rinse gently, and pat dry. Choose a product labelled non-comedogenic when relevant.",frequency:"Up to twice daily and after sweating, consistent with AAD guidance; reduce or stop if irritated.",patchTest:"If the cleanser contains ingredients that irritate you, stop using it. Test new leave-on products on a small area twice daily for 7–10 days; follow the cleanser's rinse-off label.",image:"/wellness/cleanser.svg"}],
  routine:[{time:"Morning",instruction:"Gently cleanse; use noncomedogenic moisturizer and sunscreen."},{time:"Evening",instruction:"Remove makeup, cleanse gently, and moisturize."}],avoid:["Avoid scrubbing, picking, toothpaste, lemon, onion juice, and neat essential oils."],followUp:"Are the breakouts painful or leaving scars?",references:[refs.acne,refs.patch]
 },
 dandruff:{
  label:"flaking or itching of the scalp",
  factors:["Scalp oiliness, hair-care habits, and some skin conditions can contribute; dandruff is not simply a sign of poor hygiene. Other scalp problems can look similar."],
  care:[{name:"Regular gentle hair washing",purpose:"A low-risk first step for mild flaking while avoiding irritating DIY scalp treatments.",evidence:"AAD guidance says regular washing may help mild dandruff. If it persists, anti-dandruff shampoos may be appropriate; follow their labels or ask a clinician/pharmacist.",risks:"Over-washing or a product that does not suit your hair/scalp may cause dryness or irritation.",avoidIf:"Do not apply oils, onion juice, or other irritating ingredients to a sore, inflamed, or broken scalp. Stop a product that causes burning or rash.",howToUse:"Wash gently with a shampoo suited to your hair type. If using a dandruff shampoo, follow its label and keep it on the scalp only as directed.",frequency:"No single schedule fits all hair types; follow product instructions and seek advice if persistent.",patchTest:"Follow package directions for new scalp products; stop if irritation or swelling occurs.",image:"/wellness/scalp-care.svg"}],
  routine:[{time:"Morning",instruction:"Wash gently as needed for your hair type; follow shampoo labels."},{time:"Evening",instruction:"Avoid scratching or putting oil on a sore, inflamed scalp."}],avoid:["Avoid irritating DIY mixtures on broken or inflamed scalp skin."],followUp:"Is your scalp itchy, or is it just flaky?",references:[refs.dandruff]
 },
 digestion:{
  label:"digestive discomfort",
  factors:["Bloating, reflux, nausea, and bowel changes have different causes; a chat cannot identify which is involved."],
  care:[],
  routine:[{time:"Morning",instruction:"Notice foods or drinks that seem to trigger symptoms; triggers vary."},{time:"Evening",instruction:"If this feels like indigestion, avoid rich, spicy, or fatty food and leave 3–4 hours before bed, per NHS advice."}],avoid:["Do not start oral Ayurvedic herbs or supplements for undiagnosed symptoms; safety and interactions vary."],followUp:"What symptoms are you having, and when do they happen?",references:[refs.digestion]
 },
 general:{
  label:"your wellness concern",
  factors:["Many different issues can cause similar symptoms. More detail is needed before suggesting a concern-specific home-care step."],
  care:[],
  routine:[],avoid:[],followUp:"What concern would you most like help with?",
  references:[refs.ayurveda]
 }
};

export function detectConcern(text:string):ConcernType{
 const s=text.toLowerCase().normalize("NFKC").replace(/fair\s*fall|fairfall|hairfall|hair\s*fol/g,"hair fall");
 if(/\b(dandruff|flak(?:e|ing|y).{0,20}scalp|itchy scalp|itching scalp|scalp itch|rusi|khujli.{0,15}scalp)\b/.test(s))return "dandruff";
 if(/\b(oily skin|very oily|excess oil|greasy skin|shiny skin|oily face|teliy?\s*(?:skin|chehra))\b/.test(s))return "oily-skin";
 if(/\b(acne|pimples?|breakouts?|blackheads?|whiteheads?|muhase|daane)\b/.test(s))return "acne";
 if(/\b(dry skin|skin dryness|flaky skin|rough skin|skin is dry|skin.{0,15}dry|dry.{0,15}skin|sukhi?\s*(?:skin|twacha))\b/.test(s))return "dry-skin";
 if(/\b(hair fall|hair loss|hair shedding|hair thinning|falling hair|hair growth|alopecia|hair breakage|hair fall|baal.{0,20}(?:gir|jhad)|(?:gir|jhad).{0,20}baal)\b/.test(s))return "hair-fall";
 if(/\b(digestion|digestive|indigestion|heartburn|acid reflux|bloating|stomach gas|acidity|pet.{0,12}gas|bad.?hazmi)\b/.test(s))return "digestion";
 return "general";
}
export function getConcernGuidance(type:ConcernType){return guidance[type];}
const productEligibility:Record<ConcernType,{category:string;tags:string[]}>=
 {"hair-fall":{category:"Hair Care",tags:["hair-care","hair-breakage"]},"dry-skin":{category:"Ayurvedic Skincare",tags:["dry-skin","moisturizer"]},"oily-skin":{category:"Ayurvedic Skincare",tags:["oil-control","non-comedogenic"]},acne:{category:"Ayurvedic Skincare",tags:["acne-safe","non-comedogenic"]},dandruff:{category:"Hair Care",tags:["scalp-care"]},digestion:{category:"",tags:[]},general:{category:"",tags:[]}};
export function getConcernProductCriteria(type:ConcernType){return productEligibility[type];}
export function verifiedProductMatches(type:ConcernType):Product[]{
 return products.filter(p=>{
  if(!p.published||p.sample||!p.informationVerified||!p.safetyVerified||p.availability.toLowerCase()!=="available"||!p.ingredients.length||!p.allergens.length||/not verified|unknown|unverified/i.test([...p.ingredients,...p.allergens,p.safety].join(" ")))return false;
  const rule=productEligibility[type];
  return p.category===rule.category&&rule.tags.some(tag=>p.tags.includes(tag));
 });
}
export function buildWellnessEnvelope(type:ConcernType,generated:{summary:string;followUpQuestions:string[]},retrievedEvidence:KnowledgeEvidence[]=[],catalogProducts?:Product[]):StructuredWellnessResponse{
 const profile=guidance[type];
 return {concernType:type,understanding:{summary:generated.summary.trim().slice(0,350),possibleFactors:profile.factors.slice(0,1)},ayurvedicPerspective:{traditionalContext:"Ayurveda offers traditional ideas about routines and ingredients; these are not a diagnosis.",evidenceContext:"Evidence varies. Traditional use is distinct from clinical evidence; dosha imbalance is not a medical diagnosis."},homeCare:profile.care,products:catalogProducts??verifiedProductMatches(type),followUpQuestions:[(generated.followUpQuestions[0]||profile.followUp).slice(0,180)],dailyRoutine:profile.routine.slice(0,3),whatToAvoid:profile.avoid.slice(0,3),retrievedEvidence:retrievedEvidence.slice(0,3),references:[...profile.references,...retrievedEvidence.map(hit=>({title:hit.title,url:hit.sourceUrl,note:`Verified source · ${hit.evidenceCategory}`}))].filter((r,i,a)=>a.findIndex(x=>x.url===r.url)===i).slice(0,3),safetyNotice:"Educational information, not diagnosis or treatment. Seek qualified care for persistent or worsening symptoms; urgent symptoms need prompt care."};
}
export function parseStructuredSummary(raw:string):{summary:string;followUpQuestions:string[]}|null{
 try{const data=JSON.parse(raw) as Record<string,unknown>;const summary=data.summary,questions=data.followUpQuestions;
  if(typeof summary!=="string"||summary.trim().length<3||summary.length>350||!Array.isArray(questions)||questions.length>1||questions.some(q=>typeof q!=="string"||q.length>180))return null;
  return {summary:summary.trim(),followUpQuestions:questions as string[]};
 }catch{return null;}
}
