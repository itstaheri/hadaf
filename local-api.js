'use strict';
/* Hadaf phone app: the same API as the desktop app (api.go), running in the
   browser over tables kept in IndexedDB, plus GitHub sync (syncmgr.go).
   All reads come from local data; GitHub is only a copy. */
(function (G) {
  const SYNC_TABLES = ['goals', 'tasks', 'problems', 'problem_attempts', 'books', 'reading_sessions', 'courses',
    'course_units', 'lang_classes', 'lang_sessions', 'vocab', 'study_log'];
  const APP_VERSION = '1.1.0';

  // columns with defaults (schema.go)
  const SCHEMA = {
    goals: { id: null, title: null, description: '', target_date: null, color: '#0f766e', status: 'active', created_at: null },
    tasks: { id: null, title: null, notes: '', goal_id: null, due_date: null, priority: 2, status: 'todo', created_at: null, done_at: null },
    problems: { id: null, title: null, url: '', platform: 'LeetCode', difficulty: 'Medium', topics: '', goal_id: null, notes: '', solution: '', status: 'learning', ease: 250, interval_days: 0, next_review: null, next_action: 'resolve', attempts_count: 0, last_attempt: null, last_rating: null, created_at: null },
    problem_attempts: { id: null, problem_id: null, date: null, rating: null, minutes: 0, notes: '', created_at: null },
    books: { id: null, title: null, author: '', total_pages: 0, current_page: 0, status: 'reading', goal_id: null, summary: '', started_at: null, finished_at: null, created_at: null },
    reading_sessions: { id: null, book_id: null, date: null, from_page: 0, to_page: 0, minutes: 0, summary: '', created_at: null },
    courses: { id: null, title: null, kind: 'course', platform: '', url: '', instructor: '', status: 'active', goal_id: null, notes: '', created_at: null },
    course_units: { id: null, course_id: null, position: 0, title: null, duration_min: 0, done: 0, done_at: null, notes: '' },
    lang_classes: { id: null, title: null, teacher: '', schedule: '', level: '', goal_id: null, notes: '', created_at: null },
    lang_sessions: { id: null, class_id: null, number: 0, date: null, minutes: 0, learned: '', homework: '', homework_done: 0, weak_points: '', notes: '', created_at: null },
    vocab: { id: null, class_id: null, word: null, meaning: '', example: '', ease: 250, interval_days: 0, next_review: null, reviews: 0, created_at: null },
    study_log: { id: null, date: null, kind: null, ref_id: null, minutes: 0, note: '', source: '', source_id: null, created_at: null },
  };
  const INT_COLS = new Set(['id', 'goal_id', 'problem_id', 'book_id', 'course_id', 'class_id', 'ref_id', 'source_id', 'priority',
    'ease', 'interval_days', 'attempts_count', 'minutes', 'total_pages', 'current_page', 'from_page', 'to_page', 'position',
    'duration_min', 'done', 'number', 'homework_done', 'reviews']);
  const NOT_NULL = {
    goals: ['title'], tasks: ['title'], problems: ['title'], problem_attempts: ['problem_id'], books: ['title'],
    reading_sessions: ['book_id'], courses: ['title'], course_units: ['course_id', 'title'], lang_classes: ['title'],
    lang_sessions: ['class_id'], vocab: ['word'], study_log: ['date', 'kind'],
  };
  // foreign keys: [child table, column, parent table, on delete]
  const FKS = [
    ['tasks', 'goal_id', 'goals', 'null'], ['problems', 'goal_id', 'goals', 'null'], ['books', 'goal_id', 'goals', 'null'],
    ['courses', 'goal_id', 'goals', 'null'], ['lang_classes', 'goal_id', 'goals', 'null'],
    ['problem_attempts', 'problem_id', 'problems', 'cascade'], ['reading_sessions', 'book_id', 'books', 'cascade'],
    ['course_units', 'course_id', 'courses', 'cascade'], ['lang_sessions', 'class_id', 'lang_classes', 'cascade'],
    ['vocab', 'class_id', 'lang_classes', 'null'],
  ];
  // study_log rows that belong to another row (schema.go triggers)
  const LOG_SOURCE = { problem_attempts: 'attempt', reading_sessions: 'reading', course_units: 'unit', lang_sessions: 'lesson' };

  const desc = f => [f, -1], asc = f => [f, 1], col = c => r => r[c];
  const ENT = {
    goals: { table: 'goals', cols: ['title', 'description', 'target_date', 'color', 'status'], order: [desc(r => r.status === 'active' ? 1 : 0), asc(r => r.target_date ?? '9999'), asc(col('created_at'))], created: true },
    tasks: { table: 'tasks', cols: ['title', 'notes', 'goal_id', 'due_date', 'priority', 'status'], order: [asc(r => r.status === 'done' ? 1 : 0), asc(r => r.due_date ?? '9999'), asc(col('priority')), desc(col('created_at'))], created: true },
    problems: { table: 'problems', cols: ['title', 'url', 'platform', 'difficulty', 'topics', 'goal_id', 'notes', 'solution', 'status', 'next_review', 'next_action'], order: [desc(col('created_at'))], created: true },
    attempts: { table: 'problem_attempts', cols: ['problem_id', 'date', 'rating', 'minutes', 'notes'], parent: 'problem_id', order: [desc(col('date')), desc(col('created_at'))], created: true },
    books: { table: 'books', cols: ['title', 'author', 'total_pages', 'current_page', 'status', 'goal_id', 'summary', 'started_at', 'finished_at'], order: [desc(r => r.status === 'reading' ? 1 : 0), desc(r => r.status === 'want' ? 1 : 0), desc(col('created_at'))], created: true },
    reading: { table: 'reading_sessions', cols: ['book_id', 'date', 'from_page', 'to_page', 'minutes', 'summary'], parent: 'book_id', order: [desc(col('date')), desc(col('created_at'))], created: true },
    courses: { table: 'courses', cols: ['title', 'kind', 'platform', 'url', 'instructor', 'status', 'goal_id', 'notes'], order: [desc(r => r.status === 'active' ? 1 : 0), desc(col('created_at'))], created: true },
    units: { table: 'course_units', cols: ['course_id', 'position', 'title', 'duration_min', 'done', 'notes'], parent: 'course_id', order: [asc(col('position')), asc(col('id'))] },
    classes: { table: 'lang_classes', cols: ['title', 'teacher', 'schedule', 'level', 'goal_id', 'notes'], order: [desc(col('created_at'))], created: true },
    lessons: { table: 'lang_sessions', cols: ['class_id', 'number', 'date', 'minutes', 'learned', 'homework', 'homework_done', 'weak_points', 'notes'], parent: 'class_id', order: [desc(col('date')), desc(col('number')), desc(col('created_at'))], created: true },
    vocab: { table: 'vocab', cols: ['class_id', 'word', 'meaning', 'example', 'next_review'], parent: 'class_id', order: [desc(col('created_at'))], created: true },
    log: { table: 'study_log', cols: ['date', 'kind', 'ref_id', 'minutes', 'note'], order: [desc(col('date')), desc(col('created_at'))], created: true },
  };

  // ------------------------------------------------------------ helpers
  class HttpError extends Error { constructor(code, msg) { super(msg); this.code = code; } }
  const pad = n => String(n).padStart(2, '0');
  const isoDay = d => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
  const today = () => isoDay(new Date());
  const now = () => { const d = new Date(); return `${isoDay(d)} ${pad(d.getHours())}:${pad(d.getMinutes())}:${pad(d.getSeconds())}.${String(d.getMilliseconds()).padStart(3, '0')}`; };
  const validDate = s => {
    if (typeof s !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(s)) return false;
    const [y, m, d] = s.split('-').map(Number), t = new Date(Date.UTC(y, m - 1, d));
    return t.getUTCFullYear() === y && t.getUTCMonth() === m - 1 && t.getUTCDate() === d;
  };
  const addDays = (s, n) => {
    let d;
    if (validDate(s)) { const [y, m, dd] = s.split('-').map(Number); d = new Date(y, m - 1, dd); } else d = new Date();
    d.setDate(d.getDate() + Number(n)); return isoDay(d);
  };
  const toStr = v => v == null ? '' : String(v);
  const toInt = v => {
    if (v == null || v === '' || typeof v === 'object') return 0;
    if (typeof v === 'boolean') return v ? 1 : 0;
    const n = typeof v === 'number' ? v : parseFloat(String(v).trim());
    return Number.isFinite(n) ? Math.trunc(n) : 0;
  };
  const newID = () => {
    const a = new Uint32Array(2); crypto.getRandomValues(a);
    let n = (a[0] & 0x1fffff) * 4294967296 + a[1]; // < 2^53
    if (n < 2 ** 40) n += 2 ** 40;
    return n;
  };
  const randHex = n => { const a = new Uint8Array(n); crypto.getRandomValues(a); return [...a].map(b => b.toString(16).padStart(2, '0')).join(''); };

  // SQLite ordering: NULL < numbers < text
  function cmpVal(a, b) {
    if (a === b) return 0;
    if (a == null) return -1; if (b == null) return 1;
    const na = typeof a === 'number', nb = typeof b === 'number';
    if (na && nb) return a < b ? -1 : 1;
    if (na) return -1; if (nb) return 1;
    return a < b ? -1 : a > b ? 1 : 0;
  }
  const sortBy = (rows, keys) => rows.sort((x, y) => { for (const [f, d] of keys) { const c = cmpVal(f(x), f(y)); if (c) return c * d; } return 0; });

  // value as SQLite would store it in that column
  function coerce(c, v) {
    if (v === undefined || v === null) return null;
    if (typeof v === 'boolean') v = v ? 1 : 0;
    if (typeof v === 'number') {
      if (!Number.isFinite(v)) return null;
      if (!Number.isInteger(v)) v = Number(String(v));
    }
    if (typeof v === 'object') v = JSON.stringify(v);
    if (INT_COLS.has(c)) {
      if (typeof v === 'string' && /^\s*[-+]?(\d+\.?\d*|\.\d+)([eE][-+]?\d+)?\s*$/.test(v)) { const n = Number(v); return Number.isInteger(n) || Math.abs(n) < 1e15 ? n : v; }
      return v;
    }
    return typeof v === 'number' ? String(v) : v;
  }
  // api.go clean(): empty strings for *_id/date columns become NULL
  function clean(c, v) {
    if (typeof v === 'string') {
      const s = v.trim();
      if (s === '' && (c.endsWith('_id') || c.endsWith('date') || c === 'next_review' || c === 'started_at' || c === 'finished_at')) return null;
      if (c === 'title' || c === 'word') return s;
    }
    return v;
  }

  // ------------------------------------------------------------ storage
  let D = null;           // {tables:{name:[rows]}, settings:{}}
  let idx = {};           // table -> Map(id -> row)
  const memoryStore = { data: null };
  function idb() {
    if (!G.indexedDB) return null;
    return new Promise((res, rej) => {
      const r = G.indexedDB.open('hadaf', 1);
      r.onupgradeneeded = () => r.result.createObjectStore('kv');
      r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error);
    });
  }
  let dbp = null;
  async function load() {
    dbp = idb();
    let data = null;
    if (dbp) {
      const db = await dbp;
      data = await new Promise((res, rej) => { const q = db.transaction('kv').objectStore('kv').get('data'); q.onsuccess = () => res(q.result); q.onerror = () => rej(q.error); });
    } else data = memoryStore.data;
    D = data || { tables: {}, settings: {} };
    for (const t of SYNC_TABLES) D.tables[t] = D.tables[t] || [];
    D.settings = D.settings || {};
    reindex();
    try { G.navigator?.storage?.persist?.(); } catch { }
  }
  function reindex() { idx = {}; for (const t of SYNC_TABLES) idx[t] = new Map(D.tables[t].map(r => [r.id, r])); }
  let saving = Promise.resolve();
  function persist() {
    const snap = JSON.parse(JSON.stringify(D));
    saving = saving.then(async () => {
      if (!dbp) { memoryStore.data = snap; return; }
      const db = await dbp;
      await new Promise((res, rej) => { const tx = db.transaction('kv', 'readwrite'); tx.objectStore('kv').put(snap, 'data'); tx.oncomplete = res; tx.onerror = () => rej(tx.error); tx.onabort = () => rej(tx.error); });
    });
    return saving;
  }
  // every API call works on a copy and commits only on success (like a transaction)
  async function txn(fn) {
    const backup = JSON.stringify(D);
    try { const out = fn(); await persist(); return out; }
    catch (e) { D = JSON.parse(backup); reindex(); throw e; }
  }

  const rows = t => D.tables[t];
  const byId = (t, id) => idx[t].get(Number(id)) || null;
  const setting = k => D.settings[k] ?? '';
  const setSetting = (k, v) => { if (v === '' || v == null) delete D.settings[k]; else D.settings[k] = String(v); };

  function insert(t, vals) {
    const r = { ...SCHEMA[t] };
    for (const [c, v] of Object.entries(vals)) { if (!(c in SCHEMA[t])) throw new HttpError(400, `table ${t} has no column named ${c}`); r[c] = coerce(c, v); }
    if (r.id == null) r.id = newID();
    checkRow(t, r);
    if (idx[t].has(r.id)) throw new HttpError(400, `UNIQUE constraint failed: ${t}.id`);
    D.tables[t].push(r); idx[t].set(r.id, r);
    return r;
  }
  function update(t, r, vals) {
    const next = { ...r };
    for (const [c, v] of Object.entries(vals)) next[c] = coerce(c, v);
    checkRow(t, next);
    Object.assign(r, next);
  }
  function checkRow(t, r) {
    for (const c of NOT_NULL[t] || []) if (r[c] == null) throw new HttpError(400, `NOT NULL constraint failed: ${t}.${c}`);
    for (const [ct, c, pt] of FKS) if (ct === t && r[c] != null && !idx[pt].has(r[c])) throw new HttpError(400, 'FOREIGN KEY constraint failed');
  }
  function remove(t, id) {
    const r = idx[t].get(id); if (!r) return;
    D.tables[t] = D.tables[t].filter(x => x !== r); idx[t].delete(id);
    if (LOG_SOURCE[t]) removeWhere('study_log', x => x.source === LOG_SOURCE[t] && x.source_id === id);
    for (const [ct, c, pt, mode] of FKS) {
      if (pt !== t) continue;
      if (mode === 'null') { for (const x of D.tables[ct]) if (x[c] === id) x[c] = null; }
      else for (const x of D.tables[ct].filter(x => x[c] === id)) remove(ct, x.id);
    }
  }
  const removeWhere = (t, f) => { for (const x of D.tables[t].filter(f)) remove(t, x.id); };

  // ------------------------------------------------------------ side effects (api.go)
  function beforeCreate(name, body) {
    if (['reading', 'lessons', 'attempts', 'log'].includes(name) && !validDate(toStr(body.date))) body.date = today();
    if (name === 'lessons' && toInt(body.number) <= 0) body.number = Math.max(0, ...rows('lang_sessions').filter(s => s.class_id === coerce('class_id', body.class_id)).map(s => toInt(s.number))) + 1;
    if (name === 'units' && !('position' in body)) body.position = Math.max(0, ...rows('course_units').filter(u => u.course_id === coerce('course_id', body.course_id)).map(u => toInt(u.position))) + 1;
    if (name === 'books' && (toStr(body.status) === 'reading' || body.status == null) && !('started_at' in body)) body.started_at = today();
    if (name === 'vocab' && !('next_review' in body)) body.next_review = today();
  }
  function syncLog(source, sourceID, date, kind, ref, minutes, note) {
    if (!validDate(date)) date = today();
    removeWhere('study_log', x => x.source === source && x.source_id === sourceID);
    insert('study_log', { date, kind, ref_id: ref, minutes, note, source, source_id: sourceID, created_at: now() });
  }
  function syncBook(bookID) {
    const b = byId('books', bookID); if (!b) return;
    const sess = rows('reading_sessions').filter(s => s.book_id === bookID);
    const maxp = Math.max(0, ...sess.map(s => toInt(s.to_page)));
    const dates = sess.map(s => s.date).filter(d => d != null).sort();
    const first = dates.length ? dates[0] : null;
    const total = toInt(b.total_pages), status = toStr(b.status), started = b.started_at;
    b.current_page = maxp;
    if (first != null && (started == null || toStr(first) < toStr(started))) b.started_at = first;
    if (maxp > 0 && status === 'want') b.status = 'reading';
    if (total > 0 && maxp >= total && status !== 'done') { b.status = 'done'; b.finished_at = today(); }
  }
  function syncProblemCount(pid) {
    const p = byId('problems', pid); if (!p) return;
    const at = rows('problem_attempts').filter(a => a.problem_id === pid);
    p.attempts_count = at.length;
    const ds = at.map(a => a.date).filter(d => d != null).sort();
    p.last_attempt = ds.length ? ds[ds.length - 1] : null;
  }
  function afterWrite(name, id, before) {
    if (name === 'reading') {
      const s = byId('reading_sessions', id); if (!s) return;
      syncLog('reading', id, toStr(s.date), 'book', toInt(s.book_id), toInt(s.minutes), `ص ${toInt(s.from_page)} تا ${toInt(s.to_page)}`);
      syncBook(toInt(s.book_id));
      if (before && toInt(before.book_id) !== toInt(s.book_id)) syncBook(toInt(before.book_id));
    } else if (name === 'units') {
      const u = byId('course_units', id); if (!u) return;
      if (toInt(u.done) === 1) {
        if (u.done_at == null) u.done_at = today();
        syncLog('unit', id, toStr(u.done_at), 'course', toInt(u.course_id), toInt(u.duration_min), toStr(u.title));
      } else { u.done_at = null; removeWhere('study_log', x => x.source === 'unit' && x.source_id === id); }
    } else if (name === 'lessons') {
      const l = byId('lang_sessions', id); if (!l) return;
      syncLog('lesson', id, toStr(l.date), 'language', toInt(l.class_id), toInt(l.minutes), `جلسه ${toInt(l.number)}`);
    } else if (name === 'tasks') {
      const t = byId('tasks', id); if (!t) return;
      if (toStr(t.status) === 'done' && t.done_at == null) t.done_at = now();
      else if (toStr(t.status) !== 'done' && t.done_at != null) t.done_at = null;
    } else if (name === 'books') {
      const b = byId('books', id); if (!b) return;
      if (toStr(b.status) === 'done' && b.finished_at == null) b.finished_at = today();
      if (toStr(b.status) === 'reading' && b.started_at == null) b.started_at = today();
    } else if (name === 'problems') {
      const p = byId('problems', id);
      if (p && toStr(p.status) === 'mastered') { p.next_review = null; p.next_action = 'none'; }
    }
  }

  function schedule(ease, interval, rating, firstGood) {
    if (ease <= 0) ease = 250;
    if (rating === 'again') { ease -= 20; interval = 1; }
    else if (rating === 'hard') { ease -= 15; interval = interval <= 0 ? 1 : Math.max(1, Math.round(interval * 1.2)); }
    else if (rating === 'easy') { ease += 15; interval = interval <= 0 ? firstGood * 2 : Math.round(interval * ease / 100 * 1.3); }
    else interval = interval <= 0 ? firstGood : Math.round(interval * ease / 100);
    ease = Math.min(350, Math.max(130, ease));
    interval = Math.min(365, Math.max(1, interval));
    return [ease, interval];
  }

  // ------------------------------------------------------------ endpoints
  const RATINGS = ['again', 'hard', 'good', 'easy'];
  function ent(name) { const e = ENT[name]; if (!e) throw new HttpError(404, 'unknown entity'); return e; }
  function pid(s) { const n = Number(s); if (!Number.isInteger(n) || n <= 0) throw new HttpError(400, 'invalid id'); return n; }
  const copy = r => r ? { ...r } : r;
  const pick = (r, cols) => Object.fromEntries(cols.map(c => [c, r[c] ?? null]));

  function list(name, q) {
    const e = ent(name);
    let out = rows(e.table);
    const eq = (c, v) => r => r[c] != null && String(r[c]) === String(coerce(c, v));
    if (q.has('parent') && q.get('parent') !== '' && e.parent) out = out.filter(eq(e.parent, q.get('parent')));
    for (const c of e.cols) if (q.has(c) && c !== e.parent) out = out.filter(eq(c, q.get(c)));
    out = sortBy(out.slice(), e.order);
    const l = parseInt(q.get('limit') || '', 10);
    if (l > 0) out = out.slice(0, l);
    return out.map(copy);
  }
  function getOne(name, id) {
    const r = byId(ent(name).table, pid(id));
    if (!r) throw new HttpError(404, 'not found');
    return copy(r);
  }
  function create(name, body) {
    const e = ent(name);
    beforeCreate(name, body);
    const vals = {};
    for (const c of e.cols) if (c in body) vals[c] = clean(c, body[c]);
    if (e.created) vals.created_at = now();
    if (!Object.keys(vals).length) throw new HttpError(400, 'no fields');
    const r = insert(e.table, vals);
    afterWrite(name, r.id, null);
    return copy(r);
  }
  function updateOne(name, id, body) {
    const e = ent(name); id = pid(id);
    const r = byId(e.table, id);
    if (!r) throw new HttpError(404, 'not found');
    const before = copy(r), vals = {};
    for (const c of e.cols) if (c in body) vals[c] = clean(c, body[c]);
    if (Object.keys(vals).length) update(e.table, r, vals);
    afterWrite(name, id, before);
    return copy(byId(e.table, id));
  }
  function removeOne(name, id) {
    const e = ent(name); id = pid(id);
    const before = copy(byId(e.table, id));
    remove(e.table, id);
    if (before) {
      markDeleted(e.table, id);
      if (name === 'reading') syncBook(toInt(before.book_id));
      if (name === 'attempts') syncProblemCount(toInt(before.problem_id));
    }
    return { ok: true };
  }
  function markDeleted(t, id) { setSetting('sync_deleted', (setting('sync_deleted') + ' ' + t + ':' + id).trim()); }

  function attempt(id, body) {
    id = pid(id);
    const p = byId('problems', id);
    if (!p) throw new HttpError(404, 'problem not found');
    const rating = toStr(body.rating);
    if (!RATINGS.includes(rating)) throw new HttpError(400, 'invalid rating');
    let date = toStr(body.date); if (!validDate(date)) date = today();
    const [ease, interval] = schedule(toInt(p.ease), toInt(p.interval_days), rating, 3);
    let next = addDays(date, interval);
    if (validDate(toStr(body.next_review))) next = toStr(body.next_review);
    let action = toStr(body.next_action);
    if (!['resolve', 'review', 'none'].includes(action)) action = rating === 'easy' ? 'review' : 'resolve';
    let status = 'learning', nextVal = next;
    if (action === 'none') { status = 'mastered'; nextVal = null; }
    const minutes = toInt(body.minutes), notes = toStr(body.notes);
    update('problems', p, { ease, interval_days: interval, next_review: nextVal, next_action: action, status, attempts_count: toInt(p.attempts_count) + 1, last_attempt: date, last_rating: rating });
    const a = insert('problem_attempts', { problem_id: id, date, rating, minutes, notes, created_at: now() });
    syncLog('attempt', a.id, date, 'algorithm', id, minutes, toStr(p.title));
    return copy(p);
  }
  function problemStats() {
    const m = new Map(), diff = {}, all = rows('problems');
    for (const p of all) {
      const d = toStr(p.difficulty); diff[d] = (diff[d] || 0) + 1;
      for (let t of toStr(p.topics).split(',')) {
        t = t.trim(); if (!t) continue;
        const k = t.toLowerCase();
        if (!m.has(k)) m.set(k, { topic: t, count: 0, weak: 0, mastered: 0 });
        const a = m.get(k); a.count++;
        if (['again', 'hard'].includes(toStr(p.last_rating))) a.weak++;
        if (toStr(p.status) === 'mastered') a.mastered++;
      }
    }
    const topics = [...m.values()].sort((a, b) => b.count - a.count || (a.topic < b.topic ? -1 : a.topic > b.topic ? 1 : 0));
    return { topics, difficulty: diff, total: all.length };
  }
  const due = (r, t) => r.next_review != null && toStr(r.next_review) <= t;
  function vocabDue() { const t = today(); return sortBy(rows('vocab').filter(v => due(v, t)), [asc(col('next_review')), asc(col('id'))]).slice(0, 100).map(copy); }
  function vocabReview(id, body) {
    id = pid(id);
    const v = byId('vocab', id); if (!v) throw new HttpError(404, 'not found');
    const rating = toStr(body.rating);
    if (!RATINGS.includes(rating)) throw new HttpError(400, 'invalid rating');
    let [ease, interval] = schedule(toInt(v.ease), toInt(v.interval_days), rating, 2);
    let next = addDays(today(), interval);
    if (rating === 'again') { next = today(); interval = 0; }
    update('vocab', v, { ease, interval_days: interval, next_review: next, reviews: toInt(v.reviews) + 1 });
    return { ok: true, next_review: next };
  }
  function unitsBulk(body) {
    const cid = toInt(body.course_id);
    if (cid <= 0) throw new HttpError(400, 'course_id required');
    let p = Math.max(0, ...rows('course_units').filter(u => u.course_id === cid).map(u => toInt(u.position)));
    let added = 0;
    for (let line of toStr(body.lines).split('\n')) {
      line = line.trim(); if (!line) continue;
      let dur = 0;
      const i = line.lastIndexOf('|');
      if (i > 0) { const s = line.slice(i + 1).trim(); if (/^[-+]?\d+$/.test(s)) { dur = parseInt(s, 10); line = line.slice(0, i).trim(); } }
      p++; added++;
      insert('course_units', { course_id: cid, position: p, title: line, duration_min: dur });
    }
    if (!added) throw new HttpError(400, 'no lines');
    return { ok: true, added };
  }
  function latestLesson(classID) {
    return sortBy(rows('lang_sessions').filter(s => s.class_id === classID), [desc(col('date')), desc(col('number'))])[0];
  }
  const openHomework = () => rows('lang_sessions').filter(s => s.homework !== '' && s.homework != null && toInt(s.homework_done) === 0 && latestLesson(s.class_id) === s);
  function dashboard() {
    const t = today(), out = { today: t };
    const P = rows('problems');
    out.due_problems = sortBy(P.filter(p => p.status !== 'mastered' && due(p, t)), [asc(col('next_review')), asc(col('id'))]).slice(0, 30)
      .map(p => pick(p, ['id', 'title', 'difficulty', 'topics', 'url', 'next_review', 'next_action', 'last_rating', 'attempts_count']));
    out.upcoming_problems = sortBy(P.filter(p => p.status !== 'mastered' && p.next_review != null && toStr(p.next_review) > t), [asc(col('next_review'))]).slice(0, 5)
      .map(p => pick(p, ['id', 'title', 'next_review', 'next_action']));
    const t2 = addDays(t, 2);
    out.tasks = sortBy(rows('tasks').filter(x => x.status !== 'done' && (x.due_date == null || toStr(x.due_date) <= t2)),
      [asc(r => r.due_date == null ? 1 : 0), asc(col('due_date')), asc(col('priority'))]).slice(0, 30)
      .map(x => { const g = x.goal_id != null ? byId('goals', x.goal_id) : null; return { ...x, goal_title: g ? g.title : null, goal_color: g ? g.color : null }; });
    out.homework = sortBy(openHomework(), [desc(col('date'))]).map(s => ({ ...pick(s, ['id', 'class_id', 'number', 'date', 'homework', 'weak_points']), class_title: byId('lang_classes', s.class_id)?.title ?? null }));
    out.reading = sortBy(rows('books').filter(b => b.status === 'reading'), [desc(col('created_at'))]).slice(0, 6).map(b => pick(b, ['id', 'title', 'author', 'total_pages', 'current_page']));
    out.courses = sortBy(rows('courses').filter(c => c.status === 'active'), [desc(col('created_at'))]).slice(0, 6).map(c => {
      const us = rows('course_units').filter(u => u.course_id === c.id);
      const nx = sortBy(us.filter(u => toInt(u.done) === 0), [asc(col('position'))])[0];
      return { ...pick(c, ['id', 'title', 'kind', 'platform']), total: us.length, done: us.filter(u => toInt(u.done) === 1).length, next_unit: nx ? nx.title : null, next_unit_id: nx ? nx.id : null };
    });
    const cnt = (tb, f) => rows(tb).filter(f).length;
    out.goals = sortBy(rows('goals').filter(g => g.status === 'active'), [asc(r => r.target_date ?? '9999'), asc(col('id'))]).map(g => ({
      ...g, tasks_total: cnt('tasks', x => x.goal_id === g.id), tasks_done: cnt('tasks', x => x.goal_id === g.id && x.status === 'done'),
      problems: cnt('problems', x => x.goal_id === g.id), books: cnt('books', x => x.goal_id === g.id), courses: cnt('courses', x => x.goal_id === g.id),
    }));
    out.vocab_due = cnt('vocab', v => due(v, t));
    out.mastered = cnt('problems', p => p.status === 'mastered');
    out.problems_total = P.length;
    const group = (from, key) => {
      const m = new Map();
      for (const l of rows('study_log')) {
        if (!(toStr(l.date) >= from)) continue;
        const k = l[key]; if (!m.has(k)) m.set(k, { [key]: k, minutes: null, items: 0 });
        const a = m.get(k); a.items++; if (l.minutes != null) a.minutes = (a.minutes || 0) + Number(l.minutes);
      }
      return [...m.values()];
    };
    out.activity = sortBy(group(addDays(t, -181), 'date'), [asc(col('date'))]);
    out.week = group(addDays(t, -6), 'kind');
    const active = new Set(out.activity.map(d => d.date));
    let streak = 0, cur = active.has(t) ? t : addDays(t, -1);
    while (active.has(cur)) { streak++; cur = addDays(cur, -1); }
    out.streak = streak;
    return out;
  }
  function counts() {
    const t = today();
    return {
      problems: rows('problems').filter(p => p.status !== 'mastered' && due(p, t)).length,
      vocab: rows('vocab').filter(v => due(v, t)).length,
      tasks: rows('tasks').filter(x => x.status !== 'done' && x.due_date != null && toStr(x.due_date) <= t).length,
      homework: openHomework().length,
    };
  }
  function loadTimer() { try { const t = JSON.parse(setting('timer')); return t && t.started ? t : null; } catch { return null; } }
  const unix = () => Math.floor(Date.now() / 1000);
  function timerStart(body) {
    const t = { kind: toStr(body.kind) || 'other', ref_id: toInt(body.ref_id), label: toStr(body.label), started: unix() };
    setSetting('timer', JSON.stringify(t));
    return { running: true, timer: t, now: t.started };
  }
  function timerStop(body) {
    const t = loadTimer(); setSetting('timer', '');
    if (!t) return { minutes: 0 };
    const minutes = Math.floor((unix() - t.started + 30) / 60);
    const save = !body || body.save !== false;
    if (save && minutes > 0) {
      let note = t.label;
      if (toStr(body && body.note)) note = (note + ' — ' + toStr(body.note)).trim();
      insert('study_log', { date: today(), kind: t.kind, ref_id: t.ref_id, minutes, note, source: 'timer', created_at: now() });
    }
    return { minutes, saved: save && minutes > 0 };
  }

  // ------------------------------------------------------------ GitHub sync (mirrors github.go / syncmgr.go)
  const errOffline = 'offline', errAuth = 'auth', errBusy = 'busy';
  class SyncError extends Error { constructor(kind, msg) { super(msg || kind); this.kind = kind; } }
  const apiBase = () => G.HADAF_GITHUB_API || 'https://api.github.com';
  const b64enc = str => { const b = new TextEncoder().encode(str); let s = ''; for (let i = 0; i < b.length; i += 0x8000) s += String.fromCharCode.apply(null, b.subarray(i, i + 0x8000)); return btoa(s); };
  const b64dec = s => new TextDecoder().decode(Uint8Array.from(atob(s.replace(/\s/g, '')), c => c.charCodeAt(0)));
  function gh(repo, token, path) {
    path = path || 'hadaf-data.json';
    const url = `${apiBase()}/repos/${repo}/contents/${path.split('/').map(encodeURIComponent).join('/')}`;
    async function call(method, u, accept, body) {
      let res;
      try {
        res = await fetch(u, { method, cache: 'no-store', headers: { Authorization: 'Bearer ' + token, Accept: accept, 'X-GitHub-Api-Version': '2022-11-28', ...(body ? { 'Content-Type': 'application/json' } : {}) }, body: body ? JSON.stringify(body) : undefined });
      } catch { throw new SyncError(errOffline); }
      let text;
      try { text = await res.text(); } catch { throw new SyncError(errOffline); }
      if (res.status === 401 || res.status === 403) throw new SyncError(errAuth, 'GitHub token is invalid or has no access to the repository');
      if (res.status >= 500) throw new SyncError(errOffline);
      return { code: res.status, text };
    }
    return {
      async fetch() {
        const r = await call('GET', url, 'application/vnd.github+json');
        if (r.code === 404) {
          const r2 = await call('GET', `${apiBase()}/repos/${repo}`, 'application/vnd.github+json');
          if (r2.code === 404) throw new SyncError('error', `repository ${repo} not found (check the name and the token's access)`);
          return null;
        }
        if (r.code !== 200) throw new SyncError('error', `GitHub error ${r.code}: ${r.text.slice(0, 200)}`);
        const meta = JSON.parse(r.text);
        if (meta.encoding === 'base64' && meta.content) return { sha: meta.sha, data: b64dec(meta.content) };
        const raw = await call('GET', url, 'application/vnd.github.raw+json');
        if (raw.code !== 200) throw new SyncError('error', `GitHub error ${raw.code}`);
        return { sha: meta.sha, data: raw.text };
      },
      async put(data, sha, message) {
        const body = { message, content: b64enc(data) };
        if (sha) body.sha = sha;
        const r = await call('PUT', url, 'application/vnd.github+json', body);
        if (r.code === 409 || r.code === 422) throw new SyncError(errBusy);
        if (r.code !== 200 && r.code !== 201) throw new SyncError('error', `GitHub error ${r.code}: ${r.text.slice(0, 200)}`);
      },
    };
  }

  function mergeDeleted(remote) {
    const out = [...new Set([...(remote || []), ...setting('sync_deleted').split(/\s+/)].filter(Boolean))];
    return out.slice(-5000);
  }
  function exportSnapshot(remoteDeleted) {
    const s = { format: 'hadaf-sync', version: 1, device: device(), saved_at: Date.now(), tables: {}, deleted: mergeDeleted(remoteDeleted) };
    for (const t of SYNC_TABLES) s.tables[t] = sortBy(rows(t).slice(), [asc(col('id'))]).map(r => Object.fromEntries(Object.keys(r).sort().map(k => [k, r[k]])));
    return s;
  }
  function encodeSnapshot(s) {
    const head = JSON.stringify({ format: s.format, version: s.version, device: s.device, saved_at: s.saved_at, deleted: s.deleted || [] });
    return head.slice(0, -1) + ',"tables":{' + SYNC_TABLES.map(t => '\n' + JSON.stringify(t) + ':[' + s.tables[t].map(r => '\n' + JSON.stringify(r)).join(',') + ']').join(',') + '\n}}\n';
  }
  function decodeSnapshot(text) {
    let s;
    try { s = JSON.parse(text); } catch (e) { throw new SyncError('error', 'invalid data file: ' + e.message); }
    if (!s || s.format !== 'hadaf-sync' || !s.tables) throw new SyncError('error', 'invalid data file: not a Hadaf file');
    return s;
  }
  const localHasData = () => SYNC_TABLES.some(t => rows(t).length > 0);
  function snapRow(t, r) {
    const out = { ...SCHEMA[t] };
    for (const c of Object.keys(SCHEMA[t])) if (c in r) out[c] = coerce(c, r[c]);
    return out;
  }
  function replaceLocal(s) {
    for (const t of SYNC_TABLES) D.tables[t] = (s.tables[t] || []).filter(r => r && r.id != null).map(r => snapRow(t, r));
    reindex();
  }
  function combineLocal(s) {
    const deleted = new Set(mergeDeleted(s.deleted));
    for (const k of s.deleted || []) {   // entries another device deleted
      const i = k.lastIndexOf(':'), t = k.slice(0, i), id = Number(k.slice(i + 1));
      if (idx[t] && idx[t].has(id)) { D.tables[t] = D.tables[t].filter(x => x.id !== id); idx[t].delete(id); }
    }
    for (const t of SYNC_TABLES) for (const r of s.tables[t] || []) {
      if (!r || r.id == null) continue;
      const row = snapRow(t, r);
      if (deleted.has(t + ':' + row.id) || idx[t].has(row.id)) continue;
      D.tables[t].push(row); idx[t].set(row.id, row);
    }
    // what ON DELETE and the study_log triggers would have done (sync.go orphanCleanup)
    for (const [ct, c, pt, mode] of FKS) {
      if (mode === 'cascade') D.tables[ct] = D.tables[ct].filter(x => idx[pt].has(x[c]));
      else for (const x of D.tables[ct]) if (x[c] != null && !idx[pt].has(x[c])) x[c] = null;
    }
    reindex();
    for (const [t, src] of Object.entries(LOG_SOURCE)) D.tables.study_log = D.tables.study_log.filter(x => x.source !== src || idx[t].has(x.source_id));
    reindex();
  }
  function device() {
    let id = setting('device_id');
    if (!id) { id = 'phone-' + randHex(3); setSetting('device_id', id); persist(); }
    return id;
  }

  const S = { running: false, again: false, seq: 0, state: 'idle', lastSync: null, lastErr: '', version: 0, timer: null };
  const configured = () => !!(setting('gh_repo') && setting('gh_token'));
  const dirty = () => setting('sync_dirty') === '1';
  const debounceMs = () => G.HADAF_SYNC_DEBOUNCE_MS || 3000;
  function changed() {
    S.seq++;
    setSetting('sync_dirty', '1');
    clearTimeout(S.timer);
    S.timer = setTimeout(run, debounceMs());
  }
  async function run() {
    if (S.running) { S.again = true; return; }
    S.running = true; S.state = 'syncing';
    for (; ;) {
      let err = null;
      try { await syncOnce(); } catch (e) { err = e; }
      if (!err) { S.state = 'ok'; S.lastErr = ''; S.lastSync = new Date(); }
      else if (err.kind === errOffline) { S.state = 'offline'; S.lastErr = ''; }
      else if (err.kind === 'config') { S.state = 'not_connected'; S.lastErr = ''; }
      else if (err.kind === errAuth) { S.state = 'auth'; S.lastErr = err.message; }
      else { S.state = 'error'; S.lastErr = err.message; }
      if (S.again && !err) { S.again = false; S.state = 'syncing'; continue; }
      S.again = false; S.running = false;
      return;
    }
  }
  async function syncOnce() {
    for (let attempt = 0; ; attempt++) {
      try { return await syncStep(); }
      catch (e) { if (e.kind !== errBusy || attempt === 2) throw e; }
    }
  }
  async function syncStep() {
    if (!configured()) throw new SyncError('config');
    const g = gh(setting('gh_repo'), setting('gh_token'), setting('gh_path'));
    const seq = S.seq, base = Number(setting('sync_base')) || 0;
    const remote = await g.fetch();
    let snap = null;
    if (remote) {
      try { snap = decodeSnapshot(remote.data); }
      catch (e) { if (!dirty()) throw e; snap = null; } // a bad file never touches local data
    }
    let upload = dirty();
    if (snap == null) upload = upload || localHasData();
    else if (snap.saved_at > base && (upload || (base === 0 && localHasData()))) {
      combineLocal(snap); await persist(); S.version++; upload = true;
    } else if (snap.saved_at > base) {
      await keepBackup();
      if (S.seq !== seq || dirty()) return; // a save just happened: it is combined next round
      replaceLocal(snap); setSetting('sync_base', String(snap.saved_at)); await persist(); S.version++;
    }
    if (!upload) return;
    const out = exportSnapshot(snap ? snap.deleted : []);
    await g.put(encodeSnapshot(out), remote ? remote.sha : '', 'Hadaf: save from ' + out.device); // busy: start over
    setSetting('sync_base', String(out.saved_at));
    if (S.seq === seq) { setSetting('sync_dirty', ''); setSetting('sync_deleted', ''); }
    await persist();
  }
  // a copy of local data before it is replaced (kept in IndexedDB, last 5)
  async function keepBackup() {
    if (!dbp) return;
    const db = await dbp, copyOf = JSON.parse(JSON.stringify(D.tables));
    await new Promise(res => {
      const tx = db.transaction('kv', 'readwrite'), st = tx.objectStore('kv');
      const q = st.get('backups');
      q.onsuccess = () => { const list = (q.result || []).concat([{ at: now(), tables: copyOf }]).slice(-5); st.put(list, 'backups'); };
      tx.oncomplete = res; tx.onerror = res;
    });
  }
  function status() {
    return {
      platform: 'phone', state: configured() ? S.state : 'not_connected', connected: configured(), pending: dirty(),
      version: S.version, error: S.lastErr, repo: setting('gh_repo'), path: setting('gh_path'),
      ...(S.lastSync ? { last_sync: S.lastSync.toISOString() } : {}),
    };
  }
  async function syncConfig(body) {
    let repo = toStr(body.repo).trim().replace(/^\/+|\/+$/g, '').replace(/^https:\/\/github\.com\//, '').replace(/^github\.com\//, '');
    if ((repo.match(/\//g) || []).length !== 1) throw new HttpError(400, 'repository must look like owner/name');
    const token = toStr(body.token).trim() || setting('gh_token');
    const path = toStr(body.path).trim().replace(/^\/+|\/+$/g, '');
    try { await gh(repo, token, path).fetch(); }
    catch (e) { if (e.kind !== errOffline) throw new HttpError(400, e.message); }
    if (repo !== setting('gh_repo') || path !== setting('gh_path')) setSetting('sync_base', '');
    setSetting('gh_repo', repo); setSetting('gh_token', token); setSetting('gh_path', path);
    await persist();
    run();
    await new Promise(r => setTimeout(r, 50));
    return status();
  }
  let lastPull = 0;
  function startLoops() {
    const retry = G.HADAF_SYNC_RETRY_MS || 20000;
    setInterval(() => {
      if (!configured()) return;
      const visible = !G.document || G.document.visibilityState === 'visible';
      if (dirty() || S.state === 'offline' || S.state === 'error' || (visible && Date.now() - lastPull > 180000)) { lastPull = Date.now(); run(); }
    }, retry);
    G.addEventListener?.('online', () => configured() && run());
    G.document?.addEventListener('visibilitychange', () => { if (G.document.visibilityState === 'visible' && configured()) { lastPull = Date.now(); run(); } });
  }

  // ------------------------------------------------------------ router
  const isDataWrite = (m, p) => m !== 'GET' && ['/api/e/', '/api/problems/', '/api/vocab/', '/api/units/', '/api/timer/stop'].some(x => p.startsWith(x));
  async function handle(method, fullPath, body) {
    const u = new URL(fullPath, 'http://local');
    const p = u.pathname, q = u.searchParams;
    body = body == null ? {} : JSON.parse(JSON.stringify(body));
    let m;
    const R = (re) => (m = p.match(re));
    if (method === 'GET') {
      if (p === '/api/ping') return { app: 'hadaf' };
      if (p === '/api/info') return { version: APP_VERSION, db_path: 'IndexedDB (روی همین گوشی)', data_dir: '', sqlite: '—', platform: 'phone' };
      if (p === '/api/dashboard') return dashboard();
      if (p === '/api/counts') return counts();
      if (p === '/api/timer') { const t = loadTimer(); return t ? { running: true, timer: t, now: unix() } : { running: false }; }
      if (p === '/api/problems/stats') return problemStats();
      if (p === '/api/vocab/due') return vocabDue();
      if (p === '/api/sync/status') return status();
      if (p === '/api/export') return exportSnapshot();
      if (R(/^\/api\/e\/([a-z]+)$/)) return list(m[1], q);
      if (R(/^\/api\/e\/([a-z]+)\/([^/]+)$/)) return getOne(m[1], m[2]);
    }
    if (method === 'POST') {
      if (['/api/heartbeat'].includes(p)) return { ok: true };
      if (p === '/api/sync/now') { run(); await new Promise(r => setTimeout(r, 50)); return status(); }
      if (p === '/api/sync/config') return syncConfig(body);
      if (p === '/api/sync/disconnect') { setSetting('gh_token', ''); await persist(); return status(); }
      if (p === '/api/timer/start') return txn(() => timerStart(body));
    }
    let fn = null;
    if (method === 'POST' && R(/^\/api\/e\/([a-z]+)$/)) { const n = m[1]; fn = () => create(n, body); }
    else if (method === 'PUT' && R(/^\/api\/e\/([a-z]+)\/([^/]+)$/)) { const [n, id] = [m[1], m[2]]; fn = () => updateOne(n, id, body); }
    else if (method === 'DELETE' && R(/^\/api\/e\/([a-z]+)\/([^/]+)$/)) { const [n, id] = [m[1], m[2]]; fn = () => removeOne(n, id); }
    else if (method === 'POST' && R(/^\/api\/problems\/([^/]+)\/attempt$/)) { const id = m[1]; fn = () => attempt(id, body); }
    else if (method === 'POST' && R(/^\/api\/vocab\/([^/]+)\/review$/)) { const id = m[1]; fn = () => vocabReview(id, body); }
    else if (method === 'POST' && p === '/api/units/bulk') fn = () => unitsBulk(body);
    else if (method === 'POST' && p === '/api/timer/stop') fn = () => timerStop(body);
    if (!fn) throw new HttpError(404, '404 page not found');
    const out = await txn(() => {
      const r = fn();
      if (isDataWrite(method, p)) changed();
      return r;
    });
    return out;
  }

  let ready = null;
  const LocalApi = {
    init() { if (!ready) ready = load().then(() => { startLoops(); if (configured()) run(); }); return ready; },
    async call(method, path, body) {
      await LocalApi.init();
      try { return JSON.parse(JSON.stringify(await handle(method, path, body)) ?? 'null'); }
      catch (e) { if (e instanceof HttpError) { const err = new Error(e.message); err.status = e.code; throw err; } throw e; }
    },
  };
  G.LocalApi = LocalApi;
})(typeof window !== 'undefined' ? window : globalThis);
