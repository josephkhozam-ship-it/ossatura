/* Ossatura — content.js : curriculum registry. Unit content is registered as LAZY loaders
   (functions) and only built on first access, so script load order never matters. */
'use strict';
const Content = (() => {
  const loaders = {}, built = {}, items = {}, lessons = {}, misc = {}, concepts = {}, lex = new Set();
  const UNITS = [
    { id: 'A1', sec: 'A', name: 'Structural intuition', ar: 'الحدس الإنشائي — من غير أرقام', pre: [] },
    { id: 'A2', sec: 'A', name: 'Ferrocemento & prefabrication', ar: 'الفيروتشيمنتو والتصنيع المسبق', pre: ['A1'] },
    { id: 'A3', sec: 'A', name: 'Isostatic ribs & corrugation', ar: 'الأضلاع الأيزوستاتيكية والتموّج', pre: ['A1', 'A2'] },
    { id: 'A4', sec: 'A', name: 'Works I — 1930–1945', ar: 'المشاريع ١', pre: ['A1'] },
    { id: 'A5', sec: 'A', name: 'Works II — Turin & Rome', ar: 'المشاريع ٢', pre: ['A2', 'A3', 'A4'] },
    { id: 'A6', sec: 'A', name: 'Works III — International', ar: 'المشاريع ٣', pre: ['A5'] },
    { id: 'A7', sec: 'A', name: 'The Nervi method', ar: 'منهج نيرفي', pre: ['A5'] }
  ];
  const BASE_LEX = ['tension', 'compression', 'bending', 'torsion', 'shear', 'catenary', 'parabola', 'funicular', 'thrust', 'arch', 'vault', 'dome',
    'load path', 'beam', 'slab', 'column', 'truss', 'space frame', 'cable', 'folded plate', 'corrugation', 'prestressing', 'post-tensioning',
    'isostatic ribs', 'cantilever', 'shell', 'membrane', 'form-active', 'vector-active', 'section-active', 'surface-active', 'height-active',
    'ferrocemento', 'reinforced concrete', 'cemento armato', 'prefabrication', 'formwork', 'buttress', 'tie', 'stiffness', 'strength',
    'Nervi', 'Torroja', 'Candela', 'Isler', 'Otto', 'Maillart', 'Musmeci', 'Morandi', 'Engel', 'Calatrava', 'Gaudi', 'Ponti', 'Bartoli', 'Nebbiosi',
    'Sondrio', 'Bologna', 'Rome', 'Milan', 'Turin', 'Florence', 'Lecco', 'Naples', 'Venice', 'Genoa',
    'Costruire correttamente', 'Scienza o arte del costruire', 'Structures', 'Nuove strutture'];
  BASE_LEX.forEach(w => lex.add(w));

  function register(unitId, fn) { loaders[unitId] = fn; }
  function build(uid) {
    if (built[uid] || !loaders[uid]) return built[uid];
    const d = loaders[uid]();                       // generator runs only now
    d.lessons.forEach((l, k) => { l.u = uid; l.k = k; lessons[l.id] = l; });
    d.items.forEach(it => { it.u = uid; items[it.id] = it; });
    Object.assign(misc, d.misc || {}); Object.assign(concepts, d.concepts || {});
    (d.lex || []).forEach(w => lex.add(w));
    built[uid] = d; return d;
  }
  const buildAll = () => Object.keys(loaders).forEach(build);
  const unit = id => { const u = UNITS.find(x => x.id === id); if (!u) return null; const d = build(id); return Object.assign({}, u, { ready: !!d, lessons: d ? d.lessons.map(l => l.id) : [], exam: d && d.exam }); };

  /* plain text → safe HTML; Latin runs isolated with <bdi> (prevents bidi breakage); **bold** */
  const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  function rich(s) {
    s = String(s ?? '');
    const re = /[A-Za-zÀ-ÿ][A-Za-zÀ-ÿ0-9 .,’'&\-–()/+]*[A-Za-zÀ-ÿ0-9.)]|[A-Za-zÀ-ÿ]/g;
    let out = '', last = 0;
    for (const m of s.matchAll(re)) { out += esc(s.slice(last, m.index)) + '<bdi>' + esc(m[0]) + '</bdi>'; last = m.index + m[0].length; }
    out += esc(s.slice(last));
    return out.replace(/\*\*(.+?)\*\*/g, '<b>$1</b>');
  }
  const para = s => String(s).split(/\n\n+/).map(p => `<p>${rich(p)}</p>`).join('');

  return {
    register, rich, para, esc,
    units: () => UNITS.map(u => unit(u.id)),
    unit, sections: () => [...new Set(UNITS.map(u => u.sec))],
    lesson: id => { buildAll(); return lessons[id]; },
    item: id => { buildAll(); return items[id]; },
    allItems: () => { buildAll(); return Object.values(items); },
    itemsOfLessons: ls => { buildAll(); const set = new Set(ls); return Object.values(items).filter(it => set.has(it.l)).map(it => it.id); },
    itemsOfUnit: u => { buildAll(); return Object.values(items).filter(it => it.u === u).map(it => it.id); },
    misc: code => { buildAll(); return misc[code]; },
    concept: c => { buildAll(); return concepts[c] || c; },
    lexicon: () => { buildAll(); return [...lex]; }
  };
})();
