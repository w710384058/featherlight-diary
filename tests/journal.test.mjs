import {test} from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import {Miniflare} from "miniflare";
import {encodeRichBody,decodeRichBody,plainBody} from "../src/richDocument.mjs";
test("Public access, password-protected admin, draft isolation, publication, moderation and logout",async()=>{
 const TEST_PASSWORD="local-fixture-only-test-password";
 const mf=new Miniflare({modules:true,scriptPath:"worker/index.mjs",compatibilityDate:"2026-05-15",d1Databases:["DB"],bindings:{ADMIN_PASSWORD:TEST_PASSWORD}});
 try{
  const db=await mf.getD1Database("DB");
  const sql=await readFile("migrations/0001_init.sql","utf8");
  await db.batch(sql.split(";").map(s=>s.trim()).filter(Boolean).map(s=>db.prepare(s)));
  const origin="https://example.com";
  const get=(path,cookie="")=>mf.dispatchFetch(origin+path,{headers:cookie?{cookie}:{}});
  const post=(path,body,cookie="",extra={})=>mf.dispatchFetch(origin+path,{method:"POST",headers:{"Content-Type":"application/json",Origin:origin,...(cookie?{cookie}:{}),...extra},body:JSON.stringify(body)});
  assert.equal((await get("/api/journal")).status,200);
  assert.equal((await post("/api/journal",{action:"save",post:{title:"blocked"}})).status,401);
  assert.equal((await post("/api/login",{password:TEST_PASSWORD},"",{Origin:"https://evil.example"})).status,403);
  assert.equal((await post("/api/login",{password:"incorrect"})).status,401);
  const login=await post("/api/login",{password:TEST_PASSWORD});
  assert.equal(login.status,200);const cookie=login.headers.get("set-cookie");
  assert.match(cookie,/HttpOnly/);assert.match(cookie,/Secure/);assert.match(cookie,/SameSite=Strict/);
  const session=cookie.split(";")[0];
  assert.equal((await (await get("/api/session",session)).json()).authenticated,true);
  const draft={title:"測試草稿",body:"私人草稿",category:"閱讀筆記",status:"draft",date:"2026-12-19"};
  assert.equal((await post("/api/journal",{action:"save",post:draft},session)).status,200);
  assert.equal((await (await get("/api/journal")).json()).posts.length,0);
  const admin=await (await get("/api/journal",session)).json();
  assert.equal(admin.posts.length,1);assert.equal(admin.posts[0].body,draft.body);
  const id=admin.posts[0].id;
  for(const category of ["人生感悟","心靈成長"]){
   assert.equal((await post("/api/journal",{action:"save",post:{...draft,category}},session)).status,400);
   await db.prepare("UPDATE posts SET category=? WHERE id=?").bind(category,id).run();
   const legacy=(await (await get("/api/journal",session)).json()).posts[0];
   assert.equal(legacy.category,"生活拾光");
   assert.equal(legacy.body,draft.body);
   assert.equal((await db.prepare("SELECT category FROM posts WHERE id=?").bind(id).first()).category,category);
  }
  assert.equal((await post("/api/journal",{action:"like",id})).status,404);
  assert.equal((await post("/api/journal",{action:"save",post:{...draft,id,status:"published"}},session)).status,200);
  assert.equal((await (await get("/api/journal")).json()).posts.length,1);
  const formatted=encodeRichBody({type:"doc",content:[{type:"paragraph",content:[{type:"text",text:"格式測試",marks:[{type:"bold"},{type:"textStyle",attrs:{fontSize:"28px",color:"#96566d",backgroundColor:"#fff1a8"}}]}]}]});
  assert.equal((await post("/api/journal",{action:"save",post:{...draft,id,body:formatted,status:"published"}},session)).status,200);
  const publishedPost=(await (await get("/api/journal")).json()).posts[0];
  assert.equal(publishedPost.body,formatted);
  assert.equal(plainBody(publishedPost.body),"格式測試");
  assert.equal(decodeRichBody(publishedPost.body).content[0].content[0].marks[1].attrs.fontSize,"28px");
  assert.equal(decodeRichBody(publishedPost.body).content[0].content[0].marks[1].attrs.backgroundColor,"#fff1a8");
  assert.equal((await post("/api/journal",{action:"like",id})).status,200);
  assert.equal((await post("/api/journal",{action:"like",id})).status,200);
  assert.equal((await (await get("/api/journal")).json()).posts[0].likes,1);
  assert.equal((await post("/api/journal",{action:"note",body:"測試留言",name:"本機測試"})).status,200);
  assert.equal((await (await get("/api/journal")).json()).notes.length,0);
  const note=(await (await get("/api/journal",session)).json()).notes[0];
  assert.equal((await post("/api/journal",{action:"approveNote",id:note.id})).status,401);
  assert.equal((await post("/api/journal",{action:"approveNote",id:note.id},session)).status,200);
  assert.equal((await (await get("/api/journal")).json()).notes.length,1);
  // Quote-only posts can be saved without an article body or title.
  const quote={category:"溫柔語錄",excerpt:"請溫柔對待自己。\n今天也值得被愛。",status:"draft"};
  assert.equal((await post("/api/journal",{action:"save",post:quote},session)).status,200);
  let savedQuote=(await (await get("/api/journal",session)).json()).posts.find(p=>p.category==="溫柔語錄");
  assert.equal(savedQuote.body,"");
  assert.equal(savedQuote.excerpt,quote.excerpt);
  assert.equal(savedQuote.title,"請溫柔對待自己。");
  assert.equal((await (await get("/api/journal")).json()).posts.some(p=>p.id===savedQuote.id),false);
  assert.equal((await post("/api/journal",{action:"save",post:{...quote,id:savedQuote.id,status:"published"}},session)).status,200);
  assert.equal((await (await get("/api/journal")).json()).posts.find(p=>p.id===savedQuote.id).excerpt,quote.excerpt);
  assert.equal((await post("/api/journal",{action:"save",post:{...quote,excerpt:"  "}},session)).status,400);
  assert.equal((await post("/api/journal",{action:"save",post:{title:"沒有內文",category:"生活拾光",excerpt:"摘要"}},session)).status,400);
  await db.prepare("UPDATE posts SET body=? WHERE id=?").bind("舊語錄內文",savedQuote.id).run();
  assert.equal((await post("/api/journal",{action:"save",post:{...quote,id:savedQuote.id,excerpt:"新版摘要",status:"published"}},session)).status,200);
  savedQuote=(await (await get("/api/journal")).json()).posts.find(p=>p.id===savedQuote.id);
  assert.equal(savedQuote.body,"舊語錄內文");
  assert.equal(savedQuote.excerpt,"新版摘要");
  assert.equal((await post("/api/logout",{},session)).status,200);
  assert.equal((await post("/api/journal",{action:"delete",id},session)).status,401);
  assert.equal((await (await get("/api/session",session)).json()).authenticated,false);
  for(let i=0;i<3;i++)assert.equal((await post("/api/login",{password:"wrong"})).status,401);
  assert.equal((await post("/api/login",{password:TEST_PASSWORD})).status,429);
 }finally{await mf.dispose()}
});


