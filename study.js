/* Ossatura — study.js : lessons, sessions, exams, worksheet, red note, dashboard widgets. */
'use strict';
const Study = (() => {
  const R = s => Content.rich(s), E = s => Content.esc(s);
  let ses = null;                                  // running session / exam
  const shuffle = a => { const b = [...a]; for (let i = b.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [b[i], b[j]] = [b[j], b[i]]; } return b; };
  const pct = x => Math.round(x * 100);
  const bar = (x, w = 120) => `<span class="bar" style="width:${w}px"><i style="width:${Math.max(2, pct(x))}%"></i></span>`;

  function init() {
    Engine.setContent(Content);
    Engine.replay(Store.all());
    Store.on((evs, src) => { if (src === 'local') evs.forEach(Engine.apply); else Engine.replay(Store.all()); });
    addEventListener('blur', () => { if (ses) ses.blur = true; });
    document.addEventListener('visibilitychange', () => { if (ses && document.hidden) ses.blur = true; });
  }

  /* ---------------- red note ---------------- */
  function lessonStats(lid) {
    const ids = Content.itemsOfLessons([lid]); const S = Engine.state();
    const seen = ids.filter(id => S.items[id] && S.items[id].h);
    const avg = seen.length ? seen.reduce((a, id) => a + Engine.p(id), 0) / seen.length : 0;
    const due = seen.filter(id => Engine.isDue(id)).length;
    return { n: ids.length, seen: seen.length, avg, due };
  }
  const redCount = () => (Engine.state() ? Engine.dueList().length : 0);
  function viewNote() {
    const S = Engine.state(); const read = Object.keys(S.lessons).filter(l => Content.lesson(l));
    if (!read.length) return `<div class="note"><h3>النوتة الحمرا</h3><p>لسه ماقرتش أي درس. أول ما تخلّص درس، ملخصه هيظهر هنا، مترتب باللي قرّبت تنساه.</p></div>`;
    const rows = read.map(l => ({ l, s: lessonStats(l) })).sort((a, b) => (b.s.due - a.s.due) || (a.s.avg - b.s.avg));
    const away = Engine.daysAway();
    return `${away >= 2 ? `<div class="banner">غبت ${Math.floor(away)} يوم. اقرا النوتة كلها الأول، وبعدها جلسة اليوم هتبدأ بالقديم.</div>` : ''}
      ${rows.map(({ l, s }) => { const L = Content.lesson(l); return `<div class="note ${s.due ? 'hot' : ''}">
        <div class="row" style="justify-content:space-between"><h3>${R(L.title)}</h3><span class="small">${bar(s.avg, 90)} ${s.due ? `<b class="red">${s.due} محتاج مراجعة</b>` : 'ثابت'}</span></div>
        <ul class="bul">${L.note.map(n => `<li>${R(n)}</li>`).join('')}</ul>
        <div class="row"><button class="btn ghost" data-go="lesson:${l}">افتح الدرس</button>${s.due ? `<button class="btn" data-act="practice-lesson:${l}">راجع الدرس ده</button>` : ''}</div></div>`; }).join('')}`;
  }

  /* ---------------- dashboard widgets ---------------- */
  function forecastSVG() {
    const f = Engine.forecast(7), mx = Math.max(1, ...f);
    return `<svg viewBox="0 0 280 110" class="fc">${f.map((v, i) => `<rect x="${10 + i * 38}" y="${90 - 70 * v / mx}" width="24" height="${70 * v / mx}" fill="#000"/><text x="${22 + i * 38}" y="105" text-anchor="middle" font-size="10" font-family="Arial">+${i + 1}d</text><text x="${22 + i * 38}" y="${84 - 70 * v / mx}" text-anchor="middle" font-size="10" font-family="Arial">${v || ''}</text>`).join('')}</svg>`;
  }
  const DIAG = { principle: 'عارف الاسم ومش فاهم المبدأ', term: 'فاهم المبدأ ومش عارف الاسم', both: 'الاسم والمبدأ الاتنين', ok: '' };
  function weaknessHTML() {
    const tree = Engine.weakness(); const us = Object.keys(tree);
    if (!us.length) return '<p class="muted small">هتظهر بعد أول جلسة.</p>';
    return us.map(u => { const cs = Object.entries(tree[u].concepts).sort((a, b) => a[1].score - b[1].score);
      return `<div class="wt"><b class="en">${u}</b>${cs.map(([c, v]) => `<div class="wrow"><span class="en">${E(Content.concept(c))}</span>${bar(v.score, 100)}<span class="small ${v.diagnosis !== 'ok' ? 'red' : 'muted'}">${DIAG[v.diagnosis] || ''}${v.lapses ? ` · ${v.lapses} lapse` : ''}</span></div>`).join('')}</div>`; }).join('');
  }
  function mistakesHTML(n = 12) {
    const M = Engine.state().mistakes.slice(-n).reverse();
    if (!M.length) return '<p class="muted small">مفيش أخطاء لسه.</p>';
    return `<ul class="list">${M.map(m => { const it = Content.item(m.i); if (!it) return ''; const v = it.v[0];
      return `<li><span>${R(v.q)}${m.given ? `<br><span class="small red">كتبت/اخترت: ${R(m.given)}</span>` : ''}${m.m && Content.misc(m.m) ? `<br><span class="small muted">${R(Content.misc(m.m))}</span>` : ''}</span><span class="small muted en">${new Date(m.t * 60000).toLocaleDateString('en-GB')}</span></li>`; }).join('')}</ul>`;
  }
  function homeTop() {
    const pl = Engine.plan(); const S = Engine.state(); const warns = Engine.warnings();
    const flagged = Object.keys(S.flags).filter(k => S.flags[k]);
    const learned = Object.keys(S.items).filter(id => S.items[id].h).length, total = Content.allItems().length;
    const mastered = Object.keys(S.items).filter(id => Engine.mastery(id) > 0.8).length;
    return `
    <div class="today">
      <div><div class="k">${pl.mode === 'reinforce' ? 'وضع التثبيت — القديم الأول' : 'جلسة اليوم'}</div>
        <div class="big">${pl.queue.length ? `${pl.due} مراجعة · ${Math.max(0, pl.queue.length - Math.min(pl.due, pl.queue.length))} جديد/مخفي` : (Object.keys(S.lessons).length ? 'مفيش حاجة مستحقة — اقرا درس جديد' : 'ابدأ بأول درس')}</div></div>
      ${pl.queue.length ? `<button class="btn" data-act="session">ابدأ ●</button>` : `<button class="btn" data-go="unit:A1">افتح ${R('A1')}</button>`}
    </div>
    ${warns.map(w => `<div class="banner">⚠ بتغلط في أساسيات ${R(w.u)} اللي عدّيتها (${w.n} غلطات الأسبوع ده). ارجع لدروسها.</div>`).join('')}
    <div class="grid">
      <div class="cell"><div class="k">Learned</div><div class="v">${learned}<span class="small">/${total}</span></div><div class="s">معلومات اتعرضت عليك</div></div>
      <div class="cell"><div class="k">Mastered</div><div class="v">${mastered}</div><div class="s">ثابتة لمدة شهر+</div></div>
      <div class="cell"><div class="k">Due now</div><div class="v">${pl.due}</div><div class="s">قرّبت تتنسي</div></div>
      <div class="cell"><div class="k">Forecast</div>${forecastSVG()}<div class="s">لو ماراجعتش: هتبقى ناسي كام</div></div>
    </div>
    <h3 class="sec"><bdi>Weakness tree</bdi></h3><div class="panel">${weaknessHTML()}</div>
    <h3 class="sec"><bdi>Mistakes journal</bdi></h3><div class="panel">${mistakesHTML()}</div>
    ${flagged.length ? `<h3 class="sec"><bdi>Flagged</bdi></h3><div class="panel"><ul class="list">${flagged.map(id => { const it = Content.item(id); return it ? `<li>${R(it.v[0].q)}</li>` : ''; }).join('')}</ul></div>` : ''}`;
  }

  /* ---------------- section / unit / lesson ---------------- */
  function unitStats(uid) {
    const ids = Content.itemsOfUnit(uid), S = Engine.state();
    const m = ids.length ? ids.reduce((a, id) => a + Engine.mastery(id), 0) / ids.length : 0;
    const best = Math.max(0, ...S.exams.filter(x => x.u === uid && !x.placement).map(x => x.score));
    return { m, best, n: ids.length };
  }
  function viewSection(sec) {
    return `<div class="units">${Content.units().filter(u => u.sec === sec).map(u => { const s = unitStats(u.id);
      return `<div class="unit ${u.ready ? 'click' : ''}" ${u.ready ? `data-go="unit:${u.id}"` : ''}><div class="n en">${u.id}</div><div class="t">${R(u.name)}</div><div class="small muted">${E(u.ar)}</div>
      ${u.ready ? `<div class="small">${bar(s.m, 110)} ${pct(s.m)}%${s.best ? ` · امتحان ${pct(s.best)}%` : ''}</div>` : `<span class="lock">${R('soon')}</span>`}</div>`; }).join('')}</div>`;
  }
  function viewUnit(uid) {
    const u = Content.unit(uid), S = Engine.state(), s = unitStats(uid);
    return `<p class="muted">${E(u.ar)}${u.pre.length ? ` · محتاج قبله: ${u.pre.map(R).join('، ')}` : ''}</p>
      <div class="list2">${u.lessons.map((l, k) => { const L = Content.lesson(l), st = lessonStats(l);
        return `<button class="lrow" data-go="lesson:${l}"><span class="n en">${String(k + 1).padStart(2, '0')}</span><span><b>${R(L.title)}</b><br><span class="small muted">${E(L.ar)}</span></span><span class="small">${S.lessons[l] ? `✓ ${bar(st.avg, 60)}` : 'جديد'}</span></button>`; }).join('')}</div>
      <div class="row" style="margin-top:18px">
        <button class="btn" data-act="practice-unit:${uid}">تدريب على الوحدة</button>
        <button class="btn ghost" data-act="exam:${uid}">امتحان الوحدة</button>
        <button class="btn ghost" data-go="worksheet:${uid}">${R('Worksheet')}</button>
        <button class="btn ghost" data-act="placement:${uid}">أنا عارفها — امتحان تحديد مستوى</button>
      </div>
      <p class="small muted">${pct(s.m)}% ثابت${s.best ? ` · أعلى امتحان ${pct(s.best)}%` : ''} · النجاح ${pct((u.exam || {}).pass || 0.8)}%</p>`;
  }
  function viewLesson(lid) {
    const L = Content.lesson(lid), read = Engine.state().lessons[lid];
    return `<article class="lesson"><p class="muted">${E(L.ar)}</p>
      ${L.blocks.map(b => b.p ? Content.para(b.p) : `<figure>${Figs.get(b.fig)}<figcaption>${R(b.cap || '')}</figcaption></figure>`).join('')}
      <div class="note" style="margin-top:28px"><h3>ملخص للنوتة الحمرا</h3><ul class="bul">${L.note.map(n => `<li>${R(n)}</li>`).join('')}</ul></div>
      <div class="row" style="margin-top:20px">${read ? `<button class="btn" data-act="practice-lesson:${lid}">تدريب على الدرس</button>` : `<button class="btn" data-act="read:${lid}">خلصت القراءة — ثبّت دلوقتي</button>`}
      <button class="btn ghost" data-go="unit:${L.u}">رجوع للوحدة</button></div></article>`;
  }

  /* ---------------- worksheet (all on one page, copyable) ---------------- */
  function viewWorksheet(uid) {
    const ids = Content.itemsOfUnit(uid);
    const rows = ids.map((id, k) => { const it = Content.item(id), v = it.v[0];
      const opts = v.t === 'mcq' ? shuffle(v.o).map((o, j) => `${'abcd'[j]}) ${o.x}`).join('   ') : v.t === 'order' ? `رتّب: ${shuffle(v.s).join(' / ')}` : '____________';
      const ans = v.t === 'mcq' ? v.o.find(o => o.ok).x : v.t === 'order' ? v.s.join(' → ') : v.a[0];
      return { k: k + 1, q: v.q, opts, ans, fig: v.fig }; });
    const txt = rows.map(r => `${r.k}. ${r.q}\n   ${r.opts}`).join('\n\n') + '\n\n— Answers —\n' + rows.map(r => `${r.k}. ${r.ans}`).join('\n');
    return `<div class="row"><button class="btn" data-act="copyws">انسخ الورقة كلها</button><button class="btn ghost" data-act="togglekey">إظهار/إخفاء الإجابات</button></div>
      <textarea id="wsText" hidden>${E(txt)}</textarea>
      <ol class="ws">${rows.map(r => `<li><div>${R(r.q)}</div>${r.fig ? Figs.get(r.fig) : ''}<div class="small muted">${R(r.opts)}</div><div class="key" hidden>✓ ${R(r.ans)}</div></li>`).join('')}</ol>`;
  }

  /* ---------------- session / exam runner ---------------- */
  function start(kind, opts = {}) {
    let queue;
    if (kind === 'session') queue = Engine.plan().queue;
    else if (kind === 'unit' || kind === 'lesson') {
      const ids = kind === 'unit' ? Content.itemsOfUnit(opts.u) : Content.itemsOfLessons([opts.l]);
      const S = Engine.state();
      queue = ids.map(id => ({ id, why: S.items[id] && S.items[id].h ? (Engine.isDue(id) ? 'due' : 'hidden') : 'new' }))
        .sort((a, b) => Engine.p(a.id) - Engine.p(b.id)).slice(0, 18);
      if (kind === 'lesson' && opts.fresh) queue = ids.map(id => ({ id, why: 'new' }));
      queue = shuffle(queue);
    } else if (kind === 'exam' || kind === 'placement') queue = shuffle(Content.itemsOfUnit(opts.u)).map(id => ({ id, why: 'exam' }));
    ses = { kind, opts, queue, i: 0, res: [], blur: false, exam: kind === 'exam' || kind === 'placement' };
    return next();
  }
  function next() {
    if (!ses) return '';
    if (ses.i >= ses.queue.length) return finish();
    const q = ses.queue[ses.i]; const it = Content.item(q.id);
    const pv = ses.exam ? Engine.pickVariant(q.id, ['type', 'order', 'mcq', 'fig']) : Engine.pickVariant(q.id);
    ses.cur = { q, it, v: pv.v, vk: pv.k, t0: performance.now(), order: [], opts: pv.v.t === 'mcq' ? shuffle(pv.v.o) : null, chips: pv.v.t === 'order' ? shuffle(pv.v.s) : null };
    ses.blur = false;
    const v = pv.v;
    const head = `<div class="prog"><span>${ses.i + 1} / ${ses.queue.length}</span><i style="width:${pct(ses.i / ses.queue.length)}%"></i>${q.why === 'hidden' ? '' : ''}</div>`;
    let body = `<div class="q">${R(v.q)}</div>${v.fig ? `<figure>${Figs.get(v.fig)}</figure>` : ''}`;
    if (v.t === 'mcq') body += `<div class="opts">${ses.cur.opts.map((o, j) => `<button class="opt" data-ans="${j}">${R(o.x)}</button>`).join('')}</div>`;
    else if (v.t === 'type') body += `<form class="row" data-typed><input id="typed" autocomplete="off" autocapitalize="off" spellcheck="false" dir="ltr" placeholder="type…"><button class="btn">تأكيد</button></form><p class="small muted">مش مهم الـ spelling بالظبط، بس لازم الاسم الصح.</p>`;
    else if (v.t === 'order') body += `<div class="chips">${ses.cur.chips.map((c, j) => `<button class="chip2" data-chip="${j}">${R(c)}</button>`).join('')}</div><div id="ordered" class="ordered"></div><div class="row"><button class="btn ghost" data-act="order-reset">امسح</button><button class="btn" data-act="order-done">تأكيد</button></div>`;
    return `<div class="card">${head}${body}<div id="fb"></div></div>`;
  }
  function textLen(v) { return (v.q || '').length + (v.o ? v.o.reduce((a, o) => a + o.x.length, 0) : 0) + (v.s ? v.s.join('').length : 0); }
  function answer(ok, given, m) {
    const c = ses.cur; if (c.done) return; c.done = true;
    const ms = Math.round(performance.now() - c.t0);
    const qt = c.v.fig ? 'fig' : c.v.t;
    Store.add('ans', { i: c.q.id, q: qt, v: c.vk, ok: ok ? 1 : 0, ms, len: textLen(c.v), blur: ses.blur ? 1 : 0, m: m || undefined, given: ok ? undefined : String(given || '').slice(0, 60), x: ses.kind });
    ses.res.push({ id: c.q.id, ok, given, m });
    if (!ok && !ses.exam) {                                 // targeted remediation + hidden diagnostic probe
      ses.queue.splice(Math.min(ses.queue.length, ses.i + 4), 0, { id: c.q.id, why: 'retry' });
      if (c.it.sk === 'principle') { const probe = Content.allItems().find(x => x.c === c.it.c && x.sk === 'term' && x.id !== c.q.id); if (probe && !ses.queue.slice(ses.i + 1).some(x => x.id === probe.id)) ses.queue.splice(Math.min(ses.queue.length, ses.i + 2), 0, { id: probe.id, why: 'probe' }); }
    }
    return feedback(ok, given, m);
  }
  function feedback(ok, given, m, extra) {
    const c = ses.cur;
    if (ses.exam) { ses.i++; return null; }                 // exams: no feedback until the end
    const right = c.v.t === 'mcq' ? c.v.o.find(o => o.ok).x : c.v.t === 'order' ? c.v.s.join(' → ') : c.v.a[0];
    const flagged = Engine.state().flags[c.q.id];
    return `<div class="fb ${ok ? 'good' : 'bad'}"><b>${ok ? (extra || 'صح ✓') : 'غلط ✗'}</b>
      ${ok ? '' : `<div>الإجابة: <b>${R(right)}</b></div>`}
      ${extra && !ok ? `<div class="small">${R(extra)}</div>` : ''}
      ${m && Content.misc(m) ? `<div class="misc">${R(Content.misc(m))}</div>` : ''}
      <div class="small">${R(c.it.why || '')}</div>
      <div class="row"><button class="btn" data-act="next">التالي ←</button><button class="btn ghost small" data-act="flag">${flagged ? 'شيل العلامة' : '⚑ صعبة'}</button></div></div>`;
  }
  function onMcq(j) {
    const o = ses.cur.opts[j]; const html = answer(!!o.ok, o.x, o.m);
    document.querySelectorAll('.opt').forEach((b, k) => { b.disabled = true; const oo = ses.cur.opts[k]; if (oo.ok) b.classList.add('right'); else if (k === +j) b.classList.add('wrong'); });
    return html;
  }
  function onTyped(val) {
    const r = Engine.checkTyped(val, ses.cur.v.a, Content.lexicon());
    if (r.kind === 'empty') return undefined;
    const extra = r.kind === 'typo' ? `صح — الكتابة الصح: ${r.canonical}` : r.kind === 'other-term' ? `ده اسم حاجة تانية: ${r.term}` : null;
    document.getElementById('typed').disabled = true;
    const c = ses.cur; if (c.done) return null;
    // feedback with extra message
    const html = answer(r.ok, val, null);
    if (html === null) return null;
    return extra ? html.replace(/<b>(صح ✓|غلط ✗)<\/b>/, `<b>$1</b><div class="small">${R(extra)}</div>`) : html;
  }
  function onOrderDone() { const c = ses.cur; const ok = c.order.length === c.v.s.length && c.order.every((x, k) => x === c.v.s[k]); return answer(ok, c.order.join(' → '), null); }

  function finish() {
    const n = ses.res.length, good = ses.res.filter(r => r.ok).length, score = n ? good / n : 0;
    const k = ses.kind, u = ses.opts.u; let extra = '';
    if (ses.exam) {
      const pass = score >= ((Content.unit(u).exam || {}).pass || 0.8);
      Store.add('exam', { u, score: Math.round(score * 100) / 100, n, pass: pass ? 1 : 0, placement: k === 'placement' ? 1 : undefined });
      if (k === 'placement' && pass) Content.unit(u).lessons.forEach(l => { if (!Engine.state().lessons[l]) Store.add('les', { l, placed: 1 }); });
      if (k === 'placement' && !pass) Store.add('skip', { u, failed: 1 });
      extra = pass ? (k === 'placement' ? 'نجحت — الوحدة اتحسبت مقروءة، والمحرك هيفضل يراجعها معاك.' : 'نجحت في الامتحان.') : 'محتاج تراجع قبل ما تعدّي. الأسئلة اللي غلطت فيها هترجعلك.';
    }
    const wrong = ses.res.filter(r => !r.ok);
    const out = `<div class="card"><h2 class="en">${pct(score)}%</h2><p>${good} من ${n} صح. ${E(extra)}</p>
      ${wrong.length ? `<h3 class="sec">راجع دول</h3><ul class="list">${wrong.map(r => { const it = Content.item(r.id); return `<li><span>${R(it.v[0].q)}<br><span class="small">✓ ${R(it.why || '')}</span></span></li>`; }).join('')}</ul>` : ''}
      <div class="row"><button class="btn" data-go="home">لوحة التقدم</button>${u ? `<button class="btn ghost" data-go="unit:${u}">الوحدة</button>` : ''}</div></div>`;
    ses = null; return out;
  }

  /* event wiring for the session card (called by app) */
  function handle(t, act) {
    if (!ses) return null;
    if (t && t.dataset && t.dataset.ans !== undefined) return { fb: onMcq(t.dataset.ans) };
    if (t && t.dataset && t.dataset.chip !== undefined) { const c = ses.cur; if (c.done) return null; c.order.push(c.chips[+t.dataset.chip]); t.disabled = true; document.getElementById('ordered').innerHTML = c.order.map(x => `<span class="chip2 on">${R(x)}</span>`).join(' → '); return null; }
    if (act === 'order-reset') { const c = ses.cur; c.order = []; document.querySelectorAll('[data-chip]').forEach(b => b.disabled = false); document.getElementById('ordered').innerHTML = ''; return null; }
    if (act === 'order-done') return { fb: onOrderDone() };
    if (act === 'next') { ses.i++; return { card: next() }; }
    if (act === 'flag') { const id = ses.cur.q.id; Store.add('flag', { i: id, on: !Engine.state().flags[id] }); return null; }
    return null;
  }
  const active = () => !!ses;

  return { init, viewNote, homeTop, viewSection, viewUnit, viewLesson, viewWorksheet, start, next, handle, onTyped, active, redCount,
    get ses() { return ses; } };
})();
