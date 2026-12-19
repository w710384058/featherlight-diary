import type {JSONContent} from "@tiptap/react";
export const RICH_PREFIX:string;
export const MAX_BODY_STORAGE:number;
export const FONT_SIZES:number[];
export function normalizeDocument(input:unknown):JSONContent;
export function decodeRichBody(body:string):JSONContent|null;
export function toEditorDocument(body:string):JSONContent;
export function encodeRichBody(document:unknown):string;
export function plainBody(body:string):string;
