/* برنامهٔ اصلی — مسیریابی، پوستهٔ صفحه، جست‌وجو، تنظیمات */

import * as store from './store.js';
import { icon } from './lib/icons.js';
import {
  escapeHtml, relativeTime, toPersianDigits, download, readFileText, debounce, jalaliLong,
} from './lib/util.js';
import { renderSidebar, expandFor } from './ui/sidebar.js';
import { mountDocEditor } from './ui/editor.js';
import {
  openModal, menu, toast, confirmDialog, promptDialog, closeAllOverlays, hasOpenModal, popover,
} from './ui/overlay.js';
import { openEmojiPicker } from './ui/emoji.js';

const app = document.getElementById('app');
const sidebarEl = document.getElementById('sidebar');
const topbarEl = document.getElementById('topbar');
const viewport = document.getElementById('viewport');
const scrim = document.getElementById('scrim');

const COVERS = [
  { name: 'خاک رس', css: 'linear-gradient(120deg, #ecd0bc 0%, #d0916f 48%, #a9553a 100%)' },
  { name: 'سپیده', css: 'linear-gradient(120deg, #f6e6d2 0%, #e2c6a8 50%, #bd9878 100%)' },
  { name: 'زیتون', css: 'linear-gradient(120deg, #e2e5cb 0%, #b7c296 50%, #7f8f5e 100%)' },
  { name: 'نیلی', css: 'linear-gradient(120deg, #d3dcea 0%, #9fb2cc 50%, #647f9f 100%)' },
  { name: 'مهتاب', css: 'linear-gradient(120deg, #e5e2ef 0%, #b9b2d3 50%, #7d739e 100%)' },
  { name: 'کاغذ', css: 'linear-gradient(120deg, #fdf8ee 0%, #f0e7d7 50%, #ddd0bb 100%)' },
  { name: 'شب', css: 'linear-gradient(120deg, #3c3d47 0%, #26262e 55%, #141418 100%)' },
  { name: 'گل', css: 'linear-gradient(120deg, #f3d9dd 0%, #dda9b4 50%, #b0707f 100%)' },
];

let currentPageId = null;
let currentView = null;
let pageMetaEl = null;
let metaWords = 0;
let draggedPageId = null;

/* ============================================================
   راه‌اندازی
   ============================================================ */

function boot() {
  store.initStore();
  applySettings();
  bindGlobal();
  route();
  window.addEventListener('beforeunload', () => store.saveNow());
  store.onChange((type, detail) => {
    if (type === 'settings') applySettings();
    if (type === 'favorites' || type === 'pages') refreshSidebar();
    if (type === 'pages' && detail?.type === 'purge' && currentPageId && !store.getPage(currentPageId)) openHome();
  });
}

function applySettings() {
  const settings = store.getSettings();
  document.documentElement.dataset.theme = settings.theme === 'dark' ? 'dark' : 'light';
  document.documentElement.dataset.fontsize = settings.fontSize || 'md';
  const size = settings.fontSize === 'sm' ? '15px' : settings.fontSize === 'lg' ? '17.5px' : '16px';
  document.documentElement.style.setProperty('--editor-fs', size);
  app.dataset.sidebar = settings.sidebar === 'closed' ? 'closed' : 'open';
  const meta = document.querySelector('meta[name="theme-color"]');
  if (meta) meta.setAttribute('content', settings.theme === 'dark' ? '#171614' : '#faf7f2');
}

/* ============================================================
   مسیریابی
   ============================================================ */

function route() {
  const hash = location.hash.replace(/^#\/?/, '');
  const [kind, id] = hash.split('/');
  if (kind === 'p' && id) {
    const page = store.getPage(id);
    if (page && !store.isTrashed(page)) {
      openPage(id);
      return;
    }
  }
  openHome();
}

function navigate(id) {
  if (!store.getPage(id)) return;
  const target = `#/p/${id}`;
  if (location.hash === target) openPage(id);
  else location.hash = target;
}

function createMathPage() {
  const page = store.createPage({ title: 'فرمول ریاضی', icon: '🧮' });
  if (page.blocks?.[0]) {
    store.updateBlock(page.id, page.blocks[0].id, { type: 'math', display: true, text: '\\phi' });
  }
  navigate(page.id);
}

function openHome() {
  currentPageId = null;
  currentView?.destroy?.();
  currentView = null;
  pageMetaEl = null;
  viewport.innerHTML = '';
  viewport.classList.add('viewport--home');
  viewport.scrollTop = 0;

  const pages = store.listPages().sort((a, b) => b.updatedAt - a.updatedAt);
  const recents = pages.slice(0, 5);
  const hour = new Date().getHours();
  const greet = hour < 5 ? 'شب بخیر' : hour < 12 ? 'صبح بخیر' : hour < 17 ? 'ظهر بخیر' : hour < 20 ? 'عصر بخیر' : 'شب بخیر';

  const home = document.createElement('div');
  home.className = 'home';
  home.innerHTML = `
    <div class="home__greet">${greet} — ${jalaliLong(new Date())}</div>
    <h1 class="home__title">امروز چه می‌نویسی؟</h1>
    <button type="button" class="home__search" data-home-search>
      ${icon('search', 17)}<span>جست‌وجو در صفحه‌ها و فرمان‌ها…</span>
      <span class="kbd" style="margin-inline-start:auto">Ctrl K</span>
    </button>
    <div class="home__grid">
      <div class="card">
        <div class="card__title">اخیر</div>
        <div class="recents">
          ${recents.length ? recents.map((p) => `
            <button type="button" class="recent" data-go="${p.id}">
              <span class="recent__icon emoji">${p.icon || icon('page', 15)}</span>
              <span class="recent__title">${escapeHtml(store.pageTitle(p))}</span>
              <span class="recent__meta">${relativeTime(p.updatedAt)}</span>
            </button>`).join('') : '<div class="hint" style="padding:8px">هنوز صفحه‌ای نیست.</div>'}
        </div>
      </div>
      <div class="card">
        <div class="card__title">سریع بساز</div>
        <div class="quick">
          <button type="button" class="quick__btn" data-new-page>${icon('plus', 15)}<span>صفحهٔ تازه</span></button>
          <button type="button" class="quick__btn" data-new-math>${icon('fx', 15)}<span>فرمول ریاضی</span></button>
          <button type="button" class="quick__btn" data-open-palette>${icon('search', 15)}<span>جست‌وجو</span></button>
          <button type="button" class="quick__btn" data-open-trash>${icon('trash', 15)}<span>سبد</span></button>
        </div>
      </div>
    </div>
    <div class="home__note">
      ${toPersianDigits(pages.length)} صفحه در این فضای کاری —
      همه‌چیز در همین مرورگر ذخیره می‌شود و هیچ اشتراکی لازم نیست.
    </div>`;
  viewport.append(home);

  home.addEventListener('click', (event) => {
    const go = event.target.closest('[data-go]');
    if (go) { navigate(go.dataset.go); return; }
    if (event.target.closest('[data-home-search]') || event.target.closest('[data-open-palette]')) openPalette();
    if (event.target.closest('[data-new-page]')) { const p = store.createPage({ title: '' }); navigate(p.id); }
    if (event.target.closest('[data-new-math]')) createMathPage();
    if (event.target.closest('[data-open-trash]')) openTrash();
  });

  renderTopbar();
  refreshSidebar();
}

/* ============================================================
   صفحه
   ============================================================ */

function openPage(id) {
  const page = store.getPage(id);
  if (!page) { openHome(); return; }
  currentView?.destroy?.();
  currentView = null;
  currentPageId = id;
  metaWords = 0;
  expandFor(id);
  viewport.classList.remove('viewport--home');
  viewport.scrollTop = 0;
  viewport.innerHTML = '';

  const shell = document.createElement('div');
  shell.className = 'page-shell';

  const sheet = document.createElement('div');
  sheet.className = 'sheet';
  if (page.cover) {
    const cover = document.createElement('div');
    cover.className = 'sheet__cover';
    cover.dataset.cover = 'true';
    cover.style.background = page.cover;
    cover.innerHTML = `<div class="cover-actions">
        <button type="button" class="btn btn--sm" data-cover-change>تغییر جلد</button>
        <button type="button" class="btn btn--sm" data-cover-remove>حذف</button>
      </div>`;
    sheet.append(cover);
  }

  const head = document.createElement('div');
  head.className = `sheet__head ${page.cover ? 'has-cover' : ''}`;
  head.innerHTML = `
    <button type="button" class="page-icon emoji ${page.icon ? '' : 'page-icon--empty'}" data-icon title="آیکون صفحه">
      ${page.icon || icon('smile', 18)}
    </button>
    <div class="page-actions">
      <button type="button" class="icon-btn ${store.isFavorite(id) ? 'is-on' : ''}" data-fav title="موارد دلخواه">${icon('star', 15)}</button>
      <button type="button" class="icon-btn" data-page-menu title="گزینه‌ها">${icon('dotsH', 16)}</button>
    </div>
    <textarea class="page-title" rows="1" dir="auto" placeholder="بدون عنوان" spellcheck="false">${escapeHtml(page.title || '')}</textarea>
    <div class="page-meta"></div>`;
  sheet.append(head);

  const body = document.createElement('div');
  body.className = 'sheet__body';
  sheet.append(body);
  shell.append(sheet);
  viewport.append(shell);

  const metaEl = head.querySelector('.page-meta');
  pageMetaEl = metaEl;
  renderMeta();

  const title = head.querySelector('.page-title');
  const grow = () => {
    title.style.height = 'auto';
    title.style.height = `${title.scrollHeight}px`;
  };
  grow();
  const saveTitle = debounce(() => {
    store.updatePage(id, { title: title.value }, { silent: false });
    renderTopbar();
    refreshSidebar();
  }, 260);
  title.addEventListener('input', () => { grow(); saveTitle(); });
  title.addEventListener('keydown', (event) => {
    if (event.key === 'Enter') {
      event.preventDefault();
      title.blur();
      const first = body.querySelector('.block__content');
      if (first) { first.focus(); }
    }
  });
  title.addEventListener('blur', () => { title.value = title.value.trim(); saveTitle(); });

  head.querySelector('[data-icon]').addEventListener('click', (event) => {
    openEmojiPicker(event.currentTarget, {
      current: page.icon || '',
      onPick: (emoji) => {
        store.updatePage(id, { icon: emoji });
        event.currentTarget.innerHTML = emoji;
        event.currentTarget.classList.remove('page-icon--empty');
        refreshSidebar();
      },
      onRemove: () => {
        store.updatePage(id, { icon: '' });
        event.currentTarget.innerHTML = icon('smile', 18);
        event.currentTarget.classList.add('page-icon--empty');
        refreshSidebar();
      },
    });
  });

  head.querySelector('[data-fav]').addEventListener('click', (event) => {
    const on = store.toggleFavorite(id);
    event.currentTarget.classList.toggle('is-on', on);
    event.currentTarget.innerHTML = icon('star', 15);
    refreshSidebar();
    renderTopbar();
  });

  head.querySelector('[data-page-menu]').addEventListener('click', (event) => {
    openPageMenu(event.currentTarget, page);
  });

  sheet.querySelector('[data-cover-change]')?.addEventListener('click', (event) => {
    openCoverPicker(event.currentTarget, page);
  });
  sheet.querySelector('[data-cover-remove]')?.addEventListener('click', () => {
    store.updatePage(id, { cover: null });
    navigate(id);
  });

  const ctx = buildPageCtx(id);
  currentView = mountDocEditor(body, id, ctx);

  renderTopbar();
  refreshSidebar();
}

function buildPageCtx(id) {
  return {
    navigate,
    onMeta: ({ words }) => {
      metaWords = words;
      refreshMetaDebounced();
    },
    onStructure: debounce(() => {
      refreshSidebar();
      renderTopbar();
    }, 400),
  };
}

function renderMeta() {
  if (!pageMetaEl) return;
  const page = store.getPage(currentPageId);
  if (!page) return;
  const bits = [`آخرین ویرایش ${relativeTime(page.updatedAt)}`];
  if (metaWords) bits.push(`${toPersianDigits(metaWords)} کلمه`);
  pageMetaEl.innerHTML = bits.join(' <span class="page-meta__dot"></span> ');
}

const refreshMetaDebounced = debounce(renderMeta, 900);

function openPageMenu(anchor, page) {
  menu(anchor, [
    { title: 'تغییر آیکون', icon: 'smile', onSelect: () => {
      const btn = viewport.querySelector('[data-icon]');
      if (btn) btn.click();
    } },
    { title: page.cover ? 'تغییر جلد' : 'افزودن جلد', icon: 'image', onSelect: () => {
      openCoverPicker(anchor, page);
    } },
    { title: 'افزودن به موارد دلخواه', icon: 'star', onSelect: () => {
      store.toggleFavorite(page.id);
      refreshSidebar();
      renderTopbar();
    } },
    { sep: true },
    { title: 'صفحهٔ تازه درون این صفحه', icon: 'plus', onSelect: () => {
      const child = store.createPage({ parentId: page.id, title: '' });
      navigate(child.id);
    } },
    { title: 'تکثیر', icon: 'copy', onSelect: () => {
      const copy = store.duplicatePage(page.id);
      if (copy) { toast('نسخهٔ تازه ساخته شد'); navigate(copy.id); }
    } },
    { title: 'کپی پیوند', icon: 'link', onSelect: async () => {
      try {
        await navigator.clipboard.writeText(`${location.origin}${location.pathname}#/p/${page.id}`);
        toast('پیوند کپی شد');
      } catch { toast('کپی نشد', 'err'); }
    } },
    { title: 'خروجی مارک‌داون', icon: 'download', onSelect: () => {
      const md = store.exportMarkdown(page.id);
      download(`${store.pageTitle(page)}.md`, md, 'text/markdown;charset=utf-8');
    } },
    { sep: true },
    { title: 'انتقال به سبد', icon: 'trash', danger: true, onSelect: async () => {
      const ok = await confirmDialog({
        title: 'انتقال به سبد',
        message: `«${store.pageTitle(page)}» و زیرصفحه‌هایش به سبد می‌روند.`,
        confirmText: 'انتقال',
        danger: true,
      });
      if (!ok) return;
      store.trashPage(page.id);
      openHome();
      toast('به سبد منتقل شد');
    } },
  ], { align: 'end' });
}

function openCoverPicker(anchor, page) {
  const el = document.createElement('div');
  el.style.width = '268px';
  el.innerHTML = `
    <div class="pop__label">جلد صفحه</div>
    <div style="display:grid;grid-template-columns:1fr 1fr;gap:6px;padding:4px">
      ${COVERS.map((cover, i) => `<button type="button" class="cover-swatch" data-cover="${i}"
          style="height:44px;border-radius:8px;border:1px solid var(--line);background:${cover.css}"
          title="${cover.name}"></button>`).join('')}
    </div>
    <div class="menu-sep"></div>
    <button type="button" class="menu-item" data-cover-none>${icon('x', 14)}<span>حذف جلد</span></button>`;
  const pop = popover(anchor, el, { align: 'end', width: 268 });
  el.addEventListener('click', (event) => {
    const swatch = event.target.closest('[data-cover]');
    if (swatch) {
      store.updatePage(page.id, { cover: COVERS[Number(swatch.dataset.cover)].css });
      pop.close();
      navigate(page.id);
      return;
    }
    if (event.target.closest('[data-cover-none]')) {
      store.updatePage(page.id, { cover: null });
      pop.close();
      navigate(page.id);
    }
  });
}

/* ============================================================
   نوار بالا
   ============================================================ */

function renderTopbar() {
  const page = currentPageId ? store.getPage(currentPageId) : null;
  const crumbs = page
    ? store.getPath(page.id).map((p, i, arr) => `
        ${i < arr.length - 1
          ? `<button type="button" class="crumb" data-crumb="${p.id}">${p.icon ? `<span class="emoji">${escapeHtml(p.icon)}</span>` : ''}<span>${escapeHtml(store.pageTitle(p))}</span></button><span class="crumb-sep">${icon('chevronLeft', 12)}</span>`
          : `<span class="crumb crumb--current">${p.icon ? `<span class="emoji">${escapeHtml(p.icon)}</span>` : ''}<span>${escapeHtml(store.pageTitle(p))}</span></span>`}`).join('')
    : '<span class="crumb crumb--current"><span>خانه</span></span>';

  topbarEl.innerHTML = `
    <button type="button" class="icon-btn sidebar-toggle-mobile" data-toggle-sidebar aria-label="نوار کنار">${icon('panel', 17)}</button>
    <div class="crumbs">${crumbs}</div>
    <div class="topbar__actions">
      ${page ? `<button type="button" class="icon-btn ${store.isFavorite(page.id) ? 'is-on' : ''}" data-top-fav aria-label="دلخواه">${icon('star', 15)}</button>` : ''}
      <button type="button" class="icon-btn" data-top-search aria-label="جست‌وجو">${icon('search', 16)}</button>
      <button type="button" class="icon-btn" data-top-theme aria-label="تم">${icon(store.getSettings().theme === 'dark' ? 'sun' : 'moon', 16)}</button>
      <button type="button" class="icon-btn" data-top-menu aria-label="منو">${icon('dotsH', 17)}</button>
    </div>`;
}

function onTopbarClick(event) {
  if (event.target.closest('[data-toggle-sidebar]')) { toggleSidebar(); return; }
  if (event.target.closest('[data-top-search]')) { openPalette(); return; }
  if (event.target.closest('[data-top-theme]')) { toggleTheme(); return; }
  const crumb = event.target.closest('[data-crumb]');
  if (crumb) { navigate(crumb.dataset.crumb); return; }
  if (event.target.closest('[data-top-fav]')) {
    if (!currentPageId) return;
    const on = store.toggleFavorite(currentPageId);
    event.target.closest('[data-top-fav]').classList.toggle('is-on', on);
    viewport.querySelector('.page-actions [data-fav]')?.classList.toggle('is-on', on);
    refreshSidebar();
    return;
  }
  if (event.target.closest('[data-top-menu]')) {
    menu(event.target.closest('[data-top-menu]'), [
      { title: 'تنظیمات', icon: 'gear', onSelect: () => openSettings() },
      { title: 'خروجی و ورودی', icon: 'download', onSelect: () => openSettings('data') },
      { title: 'صفحهٔ تازه', icon: 'plus', hint: 'Ctrl N', onSelect: () => {
        const page = store.createPage({ title: '' });
        navigate(page.id);
      } },
      { sep: true },
      { title: store.getSettings().theme === 'dark' ? 'حالت روشن' : 'حالت تاریک', icon: store.getSettings().theme === 'dark' ? 'sun' : 'moon', onSelect: toggleTheme },
      { title: 'جست‌وجو', icon: 'search', hint: 'Ctrl K', onSelect: openPalette },
    ], { align: 'end' });
  }
}

/* ============================================================
   نوار کنار
   ============================================================ */

const sidebarCtx = {
  get pageId() { return currentPageId; },
  navigate,
  newMathPage: createMathPage,
  openHome,
  openPalette,
  openSettings,
  openTrash,
  toggleTheme,
  toggleSidebar,
  refreshSidebar,
  refreshAll: () => { refreshSidebar(); renderTopbar(); },
  closeMobile,
};

function refreshSidebar() {
  renderSidebar(sidebarEl, sidebarCtx);
}

function toggleSidebar() {
  if (window.innerWidth <= 900) {
    const open = app.dataset.mobileOpen === 'true';
    app.dataset.mobileOpen = open ? 'false' : 'true';
    scrim.hidden = open;
    return;
  }
  const isOpen = app.dataset.sidebar !== 'closed';
  app.dataset.sidebar = isOpen ? 'closed' : 'open';
  store.setSetting('sidebar', isOpen ? 'closed' : 'open');
}

function closeMobile() {
  app.dataset.mobileOpen = 'false';
  scrim.hidden = true;
}

function toggleTheme() {
  const theme = store.getSettings().theme === 'dark' ? 'light' : 'dark';
  store.setSetting('theme', theme);
  renderTopbar();
  refreshSidebar();
}

/* ============================================================
   پالت فرمان
   ============================================================ */

function openPalette() {
  const wrap = document.createElement('div');
  wrap.innerHTML = `
    <div class="palette__search">
      ${icon('search', 17)}
      <input type="text" placeholder="جست‌وجو یا فرمان…" autocomplete="off" spellcheck="false">
      <span class="kbd">Esc</span>
    </div>
    <div class="palette__list"></div>
    <div class="palette__foot">
      <span>${icon('chevronUp', 11)}${icon('chevronDown', 11)} جابه‌جایی</span>
      <span><span class="kbd">Enter</span> انتخاب</span>
      <span style="margin-inline-start:auto">دفتر — همهٔ امکانات آزاد</span>
    </div>`;
  const modal = openModal({ body: wrap, palette: true, className: 'palette' });
  const input = wrap.querySelector('input');
  const list = wrap.querySelector('.palette__list');
  let active = 0;
  let items = [];

  const commands = [
    { icon: 'plus', title: 'صفحهٔ تازه', run: () => { const p = store.createPage({ title: '' }); navigate(p.id); } },
    { icon: 'fx', title: 'صفحهٔ فرمول ریاضی', run: createMathPage },
    { icon: 'home', title: 'خانه', run: openHome },
    { icon: 'gear', title: 'تنظیمات', run: () => openSettings() },
    { icon: 'trash', title: 'سبد', run: openTrash },
    { icon: 'moon', title: 'تغییر روشنایی', run: toggleTheme },
    { icon: 'download', title: 'خروجی و ورودی', run: () => openSettings('data') },
  ];

  const build = () => {
    const q = input.value.trim();
    const pages = q ? store.searchPages(q) : store.listPages().sort((a, b) => b.updatedAt - a.updatedAt).slice(0, 6);
    const cmds = commands.filter((c) => !q || c.title.includes(q) || c.title.toLowerCase().includes(q.toLowerCase()));
    items = [
      ...pages.map((p) => ({
        icon: p.icon || 'page',
        title: store.pageTitle(p),
        sub: relativeTime(p.updatedAt),
        run: () => navigate(p.id),
      })),
      ...cmds.map((c) => ({ icon: c.icon, title: c.title, sub: 'فرمان', run: c.run })),
    ];
    if (!items.length) {
      list.innerHTML = '<div class="empty-state">چیزی پیدا نشد</div>';
      return;
    }
    active = Math.min(active, items.length - 1);
    list.innerHTML = `
      <div class="palette__group">${q ? 'نتیجه‌ها' : 'اخیر و فرمان‌ها'}</div>
      ${items.map((item, i) => `
        <button type="button" class="pal-item ${i === active ? 'is-active' : ''}" data-i="${i}">
          <span class="pal-item__icon emoji">${item.icon.length <= 2 ? item.icon : icon(item.icon, 15)}</span>
          <span style="flex:1;overflow:hidden;text-overflow:ellipsis;white-space:nowrap">${escapeHtml(item.title)}</span>
          <span class="pal-item__sub">${escapeHtml(item.sub || '')}</span>
        </button>`).join('')}`;
  };

  build();
  input.addEventListener('input', () => { active = 0; build(); });
  input.addEventListener('keydown', (event) => {
    if (!items.length) return;
    if (event.key === 'ArrowDown') { event.preventDefault(); active = (active + 1) % items.length; build(); scrollActive(); }
    if (event.key === 'ArrowUp') { event.preventDefault(); active = (active - 1 + items.length) % items.length; build(); scrollActive(); }
    if (event.key === 'Enter') {
      event.preventDefault();
      const item = items[active];
      if (item) { modal.close(); setTimeout(() => item.run(), 30); }
    }
  });
  list.addEventListener('click', (event) => {
    const btn = event.target.closest('[data-i]');
    if (!btn) return;
    const item = items[Number(btn.dataset.i)];
    if (item) { modal.close(); setTimeout(() => item.run(), 30); }
  });
  const scrollActive = () => {
    list.querySelector('.pal-item.is-active')?.scrollIntoView({ block: 'nearest' });
  };
}

/* ============================================================
   تنظیمات
   ============================================================ */

function openSettings(tab = 'general') {
  const body = document.createElement('div');
  body.className = 'settings';
  const paint = () => {
    const settings = store.getSettings();
    body.innerHTML = `
      <div class="settings__group">
        <div class="settings__label">ظاهر</div>
        <div class="seg" data-seg="theme">
          <button type="button" data-theme="light" class="${settings.theme !== 'dark' ? 'is-on' : ''}">${icon('sun', 14)} روشن</button>
          <button type="button" data-theme="dark" class="${settings.theme === 'dark' ? 'is-on' : ''}">${icon('moon', 14)} تاریک</button>
        </div>
      </div>
      <div class="settings__group">
        <div class="settings__label">اندازهٔ متن</div>
        <div class="seg" data-seg="font">
          <button type="button" data-font="sm" class="${settings.fontSize === 'sm' ? 'is-on' : ''}">کوچک</button>
          <button type="button" data-font="md" class="${settings.fontSize !== 'sm' && settings.fontSize !== 'lg' ? 'is-on' : ''}">متوسط</button>
          <button type="button" data-font="lg" class="${settings.fontSize === 'lg' ? 'is-on' : ''}">بزرگ</button>
        </div>
      </div>
      <div class="settings__group">
        <div class="settings__label">داده‌ها</div>
        <div class="settings__row">
          <button type="button" class="btn" data-export>${icon('download', 14)} خروجی کامل (JSON)</button>
          <label class="btn" style="cursor:pointer">${icon('upload', 14)} ورود از پرونده
            <input type="file" accept="application/json,.json" hidden data-import>
          </label>
        </div>
        <div class="hint">همه‌چیز در همین مرورگر ذخیره می‌شود. پیش از پاک کردن مرورگر، یک نسخهٔ پشتیبان بگیر.</div>
      </div>
      <div class="settings__group">
        <div class="settings__label">خطر</div>
        <button type="button" class="btn btn--danger" data-reset>${icon('trash', 14)} پاک کردن فضای کاری و ساخت نمونهٔ تازه</button>
      </div>
      <div class="settings__group">
        <div class="settings__label">دربارهٔ دفتر</div>
        <div class="hint" style="line-height:2">
          دفتر یک فضای کاری نوشتاری است: بلوک‌های تودرتو، فرمول ریاضی با LaTeX، جدول، تاریخ شمسی
          و پشتیبانی کامل از راست‌به‌چپ. همهٔ امکانات آزاد و بدون اشتراک است.
          <br>نسخهٔ ۱٫۱ — ${toPersianDigits(store.listPages().length)} صفحه در این دستگاه.
        </div>
      </div>`;

    body.querySelectorAll('[data-theme]').forEach((btn) => {
      btn.addEventListener('click', () => {
        store.setSetting('theme', btn.dataset.theme);
        paint();
        renderTopbar();
        refreshSidebar();
      });
    });
    body.querySelectorAll('[data-font]').forEach((btn) => {
      btn.addEventListener('click', () => {
        store.setSetting('fontSize', btn.dataset.font);
        paint();
      });
    });
    body.querySelector('[data-export]')?.addEventListener('click', () => {
      download(`daftar-backup-${new Date().toISOString().slice(0, 10)}.json`, store.exportJSON(), 'application/json');
      toast('نسخهٔ پشتیبان ساخته شد');
    });
    body.querySelector('[data-import]')?.addEventListener('change', async (event) => {
      const file = event.target.files?.[0];
      if (!file) return;
      try {
        const text = await readFileText(file);
        store.importJSON(text);
        toast('فضای کاری بازگردانی شد');
        setTimeout(() => location.reload(), 500);
      } catch (err) {
        toast('پروندهٔ معتبر نبود', 'err');
      }
    });
    body.querySelector('[data-reset]')?.addEventListener('click', async () => {
      const ok = await confirmDialog({
        title: 'پاک کردن فضای کاری',
        message: 'همهٔ صفحه‌ها پاک و نمونهٔ اولیه ساخته می‌شود. این کار برگشت‌پذیر نیست.',
        confirmText: 'پاک کن',
        danger: true,
      });
      if (ok) {
        store.resetStore();
        toast('فضای کاری تازه ساخته شد');
        setTimeout(() => { openHome(); }, 100);
      }
    });
  };
  paint();
  const footer = document.createElement('div');
  footer.style.cssText = 'display:flex;gap:8px;width:100%';
  footer.innerHTML = `<button type="button" class="btn" data-close>بستن</button><span style="flex:1"></span>
    <span class="hint">${tab === 'data' ? 'ورودی و خروجی' : 'تنظیمات'}</span>`;
  const modal = openModal({ title: 'تنظیمات', body, footer });
  footer.querySelector('[data-close]').addEventListener('click', () => modal.close());
}

/* ============================================================
   سبد
   ============================================================ */

function openTrash() {
  const body = document.createElement('div');
  const paint = () => {
    const trashed = store.listPages({ includeTrashed: true })
      .filter((p) => p.trashed && (!p.parentId || !store.getPage(p.parentId)?.trashed))
      .sort((a, b) => (b.trashedAt || 0) - (a.trashedAt || 0));
    if (!trashed.length) {
      body.innerHTML = `<div class="empty-state">
        <div class="empty-state__icon">${icon('trash', 18)}</div>
        <div>سبد خالی است.</div>
      </div>`;
      return;
    }
    body.innerHTML = `<div class="trash-list">
      ${trashed.map((p) => `<div class="trash-row" data-id="${p.id}">
        <span class="emoji" style="font-size:16px">${p.icon || '📄'}</span>
        <div class="trash-row__main">
          <div class="trash-row__title">${escapeHtml(store.pageTitle(p))}</div>
          <div class="trash-row__meta">${p.trashedAt ? relativeTime(p.trashedAt) : ''}</div>
        </div>
        <button type="button" class="btn btn--sm" data-restore>بازگردانی</button>
        <button type="button" class="icon-btn" data-purge>${icon('x', 14)}</button>
      </div>`).join('')}
    </div>`;
  };
  paint();

  const footer = document.createElement('div');
  footer.style.cssText = 'display:flex;gap:8px;width:100%';
  footer.innerHTML = `<span style="flex:1"></span><button type="button" class="btn btn--danger" data-empty>${icon('trash', 14)} خالی کردن سبد</button>`;
  const modal = openModal({
    title: 'سبد',
    subtitle: 'صفحه‌های حذف‌شده تا وقتی سبد را خالی نکنی اینجا می‌مانند.',
    body,
    footer,
  });

  body.addEventListener('click', async (event) => {
    const row = event.target.closest('[data-id]');
    if (!row) return;
    if (event.target.closest('[data-restore]')) {
      store.restorePage(row.dataset.id);
      paint();
      refreshSidebar();
      toast('بازگردانده شد');
      return;
    }
    if (event.target.closest('[data-purge]')) {
      const ok = await confirmDialog({ title: 'حذف همیشگی', message: 'این صفحه برای همیشه حذف شود؟', confirmText: 'حذف', danger: true });
      if (ok) {
        store.purgePage(row.dataset.id);
        paint();
        refreshSidebar();
      }
    }
  });

  footer.querySelector('[data-empty]').addEventListener('click', async () => {
    const ok = await confirmDialog({
      title: 'خالی کردن سبد',
      message: 'همهٔ صفحه‌های سبد برای همیشه حذف می‌شوند.',
      confirmText: 'خالی کن',
      danger: true,
    });
    if (!ok) return;
    store.listPages({ includeTrashed: true }).filter((p) => p.trashed).forEach((p) => store.purgePage(p.id));
    paint();
    refreshSidebar();
    modal.close();
    toast('سبد خالی شد');
  });
}

/* ============================================================
   میان‌برهای کلیدی و رویدادهای عمومی
   ============================================================ */

function bindGlobal() {
  topbarEl.addEventListener('click', onTopbarClick);
  scrim.addEventListener('click', closeMobile);
  viewport.addEventListener('scroll', () => {
    topbarEl.classList.toggle('is-scrolled', viewport.scrollTop > 4);
  }, { passive: true });

  document.addEventListener('keydown', (event) => {
    const mod = event.metaKey || event.ctrlKey;
    const tag = document.activeElement?.tagName;
    const typing = tag === 'INPUT' || tag === 'TEXTAREA' || document.activeElement?.isContentEditable;

    if (mod && event.key.toLowerCase() === 'k') {
      event.preventDefault();
      if (!hasOpenModal()) openPalette();
      return;
    }
    if (mod && !event.shiftKey && event.key.toLowerCase() === 'n') {
      event.preventDefault();
      const page = store.createPage({ title: '' });
      navigate(page.id);
      return;
    }
    if (mod && event.key === '\\') {
      event.preventDefault();
      toggleSidebar();
      return;
    }
    if (mod && event.shiftKey && event.key.toLowerCase() === 'l') {
      event.preventDefault();
      toggleTheme();
      return;
    }
    if (event.key === 'Escape') {
      closeMobile();
      if (!hasOpenModal() && !typing) closeAllOverlays();
    }
  });

  let searchTimer = null;
  window.addEventListener('hashchange', () => {
    closeAllOverlays();
    route();
  });
}

if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', boot, { once: true });
} else {
  boot();
}
