import test from "node:test";
import assert from "node:assert/strict";
import {extractKnowledgeText,sha256,splitKnowledgeText} from "../src/lib/knowledge/ingestion";

test("knowledge ingestion cleans and splits approved plain-text inputs deterministically",async()=>{
 const content="A reviewed paragraph about botanical evidence and safety.\n\n".repeat(90);
 const result=await extractKnowledgeText({fileName:"guide.txt",mimeType:"text/plain",bytes:new TextEncoder().encode(content)});
 assert.equal(result.type,"text");assert.ok(result.text.includes("botanical evidence"));
 const chunks=splitKnowledgeText(result.text,700,80);assert.ok(chunks.length>1);assert.ok(chunks.every(chunk=>chunk.length<=700));
 assert.equal(sha256("sample"),sha256("sample"));assert.notEqual(sha256("sample"),sha256("other"));
});

test("HTML ingestion strips active content and preserves readable text",async()=>{
 const result=await extractKnowledgeText({fileName:"guide.html",mimeType:"text/html",bytes:new TextEncoder().encode("<h1>Evidence</h1><script>private()</script><p>Limitations matter.</p>")});
 assert.equal(result.type,"html");assert.equal(result.text,"Evidence Limitations matter.");assert.ok(!result.text.includes("private"));
});

test("file extraction rejects unsupported and malformed PDFs",async()=>{
 await assert.rejects(()=>extractKnowledgeText({fileName:"guide.docx",mimeType:"application/vnd.openxmlformats-officedocument.wordprocessingml.document",bytes:new TextEncoder().encode("content")}),/Only PDF/);
 await assert.rejects(()=>extractKnowledgeText({fileName:"bad.pdf",mimeType:"application/pdf",bytes:new TextEncoder().encode("not pdf")}),/signature/);
});
