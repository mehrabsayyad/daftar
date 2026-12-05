/* محتوای اولیه — یک فضای کاری نمونه */

import { uid } from './lib/util.js';

let seq = 1;

function makeBlock(type, text = '', extra = {}) {
  return {
    id: uid('b'),
    type,
    text,
    indent: 0,
    color: '',
    checked: false,
    collapsed: false,
    display: false,
    table: null,
    lang: '',
    src: '',
    icon: '',
    ...extra,
  };
}

function makePage({ title, icon = '', cover = null, parentId = null, order = 1, blocks = [] }) {
  const now = Date.now() - (100 - seq) * 3600000;
  seq += 1;
  return {
    id: uid('pg'),
    title,
    icon,
    cover,
    parentId,
    order,
    blocks,
    createdAt: now,
    updatedAt: now,
    trashed: false,
  };
}

export function buildSeed() {
  const pages = {};
  const add = (page) => { pages[page.id] = page; return page; };

  /* ---------- نمونهٔ فرمول ریاضی ---------- */

  const mathGuide = add(makePage({
    title: 'نمونهٔ فرمول ریاضی',
    icon: '🧮',
    blocks: [
      makeBlock('paragraph', 'بلوک «فرمول ریاضی» را در هر جای صفحه با تایپ <code>/</code> و انتخابش بساز. فرمول را با دستورهای LaTeX بنویس؛ همان لحظه شکل ریاضی‌اش را می‌بینی.'),
      makeBlock('heading2', 'حرف‌های یونانی'),
      makeBlock('math', '\\phi \\; \\varphi \\; \\pi \\; \\theta \\; \\alpha \\; \\beta \\; \\gamma \\; \\lambda \\; \\mu \\; \\omega \\; \\Delta'),
      makeBlock('heading2', 'کسر و رادیکال'),
      makeBlock('math', '\\frac{a}{b} + \\sqrt{x^2 + y^2}'),
      makeBlock('heading2', 'توان و اندیس'),
      makeBlock('math', 'e^{i\\pi} + 1 = 0 \\qquad a_n = a_1 + (n-1)d'),
      makeBlock('heading2', 'مجموع و انتگرال'),
      makeBlock('math', '\\sum_{i=1}^{n} i = \\frac{n(n+1)}{2} \\qquad \\int_{0}^{\\infty} e^{-x^2}\\,dx = \\frac{\\sqrt{\\pi}}{2}'),
      makeBlock('callout', 'اگر دستوری را نشناختی نگران نباش؛ همان لحظه شکلش را می‌بینی. دکمهٔ «نمایش بزرگ» بالای بلوک، بین حالت درون‌خطی و نمایش بزرگ جابه‌جا می‌کند.', { icon: '💡' }),
      makeBlock('heading2', 'جدول'),
      makeBlock('paragraph', 'بلوک «جدول» هم از همان منوی <code>/</code> ساخته می‌شود؛ خانه‌ها را مستقیم تایپ کن و با نوار پایین جدول ردیف و ستون اضافه کن.'),
      makeBlock('table', '', { table: { rows: [['نام', 'مقدار', 'توضیح'], ['', '', ''], ['', '', '']] } }),
    ],
  }));

  /* ---------- یادداشت‌ها ---------- */

  const notes = add(makePage({
    title: 'یادداشت‌ها',
    icon: '✎',
    order: 3,
    blocks: [
      makeBlock('paragraph', 'اینجا جای نوشتن‌های روزانه است. هر چیزی که نباید فراموش شود.'),
      makeBlock('heading2', 'این هفته'),
      makeBlock('todo', 'جمع‌بندی جلسهٔ دوشنبه', { checked: true }),
      makeBlock('todo', 'بررسی بازخورد کاربران'),
      makeBlock('todo', 'نوشتن نسخهٔ اول پیشنهاد پروژه'),
      makeBlock('divider'),
      makeBlock('quote', 'کمتر بنویس، دقیق‌تر بنویس.'),
      makeBlock('heading2', 'ایدهٔ خام'),
      makeBlock('paragraph', 'یک صفحهٔ «خط زمان» بسازیم که رویدادها را روی یک محور نشان دهد.'),
    ],
  }));

  add(makePage({
    title: 'ایده‌های نیمه‌شب',
    icon: '🌙',
    parentId: notes.id,
    order: 1,
    blocks: [
      makeBlock('bulleted', 'حالت تمرکز: محو شدن نوار کنار و بلوک‌های غیرفعال'),
      makeBlock('bulleted', 'چاپ یک صفحه با فونت مناسب کتاب'),
      makeBlock('bulleted', 'گزارش هفتگی خودکار از کارهای انجام‌شده'),
    ],
  }));

  /* ---------- صفحهٔ شروع ---------- */

  const welcome = add(makePage({
    title: 'شروع کار',
    icon: '🌿',
    cover: 'linear-gradient(120deg, #ecd0bc 0%, #d0916f 48%, #a9553a 100%)',
    order: 1,
    blocks: [
      makeBlock('callout', 'به <b>دفتر</b> خوش آمدی — یک فضای کاری کامل، بدون اشتراک و بدون محدودیت: بلوک‌های تودرتو، فرمول ریاضی با LaTeX، جدول و تاریخ شمسی.', { icon: '🌿' }),
      makeBlock('heading1', 'از کجا شروع کنم؟'),
      makeBlock('numbered', 'یک صفحهٔ تازه بساز و شروع کن به نوشتن. عنوان را کلیک کن و تایپ کن.'),
      makeBlock('numbered', 'با تایپ <code>/</code> در هر خط، هر بلوکی را اضافه کن — از جمله «فرمول ریاضی» و «جدول».'),
      makeBlock('numbered', 'برای فرمول، داخل بلوک فرمول <code>\\phi</code> یا <code>\\frac{a}{b}</code> را بنویس تا شکل ریاضی‌اش را ببینی.'),
      makeBlock('numbered', 'همه‌چیز خودکار در همین مرورگر ذخیره می‌شود.'),
      makeBlock('divider'),
      makeBlock('heading2', 'چه چیزهایی دارد؟'),
      makeBlock('toggle', 'ویرایشگر بلوکی'),
      makeBlock('bulleted', 'سرتیتر، لیست، چک‌لیست، لیست تاشو، نقل‌قول، کالاوت، کد، تصویر و جداکننده', { indent: 1 }),
      makeBlock('bulleted', 'فرمول ریاضی (LaTeX) و جدول، از منوی <code>/</code>', { indent: 1 }),
      makeBlock('bulleted', 'میان‌برهای مارک‌داون: <code>#</code> برای سرتیتر، <code>-</code> برای لیست، <code>[]</code> برای چک‌لیست', { indent: 1 }),
      makeBlock('bulleted', 'جابه‌جایی بلوک‌ها با کشیدن دستهٔ کنار خط', { indent: 1 }),
      makeBlock('toggle', 'فارسی، درست'),
      makeBlock('bulleted', 'راست‌به‌چپ کامل، فونت وزیرمتن و تاریخ جلالی', { indent: 1 }),
      makeBlock('bulleted', 'جست‌وجویی که «ی» و «ک» عربی را هم می‌فهمد', { indent: 1 }),
      makeBlock('bulleted', 'نوار کنار درختی، موارد دلخواه، سبد و حالت روشن/تاریک', { indent: 1 }),
      makeBlock('quote', 'نوشتن، تفکر است؛ ابزار نباید جلوی آن را بگیرد.'),
      makeBlock('heading2', 'میان‌برها'),
      makeBlock('code', 'Ctrl/⌘ + K    جست‌وجوی سریع\nCtrl/⌘ + \\    نوار کنار\nCtrl/⌘ + N    صفحهٔ تازه\nCtrl/⌘ + B    توپر داخل متن\n/             منوی بلوک‌ها\nEnter         بلوک تازه\nTab           تودرتو کردن بلوک', { lang: 'keys' }),
      makeBlock('heading2', 'صفحه‌های نمونه'),
      makeBlock('page', '', { pageId: mathGuide.id }),
      makeBlock('page', '', { pageId: notes.id }),
    ],
  }));

  mathGuide.parentId = welcome.id;
  mathGuide.order = 1;

  return {
    version: 3,
    pages,
    settings: { theme: 'light', fontSize: 'md', sidebar: 'open' },
    favorites: [mathGuide.id],
    lastPageId: welcome.id,
    createdAt: Date.now(),
    updatedAt: Date.now(),
  };
}
