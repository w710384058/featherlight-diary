import type {CSSProperties,ReactNode} from "react";
import type {JSONContent} from "@tiptap/react";
import {decodeRichBody} from "./richDocument.mjs";

function renderNode(node:JSONContent,key:number):ReactNode {
 const content=node.content?.map((n,i)=>renderNode(n,i));
 switch(node.type){
  case "text":{
   let result:ReactNode=node.text??"";
   const style:CSSProperties={};
   for(const mark of node.marks??[]){
    if(mark.type==="bold")result=<strong>{result}</strong>;
    if(mark.type==="italic")result=<em>{result}</em>;
    if(mark.type==="underline")result=<u>{result}</u>;
    if(mark.type==="strike")result=<s>{result}</s>;
    if(mark.type==="textStyle"){
     if(mark.attrs?.fontSize)style.fontSize=mark.attrs.fontSize;
     if(mark.attrs?.color)style.color=mark.attrs.color;
     if(mark.attrs?.backgroundColor)style.backgroundColor=mark.attrs.backgroundColor;
    }
   }
   return <span key={key} style={style}>{result}</span>;
  }
  case "hardBreak":return <br key={key}/>;
  case "paragraph":return <p key={key}>{content?.length?content:<br/>}</p>;
  case "blockquote":return <blockquote key={key}>{content}</blockquote>;
  case "bulletList":return <ul key={key}>{content}</ul>;
  case "orderedList":return <ol key={key} start={node.attrs?.start??1}>{content}</ol>;
  case "listItem":return <li key={key}>{content}</li>;
  default:return null;
 }
}
export function ArticleBody({body}:{body:string}){
 const doc=decodeRichBody(body);
 return <div className={doc?"post-body rich-content":"post-body"}>{doc?doc.content?.map((n,i)=>renderNode(n,i)):body.split(/\n+/).filter(Boolean).map((s,i)=><p key={i}>{s}</p>)}</div>
}

