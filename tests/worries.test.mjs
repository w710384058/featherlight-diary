import {test} from "node:test";
import assert from "node:assert/strict";
import {readFile} from "node:fs/promises";
import {Miniflare} from "miniflare";

test("Anonymous advice mailbox: consent, pending privacy, authenticated reply, hide, republish and delete",async()=>{
 const password="local-fixture-only-test-password";
 const mf=new Miniflare({modules:true,scriptPath:"worker/index.mjs",compatibilityDate:"2026-05-15",d1Databases:["DB"],bindings:{ADMIN_PASSWORD:password}});
 try{
  const db=await mf.getD1Database("DB");
  // Existing production databases may have only migration 0001; the new endpoint must bootstrap itself.
  const sql=await readFile("migrations/0001_init.sql","utf8");
  await db.batch(sql.split(";").map(s=>s.trim()).filter(Boolean).map(s=>db.prepare(s)));
  const origin="https://example.com";
  const get=(cookie="")=>mf.dispatchFetch(origin+"/api/worries",{headers:cookie?{cookie}:{}});
  const post=(path,body,cookie="",extra={})=>mf.dispatchFetch(origin+path,{method:"POST",headers:{"Content-Type":"application/json",Origin:origin,...(cookie?{cookie}:{}),...extra},body:JSON.stringify(body)});
  const submit=(body,cookie="",extra={})=>post("/api/worries",body,cookie,extra);
  assert.equal((await get()).status,200);
  assert.equal((await (await get()).json()).messages.length,0);
  assert.equal((await submit({action:"submit",body:"測試匿名來信"})).status,400);
  assert.equal((await submit({action:"submit",consent:true,body:" "})).status,400);
  assert.equal((await submit({action:"submit",consent:true,body:"a".repeat(2001)})).status,400);
  assert.equal((await submit({action:"submit",consent:true,body:"來源錯誤"},"",{Origin:"https://evil.example"})).status,403);
  assert.equal((await submit({action:"submit",consent:true,body:"測試匿名來信",name:"不要保存姓名",status:"approved",reply:"偽造回覆"})).status,200);
  assert.equal((await (await get()).json()).messages.length,0);
  const login=await post("/api/login",{password});
  assert.equal(login.status,200);
  const session=login.headers.get("set-cookie").split(";")[0];
  const a=await (await get(session)).json();
  assert.equal(a.authenticated,true);
  assert.equal(a.messages.length,1);
  const msg=a.messages[0];
  assert.equal(msg.body,"測試匿名來信");
  assert.equal(msg.status,"pending");
  assert.equal(msg.reply,"");
  assert.equal("name" in msg,false);
  for(const action of ["reply","hide","delete"])assert.equal((await submit({action,id:msg.id,reply:"非法回信"})).status,401);
  assert.equal((await submit({action:"reply",id:msg.id,reply:" "},session)).status,400);
  assert.equal((await submit({action:"reply",id:msg.id,reply:"店主的測試回信"},session)).status,200);
  let visible=await (await get()).json();
  assert.equal(visible.messages.length,1);
  assert.equal(visible.messages[0].reply,"店主的測試回信");
  assert.equal(visible.messages[0].status,"approved");
  assert.equal((await submit({action:"hide",id:msg.id},session)).status,200);
  assert.equal((await (await get()).json()).messages.length,0);
  assert.equal((await (await get(session)).json()).messages[0].reply,"店主的測試回信");
  assert.equal((await submit({action:"reply",id:msg.id,reply:"更新後的回信"},session)).status,200);
  assert.equal((await (await get()).json()).messages[0].reply,"更新後的回信");
  assert.equal((await submit({action:"delete",id:msg.id},session)).status,200);
  assert.equal((await (await get()).json()).messages.length,0);
  assert.equal((await (await get(session)).json()).messages.length,0);
  assert.equal((await post("/api/logout",{},session)).status,200);
  assert.equal((await submit({action:"reply",id:msg.id,reply:"過期登入"},session)).status,401);
 }finally{await mf.dispose()}
});
