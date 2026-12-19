import {useEffect,useState,type FormEvent} from "react";
import {MessageCircleHeart,Feather,Heart,ChevronLeft,Trash2,Check,EyeOff,RefreshCw} from "lucide-react";

type Worry={id:string;body:string;date:string;status:"pending"|"approved";reply:string;reply_date:string};
type ShopData={messages:Worry[];authenticated:boolean;configured:boolean};

function WorryCard({item,admin,busy,onAction}:{item:Worry;admin:boolean;busy:boolean;onAction:(data:object,success:string)=>Promise<boolean>}){
 const [reply,setReply]=useState(item.reply);
 useEffect(()=>{setReply(item.reply)},[item.reply]);
 return <article className="worry-card">
  <div className="worry-card-header"><strong><MessageCircleHeart size={18}/> 匿名旅人</strong><span className="meta">{item.date}{admin?(item.status==="pending"?" · 待回覆／未公開":" · 已公開"):""}</span></div>
  <p className="worry-message">{item.body}</p>
  {item.reply&&<div className="worry-reply"><strong><Feather size={17}/> 店主的回信</strong><p>{item.reply}</p><small className="meta">{item.reply_date}{admin&&item.status==="pending"?" · 目前未公開":""}</small></div>}
  {admin&&<form className="worry-editor" onSubmit={async(e:FormEvent)=>{e.preventDefault();if(!reply.trim())return;if(confirm("確定將匿名留言與這封回信公開給所有訪客？"))await onAction({action:"reply",id:item.id,reply},"留言與回信已公開")}}>
   <label>你的回信<textarea value={reply} onChange={e=>setReply(e.target.value)} rows={4} maxLength={4000} required placeholder="寫一封溫柔的回信…"/></label>
   <div className="worry-actions"><button type="submit" className="primary" disabled={busy||!reply.trim()}><Check size={17}/> {item.status==="approved"?"更新公開回信":"回覆並公開"}</button>
   {item.status==="approved"&&<button type="button" className="outline" disabled={busy} onClick={()=>onAction({action:"hide",id:item.id},"已取消公開")}><EyeOff size={17}/> 取消公開</button>}
   <button type="button" className="outline" disabled={busy} onClick={()=>{if(confirm("確定刪除這則留言及回信？此操作無法復原。"))void onAction({action:"delete",id:item.id},"留言已刪除")}}><Trash2 size={16}/> 刪除</button></div>
  </form>}
 </article>
}
export default function WorryShop({admin,onSessionExpired,onBack}:{admin:boolean;onSessionExpired:()=>void;onBack:()=>void}){
 const [messages,setMessages]=useState<Worry[]>([]);
 const [body,setBody]=useState(""),[consent,setConsent]=useState(false),[loading,setLoading]=useState(true),[busy,setBusy]=useState(false),[configured,setConfigured]=useState(false),[authorized,setAuthorized]=useState(false),[error,setError]=useState(""),[notice,setNotice]=useState("");
 const manager=admin&&authorized;
 async function refresh(){
  setLoading(true);
  try{
   const r=await fetch("/api/worries",{cache:"no-store"});
   if(!r.ok)throw Error("暫時無法讀取解憂雜貨店，請稍後再試。");
   const data=await r.json() as ShopData;
   setAuthorized(data.authenticated);setConfigured(data.configured);
   setMessages(admin&&data.authenticated?data.messages:data.messages.filter(m=>m.status==="approved"));
   setError("");
   if(admin&&!data.authenticated)onSessionExpired();
  }catch(e){setError(e instanceof Error?e.message:"讀取失敗");setMessages([])}
  finally{setLoading(false)}
 }
 useEffect(()=>{void refresh()},[admin]);
 async function action(data:object,success:string){
  setBusy(true);setError("");setNotice("");
  try{
   const r=await fetch("/api/worries",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify(data)});
   const result=await r.json() as {error?:string};
   if(r.status===401&&admin){setMessages([]);setAuthorized(false);onSessionExpired();return false}
   if(!r.ok)throw Error(result.error||"暫時無法完成操作");
   setNotice(success);
   await refresh();
   return true;
  }catch(e){setError(e instanceof Error?e.message:"請稍後再試");return false}finally{setBusy(false)}
 }
 return <main className="section inner-page worry-page">
  <div className="section-heading center"><MessageCircleHeart size={34} strokeWidth={1.35}/><h1>解憂雜貨店</h1><p>不必留下姓名，把想說的話，輕輕放在這裡。</p></div>
  {error&&<p className="warning worry-alert" role="alert">{error} <button className="text-button" onClick={refresh} disabled={loading}>重新整理</button></p>}
  {notice&&<p className="worry-reply worry-alert" role="status">{notice}</p>}
  {manager?<div className="worry-admin-head"><div><h2>匿名信箱</h2><p>{messages.filter(m=>m.status==="pending").length} 封未公開的來信</p></div><button className="outline" onClick={onBack}><ChevronLeft size={16}/> 返回寫作小屋</button></div>:
  <form className="panel worry-panel" onSubmit={async(e:FormEvent)=>{e.preventDefault();if(!consent||!body.trim())return;if(await action({action:"submit",body,consent},"你的匿名來信已送出。店主回覆並核准後，會在這裡公開。")){setBody("");setConsent(false)}}}>
   <h2>寫一封匿名信</h2>
   <label>想說的心事<textarea value={body} onChange={e=>setBody(e.target.value)} placeholder="最近，有什麼想說的話呢？" rows={6} maxLength={2000} required/></label>
   <p className="meta">不需要姓名、帳號或電子郵件。請勿填寫可辨識自己或他人的個人資料。經店主審核及回覆後，來信與回信將公開給所有訪客閱讀。</p>
   <label className="consent-line"><input type="checkbox" checked={consent} onChange={e=>setConsent(e.target.checked)} required/><span>我了解來信及店主的回信可能公開，並同意匿名投稿。</span></label>
   <div className="worry-footer"><span className="meta">{body.length} / 2000 字</span><button className="primary" disabled={busy||loading||!configured||!consent||!body.trim()}>{busy?"送出中…":"寄出匿名信"} <Heart size={17}/></button></div>
   {!configured&&!loading&&!error&&<p className="warning">匿名投稿功能目前尚未啟用。</p>}
  </form>}
  <section className="worry-list"><div className="heading-row"><h2>{manager?"來信與回信管理":"店主的回信"}</h2><button className="text-button" onClick={refresh} disabled={loading||busy}><RefreshCw size={16}/> 重新整理</button></div>
   {loading?<p className="worry-empty">正在載入…</p>:messages.length?messages.map(item=><WorryCard key={item.id} item={item} admin={manager} busy={busy} onAction={action}/>):!error&&<p className="worry-empty">{manager?"目前還沒有匿名來信。":"目前還沒有公開的回信。"}</p>}
  </section>
 </main>
}
