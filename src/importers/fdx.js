// FDX (Final Draft) importer — port of src/importers/fdx.js.
// Runs in the main process so the renderer only ever sees plain data.
import { DOMParser } from '@xmldom/xmldom';
import { createBlock } from '../models/screenplay';
import { fallbackElementFor, getScriptFormat, normalizeScriptFormat, } from '../format/scriptFormats';
const NODE_ELEMENT = 1;
const NODE_TEXT = 3;
const NODE_CDATA = 4;
const FDX_TYPE_MAP = {
  'scene heading': 'scene_heading',
  heading: 'scene_heading',
  action: 'action',
  general: 'action',
  sound: 'action',
  music: 'action',
  camera: 'action',
  special: 'action',
  direction: 'action',
  'sub header': 'action',
  character: 'character',
  parenthetical: 'parenthetical',
  dialogue: 'dialogue',
  transition: 'transition',
  shot: 'shot',
};
function normalizeText(value) {
  return String(value ?? '').replace(/\s+/g, ' ').trim();
}
// Collects all text (including CDATA) inside an element, in document order.
function collectText(el) {
  if (!el)
    return '';
  let out = '';
  const stack = [el];
  while (stack.length) {
    const node = stack.pop();
    if (!node)
      continue;
    if (node.nodeType === NODE_TEXT || node.nodeType === NODE_CDATA) {
      out += node.nodeValue ?? '';
    }
    else if (node.nodeType === NODE_ELEMENT) {
      const children = node.childNodes;
      for (let i = children.length - 1; i >= 0; i--)
        stack.push(children[i]);
    }
  }
  return out;
}
function parseDocument(xmlText) {
  let doc;
  try {
    // Strip a UTF-8 BOM (added when a file is re-saved elsewhere); the XML
    // parser rejects it ahead of the declaration.
    doc = new DOMParser().parseFromString(String(xmlText ?? '').replace(/^﻿/, ''), 'application/xml');
  }
  catch {
    throw new Error('Not a valid FDX document.');
  }
  if (!doc)
    throw new Error('Not a valid FDX document.');
  const errors = doc.getElementsByTagName?.('parsererror');
  if (errors && errors.length)
    throw new Error('Not a valid FDX document.');
  if (!doc.documentElement)
    throw new Error('Not a valid FDX document.');
  return doc;
}
function elementsByName(doc, name) {
  const lower = name.toLowerCase();
  const found = [];
  const all = doc.getElementsByTagName('*');
  for (let i = 0; i < all.length; i++) {
    const tag = (all[i].localName || all[i].tagName || all[i].nodeName || '').toLowerCase();
    if (tag === lower)
      found.push(all[i]);
  }
  return found;
}
function firstElementText(doc, name) {
  const nodes = elementsByName(doc, name);
  for (const node of nodes) {
    const text = normalizeText(collectText(node));
    if (text)
      return text;
  }
  return '';
}
function paragraphType(paragraph) {
  return String(paragraph.getAttribute('Type') || paragraph.getAttribute('type') || '')
    .trim()
    .toLowerCase();
}
function titlePageInfo(doc) {
  const info = { title: '', author: '', description: '' };
  const titlePages = elementsByName(doc, 'TitlePage');
  for (const titlePage of titlePages) {
    const paragraphs = titlePage.getElementsByTagName('*');
    for (let j = 0; j < paragraphs.length; j++) {
      const node = paragraphs[j];
      const tag = (node.localName || node.tagName || '').toLowerCase();
      if (tag !== 'paragraph')
        continue;
      switch (paragraphType(node)) {
        case 'title':
          if (!info.title)
            info.title = normalizeText(collectText(node));
          break;
        case 'author':
          if (!info.author)
            info.author = normalizeText(collectText(node));
          break;
        case 'synopsis':
          if (!info.description)
            info.description = normalizeText(collectText(node));
          break;
        default:
          break;
      }
    }
  }
  return info;
}
function metadataFromDocument(doc) {
  const info = titlePageInfo(doc);
  return {
    title: info.title || firstElementText(doc, 'Title'),
    author: info.author || firstElementText(doc, 'Author'),
    description: info.description || firstElementText(doc, 'Description'),
  };
}
function contentElement(doc) {
  const contents = elementsByName(doc, 'Content');
  for (const content of contents) {
    const parentTag = (content.parentNode?.localName ||
      content.parentNode?.tagName ||
      content.parentNode?.nodeName ||
      '').toLowerCase();
    if (parentTag !== 'titlepage')
      return content;
  }
  return null;
}
// Key Scripts writes its writing format on the root (`KeyScriptsFormat`) and
// each non-film paragraph's real element in `KeyScriptsType`. Files from other
// programs have neither and import as film, exactly as before.
function documentFormat(doc) {
  const raw = String(doc.documentElement?.getAttribute?.('KeyScriptsFormat') ?? '').trim();
  return normalizeScriptFormat(raw);
}
// Exports add cue prefixes to some elements (see displayBlockText); stored text
// is kept clean, so they are removed again here.
function stripCue(element, text) {
  switch (element) {
    case 'sfx':
      return text.replace(/^sfx\s*:\s*/i, '');
    case 'music':
      return text.replace(/^music\s*:\s*/i, '');
    case 'note':
      return text.replace(/^note\s*:\s*/i, '');
    case 'timecode': {
      const m = /^\[(.*)\]$/.exec(text);
      return m ? m[1].trim() : text;
    }
    default:
      return text;
  }
}
function contentParagraphs(doc, formatId) {
  const content = contentElement(doc);
  if (!content)
    return [];
  const formatElements = new Set(getScriptFormat(formatId).elements);
  const fallback = fallbackElementFor(formatId);
  const paragraphs = content.getElementsByTagName('*');
  const result = [];
  for (let i = 0; i < paragraphs.length; i++) {
    const node = paragraphs[i];
    const tag = (node.localName || node.tagName || '').toLowerCase();
    if (tag !== 'paragraph')
      continue;
    const type = paragraphType(node);
    const exact = String(node.getAttribute('KeyScriptsType') || '').trim().toLowerCase();
    let element;
    if (formatId !== 'film' && formatElements.has(exact)) {
      element = exact;
    }
    else {
      element = FDX_TYPE_MAP[type];
      if (element && !formatElements.has(element))
        element = fallback;
    }
    if (!element)
      continue;
    const text = normalizeText(collectText(node));
    if (!text)
      continue;
    result.push({ element, text: formatId === 'film' ? text : stripCue(element, text) });
  }
  return result;
}
export function parseFdx(xmlText) {
  const doc = parseDocument(xmlText);
  const scriptFormat = documentFormat(doc);
  const { title, author, description } = metadataFromDocument(doc);
  const blocks = contentParagraphs(doc, scriptFormat)
    .map(({ element, text }) => createBlock(element, text, scriptFormat))
    .filter((b) => b.text.trim());
  return { scriptFormat, title, author, description, blocks };
}
