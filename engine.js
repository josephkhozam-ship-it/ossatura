/* Ossatura — engine.js : the offline "mini-AI".
   Pure functions over the event log. state = replay(events).
   Memory model: per item half-life h (hours); recall p = 2^(-Δt/h).
   One mistake halves h; lapsed items stay "fragile" (smaller gains, higher target) for a while. */
'use strict';
const Engine = (() => {
  const H_FIRST_OK = 10, H_FIRST_BAD = 1.5, H_MIN = 1, H_MAX = 24 * 400;
  const TARGET = 0.85, TARGET_FRAGILE = 0.92;
  const DAY = 1440;
  let S = null, C = null;                       // state, content accessor

  function fresh() {
    return { items: {}, lessons: {}, rt: {}, misc: {}, flags: {}, exams: [], skips: {}, mistakes: [],
      lastAns: 0, prevSession: 0, activeDays: {}, answers: 0 };
  }

  /* ---------- response time as a probability signal ---------- */
  const normMs = (ms, len) => ms / (1 + (len || 60) / 120);           // length-adjusted
  function rtStats(qt) { const a = S.rt[qt]; if (!a || a.length < 5) return null; const s = [...a].sort((x, y) => x - y); return s[s.length >> 1]; }
  function timeSignal(qt, ms, len, blur) {
    if (!ms || blur) return { z: 0, use: false };
    const med = rtStats(qt), x = Math.log(normMs(ms, len));
    if (med == null) return { z: 0, use: true, x };
    const z = x - med;
    if (z > Math.log(6)) return { z: 0, use: false, interrupted: true };  // very long = interruption, not ignorance
    return { z, use: true, x };
  }

  /* ---------- core update ---------- */
  function recall(st, now) { if (!st || !st.h) return 0; return Math.pow(2, -((now - st.last) / 60) / st.h); }

  function applyAns(e) {
    const t = e[1], a = e[3] || {}; if (!a.i) return;
    const st = S.items[a.i] || (S.items[a.i] = { h: 0, last: 0, n: 0, ok: 0, bad: 0, lapses: 0, fragile: 0, lastV: -1, hist: [], seen: 0 });
    const ts = timeSignal(a.q, a.ms, a.len, a.blur);
    if (ts.use && ts.x != null && a.ok) { (S.rt[a.q] || (S.rt[a.q] = [])).push(ts.x); if (S.rt[a.q].length > 60) S.rt[a.q].shift(); }
    const p = recall(st, t);
    if (!st.h) {
      st.h = a.ok ? H_FIRST_OK * (a.q === 'type' ? 1.3 : 1) : H_FIRST_BAD;
    } else if (a.ok) {
      let g = 2.2;
      if (p < 0.6) g *= 1.3;                 // retrieved after real forgetting → strong gain
      else if (p > 0.95) g = 1.15;           // asked too early → little gain
      if (ts.use && ts.z < -0.4) g *= 1.2;   // fast & right
      if (ts.use && ts.z > 0.7) g *= 0.7;    // right but hesitant
      g *= a.q === 'type' || a.q === 'order' ? 1.15 : a.q === 'mcq' || a.q === 'fig' ? 0.85 : 1;
      if (t < st.fragile) g = 1 + (g - 1) * 0.5;
      st.h = Math.min(H_MAX, st.h * Math.max(1.05, g));
    } else {
      st.h = Math.max(H_MIN, st.h / 2);      // one mistake halves strength
      st.lapses++; st.fragile = t + DAY * 7 * Math.min(st.lapses, 4);
    }
    st.last = t; st.n++; a.ok ? st.ok++ : st.bad++; st.lastV = a.v ?? -1;
    st.hist.push(a.ok ? 1 : 0); if (st.hist.length > 10) st.hist.shift();
    if (!a.ok) {
      S.mistakes.push({ t, i: a.i, q: a.q, m: a.m || null, given: a.given || null });
      if (S.mistakes.length > 400) S.mistakes.shift();
      if (a.m) { const m = S.misc[a.m] || (S.misc[a.m] = { n: 0, last: 0, items: {} }); m.n++; m.last = t; m.items[a.i] = 1; }
    }
    if (t - S.lastAns > 180) S.prevSession = S.lastAns;              // new session after 3h gap
    S.lastAns = Math.max(S.lastAns, t); S.answers++;
    S.activeDays[Math.floor(t / DAY)] = 1;
  }

  function apply(e) {
    switch (e[2]) {
      case 'ans': applyAns(e); break;
      case 'les': { const l = e[3] && e[3].l; if (l && !S.lessons[l]) S.lessons[l] = { t: e[1], placed: !!e[3].placed }; break; }
      case 'flag': if (e[3]) S.flags[e[3].i] = !!e[3].on; break;
      case 'exam': S.exams.push(Object.assign({ t: e[1] }, e[3])); break;
      case 'skip': if (e[3]) S.skips[e[3].u] = e[1]; break;
    }
  }
  function replay(events) { S = fresh(); for (const e of events) apply(e); return S; }

  /* ---------- queries ---------- */
  const now = () => Math.floor(Date.now() / 60000);
  const itemState = id => S.items[id];
  const p = (id, t = now()) => recall(S.items[id], t);
  function isDue(id, t = now()) { const st = S.items[id]; if (!st || !st.h) return false; return recall(st, t) < (t < st.fragile ? TARGET_FRAGILE : TARGET); }
  const daysAway = () => S.lastAns ? (now() - S.lastAns) / DAY : 0;
  function dueList(t = now()) { return Object.keys(S.items).filter(id => C.item(id) && isDue(id, t)).sort((a, b) => p(a, t) - p(b, t)); }
  function forecast(days = 7) {             // how many items will drop below target each day
    const t0 = now(), out = [];
    for (let d = 1; d <= days; d++) { const t = t0 + d * DAY; out.push(Object.keys(S.items).filter(id => C.item(id) && S.items[id].h && !isDue(id, t0) && isDue(id, t)).length); }
    return out;
  }
  function mastery(id) {                    // 0..1 durable knowledge
    const st = S.items[id]; if (!st || !st.h) return 0;
    return Math.min(1, Math.log2(1 + st.h / 24) / Math.log2(1 + 30));  // 30-day half-life ≈ mastered
  }

  /* ---------- weakness tree (multi-signal) ---------- */
  function weakness() {
    const tree = {};
    for (const id of Object.keys(S.items)) {
      const it = C.item(id); if (!it) continue; const st = S.items[id];
      const u = tree[it.u] || (tree[it.u] = { concepts: {} });
      const c = u.concepts[it.c] || (u.concepts[it.c] = { n: 0, p: 0, lapses: 0, sk: {}, slow: 0 });
      c.n++; c.p += recall(st, now()); c.lapses += st.lapses;
      const k = c.sk[it.sk] || (c.sk[it.sk] = { ok: 0, n: 0 });
      st.hist.forEach(h => { k.n++; k.ok += h; });
    }
    for (const u of Object.values(tree)) for (const c of Object.values(u.concepts)) {
      c.p /= c.n;
      const acc = k => (k && k.n ? k.ok / k.n : null);
      const term = acc(c.sk.term), princ = acc(c.sk.principle);
      c.diagnosis = term != null && princ != null
        ? (term >= 0.75 && princ < 0.6 ? 'principle' : term < 0.6 && princ >= 0.6 ? 'term' : term < 0.6 && princ < 0.6 ? 'both' : 'ok')
        : 'ok';
      c.score = c.p * (1 - Math.min(0.5, c.lapses * 0.05));
    }
    return tree;
  }

  /* ---------- session planner ---------- */
  function plan(opts = {}) {
    const N = opts.size || 18, t = now();
    const away = daysAway();
    const due = dueList(t);
    const seenIds = new Set(Object.keys(S.items).filter(id => S.items[id].h));
    const readLessons = Object.keys(S.lessons);
    const newPool = C.itemsOfLessons(readLessons).filter(id => !seenIds.has(id));
    const reinforce = away >= 2 || due.length > 40;                  // absence → reinforce old before new
    const q = [];
    for (const id of due.slice(0, reinforce ? N : Math.ceil(N * 0.65))) q.push({ id, why: 'due' });
    if (!reinforce) {
      const old = [...seenIds].filter(id => !due.includes(id) && C.item(id)).sort((a, b) => p(a, t) - p(b, t));
      let k = 0, oi = 0;
      for (const id of newPool) {
        if (q.length >= N) break;
        q.push({ id, why: 'new' }); k++;
        if (k % 2 === 0 && old[oi]) q.push({ id: old[oi++], why: 'hidden' });   // hidden repetition, rephrased
      }
      while (q.length < Math.min(N, 8) && old[oi]) q.push({ id: old[oi++], why: 'hidden' });
    }
    return { mode: reinforce ? 'reinforce' : 'normal', away, due: due.length, newLeft: newPool.length, queue: vary(q.slice(0, N)) };
  }
  function vary(q) {                         // anti-boredom: no same concept twice in a row, ≤2 same type
    const out = [], pool = [...q];
    while (pool.length) {
      const last = out[out.length - 1], it = last && C.item(last.id);
      let j = pool.findIndex(x => { const c = C.item(x.id); return !it || c.c !== it.c; });
      if (j < 0) j = 0; out.push(pool.splice(j, 1)[0]);
    }
    return out;
  }
  function pickVariant(id, prefer) {         // rephrase: never the same wording twice in a row
    const it = C.item(id), st = S.items[id]; const vs = it.v.map((v, k) => ({ v, k }));
    let cands = vs.filter(x => !st || x.k !== st.lastV); if (!cands.length) cands = vs;
    const pr = p(id);
    const want = prefer || (!st || !st.h || pr < 0.6 || now() < (st.fragile || 0) ? ['mcq', 'fig', 'order', 'type'] : ['type', 'order', 'fig', 'mcq']);
    cands.sort((a, b) => want.indexOf(a.v.t) - want.indexOf(b.v.t) + (Math.random() - 0.5) * 1.2);
    return cands[0];
  }

  /* ---------- typed answers: tolerant, but never accept another real term ---------- */
  const STOP = new Set(['the', 'a', 'an', 'and', 'e', 'of', 'di', 'il', 'la', 'lo']);
  function norm(s) {
    return String(s || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase()
      .replace(/&/g, ' ').replace(/[-_'’.,;:!?()"/]+/g, ' ').split(/\s+/).filter(w => w && !STOP.has(w)).join(' ');
  }
  function dist(a, b) {                      // Damerau–Levenshtein (OSA)
    const m = a.length, n = b.length, d = Array.from({ length: m + 1 }, (_, i) => [i, ...Array(n).fill(0)]);
    for (let j = 1; j <= n; j++) d[0][j] = j;
    for (let i = 1; i <= m; i++) for (let j = 1; j <= n; j++) {
      const c = a[i - 1] === b[j - 1] ? 0 : 1;
      d[i][j] = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + c);
      if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) d[i][j] = Math.min(d[i][j], d[i - 2][j - 2] + 1);
    }
    return d[m][n];
  }
  const tol = n => (n <= 4 ? 0 : n <= 8 ? 1 : 2);
  function checkTyped(input, answers, lexicon = []) {
    const ni = norm(input); if (!ni) return { ok: false, kind: 'empty' };
    const ans = answers.map(norm), ansSet = new Set(ans);
    if (ansSet.has(ni)) return { ok: true, kind: 'exact' };
    const others = lexicon.filter(w => !ansSet.has(norm(w)));
    const exactOther = others.find(w => norm(w) === ni);
    if (exactOther) return { ok: false, kind: 'other-term', term: exactOther };
    let best = Infinity, bestA = null;
    ans.forEach((a, k) => { const dd = dist(ni, a); if (dd < best) { best = dd; bestA = answers[k]; } });
    if (best <= tol(norm(bestA).length)) {
      const closer = others.find(w => dist(ni, norm(w)) < best);
      if (closer) return { ok: false, kind: 'other-term', term: closer };
      return { ok: true, kind: 'typo', canonical: bestA };
    }
    return { ok: false, kind: 'wrong' };
  }

  /* ---------- prerequisite warnings (skipped basics) ---------- */
  function warnings() {
    const out = []; const t = now();
    for (const u of C.units()) {
      const read = u.lessons.some(l => S.lessons[l]);
      const skipped = S.skips[u.id] || (!read && u.lessons.length && Object.keys(S.items).some(id => (C.item(id) || {}).u === u.id));
      if (!skipped) continue;
      const recentBad = S.mistakes.filter(m => t - m.t < 7 * DAY && (C.item(m.i) || {}).u === u.id).length;
      if (recentBad >= 2) out.push({ u: u.id, n: recentBad });
    }
    return out;
  }

  return { setContent: c => (C = c), replay, apply, state: () => S, now, p, isDue, dueList, daysAway, forecast, mastery,
    weakness, plan, pickVariant, checkTyped, norm, dist, timeSignal, warnings, itemState, TARGET };
})();
if (typeof module !== 'undefined') module.exports = Engine;
