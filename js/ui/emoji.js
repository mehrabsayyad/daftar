/* انتخاب ایموجی — سبک و سریع */

import { popover } from './overlay.js';

const EMOJIS = [
  '📄', '📝', '📌', '📎', '🗂', '📁', '📂', '🗒', '📋', '📊', '📈', '📉',
  '🧮', '🧾', '🧠', '💡', '🔖', '🔍', '🔗', '⚙️', '🛠', '🧩', '🎯', '🚀',
  '⚡️', '🌱', '🌿', '🍀', '🌵', '🌳', '🌙', '☀️', '⭐️', '✨', '🔥', '💧',
  '🎨', '🎬', '🎧', '🎵', '📚', '📖', '✍️', '🖋', '💬', '🗣', '❤️', '😀',
  '😊', '🙂', '🤔', '🧐', '🙌', '👏', '👍', '👀', '🧭', '🗺', '⏳', '⏰',
  '📅', '📆', '🏠', '🏢', '💼', '🧪', '🔬', '🧱', '🪴', '🍃', '☕️', '🍵',
  '🥇', '🏁', '🎉', '🎁', '📦', '💎', '🔒', '🔑', '🧵', '🪶', '🎓', '🏆',
];

export function openEmojiPicker(anchor, { onPick, onRemove = null, current = '' } = {}) {
  const el = document.createElement('div');
  el.className = 'emoji-pop';
  el.innerHTML = `
    <div class="emoji-grid">
      ${EMOJIS.map((e) => `<button type="button" class="emoji-btn ${e === current ? 'is-on' : ''}" data-emoji="${e}">${e}</button>`).join('')}
    </div>
    ${onRemove ? '<div class="menu-sep"></div><button type="button" class="menu-item" data-remove>حذف آیکون</button>' : ''}`;

  const pop = popover(anchor, el, { className: 'emoji-pop-wrap', align: 'start', width: 288 });
  el.addEventListener('click', (event) => {
    const btn = event.target.closest('[data-emoji]');
    if (btn) {
      onPick?.(btn.dataset.emoji);
      pop.close();
      return;
    }
    if (event.target.closest('[data-remove]')) {
      onRemove?.();
      pop.close();
    }
  });
}

export { EMOJIS };
