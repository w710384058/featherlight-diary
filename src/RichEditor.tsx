import {useState,type ReactNode} from "react";
import {EditorContent,useEditor,useEditorState} from "@tiptap/react";
import StarterKit from "@tiptap/starter-kit";
import {BackgroundColor,Color,FontSize,TextStyle} from "@tiptap/extension-text-style";
import {Bold,Italic,Underline,Strikethrough,List,ListOrdered,Quote,Undo2,Redo2,RemoveFormatting} from "lucide-react";
import {encodeRichBody,FONT_SIZES,MAX_BODY_STORAGE,plainBody,toEditorDocument} from "./richDocument.mjs";

const extensions=[StarterKit.configure({heading:false,code:false,codeBlock:false,horizontalRule:false,link:false}),TextStyle,FontSize,Color,BackgroundColor];

export default function RichEditor({value,onChange}:{value:string;onChange:(value:string)=>void}){
 const [color,setColor]=useState("#96566d");
 const [highlight,setHighlight]=useState("#fff1a8");
 const editor=useEditor({
  extensions,
  content:toEditorDocument(value),
  editorProps:{attributes:{"class":"rich-content rich-editable","aria-label":"文章內文","role":"textbox","aria-multiline":"true","data-placeholder":"親愛的日記，今天…"}},
  onUpdate:({editor})=>onChange(encodeRichBody(editor.getJSON())),
 });
 const active=useEditorState({editor,selector:({editor})=>({
  bold:editor?.isActive("bold")??false,italic:editor?.isActive("italic")??false,underline:editor?.isActive("underline")??false,
  strike:editor?.isActive("strike")??false,bulletList:editor?.isActive("bulletList")??false,orderedList:editor?.isActive("orderedList")??false,
  blockquote:editor?.isActive("blockquote")??false,
  undo:editor?.can().undo()??false,redo:editor?.can().redo()??false,
 })});
 if(!editor)return null;
 const button=(label:string,icon:ReactNode,action:()=>void,pressed?:boolean,disabled=false)=><button type="button" className={"rich-tool"+(pressed?" selected":"")} aria-label={label} title={label} aria-pressed={pressed} disabled={disabled} onMouseDown={e=>e.preventDefault()} onClick={action}>{icon}</button>;
 const size=(next:string)=>{if(next==="default")editor.chain().focus().unsetFontSize().run();else if(next)editor.chain().focus().setFontSize(next+"px").run()};
 return <div className="rich-editor">
  <div className="rich-editor-label">文章內文</div>
  <div className="rich-toolbar" role="toolbar" aria-label="文字格式工具列">
   <div className="rich-tool-group"><select aria-label="文字大小" title="文字大小" value="" onChange={e=>size(e.target.value)}><option value="" disabled>字級</option><option value="default">預設大小</option>{FONT_SIZES.map(n=><option key={n} value={n}>{n} px</option>)}</select></div>
   <div className="rich-tool-group rich-color-group"><input type="color" aria-label="選擇文字顏色" title="選擇文字顏色" value={color} onChange={e=>setColor(e.target.value)}/><button type="button" className="rich-tool color-apply" onMouseDown={e=>e.preventDefault()} onClick={()=>editor.chain().focus().setColor(color).run()}>套用顏色</button><button type="button" className="rich-tool" onMouseDown={e=>e.preventDefault()} onClick={()=>editor.chain().focus().unsetColor().run()} title="恢復預設文字顏色">預設色</button></div>
   <div className="rich-tool-group rich-color-group"><input type="color" aria-label="選擇文字底色" title="選擇文字底色（螢光標記）" value={highlight} onChange={e=>setHighlight(e.target.value)}/><button type="button" className="rich-tool color-apply" onMouseDown={e=>e.preventDefault()} onClick={()=>editor.chain().focus().setBackgroundColor(highlight).run()}>套用底色</button><button type="button" className="rich-tool" onMouseDown={e=>e.preventDefault()} onClick={()=>editor.chain().focus().unsetBackgroundColor().run()} title="移除文字底色">清除底色</button></div>
   <div className="rich-tool-group">{button("粗體",<Bold size={18}/>,()=>editor.chain().focus().toggleBold().run(),active?.bold)}{button("斜體",<Italic size={18}/>,()=>editor.chain().focus().toggleItalic().run(),active?.italic)}{button("底線",<Underline size={18}/>,()=>editor.chain().focus().toggleUnderline().run(),active?.underline)}{button("刪除線",<Strikethrough size={18}/>,()=>editor.chain().focus().toggleStrike().run(),active?.strike)}</div>
   <div className="rich-tool-group">{button("項目符號",<List size={18}/>,()=>editor.chain().focus().toggleBulletList().run(),active?.bulletList)}{button("編號清單",<ListOrdered size={18}/>,()=>editor.chain().focus().toggleOrderedList().run(),active?.orderedList)}</div>
   <div className="rich-tool-group">{button("引言區塊",<><Quote size={18}/> 引言</>,()=>editor.chain().focus().toggleBlockquote().run(),active?.blockquote)}</div>
   <div className="rich-tool-group">{button("清除文字格式",<RemoveFormatting size={18}/>,()=>editor.chain().focus().unsetAllMarks().run())}{button("復原",<Undo2 size={18}/>,()=>editor.chain().focus().undo().run(),undefined,!active?.undo)}{button("重做",<Redo2 size={18}/>,()=>editor.chain().focus().redo().run(),undefined,!active?.redo)}</div>
  </div>
  <EditorContent editor={editor}/>
  <div className="rich-editor-hint"><span>選取文字後套用格式；選取段落並點擊「引言」可加入粉色引言區塊，再點一次即可取消。</span><span>{plainBody(value).length} 字</span></div>
  {value.length>MAX_BODY_STORAGE&&<p className="warning" role="alert">文章與文字格式已超過儲存上限，請縮短部分內容後再儲存。</p>}
 </div>
}


