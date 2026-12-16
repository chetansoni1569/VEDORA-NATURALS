import test from "node:test";
import assert from "node:assert/strict";
import {fetchApprovedKnowledgeUrl,isApprovedKnowledgeHost} from "../src/lib/knowledge/web-ingestion";

test("approved source host allowlist accepts authoritative domains only",()=>{
 assert.equal(isApprovedKnowledgeHost("www.who.int"),true);
 assert.equal(isApprovedKnowledgeHost("ccras.nic.in"),true);
 assert.equal(isApprovedKnowledgeHost("arbitrary.who.int"),false);
 assert.equal(isApprovedKnowledgeHost("random-health-blog.example"),false);
 assert.equal(isApprovedKnowledgeHost("notwho.int.example"),false);
});

test("URL ingestion preserves approved URL and retrieval time for HTML",async()=>{
 const fetcher=(async(_input:URL|string|Request,init?:RequestInit)=>{
  assert.equal(init?.redirect,"error");
  return new Response("<html><title>Guidance</title><p>Reviewed content</p></html>",{status:200,headers:{"content-type":"text/html","content-length":"70"}});
 }) as typeof fetch;
 const result=await fetchApprovedKnowledgeUrl("https://www.who.int/example",fetcher);
 assert.equal(result.sourceUrl,"https://www.who.int/example");assert.equal(result.mimeType,"text/html");assert.ok(result.retrievedAt);assert.ok(new TextDecoder().decode(result.bytes).includes("Reviewed content"));
});

test("URL ingestion rejects arbitrary hosts, redirect responses, and unsupported MIME types",async()=>{
 await assert.rejects(()=>fetchApprovedKnowledgeUrl("https://example.com/a",async()=>new Response("no") as Response),/approved knowledge-source host/);
 await assert.rejects(()=>fetchApprovedKnowledgeUrl("https://www.who.int/a",async()=>new Response(null,{status:302,headers:{location:"https://example.com"}}) as Response));
 await assert.rejects(()=>fetchApprovedKnowledgeUrl("https://www.who.int/a",async()=>new Response("data",{headers:{"content-type":"application/json"}}) as Response),/Only PDF/);
});
