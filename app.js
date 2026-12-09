/* Ossatura — app.js (Phase 0 shell). Renders only into #view. */
'use strict';
const VERSION = '0.2.0';
const $ = s => document.querySelector(s);
const en = s => `<bdi>${esc(s)}</bdi>`;                       // isolate Latin inside Arabic
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const fmtT = m => { const d = new Date(m * 60000); return d.toLocaleDateString('en-GB', { day: '2-digit', month: 'short' }) + ' ' + d.toTimeString().slice(0, 5); };

/* ---------- curriculum map (content arrives from Phase 2) ---------- */
const SECTIONS = [
  { id: 'A', name: 'Nervi Studio', ar: 'نيرفي: المعماري اللي بيصمم بالإنشاء', units: ['Structural intuition — no numbers', 'Ferrocemento & prefabrication', 'Isostatic ribs & corrugation', 'Works I — 1930–1945', 'Works II — Turin & Rome', 'Works III — International', 'The Nervi method', 'Unit exams'] },
  { id: 'B', name: 'Shells & Lightweight', ar: 'أساتذة القشريات والإنشاء الخفيف', units: ['Eduardo Torroja', 'Félix Candela', 'Heinz Isler', 'Frei Otto', 'Maillart · Musmeci · Morandi', 'Compare the masters'] },
  { id: 'C', name: 'Design Thinking', ar: 'التفكير التصميمي المعماري', units: ['Parti & concept', 'Space, sequence, threshold', 'Light', 'Served / servant · plan–section', 'Tectonics & material', 'The 10-lens analysis'] },
  { id: 'D', name: 'The Canon', ar: 'الأساتذة من الحداثة لحد ٢٠٠٠', units: ['Modern masters', 'Italian modernism', 'Post-war & postmodern', 'High-tech', 'Recognition layer'] },
  { id: 'E', name: 'Practice Now', ar: 'الشركات الشغالة دلوقتي', units: ['UK', 'Netherlands & Belgium', 'Scandinavia', 'Switzerland & Austria', 'Germany & France', 'Iberia & Ireland', 'Italy', 'Beyond Europe', 'Engineering firms', 'Firm family tree', 'Interview mode'] },
  { id: 'F', name: 'Design Studio', ar: 'الاستوديو: صمّم بنفسك', units: ['Daily drills', 'Weekly brief', 'Revisit & compare'] }
];
const NAV = [
  { id: 'home', code: '■', ar: 'لوحة التقدم' },
  { id: 'note', code: '●', ar: 'النوتة الحمرا', dot: true },
  { sep: true },
  ...SECTIONS.map(s => ({ id: 'sec:' + s.id, code: s.id, ar: s.name, en: true })),
  { sep: true },
  { id: 'settings', code: '⚙', ar: 'الإعدادات والنسخ الاحتياطي' }
];

let route = 'home', KEY = null;

/* ---------- key handling (?k=KEY must stay in the URL for the installed app) ---------- */
async function resolveKey() {
  const u = new URL(location.href);
  let k = u.searchParams.get('k');
  const stored = Store.meta().key || (() => { try { return localStorage.getItem('oss_key'); } catch (_) { return null; } })();
  if (!k && stored) { k = stored; u.searchParams.set('k', k); history.replaceState(null, '', u.toString()); }
  if (k && k.length >= 24 && /^[A-Za-z0-9_-]+$/.test(k)) {
    if (k !== Store.meta().key) await Store.setMeta('key', k);
    try { localStorage.setItem('oss_key', k); } catch (_) {}
    return k;
  }
  return null;
}

/* ---------- shell ---------- */
function renderNav() {
  $('#nav').innerHTML = NAV.map(n => n.sep ? '<div class="sep"></div>' :
    `<button data-go="${n.id}" class="${route === n.id || route.startsWith(n.id + ':') ? 'on' : ''}"><span class="code">${esc(n.code)}</span><span>${n.en ? en(n.ar) : esc(n.ar)}</span>${n.dot && typeof Study !== 'undefined' && Study.redCount() ? '<span class="dot"></span>' : ''}</button>`).join('');
}
function go(r) {
  route = r; renderNav(); $('#shell').classList.remove('open');
  const i = r.indexOf(':'), base = i < 0 ? r : r.slice(0, i), arg = i < 0 ? '' : r.slice(i + 1);
  const v = $('#view'), T = h => { $('#title').innerHTML = h; };
  if (base === 'home') { T(en('Dashboard')); v.innerHTML = Study.homeTop() + viewHome(); }
  else if (base === 'note') { T(en('Red Note')); v.innerHTML = Study.viewNote(); }
  else if (base === 'settings') { T(en('Settings')); v.innerHTML = viewSettings(); }
  else if (base === 'sec') { const s = SECTIONS.find(x => x.id === arg); T(en(s.id + ' — ' + s.name)); v.innerHTML = s.id === 'A' ? `<p class="muted">${esc(s.ar)}</p>` + Study.viewSection('A') : viewSection(s); }
  else if (base === 'unit') { const u = Content.unit(arg); T(en(u.id + ' — ' + u.name)); v.innerHTML = Study.viewUnit(arg); }
  else if (base === 'lesson') { const L = Content.lesson(arg); T(en(L.title)); v.innerHTML = Study.viewLesson(arg); }
  else if (base === 'worksheet') { T(en('Worksheet — ' + arg)); v.innerHTML = Study.viewWorksheet(arg); }
  else if (base === 'study') { T(en('Session')); v.innerHTML = arg; }
  scrollTo(0, 0);
}
function runStudy(html) { route = 'study'; renderNav(); $('#title').innerHTML = en('Session'); $('#view').innerHTML = html; scrollTo(0, 0); const t = $('#typed'); if (t) t.focus(); }
function afterAnswer(res) {
  if (!res) return;
  if (res.card !== undefined) return runStudy(res.card);
  if (res.fb === null) return runStudy(Study.next());          // exam: straight to next question
  if (res.fb) { $('#fb').innerHTML = res.fb; const b = $('#fb .btn'); if (b) b.focus(); }
}
function chooseSection(id) {           // ask which part to open before navigating
  const s = SECTIONS.find(x => x.id === id);
  if (id === 'A') return modal(`<header><span>${en('A — Nervi Studio')} · عايز تفتح أنهي جزء؟</span><button class="x" data-close>×</button></header>
    <button class="opt" data-open="sec:A"><b>${en('Overview')}</b><span class="muted small">كل وحدات القسم</span></button>
    ${Content.units().filter(u => u.sec === 'A').map(u => u.ready ? `<button class="opt" data-open="unit:${u.id}"><b class="en">${u.id}</b><span>${en(u.name)}</span></button>` : `<div class="opt muted"><b class="en">${u.id}</b><span>${en(u.name)} · قريبًا</span></div>`).join('')}`);
  modal(`<header><span>${en(s.id + ' — ' + s.name)} · عايز تفتح أنهي جزء؟</span><button class="x" data-close>×</button></header>
    <button class="opt" data-open="sec:${s.id}"><b>${en('Overview')}</b><span class="muted small">نظرة عامة على القسم</span></button>
    ${s.units.map((u, i) => `<button class="opt" data-open="sec:${s.id}"><b class="en">${String(i + 1).padStart(2, '0')}</b><span>${en(u)}</span></button>`).join('')}`);
}
function modal(html) { const m = $('#modal'); m.innerHTML = `<div class="dlg">${html}</div>`; m.hidden = false; }
function closeModal() { $('#modal').hidden = true; }

/* ---------- views ---------- */
const heroSVG = () => {                 // isostatic-rib field (own drawing)
  let p = '';
  for (let i = -6; i <= 18; i++) p += `<path d="M${i * 60} 0 C ${i * 60 + 160} 120, ${i * 60 - 40} 220, ${i * 60 + 140} 360" />`;
  for (let i = -6; i <= 18; i++) p += `<path d="M${i * 60 + 300} 0 C ${i * 60 + 140} 120, ${i * 60 + 340} 220, ${i * 60 + 160} 360" />`;
  return `<svg viewBox="0 0 900 360" preserveAspectRatio="xMidYMid slice" aria-hidden="true"><g fill="none" stroke="#000" stroke-width="1.4">${p}</g></svg>`;
};
function devices() {
  const names = {}, seen = {};
  for (const e of Store.all()) { const d = e[0].split('.')[0]; seen[d] = Math.max(seen[d] || 0, e[1]); if (e[2] === 'device') names[d] = e[3] && e[3].name; }
  return Object.keys(seen).map(d => ({ d, name: names[d] || '—', last: seen[d] }));
}
function viewHome() {
  return `<h3 class="sec"><bdi>Curriculum</bdi></h3>
  <div class="units">${SECTIONS.map(s => `<div class="unit click" data-go="sec:${s.id}"><div class="n">${s.id}</div><div class="t">${en(s.name)}</div><div class="small muted">${esc(s.ar)}</div><span class="lock">${en(s.id === 'A' ? 'A1 ready' : 'Phase 2+')}</span></div>`).join('')}</div>`;
}
function viewSyncTest() {
  const inf = Store.info(), devs = devices();
  const pings = Store.all().filter(e => e[2] === 'ping').slice(-8).reverse();
  const names = Object.fromEntries(devs.map(x => [x.d, x.name]));
  return `<h3 class="sec"><bdi>Sync test</bdi></h3>
  <div class="panel"><p class="small">الأجهزة: ${devs.map(x => en(x.name)).join(' · ')}</p>
    <div class="row"><input id="devName" placeholder="Device name" value="${esc(names[inf.dev] === '—' ? '' : names[inf.dev] || '')}"><button class="btn ghost" data-act="name">احفظ الاسم</button><button class="btn" data-act="ping">نبضة ●</button></div>
    <ul class="list">${pings.map(e => `<li><span>${en(names[e[0].split('.')[0]] || e[0].split('.')[0])}</span><span class="mono muted">${fmtT(e[1])}</span></li>`).join('') || '<li class="muted">لسه مفيش نبضات</li>'}</ul></div>`;
}
function viewSection(s) {
  return `<p class="muted">${esc(s.ar)}</p>
  <div class="units">${s.units.map((u, i) => `<div class="unit"><div class="n">${String(i + 1).padStart(2, '0')}</div><div class="t">${en(u)}</div><span class="lock">${en('coming')}</span></div>`).join('')}</div>`;
}
function viewSettings() {
  const inf = Store.info(), si = Sync.info();
  const link = location.href.split('#')[0];
  return `
  <h3 class="sec" style="margin-top:0">الرابط الشخصي</h3>
  <div class="panel"><p class="small">افتح نفس الرابط ده على الموبايل، وبعدين ${en('Share → Add to Home Screen')}. الرابط ده هو مفتاحك، ماتبعتوش لحد.</p>
    <div class="row"><input id="link" readonly value="${esc(link)}"><button class="btn" data-act="copy">انسخ</button></div></div>
  <h3 class="sec">نسخة احتياطية</h3>
  <div class="panel"><div class="row">
    <button class="btn" data-act="export">صدّر ${en('backup')}</button>
    <label class="btn ghost">استورد ${en('backup')}<input type="file" id="imp" accept=".json,application/json" hidden></label>
  </div><p class="small muted" id="impMsg">الاستيراد بيضيف بس، عمره ما بيمسح حاجة.</p></div>
  ${viewSyncTest()}
  <h3 class="sec"><bdi>Diagnostics</bdi></h3>
  <div class="panel"><ul class="list" style="margin:0">
    <li><span>Device</span><span class="mono">${inf.dev} · seq ${inf.seq}</span></li>
    <li><span>Events</span><span class="mono">${inf.total}</span></li>
    <li><span>Cloud docs / synced events</span><span class="mono">${si.docs} / ${si.synced}</span></li>
    <li><span>IndexedDB</span><span class="mono">${inf.idb ? 'ok' : 'unavailable'}</span></li>
    <li><span>Persistent storage</span><span class="mono">${inf.persisted ? 'granted' : 'not granted'}</span></li>
    <li><span>localStorage mirror</span><span class="mono">${inf.lsTrimmed ? 'trimmed (IDB+cloud hold all)' : 'full'}</span></li>
    <li><span>Last heal</span><span class="mono">${si.lastHeal ? new Date(si.lastHeal).toLocaleString('en-GB') : '—'}</span></li>
    <li><span>Status</span><span class="mono">${esc(Sync.status().state)} ${esc(Sync.status().reason)}</span></li>
    <li><span>Version</span><span class="mono">${VERSION}</span></li>
  </ul><div class="row" style="margin-top:14px"><button class="btn ghost" data-act="heal">${en('Full heal')} الآن</button></div></div>`;
}
function viewSetup() {
  $('#title').innerHTML = en('Setup');
  $('#view').innerHTML = `<section class="hero">${heroSVG()}<h2>OSSATURA</h2><p>أول مرة؟ اعمل مفتاح شخصي، أو الصق الرابط اللي عندك.</p></section>
  <div class="panel"><div class="row"><button class="btn" data-act="newkey">اعمل مفتاح جديد</button></div>
  <p class="small muted">أو الصق الرابط/المفتاح من جهازك التاني:</p>
  <div class="row"><input id="pasteKey" placeholder="https://…?k=…"><button class="btn ghost" data-act="usekey">استخدم</button></div></div>`;
}

/* ---------- actions ---------- */
function download(name, text) {
  const b = new Blob([text], { type: 'application/json' }); const a = document.createElement('a');
  a.href = URL.createObjectURL(b); a.download = name; document.body.appendChild(a); a.click();
  setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 2000);
}
async function act(name, t) {
  const [a, arg] = name.split(':');
  const sres = Study.handle(t, a); if (sres) return afterAnswer(sres);
  if (['next', 'flag', 'order-reset', 'order-done'].includes(a)) return;
  if (a === 'session') return runStudy(Study.start('session'));
  if (a === 'practice-unit') return runStudy(Study.start('unit', { u: arg }));
  if (a === 'practice-lesson') return runStudy(Study.start('lesson', { l: arg }));
  if (a === 'exam') return runStudy(Study.start('exam', { u: arg }));
  if (a === 'placement') return runStudy(Study.start('placement', { u: arg }));
  if (a === 'read') { await Store.add('les', { l: arg }); return runStudy(Study.start('lesson', { l: arg, fresh: true })); }
  if (a === 'copyws') { const t2 = $('#wsText').value; try { await navigator.clipboard.writeText(t2); } catch (_) { const ta = $('#wsText'); ta.hidden = false; ta.select(); document.execCommand('copy'); ta.hidden = true; } return; }
  if (a === 'togglekey') { document.querySelectorAll('.key').forEach(k => k.hidden = !k.hidden); return; }
  if (name === 'ping') { await Store.add('ping', {}); go(route); }
  else if (name === 'name') { const v = $('#devName').value.trim(); if (v) { await Store.add('device', { name: v.slice(0, 30) }); go(route); } }
  else if (name === 'copy') { const i = $('#link'); i.select(); try { await navigator.clipboard.writeText(i.value); } catch (_) { document.execCommand('copy'); } }
  else if (name === 'export') { download(`ossatura-backup-${new Date().toISOString().slice(0, 10)}.json`, JSON.stringify({ app: 'ossatura', v: 1, exported: new Date().toISOString(), events: Store.all() })); }
  else if (name === 'heal') { await Sync.heal(); go(route); }
  else if (name === 'newkey') { const k = Store.rid(32); const u = new URL(location.href); u.searchParams.set('k', k); location.replace(u.toString()); }
  else if (name === 'usekey') {
    const raw = $('#pasteKey').value.trim(); let k = raw;
    try { k = new URL(raw).searchParams.get('k') || raw; } catch (_) {}
    if (k && k.length >= 24) { const u = new URL(location.href); u.searchParams.set('k', k); location.replace(u.toString()); }
  }
}
async function importFile(f) {
  const msg = $('#impMsg');
  try {
    const j = JSON.parse(await f.text());
    const evs = Array.isArray(j) ? j : j.events;
    const n = await Store.merge(evs || [], 'import');
    msg.textContent = `تم: ${n} حدث جديد اتضاف (من ${evs.length}).`;
  } catch (e) { msg.textContent = 'الملف ده مش نسخة احتياطية سليمة.'; }
}

/* ---------- boot ---------- */
async function boot() {
  $('#ver').textContent = 'v' + VERSION;
  const r = await Store.init();
  document.addEventListener('click', e => {
    const ch = e.target.closest('[data-ans],[data-chip]');
    if (ch) { const r = Study.handle(ch, null); return afterAnswer(r); }
    const t = e.target.closest('[data-go],[data-act],[data-open],[data-close],#menuBtn,#chip');
    if (!t) { if (e.target === $('#modal')) closeModal(); return; }
    if (t.id === 'menuBtn') return $('#shell').classList.toggle('open');
    if (t.id === 'chip') return Sync.run('tap');
    if (t.dataset.close !== undefined) return closeModal();
    if (t.dataset.open) { closeModal(); return go(t.dataset.open); }
    if (t.dataset.go) { if (t.dataset.go.startsWith('sec:')) return chooseSection(t.dataset.go.slice(4)); return go(t.dataset.go); }
    if (t.dataset.act) act(t.dataset.act, t);
  });
  document.addEventListener('submit', e => { if (e.target.matches('[data-typed]')) { e.preventDefault(); const r = Study.onTyped($('#typed').value); if (r !== undefined) afterAnswer({ fb: r }); } });
  document.addEventListener('keydown', e => { if (route !== 'study') return; if (e.key === 'Enter' && $('#fb .btn') && document.activeElement.id !== 'typed') { e.preventDefault(); act('next', null); } else if (/^[1-4]$/.test(e.key) && document.activeElement.tagName !== 'INPUT') { const b = document.querySelectorAll('.opt')[+e.key - 1]; if (b && !b.disabled) b.click(); } });
  document.addEventListener('change', e => { if (e.target.id === 'imp' && e.target.files[0]) importFile(e.target.files[0]); });
  document.addEventListener('click', e => { if (e.target.closest('#shell.open') && !e.target.closest('#side') && !e.target.closest('#menuBtn')) $('#shell').classList.remove('open'); }, true);
  renderNav();
  KEY = await resolveKey();
  if (!KEY) return viewSetup();
  if (!devices().some(d => d.d === Store.meta().dev)) await Store.add('device', { name: /iPhone|iPad/.test(navigator.userAgent) ? 'iPhone' : 'PC' });
  Study.init();
  Store.on((evs, src) => { if (src !== 'local' && route === 'home' && !document.activeElement?.matches('input')) go('home'); else renderNav(); });
  Sync.start(KEY, s => {
    const c = $('#chip'); c.dataset.s = s.state;
    const label = { ok: 'synced', sync: 'syncing', offline: 'offline', error: 'error', idle: '…' }[s.state];
    c.querySelector('span').textContent = `${label} · ${new Date(s.at).toTimeString().slice(0, 5)} · ${s.reason}`;
    c.title = s.reason;
  });
  const today = new Date().toISOString().slice(0, 10);
  let seenToday = null; try { seenToday = localStorage.getItem('oss_noteday'); } catch (_) {}
  if (Engine.daysAway() >= 2 && seenToday !== today && Study.redCount()) { try { localStorage.setItem('oss_noteday', today); } catch (_) {} go('note'); } else go('home');
  window.__oss = { r, Store, Sync, Engine, Study, Content };     // test hook
}

if ('serviceWorker' in navigator) {
  addEventListener('load', () => {
    navigator.serviceWorker.register('sw.js').then(reg => { reg.update().catch(() => {}); }).catch(() => {});
    let reloaded = false; const hadController = !!navigator.serviceWorker.controller;
    navigator.serviceWorker.addEventListener('controllerchange', () => { if (reloaded || !hadController) return; reloaded = true; location.reload(); });
  });
}
boot();
