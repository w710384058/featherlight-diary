import {test} from "node:test";
import assert from "node:assert/strict";
import {Editor} from "@tiptap/core";
import StarterKit from "@tiptap/starter-kit";
import {TextStyle,FontSize,Color,BackgroundColor} from "@tiptap/extension-text-style";
import {decodeRichBody,encodeRichBody,plainBody,toEditorDocument,RICH_PREFIX} from "../src/richDocument.mjs";

test("Legacy plain text remains readable and opens as editable paragraphs",()=>{
 const body="第一段<普通文字>\n\n第二段";
 assert.equal(decodeRichBody(body),null);
 assert.equal(plainBody(body),body);
 assert.equal(plainBody(encodeRichBody(toEditorDocument(body))),body);
});
test("Selected range keeps font size, color, bold, italic, underline and strike through serialization",()=>{
 const editor=new Editor({element:null,extensions:[StarterKit.configure({heading:false,code:false,codeBlock:false,horizontalRule:false,link:false}),TextStyle,FontSize,Color,BackgroundColor],content:toEditorDocument("溫柔的文字")});
 try{
  editor.commands.setTextSelection({from:1,to:3});
  assert.equal(editor.commands.setFontSize("28px"),true);
  assert.equal(editor.commands.setColor("#96566d"),true);
  assert.equal(editor.commands.setBackgroundColor("#fff1a8"),true);
  assert.equal(editor.commands.toggleBold(),true);
  assert.equal(editor.commands.toggleItalic(),true);
  assert.equal(editor.commands.toggleUnderline(),true);
  assert.equal(editor.commands.toggleStrike(),true);
  const stored=encodeRichBody(editor.getJSON());
  const decoded=decodeRichBody(stored);
  assert.equal(plainBody(stored),"溫柔的文字");
  const [first,rest]=decoded.content[0].content;
  assert.equal(first.text,"溫柔");
  assert.equal(rest.text,"的文字");assert.equal(rest.marks,undefined);
  assert.deepEqual(first.marks.find(m=>m.type==="textStyle").attrs,{fontSize:"28px",color:"#96566d",backgroundColor:"#fff1a8"});
  for(const type of ["bold","italic","underline","strike"]) assert.ok(first.marks.some(m=>m.type===type));
  editor.commands.setContent(decoded);
  assert.deepEqual(decodeRichBody(encodeRichBody(editor.getJSON())),decoded);
  editor.commands.setTextSelection({from:1,to:3});
  assert.equal(editor.commands.unsetBackgroundColor(),true);
  const cleared=decodeRichBody(encodeRichBody(editor.getJSON())).content[0].content[0];
  assert.deepEqual(cleared.marks.find(m=>m.type==="textStyle").attrs,{fontSize:"28px",color:"#96566d"});
 }finally{editor.destroy()}
});
test("Formatted document accepts only supported structural nodes and safe formatting attributes",()=>{
 const body=RICH_PREFIX+JSON.stringify({type:"doc",content:[{type:"paragraph",content:[
  {type:"text",text:"<script>alert(1)</script>",marks:[{type:"link",attrs:{href:"javascript:alert(1)"}},{type:"textStyle",attrs:{fontSize:"url(x)",color:"red;position:absolute",backgroundColor:"url(https://example.com)",anything:"unsafe"}},{type:"bold"}]},
  {type:"text",text:"正常文字",marks:[{type:"textStyle",attrs:{fontSize:"24px",color:"rgb(150, 86, 109)"}}]}
 ]},{type:"image",attrs:{src:"bad"}}]});
 const doc=decodeRichBody(body);
 assert.equal(doc.content.length,1);
 assert.deepEqual(doc.content[0].content[0].marks,[{type:"bold"}]);
 assert.deepEqual(doc.content[0].content[1].marks,[{type:"textStyle",attrs:{fontSize:"24px",color:"#96566d"}}]);
 assert.match(plainBody(body),/<script>/);
 assert.equal(decodeRichBody(RICH_PREFIX+"bad json"),null);
});


test("A selected paragraph becomes a quotation and survives serialization and removal",()=>{
 const editor=new Editor({element:null,extensions:[StarterKit.configure({heading:false,code:false,codeBlock:false,horizontalRule:false,link:false}),TextStyle,FontSize,Color,BackgroundColor],content:toEditorDocument("前文\n引言文字\n後文")});
 try {
  editor.commands.setTextSelection({from:5,to:9});
  assert.equal(editor.commands.toggleBold(),true);
  assert.equal(editor.commands.toggleBlockquote(),true);
  const stored=encodeRichBody(editor.getJSON());
  const doc=decodeRichBody(stored);
  assert.deepEqual(doc.content.map(n=>n.type),["paragraph","blockquote","paragraph"]);
  assert.equal(doc.content[1].content[0].content[0].text,"引言文字");
  assert.deepEqual(doc.content[1].content[0].content[0].marks,[{type:"bold"}]);
  assert.equal(plainBody(stored),"前文\n引言文字\n後文");
  editor.commands.setContent(doc);
  assert.deepEqual(decodeRichBody(encodeRichBody(editor.getJSON())),doc);
  editor.commands.setTextSelection(6);
  assert.equal(editor.commands.toggleBlockquote(),true);
  assert.deepEqual(decodeRichBody(encodeRichBody(editor.getJSON())).content.map(n=>n.type),["paragraph","paragraph","paragraph"]);
 }finally{editor.destroy()}
});
