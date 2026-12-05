/* نوار کنار — درخت صفحه‌ها، موارد دلخواه، دسترسی‌های سریع */

import { icon } from '../lib/icons.js';
import { escapeHtml } from '../lib/util.js';
import * as store from '../store.js';
import { menu, promptDialog, confirmDialog, toast } from './overlay.js';

const expanded = new Set();
let currentCtx = null;
let currentPageId = null;

export function expandFor(pageId) {
  store.getPath(pageId).forEach((p) => expanded.add(p.id));
  currentPageId = pageId;
}

function pageIcon(page) {
  if (page.icon) return `<span class="emoji">${escapeHtml(page.icon)}</span>`;
  return icon('page', 14);
}

function hasChildren(id) {
  return store.getChildren(id).length > 0;
}

function isOpen(page) {
  return expanded.has(page.id) || (currentPageId && store.getPath(currentPageId).some((p) => p.id === page.id));
}

function pageItem(page) {
  const kids = store.getChildren(page.id);
  const open = kids.length && isOpen(page);
  const active = page.id === currentPageId;
  const title = store.pageTitle(page);
  return `
    <div class="tree-item" data-id="${page.id}">
      <div class="tree-row ${active ? 'is-active' : ''}" data-id="${page.id}">
        <button type="button" class="tree-caret ${kids.length ? (open ? 'is-open' : '') : 'is-placeholder'}"
          data-action="toggle" aria-label="باز و بسته کردن">${icon('chevronRight', 12)}</button>
        <button type="button" class="tree-link" data-action="open">
          <span class="tree-icon">${pageIcon(page)}</span>
          <span class="tree-title ${page.title ? '' : 'is-empty'}">${escapeHtml(title)}</span>
        </button>
        <div class="tree-actions">
          <button type="button" class="icon-btn" data-action="add" aria-label="زیرصفحه">${icon('plus', 13)}</button>
          <button type="button" class="icon-btn" data-action="menu" aria-label="گزینه‌ها">${icon('dotsH', 13)}</button>
        </div>
      </div>
      ${open ? `<div class="tree-children">${kids.map(pageItem).join('')}</div>` : ''}
    </div>`;
}

function tree(parentId = null) {
  const children = store.getChildren(parentId);
  if (!children.length) {
    if (parentId) return '';
    return `<div class="sb-empty">هنوز صفحه‌ای نساخته‌ای. با دکمهٔ <b>+</b> شروع کن.</div>`;
  }
  return children.map(pageItem).join('');
}

function favoritesHTML() {
  const ids = store.getState().favorites.filter((id) => {
    const page = store.getPage(id);
    return page && !store.isTrashed(page);
  });
  if (!ids.length) return '';
  return `
    <div class="sb-section"><span class="sb-section__title">موارد دلخواه</span></div>
    <div class="sb-nav">
      ${ids.map((id) => {
        const page = store.getPage(id);
        return `<button type="button" class="sb-row ${id === currentPageId ? 'is-on' : ''}" data-fav="${id}">
            <span class="tree-icon">${pageIcon(page)}</span>
            <span class="tree-title">${escapeHtml(store.pageTitle(page))}</span>
          </button>`;
      }).join('')}
    </div>`;
}

export function renderSidebar(host, ctx) {
  currentCtx = ctx;
  currentPageId = ctx.pageId || null;
  const theme = store.getSettings().theme;
  const trashedCount = store.listPages({ includeTrashed: true }).filter((p) => p.trashed).length;

  host.innerHTML = `
    <div class="sb-head">
      <button type="button" class="ws-btn" data-action="workspace">
        <span class="ws-logo">د</span>
        <span style="min-width:0;text-align:start">
          <span class="ws-name" style="display:block">دفتر</span>
          <span class="ws-sub" style="display:block">فضای کاری شخصی</span>
        </span>
        ${icon('chevronDown', 13, 'ws-caret')}
      </button>
      <button type="button" class="icon-btn" data-action="collapse" aria-label="بستن نوار کنار">${icon('panel', 16)}</button>
      <button type="button" class="icon-btn" data-action="new-page" aria-label="صفحهٔ تازه">${icon('plus', 17)}</button>
    </div>

    <button type="button" class="sb-search" data-action="palette">
      ${icon('search', 14)}<span>جست‌وجو یا فرمان…</span><span class="kbd">⌘K</span>
    </button>

    <div class="sb-nav">
      <button type="button" class="sb-row" data-action="home">${icon('home', 15)}<span>خانه</span></button>
      <button type="button" class="sb-row" data-action="trash">${icon('trash', 15)}<span>سبد</span>${trashedCount ? `<span class="sb-row__count">${trashedCount}</span>` : ''}</button>
    </div>

    ${favoritesHTML()}

    <div class="sb-section">
      <span class="sb-section__title">فضای کاری</span>
      <button type="button" class="icon-btn" data-action="new-page" aria-label="صفحهٔ تازه">${icon('plus', 14)}</button>
    </div>
    <div class="sb-tree">${tree(null)}</div>

    <div class="sb-foot">
      <div class="sb-gauge">
        <div class="sb-gauge__row"><span>همهٔ امکانات</span><span>بدون اشتراک</span></div>
        <div class="sb-gauge__bar"><div class="sb-gauge__fill" style="width:100%"></div></div>
      </div>
      <button type="button" class="sb-row" data-action="theme">
        ${icon(theme === 'dark' ? 'sun' : 'moon', 15)}
        <span>${theme === 'dark' ? 'حالت روشن' : 'حالت تاریک'}</span>
      </button>
      <button type="button" class="sb-row" data-action="settings">${icon('gear', 15)}<span>تنظیمات</span></button>
    </div>`;

  if (!host._wired) {
    host._wired = true;
    host.addEventListener('click', onSidebarClick);
  }
}

function onSidebarClick(event) {
  const ctx = currentCtx;
  if (!ctx) return;
  const favBtn = event.target.closest('[data-fav]');
  if (favBtn) {
    ctx.navigate(favBtn.dataset.fav);
    ctx.closeMobile?.();
    return;
  }
  const actionBtn = event.target.closest('[data-action]');
  if (!actionBtn) return;
  const action = actionBtn.dataset.action;
  const item = actionBtn.closest('.tree-item');
  const pageId = item?.dataset.id;
  const fakeAnchor = actionBtn;

  switch (action) {
    case 'open':
      ctx.navigate(pageId);
      ctx.closeMobile?.();
      break;
    case 'toggle': {
      if (!pageId) return;
      if (expanded.has(pageId)) expanded.delete(pageId);
      else expanded.add(pageId);
      ctx.refreshSidebar?.();
      break;
    }
    case 'add': {
      if (!pageId) return;
      const child = store.createPage({ parentId: pageId, title: '' });
      expanded.add(pageId);
      ctx.navigate(child.id);
      ctx.refreshSidebar?.();
      break;
    }
    case 'menu':
      openPageMenu(fakeAnchor, pageId, ctx);
      break;
    case 'new-page': {
      const page = store.createPage({ parentId: null, title: '' });
      ctx.navigate(page.id);
      ctx.refreshSidebar?.();
      break;
    }
    case 'palette':
      ctx.openPalette?.();
      break;
    case 'home':
      ctx.openHome?.();
      break;
    case 'trash':
      ctx.openTrash?.();
      break;
    case 'settings':
      ctx.openSettings?.();
      break;
    case 'theme':
      ctx.toggleTheme?.();
      break;
    case 'collapse':
      ctx.toggleSidebar?.();
      break;
    case 'workspace':
      openWorkspaceMenu(fakeAnchor, ctx);
      break;
    default:
      break;
  }
}

function openPageMenu(anchor, pageId, ctx) {
  const page = store.getPage(pageId);
  if (!page) return;
  const fav = store.isFavorite(pageId);
  menu(anchor, [
    { title: 'باز کردن', icon: 'arrowUpRight', onSelect: () => { ctx.navigate(pageId); ctx.closeMobile?.(); } },
    { title: 'زیرصفحهٔ تازه', icon: 'plus', onSelect: () => {
      const child = store.createPage({ parentId: pageId, title: '' });
      expanded.add(pageId);
      ctx.navigate(child.id);
      ctx.refreshSidebar?.();
    } },
    { sep: true },
    { title: 'تغییر نام', icon: 'text', onSelect: async () => {
      const name = await promptDialog({ title: 'تغییر نام صفحه', value: page.title || '', placeholder: 'عنوان صفحه' });
      if (name !== null) {
        store.updatePage(pageId, { title: name });
        ctx.refreshAll?.();
      }
    } },
    { title: fav ? 'حذف از موارد دلخواه' : 'افزودن به موارد دلخواه', icon: 'star', onSelect: () => {
      store.toggleFavorite(pageId);
      ctx.refreshAll?.();
    } },
    { title: 'تکثیر', icon: 'copy', onSelect: () => {
      const copy = store.duplicatePage(pageId);
      if (copy) {
        toast('یک نسخه ساخته شد');
        ctx.refreshSidebar?.();
      }
    } },
    { sep: true },
    { title: 'انتقال به سبد', icon: 'trash', danger: true, onSelect: async () => {
      const ok = await confirmDialog({
        title: 'انتقال به سبد',
        message: `«${store.pageTitle(page)}» و همهٔ زیرصفحه‌هایش به سبد می‌روند. می‌توانی بعداً برگردانی.`,
        confirmText: 'انتقال به سبد',
        danger: true,
      });
      if (!ok) return;
      store.trashPage(pageId);
      toast('به سبد منتقل شد');
      if (ctx.pageId === pageId) ctx.openHome?.();
      ctx.refreshAll?.();
    } },
  ], { align: 'end' });
}

function openWorkspaceMenu(anchor, ctx) {
  menu(anchor, [
    { label: 'فضای کاری' },
    { title: 'صفحهٔ تازه', icon: 'plus', onSelect: () => {
      const page = store.createPage({ parentId: null, title: '' });
      ctx.navigate(page.id);
      ctx.refreshSidebar?.();
    } },
    { title: 'صفحهٔ فرمول ریاضی', icon: 'fx', onSelect: () => ctx.newMathPage?.() },
    { sep: true },
    { title: 'جست‌وجو', icon: 'search', hint: '⌘K', onSelect: () => ctx.openPalette?.() },
    { title: 'تنظیمات', icon: 'gear', onSelect: () => ctx.openSettings?.() },
    { title: 'خروجی و ورودی', icon: 'download', onSelect: () => ctx.openSettings?.('data') },
    { sep: true },
    { title: 'تعداد صفحه‌ها', icon: 'page', hint: String(store.listPages().length), onSelect: () => {} },
  ], { align: 'start' });
}
