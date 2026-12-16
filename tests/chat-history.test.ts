import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {buildChatHistory} from "../src/lib/chat-history";
import {formatAssistantText} from "../src/lib/chat-format";

test("chat payload preserves prior structured assistant replies for follow-ups",()=>{
 const history=buildChatHistory([
  {role:"assistant",content:"Namaste."},
  {role:"user",content:"My skin is dry."},
  {role:"assistant",response:{understanding:{summary:"You described dry skin; gentle moisturizing may help."}}},
 ],"How often should I do that?");
 assert.deepEqual(history.map(message=>message.role),["assistant","user","assistant","user"]);
 assert.match(history[2].content,/gentle moisturizing/);
 assert.equal(history[3].content,"How often should I do that?");
 assert.ok(history.every(message=>typeof message.content==="string"&&message.content.length>0));
});

test("chat submission is wired for click and Enter with immediate feedback and duplicate protection",()=>{
 const source=readFileSync("src/components/AdvancedChat.tsx","utf8");
 assert.match(source,/<form onSubmit=\{send\}/);
 assert.match(source,/button type="submit" aria-label="Send message"/);
 assert.match(source,/e\.currentTarget\.form\?\.requestSubmit\(\)/);
 assert.match(source,/if\(sending\.current\)return/);
 assert.ok(source.indexOf("setMessages(m=>[...m,{role:\"user\",content:text")<source.indexOf('fetch("/api/veda"'));
 assert.match(source,/fetch\("\/api\/veda"/);
 assert.match(source,/role=\{m\.error\?"alert":undefined\}/);
 assert.match(source,/VEDA is preparing a reply/);
});

test("failed assistant messages are excluded and current message is normalized",()=>{
 const history=buildChatHistory([{role:"user",content:"earlier"},{role:"assistant",content:"Temporary network error",error:true}],"  hi  ");
 assert.deepEqual(history,[{role:"user",content:"earlier"},{role:"user",content:"hi"}]);
});

test("assistant lists render point-wise and casual replies remain plain prose",()=>{
 assert.deepEqual(formatAssistantText("For today:\n- Keep it gentle\n- Stop if irritation occurs\n\n1. Patch test\n2. Use a small amount").map(block=>block.type),["paragraph","bullet-list","numbered-list"]);
 assert.deepEqual(formatAssistantText("Hi! How can I help?").map(block=>block.type),["paragraph"]);
});

test("an empty source list cannot leak its numeric length into the chat UI",()=>{
 const source=readFileSync("src/components/AdvancedChat.tsx","utf8");
 assert.match(source,/m\.sources&&m\.sources\.length>0&&m\.display\?\.sources/);
 assert.doesNotMatch(source,/m\.sources\?\.length&&m\.display/);
});

test("catalog recommendation cards show only actual product fields and a details link",()=>{
 const component=readFileSync("src/components/WellnessResponse.tsx","utf8");
 assert.match(component,/imageUrl\(product\.image/);
 assert.match(component,/money\(product\.price\)/);
 assert.match(component,/\{product\.availability\}/);
 assert.match(component,/>View Product/);
 assert.match(component,/not a treatment and does not guarantee a cure/);
});
