/* لایه‌های شناور: پاپ‌اور، منو، مودال، توست */

import { clamp, escapeHtml } from '../lib/util.js';
import { icon } from '../lib/icons.js';

const root = () => document.getElementById('overlay-root');
const popStack = [];
const modalStack = [];

/* ---------------- پاپ‌اور ---------------- */

export function popover(anchor, content, options = {}) {
  const {
    align = 'start', className = '', onClose = null, offset = 6, width = null,
  } = options;

  closePopovers();

  const el = document.createElement('div');
  el.className = `pop ${className}`.trim();
  if (typeof content === 'string') el.innerHTML = content;
  else el.append(content);
  if (width) el.style.width = typeof width === 'number' ? `${width}px` : width;
  root().append(el);

  const anchorEl = anchor instanceof Element ? anchor : null;
  let rect = anchorEl
    ? anchorEl.getBoundingClientRect()
    : { left: anchor?.x ?? 0, right: anchor?.x ?? 0, top: anchor?.y ?? 0, bottom: anchor?.y ?? 0, width: 0, height: 0 };

  let closed = false;
  const reposition = () => {
    if (closed) return;
    if (anchorEl && !anchorEl.isConnected) { close(); return; }
    if (anchorEl) rect = anchorEl.getBoundingClientRect();
    const vw = window.innerWidth;
    const vh = window.innerHeight;
    const m = 8;
    const { width: w, height: h } = el.getBoundingClientRect();
    let left = align === 'end' ? rect.right - w : rect.left;
    if (align === 'center') left = rect.left + rect.width / 2 - w / 2;
    left = clamp(left, m, Math.max(m, vw - w - m));
    let top = rect.bottom + offset;
    if (top + h > vh - m) {
      const above = rect.top - h - offset;
      top = above > m ? above : Math.max(m, vh - h - m);
    }
    el.style.left = `${Math.round(left)}px`;
    el.style.top = `${Math.round(top)}px`;
  };
  reposition();

  const onPointerDown = (event) => {
    if (el.contains(event.target)) return;
    if (anchorEl && anchorEl.contains(event.target)) return;
    close();
  };
  const onKey = (event) => {
    if (event.key === 'Escape') { event.stopPropagation(); close(); }
  };
  const onScroll = (event) => {
    if (el.contains(event.target)) return;
    reposition();
  };

  function close() {
    if (closed) return;
    closed = true;
    el.remove();
    document.removeEventListener('pointerdown', onPointerDown, true);
    document.removeEventListener('keydown', onKey, true);
    window.removeEventListener('scroll', onScroll, true);
    window.removeEventListener('resize', reposition);
    const i = popStack.indexOf(handle);
    if (i >= 0) popStack.splice(i, 1);
    onClose?.();
  }

  const handle = { el, close, reposition };
  popStack.push(handle);

  setTimeout(() => {
    document.addEventListener('pointerdown', onPointerDown, true);
    document.addEventListener('keydown', onKey, true);
    window.addEventListener('scroll', onScroll, true);
    window.addEventListener('resize', reposition);
  }, 0);

  return handle;
}

export function closePopovers() {
  [...popStack].forEach((p) => p.close());
}

/* ---------------- منو ---------------- */

export function menu(anchor, items, options = {}) {
  const el = document.createElement('div');
  el.className = 'pop__inner';
  items.forEach((item) => {
    if (!item) return;
    if (item.sep) {
      const sep = document.createElement('div');
      sep.className = 'menu-sep';
      el.append(sep);
      return;
    }
    if (item.label) {
      const label = document.createElement('div');
      label.className = 'pop__label';
      label.textContent = item.label;
      el.append(label);
      return;
    }
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = `menu-item ${item.danger ? 'menu-item--danger' : ''}`.trim();
    btn.innerHTML = `${item.icon ? icon(item.icon, 15) : ''}<span>${escapeHtml(item.title)}</span>${item.hint ? `<span class="menu-item__hint">${escapeHtml(item.hint)}</span>` : ''}`;
    btn.addEventListener('click', (event) => {
      event.preventDefault();
      pop?.close();
      item.onSelect?.(event);
    });
    el.append(btn);
  });
  const pop = popover(anchor, el, { className: options.className || '', align: options.align || 'start' });
  return pop;
}

/* ---------------- مودال ---------------- */

export function openModal(options = {}) {
  const {
    title = '', subtitle = '', body = '', footer = '', wide = false, palette = false,
    onClose = null, onMount = null, closeOnBackdrop = true, className = '',
  } = options;

  const overlay = document.createElement('div');
  overlay.className = 'overlay';
  const modal = document.createElement('div');
  modal.className = `modal ${wide ? 'modal--wide' : ''} ${palette ? 'modal--palette' : ''} ${className}`.trim();
  modal.setAttribute('role', 'dialog');
  modal.setAttribute('aria-modal', 'true');

  const hasHead = title || subtitle;
  if (hasHead) {
    const head = document.createElement('div');
    head.className = 'modal__head';
    head.innerHTML = `<div style="flex:1;min-width:0">
        ${title ? `<div class="modal__title">${escapeHtml(title)}</div>` : ''}
        ${subtitle ? `<div class="modal__sub">${subtitle}</div>` : ''}
      </div>
      <button type="button" class="icon-btn modal__close" aria-label="بستن">${icon('x', 16)}</button>`;
    modal.append(head);
    head.querySelector('.modal__close').addEventListener('click', () => close());
  }

  const bodyEl = document.createElement('div');
  bodyEl.className = 'modal__body';
  if (typeof body === 'string') bodyEl.innerHTML = body;
  else bodyEl.append(body);
  modal.append(bodyEl);

  let footEl = null;
  if (footer) {
    footEl = document.createElement('div');
    footEl.className = 'modal__foot';
    if (typeof footer === 'string') footEl.innerHTML = footer;
    else footEl.append(footer);
    modal.append(footEl);
  }

  overlay.append(modal);
  root().append(overlay);

  let closed = false;
  function close() {
    if (closed) return;
    closed = true;
    overlay.remove();
    document.removeEventListener('keydown', onKey, true);
    const i = modalStack.indexOf(handle);
    if (i >= 0) modalStack.splice(i, 1);
    onClose?.();
  }
  const onKey = (event) => {
    if (event.key === 'Escape' && modalStack[modalStack.length - 1] === handle) {
      event.stopPropagation();
      close();
    }
  };
  const handle = { close, el: modal, body: bodyEl, footer: footEl, overlay };

  overlay.addEventListener('pointerdown', (event) => {
    if (event.target === overlay && closeOnBackdrop) close();
  });
  document.addEventListener('keydown', onKey, true);
  modalStack.push(handle);

  setTimeout(() => {
    const focusable = modal.querySelector('input, textarea, [contenteditable], button.btn--accent');
    focusable?.focus();
  }, 30);
  onMount?.(handle);
  return handle;
}

export function confirmDialog({
  title = 'تأیید', message = '', confirmText = 'تأیید', cancelText = 'انصراف', danger = false,
} = {}) {
  return new Promise((resolve) => {
    let settled = false;
    const done = (value) => { if (!settled) { settled = true; resolve(value); } };
    const footer = document.createElement('div');
    footer.style.cssText = 'display:flex;gap:8px;width:100%;justify-content:flex-start';
    const cancel = document.createElement('button');
    cancel.className = 'btn';
    cancel.textContent = cancelText;
    const ok = document.createElement('button');
    ok.className = `btn ${danger ? 'btn--danger' : 'btn--accent'}`;
    if (danger) ok.style.marginInlineStart = '0';
    ok.textContent = confirmText;
    footer.append(ok, cancel);
    const modal = openModal({
      title, body: `<div class="hint" style="font-size:13px;line-height:1.9">${escapeHtml(message)}</div>`, footer,
      onClose: () => done(false),
    });
    cancel.addEventListener('click', () => { done(false); modal.close(); });
    ok.addEventListener('click', () => { done(true); modal.close(); });
  });
}

export function promptDialog({
  title = '', label = '', value = '', placeholder = '', confirmText = 'ذخیره',
} = {}) {
  return new Promise((resolve) => {
    let settled = false;
    const done = (v) => { if (!settled) { settled = true; resolve(v); } };
    const body = document.createElement('div');
    body.innerHTML = `${label ? `<div class="hint" style="margin-bottom:6px">${escapeHtml(label)}</div>` : ''}
      <input class="input" type="text" value="${escapeHtml(value)}" placeholder="${escapeHtml(placeholder)}">`;
    const footer = document.createElement('div');
    footer.style.cssText = 'display:flex;gap:8px;width:100%';
    const ok = document.createElement('button');
    ok.className = 'btn btn--accent';
    ok.textContent = confirmText;
    const cancel = document.createElement('button');
    cancel.className = 'btn';
    cancel.textContent = 'انصراف';
    footer.append(ok, cancel);
    const modal = openModal({ title, body, footer, onClose: () => done(null) });
    const input = body.querySelector('input');
    const submit = () => { done(input.value.trim()); modal.close(); };
    ok.addEventListener('click', submit);
    cancel.addEventListener('click', () => { done(null); modal.close(); });
    input.addEventListener('keydown', (event) => {
      if (event.key === 'Enter') { event.preventDefault(); submit(); }
    });
  });
}

/* ---------------- توست ---------------- */

export function toast(message, kind = 'ok') {
  const host = document.getElementById('toast-root');
  if (!host) return;
  const el = document.createElement('div');
  el.className = `toast ${kind === 'err' ? 'toast--err' : ''}`.trim();
  el.innerHTML = `${icon(kind === 'err' ? 'x' : 'check', 14)}<span>${escapeHtml(message)}</span>`;
  host.append(el);
  setTimeout(() => {
    el.style.transition = 'opacity .2s, transform .2s';
    el.style.opacity = '0';
    el.style.transform = 'translateY(6px)';
    setTimeout(() => el.remove(), 220);
  }, kind === 'err' ? 3600 : 2200);
}

export function closeAllOverlays() {
  closePopovers();
  [...modalStack].forEach((m) => m.close());
}

export const hasOpenModal = () => modalStack.length > 0;
