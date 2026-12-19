export const RICH_PREFIX = "FEATHERLIGHT_RICH_V1\n";
export const MAX_BODY_STORAGE = 100000;
export const FONT_SIZES = [12,14,16,18,20,22,24,28,32,36,42,48];
const emptyParagraph = () => ({type:"paragraph"});

function safeColor(color) {
 if (typeof color!=="string") return null;
 if (/^#[\da-f]{6}$/i.test(color)) return color.toLowerCase();
 const rgb=color.match(/^rgb\(\s*(\d+)\s*,\s*(\d+)\s*,\s*(\d+)\s*\)$/i);
 return rgb && rgb.slice(1).every(x=>Number(x)<=255)
  ?"#"+rgb.slice(1).map(x=>Number(x).toString(16).padStart(2,"0")).join(""):null;
}
function safeMarks(marks) {
 const result=[];
 for (const mark of Array.isArray(marks)?marks:[]) {
  if (!mark || typeof mark!=="object") continue;
  if (["bold","italic","underline","strike"].includes(mark.type)) {
   if (!result.some(m=>m.type===mark.type)) result.push({type:mark.type});
  } else if (mark.type==="textStyle") {
   const attrs={};
   const size=typeof mark.attrs?.fontSize==="string"&&mark.attrs.fontSize.match(/^(\d+)px$/);
   if (size && FONT_SIZES.includes(Number(size[1]))) attrs.fontSize=size[1]+"px";
   const color=safeColor(mark.attrs?.color),backgroundColor=safeColor(mark.attrs?.backgroundColor);
   if (color) attrs.color=color;
   if (backgroundColor) attrs.backgroundColor=backgroundColor;
   if (Object.keys(attrs).length && !result.some(m=>m.type==="textStyle")) result.push({type:"textStyle",attrs});
  }
 }
 return result;
}
function inline(node) {
 if (node?.type==="hardBreak") return {type:"hardBreak"};
 if (node?.type!=="text" || typeof node.text!=="string" || !node.text.length) return null;
 const marks=safeMarks(node.marks);
 return {type:"text",text:node.text,...(marks.length?{marks}:{})};
}
function block(node,depth=0) {
 if (!node || depth>12) return null;
 const children=Array.isArray(node.content)?node.content:[];
 if (node.type==="paragraph") {
  const content=children.map(inline).filter(Boolean);
  return {type:"paragraph",...(content.length?{content}:{})};
 }
 if (node.type==="blockquote") {
  const content=children.map(n=>block(n,depth+1)).filter(Boolean);
  return {type:"blockquote",content:content.length?content:[emptyParagraph()]};
 }
 if (node.type==="bulletList" || node.type==="orderedList") {
  const content=children.filter(n=>n?.type==="listItem").map(n=>{
   const blocks=(Array.isArray(n.content)?n.content:[]).map(c=>block(c,depth+1)).filter(Boolean);
   if (blocks[0]?.type!=="paragraph") blocks.unshift(emptyParagraph());
   return {type:"listItem",content:blocks};
  });
  if (!content.length) return null;
  const start=Number(node.attrs?.start);
  return {type:node.type,...(node.type==="orderedList"?{attrs:{start:Number.isInteger(start)&&start>0&&start<=9999?start:1}}:{}),content};
 }
 return null;
}
export function normalizeDocument(input) {
 const children=input?.type==="doc"&&Array.isArray(input.content)?input.content:[];
 const content=children.map(n=>block(n)).filter(Boolean);
 return {type:"doc",content:content.length?content:[emptyParagraph()]};
}
export function decodeRichBody(body) {
 if (typeof body!=="string" || !body.startsWith(RICH_PREFIX)) return null;
 try {
  const raw=JSON.parse(body.slice(RICH_PREFIX.length));
  if (raw?.type!=="doc" || !Array.isArray(raw.content)) return null;
  return normalizeDocument(raw);
 } catch {return null}
}
export function toEditorDocument(body) {
 return decodeRichBody(body) ?? {
  type:"doc",
  content:String(body??"").split(/\r\n?|\n/).map(line=>({type:"paragraph",...(line?{content:[{type:"text",text:line}]}:{})}))
 };
}
export function encodeRichBody(document) {
 return RICH_PREFIX+JSON.stringify(normalizeDocument(document));
}
function nodeText(node) {
 if (node.type==="text") return node.text;
 if (node.type==="hardBreak") return "\n";
 return (node.content??[]).map(nodeText).join(node.type==="paragraph"?"":"\n");
}
export function plainBody(body) {
 const doc=decodeRichBody(body);
 return doc?nodeText(doc):String(body??"");
}

