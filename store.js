/* Ossatura — store.js
   Immutable event log. Event = [id "dev.seq", tMinute, type, payload]
   Primary: IndexedDB (out-of-line keys: put(e, e[0])). Mirror: localStorage chunks.
   state = replay(events); merge = union of event ids. */
'use strict';
const Store = (() => {
  const DB_NAME = 'ossatura', EV = 'ev', META = 'meta';
  const LS_PREFIX = 'oss_ev_', LS_COUNT = 'oss_evc', LS_META = 'oss_meta', CHUNK = 400;
  const LS_CAP = 1500000;   // chars: the origin's localStorage is shared with Andiamo — never crowd it out
  const events = new Map();          // id -> event
  let order = null;                  // cached sorted array
  let db = null, meta = {}, listeners = [], lsChunks = [], lsTrimmed = false;

  const nowMin = () => Math.floor(Date.now() / 60000);
  const rid = (n) => { const a = new Uint8Array(n); crypto.getRandomValues(a); return Array.from(a, b => 'abcdefghijkmnpqrstuvwxyz23456789'[b % 32]).join(''); };
  const valid = e => Array.isArray(e) && e.length === 4 && typeof e[0] === 'string' && /^[a-z0-9]{4,12}\.\d+$/.test(e[0]) && Number.isInteger(e[1]) && typeof e[2] === 'string';

  /* ---------- IndexedDB ---------- */
  function openDB() {
    return new Promise((res, rej) => {
      if (!('indexedDB' in self)) return rej(new Error('no IDB'));
      const r = indexedDB.open(DB_NAME, 1);
      r.onupgradeneeded = () => {
        const d = r.result;
        if (!d.objectStoreNames.contains(EV)) d.createObjectStore(EV);      // out-of-line keys
        if (!d.objectStoreNames.contains(META)) d.createObjectStore(META);
      };
      r.onsuccess = () => { const d = r.result; d.onversionchange = () => d.close(); res(d); };
      r.onerror = () => rej(r.error);
      r.onblocked = () => rej(new Error('IDB blocked'));
    });
  }
  function tx(store, mode, fn) {
    return new Promise((res, rej) => {
      if (!db) return rej(new Error('no db'));
      const t = db.transaction(store, mode); const s = t.objectStore(store); let out;
      out = fn(s);
      t.oncomplete = () => res(out && 'result' in out ? out.result : out);
      t.onerror = () => rej(t.error); t.onabort = () => rej(t.error || new Error('abort'));
    });
  }
  const idbAll = () => tx(EV, 'readonly', s => s.getAll()).catch(() => []);
  const idbPut = evs => tx(EV, 'readwrite', s => { evs.forEach(e => s.put(e, e[0])); });
  const idbMetaGet = () => tx(META, 'readonly', s => s.get('m')).catch(() => null);
  const idbMetaPut = m => tx(META, 'readwrite', s => s.put(m, 'm')).catch(() => {});

  /* ---------- localStorage mirror ---------- */
  function lsLoad() {
    const out = []; lsChunks = [];
    try {
      const n = +localStorage.getItem(LS_COUNT) || 0;
      for (let i = 0; i < n; i++) {
        const raw = localStorage.getItem(LS_PREFIX + i);
        const arr = raw ? JSON.parse(raw) : [];
        lsChunks.push(arr); arr.forEach(e => out.push(e));
      }
      lsTrimmed = localStorage.getItem('oss_trim') === '1';
    } catch (e) { /* corrupt mirror: ignore, IDB/cloud are authoritative too */ }
    return out;
  }
  function lsWriteChunk(i) {
    for (let attempt = 0; attempt < 50; attempt++) {
      try {
        localStorage.setItem(LS_PREFIX + i, JSON.stringify(lsChunks[i]));
        localStorage.setItem(LS_COUNT, String(lsChunks.length));
        return true;
      } catch (e) {
        // quota: drop oldest non-empty chunk (IDB + cloud still hold everything)
        const j = lsChunks.findIndex((c, k) => c.length && k !== i);
        if (j < 0) return false;
        lsChunks[j] = []; try { localStorage.setItem(LS_PREFIX + j, '[]'); localStorage.setItem('oss_trim', '1'); } catch (_) {}
        lsTrimmed = true;
      }
    }
    return false;
  }
  function lsAppend(evs) {
    let touched = new Set();
    for (const e of evs) {
      if (!lsChunks.length || lsChunks[lsChunks.length - 1].length >= CHUNK) lsChunks.push([]);
      lsChunks[lsChunks.length - 1].push(e); touched.add(lsChunks.length - 1);
    }
    touched.forEach(lsWriteChunk);
    // keep our share of the shared origin quota small: trim oldest chunks (IDB + cloud keep everything)
    let total = lsChunks.reduce((a, c) => a + (c.length ? JSON.stringify(c).length : 2), 0);
    for (let j = 0; total > LS_CAP && j < lsChunks.length - 1; j++) {
      if (!lsChunks[j].length) continue;
      total -= JSON.stringify(lsChunks[j]).length; lsChunks[j] = [];
      try { localStorage.setItem(LS_PREFIX + j, '[]'); localStorage.setItem('oss_trim', '1'); } catch (_) {}
      lsTrimmed = true;
    }
  }
  function lsRebuild(all) {
    try { const n = +localStorage.getItem(LS_COUNT) || 0; for (let i = 0; i < n; i++) localStorage.removeItem(LS_PREFIX + i); } catch (_) {}
    lsChunks = []; lsAppend(all);
  }
  const lsMetaGet = () => { try { return JSON.parse(localStorage.getItem(LS_META) || 'null'); } catch (_) { return null; } };
  const lsMetaPut = m => { try { localStorage.setItem(LS_META, JSON.stringify(m)); } catch (_) {} };

  /* ---------- meta (device id, seq, key) ---------- */
  async function saveMeta() { lsMetaPut(meta); await idbMetaPut(meta); }

  async function init() {
    try { db = await openDB(); } catch (e) { db = null; console.warn('IDB unavailable', e); }
    try { if (navigator.storage && navigator.storage.persist) meta.persisted = await navigator.storage.persist(); } catch (_) {}
    const mI = await idbMetaGet(), mL = lsMetaGet();
    meta = Object.assign({}, mL || {}, mI || {}, { persisted: meta.persisted });
    const fromIDB = await idbAll(), fromLS = lsLoad();
    const idbIds = new Set(fromIDB.map(e => e[0])), lsIds = new Set(fromLS.map(e => e[0]));
    [...fromIDB, ...fromLS].forEach(e => { if (valid(e)) events.set(e[0], e); });
    // heal local layers from each other
    const missIDB = [...events.values()].filter(e => !idbIds.has(e[0]));
    const missLS = [...events.values()].filter(e => !lsIds.has(e[0]));
    if (missIDB.length && db) await idbPut(missIDB).catch(() => {});
    if (missLS.length) { if (fromLS.length === 0 || missLS.length > 200) lsRebuild(sorted()); else lsAppend(missLS); }
    if (!meta.dev) meta.dev = rid(6);
    // seq must never repeat: take max of stored seq and any own event seq
    let maxSeq = meta.seq || 0;
    for (const id of events.keys()) { const [d, s] = id.split('.'); if (d === meta.dev && +s > maxSeq) maxSeq = +s; }
    meta.seq = maxSeq;
    await saveMeta();
    return { idb: !!db, fromIDB: fromIDB.length, fromLS: fromLS.length, total: events.size };
  }

  function sorted() {
    if (order) return order;
    order = [...events.values()].sort((a, b) => a[1] - b[1] || (a[0] < b[0] ? -1 : a[0] > b[0] ? 1 : 0));
    return order;
  }
  function emit(evs, source) { order = null; listeners.forEach(f => { try { f(evs, source); } catch (e) { console.error(e); } }); }

  async function add(type, payload) {
    meta.seq = (meta.seq || 0) + 1;
    const e = [meta.dev + '.' + meta.seq, nowMin(), type, payload ?? null];
    lsMetaPut(meta);                       // seq first, synchronously
    events.set(e[0], e); lsAppend([e]);
    try { if (db) await idbPut([e]); } catch (err) { console.warn('IDB put failed', err); }
    idbMetaPut(meta);
    emit([e], 'local');
    return e;
  }

  async function merge(list, source = 'remote') {
    const fresh = [];
    for (const e of list) if (valid(e) && !events.has(e[0])) { events.set(e[0], e); fresh.push(e); }
    if (!fresh.length) return 0;
    lsAppend(fresh);
    try { if (db) await idbPut(fresh); } catch (err) { console.warn('IDB merge failed', err); }
    emit(fresh, source);
    return fresh.length;
  }

  return {
    init, add, merge, all: sorted,
    has: id => events.has(id), get: id => events.get(id), size: () => events.size,
    on: f => listeners.push(f),
    meta: () => meta, setMeta: async (k, v) => { meta[k] = v; await saveMeta(); },
    info: () => ({ dev: meta.dev, seq: meta.seq, idb: !!db, lsTrimmed, persisted: !!meta.persisted, total: events.size }),
    rid, nowMin,
    kvGet: k => tx(META, 'readonly', s => s.get(k)).catch(() => null),
    kvPut: (k, v) => tx(META, 'readwrite', s => s.put(v, k)).catch(() => {})
  };
})();
