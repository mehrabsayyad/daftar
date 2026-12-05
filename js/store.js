/* ذخیره‌سازی و مدل داده — دفتر */

import { uid, debounce, stripHtml } from './lib/util.js';
import { buildSeed } from './seed.js';

const STORAGE_KEY = 'daftar.workspace.v3';

let state = null;
const listeners = new Set();

const persist = debounce(() => {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
  } catch (err) {
    console.warn('ذخیره‌سازی ناموفق بود', err);
  }
}, 260);

function emit(type, detail) {
  listeners.forEach((fn) => {
    try { fn(type, detail); } catch (err) { console.error(err); }
  });
}

export function onChange(fn) {
  listeners.add(fn);
  return () => listeners.delete(fn);
}

export function initStore() {
  let loaded = null;
  try {
    const raw = localStorage.getItem(STORAGE_KEY) || localStorage.getItem('daftar.workspace.v2');
    if (raw) loaded = JSON.parse(raw);
  } catch {
    loaded = null;
  }
  if (loaded && loaded.pages && Object.keys(loaded.pages).length) {
    state = normalizeState(loaded);
  } else {
    state = normalizeState(buildSeed());
  }
  persist();
  return state;
}

function normalizeState(raw) {
  const settings = Object.assign(
    { theme: 'light', fontSize: 'md', sidebar: 'open' },
    raw.settings || {},
  );
  return {
    version: 3,
    pages: raw.pages || {},
    settings,
    favorites: Array.isArray(raw.favorites) ? raw.favorites : [],
    lastPageId: raw.lastPageId || null,
    createdAt: raw.createdAt || Date.now(),
    updatedAt: raw.updatedAt || Date.now(),
  };
}

export const getState = () => state;
export const getSettings = () => state.settings;

export function setSetting(key, value) {
  state.settings[key] = value;
  persist();
  emit('settings', { key, value });
}

export function saveNow() {
  persist.flush();
}

export function replaceState(next) {
  state = normalizeState(next);
  persist();
  emit('reload', {});
}

export function resetStore() {
  try {
    localStorage.removeItem(STORAGE_KEY);
    localStorage.removeItem('daftar.workspace.v2');
  } catch { /* ignore */ }
  state = normalizeState(buildSeed());
  persist();
  emit('reload', {});
  return state;
}

/* ---------------- صفحه‌ها ---------------- */

export const getPage = (id) => state.pages[id] || null;

export function isTrashed(page) {
  let p = page;
  let guard = 0;
  while (p && guard < 100) {
    if (p.trashed) return true;
    p = p.parentId ? state.pages[p.parentId] : null;
    guard += 1;
  }
  return false;
}

export function getChildren(parentId = null) {
  return Object.values(state.pages)
    .filter((p) => p.parentId === parentId && !isTrashed(p))
    .sort((a, b) => (a.order || 0) - (b.order || 0) || a.createdAt - b.createdAt);
}

export function listPages({ includeTrashed = false } = {}) {
  return Object.values(state.pages)
    .filter((p) => includeTrashed || !isTrashed(p))
    .sort((a, b) => a.createdAt - b.createdAt);
}

export function getPath(id) {
  const out = [];
  let page = getPage(id);
  let guard = 0;
  while (page && guard < 80) {
    out.unshift(page);
    page = page.parentId ? getPage(page.parentId) : null;
    guard += 1;
  }
  return out;
}

function nextOrder(parentId) {
  const siblings = Object.values(state.pages).filter((p) => p.parentId === parentId && !p.trashed);
  return siblings.reduce((max, p) => Math.max(max, p.order || 0), 0) + 1;
}

export function newBlock(type = 'paragraph', extra = {}) {
  return {
    id: uid('b'),
    type,
    text: '',
    indent: 0,
    color: '',
    checked: false,
    collapsed: false,
    display: false,
    table: null,
    ...extra,
  };
}

export function createPage({ parentId = null, title = '', icon = '', index = null } = {}) {
  const id = uid('pg');
  const now = Date.now();
  const page = {
    id,
    title,
    icon,
    cover: null,
    parentId,
    order: nextOrder(parentId),
    blocks: [newBlock('paragraph')],
    createdAt: now,
    updatedAt: now,
    trashed: false,
  };
  if (Array.isArray(index)) {
    const siblings = getChildren(parentId);
    siblings.splice(Math.max(0, Math.min(index, siblings.length)), 0, page);
    siblings.forEach((p, i) => { if (state.pages[p.id]) state.pages[p.id].order = i + 1; });
    page.order = index + 0.5;
  }
  state.pages[id] = page;
  persist();
  emit('pages', { type: 'create', id });
  return page;
}

export function updatePage(id, patch, { silent = false } = {}) {
  const page = getPage(id);
  if (!page) return null;
  Object.assign(page, patch);
  page.updatedAt = Date.now();
  persist();
  if (!silent) emit('pages', { type: 'update', id });
  return page;
}

export function touchPage(id, { silent = true } = {}) {
  const page = getPage(id);
  if (!page) return;
  page.updatedAt = Date.now();
  persist();
  if (!silent) emit('pages', { type: 'update', id });
}

export function toggleFavorite(id) {
  const i = state.favorites.indexOf(id);
  if (i >= 0) state.favorites.splice(i, 1);
  else state.favorites.unshift(id);
  persist();
  emit('favorites', { id });
  return state.favorites.includes(id);
}

export const isFavorite = (id) => state.favorites.includes(id);

function collectSubtree(id, out = []) {
  const page = getPage(id);
  if (!page) return out;
  out.push(page);
  Object.values(state.pages)
    .filter((p) => p.parentId === id)
    .forEach((child) => collectSubtree(child.id, out));
  return out;
}

export function trashPage(id) {
  const page = getPage(id);
  if (!page) return;
  collectSubtree(id).forEach((p) => { p.trashed = true; p.trashedAt = Date.now(); });
  state.favorites = state.favorites.filter((f) => f !== id);
  if (state.lastPageId === id) state.lastPageId = null;
  persist();
  emit('pages', { type: 'trash', id });
}

export function restorePage(id) {
  const page = getPage(id);
  if (!page) return;
  const parent = page.parentId ? getPage(page.parentId) : null;
  if (parent?.trashed) page.parentId = null;
  collectSubtree(id).forEach((p) => { p.trashed = false; delete p.trashedAt; });
  page.order = nextOrder(page.parentId);
  persist();
  emit('pages', { type: 'restore', id });
}

export function purgePage(id) {
  collectSubtree(id).forEach((p) => { delete state.pages[p.id]; });
  if (state.lastPageId === id) state.lastPageId = null;
  persist();
  emit('pages', { type: 'purge', id });
}

export function duplicatePage(id) {
  const source = getPage(id);
  if (!source) return null;
  const copyId = uid('pg');
  const clone = JSON.parse(JSON.stringify(source));
  clone.id = copyId;
  clone.title = `${source.title || 'بدون عنوان'} (کپی)`;
  clone.parentId = source.parentId;
  clone.order = nextOrder(source.parentId);
  clone.createdAt = Date.now();
  clone.updatedAt = Date.now();
  clone.trashed = false;
  clone.blocks = (clone.blocks || []).map((b) => ({ ...b, id: uid('b') }));
  state.pages[copyId] = clone;
  persist();
  emit('pages', { type: 'duplicate', id: copyId });
  return clone;
}

export function movePage(id, parentId) {
  const page = getPage(id);
  if (!page || id === parentId) return;
  if (parentId) {
    const target = getPage(parentId);
    if (!target) return;
    if (collectSubtree(id).some((p) => p.id === parentId)) return;
  }
  page.parentId = parentId;
  page.order = nextOrder(parentId);
  page.updatedAt = Date.now();
  persist();
  emit('pages', { type: 'move', id });
}

export function pageTitle(page) {
  return page?.title?.trim() || 'بدون عنوان';
}

export function searchPages(query) {
  const q = String(query || '').trim().toLowerCase();
  if (!q) return [];
  const normalized = q.replace(/[يى]/g, 'ی').replace(/ك/g, 'ک');
  const results = [];
  Object.values(state.pages).forEach((page) => {
    if (isTrashed(page)) return;
    const title = (page.title || '').toLowerCase();
    let score = 0;
    if (title.includes(normalized)) score += 10;
    const body = (page.blocks || []).map((b) => stripHtml(b.text || '')).join(' ');
    if (body.toLowerCase().includes(normalized)) score += 3;
    if (score) results.push({ page, score });
  });
  return results.sort((a, b) => b.score - a.score).map((r) => r.page).slice(0, 20);
}

/* ---------------- بلوک‌ها ---------------- */

export const getBlocks = (pageId) => getPage(pageId)?.blocks || [];

export function indexOfBlock(pageId, blockId) {
  return getBlocks(pageId).findIndex((b) => b.id === blockId);
}

export function insertBlock(pageId, afterId, block) {
  const page = getPage(pageId);
  if (!page) return null;
  const blocks = page.blocks;
  const index = afterId ? blocks.findIndex((b) => b.id === afterId) : blocks.length;
  const at = index < 0 ? blocks.length : index + 1;
  blocks.splice(at, 0, block);
  page.updatedAt = Date.now();
  persist();
  emit('blocks', { pageId, blockId: block.id, type: 'insert' });
  return block;
}

export function updateBlock(pageId, blockId, patch, { silent = true } = {}) {
  const page = getPage(pageId);
  if (!page) return null;
  const block = page.blocks.find((b) => b.id === blockId);
  if (!block) return null;
  Object.assign(block, patch);
  page.updatedAt = Date.now();
  persist();
  if (!silent) emit('blocks', { pageId, blockId, type: 'update', patch });
  return block;
}

export function removeBlock(pageId, blockId) {
  const page = getPage(pageId);
  if (!page) return null;
  const index = page.blocks.findIndex((b) => b.id === blockId);
  if (index < 0) return null;
  const [removed] = page.blocks.splice(index, 1);
  page.updatedAt = Date.now();
  persist();
  emit('blocks', { pageId, blockId, type: 'remove' });
  return removed;
}

export function moveBlock(pageId, blockId, targetId, position = 'after') {
  const page = getPage(pageId);
  if (!page || blockId === targetId) return;
  const blocks = page.blocks;
  const from = blocks.findIndex((b) => b.id === blockId);
  if (from < 0) return;
  const [moved] = blocks.splice(from, 1);
  let to = blocks.findIndex((b) => b.id === targetId);
  if (to < 0) to = blocks.length - 1;
  blocks.splice(position === 'after' ? to + 1 : to, 0, moved);
  page.updatedAt = Date.now();
  persist();
  emit('blocks', { pageId, type: 'move' });
}

/* ---------------- خروجی و ورودی ---------------- */

export function exportJSON() {
  return JSON.stringify(state, null, 2);
}

export function importJSON(text) {
  const data = JSON.parse(text);
  if (!data.pages) throw new Error('پروندهٔ معتبر نیست');
  replaceState(data);
}

export function exportMarkdown(pageId) {
  const page = getPage(pageId);
  if (!page) return '';
  const lines = [`# ${pageTitle(page)}`, ''];
  (page.blocks || []).forEach((block) => {
    const text = htmlToMarkdown(block.text || '');
    const indent = '  '.repeat(Math.min(block.indent || 0, 4));
    switch (block.type) {
      case 'heading1': lines.push(`## ${text}`); break;
      case 'heading2': lines.push(`### ${text}`); break;
      case 'heading3': lines.push(`#### ${text}`); break;
      case 'bulleted': lines.push(`${indent}- ${text}`); break;
      case 'numbered': lines.push(`${indent}1. ${text}`); break;
      case 'todo': lines.push(`${indent}- [${block.checked ? 'x' : ' '}] ${text}`); break;
      case 'quote': lines.push(`> ${text}`); break;
      case 'callout': lines.push(`> ${block.icon || '💡'} ${text}`); break;
      case 'code': lines.push('```' + (block.lang || '') + '\n' + stripHtml(block.text || '') + '\n```'); break;
      case 'math': lines.push('$$', block.text || '', '$$'); break;
      case 'table': {
        const rows = block.table?.rows || [];
        if (rows.length) {
          const cell = (v) => String(v ?? '').replace(/\|/g, '\\|').replace(/\n/g, ' ');
          lines.push(`| ${rows[0].map(cell).join(' | ')} |`);
          lines.push(`| ${rows[0].map(() => '---').join(' | ')} |`);
          rows.slice(1).forEach((row) => lines.push(`| ${row.map(cell).join(' | ')} |`));
          lines.push('');
        }
        break;
      }
      case 'divider': lines.push('---'); break;
      case 'toggle': lines.push(`${indent}- ${text}`); break;
      default: lines.push(indent + text);
    }
    lines.push('');
  });
  return lines.join('\n');
}

function htmlToMarkdown(html) {
  return String(html)
    .replace(/<br\s*\/?>/gi, '\n')
    .replace(/<(b|strong)>([\s\S]*?)<\/\1>/gi, '**$2**')
    .replace(/<(i|em)>([\s\S]*?)<\/\1>/gi, '_$2_')
    .replace(/<code>([\s\S]*?)<\/code>/gi, '`$1`')
    .replace(/<a[^>]*href="([^"]*)"[^>]*>([\s\S]*?)<\/a>/gi, '[$2]($1)')
    .replace(/<[^>]+>/g, '')
    .replace(/&nbsp;/g, ' ')
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>');
}
