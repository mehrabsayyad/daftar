/* ویرایشگر بلوکی — دفتر */

import { icon } from '../lib/icons.js';
import {
  escapeHtml, toPersianDigits, clamp, sanitizeHtml, normalizeFa, copyText, debounce,
} from '../lib/util.js';
import * as store from '../store.js';
import { popover, menu, toast, promptDialog } from './overlay.js';
import { openEmojiPicker } from './emoji.js';
import { renderLatex } from '../lib/math.js';

const COLORS = [
  { id: '', hex: 'var(--ink)', name: 'پیش‌فرض' },
  { id: 'gray', hex: 'var(--c-gray)', name: 'خاکستری' },
  { id: 'brown', hex: 'var(--c-brown)', name: 'قهوه‌ای' },
  { id: 'orange', hex: 'var(--c-orange)', name: 'نارنجی' },
  { id: 'yellow', hex: 'var(--c-yellow)', name: 'زرد' },
  { id: 'green', hex: 'var(--c-green)', name: 'سبز' },
  { id: 'blue', hex: 'var(--c-blue)', name: 'آبی' },
  { id: 'purple', hex: 'var(--c-purple)', name: 'بنفش' },
  { id: 'pink', hex: 'var(--c-pink)', name: 'صورتی' },
  { id: 'red', hex: 'var(--c-red)', name: 'قرمز' },
];

const LANGUAGES = ['text', 'js', 'ts', 'html', 'css', 'json', 'sh', 'python', 'formula', 'keys'];

const SLASH_ITEMS = [
  { type: 'paragraph', name: 'متن', short: 'متن', desc: 'یک خط نوشتهٔ ساده', icon: 'text', kw: 'متن پاراگراف text paragraph p' },
  { type: 'heading1', name: 'سرتیتر ۱', short: 'H1', desc: 'عنوان بزرگ بخش', icon: 'h1', kw: 'سرتیتر عنوان heading h1 title' },
  { type: 'heading2', name: 'سرتیتر ۲', short: 'H2', desc: 'عنوان میانی', icon: 'h2', kw: 'سرتیتر عنوان heading h2 subtitle' },
  { type: 'heading3', name: 'سرتیتر ۳', short: 'H3', desc: 'عنوان کوچک', icon: 'h3', kw: 'سرتیتر عنوان heading h3' },
  { type: 'bulleted', name: 'لیست نقطه‌دار', short: 'لیست', desc: 'فهرست بدون ترتیب', icon: 'list', kw: 'لیست بولت نقطه bullet list' },
  { type: 'numbered', name: 'لیست شماره‌دار', short: 'شماره', desc: 'فهرست با شماره', icon: 'listNum', kw: 'شماره عدد لیست numbered' },
  { type: 'todo', name: 'چک‌لیست', short: 'کار', desc: 'کارهای انجام‌شدنی', icon: 'todo', kw: 'چک لیست کار وظیفه todo task checkbox' },
  { type: 'toggle', name: 'لیست بازشو', short: 'بازشو', desc: 'بخش تاشو برای جزئیات', icon: 'toggle', kw: 'بازشو تاشو toggle collapsible' },
  { type: 'quote', name: 'نقل‌قول', short: 'نقل', desc: 'جملهٔ برجسته', icon: 'quote', kw: 'نقل قول quote cite' },
  { type: 'callout', name: 'کالاوت', short: 'کالاوت', desc: 'جعبهٔ توجه با آیکون', icon: 'callout', kw: 'کالاوت یادداشت توجه callout note box' },
  { type: 'code', name: 'بلوک کد', short: 'کد', desc: 'قطعه‌کد با فونت مخصوص', icon: 'code', kw: 'کد code snippet programming' },
  { type: 'math', name: 'فرمول ریاضی', short: 'فرمول', desc: 'LaTeX — مثل \\phi یا \\frac{a}{b}', icon: 'fx', kw: 'فرمول ریاضی معادله latex math phi formula tex' },
  { type: 'table', name: 'جدول', short: 'جدول', desc: 'جدول ساده با ردیف و ستون', icon: 'rows', kw: 'جدول table sheet grid' },
  { type: 'divider', name: 'جداکننده', short: 'خط', desc: 'خط افقی', icon: 'divider', kw: 'جدا خط فاصله divider hr' },
  { type: 'image', name: 'تصویر', short: 'تصویر', desc: 'افزودن عکس با نشانی یا فایل', icon: 'image', kw: 'تصویر عکس image picture photo' },
  { type: 'page', name: 'صفحهٔ پیوندی', short: 'صفحه', desc: 'پیوند به یک صفحهٔ دیگر', icon: 'page', kw: 'صفحه لینک page link subpage' },
];

const PLACEHOLDERS = {
  paragraph: 'متن بنویس، یا «/» را تایپ کن…',
  heading1: 'سرتیتر ۱',
  heading2: 'سرتیتر ۲',
  heading3: 'سرتیتر ۳',
  bulleted: 'مورد فهرست',
  numbered: 'مورد فهرست',
  todo: 'کار تازه',
  toggle: 'عنوان بخش تاشو',
  quote: 'نقل‌قول',
  callout: 'نکته‌ای برای گفتن…',
  code: 'کد را اینجا بنویس…',
};

const INLINE_TYPES = ['paragraph', 'heading1', 'heading2', 'heading3', 'quote'];

export function mountDocEditor(host, pageId, ctx = {}) {
  const page = store.getPage(pageId);
  const root = document.createElement('div');
  root.className = 'editor';
  root.dataset.page = pageId;
  host.append(root);

  if (!page) return { destroy() { root.remove(); } };
  if (!Array.isArray(page.blocks)) page.blocks = [];
  if (!page.blocks.length) {
    page.blocks.push(store.newBlock('paragraph'));
    store.touchPage(pageId);
  }

  let dragId = null;
  let slash = null;
  let savedRange = null;
  let activeContent = null;

  const blocks = () => page.blocks;
  const getBlock = (id) => page.blocks.find((b) => b.id === id);
  const blockEl = (id) => root.querySelector(`.block[data-id="${id}"]`);
  const blockFrom = (node) => (node instanceof Element ? node.closest('.block') : null);
  const contentOf = (el) => el?.querySelector('.block__content') || null;

  /* ---------------- ساخت DOM ---------------- */

  function prefixHTML(b) {
    if (b.type === 'todo') {
      return `<span class="block__prefix"><button type="button" class="todo-box ${b.checked ? 'is-checked' : ''}" data-check aria-label="انجام شد">${icon('check', 11)}</button></span>`;
    }
    if (b.type === 'toggle') {
      return `<span class="block__prefix"><button type="button" class="toggle-btn ${b.collapsed ? '' : 'is-open'}" data-toggle aria-label="باز و بسته کردن">${icon('chevronRight', 13)}</button></span>`;
    }
    if (b.type === 'numbered') {
      return `<span class="block__prefix"><span class="block__num">۱.</span></span>`;
    }
    if (b.type === 'bulleted') return '<span class="block__prefix"></span>';
    return '';
  }

  function contentHTML(b) {
    const placeholder = PLACEHOLDERS[b.type] || '';
    return `<div class="block__content" contenteditable="true" spellcheck="false" dir="auto"
      data-placeholder="${escapeHtml(placeholder)}"></div>`;
  }

  function imageInner(b) {
    if (b.src) {
      return `<div class="image-wrap">
        <img src="${escapeHtml(b.src)}" alt="${escapeHtml(b.caption || '')}" loading="lazy">
        <input class="image-caption" placeholder="توضیح تصویر" value="${escapeHtml(b.caption || '')}">
      </div>`;
    }
    return `<div class="image-placeholder">
      <div class="hint">نشانی تصویر را وارد کن یا از فایل انتخاب کن</div>
      <div class="row">
        <input class="input" data-img-url placeholder="https://…" dir="ltr" style="flex:1">
        <button type="button" class="btn btn--accent btn--sm" data-img-add>افزودن</button>
        <label class="btn btn--sm" style="cursor:pointer">انتخاب فایل
          <input type="file" accept="image/*" hidden data-img-file>
        </label>
      </div>
    </div>`;
  }

  const MATH_SNIPPETS = [
    { tex: '\\phi', label: 'φ' },
    { tex: '\\pi', label: 'π' },
    { tex: '\\theta', label: 'θ' },
    { tex: '\\frac{a}{b}', label: 'a⁄b' },
    { tex: '\\sqrt{x}', label: '√' },
    { tex: '^{}', label: 'x²' },
    { tex: '_{}', label: 'xₙ' },
    { tex: '\\sum', label: '∑' },
    { tex: '\\int', label: '∫' },
    { tex: '\\times', label: '×' },
    { tex: '\\le', label: '≤' },
    { tex: '\\infty', label: '∞' },
  ];

  function tableData(b) {
    if (!b.table || !Array.isArray(b.table.rows) || !b.table.rows.length) {
      b.table = { rows: [['', '', ''], ['', '', ''], ['', '', '']] };
    }
    const cols = Math.max(1, b.table.rows[0].length);
    b.table.rows.forEach((row) => {
      while (row.length < cols) row.push('');
      if (row.length > cols) row.length = cols;
    });
    return b.table;
  }

  function tableHTML(b) {
    const table = tableData(b);
    return `<div class="table-wrap">
      <table class="doc-table">
        <tbody>
          ${table.rows.map((row, r) => `<tr>
            ${row.map((cell, c) => `<td class="${r === 0 ? 'is-head' : ''}" contenteditable="true" dir="auto"
              data-t-cell="${r}-${c}">${escapeHtml(cell || '')}</td>`).join('')}
          </tr>`).join('')}
        </tbody>
      </table>
      <div class="table-bar">
        <button type="button" class="tool-btn" data-table-add-row>${icon('plus', 12)}<span>ردیف</span></button>
        <button type="button" class="tool-btn" data-table-add-col>${icon('plus', 12)}<span>ستون</span></button>
        <button type="button" class="tool-btn" data-table-del-row>${icon('minus', 12)}<span>ردیف</span></button>
        <button type="button" class="tool-btn" data-table-del-col>${icon('minus', 12)}<span>ستون</span></button>
      </div>
    </div>`;
  }

  function mathHTML(b) {
    return `<div class="math-wrap">
      <div class="math-preview ${b.display ? 'is-display' : ''}" data-math-preview aria-live="polite"></div>
      <textarea class="math-input" spellcheck="false" dir="ltr" rows="2"
        placeholder="\\phi + \\frac{a}{b}">${escapeHtml(b.text || '')}</textarea>
      <div class="math-bar">
        ${MATH_SNIPPETS.map((s) => `<button type="button" class="tool-btn" data-math-insert="${escapeHtml(s.tex)}"
            title="${escapeHtml(s.tex)}">${s.label}</button>`).join('')}
        <span style="flex:1"></span>
        <button type="button" class="tool-btn" data-math-toggle>${b.display ? 'درون‌خطی' : 'نمایش بزرگ'}</button>
      </div>
    </div>`;
  }

  function renderMathPreview(blockId, scope = null) {
    const b = getBlock(blockId);
    if (!b) return;
    const node = scope || blockEl(blockId);
    const host = node?.querySelector ? node.querySelector('[data-math-preview]') : null;
    if (!host) return;
    renderLatex(host, b.text || '', { display: !!b.display });
  }

  function insertIntoTextarea(input, text) {
    const start = input.selectionStart ?? input.value.length;
    const end = input.selectionEnd ?? start;
    input.value = input.value.slice(0, start) + text + input.value.slice(end);
    input.focus();
    const pos = start + text.length;
    try { input.setSelectionRange(pos, pos); } catch { /* ignore */ }
  }

  function renderBlock(b) {
    const el = document.createElement('div');
    el.className = [
      'block', `block--${b.type}`,
      b.color ? `c-${b.color}` : '',
      b.type === 'todo' && b.checked ? 'is-checked' : '',
    ].filter(Boolean).join(' ');
    el.dataset.id = b.id;
    el.style.setProperty('--ind', b.indent || 0);
    el.innerHTML = `
      <div class="block__gutter">
        <button type="button" class="icon-btn grip" data-grip aria-label="جابه‌جایی بلوک">${icon('grip', 14)}</button>
        <button type="button" class="icon-btn" data-plus aria-label="افزودن بلوک">${icon('plus', 14)}</button>
      </div>
      <div class="block__body"></div>`;

    const body = el.querySelector('.block__body');
    if (b.type === 'divider') {
      body.innerHTML = '<div class="hr"></div>';
    } else if (b.type === 'image') {
      body.innerHTML = imageInner(b);
    } else if (b.type === 'page') {
      const target = b.pageId ? store.getPage(b.pageId) : null;
      body.innerHTML = `<div class="page-link" data-open-page="${b.pageId || ''}" role="link" tabindex="0">
          <span class="page-link__icon emoji">${target?.icon ? escapeHtml(target.icon) : icon('page', 15)}</span>
          <span class="page-link__title">${escapeHtml(target ? store.pageTitle(target) : 'صفحه پیدا نشد')}</span>
        </div>`;
    } else if (b.type === 'code') {
      body.innerHTML = `<div class="code-wrap">
          <div class="code-head">
            <button type="button" class="lang" data-lang>${escapeHtml(b.lang || 'text')}</button>
            <span style="margin-inline-start:auto;display:flex;gap:4px">
              <button type="button" class="icon-btn icon-btn--sm" data-copy-code aria-label="کپی">${icon('copy', 12)}</button>
            </span>
          </div>
          ${contentHTML(b)}
        </div>`;
    } else if (b.type === 'math') {
      body.innerHTML = mathHTML(b);
    } else if (b.type === 'table') {
      body.innerHTML = tableHTML(b);
    } else if (b.type === 'callout') {
      body.innerHTML = `<div class="callout ${b.tone === 'accent' ? 'is-accent' : ''}">
          <button type="button" class="callout__icon emoji" data-callout-icon aria-label="آیکون">${escapeHtml(b.icon || '💡')}</button>
          ${contentHTML(b)}
        </div>`;
    } else {
      body.innerHTML = `<div class="block__row">${prefixHTML(b)}${contentHTML(b)}</div>`;
    }

    const content = contentOf(el);
    if (content) {
      if (b.type === 'code') content.textContent = b.text || '';
      else content.innerHTML = (b.type === 'page' ? '' : sanitizeHtml(b.text || ''));
    }
    if (b.type === 'math') renderMathPreview(b.id, el);
    return el;
  }

  function render() {
    root.innerHTML = '';
    page.blocks.forEach((b) => root.append(renderBlock(b)));
    const tail = document.createElement('div');
    tail.className = 'editor__tail';
    tail.innerHTML = '<span>برای نوشتن کلیک کن، یا «/» را تایپ کن</span>';
    root.append(tail);
    syncNumbers();
    syncCollapse();
    updateWordCount();
  }

  function replaceBlock(id) {
    const el = blockEl(id);
    const b = getBlock(id);
    if (!el || !b) return null;
    const fresh = renderBlock(b);
    el.replaceWith(fresh);
    syncNumbers();
    syncCollapse();
    return fresh;
  }

  /* ---------------- هم‌گام‌سازی نمایش ---------------- */

  function syncNumbers() {
    const counters = {};
    page.blocks.forEach((b) => {
      if (b.type !== 'numbered') {
        if (b.indent || !['bulleted', 'todo', 'toggle'].includes(b.type)) {
          // شماره‌ها با هر بلوک غیرشماره‌ای در همان سطح قطع نمی‌شوند، ولی با تغییر سطح بازنشانی می‌شوند
        }
        if (!['numbered', 'bulleted', 'todo', 'toggle'].includes(b.type)) Object.keys(counters).forEach((k) => delete counters[k]);
        return;
      }
      const ind = b.indent || 0;
      Object.keys(counters).forEach((k) => { if (Number(k) > ind) delete counters[k]; });
      counters[ind] = (counters[ind] || 0) + 1;
      const el = blockEl(b.id);
      const num = el?.querySelector('.block__num');
      if (num) num.textContent = `${toPersianDigits(counters[ind])}.`;
    });
  }

  function syncCollapse() {
    const stack = [];
    page.blocks.forEach((b) => {
      while (stack.length && (b.indent || 0) <= stack[stack.length - 1]) stack.pop();
      const el = blockEl(b.id);
      if (el) el.classList.toggle('is-collapsed-child', stack.length > 0);
      if (!stack.length && b.type === 'toggle' && b.collapsed) stack.push(b.indent || 0);
    });
  }

  function updateWordCount() {
    const text = page.blocks
      .filter((b) => !['code', 'math', 'table'].includes(b.type))
      .map((b) => b.text || '')
      .join(' ')
      .replace(/<[^>]+>/g, ' ');
    const words = text.trim() ? text.trim().split(/\s+/).length : 0;
    ctx.onMeta?.({ words });
  }

  /* ---------------- فوکوس و مکان‌نما ---------------- */

  function focusBlock(id, pos = 'end') {
    const el = blockEl(id);
    const content = contentOf(el);
    if (!content) return;
    content.focus({ preventScroll: false });
    const range = document.createRange();
    range.selectNodeContents(content);
    range.collapse(pos !== 'end');
    const sel = window.getSelection();
    sel.removeAllRanges();
    sel.addRange(range);
    el.scrollIntoView({ block: 'nearest' });
  }

  function caretAtStart(content) {
    const sel = window.getSelection();
    if (!sel.rangeCount || !sel.isCollapsed) return false;
    const range = sel.getRangeAt(0).cloneRange();
    range.selectNodeContents(content);
    range.setEnd(sel.anchorNode, sel.anchorOffset);
    return range.toString().length === 0 && !range.querySelector?.('img');
  }

  function caretAtEnd(content) {
    const sel = window.getSelection();
    if (!sel.rangeCount || !sel.isCollapsed) return false;
    const range = sel.getRangeAt(0).cloneRange();
    range.selectNodeContents(content);
    range.setStart(sel.anchorNode, sel.anchorOffset);
    return range.toString().length === 0;
  }

  function caretRect() {
    const sel = window.getSelection();
    if (!sel.rangeCount) return null;
    const range = sel.getRangeAt(0).cloneRange();
    const rects = range.getClientRects();
    if (rects.length) return rects[0];
    const rect = range.getBoundingClientRect();
    return rect.width || rect.height ? rect : null;
  }

  function insertTextAtCaret(text) {
    document.execCommand('insertText', false, text);
  }

  /* ---------------- به‌روزرسانی داده ---------------- */

  function persist(content) {
    const el = blockFrom(content);
    const b = getBlock(el?.dataset.id);
    if (!b) return;
    let value;
    if (b.type === 'code') {
      value = content.textContent;
    } else {
      value = content.innerHTML;
      if (/^(<br\s*\/?>)+$/i.test(value.trim())) value = '';
    }
    store.updateBlock(pageId, b.id, { text: value });
    updateWordCount();
  }

  /* ---------------- منوی اسلش ---------------- */

  function closeSlash() {
    if (!slash) return;
    slash.el.remove();
    document.removeEventListener('pointerdown', onSlashOutside, true);
    slash = null;
  }

  function onSlashOutside(event) {
    if (slash && !slash.el.contains(event.target)) closeSlash();
  }

  function openSlash(content, query = '') {
    if (!slash) {
      const el = document.createElement('div');
      el.className = 'slash';
      document.body.append(el);
      slash = { el, index: 0, items: [], blockId: null };
      el.addEventListener('click', onSlashClick);
      setTimeout(() => document.addEventListener('pointerdown', onSlashOutside, true), 0);
    }
    const owner = blockFrom(content);
    if (owner) slash.blockId = owner.dataset.id;
    const q = normalizeFa(query).trim();
    const items = SLASH_ITEMS.filter((item) => {
      if (!q) return true;
      return normalizeFa(`${item.name} ${item.kw} ${item.type}`).includes(q);
    });
    slash.items = items;
    slash.index = Math.min(slash.index, Math.max(0, items.length - 1));
    slash.el.innerHTML = items.length
      ? `<div class="slash__hint">بلوک‌ها</div>${items.map((item, i) => `
          <button type="button" class="slash-item ${i === slash.index ? 'is-active' : ''}" data-i="${i}">
            <span class="slash-item__icon">${icon(item.icon, 15)}</span>
            <span class="slash-item__text">
              <span class="slash-item__name">${item.name}</span>
              <span class="slash-item__desc">${item.desc}</span>
            </span>
          </button>`).join('')}`
      : '<div class="slash-empty">چیزی پیدا نشد</div>';

    const rect = caretRect();
    let left = rect ? rect.left : 40;
    let top = rect ? rect.bottom + 6 : 200;
    if (rect && rect.left < 60) left = rect.left;
    const w = slash.el.offsetWidth || 290;
    const h = slash.el.offsetHeight || 300;
    left = clamp(left, 10, window.innerWidth - w - 10);
    if (top + h > window.innerHeight - 10) top = Math.max(10, (rect?.top || top) - h - 6);
    slash.el.style.left = `${Math.round(left)}px`;
    slash.el.style.top = `${Math.round(top)}px`;
    const active = slash.el.querySelector('.slash-item.is-active');
    if (active) active.scrollIntoView({ block: 'nearest' });
  }

  function onSlashClick(event) {
    const btn = event.target.closest('[data-i]');
    if (!btn || !slash) return;
    applySlash(Number(btn.dataset.i));
  }

  function applySlash(index) {
    const item = slash?.items[index];
    const ownerId = slash?.blockId;
    if (!item) return;
    closeSlash();
    const el = blockEl(ownerId);
    const b = getBlock(ownerId);
    if (!b || !el) return;
    store.updateBlock(pageId, b.id, { text: '' });

    if (item.type === 'page') {
      const child = store.createPage({ parentId: pageId, title: '', icon: '📄' });
      store.updateBlock(pageId, b.id, { type: 'page', pageId: child.id, text: '' });
      replaceBlock(b.id);
      const fresh = store.newBlock('paragraph');
      store.insertBlock(pageId, b.id, fresh);
      blockEl(b.id)?.after(renderBlock(fresh));
      focusBlock(fresh.id);
      ctx.onStructure?.();
      return;
    }

    const patch = { type: item.type, text: '' };
    if (item.type === 'callout') { patch.icon = '💡'; patch.tone = ''; }
    if (item.type === 'code') patch.lang = 'text';
    if (item.type === 'toggle') patch.collapsed = true;
    if (item.type === 'math') patch.display = true;
    if (item.type === 'table') patch.table = { rows: [['', '', ''], ['', '', ''], ['', '', '']] };
    if (item.type === 'divider') {
      store.updateBlock(pageId, b.id, { type: 'divider', text: '' });
      replaceBlock(b.id);
      const next = store.newBlock('paragraph');
      store.insertBlock(pageId, b.id, next);
      blockEl(b.id)?.after(renderBlock(next));
      focusBlock(next.id);
      ctx.onStructure?.();
      return;
    }
    store.updateBlock(pageId, b.id, patch);
    const fresh = replaceBlock(b.id);
    if (item.type === 'math') {
      renderMathPreview(b.id);
      fresh?.querySelector('.math-input')?.focus();
      ctx.onStructure?.();
      return;
    }
    if (item.type === 'table') {
      fresh?.querySelector('[data-t-cell]')?.focus();
      ctx.onStructure?.();
      return;
    }
    const content = contentOf(fresh);
    if (content) {
      content.focus();
      const range = document.createRange();
      range.selectNodeContents(content);
      range.collapse(true);
      const sel = window.getSelection();
      sel.removeAllRanges();
      sel.addRange(range);
    }
    ctx.onStructure?.();
  }

  /* ---------------- الگوهای مارک‌داون ---------------- */

  function maybeMarkdown(el, b, content) {
    if (!INLINE_TYPES.includes(b.type) && !['bulleted', 'numbered', 'todo', 'toggle'].includes(b.type)) return;
    const text = content.textContent || '';
    const match = /^(#{1,3}|[-*+]|\d{1,2}\.|\[\]|\[ \]|>)\s$/.exec(text);
    if (!match) return;
    const token = match[1];
    let type = null;
    if (token === '#') type = 'heading1';
    else if (token === '##') type = 'heading2';
    else if (token === '###') type = 'heading3';
    else if (['-', '*', '+'].includes(token)) type = 'bulleted';
    else if (/^\d/.test(token)) type = 'numbered';
    else if (token.startsWith('[')) type = 'todo';
    else if (token === '>') type = 'quote';
    if (!type) return;
    store.updateBlock(pageId, b.id, { type, text: '' });
    const fresh = replaceBlock(b.id);
    focusBlock(b.id, 'start');
    fresh?.classList.add('block--selected');
  }

  /* ---------------- کیبورد ---------------- */

  function onKeyDown(event) {
    const tcell = event.target.closest?.('[data-t-cell]');
    if (tcell) {
      if (event.key === 'Enter') {
        event.preventDefault();
        tcell.blur();
        return;
      }
      if (event.key === 'Tab') {
        event.preventDefault();
        const cells = Array.from(tcell.closest('table')?.querySelectorAll('[data-t-cell]') || []);
        const i = cells.indexOf(tcell);
        const next = cells[i + (event.shiftKey ? -1 : 1)];
        if (next) next.focus();
        else tcell.blur();
      }
      return;
    }
    const content = event.target.closest?.('.block__content');
    if (!content) return;
    const el = blockFrom(content);
    const b = getBlock(el?.dataset.id);
    if (!b) return;
    const mod = event.metaKey || event.ctrlKey;

    if (slash) {
      if (event.key === 'ArrowDown') {
        event.preventDefault();
        slash.index = (slash.index + 1) % Math.max(1, slash.items.length);
        openSlash(content, content.textContent.replace(/^\//, ''));
        return;
      }
      if (event.key === 'ArrowUp') {
        event.preventDefault();
        slash.index = (slash.index - 1 + slash.items.length) % Math.max(1, slash.items.length);
        openSlash(content, content.textContent.replace(/^\//, ''));
        return;
      }
      if (event.key === 'Enter') {
        event.preventDefault();
        applySlash(slash.index);
        return;
      }
      if (event.key === 'Escape') {
        event.preventDefault();
        closeSlash();
        return;
      }
    }

    if (mod && !event.altKey) {
      const key = event.key.toLowerCase();
      if (key === 'b') { event.preventDefault(); execInline('bold'); return; }
      if (key === 'i') { event.preventDefault(); execInline('italic'); return; }
      if (key === 'u') { event.preventDefault(); execInline('underline'); return; }
      if (event.shiftKey && key === 's') { event.preventDefault(); execInline('strikeThrough'); return; }
      if (key === 'e') { event.preventDefault(); wrapInline('code'); return; }
      if (event.shiftKey && key === 'h') { event.preventDefault(); wrapInline('mark'); return; }
    }

    if (event.key === 'Enter' && !event.shiftKey) {
      if (b.type === 'code') {
        event.preventDefault();
        insertTextAtCaret('\n');
        return;
      }
      event.preventDefault();
      if (b.type === 'callout' && !content.textContent.trim()) {
        store.updateBlock(pageId, b.id, { type: 'paragraph' });
        replaceBlock(b.id);
        focusBlock(b.id);
        return;
      }
      if (b.type === 'paragraph' && /^-{3,}$/.test(content.textContent.trim())) {
        const next = store.newBlock('paragraph');
        store.insertBlock(pageId, b.id, next);
        store.updateBlock(pageId, b.id, { type: 'divider', text: '' });
        const fresh = replaceBlock(b.id);
        fresh?.after(renderBlock(next));
        focusBlock(next.id);
        ctx.onStructure?.();
        return;
      }
      if (['bulleted', 'numbered', 'todo', 'toggle'].includes(b.type) && !content.textContent.trim()) {
        if ((b.indent || 0) > 0) {
          store.updateBlock(pageId, b.id, { indent: b.indent - 1 });
          const fresh = replaceBlock(b.id);
          focusBlock(b.id);
          return;
        }
        store.updateBlock(pageId, b.id, { type: 'paragraph' });
        replaceBlock(b.id);
        focusBlock(b.id);
        return;
      }
      splitBlock(el, content, b);
      return;
    }

    if (event.key === 'Backspace' && caretAtStart(content)) {
      const index = page.blocks.indexOf(b);
      if ((b.indent || 0) > 0) {
        event.preventDefault();
        store.updateBlock(pageId, b.id, { indent: b.indent - 1 });
        replaceBlock(b.id);
        focusBlock(b.id, 'start');
        return;
      }
      if (index <= 0) {
        if (b.type !== 'paragraph') {
          event.preventDefault();
          store.updateBlock(pageId, b.id, { type: 'paragraph' });
          replaceBlock(b.id);
          focusBlock(b.id, 'start');
        }
        return;
      }
      const prev = page.blocks[index - 1];
      const prevEl = blockEl(prev.id);
      event.preventDefault();
      if (INLINE_TYPES.includes(prev.type) || ['bulleted', 'numbered', 'todo', 'toggle', 'callout'].includes(prev.type)) {
        const prevContent = contentOf(prevEl);
        const merged = (prev.text || '') + content.innerHTML;
        store.updateBlock(pageId, prev.id, { text: merged });
        if (prevContent) prevContent.innerHTML = sanitizeHtml(merged);
        store.removeBlock(pageId, b.id);
        el.remove();
        focusBlock(prev.id, 'end');
        ctx.onStructure?.();
      } else {
        store.removeBlock(pageId, b.id);
        el.remove();
        const next = page.blocks[index];
        if (next) focusBlock(next.id, 'start');
        else insertTailBlock(prev.id);
      }
      syncNumbers();
      syncCollapse();
      updateWordCount();
      return;
    }

    if (event.key === 'Tab') {
      event.preventDefault();
      const ind = b.indent || 0;
      if (event.shiftKey) {
        if (ind > 0) {
          store.updateBlock(pageId, b.id, { indent: ind - 1 });
          replaceBlock(b.id);
          focusBlock(b.id);
        }
      } else if (b.type === 'code') {
        insertTextAtCaret('  ');
      } else if (ind < 4) {
        store.updateBlock(pageId, b.id, { indent: ind + 1 });
        replaceBlock(b.id);
        focusBlock(b.id);
      }
      syncNumbers();
      syncCollapse();
      return;
    }

    if (event.key === 'ArrowUp' && !event.shiftKey && caretAtStart(content)) {
      const index = page.blocks.indexOf(b);
      for (let i = index - 1; i >= 0; i -= 1) {
        if (contentOf(blockEl(page.blocks[i].id))) {
          event.preventDefault();
          focusBlock(page.blocks[i].id, 'end');
          break;
        }
      }
      return;
    }

    if (event.key === 'ArrowDown' && !event.shiftKey && caretAtEnd(content)) {
      const index = page.blocks.indexOf(b);
      for (let i = index + 1; i < page.blocks.length; i += 1) {
        if (contentOf(blockEl(page.blocks[i].id))) {
          event.preventDefault();
          focusBlock(page.blocks[i].id, 'start');
          break;
        }
      }
    }
  }

  function splitBlock(el, content, b) {
    const sel = window.getSelection();
    let afterHTML = '';
    if (sel.rangeCount) {
      const range = sel.getRangeAt(0);
      const tail = range.cloneRange();
      tail.selectNodeContents(content);
      tail.setStart(range.endContainer, range.endOffset);
      const frag = tail.extractContents();
      const tmp = document.createElement('div');
      tmp.append(frag);
      afterHTML = tmp.innerHTML;
    }
    store.updateBlock(pageId, b.id, { text: content.innerHTML });
    const keepType = ['bulleted', 'numbered', 'todo', 'toggle'].includes(b.type);
    const next = store.newBlock(keepType ? b.type : 'paragraph', {
      indent: keepType ? (b.indent || 0) : 0,
      text: afterHTML,
    });
    if (next.type === 'toggle') next.collapsed = true;
    store.insertBlock(pageId, b.id, next);
    const fresh = renderBlock(next);
    el.after(fresh);
    syncNumbers();
    syncCollapse();
    focusBlock(next.id, 'start');
    updateWordCount();
    ctx.onStructure?.();
  }

  function insertTailBlock(afterId) {
    const fresh = store.newBlock('paragraph');
    store.insertBlock(pageId, afterId, fresh);
    root.append(renderBlock(fresh));
    focusBlock(fresh.id);
  }

  /* ---------------- ورودی ---------------- */

  function onInput(event) {
    const mathInput = event.target.closest?.('.math-input');
    if (mathInput) {
      const mathBlock = blockFrom(mathInput);
      const mb = getBlock(mathBlock?.dataset.id);
      if (mb) {
        store.updateBlock(pageId, mb.id, { text: mathInput.value });
        renderMathPreview(mb.id);
        updateWordCount();
      }
      return;
    }
    const tcell = event.target.closest?.('[data-t-cell]');
    if (tcell) {
      const cellBlock = blockFrom(tcell);
      const tb = getBlock(cellBlock?.dataset.id);
      if (tb) {
        const [r, c] = String(tcell.dataset.tCell).split('-').map(Number);
        const table = tableData(tb);
        if (table.rows[r]) table.rows[r][c] = tcell.textContent;
        store.updateBlock(pageId, tb.id, { table });
        updateWordCount();
      }
      return;
    }
    const content = event.target.closest?.('.block__content');
    if (!content) return;
    const el = blockFrom(content);
    const b = getBlock(el?.dataset.id);
    if (!b) return;
    persist(content);

    if (b.type !== 'code') {
      const text = content.textContent || '';
      if (text.startsWith('/') && !text.includes('\n')) {
        openSlash(content, text.slice(1));
      } else if (slash) {
        closeSlash();
      }
      maybeMarkdown(el, b, content);
    }
  }

  function onPaste(event) {
    const content = event.target.closest?.('.block__content');
    if (!content) return;
    const text = event.clipboardData?.getData('text/plain');
    if (!text) return;
    event.preventDefault();
    const el = blockFrom(content);
    const b = getBlock(el.dataset.id);
    if (b.type === 'code') {
      insertTextAtCaret(text);
      return;
    }
    const lines = text.split(/\r?\n/).filter((line, i, arr) => line.trim() || i === 0 || i < arr.length - 1);
    insertTextAtCaret(lines[0] || '');
    let anchorId = b.id;
    for (let i = 1; i < lines.length; i += 1) {
      const block = store.newBlock('paragraph', { text: escapeHtml(lines[i]) });
      store.insertBlock(pageId, anchorId, block);
      blockEl(anchorId)?.after(renderBlock(block));
      anchorId = block.id;
    }
    if (lines.length > 1) {
      const last = getBlock(anchorId);
      if (last) focusBlock(last.id, 'end');
      ctx.onStructure?.();
    }
    persist(content);
  }

  function onFocusIn(event) {
    activeContent = event.target.closest?.('.block__content') || null;
    root.classList.add('is-focused');
  }

  function onFocusOut(event) {
    if (!root.contains(event.relatedTarget)) root.classList.remove('is-focused');
  }

  /* ---------------- قالب‌بندی داخل متن ---------------- */

  function execInline(cmd, value = null) {
    document.execCommand('styleWithCSS', false, false);
    document.execCommand(cmd, false, value);
    if (activeContent) persist(activeContent);
  }

  function wrapInline(tag) {
    const sel = window.getSelection();
    if (!sel.rangeCount || sel.isCollapsed) return;
    const range = sel.getRangeAt(0);
    const wrapper = document.createElement(tag);
    try {
      range.surroundContents(wrapper);
    } catch {
      wrapper.append(range.extractContents());
      range.insertNode(wrapper);
    }
    sel.removeAllRanges();
    const next = document.createRange();
    next.selectNodeContents(wrapper);
    sel.addRange(next);
    if (activeContent) persist(activeContent);
  }

  const bar = document.createElement('div');
  bar.className = 'inline-bar';
  bar.hidden = true;
  bar.innerHTML = `
    <button type="button" data-cmd="bold" aria-label="توپر"><b>B</b></button>
    <button type="button" data-cmd="italic" aria-label="کج"><i>I</i></button>
    <button type="button" data-cmd="underline" aria-label="زیرخط"><u>U</u></button>
    <button type="button" data-cmd="strikeThrough" aria-label="خط‌خورده"><s>S</s></button>
    <span class="sep"></span>
    <button type="button" data-cmd="code" aria-label="کد">${icon('code', 14)}</button>
    <button type="button" data-cmd="mark" aria-label="برجسته">${icon('divider', 13)}</button>
    <button type="button" data-cmd="link" aria-label="پیوند">${icon('link', 14)}</button>
    <span class="sep"></span>
    <button type="button" data-cmd="clear" aria-label="حذف قالب">${icon('x', 13)}</button>`;
  document.body.append(bar);

  bar.addEventListener('pointerdown', (event) => event.preventDefault());
  bar.addEventListener('click', async (event) => {
    const btn = event.target.closest('[data-cmd]');
    if (!btn) return;
    const cmd = btn.dataset.cmd;
    if (cmd === 'link') {
      restoreSelection();
      const url = await promptDialog({
        title: 'افزودن پیوند',
        label: 'نشانی پیوند را وارد کن. برای پیوند به یک صفحه از # استفاده کن.',
        placeholder: 'https://…',
        value: savedRange ? savedRange.toString() : '',
      });
      restoreSelection();
      if (url) execInline('createLink', url);
      hideBar();
      return;
    }
    restoreSelection();
    if (cmd === 'code' || cmd === 'mark') wrapInline(cmd);
    else if (cmd === 'clear') {
      document.execCommand('removeFormat');
      if (activeContent) persist(activeContent);
    } else execInline(cmd);
    hideBar();
  });

  function saveSelection() {
    const sel = window.getSelection();
    if (sel.rangeCount) {
      const range = sel.getRangeAt(0);
      if (root.contains(range.startContainer)) savedRange = range.cloneRange();
    }
  }

  function restoreSelection() {
    if (!savedRange) return;
    const sel = window.getSelection();
    sel.removeAllRanges();
    sel.addRange(savedRange);
  }

  function showBar(rect) {
    bar.hidden = false;
    const bw = bar.offsetWidth;
    const bh = bar.offsetHeight;
    let left = rect.left + rect.width / 2 - bw / 2;
    let top = rect.top - bh - 8;
    if (top < 8) top = rect.bottom + 8;
    bar.style.left = `${Math.round(clamp(left, 8, window.innerWidth - bw - 8))}px`;
    bar.style.top = `${Math.round(top)}px`;
  }

  function hideBar() { bar.hidden = true; }

  const onSelectionChange = () => {
    const sel = window.getSelection();
    if (!sel.rangeCount || sel.isCollapsed) { hideBar(); return; }
    if (!root.contains(sel.anchorNode)) { hideBar(); return; }
    const range = sel.getRangeAt(0);
    const rect = range.getBoundingClientRect();
    if (!rect || (!rect.width && !rect.height)) return;
    saveSelection();
    const content = blockFrom(sel.anchorNode)?.querySelector('.block__content');
    if (content) activeContent = content;
    showBar(rect);
  };

  const onDocKeyDown = (event) => {
    if (event.key === 'Escape') {
      hideBar();
      closeSlash();
    }
  };

  /* ---------------- کلیک‌ها ---------------- */

  function onRootClick(event) {
    const target = event.target;
    const blockNode = target.closest('.block');
    const b = blockNode ? getBlock(blockNode.dataset.id) : null;

    if (target.closest('.editor__tail')) {
      const last = page.blocks[page.blocks.length - 1];
      if (last && last.type === 'paragraph' && !(last.text || '').trim()) focusBlock(last.id);
      else insertTailBlock(last?.id || null);
      return;
    }

    if (target.closest('[data-math-preview]')) {
      blockFrom(target)?.querySelector('.math-input')?.focus();
      return;
    }

    const mathBtn = target.closest('[data-math-insert]');
    if (mathBtn) {
      const mblock = blockFrom(mathBtn);
      const mb = getBlock(mblock?.dataset.id);
      const input = mblock?.querySelector('.math-input');
      if (mb && input) {
        insertIntoTextarea(input, mathBtn.dataset.mathInsert);
        store.updateBlock(pageId, mb.id, { text: input.value });
        renderMathPreview(mb.id);
      }
      return;
    }

    if (target.closest('[data-math-toggle]')) {
      const mb = getBlock(blockFrom(target)?.dataset.id);
      if (mb) {
        store.updateBlock(pageId, mb.id, { display: !mb.display });
        const fresh = replaceBlock(mb.id);
        renderMathPreview(mb.id);
        fresh?.querySelector('.math-input')?.focus();
      }
      return;
    }

    const tableBtn = target.closest('[data-table-add-row],[data-table-add-col],[data-table-del-row],[data-table-del-col]');
    if (tableBtn) {
      const tb = getBlock(blockFrom(tableBtn)?.dataset.id);
      if (tb) {
        const table = tableData(tb);
        const cols = table.rows[0]?.length || 1;
        if (tableBtn.hasAttribute('data-table-add-row')) table.rows.push(new Array(cols).fill(''));
        else if (tableBtn.hasAttribute('data-table-add-col')) table.rows.forEach((row) => row.push(''));
        else if (tableBtn.hasAttribute('data-table-del-row') && table.rows.length > 2) table.rows.pop();
        else if (tableBtn.hasAttribute('data-table-del-col') && cols > 1) table.rows.forEach((row) => row.pop());
        store.updateBlock(pageId, tb.id, { table });
        replaceBlock(tb.id);
        ctx.onStructure?.();
      }
      return;
    }

    if (target.closest('[data-check]') && b) {
      store.updateBlock(pageId, b.id, { checked: !b.checked });
      blockNode.classList.toggle('is-checked', !!b.checked);
      blockNode.querySelector('.todo-box')?.classList.toggle('is-checked', !!b.checked);
      return;
    }

    if (target.closest('[data-toggle]') && b) {
      store.updateBlock(pageId, b.id, { collapsed: !b.collapsed });
      blockNode.querySelector('[data-toggle]')?.classList.toggle('is-open', !b.collapsed);
      syncCollapse();
      ctx.onStructure?.();
      return;
    }

    if (target.closest('[data-plus]') && b) {
      const next = store.newBlock('paragraph', { indent: b.indent || 0 });
      store.insertBlock(pageId, b.id, next);
      blockNode.after(renderBlock(next));
      focusBlock(next.id);
      syncNumbers();
      syncCollapse();
      ctx.onStructure?.();
      return;
    }

    if (target.closest('[data-copy-code]') && b) {
      copyText(b.text || '').then(() => toast('کد کپی شد'));
      return;
    }

    if (target.closest('[data-lang]') && b) {
      menu(target.closest('[data-lang]'), LANGUAGES.map((lang) => ({
        title: lang,
        onSelect: () => {
          store.updateBlock(pageId, b.id, { lang });
          replaceBlock(b.id);
        },
      })));
      return;
    }

    if (target.closest('[data-callout-icon]') && b) {
      openEmojiPicker(target.closest('[data-callout-icon]'), {
        current: b.icon || '💡',
        onPick: (emoji) => {
          store.updateBlock(pageId, b.id, { icon: emoji });
          replaceBlock(b.id);
        },
      });
      return;
    }

    if (target.closest('[data-open-page]')) {
      const id = target.closest('[data-open-page]').dataset.openPage;
      if (id && store.getPage(id)) ctx.navigate?.(id);
      return;
    }

    if (target.closest('[data-img-add]') && b) {
      const input = blockNode.querySelector('[data-img-url]');
      const url = input?.value.trim();
      if (!url) { input?.focus(); return; }
      store.updateBlock(pageId, b.id, { src: url });
      replaceBlock(b.id);
      return;
    }

    if (target.closest('[data-grip]') && b) {
      openBlockPanel(target.closest('[data-grip]'), blockNode, b);
      return;
    }

    if (target.closest('.block__gutter') && !b) return;

    if (blockNode && !target.closest('.block__content') && b) {
      const content = contentOf(blockNode);
      const textual = ['paragraph', 'heading1', 'heading2', 'heading3', 'bulleted', 'numbered', 'todo', 'toggle', 'quote', 'callout', 'code'];
      if (content && textual.includes(b.type)) {
        focusBlock(b.id, 'end');
      }
    }
  }

  function openBlockPanel(anchor, blockNode, b) {
    const panel = document.createElement('div');
    panel.className = 'block-panel';
    panel.innerHTML = `
      <div class="pop__label">تبدیل به</div>
      <div class="block-panel__types">
        ${SLASH_ITEMS.map((t) => `
          <button type="button" class="bp-type ${t.type === b.type ? 'is-on' : ''}" data-type="${t.type}" title="${t.name}">
            ${icon(t.icon, 15)}<span>${t.short}</span>
          </button>`).join('')}
      </div>
      <div class="pop__label">رنگ متن</div>
      <div class="colors">
        ${COLORS.map((c) => `<button type="button" class="color-dot ${(b.color || '') === c.id ? 'is-on' : ''}"
            data-color="${c.id}" style="background:${c.hex}" title="${c.name}"></button>`).join('')}
      </div>
      <div class="menu-sep"></div>
      <button type="button" class="menu-item" data-act="duplicate">${icon('copy', 14)}<span>تکثیر</span></button>
      <button type="button" class="menu-item" data-act="up">${icon('chevronUp', 14)}<span>جابه‌جایی به بالا</span></button>
      <button type="button" class="menu-item" data-act="down">${icon('chevronDown', 14)}<span>جابه‌جایی به پایین</span></button>
      <button type="button" class="menu-item" data-act="delete">${icon('trash', 14)}<span>حذف بلوک</span></button>
      <div class="menu-sep"></div>
      <button type="button" class="menu-item menu-item--danger" data-act="delete-all">${icon('trash', 14)}<span>پاک کردن محتوای بلوک</span></button>`;

    const pop = popover(anchor, panel, { align: 'end', className: 'block-panel-wrap' });

    panel.addEventListener('click', (event) => {
      const typeBtn = event.target.closest('[data-type]');
      if (typeBtn) {
        const type = typeBtn.dataset.type;
        const patch = { type, text: b.text || '' };
        if (type === 'page' && !b.pageId) {
          const child = store.createPage({ parentId: pageId, title: '' });
          patch.pageId = child.id;
        }
        if (type === 'toggle') patch.collapsed = true;
        if (type === 'math') patch.display = b.display !== false;
        if (type === 'table' && !b.table) patch.table = { rows: [['', '', ''], ['', '', ''], ['', '', '']] };
        store.updateBlock(pageId, b.id, patch);
        pop.close();
        const fresh = replaceBlock(b.id);
        if (type === 'math') renderMathPreview(b.id);
        if (type === 'math') fresh?.querySelector('.math-input')?.focus();
        else if (type === 'table') fresh?.querySelector('[data-t-cell]')?.focus();
        else if (!['image', 'page', 'divider'].includes(type)) focusBlock(b.id, 'end');
        ctx.onStructure?.();
        return;
      }
      const colorBtn = event.target.closest('[data-color]');
      if (colorBtn) {
        store.updateBlock(pageId, b.id, { color: colorBtn.dataset.color });
        pop.close();
        replaceBlock(b.id);
        return;
      }
      const act = event.target.closest('[data-act]')?.dataset.act;
      if (!act) return;
      const index = page.blocks.indexOf(b);
      if (act === 'duplicate') {
        const copy = { ...b, id: store.newBlock().id };
        store.insertBlock(pageId, b.id, copy);
        const el = blockEl(b.id);
        el?.after(renderBlock(copy));
      } else if (act === 'up' && index > 0) {
        store.moveBlock(pageId, b.id, page.blocks[index - 1].id, 'before');
        rerenderFrom(page.blocks[index - 1]);
        syncNumbers();
        syncCollapse();
      } else if (act === 'down' && index < page.blocks.length - 1) {
        store.moveBlock(pageId, b.id, page.blocks[index + 1].id, 'after');
        rerenderFrom(page.blocks[index + 1]);
        syncNumbers();
        syncCollapse();
      } else if (act === 'delete') {
        deleteBlock(b.id);
      } else if (act === 'delete-all') {
        store.updateBlock(pageId, b.id, { text: '' });
        replaceBlock(b.id);
        focusBlock(b.id);
      }
      pop.close();
      ctx.onStructure?.();
    });
  }

  function deleteBlock(id) {
    const index = page.blocks.findIndex((x) => x.id === id);
    if (index < 0) return;
    const el = blockEl(id);
    store.removeBlock(pageId, id);
    el?.remove();
    const next = page.blocks[index];
    if (next) focusBlock(next.id, 'start');
    else {
      const prev = page.blocks[index - 1];
      if (prev) insertTailBlock(prev.id);
      else {
        const fresh = store.newBlock('paragraph');
        store.insertBlock(pageId, null, fresh);
        root.append(renderBlock(fresh));
        focusBlock(fresh.id);
      }
    }
    syncNumbers();
    syncCollapse();
  }

  function rerenderFrom() {
    // ساده و مطمئن: کل ویرایشگر را دوباره می‌سازیم و فوکوس را نگه می‌داریم
    const activeId = blockFrom(document.activeElement)?.dataset.id;
    const scrollTop = root.closest('.viewport')?.scrollTop || 0;
    render();
    if (activeId) focusBlock(activeId, 'end');
    const viewport = root.closest('.viewport');
    if (viewport) viewport.scrollTop = scrollTop;
  }

  /* ---------------- تغییر اندازه تصویر و فایل ---------------- */

  async function onRootChange(event) {
    const fileInput = event.target.closest('[data-img-file]');
    if (fileInput) {
      const file = fileInput.files?.[0];
      const blockNode = blockFrom(fileInput);
      const b = getBlock(blockNode?.dataset.id);
      if (!file || !b) return;
      if (file.size > 1.6 * 1024 * 1024) {
        toast('حجم تصویر بیش از ۱٫۵ مگابایت است', 'err');
        return;
      }
      const reader = new FileReader();
      reader.onload = () => {
        store.updateBlock(pageId, b.id, { src: String(reader.result) });
        replaceBlock(b.id);
      };
      reader.readAsDataURL(file);
      return;
    }
    const caption = event.target.closest('.image-caption');
    if (caption) {
      const b = getBlock(blockFrom(caption)?.dataset.id);
      if (b) store.updateBlock(pageId, b.id, { caption: caption.value });
    }
  }

  /* ---------------- کشیدن و رها کردن ---------------- */

  function onGripDown(event) {
    const grip = event.target.closest('[data-grip]');
    if (!grip) return;
    const blockNode = blockFrom(grip);
    if (blockNode) blockNode.draggable = true;
  }

  function onDragStart(event) {
    const blockNode = blockFrom(event.target);
    if (!blockNode || !blockNode.draggable) return;
    dragId = blockNode.dataset.id;
    blockNode.classList.add('block--dragging');
    event.dataTransfer.effectAllowed = 'move';
    try { event.dataTransfer.setData('text/plain', dragId); } catch { /* ignore */ }
  }

  function clearDropHints() {
    root.querySelectorAll('.drop-before, .drop-after').forEach((el) => el.classList.remove('drop-before', 'drop-after'));
  }

  function onDragOver(event) {
    if (!dragId) return;
    event.preventDefault();
    const target = blockFrom(event.target);
    clearDropHints();
    if (!target || target.dataset.id === dragId) return;
    const rect = target.getBoundingClientRect();
    const after = event.clientY > rect.top + rect.height / 2;
    target.classList.add(after ? 'drop-after' : 'drop-before');
  }

  function onDrop(event) {
    if (!dragId) return;
    event.preventDefault();
    const target = blockFrom(event.target);
    if (target && target.dataset.id !== dragId) {
      const rect = target.getBoundingClientRect();
      const after = event.clientY > rect.top + rect.height / 2;
      store.moveBlock(pageId, dragId, target.dataset.id, after ? 'after' : 'before');
      rerenderFrom();
    }
    cleanupDrag();
  }

  function cleanupDrag() {
    root.querySelectorAll('.block--dragging').forEach((el) => el.classList.remove('block--dragging'));
    root.querySelectorAll('[draggable="true"]').forEach((el) => { el.draggable = false; });
    clearDropHints();
    dragId = null;
  }

  /* ---------------- سوار کردن ---------------- */

  render();

  root.addEventListener('keydown', onKeyDown);
  root.addEventListener('input', onInput);
  root.addEventListener('paste', onPaste);
  root.addEventListener('click', onRootClick);
  root.addEventListener('change', onRootChange);
  root.addEventListener('focusin', onFocusIn);
  root.addEventListener('focusout', onFocusOut);
  root.addEventListener('mousedown', onGripDown);
  root.addEventListener('dragstart', onDragStart);
  root.addEventListener('dragover', onDragOver);
  root.addEventListener('drop', onDrop);
  root.addEventListener('dragend', cleanupDrag);
  root.addEventListener('dragleave', (event) => {
    if (!root.contains(event.relatedTarget)) clearDropHints();
  });
  document.addEventListener('selectionchange', onSelectionChange);
  document.addEventListener('keydown', onDocKeyDown);

  return {
    refresh() {
      render();
    },
    destroy() {
      closeSlash();
      hideBar();
      bar.remove();
      document.removeEventListener('selectionchange', onSelectionChange);
      document.removeEventListener('keydown', onDocKeyDown);
      root.remove();
    },
  };
}
