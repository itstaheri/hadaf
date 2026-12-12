'use strict';
/* Hadaf — personal goal & learning tracker (vanilla JS, no dependencies) */

// ---------------------------------------------------------------- utilities
const $ = (s, el = document) => el.querySelector(s);
const $$ = (s, el = document) => [...el.querySelectorAll(s)];
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const fa = n => Number(n || 0).toLocaleString('fa-IR');
const pad = n => String(n).padStart(2, '0');
const iso = d => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const todayISO = () => iso(new Date());
const parseISO = s => { const [y, m, d] = String(s).slice(0, 10).split('-').map(Number); return new Date(y, m - 1, d); };
const addDaysISO = (s, n) => { const d = parseISO(s); d.setDate(d.getDate() + n); return iso(d); };
const jFmt = new Intl.DateTimeFormat('fa-IR-u-ca-persian-nu-arabext', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });
// Jalali date, composed from parts so the word order is always "weekday day month year"
function jd(s, kind) {
  if (!s) return '';
  try {
    const d = parseISO(s); if (isNaN(d)) return s;
    const p = Object.fromEntries(jFmt.formatToParts(d).map(x => [x.type, x.value]));
    const dm = `${p.day} ${p.month}`;
    if (kind === 'full') return `${p.weekday} ${dm} ${p.year}`;
    if (kind === 'week') return `${p.weekday} ${dm}`;
    return dm;
  } catch { return s; }
}
const daysFrom = s => Math.round((parseISO(s) - parseISO(todayISO())) / 86400000);
function rel(s) {
  if (!s) return '—';
  const d = daysFrom(s);
  if (d === 0) return 'امروز';
  if (d === 1) return 'فردا';
  if (d === -1) return 'دیروز';
  return d > 0 ? `${fa(d)} روز دیگر` : `${fa(-d)} روز پیش`;
}
function fmtMin(m) {
  m = Math.round(Number(m) || 0);
  if (m < 60) return `${fa(m)} دقیقه`;
  const h = Math.floor(m / 60), r = m % 60;
  return r ? `${fa(h)} ساعت و ${fa(r)} دقیقه` : `${fa(h)} ساعت`;
}
const pct = (a, b) => b > 0 ? Math.max(0, Math.min(100, Math.round(a * 100 / b))) : 0;
const progressBar = (p, lg) => `<div class="progress ${lg ? 'lg' : ''}"><div style="width:${p}%"></div></div>`;
const isURL = s => /^https?:\/\//i.test(String(s || ''));

const PWA = window.HADAF_MODE === 'pwa';
async function api(method, path, body) {
  if (PWA) return LocalApi.call(method, path, body);
  const opt = { method, headers: {} };
  if (method !== 'GET') opt.headers['X-Hadaf'] = '1';
  if (body !== undefined) { opt.headers['Content-Type'] = 'application/json'; opt.body = JSON.stringify(body); }
  let res;
  try { res = await fetch(path, opt); } catch { throw new Error('ارتباط با برنامه قطع شد؛ اگر برنامه بسته شده، Hadaf را دوباره باز کنید.'); }
  const txt = await res.text();
  let data = null;
  try { data = txt ? JSON.parse(txt) : null; } catch { data = txt; }
  if (!res.ok) throw new Error((data && data.error) || `خطا (${res.status})`);
  return data;
}
const GET = p => api('GET', p);
const POST = (p, b) => api('POST', p, b ?? {});
const PUT = (p, b) => api('PUT', p, b);
const DEL = p => api('DELETE', p);

function toast(msg, err) {
  const t = document.createElement('div');
  t.className = 'toast' + (err ? ' err' : '');
  t.textContent = msg;
  $('#toasts').appendChild(t);
  setTimeout(() => t.remove(), err ? 6000 : 3200);
}

// ---------------------------------------------------------------- icons
const ICONS = {
  home: '<path d="M3 10.5 12 3l9 7.5"/><path d="M5 9.5V21h14V9.5"/><path d="M10 21v-6h4v6"/>',
  target: '<circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="5"/><circle cx="12" cy="12" r="1.2"/>',
  code: '<path d="m8 6-6 6 6 6"/><path d="m16 6 6 6-6 6"/>',
  book: '<path d="M4 19.5V5a2 2 0 0 1 2-2h14v15H6.5A2.5 2.5 0 0 0 4 20.5 2.5 2.5 0 0 0 6.5 23H20v-5"/>',
  play: '<rect x="2" y="4" width="20" height="16" rx="3"/><path d="m10 9 5 3-5 3z"/>',
  lang: '<path d="M4 5h8M8 3v2M5.5 5c.5 3.5 3 6.5 6.5 8M10.5 5c-.8 4-3.5 7-7 8.5"/><path d="m13 21 4-9 4 9M14.4 18h5.2"/>',
  cards: '<rect x="3" y="6" width="14" height="14" rx="2"/><path d="M7 3h12a2 2 0 0 1 2 2v12"/>',
  chart: '<path d="M4 20V10M10 20V4M16 20v-7M22 20H2"/>',
  gear: '<circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1z"/>',
  plus: '<path d="M12 5v14M5 12h14"/>',
  edit: '<path d="M12 20h9"/><path d="M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4z"/>',
  trash: '<path d="M3 6h18M8 6V4h8v2M19 6l-1 14H6L5 6"/>',
  link: '<path d="M15 3h6v6M10 14 21 3M18 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h6"/>',
  clock: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>',
  stop: '<rect x="6" y="6" width="12" height="12" rx="2"/>',
  check: '<path d="M20 6 9 17l-5-5"/>',
  back: '<path d="m9 18 6-6-6-6"/>',
  grid: '<rect x="3.5" y="3.5" width="7" height="7" rx="2"/><rect x="13.5" y="3.5" width="7" height="7" rx="2"/><rect x="3.5" y="13.5" width="7" height="7" rx="2"/><rect x="13.5" y="13.5" width="7" height="7" rx="2"/>',
  cloud: '<path d="M17.5 19H7a5 5 0 1 1 1.1-9.9A6 6 0 0 1 19.5 11 4 4 0 0 1 17.5 19z"/>',
  sync: '<path d="M21 12a9 9 0 0 1-15.5 6.2L3 16"/><path d="M3 21v-5h5"/><path d="M3 12a9 9 0 0 1 15.5-6.2L21 8"/><path d="M21 3v5h-5"/>',
};
const icon = n => `<svg class="ic" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">${ICONS[n] || ''}</svg>`;

// ---------------------------------------------------------------- labels
const KIND = { algorithm: 'الگوریتم', book: 'کتاب', course: 'دوره و ویدیو', language: 'زبان', task: 'پروژه و کار', other: 'سایر' };
const DIFF = { Easy: ['آسان', 'b-easy'], Medium: ['متوسط', 'b-medium'], Hard: ['سخت', 'b-hard'] };
const RATING = {
  again: ['نتونستم', 'r-again', 'b-danger'], hard: ['سخت بود', 'r-hard', 'b-warn'],
  good: ['حل کردم', 'r-good', 'b-ok'], easy: ['خیلی راحت', 'r-easy', 'b-info'],
};
const ACTION = { resolve: ['حل مجدد از صفر', 'b-warn'], review: ['فقط مرور', 'b-info'], none: ['مسلط شدم', 'b-ok'] };
const BOOK_STATUS = { reading: ['در حال خواندن', 'b-accent'], want: ['می‌خواهم بخوانم', 'b-muted'], paused: ['متوقف', 'b-warn'], done: ['تمام شد', 'b-ok'] };
const COURSE_KIND = { course: 'دوره', video: 'ویدیو', playlist: 'پلی‌لیست', podcast: 'پادکست', article: 'مقاله' };
const COURSE_STATUS = { active: ['در حال دیدن', 'b-accent'], planned: ['برنامه‌ریزی', 'b-muted'], paused: ['متوقف', 'b-warn'], done: ['تمام شد', 'b-ok'] };
const PRIORITY = { 1: ['فوری', 'b-danger'], 2: ['معمولی', 'b-muted'], 3: ['کم', 'b-muted'] };
const badge = (pair) => pair ? `<span class="badge ${pair[1]}">${esc(pair[0])}</span>` : '';
const opts = obj => Object.entries(obj).map(([k, v]) => [k, Array.isArray(v) ? v[0] : v]);

// SM-2 style preview (mirrors srs.go)
function schedule(ease, interval, rating, firstGood) {
  ease = ease > 0 ? ease : 250; interval = interval || 0;
  if (rating === 'again') { ease -= 20; interval = 1; }
  else if (rating === 'hard') { ease -= 15; interval = interval <= 0 ? 1 : Math.max(1, Math.round(interval * 1.2)); }
  else if (rating === 'easy') { ease += 15; interval = interval <= 0 ? firstGood * 2 : Math.round(interval * ease / 100 * 1.3); }
  else { interval = interval <= 0 ? firstGood : Math.round(interval * ease / 100); }
  return Math.min(365, Math.max(1, interval));
}

// ---------------------------------------------------------------- modal forms
let modalResolve = null;
const modal = $('#modal');
modal.addEventListener('close', () => { if (modalResolve) { const r = modalResolve; modalResolve = null; r(null); } });

function fieldHTML(f, v) {
  const name = esc(f.name);
  const req = f.required ? 'required' : '';
  const ph = f.placeholder ? `placeholder="${esc(f.placeholder)}"` : '';
  const val = v ?? f.default ?? '';
  let input;
  switch (f.type) {
    case 'textarea': input = `<textarea name="${name}" ${req} ${ph} dir="auto">${esc(val)}</textarea>`; break;
    case 'code': input = `<textarea class="code" name="${name}" ${ph} spellcheck="false">${esc(val)}</textarea>`; break;
    case 'select': input = `<select name="${name}" ${req}>${f.options.map(([k, l]) => `<option value="${esc(k)}" ${String(k) === String(val) ? 'selected' : ''}>${esc(l)}</option>`).join('')}</select>`; break;
    case 'checkbox': return `<label class="field row ${f.full ? 'full' : ''}" style="gap:8px"><input type="checkbox" name="${name}" ${Number(val) ? 'checked' : ''}><span style="margin:0;color:var(--text)">${esc(f.label)}</span></label>`;
    case 'rating': {
      const p = f.preview || {};
      input = `<div class="ratings" data-rating="${name}">${Object.entries(RATING).map(([k, r]) =>
        `<button type="button" class="${r[1]} ${k === val ? 'on' : ''}" data-r="${k}">${r[0]}${p[k] ? `<small>${esc(p[k])}</small>` : ''}</button>`).join('')}</div>
        <input type="hidden" name="${name}" value="${esc(val)}">`;
      break;
    }
    case 'color': input = `<input type="color" name="${name}" value="${esc(val || '#0f766e')}" style="height:40px;padding:4px">`; break;
    case 'number': input = `<input type="number" name="${name}" value="${esc(val)}" ${req} ${ph} min="${f.min ?? 0}" step="1" class="ltr">`; break;
    case 'date': input = `<input type="date" name="${name}" value="${esc(val)}" ${req}>`; break;
    case 'url': input = `<input type="url" name="${name}" value="${esc(val)}" ${ph} class="ltr">`; break;
    default: input = `<input type="text" name="${name}" value="${esc(val)}" ${req} ${ph} dir="auto" ${f.autofocus ? 'autofocus' : ''}>`;
  }
  const wide = f.full || ['textarea', 'code', 'rating'].includes(f.type);
  return `<label class="field ${wide ? 'full' : ''}"><span>${esc(f.label)}</span>${input}<div class="hint" data-hint="${name}">${esc(f.hint || '')}</div></label>`;
}

function formModal({ title, fields, values = {}, submit = 'ذخیره', intro = '' }) {
  const form = $('#modal-form');
  form.innerHTML = `<h2>${esc(title)}</h2>${intro}<div class="form-grid">${fields.map(f => fieldHTML(f, values[f.name])).join('')}</div>
    <div class="modal-actions"><button type="submit" class="primary">${esc(submit)}</button><button type="button" data-cancel>انصراف</button></div>`;
  // jalali hint under date inputs
  $$('input[type=date]', form).forEach(inp => {
    const hint = $(`[data-hint="${inp.name}"]`, form);
    const base = hint.textContent;
    const upd = () => { hint.textContent = inp.value ? jd(inp.value, 'full') : base; };
    inp.addEventListener('input', upd); upd();
  });
  $$('.ratings', form).forEach(box => box.addEventListener('click', e => {
    const b = e.target.closest('button[data-r]'); if (!b) return;
    $$('button', box).forEach(x => x.classList.toggle('on', x === b));
    form.elements[box.dataset.rating].value = b.dataset.r;
  }));
  $('[data-cancel]', form).onclick = () => modal.close();
  return new Promise(resolve => {
    modalResolve = resolve;
    form.onsubmit = e => {
      e.preventDefault();
      if (!form.reportValidity()) return;
      for (const f of fields) if (f.type === 'rating' && f.required && !form.elements[f.name].value) { toast('یک گزینه را انتخاب کن', true); return; }
      const out = {};
      for (const f of fields) {
        const el = form.elements[f.name];
        if (!el) continue;
        if (f.type === 'checkbox') out[f.name] = el.checked ? 1 : 0;
        else if (f.type === 'number') out[f.name] = el.value === '' ? (f.nullable ? null : 0) : Number(el.value);
        else out[f.name] = el.value.trim();
      }
      const r = modalResolve; modalResolve = null; modal.close(); r(out);
    };
    modal.showModal();
    const first = $('[autofocus]', form) || $('input:not([type=hidden]),textarea,select', form);
    if (first) first.focus();
  });
}

async function confirmBox(msg, ok = 'حذف') {
  const r = await formModal({ title: msg, fields: [], submit: ok });
  return r !== null;
}

let goalCache = null;
async function goalOptions() {
  if (!goalCache) goalCache = await GET('/api/e/goals');
  return [['', '— بدون هدف —'], ...goalCache.filter(g => g.status === 'active').map(g => [g.id, g.title])];
}
const goalField = async () => ({ name: 'goal_id', label: 'هدف مرتبط', type: 'select', options: await goalOptions() });

// ---------------------------------------------------------------- header / nav
const NAV = [
  ['today', 'امروز', 'home'], ['goals', 'اهداف و کارها', 'target'], null,
  ['algorithms', 'الگوریتم‌ها', 'code', 'problems'], ['books', 'کتاب‌ها', 'book'], ['courses', 'دوره‌ها و ویدیوها', 'play'],
  ['language', 'کلاس زبان', 'lang', 'homework'], ['vocab', 'لغات (فلش‌کارت)', 'cards', 'vocab'], null,
  ['log', 'گزارش فعالیت', 'chart'], ['settings', 'تنظیمات', 'gear'],
];
let counts = {};
function renderNav(active) {
  $('#nav').innerHTML = NAV.map(n => n ? `<a href="#/${n[0]}" class="${active === n[0] ? 'active' : ''}">${icon(n[2])}<span>${n[1]}</span>${n[3] && counts[n[3]] ? `<b class="count">${fa(counts[n[3]])}</b>` : ''}</a>` : '<div class="sep"></div>').join('');
  const tab = (sec, label, ic, cnt) => `<a href="#/${sec}" class="${active === sec ? 'active' : ''}" ${active === sec ? 'aria-current="page"' : ''}>${icon(ic)}<span>${label}</span>${cnt && counts[cnt] ? `<b class="count">${fa(counts[cnt])}</b>` : ''}</a>`;
  const inMore = !['today', 'algorithms', 'vocab'].includes(active);
  $('#tabbar').innerHTML = tab('today', 'امروز', 'home') + tab('algorithms', 'الگوریتم', 'code', 'problems') +
    `<button class="fab" data-act="quick" aria-label="ثبت سریع"><span class="gem">${icon('plus')}</span></button>` +
    tab('vocab', 'لغات', 'cards', 'vocab') +
    `<a href="#" data-act="more" class="${inMore ? 'active' : ''}">${icon('grid')}<span>بیشتر</span>${counts.homework ? `<b class="count">${fa(counts.homework)}</b>` : ''}</a>`;
}
const sheet = $('#sheet');
sheet.addEventListener('click', e => { if (e.target === sheet) sheet.close(); });
function openSheet(html) { $('#sheet-body').innerHTML = html; sheet.showModal(); }
const tile = (attrs, ic, label, on) => `<${attrs.startsWith('href') ? 'a' : 'button'} class="tile ${on ? 'on' : ''}" ${attrs}><span class="ti">${icon(ic)}</span>${label}</${attrs.startsWith('href') ? 'a' : 'button'}>`;

async function refreshCounts() {
  try { counts = await GET('/api/counts'); renderNav(currentSection); } catch { }
}
function header(title, sub = '', actions = '') {
  $('#page-title').textContent = title;
  $('#page-sub').innerHTML = sub;
  $('#page-actions').innerHTML = actions;
  document.title = `${title} · هدف`;
}
const view = html => { $('#view').innerHTML = html; };
const btn = (act, label, ic, cls = '', data = '') => `<button class="${cls}" data-act="${act}" ${data}>${ic ? icon(ic) : ''}${label ? `<span>${label}</span>` : ''}</button>`;
const iconBtn = (act, ic, data = '', title = '') => `<button class="icon" data-act="${act}" ${data} title="${esc(title)}">${icon(ic)}</button>`;
const empty = (msg, emoji = '🌱') => `<div class="empty"><div class="big">${emoji}</div>${msg}</div>`;

// ---------------------------------------------------------------- actions (event delegation)
const ACT = {};
ACT['more'] = () => openSheet(`<h2>همه بخش‌ها</h2><div class="tiles">${NAV.filter(Boolean).map(n => tile(`href="#/${n[0]}"`, n[2], n[1] + (n[3] && counts[n[3]] ? ` <span class="badge b-danger">${fa(counts[n[3]])}</span>` : ''), currentSection === n[0])).join('')}</div>`);
ACT['quick'] = () => openSheet(`<h2>ثبت سریع</h2><div class="tiles">
  ${tile('data-act="task-new"', 'check', 'کار جدید')}${tile('data-act="problem-new"', 'code', 'مسئلهٔ جدید')}${tile('data-act="vocab-new"', 'cards', 'لغت جدید')}
  ${tile('data-act="timer-start"', 'clock', 'تایمر تمرکز')}${tile('data-act="log-add"', 'chart', 'ثبت زمان مطالعه')}${tile('data-act="book-new"', 'book', 'کتاب جدید')}
  ${tile('data-act="goal-new"', 'target', 'هدف جدید')}${tile('href="#/language"', 'lang', 'جلسهٔ کلاس زبان')}</div>`);
document.addEventListener('click', async e => {
  const go = e.target.closest('[data-go]');
  const a = e.target.closest('[data-act]');
  if (sheet.open && e.target.closest('#sheet a, #sheet button')) sheet.close();
  if (a && ACT[a.dataset.act]) {
    e.preventDefault(); e.stopPropagation();
    try { await ACT[a.dataset.act](a.dataset, a); } catch (err) { toast(err.message, true); }
    return;
  }
  if (go && !e.target.closest('a,button,input,select,textarea,label')) location.hash = go.dataset.go;
});
document.addEventListener('change', async e => {
  const a = e.target.closest('[data-change]');
  if (a && ACT[a.dataset.change]) {
    try { await ACT[a.dataset.change](a.dataset, a); } catch (err) { toast(err.message, true); }
  }
});
const rerender = () => route(true);

// ---------------------------------------------------------------- shared flows
async function attemptFlow(p) {
  const prev = {};
  for (const r of Object.keys(RATING)) {
    const d = schedule(Number(p.ease), Number(p.interval_days), r, 3);
    prev[r] = `مرور: ${fa(d)} روز بعد`;
  }
  const v = await formModal({
    title: `ثبت تلاش: ${p.title}`,
    fields: [
      { name: 'rating', label: 'امروز چطور حلش کردی؟', type: 'rating', required: true, preview: prev },
      { name: 'minutes', label: 'زمان (دقیقه)', type: 'number', placeholder: '۲۵' },
      { name: 'date', label: 'تاریخ', type: 'date', default: todayISO() },
      { name: 'next_action', label: 'دفعه بعد', type: 'select', options: [['', 'خودکار (بر اساس ارزیابی)'], ['resolve', 'حل مجدد از صفر'], ['review', 'فقط مرور راه‌حل'], ['none', 'مسلط شدم؛ دیگر یادآوری نکن']] },
      { name: 'next_review', label: 'تاریخ یادآوری دلخواه (اختیاری)', type: 'date', hint: 'خالی = زمان‌بندی هوشمند' },
      { name: 'notes', label: 'یادداشت (کجا گیر کردی؟ چه ایده‌ای کلید بود؟)', type: 'textarea' },
    ],
  });
  if (!v) return null;
  const r = await POST(`/api/problems/${p.id}/attempt`, v);
  toast(r.next_review ? `ثبت شد · یادآوری بعدی: ${rel(r.next_review)} (${jd(r.next_review, 'week')})` : 'ثبت شد · مسلط شدی 🎉');
  refreshCounts();
  return r;
}
ACT['attempt'] = async d => { const p = await GET(`/api/e/problems/${d.id}`); if (await attemptFlow(p)) rerender(); };

async function readingFlow(book, session) {
  const v = await formModal({
    title: session ? 'ویرایش جلسه مطالعه' : `ثبت مطالعه: ${book.title}`,
    values: session || { from_page: Number(book.current_page || 0) + 1, date: todayISO() },
    fields: [
      { name: 'from_page', label: 'از صفحه', type: 'number', required: true },
      { name: 'to_page', label: 'تا صفحه', type: 'number', required: true },
      { name: 'minutes', label: 'زمان (دقیقه)', type: 'number' },
      { name: 'date', label: 'تاریخ', type: 'date' },
      { name: 'summary', label: 'خلاصه و نکات این بخش', type: 'textarea', placeholder: 'مهم‌ترین ایده‌ها، نقل‌قول‌ها، سؤال‌ها…' },
    ],
  });
  if (!v) return false;
  if (v.to_page < v.from_page) { toast('«تا صفحه» باید بزرگ‌تر از «از صفحه» باشد', true); return false; }
  if (session) await PUT(`/api/e/reading/${session.id}`, v);
  else await POST('/api/e/reading', { ...v, book_id: book.id });
  toast('مطالعه ثبت شد');
  return true;
}
ACT['read'] = async d => { const b = await GET(`/api/e/books/${d.id}`); if (await readingFlow(b)) rerender(); };

ACT['unit-done'] = async d => { await PUT(`/api/e/units/${d.id}`, { done: 1 }); toast('آفرین! یک قسمت جلو رفتی'); rerender(); };
ACT['unit-toggle'] = async (d, el) => { await PUT(`/api/e/units/${d.id}`, { done: el.checked ? 1 : 0 }); rerender(); };
ACT['task-toggle'] = async (d, el) => { await PUT(`/api/e/tasks/${d.id}`, { status: el.checked ? 'done' : 'todo' }); refreshCounts(); rerender(); };
ACT['hw-toggle'] = async (d, el) => { await PUT(`/api/e/lessons/${d.id}`, { homework_done: el.checked ? 1 : 0 }); refreshCounts(); rerender(); };

async function taskFlow(task, preset = {}) {
  const v = await formModal({
    title: task ? 'ویرایش کار' : 'کار جدید', values: task || preset,
    fields: [
      { name: 'title', label: 'عنوان', required: true, full: true, autofocus: true },
      await goalField(),
      { name: 'due_date', label: 'مهلت', type: 'date' },
      { name: 'priority', label: 'اولویت', type: 'select', options: opts(PRIORITY), default: 2 },
      { name: 'status', label: 'وضعیت', type: 'select', options: [['todo', 'انجام نشده'], ['doing', 'در حال انجام'], ['done', 'انجام شد']], default: 'todo' },
      { name: 'notes', label: 'یادداشت', type: 'textarea' },
    ],
  });
  if (!v) return false;
  if (task) await PUT(`/api/e/tasks/${task.id}`, v); else await POST('/api/e/tasks', v);
  refreshCounts();
  return true;
}
ACT['task-new'] = async d => { if (await taskFlow(null, d.goal ? { goal_id: d.goal } : {})) rerender(); };
ACT['task-edit'] = async d => { if (await taskFlow(await GET(`/api/e/tasks/${d.id}`))) rerender(); };
ACT['task-del'] = async d => { if (await confirmBox('این کار حذف شود؟')) { await DEL(`/api/e/tasks/${d.id}`); refreshCounts(); rerender(); } };

// ---------------------------------------------------------------- focus timer
let timerState = { running: false }, timerTick = null, timerOffset = 0;
function renderTimer() {
  const box = $('#timer');
  clearInterval(timerTick);
  if (!timerState.running) {
    box.innerHTML = `<button data-act="timer-start">${icon('clock')}<span>تایمر تمرکز</span></button>`;
    return;
  }
  const t = timerState.timer;
  box.innerHTML = `<div class="running"><span class="dot"></span><span class="small">${esc(t.label || KIND[t.kind] || '')}</span><span class="clock" id="clock"></span>
    <button class="sm primary" data-act="timer-stop">${icon('stop')}<span>پایان</span></button></div>`;
  const tick = () => {
    const s = Math.max(0, Math.floor(Date.now() / 1000 + timerOffset - t.started));
    const h = Math.floor(s / 3600), m = Math.floor(s % 3600 / 60), sec = s % 60;
    const el = $('#clock'); if (el) el.textContent = (h ? h + ':' : '') + pad(m) + ':' + pad(sec);
  };
  tick(); timerTick = setInterval(tick, 1000);
}
async function loadTimer() {
  timerState = await GET('/api/timer');
  if (timerState.running) timerOffset = timerState.now - Date.now() / 1000;
  renderTimer();
}
async function startTimer(kind, ref_id, label) {
  timerState = await POST('/api/timer/start', { kind, ref_id: Number(ref_id) || 0, label });
  timerOffset = timerState.now - Date.now() / 1000;
  renderTimer();
  toast('تایمر شروع شد؛ موفق باشی!');
}
ACT['timer-start'] = async d => {
  if (d.kind) return startTimer(d.kind, d.ref, d.label);
  const v = await formModal({
    title: 'شروع تایمر تمرکز',
    fields: [
      { name: 'kind', label: 'روی چه چیزی کار می‌کنی؟', type: 'select', options: opts(KIND) },
      { name: 'label', label: 'عنوان', placeholder: 'مثلاً: Graph BFS / فصل ۳ کتاب', autofocus: true },
    ], submit: 'شروع',
  });
  if (v) startTimer(v.kind, 0, v.label);
};
ACT['timer-stop'] = async () => {
  const s = Math.floor(Date.now() / 1000 + timerOffset - timerState.timer.started);
  const v = await formModal({
    title: `پایان تمرکز · ${fmtMin(Math.round(s / 60))}`,
    fields: [
      { name: 'note', label: 'یادداشت کوتاه (اختیاری)', placeholder: 'چه کار کردی؟' },
      { name: 'save', label: 'این زمان در گزارش فعالیت ثبت شود', type: 'checkbox', default: 1, full: true },
    ], submit: 'پایان',
  });
  if (!v) return;
  const r = await POST('/api/timer/stop', { save: !!v.save, note: v.note });
  timerState = { running: false };
  renderTimer();
  toast(r.saved ? `${fmtMin(r.minutes)} ثبت شد` : 'تایمر متوقف شد');
  if (currentSection === 'log' || currentSection === 'today') rerender();
};
const timerBtn = (kind, ref, label) => btn('timer-start', 'تایمر', 'clock', '', `data-kind="${kind}" data-ref="${ref}" data-label="${esc(label)}"`);

// ---------------------------------------------------------------- heatmap
function heatmap(rows, days = 182) {
  const map = {};
  (rows || []).forEach(r => { map[r.date] = r; });
  const end = parseISO(todayISO());
  const start = parseISO(addDaysISO(todayISO(), -(days - 1)));
  start.setDate(start.getDate() - ((start.getDay() + 1) % 7)); // align to Saturday
  const last = new Date(end);
  last.setDate(last.getDate() + ((5 - last.getDay() + 7) % 7)); // Friday closes the week
  let cells = '';
  for (let d = new Date(start); d <= last; d.setDate(d.getDate() + 1)) {
    const k = iso(d);
    const future = d > end;
    const r = map[k];
    const m = r ? Number(r.minutes) : 0;
    const lvl = !r ? 0 : m >= 120 ? 4 : m >= 60 ? 3 : m >= 30 ? 2 : 1;
    cells += `<i class="${future ? 'future' : 'l' + lvl}" title="${esc(jd(k, 'week'))}${r ? ' — ' + esc(fmtMin(m)) : ''}"></i>`;
  }
  return `<div class="heat-wrap"><div class="heat">${cells}</div></div>
    <div class="legend">کمتر <i style="background:var(--surface-2)"></i><i class="l1" style="background:#a7e3da"></i><i style="background:#5cc4b5"></i><i style="background:#179c8c"></i><i style="background:#0b5e57"></i> بیشتر</div>`;
}
function kindBars(rows) {
  const list = (rows || []).map(r => ({ k: r.kind, m: Number(r.minutes) || 0, n: Number(r.items) || 0 })).sort((a, b) => b.m - a.m);
  if (!list.length) return empty('هنوز فعالیتی ثبت نشده.', '⏳');
  const max = Math.max(1, ...list.map(x => x.m));
  return `<div class="bars">${list.map(x => `<div class="bar-row"><span>${esc(KIND[x.k] || x.k)}</span><div class="bar"><div style="width:${pct(x.m, max)}%"></div></div><span class="muted small">${x.m ? esc(fmtMin(x.m)) : fa(x.n) + ' مورد'}</span></div>`).join('')}</div>`;
}

// ================================================================ PAGES
// ---------------------------------------------------------------- today
async function pageToday() {
  const d = await GET('/api/dashboard');
  counts = { problems: d.due_problems.length, vocab: d.vocab_due, homework: d.homework.length };
  renderNav('today');
  const weekMin = d.week.reduce((s, r) => s + Number(r.minutes || 0), 0);
  const overdue = d.tasks.filter(t => t.due_date && t.due_date < d.today).length;
  header('امروز', '', btn('log-add', 'ثبت زمان', 'plus', 'sm'));

  const probs = d.due_problems.length ? `<div class="list">${d.due_problems.map(p => `
      <div class="item"><div class="main"><div class="title"><a href="#/algorithms/${p.id}">${esc(p.title)}</a></div>
        <div class="meta">${badge(DIFF[p.difficulty])} ${badge(ACTION[p.next_action])} ${daysFrom(p.next_review) < 0 ? `<span class="badge b-danger">${rel(p.next_review)}</span>` : ''} ${esc(p.topics || '')}</div></div>
        ${isURL(p.url) ? `<a class="btn sm" href="${esc(p.url)}" target="_blank" rel="noopener">${icon('link')}</a>` : ''}
        ${btn('attempt', 'ثبت', 'check', 'sm primary', `data-id="${p.id}"`)}</div>`).join('')}</div>`
    : empty('امروز مسئله‌ای برای مرور نداری.' + (d.upcoming_problems.length ? `<div class="small" style="margin-top:6px">بعدی: ${esc(d.upcoming_problems[0].title)} — ${rel(d.upcoming_problems[0].next_review)}</div>` : ''), '🎉');

  const tasks = d.tasks.length ? `<div class="list">${d.tasks.map(t => `
      <div class="item"><input type="checkbox" data-change="task-toggle" data-id="${t.id}">
        <div class="main"><div class="title">${esc(t.title)}</div>
        <div class="meta">${t.due_date ? `<span class="${t.due_date < d.today ? 'badge b-danger' : ''}">${rel(t.due_date)}</span>` : 'بدون مهلت'} ${t.priority == 1 ? badge(PRIORITY[1]) : ''} ${t.goal_title ? `<span class="chip"><span class="goal-dot" style="background:${esc(t.goal_color)}"></span> ${esc(t.goal_title)}</span>` : ''}</div></div></div>`).join('')}</div>`
    : empty('کار فوری یا نزدیک به مهلت نداری.', '✅');

  const hw = d.homework.length ? `<div class="list">${d.homework.map(h => `
      <div class="item"><input type="checkbox" data-change="hw-toggle" data-id="${h.id}">
        <div class="main"><div class="prose">${esc(h.homework)}</div>
        <div class="meta"><a href="#/language/${h.class_id}">${esc(h.class_title)} · جلسه ${fa(h.number)}</a>${h.weak_points ? ` · تمرین بیشتر: ${esc(h.weak_points)}` : ''}</div></div></div>`).join('')}</div>`
    : empty('تکلیف باقی‌مانده‌ای نداری.', '📚');

  const books = d.reading.length ? `<div class="list">${d.reading.map(b => `
      <div class="item"><div class="main"><div class="title"><a href="#/books/${b.id}">${esc(b.title)}</a></div>
        ${progressBar(pct(b.current_page, b.total_pages))}<div class="meta">صفحه ${fa(b.current_page)} از ${fa(b.total_pages)} · ${fa(pct(b.current_page, b.total_pages))}٪</div></div>
        ${btn('read', 'ثبت', 'plus', 'sm', `data-id="${b.id}"`)}</div>`).join('')}</div>`
    : empty('کتابی در حال خواندن نیست. <a href="#/books">یک کتاب اضافه کن</a>', '📖');

  const courses = d.courses.length ? `<div class="list">${d.courses.map(c => `
      <div class="item"><div class="main"><div class="title"><a href="#/courses/${c.id}">${esc(c.title)}</a></div>
        ${progressBar(pct(c.done, c.total))}<div class="meta">${fa(c.done)} از ${fa(c.total)} قسمت${c.next_unit ? ` · بعدی: ${esc(c.next_unit)}` : ''}</div></div>
        ${c.next_unit_id ? btn('unit-done', 'دیدم', 'check', 'sm', `data-id="${c.next_unit_id}"`) : ''}</div>`).join('')}</div>`
    : empty('دوره فعالی نداری. <a href="#/courses">اضافه کن</a>', '🎬');

  const goals = d.goals.length ? `<div class="list">${d.goals.map(g => `
      <div class="item" data-go="#/goals" style="cursor:pointer"><span class="goal-dot" style="background:${esc(g.color)}"></span>
        <div class="main"><div class="title">${esc(g.title)}</div>
        ${g.tasks_total ? progressBar(pct(g.tasks_done, g.tasks_total)) : ''}
        <div class="meta">${g.tasks_total ? `${fa(g.tasks_done)} از ${fa(g.tasks_total)} کار` : 'بدون کار'}${g.problems ? ` · ${fa(g.problems)} مسئله` : ''}${g.books ? ` · ${fa(g.books)} کتاب` : ''}${g.courses ? ` · ${fa(g.courses)} دوره` : ''}</div></div>
        ${g.target_date ? `<span class="countdown ${daysFrom(g.target_date) < 30 ? 'badge b-warn' : 'muted'}">${daysFrom(g.target_date) >= 0 ? fa(daysFrom(g.target_date)) + ' روز مانده' : 'مهلت گذشته'}</span>` : ''}</div>`).join('')}</div>`
    : empty('هنوز هدفی تعریف نکرده‌ای. <a href="#/goals">اولین هدف را بساز</a>', '🎯');

  view(`${todayHero(d, overdue, weekMin)}
    <div class="today-grid">
      <div class="col">
        <div class="card" id="due-card"><h3>${icon('code')} مرور الگوریتم‌ها <span class="grow"></span><a class="small" href="#/algorithms">همه</a></h3>${probs}</div>
        <div class="card"><h3>${icon('check')} کارهای نزدیک <span class="grow"></span>${btn('task-new', '', 'plus', 'icon', 'aria-label="کار جدید"')}</h3>${tasks}</div>
        <div class="card"><h3>${icon('lang')} تکلیف جلسهٔ بعد</h3>${hw}</div>
      </div>
      <div class="col">
        <div class="card"><h3>${icon('book')} در حال مطالعه</h3>${books}</div>
        <div class="card"><h3>${icon('play')} دوره‌ها و ویدیوها</h3>${courses}</div>
        <div class="card"><h3>${icon('target')} اهداف</h3>${goals}</div>
        <div class="card"><h3>${icon('clock')} هفتهٔ اخیر <span class="grow"></span><a class="small" href="#/log">گزارش کامل</a></h3>${kindBars(d.week)}</div>
      </div>
    </div>`);
}

// the Today header: date, what is waiting, streak and the last 12 weeks as tiles
function todayHero(d, overdue, weekMin) {
  let p = {};
  try { p = Object.fromEntries(jFmt.formatToParts(parseISO(d.today)).map(x => [x.type, x.value])); } catch { }
  const parts = [];
  const n = (v, word) => `<b>${fa(v)}</b> ${word}`;
  if (d.due_problems.length) parts.push(`<a href="#/algorithms">${n(d.due_problems.length, 'مسئله برای مرور')}</a>`);
  if (d.vocab_due) parts.push(`<a href="#/vocab">${n(d.vocab_due, 'لغت')}</a>`);
  const near = d.tasks.length;
  if (near) parts.push(`<a href="#/goals">${n(near, 'کار نزدیک')}</a>${overdue ? ` (${fa(overdue)} تا عقب‌افتاده)` : ''}`);
  if (d.homework.length) parts.push(`<a href="#/language">تکلیف کلاس زبان</a>`);
  const say = parts.length
    ? `امروز ${parts.length > 1 ? parts.slice(0, -1).join('، ') + ' و ' + parts[parts.length - 1] : parts[0]} داری.`
    : `<span class="ok">برای امروز چیزی عقب نیفتاده.</span> وقت خوبی است برای یک مسئلهٔ تازه یا چند صفحه کتاب.`;

  const map = {}; (d.activity || []).forEach(r => { map[r.date] = r; });
  const end = parseISO(d.today), start = parseISO(addDaysISO(d.today, -83));
  start.setDate(start.getDate() - ((start.getDay() + 1) % 7));
  const last = new Date(end); last.setDate(last.getDate() + ((5 - last.getDay() + 7) % 7));
  let cells = '', i = 0;
  for (const x = new Date(start); x <= last; x.setDate(x.getDate() + 1), i++) {
    const k = iso(x), r = map[k], m = r ? Number(r.minutes) : 0;
    const lvl = !r ? 0 : m >= 120 ? 4 : m >= 60 ? 3 : m >= 30 ? 2 : 1;
    cells += `<i style="--n:${i}" class="${x > end ? 'future' : 'l' + lvl}${k === d.today ? ' now' : ''}" title="${esc(jd(k, 'week'))}${r ? ' — ' + esc(fmtMin(m)) : ''}"></i>`;
  }
  return `<section class="hero" aria-label="خلاصهٔ امروز">
    <div class="hero-top">
      <div class="hero-date"><span class="day">${esc(p.day || '')}</span><span class="month">${esc(p.month || '')} ${esc(p.year || '')}</span><div class="wd">${esc(p.weekday || '')}</div></div>
      <div class="streak ${d.streak ? '' : 'zero'}" title="روزهای پیاپی با فعالیت"><b>${fa(d.streak)}</b><span>روز پیاپی</span></div>
    </div>
    <p class="hero-say">${say}</p>
    <div class="hero-tiles" aria-hidden="true">${cells}</div>
    <div class="hero-foot"><span>این هفته ${esc(fmtMin(weekMin))} مطالعه</span><span>۱۲ هفتهٔ اخیر</span></div>
  </section>`;
}
ACT['log-add'] = async () => {
  const v = await formModal({
    title: 'ثبت زمان دستی',
    fields: [
      { name: 'kind', label: 'نوع', type: 'select', options: opts(KIND) },
      { name: 'minutes', label: 'زمان (دقیقه)', type: 'number', required: true },
      { name: 'date', label: 'تاریخ', type: 'date', default: todayISO() },
      { name: 'note', label: 'توضیح', full: true },
    ],
  });
  if (!v) return;
  await POST('/api/e/log', v); toast('ثبت شد'); rerender();
};

// ---------------------------------------------------------------- goals & tasks
let taskFilter = 'open', taskGoal = '';
async function pageGoals() {
  const [goals, tasks, problems, books, courses] = await Promise.all([GET('/api/e/goals'), GET('/api/e/tasks'), GET('/api/e/problems'), GET('/api/e/books'), GET('/api/e/courses')]);
  goalCache = goals;
  header('اهداف و کارها', 'هدف‌های بزرگ را به کارهای کوچک و قابل انجام بشکن.', btn('goal-new', 'هدف', 'plus', '') + btn('task-new', 'کار', 'plus', 'primary'));
  const t = todayISO();
  const count = (list, id) => list.filter(x => x.goal_id == id).length;
  const goalCards = goals.length ? `<div class="cards">${goals.map(g => {
    const gt = tasks.filter(x => x.goal_id == g.id), done = gt.filter(x => x.status === 'done').length;
    const left = g.target_date ? daysFrom(g.target_date) : null;
    return `<div class="card" style="border-top:4px solid ${esc(g.color)}">
      <h3><span class="grow">${esc(g.title)}</span>${g.status !== 'active' ? badge(['آرشیو', 'b-muted']) : ''}${iconBtn('goal-edit', 'edit', `data-id="${g.id}"`)}${iconBtn('goal-del', 'trash', `data-id="${g.id}"`)}</h3>
      ${g.target_date ? `<div class="countdown" style="margin-bottom:6px">${left >= 0 ? `⏳ ${fa(left)} روز تا ${esc(jd(g.target_date))}` : `مهلت ${esc(jd(g.target_date))} گذشته`}</div>` : ''}
      ${g.description ? `<div class="prose small muted" style="margin-bottom:8px">${esc(g.description)}</div>` : ''}
      ${progressBar(pct(done, gt.length))}
      <div class="meta small muted" style="margin-top:6px">${fa(done)} از ${fa(gt.length)} کار انجام شده</div>
      <div style="margin-top:8px">${count(problems, g.id) ? `<span class="chip">${fa(count(problems, g.id))} مسئله</span>` : ''}${count(books, g.id) ? `<span class="chip">${fa(count(books, g.id))} کتاب</span>` : ''}${count(courses, g.id) ? `<span class="chip">${fa(count(courses, g.id))} دوره</span>` : ''}</div>
      <div style="margin-top:10px">${btn('task-new', 'کار برای این هدف', 'plus', 'sm', `data-goal="${g.id}"`)}</div>
    </div>`;
  }).join('')}</div>` : `<div class="card">${empty('اولین هدفت را تعریف کن؛ مثلاً «گرفتن آفر در آلمان تا آذر ۱۴۰۶».', '🎯')}</div>`;

  let list = tasks;
  if (taskGoal) list = list.filter(x => String(x.goal_id) === taskGoal);
  if (taskFilter === 'open') list = list.filter(x => x.status !== 'done');
  if (taskFilter === 'due') list = list.filter(x => x.status !== 'done' && x.due_date && x.due_date <= t);
  if (taskFilter === 'done') list = list.filter(x => x.status === 'done');
  const gmap = Object.fromEntries(goals.map(g => [g.id, g]));
  const taskRows = list.length ? `<div class="list">${list.map(x => `
    <div class="item ${x.status === 'done' ? 'done' : ''}"><input type="checkbox" data-change="task-toggle" data-id="${x.id}" ${x.status === 'done' ? 'checked' : ''}>
      <div class="main"><div class="title">${esc(x.title)}</div>
        <div class="meta">${x.due_date ? `<span class="${x.status !== 'done' && x.due_date < t ? 'badge b-danger' : ''}">${esc(jd(x.due_date))} (${rel(x.due_date)})</span>` : 'بدون مهلت'}
        ${x.priority == 1 ? badge(PRIORITY[1]) : ''} ${x.status === 'doing' ? badge(['در حال انجام', 'b-info']) : ''}
        ${gmap[x.goal_id] ? `<span class="chip"><span class="goal-dot" style="background:${esc(gmap[x.goal_id].color)}"></span> ${esc(gmap[x.goal_id].title)}</span>` : ''}
        ${x.notes ? ` · ${esc(x.notes.slice(0, 80))}` : ''}</div></div>
      ${iconBtn('task-edit', 'edit', `data-id="${x.id}"`)}${iconBtn('task-del', 'trash', `data-id="${x.id}"`)}</div>`).join('')}</div>` : empty('کاری در این فهرست نیست.', '✨');
  const tab = (k, l) => `<button class="${taskFilter === k ? 'on' : ''}" data-act="task-filter" data-k="${k}">${l}</button>`;
  view(`${goalCards}
    <div class="section-title">کارها</div>
    <div class="card">
      <form class="row" id="quick-task" style="margin-bottom:12px">
        <input name="title" placeholder="کار جدید… (Enter)" class="grow" dir="auto" required>
        <input name="due_date" type="date" style="width:170px">
        <select name="goal_id" style="width:200px">${(await goalOptions()).map(([k, l]) => `<option value="${esc(k)}">${esc(l)}</option>`).join('')}</select>
        <button class="primary" type="submit">${icon('plus')}</button>
      </form>
      <div class="tabs">${tab('open', 'باز')}${tab('due', 'امروز و عقب‌افتاده')}${tab('done', 'انجام شده')}${tab('all', 'همه')}
        <span class="grow"></span><select style="width:220px" data-change="task-goal"><option value="">همه اهداف</option>${goals.map(g => `<option value="${g.id}" ${String(g.id) === taskGoal ? 'selected' : ''}>${esc(g.title)}</option>`).join('')}</select></div>
      ${taskRows}
    </div>`);
  $('#quick-task').onsubmit = async e => {
    e.preventDefault();
    const f = e.target;
    await POST('/api/e/tasks', { title: f.title.value.trim(), due_date: f.due_date.value, goal_id: f.goal_id.value });
    refreshCounts(); rerender();
  };
}
ACT['task-filter'] = d => { taskFilter = d.k; rerender(); };
ACT['task-goal'] = (d, el) => { taskGoal = el.value; rerender(); };
async function goalFlow(g) {
  const v = await formModal({
    title: g ? 'ویرایش هدف' : 'هدف جدید', values: g || {},
    fields: [
      { name: 'title', label: 'عنوان هدف', required: true, full: true, autofocus: true, placeholder: 'مثلاً: آفر Software Engineer در آلمان' },
      { name: 'target_date', label: 'تاریخ هدف', type: 'date' },
      { name: 'color', label: 'رنگ', type: 'color' },
      { name: 'status', label: 'وضعیت', type: 'select', options: [['active', 'فعال'], ['done', 'محقق شد'], ['archived', 'آرشیو']] },
      { name: 'description', label: 'توضیح / چرا این هدف برایم مهم است؟', type: 'textarea' },
    ],
  });
  if (!v) return false;
  if (g) await PUT(`/api/e/goals/${g.id}`, v); else await POST('/api/e/goals', v);
  goalCache = null;
  return true;
}
ACT['goal-new'] = async () => { if (await goalFlow()) rerender(); };
ACT['goal-edit'] = async d => { if (await goalFlow(await GET(`/api/e/goals/${d.id}`))) rerender(); };
ACT['goal-del'] = async d => { if (await confirmBox('این هدف حذف شود؟ (کارها و موارد مرتبط حذف نمی‌شوند)')) { await DEL(`/api/e/goals/${d.id}`); goalCache = null; rerender(); } };

// ---------------------------------------------------------------- algorithms
let algoTab = 'due', algoSearch = '', algoTopic = '';
async function pageAlgos() {
  const [all, stats] = await Promise.all([GET('/api/e/problems'), GET('/api/problems/stats')]);
  const t = todayISO();
  header('الگوریتم‌ها', 'هر مسئله را حل کن، ارزیابی کن؛ برنامه خودش زمان مرور یا حل مجدد را یادآوری می‌کند.', btn('problem-new', 'مسئله جدید', 'plus', 'primary'));
  const due = all.filter(p => p.status !== 'mastered' && p.next_review && p.next_review <= t);
  let list = { due, all, learning: all.filter(p => p.status !== 'mastered'), mastered: all.filter(p => p.status === 'mastered') }[algoTab] || all;
  if (algoTopic) list = list.filter(p => (p.topics || '').toLowerCase().split(',').map(s => s.trim()).includes(algoTopic.toLowerCase()));
  if (algoSearch) { const q = algoSearch.toLowerCase(); list = list.filter(p => (p.title + ' ' + p.topics + ' ' + p.platform).toLowerCase().includes(q)); }
  if (algoTab === 'due') list.sort((a, b) => a.next_review.localeCompare(b.next_review));
  const tab = (k, l, n) => `<button class="${algoTab === k ? 'on' : ''}" data-act="algo-tab" data-k="${k}">${l} <span class="muted">${fa(n)}</span></button>`;
  const rows = list.length ? `<table><thead><tr><th>مسئله</th><th>سختی</th><th>الگو / موضوع</th><th>تلاش</th><th>آخرین ارزیابی</th><th>یادآوری بعدی</th><th></th></tr></thead><tbody>
    ${list.map(p => `<tr class="click" data-go="#/algorithms/${p.id}">
      <td class="title-col"><b>${esc(p.title)}</b><div class="small muted">${esc(p.platform || '')}</div></td>
      <td>${badge(DIFF[p.difficulty])}</td>
      <td>${(p.topics || '').split(',').filter(s => s.trim()).map(s => `<span class="chip">${esc(s.trim())}</span>`).join('')}</td>
      <td>${fa(p.attempts_count)}</td>
      <td>${p.last_rating ? `<span class="badge ${RATING[p.last_rating][2]}">${RATING[p.last_rating][0]}</span>` : '—'}</td>
      <td class="nowrap">${p.status === 'mastered' ? badge(ACTION.none) : p.next_review ? `<span class="${p.next_review <= t ? 'badge b-danger' : ''}">${rel(p.next_review)}</span><div class="small muted">${ACTION[p.next_action] ? ACTION[p.next_action][0] : ''}</div>` : '—'}</td>
      <td>${btn('attempt', 'ثبت تلاش', 'check', 'sm', `data-id="${p.id}"`)}</td></tr>`).join('')}</tbody></table>`
    : empty(algoTab === 'due' ? 'برای امروز مروری نمانده. یک مسئله جدید حل کن!' : 'مسئله‌ای پیدا نشد.', algoTab === 'due' ? '🎉' : '🔍');
  const maxT = Math.max(1, ...stats.topics.map(x => x.count));
  const topics = stats.topics.length ? `<div class="bars">${stats.topics.slice(0, 18).map(x => `
    <div class="bar-row" style="grid-template-columns: 100px 1fr 54px; cursor:pointer" data-act="algo-topic" data-k="${esc(x.topic)}">
      <span class="${algoTopic.toLowerCase() === x.topic.toLowerCase() ? '' : 'muted'}" style="font-weight:${algoTopic.toLowerCase() === x.topic.toLowerCase() ? 800 : 500}">${esc(x.topic)}</span>
      <div class="bar"><div style="width:${pct(x.count, maxT)}%" class="${x.weak > 0 && x.weak * 2 >= x.count ? 'weak' : ''}"></div></div>
      <span class="small muted">${fa(x.count)}${x.weak ? ` · ${fa(x.weak)}⚠` : ''}</span></div>`).join('')}</div>
    <div class="small muted" style="margin-top:8px">نوار نارنجی = الگویی که بیشتر مسئله‌هایش «سخت/نتونستم» بوده؛ روی آن بیشتر کار کن.</div>` : empty('با اضافه کردن مسئله‌ها، پوشش الگوها اینجا نمایش داده می‌شود.', '📊');
  view(`<div class="grid" style="grid-template-columns: minmax(0, 2.4fr) minmax(250px, 1fr); align-items:start">
    <div class="card">
      <div class="tabs">${tab('due', 'برای امروز', due.length)}${tab('learning', 'در حال یادگیری', all.length - all.filter(p => p.status === 'mastered').length)}${tab('mastered', 'مسلط شده', all.filter(p => p.status === 'mastered').length)}${tab('all', 'همه', all.length)}
        <span class="grow"></span>${algoTopic ? `<button class="sm" data-act="algo-topic" data-k="">الگو: ${esc(algoTopic)} ✕</button>` : ''}<input class="search" id="algo-search" placeholder="جستجو…" value="${esc(algoSearch)}" dir="auto"></div>
      ${rows}
    </div>
    <div class="card"><h3>${icon('chart')} پوشش الگوها</h3>
      <div class="row small muted" style="margin-bottom:10px;gap:8px;flex-wrap:wrap">${Object.entries(stats.difficulty).map(([k, n]) => `${badge(DIFF[k] || [k, 'b-muted'])} ${fa(n)}`).join(' ')}</div>
      ${topics}</div>
  </div>`);
  const s = $('#algo-search');
  s.oninput = () => { algoSearch = s.value; clearTimeout(s._t); s._t = setTimeout(() => { rerender().then(() => { const n = $('#algo-search'); n.focus(); n.setSelectionRange(n.value.length, n.value.length); }); }, 250); };
}
ACT['algo-tab'] = d => { algoTab = d.k; rerender(); };
ACT['algo-topic'] = d => { algoTopic = algoTopic.toLowerCase() === d.k.toLowerCase() ? '' : d.k; if (algoTopic && algoTab === 'due') algoTab = 'all'; rerender(); };

async function problemForm(p) {
  return formModal({
    title: p ? 'ویرایش مسئله' : 'مسئله جدید', values: p || { platform: 'LeetCode', difficulty: 'Medium', rating: 'good', date: todayISO() },
    fields: [
      { name: 'title', label: 'نام مسئله', required: true, autofocus: true, placeholder: 'Two Sum' },
      { name: 'url', label: 'لینک', type: 'url', placeholder: 'https://leetcode.com/problems/…' },
      { name: 'platform', label: 'پلتفرم', type: 'select', options: ['LeetCode', 'NeetCode', 'HackerRank', 'Codeforces', 'Quera', 'کتاب', 'سایر'].map(x => [x, x]) },
      { name: 'difficulty', label: 'سختی', type: 'select', options: opts(DIFF) },
      { name: 'topics', label: 'الگو / موضوع (با کاما جدا کن)', full: true, placeholder: 'Array, Two Pointers, Sliding Window', hint: 'نمونه: Array, HashMap, Two Pointers, Sliding Window, Stack, Binary Search, Linked List, Tree, Graph, BFS/DFS, Heap, Backtracking, DP, Greedy, Intervals, Trie' },
      await goalField(),
      ...(p ? [] : [
        { name: 'rating', label: 'امروز حلش کردی؟ چطور؟', type: 'rating' },
        { name: 'minutes', label: 'زمان (دقیقه)', type: 'number' },
        { name: 'later', label: 'هنوز حلش نکرده‌ام؛ فقط به لیست امروز اضافه کن', type: 'checkbox', full: true },
      ]),
      { name: 'notes', label: 'ایده کلیدی / نکته', type: 'textarea' },
      { name: 'solution', label: 'راه‌حل (کد)', type: 'code' },
    ],
  });
}
ACT['problem-new'] = async () => {
  const v = await problemForm();
  if (!v) return;
  const { rating, minutes, later, ...data } = v;
  if (later) { data.next_review = todayISO(); data.next_action = 'resolve'; }
  const p = await POST('/api/e/problems', data);
  if (!later && rating) {
    const r = await POST(`/api/problems/${p.id}/attempt`, { rating, minutes });
    toast(`ذخیره شد · یادآوری بعدی: ${rel(r.next_review)} (${jd(r.next_review, 'week')})`);
  } else toast('ذخیره شد');
  refreshCounts(); rerender();
};
ACT['problem-edit'] = async d => { const v = await problemForm(await GET(`/api/e/problems/${d.id}`)); if (v) { await PUT(`/api/e/problems/${d.id}`, v); rerender(); } };
ACT['problem-del'] = async d => { if (await confirmBox('این مسئله و تاریخچه‌اش حذف شود؟')) { await DEL(`/api/e/problems/${d.id}`); refreshCounts(); location.hash = '#/algorithms'; } };
ACT['problem-unmaster'] = async d => { await PUT(`/api/e/problems/${d.id}`, { status: 'learning', next_review: todayISO(), next_action: 'resolve' }); refreshCounts(); rerender(); };
ACT['attempt-del'] = async d => { if (await confirmBox('این تلاش حذف شود؟')) { await DEL(`/api/e/attempts/${d.id}`); rerender(); } };

async function pageAlgo({ id }) {
  const [p, atts] = await Promise.all([GET(`/api/e/problems/${id}`), GET(`/api/e/attempts?parent=${id}`)]);
  header(p.title, `<a href="#/algorithms">الگوریتم‌ها</a> · ${esc(p.platform || '')}`,
    (isURL(p.url) ? `<a class="btn" href="${esc(p.url)}" target="_blank" rel="noopener">${icon('link')}<span>باز کردن</span></a>` : '') +
    timerBtn('algorithm', p.id, p.title) + btn('problem-edit', 'ویرایش', 'edit', '', `data-id="${p.id}"`) + btn('attempt', 'ثبت تلاش', 'check', 'primary', `data-id="${p.id}"`));
  const next = p.status === 'mastered' ? `${badge(ACTION.none)} ${btn('problem-unmaster', 'برگرداندن به مرور', '', 'sm')}`
    : p.next_review ? `<b>${esc(jd(p.next_review, 'week'))}</b> (${rel(p.next_review)}) ${badge(ACTION[p.next_action])}` : 'هنوز تلاشی ثبت نشده';
  view(`<div class="grid" style="grid-template-columns: minmax(0, 1.5fr) minmax(0, 1fr); align-items:start">
    <div class="grid">
      <div class="card"><div class="kv">
        <span class="k">سختی</span><span>${badge(DIFF[p.difficulty])}</span>
        <span class="k">الگو</span><span>${(p.topics || '—').split(',').filter(s => s.trim()).map(s => `<span class="chip">${esc(s.trim())}</span>`).join('') || '—'}</span>
        <span class="k">یادآوری بعدی</span><span>${next}</span>
        <span class="k">تعداد تلاش</span><span>${fa(p.attempts_count)}${p.last_attempt ? ` · آخرین: ${esc(jd(p.last_attempt))}` : ''}</span>
      </div></div>
      <div class="card"><h3>ایده کلیدی / نکته</h3>${p.notes ? `<div class="prose">${esc(p.notes)}</div>` : '<div class="muted small">— (با «ویرایش» اضافه کن)</div>'}</div>
      <div class="card"><h3>راه‌حل</h3>${p.solution ? `<pre class="code">${esc(p.solution)}</pre>` : '<div class="muted small">—</div>'}</div>
      <div>${btn('problem-del', 'حذف مسئله', 'trash', 'danger sm', `data-id="${p.id}"`)}</div>
    </div>
    <div class="card"><h3>تاریخچه تلاش‌ها</h3>
      ${atts.length ? `<div class="timeline">${atts.map(a => `<div class="tl"><div class="tl-head"><b>${esc(jd(a.date, 'week'))}</b>
        <span class="badge ${RATING[a.rating] ? RATING[a.rating][2] : ''}">${RATING[a.rating] ? RATING[a.rating][0] : esc(a.rating)}</span>
        ${a.minutes ? `<span class="muted small">${esc(fmtMin(a.minutes))}</span>` : ''}<span class="grow"></span>${iconBtn('attempt-del', 'trash', `data-id="${a.id}"`)}</div>
        ${a.notes ? `<div class="prose small">${esc(a.notes)}</div>` : ''}</div>`).join('')}</div>` : empty('هنوز تلاشی ثبت نشده.', '🧩')}
    </div></div>`);
}

// ---------------------------------------------------------------- books
let bookTab = 'reading';
async function pageBooks() {
  const books = await GET('/api/e/books');
  header('کتاب‌ها', 'صفحه‌هایی که می‌خوانی و خلاصه هر بخش را ثبت کن.', btn('book-new', 'کتاب', 'plus', 'primary'));
  const list = bookTab === 'all' ? books : books.filter(b => b.status === bookTab);
  const tab = (k, l) => `<button class="${bookTab === k ? 'on' : ''}" data-act="book-tab" data-k="${k}">${l} <span class="muted">${fa(k === 'all' ? books.length : books.filter(b => b.status === k).length)}</span></button>`;
  view(`<div class="tabs">${tab('reading', 'در حال خواندن')}${tab('want', 'می‌خواهم بخوانم')}${tab('paused', 'متوقف')}${tab('done', 'تمام شده')}${tab('all', 'همه')}</div>
    ${list.length ? `<div class="cards">${list.map(b => `<div class="card click" data-go="#/books/${b.id}">
      <h3><span class="grow">${esc(b.title)}</span>${badge(BOOK_STATUS[b.status])}</h3>
      <div class="muted small" style="margin-bottom:10px">${esc(b.author || '')}</div>
      ${progressBar(pct(b.current_page, b.total_pages))}
      <div class="row small muted" style="margin-top:6px"><span class="grow">صفحه ${fa(b.current_page)} از ${fa(b.total_pages)}</span><b>${fa(pct(b.current_page, b.total_pages))}٪</b></div>
      ${b.status !== 'done' ? `<div style="margin-top:10px">${btn('read', 'ثبت مطالعه', 'plus', 'sm', `data-id="${b.id}"`)}</div>` : ''}
    </div>`).join('')}</div>` : `<div class="card">${empty('کتابی در این بخش نیست.', '📚')}</div>`}`);
}
ACT['book-tab'] = d => { bookTab = d.k; rerender(); };
async function bookForm(b) {
  return formModal({
    title: b ? 'ویرایش کتاب' : 'کتاب جدید', values: b || { status: 'reading' },
    fields: [
      { name: 'title', label: 'نام کتاب', required: true, full: true, autofocus: true },
      { name: 'author', label: 'نویسنده' },
      { name: 'total_pages', label: 'تعداد کل صفحات', type: 'number', required: true },
      { name: 'status', label: 'وضعیت', type: 'select', options: opts(BOOK_STATUS) },
      await goalField(),
    ],
  });
}
ACT['book-new'] = async () => { const v = await bookForm(); if (v) { const b = await POST('/api/e/books', v); location.hash = `#/books/${b.id}`; } };
ACT['book-edit'] = async d => { const v = await bookForm(await GET(`/api/e/books/${d.id}`)); if (v) { await PUT(`/api/e/books/${d.id}`, v); rerender(); } };
ACT['book-del'] = async d => { if (await confirmBox('این کتاب و همه جلسه‌هایش حذف شود؟')) { await DEL(`/api/e/books/${d.id}`); location.hash = '#/books'; } };
ACT['session-edit'] = async d => { const s = await GET(`/api/e/reading/${d.id}`); const b = await GET(`/api/e/books/${s.book_id}`); if (await readingFlow(b, s)) rerender(); };
ACT['session-del'] = async d => { if (await confirmBox('این جلسه مطالعه حذف شود؟')) { await DEL(`/api/e/reading/${d.id}`); rerender(); } };
ACT['save-text'] = async (d) => {
  const el = $(`#${d.field}`);
  await PUT(`/api/e/${d.entity}/${d.id}`, { [d.col]: el.value });
  toast('ذخیره شد');
};

async function pageBook({ id }) {
  const [b, sessions] = await Promise.all([GET(`/api/e/books/${id}`), GET(`/api/e/reading?parent=${id}`)]);
  const totalMin = sessions.reduce((s, x) => s + Number(x.minutes || 0), 0);
  const pagesRead = sessions.reduce((s, x) => s + Math.max(0, Number(x.to_page) - Number(x.from_page) + 1), 0);
  const days = b.started_at ? Math.max(1, -daysFrom(b.started_at) + 1) : 1;
  const perDay = pagesRead / days;
  const left = Math.max(0, Number(b.total_pages) - Number(b.current_page));
  const eta = perDay > 0 && left > 0 && b.status !== 'done' ? addDaysISO(todayISO(), Math.ceil(left / perDay)) : null;
  header(b.title, `<a href="#/books">کتاب‌ها</a> · ${esc(b.author || '')} ${badge(BOOK_STATUS[b.status])}`,
    timerBtn('book', b.id, b.title) + btn('book-edit', 'ویرایش', 'edit', '', `data-id="${b.id}"`) + btn('read', 'ثبت مطالعه', 'plus', 'primary', `data-id="${b.id}"`));
  view(`<div class="grid" style="grid-template-columns: minmax(0, 1fr) minmax(0, 1.3fr); align-items:start">
    <div class="grid">
      <div class="card">
        <div class="row" style="margin-bottom:8px"><span class="grow"><b style="font-size:22px">${fa(pct(b.current_page, b.total_pages))}٪</b></span><span class="muted">صفحه ${fa(b.current_page)} از ${fa(b.total_pages)}</span></div>
        ${progressBar(pct(b.current_page, b.total_pages), true)}
        <div class="kv" style="margin-top:14px">
          <span class="k">شروع</span><span>${b.started_at ? esc(jd(b.started_at)) : '—'}</span>
          ${b.finished_at ? `<span class="k">پایان</span><span>${esc(jd(b.finished_at))}</span>` : ''}
          <span class="k">زمان مطالعه</span><span>${esc(fmtMin(totalMin))} در ${fa(sessions.length)} جلسه</span>
          <span class="k">سرعت</span><span>${perDay ? `حدود ${fa(Math.round(perDay * 10) / 10)} صفحه در روز` : '—'}</span>
          ${eta ? `<span class="k">پیش‌بینی پایان</span><span>${esc(jd(eta))} (${rel(eta)})</span>` : ''}
        </div>
      </div>
      <div class="card"><h3>خلاصه کلی کتاب<span class="grow"></span>${btn('save-text', 'ذخیره', '', 'sm', `data-entity="books" data-id="${b.id}" data-col="summary" data-field="book-summary"`)}</h3>
        <textarea id="book-summary" style="min-height:220px" dir="auto" placeholder="ایده‌های اصلی، درس‌هایی که گرفتی، چه چیزی را می‌خواهی به کار ببندی…">${esc(b.summary)}</textarea></div>
      <div>${btn('book-del', 'حذف کتاب', 'trash', 'danger sm', `data-id="${b.id}"`)}</div>
    </div>
    <div class="card"><h3>تاریخچه مطالعه</h3>
      ${sessions.length ? `<div class="timeline">${sessions.map(s => `<div class="tl"><div class="card">
        <div class="tl-head"><b>${esc(jd(s.date, 'week'))}</b><span class="badge b-accent">ص ${fa(s.from_page)} تا ${fa(s.to_page)}</span>
          ${s.minutes ? `<span class="muted small">${esc(fmtMin(s.minutes))}</span>` : ''}<span class="grow"></span>
          ${iconBtn('session-edit', 'edit', `data-id="${s.id}"`)}${iconBtn('session-del', 'trash', `data-id="${s.id}"`)}</div>
        ${s.summary ? `<div class="prose" style="margin-top:6px">${esc(s.summary)}</div>` : ''}</div></div>`).join('')}</div>` : empty('اولین جلسه مطالعه را ثبت کن.', '📖')}
    </div></div>`);
}

// ---------------------------------------------------------------- courses
let courseTab = 'active';
async function pageCourses() {
  const [courses, units] = await Promise.all([GET('/api/e/courses'), GET('/api/e/units')]);
  header('دوره‌ها و ویدیوها', 'دوره‌ها را به قسمت‌ها بشکن و تیک بزن.', btn('course-new', 'دوره / ویدیو', 'plus', 'primary'));
  const list = courseTab === 'all' ? courses : courses.filter(c => c.status === courseTab);
  const tab = (k, l) => `<button class="${courseTab === k ? 'on' : ''}" data-act="course-tab" data-k="${k}">${l} <span class="muted">${fa(k === 'all' ? courses.length : courses.filter(c => c.status === k).length)}</span></button>`;
  view(`<div class="tabs">${tab('active', 'در حال دیدن')}${tab('planned', 'برنامه‌ریزی')}${tab('paused', 'متوقف')}${tab('done', 'تمام شده')}${tab('all', 'همه')}</div>
    ${list.length ? `<div class="cards">${list.map(c => {
      const u = units.filter(x => x.course_id == c.id), done = u.filter(x => x.done == 1).length;
      const next = u.find(x => x.done != 1);
      return `<div class="card click" data-go="#/courses/${c.id}">
        <h3><span class="grow">${esc(c.title)}</span>${badge([COURSE_KIND[c.kind] || c.kind, 'b-info'])}</h3>
        <div class="muted small" style="margin-bottom:10px">${esc([c.platform, c.instructor].filter(Boolean).join(' · '))}</div>
        ${progressBar(pct(done, u.length))}
        <div class="row small muted" style="margin-top:6px"><span class="grow">${fa(done)} از ${fa(u.length)} قسمت</span><b>${fa(pct(done, u.length))}٪</b></div>
        ${next ? `<div class="row" style="margin-top:10px"><span class="small grow" style="overflow:hidden;text-overflow:ellipsis;white-space:nowrap">بعدی: ${esc(next.title)}</span>${btn('unit-done', 'دیدم', 'check', 'sm', `data-id="${next.id}"`)}</div>` : ''}
      </div>`;
    }).join('')}</div>` : `<div class="card">${empty('دوره‌ای در این بخش نیست.', '🎬')}</div>`}`);
}
ACT['course-tab'] = d => { courseTab = d.k; rerender(); };
async function courseForm(c) {
  return formModal({
    title: c ? 'ویرایش دوره' : 'دوره / ویدیو جدید', values: c || { kind: 'course', status: 'active' },
    fields: [
      { name: 'title', label: 'عنوان', required: true, full: true, autofocus: true },
      { name: 'kind', label: 'نوع', type: 'select', options: Object.entries(COURSE_KIND) },
      { name: 'status', label: 'وضعیت', type: 'select', options: opts(COURSE_STATUS) },
      { name: 'platform', label: 'پلتفرم', placeholder: 'Udemy / YouTube / Coursera…' },
      { name: 'instructor', label: 'مدرس' },
      { name: 'url', label: 'لینک', type: 'url', full: true },
      await goalField(),
    ],
  });
}
ACT['course-new'] = async () => {
  const v = await courseForm();
  if (!v) return;
  const c = await POST('/api/e/courses', v);
  location.hash = `#/courses/${c.id}`;
  setTimeout(() => ACT['units-bulk']({ course: c.id }), 300);
};
ACT['course-edit'] = async d => { const v = await courseForm(await GET(`/api/e/courses/${d.id}`)); if (v) { await PUT(`/api/e/courses/${d.id}`, v); rerender(); } };
ACT['course-del'] = async d => { if (await confirmBox('این دوره و قسمت‌هایش حذف شود؟')) { await DEL(`/api/e/courses/${d.id}`); location.hash = '#/courses'; } };
ACT['units-bulk'] = async d => {
  const v = await formModal({
    title: 'افزودن قسمت‌ها',
    intro: '<p class="muted small" style="margin-top:-8px">هر خط یک قسمت (جلسه/ویدیو). برای ثبت مدت، بعد از عنوان «|» و تعداد دقیقه بنویس. می‌توانی فهرست سرفصل‌ها را از سایت دوره کپی کنی.</p>',
    fields: [{ name: 'lines', label: 'قسمت‌ها', type: 'textarea', placeholder: 'Introduction | 12\nScaling basics | 25\nCaching | 30' }],
    submit: 'افزودن',
  });
  if (!v || !v.lines) return;
  const r = await POST('/api/units/bulk', { course_id: Number(d.course), lines: v.lines });
  toast(`${fa(r.added)} قسمت اضافه شد`); rerender();
};
ACT['unit-edit'] = async d => {
  const u = await GET(`/api/e/units/${d.id}`);
  const v = await formModal({
    title: 'ویرایش قسمت', values: u,
    fields: [
      { name: 'title', label: 'عنوان', required: true, full: true },
      { name: 'duration_min', label: 'مدت (دقیقه)', type: 'number' },
      { name: 'position', label: 'ترتیب', type: 'number' },
      { name: 'done', label: 'دیده شد', type: 'checkbox', full: true },
      { name: 'notes', label: 'یادداشت این قسمت', type: 'textarea' },
    ],
  });
  if (v) { await PUT(`/api/e/units/${d.id}`, v); rerender(); }
};
ACT['unit-del'] = async d => { if (await confirmBox('این قسمت حذف شود؟')) { await DEL(`/api/e/units/${d.id}`); rerender(); } };

async function pageCourse({ id }) {
  const [c, units] = await Promise.all([GET(`/api/e/courses/${id}`), GET(`/api/e/units?parent=${id}`)]);
  const done = units.filter(u => u.done == 1);
  const totalMin = units.reduce((s, u) => s + Number(u.duration_min || 0), 0), doneMin = done.reduce((s, u) => s + Number(u.duration_min || 0), 0);
  header(c.title, `<a href="#/courses">دوره‌ها</a> · ${esc([COURSE_KIND[c.kind], c.platform, c.instructor].filter(Boolean).join(' · '))} ${badge(COURSE_STATUS[c.status])}`,
    (isURL(c.url) ? `<a class="btn" href="${esc(c.url)}" target="_blank" rel="noopener">${icon('link')}<span>باز کردن</span></a>` : '') +
    timerBtn('course', c.id, c.title) + btn('course-edit', 'ویرایش', 'edit', '', `data-id="${c.id}"`) + btn('units-bulk', 'افزودن قسمت‌ها', 'plus', 'primary', `data-course="${c.id}"`));
  view(`<div class="grid" style="grid-template-columns: minmax(0, 1.6fr) minmax(0, 1fr); align-items:start">
    <div class="card">
      <div class="row" style="margin-bottom:8px"><b class="grow" style="font-size:20px">${fa(pct(done.length, units.length))}٪</b><span class="muted small">${fa(done.length)} از ${fa(units.length)} قسمت${totalMin ? ` · ${esc(fmtMin(doneMin))} از ${esc(fmtMin(totalMin))}` : ''}</span></div>
      ${progressBar(pct(done.length, units.length), true)}
      <div class="list" style="margin-top:10px">${units.map(u => `<div class="item ${u.done == 1 ? 'done' : ''}">
        <input type="checkbox" data-change="unit-toggle" data-id="${u.id}" ${u.done == 1 ? 'checked' : ''}>
        <span class="muted small" style="width:26px">${fa(u.position)}</span>
        <div class="main"><div class="title">${esc(u.title)}</div>${u.notes || u.done_at ? `<div class="meta">${u.done_at ? esc(jd(u.done_at)) : ''}${u.notes ? ' · ' + esc(u.notes.slice(0, 120)) : ''}</div>` : ''}</div>
        ${u.duration_min ? `<span class="muted small nowrap">${fa(u.duration_min)} د</span>` : ''}
        ${iconBtn('unit-edit', 'edit', `data-id="${u.id}"`, 'یادداشت / ویرایش')}${iconBtn('unit-del', 'trash', `data-id="${u.id}"`)}</div>`).join('') || empty('قسمت‌های دوره را اضافه کن تا پیشرفتت را ببینی.', '🎬')}</div>
      <form class="row" id="unit-add" style="margin-top:12px"><input name="title" placeholder="افزودن یک قسمت… (Enter)" dir="auto" required class="grow"><input name="dur" type="number" placeholder="دقیقه" style="width:90px" class="ltr" min="0"><button class="primary">${icon('plus')}</button></form>
    </div>
    <div class="grid">
      <div class="card"><h3>یادداشت‌های دوره<span class="grow"></span>${btn('save-text', 'ذخیره', '', 'sm', `data-entity="courses" data-id="${c.id}" data-col="notes" data-field="course-notes"`)}</h3>
        <textarea id="course-notes" style="min-height:260px" dir="auto" placeholder="نکات مهم، لینک‌ها، تمرین‌ها…">${esc(c.notes)}</textarea></div>
      <div>${btn('course-del', 'حذف دوره', 'trash', 'danger sm', `data-id="${c.id}"`)}</div>
    </div></div>`);
  $('#unit-add').onsubmit = async e => {
    e.preventDefault();
    await POST('/api/e/units', { course_id: c.id, title: e.target.title.value.trim(), duration_min: Number(e.target.dur.value) || 0 });
    rerender();
  };
}

// ---------------------------------------------------------------- language class
async function pageLanguage() {
  const [classes, lessons] = await Promise.all([GET('/api/e/classes'), GET('/api/e/lessons')]);
  header('کلاس زبان', 'هر جلسه: چه یاد گرفتم، تکلیف جلسه بعد، و روی چه چیزی باید بیشتر کار کنم.', btn('class-new', 'کلاس', 'plus', 'primary'));
  view(classes.length ? `<div class="cards">${classes.map(c => {
    const ls = lessons.filter(l => l.class_id == c.id);
    const last = ls[0];
    return `<div class="card click" data-go="#/language/${c.id}">
      <h3><span class="grow">${esc(c.title)}</span>${c.level ? badge([c.level, 'b-info']) : ''}</h3>
      <div class="muted small">${esc([c.teacher, c.schedule].filter(Boolean).join(' · '))}</div>
      <div class="small" style="margin-top:8px">${fa(ls.length)} جلسه ثبت شده${last ? ` · آخرین: ${esc(jd(last.date))}` : ''}</div>
      ${last && last.homework && last.homework_done != 1 ? `<div class="small" style="margin-top:6px">${badge(['تکلیف باقی‌مانده', 'b-warn'])} ${esc(last.homework.slice(0, 90))}</div>` : ''}
    </div>`;
  }).join('')}</div>` : `<div class="card">${empty('کلاس زبانت را اضافه کن (مثلاً «IELTS Speaking با استاد …»).', '🗣️')}</div>`);
}
async function classForm(c) {
  return formModal({
    title: c ? 'ویرایش کلاس' : 'کلاس جدید', values: c || {},
    fields: [
      { name: 'title', label: 'عنوان کلاس', required: true, full: true, autofocus: true, placeholder: 'English – IELTS' },
      { name: 'teacher', label: 'استاد' },
      { name: 'level', label: 'سطح', placeholder: 'B1' },
      { name: 'schedule', label: 'زمان کلاس', placeholder: 'شنبه و سه‌شنبه ۱۸:۰۰' },
      await goalField(),
      { name: 'notes', label: 'یادداشت', type: 'textarea' },
    ],
  });
}
ACT['class-new'] = async () => { const v = await classForm(); if (v) { const c = await POST('/api/e/classes', v); location.hash = `#/language/${c.id}`; } };
ACT['class-edit'] = async d => { const v = await classForm(await GET(`/api/e/classes/${d.id}`)); if (v) { await PUT(`/api/e/classes/${d.id}`, v); rerender(); } };
ACT['class-del'] = async d => { if (await confirmBox('این کلاس و همه جلسه‌هایش حذف شود؟')) { await DEL(`/api/e/classes/${d.id}`); location.hash = '#/language'; } };
async function lessonFlow(classId, l) {
  const v = await formModal({
    title: l ? `ویرایش جلسه ${fa(l.number)}` : 'ثبت جلسه کلاس', values: l || { date: todayISO() },
    fields: [
      { name: 'number', label: 'شماره جلسه', type: 'number', hint: l ? '' : 'خالی = خودکار' },
      { name: 'date', label: 'تاریخ', type: 'date' },
      { name: 'minutes', label: 'مدت کلاس (دقیقه)', type: 'number' },
      { name: 'learned', label: 'در این جلسه چه یاد گرفتم؟', type: 'textarea', placeholder: 'گرامر، لغات، مهارت‌ها…' },
      { name: 'homework', label: 'تکلیف / کارهایی که برای جلسه بعد باید انجام دهم', type: 'textarea' },
      { name: 'weak_points', label: 'نقاط ضعف و چیزهایی که باید بیشتر تمرین کنم', type: 'textarea' },
      ...(l ? [{ name: 'homework_done', label: 'تکلیف انجام شد', type: 'checkbox', full: true }] : []),
      { name: 'notes', label: 'یادداشت دیگر', type: 'textarea' },
    ],
  });
  if (!v) return false;
  if (l) await PUT(`/api/e/lessons/${l.id}`, v); else await POST('/api/e/lessons', { ...v, class_id: classId });
  refreshCounts();
  return true;
}
ACT['lesson-new'] = async d => { if (await lessonFlow(Number(d.class))) rerender(); };
ACT['lesson-edit'] = async d => { const l = await GET(`/api/e/lessons/${d.id}`); if (await lessonFlow(l.class_id, l)) rerender(); };
ACT['lesson-del'] = async d => { if (await confirmBox('این جلسه حذف شود؟')) { await DEL(`/api/e/lessons/${d.id}`); refreshCounts(); rerender(); } };

async function pageClass({ id }) {
  const [c, lessons, vocab] = await Promise.all([GET(`/api/e/classes/${id}`), GET(`/api/e/lessons?parent=${id}`), GET(`/api/e/vocab?parent=${id}`)]);
  header(c.title, `<a href="#/language">کلاس زبان</a> · ${esc([c.teacher, c.level, c.schedule].filter(Boolean).join(' · '))}`,
    timerBtn('language', c.id, c.title) + btn('class-edit', 'ویرایش', 'edit', '', `data-id="${c.id}"`) + btn('lesson-new', 'ثبت جلسه', 'plus', 'primary', `data-class="${c.id}"`));
  const last = lessons[0];
  const next = last ? `<div class="card" style="border-inline-start:4px solid var(--accent)">
      <h3>📌 برای جلسه بعد (پس از جلسه ${fa(last.number)} — ${esc(jd(last.date))})</h3>
      ${last.homework ? `<label class="row" style="align-items:flex-start;gap:10px"><input type="checkbox" data-change="hw-toggle" data-id="${last.id}" ${last.homework_done == 1 ? 'checked' : ''} style="margin-top:4px">
        <div class="prose ${last.homework_done == 1 ? 'muted' : ''}" style="${last.homework_done == 1 ? 'text-decoration:line-through' : ''}">${esc(last.homework)}</div></label>` : '<div class="muted small">تکلیفی ثبت نشده.</div>'}
      ${last.weak_points ? `<div style="margin-top:10px"><b class="small">تمرین بیشتر:</b><div class="prose small">${esc(last.weak_points)}</div></div>` : ''}
    </div>` : '';
  view(`<div class="grid" style="grid-template-columns: minmax(0, 1.6fr) minmax(0, 1fr); align-items:start">
    <div class="grid">${next}
      <div class="card"><h3>جلسه‌ها</h3>
      ${lessons.length ? `<div class="timeline">${lessons.map(l => `<div class="tl"><div class="card">
        <div class="tl-head"><b>جلسه ${fa(l.number)}</b><span class="muted small">${esc(jd(l.date, 'week'))}</span>${l.minutes ? `<span class="muted small">· ${esc(fmtMin(l.minutes))}</span>` : ''}
          ${l.homework ? (l.homework_done == 1 ? badge(['تکلیف ✓', 'b-ok']) : badge(['تکلیف باز', 'b-warn'])) : ''}<span class="grow"></span>
          ${iconBtn('lesson-edit', 'edit', `data-id="${l.id}"`)}${iconBtn('lesson-del', 'trash', `data-id="${l.id}"`)}</div>
        ${l.learned ? `<div style="margin-top:6px"><b class="small muted">یاد گرفتم:</b><div class="prose">${esc(l.learned)}</div></div>` : ''}
        ${l.homework ? `<div style="margin-top:6px"><b class="small muted">تکلیف:</b><div class="prose">${esc(l.homework)}</div></div>` : ''}
        ${l.weak_points ? `<div style="margin-top:6px"><b class="small muted">تمرین بیشتر:</b><div class="prose">${esc(l.weak_points)}</div></div>` : ''}
        ${l.notes ? `<div style="margin-top:6px" class="prose small muted">${esc(l.notes)}</div>` : ''}
      </div></div>`).join('')}</div>` : empty('بعد از هر جلسه، آن را ثبت کن.', '📝')}</div>
      <div>${btn('class-del', 'حذف کلاس', 'trash', 'danger sm', `data-id="${c.id}"`)}</div>
    </div>
    <div class="card"><h3>لغات این کلاس <span class="muted small">${fa(vocab.length)}</span><span class="grow"></span><a class="small" href="#/vocab">مرور</a></h3>
      <form id="vocab-add" class="grid" style="gap:8px;margin-bottom:10px">
        <div class="row"><input name="word" placeholder="لغت / عبارت" class="ltr grow" required><input name="meaning" placeholder="معنی" dir="auto" class="grow"></div>
        <div class="row"><input name="example" placeholder="مثال (اختیاری)" class="ltr grow"><button class="primary">${icon('plus')}</button></div>
      </form>
      <div class="list">${vocab.slice(0, 60).map(v => `<div class="item"><div class="main"><div class="title ltr" style="text-align:right">${esc(v.word)}</div><div class="meta">${esc(v.meaning)}</div></div>${iconBtn('vocab-del', 'trash', `data-id="${v.id}"`)}</div>`).join('')}</div>
    </div></div>`);
  $('#vocab-add').onsubmit = async e => {
    e.preventDefault();
    const f = e.target;
    await POST('/api/e/vocab', { class_id: c.id, word: f.word.value.trim(), meaning: f.meaning.value.trim(), example: f.example.value.trim() });
    refreshCounts(); rerender();
  };
}

// ---------------------------------------------------------------- vocabulary / flashcards
let vocabTab = 'review', flash = null;
async function pageVocab() {
  header('لغات (فلش‌کارت)', 'مرور با فاصله‌گذاری هوشمند: هر لغت درست قبل از فراموش شدن دوباره نشان داده می‌شود.', btn('vocab-new', 'لغت', 'plus', 'primary'));
  const tab = (k, l) => `<button class="${vocabTab === k ? 'on' : ''}" data-act="vocab-tab" data-k="${k}">${l}</button>`;
  if (vocabTab === 'review') {
    if (!flash) { flash = { cards: await GET('/api/vocab/due'), i: 0, show: false, done: 0 }; }
    const c = flash.cards[flash.i];
    let body;
    if (!c) body = `<div class="card flash">${empty(flash.done ? `آفرین! ${fa(flash.done)} لغت مرور شد. برای امروز تمام.` : 'برای امروز لغتی برای مرور نیست.', '🎉')}</div>`;
    else {
      const prev = {};
      for (const r of Object.keys(RATING)) prev[r] = r === 'again' ? 'همین امروز' : `${fa(schedule(Number(c.ease), Number(c.interval_days), r, 2))} روز`;
      body = `<div class="muted small" style="text-align:center">${fa(flash.i + 1)} از ${fa(flash.cards.length)}</div>
        <div class="card flash"><div class="word">${esc(c.word)}</div>
        ${flash.show ? `<div class="meaning">${esc(c.meaning || '—')}</div>${c.example ? `<div class="example">${esc(c.example)}</div>` : ''}
          <div class="ratings" style="margin-top:24px">${[['again', 'یادم نبود'], ['hard', 'سخت'], ['good', 'بلد بودم'], ['easy', 'خیلی راحت']].map(([k, l]) => `<button class="${RATING[k][1]}" data-act="flash-rate" data-r="${k}">${l}<small>${prev[k]}</small></button>`).join('')}</div>`
          : `<div style="margin-top:26px"><button class="primary" data-act="flash-show">نمایش معنی</button></div>`}
        </div>`;
    }
    view(`<div class="tabs">${tab('review', 'مرور امروز')}${tab('all', 'همه لغات')}</div>${body}`);
    return;
  }
  const [all, classes] = await Promise.all([GET('/api/e/vocab'), GET('/api/e/classes')]);
  const cmap = Object.fromEntries(classes.map(c => [c.id, c.title]));
  view(`<div class="tabs">${tab('review', 'مرور امروز')}${tab('all', 'همه لغات')}</div>
    <div class="card">${all.length ? `<table><thead><tr><th>لغت</th><th>معنی</th><th>مثال</th><th>کلاس</th><th>مرور بعدی</th><th></th></tr></thead><tbody>
      ${all.map(v => `<tr><td class="ltr" style="text-align:right"><b>${esc(v.word)}</b></td><td>${esc(v.meaning)}</td><td class="ltr small muted" style="text-align:right">${esc(v.example)}</td>
      <td class="small">${esc(cmap[v.class_id] || '—')}</td><td class="small nowrap">${rel(v.next_review)}</td>
      <td class="nowrap">${iconBtn('vocab-edit', 'edit', `data-id="${v.id}"`)}${iconBtn('vocab-del', 'trash', `data-id="${v.id}"`)}</td></tr>`).join('')}</tbody></table>` : empty('هنوز لغتی اضافه نکرده‌ای.', '🔤')}</div>`);
}
ACT['vocab-tab'] = d => { vocabTab = d.k; flash = null; rerender(); };
ACT['flash-show'] = () => { flash.show = true; rerender(); };
ACT['flash-rate'] = async d => {
  const c = flash.cards[flash.i];
  await POST(`/api/vocab/${c.id}/review`, { rating: d.r });
  if (d.r === 'again') flash.cards.push(c); else flash.done++;
  flash.i++; flash.show = false;
  refreshCounts(); rerender();
};
async function vocabFlow(v) {
  const classes = await GET('/api/e/classes');
  const r = await formModal({
    title: v ? 'ویرایش لغت' : 'لغت جدید', values: v || {},
    fields: [
      { name: 'word', label: 'لغت / عبارت', required: true, autofocus: true },
      { name: 'meaning', label: 'معنی' },
      { name: 'example', label: 'جمله مثال', full: true },
      { name: 'class_id', label: 'کلاس', type: 'select', options: [['', '—'], ...classes.map(c => [c.id, c.title])] },
    ],
  });
  if (!r) return false;
  if (v) await PUT(`/api/e/vocab/${v.id}`, r); else await POST('/api/e/vocab', r);
  return true;
}
ACT['vocab-new'] = async () => { if (await vocabFlow()) { flash = null; refreshCounts(); rerender(); } };
ACT['vocab-edit'] = async d => { if (await vocabFlow(await GET(`/api/e/vocab/${d.id}`))) rerender(); };
ACT['vocab-del'] = async d => { if (await confirmBox('این لغت حذف شود؟')) { await DEL(`/api/e/vocab/${d.id}`); flash = null; refreshCounts(); rerender(); } };

// ---------------------------------------------------------------- activity log
async function pageLog() {
  const [d, logs] = await Promise.all([GET('/api/dashboard'), GET('/api/e/log?limit=400')]);
  header('گزارش فعالیت', 'همه زمان‌هایی که روی هدفت گذاشتی.', btn('log-add', 'ثبت زمان دستی', 'plus', 'primary'));
  const t = todayISO();
  const sumSince = n => logs.filter(l => l.date >= addDaysISO(t, -(n - 1))).reduce((s, l) => s + Number(l.minutes || 0), 0);
  const byDate = {};
  logs.forEach(l => (byDate[l.date] = byDate[l.date] || []).push(l));
  view(`<div class="grid g4">
      <div class="card stat accent"><span class="num">🔥 ${fa(d.streak)}</span><span class="lbl">روز پیاپی</span></div>
      <div class="card stat"><span class="num">${esc(fmtMin(sumSince(1)))}</span><span class="lbl">امروز</span></div>
      <div class="card stat"><span class="num">${esc(fmtMin(sumSince(7)))}</span><span class="lbl">۷ روز اخیر</span></div>
      <div class="card stat"><span class="num">${esc(fmtMin(sumSince(30)))}</span><span class="lbl">۳۰ روز اخیر</span></div>
    </div>
    <div class="grid" style="margin-top:16px; grid-template-columns: minmax(0,1.6fr) minmax(0,1fr)">
      <div class="card"><h3>فعالیت ۶ ماه اخیر</h3>${heatmap(d.activity)}</div>
      <div class="card"><h3>۷ روز اخیر به تفکیک</h3>${kindBars(d.week)}</div>
    </div>
    <div class="section-title">تاریخچه</div>
    <div class="card">${Object.keys(byDate).length ? Object.entries(byDate).map(([date, items]) => `
      <div style="margin-bottom:10px"><div class="row"><b class="grow">${esc(jd(date, 'week'))}</b><span class="muted small">${esc(fmtMin(items.reduce((s, x) => s + Number(x.minutes || 0), 0)))}</span></div>
      <div class="list">${items.map(l => `<div class="item"><span class="chip">${esc(KIND[l.kind] || l.kind)}</span><div class="main small">${esc(l.note || '')}</div>
        <span class="muted small nowrap">${l.minutes ? esc(fmtMin(l.minutes)) : ''}</span>${l.source === '' || l.source === 'timer' ? iconBtn('log-del', 'trash', `data-id="${l.id}"`) : ''}</div>`).join('')}</div></div>`).join('')
      : empty('هنوز چیزی ثبت نشده. از تایمر تمرکز بالای صفحه استفاده کن.', '⏱️')}</div>`);
}
ACT['log-del'] = async d => { if (await confirmBox('این مورد حذف شود؟')) { await DEL(`/api/e/log/${d.id}`); rerender(); } };

// ---------------------------------------------------------------- settings
function applyTheme() {
  let t = localStorage.getItem('theme') || 'auto';
  if (t === 'auto') t = matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
  document.documentElement.dataset.theme = t;
}
const SYNC_STATE = {
  ok: ['همگام', 'ok'], syncing: ['در حال همگام‌سازی…', 'busy'], offline: ['آفلاین؛ بعداً خودکار ارسال می‌شود', 'warn'],
  error: ['خطا در همگام‌سازی', 'err'], auth: ['توکن GitHub نامعتبر است', 'err'], not_connected: ['همگام‌سازی خاموش', 'off'], idle: ['همگام', 'ok'],
};
async function pageSettings() {
  const info = await GET('/api/info');
  const st = await GET('/api/sync/status').catch(() => null);
  header('تنظیمات');
  const theme = localStorage.getItem('theme') || 'auto';
  const syncCard = st ? `<div class="card" id="sync-card"><h3>${icon('cloud')}<span class="grow">همگام‌سازی با GitHub</span>${syncBadge(st)}</h3>
      <p class="small muted" style="margin-top:0">داده‌ها همیشه روی همین دستگاه ذخیره و خوانده می‌شوند. بعد از هر ذخیره، یک نسخه در مخزن خصوصی GitHub تو هم گذاشته می‌شود تا لپ‌تاپ و گوشی همیشه آخرین نسخه را داشته باشند. اگر اینترنت نباشد، هر وقت وصل شد خودکار ارسال می‌شود.</p>
      <form id="sync-form" autocomplete="off">
        <label class="field"><span>مخزن (owner/name)</span><input name="repo" class="ltr" placeholder="itstaheri/hadaf-data" value="${esc(st.repo || '')}"></label>
        <label class="field"><span>توکن دسترسی (Fine-grained token)</span><input name="token" type="password" class="ltr" placeholder="${st.connected ? 'ذخیره شده — برای تغییر، توکن جدید را وارد کن' : 'github_pat_…'}"></label>
        <label class="field"><span>نام فایل داده</span><input name="path" class="ltr" placeholder="hadaf-data.json" value="${esc(st.path || '')}"></label>
        <div class="row" style="flex-wrap:wrap">${btn('sync-save', st.connected ? 'ذخیره تنظیمات' : 'اتصال', 'check', 'primary')}${st.connected ? btn('sync-now', 'همگام‌سازی الان', 'sync') + btn('sync-off', 'قطع اتصال', '', 'danger') : ''}</div>
      </form>
      <div class="kv small" style="margin-top:12px"><span class="k">آخرین همگام‌سازی</span><span>${st.last_sync ? esc(new Date(st.last_sync).toLocaleString('fa-IR')) : '—'}</span>
        ${st.connected ? `<span class="k">تغییرات ارسال‌نشده</span><span>${st.pending ? 'دارد (خودکار ارسال می‌شود)' : 'ندارد'}</span>` : ''}
        ${st.error ? `<span class="k">خطا</span><span class="ltr" style="text-align:right;overflow-wrap:anywhere">${esc(st.error)}</span>` : ''}</div>
      <p class="small muted">توکن فقط روی همین دستگاه ذخیره می‌شود و به جای دیگری فرستاده نمی‌شود. فقط به مخزن داده (hadaf-data) دسترسی Contents: Read and write بده.</p>
    </div>` : '';
  const dataCard = PWA
    ? `<div class="card"><h3>داده‌ها و پشتیبان</h3>
      <p class="small muted" style="margin-top:0">همه اطلاعات روی همین گوشی (در حافظه برنامه) ذخیره می‌شود. پاک‌کردن «داده‌های سایت» در Chrome آن را پاک می‌کند؛ با همگام‌سازی GitHub یک نسخه همیشه آنجا هم هست.</p>
      <div class="row" style="flex-wrap:wrap">${btn('export-json', 'دانلود نسخه پشتیبان (JSON)', '')}</div>
      <div class="kv small" style="margin-top:12px"><span class="k">نسخه برنامه</span><span>${esc(info.version)} (گوشی)</span></div></div>`
    : `<div class="card"><h3>داده‌ها و پشتیبان</h3>
      <p class="small muted" style="margin-top:0">همه اطلاعات روی همین کامپیوتر، در یک فایل SQLite ذخیره می‌شود.</p>
      <div class="kv small" style="margin-bottom:14px"><span class="k">فایل دیتابیس</span><span class="ltr" style="text-align:right;overflow-wrap:anywhere">${esc(info.db_path)}</span>
        <span class="k">نسخه SQLite</span><span>${esc(info.sqlite)}</span><span class="k">نسخه برنامه</span><span>${esc(info.version)} (${esc(info.platform)})</span></div>
      <div class="row" style="flex-wrap:wrap"><a class="btn" href="/api/backup" download>دانلود نسخه پشتیبان</a>${btn('open-folder', 'باز کردن پوشه داده‌ها', '')}</div>
      <p class="small muted">برای بازگردانی: برنامه را ببند و فایل پشتیبان را با نام <span class="ltr">hadaf.db</span> جایگزین فایل دیتابیس کن. قبل از هر بار جایگزینی داده با نسخه GitHub هم یک کپی در پوشه <span class="ltr">backups</span> نگه داشته می‌شود.</p>
    </div>`;
  view(`<div class="grid g2" style="align-items:start">
    ${syncCard}
    ${dataCard}
    <div class="card"><h3>ظاهر</h3>
      <label class="field"><span>پوسته</span><select data-change="theme">${[['auto', 'خودکار (مطابق سیستم)'], ['light', 'روشن'], ['dark', 'تیره']].map(([k, l]) => `<option value="${k}" ${k === theme ? 'selected' : ''}>${l}</option>`).join('')}</select></label>
    </div>
    <div class="card"><h3>یادآوری هوشمند چطور کار می‌کند؟</h3>
      <div class="small prose">بعد از هر بار حل یک مسئله یا مرور یک لغت، ارزیابی خودت را ثبت کن:
• «نتونستم» ← فردا دوباره
• «سخت بود» ← فاصله کمی بیشتر می‌شود
• «حل کردم» ← بار اول ۳ روز بعد، بعد ~۸، ~۲۰، ~۵۰ روز…
• «خیلی راحت» ← فاصله بیشتر و پیشنهاد «فقط مرور»
هر وقت خواستی، تاریخ یادآوری یا نوع کار بعدی (حل مجدد / فقط مرور / مسلط شدم) را دستی انتخاب کن.</div></div>
    ${PWA ? '' : `<div class="card"><h3>خروج</h3><p class="small muted" style="margin-top:0">بستن پنجره برنامه را هم می‌بندد. اگر برنامه در مرورگر پیش‌فرض باز شده، از این دکمه استفاده کن.</p>${btn('quit', 'بستن کامل برنامه', '', 'danger')}</div>`}
  </div>`);
}
const syncBadge = st => { const [l, c] = SYNC_STATE[st.state] || SYNC_STATE.idle; return `<span class="sync-badge s-${c}">${esc(st.pending && st.state === 'ok' ? 'در انتظار ارسال…' : l)}</span>`; };
ACT['sync-save'] = async (d, el) => {
  const f = new FormData($('#sync-form'));
  el.disabled = true;
  try {
    const st = await POST('/api/sync/config', { repo: f.get('repo'), token: f.get('token'), path: f.get('path') });
    syncStatus = st; renderSync();
    toast('اتصال به GitHub برقرار شد ✓');
    setTimeout(pollSync, 1500);
    rerender();
  } finally { el.disabled = false; }
};
ACT['sync-now'] = async () => { syncStatus = await POST('/api/sync/now'); renderSync(); setTimeout(pollSync, 800); };
ACT['sync-off'] = async () => { if (await confirmBox('اتصال به GitHub قطع شود؟ داده‌های این دستگاه سر جایش می‌ماند.', 'قطع اتصال')) { syncStatus = await POST('/api/sync/disconnect'); renderSync(); rerender(); } };
ACT['export-json'] = async () => {
  const data = await GET('/api/export');
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([JSON.stringify(data, null, 1)], { type: 'application/json' }));
  a.download = `hadaf-backup-${todayISO()}.json`; a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 5000);
};

// ---------------------------------------------------------------- sync indicator
let syncStatus = null, syncVersion = null;
function renderSync() {
  const box = $('#sync'); if (!box) return;
  const st = syncStatus;
  if (!st || !st.connected) { box.innerHTML = ''; return; }
  const [label, cls] = SYNC_STATE[st.state] || SYNC_STATE.idle;
  const pend = st.pending && st.state !== 'syncing';
  box.innerHTML = `<button class="sync-btn s-${pend && cls === 'ok' ? 'warn' : cls}" data-act="sync-now" title="${esc(pend && cls === 'ok' ? 'در انتظار ارسال' : label)}${st.error ? ' — ' + esc(st.error) : ''}">${icon('sync')}<span>${pend && cls === 'ok' ? 'ارسال…' : cls === 'ok' ? 'همگام' : cls === 'busy' ? 'همگام‌سازی…' : cls === 'warn' ? 'آفلاین' : 'خطا'}</span></button>`;
}
async function pollSync() {
  try {
    const st = await GET('/api/sync/status');
    syncStatus = st; renderSync();
    if (syncVersion !== null && st.version !== syncVersion) {
      goalCache = null;
      refreshCounts(); loadTimer().catch(() => { });
      if (!modal.open) rerender();
    }
    syncVersion = st.version;
  } catch { }
}

ACT['theme'] = (d, el) => { localStorage.setItem('theme', el.value); applyTheme(); };
ACT['open-folder'] = () => POST('/api/open-folder');
ACT['quit'] = async () => { if (await confirmBox('برنامه بسته شود؟', 'بستن')) { await POST('/api/quit'); document.body.innerHTML = '<div class="empty" style="padding-top:20vh"><div class="big">👋</div>برنامه بسته شد. می‌توانی این پنجره را ببندی.</div>'; window.close(); } };

// ---------------------------------------------------------------- router
const ROUTES = [
  [/^today$/, pageToday, 'today'], [/^goals$/, pageGoals, 'goals'],
  [/^algorithms$/, pageAlgos, 'algorithms'], [/^algorithms\/(\d+)$/, pageAlgo, 'algorithms'],
  [/^books$/, pageBooks, 'books'], [/^books\/(\d+)$/, pageBook, 'books'],
  [/^courses$/, pageCourses, 'courses'], [/^courses\/(\d+)$/, pageCourse, 'courses'],
  [/^language$/, pageLanguage, 'language'], [/^language\/(\d+)$/, pageClass, 'language'],
  [/^vocab$/, pageVocab, 'vocab'], [/^log$/, pageLog, 'log'], [/^settings$/, pageSettings, 'settings'],
];
let currentSection = 'today', lastHash = '';
async function route(keepScroll) {
  const h = (location.hash || '#/today').slice(2);
  for (const [re, fn, sec] of ROUTES) {
    const m = h.match(re);
    if (!m) continue;
    const changed = h !== lastHash;
    if (changed && sec === 'vocab') flash = null;
    currentSection = sec; lastHash = h;
    renderNav(sec);
    const scroll = $('#view').scrollTop;
    try { await fn({ id: m[1] }); } catch (err) { view(`<div class="card">${empty('خطا: ' + esc(err.message), '⚠️')}</div>`); }
    $('#view').scrollTop = keepScroll === true && !changed ? scroll : 0;
    return;
  }
  location.hash = '#/today';
}
window.addEventListener('hashchange', () => route());

// ---------------------------------------------------------------- boot
applyTheme();
matchMedia('(prefers-color-scheme: dark)').addEventListener('change', applyTheme);
const beat = () => PWA ? Promise.resolve() : POST('/api/heartbeat').catch(() => { });
if (PWA) {
  document.documentElement.classList.add('pwa');
  if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js').catch(() => { });
} else {
  beat(); setInterval(beat, 10000);
  window.addEventListener('pagehide', () => { try { navigator.sendBeacon('/api/bye'); } catch { } });
}
document.addEventListener('visibilitychange', () => { if (!document.hidden) { beat(); refreshCounts(); pollSync(); } });
pollSync(); setInterval(pollSync, 4000);
$('#side-foot').textContent = 'هدف · نسخه ۱.۱';
loadTimer().catch(() => renderTimer());
refreshCounts();
route();
