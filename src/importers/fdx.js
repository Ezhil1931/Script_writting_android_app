import { DOMParser } from '@xmldom/xmldom';
import { ELEMENTS, createBlock } from '../models/screenplay';

const NODE_ELEMENT = 1;
const NODE_TEXT = 3;
const NODE_CDATA = 4;

// Maps the paragraph types used by FDX (Final Draft) documents onto the
// elements the editor supports. Structural/outliner paragraphs (Notes,
// Sections, Synopsis, More/Continued markers, ...) are intentionally not
// mapped and are skipped so they never appear in the screenplay.
const FDX_TYPE_MAP = {
  'scene heading': ELEMENTS.SCENE_HEADING,
  heading: ELEMENTS.SCENE_HEADING,
  action: ELEMENTS.ACTION,
  general: ELEMENTS.ACTION,
  sound: ELEMENTS.ACTION,
  music: ELEMENTS.ACTION,
  camera: ELEMENTS.ACTION,
  special: ELEMENTS.ACTION,
  direction: ELEMENTS.ACTION,
  'sub header': ELEMENTS.ACTION,
  character: ELEMENTS.CHARACTER,
  parenthetical: ELEMENTS.PARENTHETICAL,
  dialogue: ELEMENTS.DIALOGUE,
  transition: ELEMENTS.TRANSITION,
  shot: ELEMENTS.SHOT,
};

function normalizeText(value) {
  return String(value || '').replace(/\s+/g, ' ').trim();
}

// Collects all text (including CDATA) inside an element, in document order.
function collectText(el) {
  if (!el) return '';
  let out = '';
  const stack = [el];
  while (stack.length) {
    const node = stack.pop();
    if (!node) continue;
    if (node.nodeType === NODE_TEXT || node.nodeType === NODE_CDATA) {
      out += node.nodeValue ?? '';
    } else if (node.nodeType === NODE_ELEMENT) {
      const children = node.childNodes;
      for (let i = children.length - 1; i >= 0; i--) stack.push(children[i]);
    }
  }
  return out;
}

function parseDocument(xmlText) {
  // Strip a UTF-8 BOM (added when a file is re-saved elsewhere); the XML parser
  // rejects it ahead of the declaration.
  const text = String(xmlText ?? '').replace(/^﻿/, '');
  const doc = new DOMParser().parseFromString(text, 'application/xml');
  const errors = doc.getElementsByTagName('parsererror');
  if (errors.length) {
    throw new Error('Not a valid FDX document.');
  }
  if (!doc.documentElement) {
    throw new Error('Not a valid FDX document.');
  }
  return doc;
}

// Case-insensitive lookup of elements by tag name.
function elementsByName(doc, name) {
  const lower = name.toLowerCase();
  const found = [];
  const all = doc.getElementsByTagName('*');
  for (let i = 0; i < all.length; i++) {
    const tag = (all[i].localName || all[i].tagName || all[i].nodeName || '').toLowerCase();
    if (tag === lower) found.push(all[i]);
  }
  return found;
}

function firstElementText(doc, name) {
  const nodes = elementsByName(doc, name);
  for (let i = 0; i < nodes.length; i++) {
    const text = normalizeText(collectText(nodes[i]));
    if (text) return text;
  }
  return '';
}

function paragraphType(paragraph) {
  return String(paragraph.getAttribute('Type') || paragraph.getAttribute('type') || '').trim().toLowerCase();
}

// Reads Title/Author/Synopsis from the TitlePage member paragraphs, which is
// how our own FDX export stores the metadata.
function titlePageInfo(doc) {
  const info = { title: '', author: '', description: '' };
  const titlePages = elementsByName(doc, 'TitlePage');
  for (let i = 0; i < titlePages.length; i++) {
    const paragraphs = titlePages[i].getElementsByTagName('*');
    for (let j = 0; j < paragraphs.length; j++) {
      const node = paragraphs[j];
      const tag = (node.localName || node.tagName || '').toLowerCase();
      if (tag !== 'paragraph') continue;
      switch (paragraphType(node)) {
        case 'title':
          if (!info.title) info.title = normalizeText(collectText(node));
          break;
        case 'author':
          if (!info.author) info.author = normalizeText(collectText(node));
          break;
        case 'synopsis':
          if (!info.description) info.description = normalizeText(collectText(node));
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

// The screenplay body lives in the root <Content> element (the one directly
// inside <FinalDraft>), not the one nested inside <TitlePage>.
function contentElement(doc) {
  const contents = elementsByName(doc, 'Content');
  for (let i = 0; i < contents.length; i++) {
    const parentTag = (contents[i].parentNode?.localName ||
      contents[i].parentNode?.tagName ||
      contents[i].parentNode?.nodeName ||
      '').toLowerCase();
    if (parentTag !== 'titlepage') return contents[i];
  }
  return null;
}

function contentParagraphs(doc) {
  const content = contentElement(doc);
  if (!content) return [];
  const paragraphs = content.getElementsByTagName('*');
  const result = [];
  for (let i = 0; i < paragraphs.length; i++) {
    const node = paragraphs[i];
    const tag = (node.localName || node.tagName || '').toLowerCase();
    if (tag !== 'paragraph') continue;
    const type = paragraphType(node);
    const element = FDX_TYPE_MAP[type];
    if (!element) continue;
    const text = normalizeText(collectText(node));
    if (!text) continue;
    result.push({ element, text });
  }
  return result;
}

export function parseFdx(xmlText) {
  const doc = parseDocument(xmlText);
  const { title, author, description } = metadataFromDocument(doc);
  const blocks = contentParagraphs(doc).map(({ element, text }) => createBlock(element, text));
  return { title, author, description, blocks };
}