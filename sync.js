/* Ossatura — sync.js
   Firestore REST, no SDK. Immutable batch docs: /{coll}/{key}/ev/{docId}
   doc fields: n (int count), t (int minute), ids (comma list), d (JSON array of events)
   docId is a hash of its event ids → a retried batch has the same id → 409 = success.
   Merge = union of event ids. Incremental pull on t >= lastPull-60; periodic full heal. */
'use strict';
const Sync = (() => {
  const CFG = { project: 'andiamo-italiano-4166a', coll: 'ossatura', base: 'https://firestore.googleapis.com/v1' };
  const isLocal = /^(localhost|127\.0\.0\.1)$/.test(location.hostname);
  if (isLocal) { const fs = new URLSearchParams(location.search).get('fs'); if (fs) CFG.base = fs; }
  const MAX_N = 250, MAX_BYTES = 600000, HEAL_EVERY = 15 * 60000, TIMEOUT = 20000;

  let key = null, running = null, again = false, debounce = null;
  let st = { seen: {}, lastPull: 0, lastHeal: 0, lastOk: 0 };   // seen: docId -> [ids]
  const docOf = new Map();                                    // eventId -> docId
  let status = { state: 'idle', reason: '', at: 0 }, statusCb = () => {};

  const setStatus = (state, reason = '') => { status = { state, reason, at: Date.now() }; statusCb(status); };
  const root = () => `${CFG.base}/projects/${CFG.project}/databases/(default)/documents`;
  const evUrl = () => `${root()}/${CFG.coll}/${encodeURIComponent(key)}/ev`;

  function h32(str, seed) { let h = seed >>> 0; for (let i = 0; i < str.length; i++) { h ^= str.charCodeAt(i); h = Math.imul(h, 16777619) >>> 0; } return h.toString(36); }
  const docIdFor = ids => { const s = ids.join(','); return `${Store.meta().dev}-${h32(s, 2166136261)}${h32(s, 3735928559)}-${ids.length}`; };

  async function req(url, opt = {}) {
    const ctl = new AbortController(); const tm = setTimeout(() => ctl.abort(), TIMEOUT);
    try { return await fetch(url, Object.assign({ signal: ctl.signal, cache: 'no-store' }, opt)); }
    finally { clearTimeout(tm); }
  }
  const fail = async (r, what) => { let m = ''; try { m = (await r.json()).error.message; } catch (_) {} throw new Error(`${what} ${r.status}${m ? ': ' + m.slice(0, 80) : ''}`); };

  async function saveState() { await Store.kvPut('sync', st); }
  function index(docId, ids) { st.seen[docId] = ids; ids.forEach(id => docOf.set(id, docId)); }

  function parseDoc(doc) {
    const f = doc.fields || {}; const id = doc.name.split('/').pop();
    let evs = []; try { evs = JSON.parse(f.d.stringValue); } catch (_) {}
    return { id, evs, ids: f.ids ? f.ids.stringValue.split(',').filter(Boolean) : evs.map(e => e[0]) };
  }
  async function absorb(docs) {
    let all = [];
    for (const d of docs) { const p = parseDoc(d); index(p.id, p.ids); all = all.concat(p.evs); }
    return all.length ? Store.merge(all, 'cloud') : 0;
  }

  /* ---- push: every local event not known to be in a cloud doc ---- */
  async function push() {
    const pending = Store.all().filter(e => !docOf.has(e[0]));
    if (!pending.length) return 0;
    let sent = 0, batch = [], bytes = 2;
    const flush = async () => {
      if (!batch.length) return;
      const ids = batch.map(e => e[0]), id = docIdFor(ids), d = JSON.stringify(batch);
      const body = { fields: { n: { integerValue: String(ids.length) }, t: { integerValue: String(Store.nowMin()) },
        ids: { stringValue: ids.join(',') }, d: { stringValue: d } } };
      const r = await req(`${evUrl()}?documentId=${encodeURIComponent(id)}`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
      if (r.ok || r.status === 409) { index(id, ids); sent += ids.length; await saveState(); }
      else await fail(r, 'upload');
      batch = []; bytes = 2;
    };
    for (const e of pending) {
      const sz = JSON.stringify(e).length + 1;
      if (batch.length >= MAX_N || bytes + sz > MAX_BYTES) await flush();
      batch.push(e); bytes += sz;
    }
    await flush();
    return sent;
  }

  /* ---- incremental pull ---- */
  async function pull() {
    const startMin = Store.nowMin();
    const since = Math.max(0, (st.lastPull || 0) - 60);
    const body = { structuredQuery: { from: [{ collectionId: 'ev' }],
      where: { fieldFilter: { field: { fieldPath: 't' }, op: 'GREATER_THAN_OR_EQUAL', value: { integerValue: String(since) } } } } };
    const r = await req(`${root()}/${CFG.coll}/${encodeURIComponent(key)}:runQuery`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
    if (!r.ok) await fail(r, 'pull');
    const rows = await r.json();
    const docs = rows.filter(x => x.document).map(x => x.document).filter(d => !st.seen[d.name.split('/').pop()]);
    const n = await absorb(docs);
    st.lastPull = startMin; await saveState();
    return n;
  }

  /* ---- full heal: list every doc id; fetch unseen; forget vanished (→ re-upload) ---- */
  async function heal() {
    const names = new Set(); let token = '';
    do {
      const r = await req(`${evUrl()}?pageSize=300&mask.fieldPaths=n${token ? '&pageToken=' + encodeURIComponent(token) : ''}`);
      if (!r.ok) await fail(r, 'heal-list');
      const j = await r.json();
      (j.documents || []).forEach(d => names.add(d.name.split('/').pop()));
      token = j.nextPageToken || '';
    } while (token);
    // vanished docs (cloud wiped / lost) → forget so push re-uploads
    for (const id of Object.keys(st.seen)) if (!names.has(id)) delete st.seen[id];
    docOf.clear(); for (const [id, ids] of Object.entries(st.seen)) ids.forEach(e => docOf.set(e, id));
    // unseen docs → fetch fully
    const unseen = [...names].filter(id => !st.seen[id]); let got = 0;
    for (let i = 0; i < unseen.length; i += 20) {
      const part = unseen.slice(i, i + 20);
      const docs = await Promise.all(part.map(async id => { const r = await req(`${evUrl()}/${encodeURIComponent(id)}`); if (!r.ok) await fail(r, 'heal-get'); return r.json(); }));
      got += await absorb(docs);
    }
    st.lastHeal = Date.now(); await saveState();
    const up = await push();
    return { cloudDocs: names.size, fetched: got, reuploaded: up };
  }

  async function cycle(reason, forceHeal) {
    if (!key) return;
    if (!navigator.onLine) { setStatus('offline', 'محفوظ على الجهاز'); return; }
    setStatus('sync', reason);
    try {
      let h = null, up = 0;
      // unknown cloud state (new device, lost sync state) → heal BEFORE pushing, so nothing is re-uploaded needlessly
      if (!st.lastHeal) h = await heal();
      up += await push();
      let down = await pull();
      if (!h && (forceHeal || Date.now() - (st.lastHeal || 0) > HEAL_EVERY)) h = await heal();
      up += await push();
      st.lastOk = Date.now(); await saveState();
      setStatus('ok', `${reason}${up ? ' ↑' + up : ''}${down ? ' ↓' + down : ''}${h ? ' ✚heal' + (h.fetched ? ' ↓' + h.fetched : '') + (h.reuploaded ? ' ↑' + h.reuploaded : '') : ''}`);
    } catch (e) {
      setStatus(navigator.onLine ? 'error' : 'offline', e.name === 'AbortError' ? 'timeout' : String(e.message || e));
    }
  }

  function run(reason = 'manual', forceHeal = false) {
    if (running) { again = true; return running; }
    running = cycle(reason, forceHeal).finally(() => { running = null; if (again) { again = false; run('queued'); } });
    return running;
  }

  async function start(k, onStatus) {
    key = k; if (onStatus) statusCb = onStatus;
    const saved = await Store.kvGet('sync');
    if (saved && saved.key === key) st = saved; else st = { key, seen: {}, lastPull: 0, lastHeal: 0, lastOk: 0 };
    st.key = key;
    docOf.clear(); for (const [id, ids] of Object.entries(st.seen)) ids.forEach(e => docOf.set(e, id));
    Store.on((evs, src) => { if (src === 'local' || src === 'import') { clearTimeout(debounce); debounce = setTimeout(() => run('change'), 4000); } });
    addEventListener('online', () => run('online'));
    document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') run('visible'); else run('hidden'); });
    addEventListener('pagehide', () => run('hidden'));
    setInterval(() => run('timer'), 60000);
    run('start', true);
  }

  return { start, run, heal: () => run('heal', true), status: () => status,
    info: () => ({ docs: Object.keys(st.seen).length, synced: docOf.size, pending: Store.size() - [...Store.all()].filter(e => docOf.has(e[0])).length, lastOk: st.lastOk, lastHeal: st.lastHeal, base: CFG.base }) };
})();
