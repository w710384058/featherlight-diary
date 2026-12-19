const enc = new TextEncoder();
const COOKIE = "__Host-feather_session";
const SESSION_SECONDS = 60 * 60 * 8;
const categories = new Set(["閱讀筆記","生活拾光","溫柔語錄"]);
const headers = {
  "Cache-Control":"no-store",
  "X-Content-Type-Options":"nosniff",
  "Referrer-Policy":"strict-origin-when-cross-origin",
  "X-Frame-Options":"DENY",
  "Content-Security-Policy":"default-src 'self'; img-src 'self' data:; style-src 'self' 'unsafe-inline'; script-src 'self'; connect-src 'self'; object-src 'none'; base-uri 'none'; frame-ancestors 'none'; form-action 'self'",
};
const json = (data, status=200, more={}) => new Response(JSON.stringify(data), {status,headers:{...headers,"Content-Type":"application/json; charset=utf-8",...more}});
const hex = bytes => Array.from(new Uint8Array(bytes),x=>x.toString(16).padStart(2,"0")).join("");
const sha = async value => new Uint8Array(await crypto.subtle.digest("SHA-256",enc.encode(value)));
function equal(a,b){if(a.length!==b.length)return false;let v=0;for(let i=0;i<a.length;i++)v|=a[i]^b[i];return v===0;}
function configured(env){return typeof env.ADMIN_PASSWORD==="string"&&env.ADMIN_PASSWORD.length>=16&&env.ADMIN_PASSWORD!=="REPLACE_WITH_A_STRONG_UNIQUE_PASSWORD";}
async function keyed(env,value){
 const secret=await crypto.subtle.importKey("raw",enc.encode(env.ADMIN_PASSWORD),{name:"HMAC",hash:"SHA-256"},false,["sign"]);
 return hex(await crypto.subtle.sign("HMAC",secret,enc.encode(value)));
}
function sessionToken(req){const match=req.headers.get("Cookie")?.match(/(?:^|;\s*)__Host-feather_session=([a-f0-9]{64})(?:;|$)/);return match?.[1]||null}
async function currentSession(req,env){
 if(!configured(env))return null;
 const token=sessionToken(req);if(!token)return null;
 const hash=await keyed(env,"session:"+token);
 const row=await env.DB.prepare("SELECT token_hash FROM sessions WHERE token_hash=? AND expires>?").bind(hash,Date.now()).first();
 return row?hash:null;
}
async function limit(db,key,ceiling,period){
 const now=Date.now(), expiry=(Math.floor(now/period)+1)*period;
 const row=await db.prepare("INSERT INTO limits(key,count,expiry) VALUES(?,1,?) ON CONFLICT(key) DO UPDATE SET count=CASE WHEN expiry<=? THEN 1 ELSE count+1 END,expiry=CASE WHEN expiry<=? THEN excluded.expiry ELSE expiry END RETURNING count").bind(key,expiry,now,now).first();
 return Number(row?.count)<=ceiling;
}
const cookie=(token,maxAge)=>COOKIE+"="+token+"; Path=/; Max-Age="+maxAge+"; Secure; HttpOnly; SameSite=Strict";
const today=()=>new Intl.DateTimeFormat("en-CA",{timeZone:"Asia/Taipei",year:"numeric",month:"2-digit",day:"2-digit"}).format(new Date());
const clean=(v,n)=>typeof v==="string"?v.trim().slice(0,n):"";
const notAuth=()=>json({error:"請先登入管理後台"},401);
async function worriesApi(req,env){
 const admin=!!(await currentSession(req,env));
 if(req.method!=="GET"&&req.method!=="POST")return json({error:"不支援的方法"},405);
 // Idempotent bootstrap: existing deployments work even before migration 0002 is applied.
 await env.DB.prepare(`CREATE TABLE IF NOT EXISTS worries (
 id TEXT PRIMARY KEY,
 body TEXT NOT NULL,
 date TEXT NOT NULL,
 status TEXT NOT NULL DEFAULT 'pending' CHECK(status IN ('pending','approved')),
 reply TEXT NOT NULL DEFAULT '',
 reply_date TEXT NOT NULL DEFAULT ''
)`).run();
 if(req.method==="GET"){
  const messages=await env.DB.prepare(admin
   ?"SELECT id,body,date,status,reply,reply_date FROM worries ORDER BY CASE status WHEN 'pending' THEN 0 ELSE 1 END,date DESC,id DESC"
   :"SELECT id,body,date,status,reply,reply_date FROM worries WHERE status='approved' AND reply<>'' ORDER BY reply_date DESC,id DESC").all();
  return json({messages:messages.results,authenticated:admin,configured:configured(env)});
 }
 const raw=await req.text();if(raw.length>20000)return json({error:"資料太大"},413);
 let data;try{data=JSON.parse(raw)}catch{return json({error:"格式錯誤"},400)}
 if(!data||typeof data!=="object")return json({error:"格式錯誤"},400);
 if(data.action==="submit"){
  if(!configured(env))return json({error:"匿名投稿功能尚未啟用"},503);
  if(data.consent!==true)return json({error:"請確認同意匿名公開投稿"},400);
  if(typeof data.body!=="string"||!data.body.trim()||data.body.length>2000)return json({error:"請填寫 2000 字以內的留言"},400);
  const visitor=await keyed(env,"worry:"+(req.headers.get("CF-Connecting-IP")||"local"));
  if(!await limit(env.DB,"worry:"+visitor,4,3600000)||!await limit(env.DB,"worry-global",100,3600000))return json({error:"留言太頻繁，請稍候再試"},429);
  await env.DB.prepare("INSERT INTO worries(id,body,date) VALUES(?,?,?)").bind(crypto.randomUUID(),data.body.trim(),today()).run();
  return json({ok:true});
 }
 if(!["reply","hide","delete"].includes(data.action))return json({error:"無效操作"},400);
 if(!admin)return notAuth();
 if(typeof data.id!=="string"||data.id.length>100||!data.id)return json({error:"無效留言"},400);
 let result;
 if(data.action==="reply"){
  if(typeof data.reply!=="string"||!data.reply.trim()||data.reply.length>4000)return json({error:"請填寫 4000 字以內的回信"},400);
  result=await env.DB.prepare("UPDATE worries SET reply=?,reply_date=?,status='approved' WHERE id=?").bind(data.reply.trim(),today(),data.id).run();
 }else if(data.action==="hide"){
  result=await env.DB.prepare("UPDATE worries SET status='pending' WHERE id=?").bind(data.id).run();
 }else{
  result=await env.DB.prepare("DELETE FROM worries WHERE id=?").bind(data.id).run();
 }
 return result.meta.changes?json({ok:true}):json({error:"找不到這則留言"},404);
}
async function api(req,env,url){
 if(!env.DB)return json({error:"資料庫尚未設定"},503);
 if(req.method==="POST"){
  if(req.headers.get("Origin")!==url.origin)return json({error:"來源驗證失敗"},403);
  if(!req.headers.get("Content-Type")?.toLowerCase().startsWith("application/json"))return json({error:"不支援此內容格式"},415);
  const length=Number(req.headers.get("Content-Length")||0);if(length>1000000)return json({error:"資料太大"},413);
 }
 if(url.pathname==="/api/session"&&req.method==="GET"){
  return json({authenticated:!!(await currentSession(req,env)),configured:configured(env)});
 }
 if(url.pathname==="/api/login"&&req.method==="POST"){
  if(!configured(env))return json({error:"尚未設定管理密碼，請先在 Cloudflare 設定 ADMIN_PASSWORD Secret（至少 16 字元）。"},503);
  const ip=req.headers.get("CF-Connecting-IP")||"local";
  const id=await keyed(env,"login:"+ip);
  if(!(await limit(env.DB,"login:"+id,5,600000))||!(await limit(env.DB,"login-global",40,600000)))return json({error:"登入嘗試過多，請稍候再試。"},429);
  const data=await req.json();
  if(typeof data.password!=="string"||data.password.length>256||!equal(await sha(data.password),await sha(env.ADMIN_PASSWORD)))return json({error:"密碼不正確"},401);
  const token=hex(crypto.getRandomValues(new Uint8Array(32)));
  const hash=await keyed(env,"session:"+token);
  await env.DB.batch([env.DB.prepare("DELETE FROM sessions WHERE expires<=?").bind(Date.now()),env.DB.prepare("DELETE FROM limits WHERE expiry<=?").bind(Date.now()),env.DB.prepare("INSERT INTO sessions(token_hash,expires) VALUES(?,?)").bind(hash,Date.now()+SESSION_SECONDS*1000)]);
  return json({ok:true},200,{"Set-Cookie":cookie(token,SESSION_SECONDS)});
 }
 if(url.pathname==="/api/logout"&&req.method==="POST"){
  const token=await currentSession(req,env);if(token)await env.DB.prepare("DELETE FROM sessions WHERE token_hash=?").bind(token).run();
  return json({ok:true},200,{"Set-Cookie":cookie("",0)});
 }
 if(url.pathname==="/api/worries")return worriesApi(req,env);
 if(url.pathname!=="/api/journal")return json({error:"找不到路徑"},404);
 const admin=!!(await currentSession(req,env));
 if(req.method==="GET"){
  const posts=await env.DB.prepare(admin?"SELECT * FROM posts ORDER BY date DESC,id DESC":"SELECT * FROM posts WHERE status='published' ORDER BY date DESC,id DESC").all();
  const notes=await env.DB.prepare(admin?"SELECT * FROM notes ORDER BY date DESC,id DESC":"SELECT * FROM notes WHERE status='approved' ORDER BY date DESC,id DESC").all();
  // Keep legacy articles accessible without changing stored data.
  const normalizedPosts=posts.results.map(p=>p.category==="人生感悟"||p.category==="心靈成長"?{...p,category:"生活拾光"}:p);
  return json({posts:normalizedPosts,notes:notes.results,authenticated:admin,configured:configured(env)});
 }
 if(req.method!=="POST")return json({error:"不支援的方法"},405);
 const raw=await req.text();if(raw.length>1000000)return json({error:"資料太大"},413);
 let data;try{data=JSON.parse(raw)}catch{return json({error:"格式錯誤"},400)}
 if(!data||typeof data!=="object")return json({error:"格式錯誤"},400);
 const {action}=data;
 if(["save","delete","approveNote","deleteNote"].includes(action)&&!admin)return notAuth();
 if(action==="save"){
  const p=data.post;
  if(!p||!categories.has(p.category))return json({error:"請確認文章分類"},400);
  const quote=p.category==="溫柔語錄";
  const excerpt=clean(p.excerpt,500);
  if(quote&&!excerpt)return json({error:"請在文章摘要填寫語錄"},400);
  if((p.title!==undefined&&typeof p.title!=="string")||(typeof p.title==="string"&&p.title.length>150)||(!quote&&!p.title?.trim()))return json({error:"請確認文章標題"},400);
  if((p.body!==undefined&&(typeof p.body!=="string"||p.body.length>100000))||(!quote&&!p.body?.trim()))return json({error:"請確認文章內文"},400);
  const quoteTitle=Array.from(excerpt.split(/\r?\n/)[0]);
  const title=p.title?.trim()||(quoteTitle.slice(0,30).join("")+(quoteTitle.length>30?"…":""));
  // Omitted quote body means no new body; preserve older content on edits.
  const body=p.body??(p.id&&quote?null:"");
  const cover=typeof p.cover==="string"?p.cover:"";
  if(cover.length>700000||(cover&&!/^data:image\/jpeg;base64,[A-Za-z0-9+/=]+$/.test(cover)))return json({error:"封面格式或大小無效"},400);
  const date=/^\d{4}-\d{2}-\d{2}$/.test(p.date||"")?p.date:today();
  const values=[title,p.category,excerpt,body,cover,clean(p.tags,300),date,p.status==="published"?"published":"draft"];
  if(p.id){const r=await env.DB.prepare("UPDATE posts SET title=?,category=?,excerpt=?,body=COALESCE(?,body),cover=?,tags=?,date=?,status=? WHERE id=?").bind(...values,String(p.id)).run();if(!r.meta.changes)return json({error:"文章不存在"},404)}
  else await env.DB.prepare("INSERT INTO posts(title,category,excerpt,body,cover,tags,date,status,id) VALUES(?,?,?,?,?,?,?,?,?)").bind(...values,crypto.randomUUID()).run();
 }else if(action==="delete"){
  await env.DB.batch([env.DB.prepare("DELETE FROM likes WHERE post_id=?").bind(String(data.id)),env.DB.prepare("DELETE FROM posts WHERE id=?").bind(String(data.id))]);
 }else if(action==="note"){
  if(!configured(env))return json({error:"留言功能尚未啟用"},503);
  const body=clean(data.body,2000);if(!body)return json({error:"請輸入留言"},400);
  const visitor=await keyed(env,"note:"+(req.headers.get("CF-Connecting-IP")||"local"));
  if(!await limit(env.DB,"note:"+visitor,4,3600000))return json({error:"留言太頻繁，請稍候再試"},429);
  await env.DB.prepare("INSERT INTO notes(id,name,body,date,status) VALUES(?,?,?,?, 'pending')").bind(crypto.randomUUID(),clean(data.name,50)||"匿名旅人",body,today()).run();
 }else if(action==="approveNote"){
  await env.DB.prepare("UPDATE notes SET status='approved' WHERE id=?").bind(String(data.id)).run();
 }else if(action==="deleteNote"){
  await env.DB.prepare("DELETE FROM notes WHERE id=?").bind(String(data.id)).run();
 }else if(action==="like"){
  if(!configured(env))return json({error:"愛心功能尚未啟用"},503);
  const id=String(data.id),visitor=await keyed(env,"like:"+(req.headers.get("CF-Connecting-IP")||"local"));
  const p=await env.DB.prepare("SELECT id FROM posts WHERE id=? AND status='published'").bind(id).first();
  if(!p)return json({error:"文章不存在"},404);
  const res=await env.DB.batch([env.DB.prepare("INSERT OR IGNORE INTO likes(post_id,visitor_hash) VALUES(?,?)").bind(id,visitor),env.DB.prepare("UPDATE posts SET likes=likes+changes() WHERE id=? AND status='published'").bind(id)]);
  if(!res[0].meta.changes)return json({ok:true,alreadyLiked:true});
 }else return json({error:"無效操作"},400);
 return json({ok:true});
}
export default {
 async fetch(req,env){
  const url=new URL(req.url);
  try{
   if(url.pathname.startsWith("/api/"))return await api(req,env,url);
   const res=await env.ASSETS.fetch(req);const h=new Headers(res.headers);
   for(const [k,v] of Object.entries(headers))if(k!=="Cache-Control")h.set(k,v);
   return new Response(res.body,{status:res.status,statusText:res.statusText,headers:h});
  }catch(e){console.error("Request failed",e?.name);return json({error:"暫時無法處理請求，請稍後再試。"},503)}
 }
};

