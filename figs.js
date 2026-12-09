/* Ossatura — figs.js : own drawings (SVG), black & white. Generated lazily on render. */
'use strict';
const Figs = (() => {
  const W = (vb, body, h) => `<svg class="fig" viewBox="${vb}" xmlns="http://www.w3.org/2000/svg" role="img"${h ? ` style="max-height:${h}px"` : ''}><defs><marker id="ah" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse"><path d="M0 0 L10 5 L0 10 z" fill="#000"/></marker><pattern id="hatch" width="6" height="6" patternUnits="userSpaceOnUse" patternTransform="rotate(45)"><line x1="0" y1="0" x2="0" y2="6" stroke="#000" stroke-width="1"/></pattern></defs><g fill="none" stroke="#000" stroke-width="1.6" font-family="Helvetica Neue,Arial,sans-serif" font-size="13">${body}</g></svg>`;
  const T = (x, y, s, o = '') => `<text x="${x}" y="${y}" fill="#000" stroke="none" ${o}>${s}</text>`;
  const ground = (x1, x2, y) => `<line x1="${x1}" y1="${y}" x2="${x2}" y2="${y}" stroke-width="2"/><rect x="${x1}" y="${y}" width="${x2 - x1}" height="8" fill="url(#hatch)" stroke="none"/>`;
  const arrow = (x1, y1, x2, y2, w = 1.6) => `<line x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}" stroke-width="${w}" marker-end="url(#ah)"/>`;
  const catenary = (x0, x1, yTop, sag, flip) => { let d = ''; const a = (x1 - x0) / 2, c = x0 + a, k = 2.2; const ch = x => Math.cosh(k * (x - c) / a); const m = Math.cosh(k); for (let i = 0; i <= 40; i++) { const x = x0 + (x1 - x0) * i / 40; const y = (ch(x) - 1) / (m - 1); const yy = flip ? yTop - sag * (1 - y) : yTop + sag * (1 - y); d += (i ? 'L' : 'M') + x.toFixed(1) + ' ' + yy.toFixed(1); } return d; };

  const F = {
    'chain-arch': () => W('0 0 640 300',
      `${T(20, 24, 'hanging chain — pure tension', 'font-weight="700"')}
       <line x1="40" y1="40" x2="40" y2="60" stroke-width="3"/><line x1="280" y1="40" x2="280" y2="60" stroke-width="3"/>
       <path d="${catenary(40, 280, 50, 110, false)}" stroke-width="2.4" stroke-dasharray="7 4"/>
       ${[80, 120, 160, 200, 240].map(x => arrow(x, 175, x, 205, 1.2)).join('')}${T(110, 228, 'loads hang from the chain', 'font-size="11"')}
       ${T(340, 24, 'same shape, inverted — pure compression', 'font-weight="700"')}
       <path d="${catenary(360, 600, 250, 160, true)}" stroke-width="3.2"/>
       ${[400, 440, 480, 520, 560].map(x => arrow(x, 70, x, 98, 1.2)).join('')}
       ${ground(340, 620, 252)}${T(430, 285, 'funicular arch: no bending', 'font-size="11"')}`),

    'thrust': () => W('0 0 640 280',
      `${T(20, 24, 'arch thrust', 'font-weight="700"')}
       <path d="M60 220 Q 180 40 300 220" stroke-width="3.2"/>${ground(30, 330, 222)}
       ${arrow(60, 205, 18, 205, 2.2)}${arrow(300, 205, 342, 205, 2.2)}${T(16, 196, 'H')}${T(330, 196, 'H')}
       ${arrow(60, 160, 60, 205, 1.4)}${arrow(300, 160, 300, 205, 1.4)}${T(66, 170, 'V', 'font-size="11"')}${T(306, 170, 'V', 'font-size="11"')}
       ${T(360, 24, 'flatter arch → larger thrust', 'font-weight="700"')}
       <path d="M380 220 Q 500 150 620 220" stroke-width="3.2"/>${ground(360, 640, 222)}
       ${arrow(380, 205, 350, 205, 3.6)}${arrow(620, 205, 640, 205, 3.6)}
       <line x1="380" y1="236" x2="620" y2="236" stroke-dasharray="3 3"/>${T(450, 258, 'tie (in tension) can absorb H', 'font-size="11"')}`),

    'beam-depth': () => W('0 0 640 260',
      `${T(20, 24, 'same plank, two orientations', 'font-weight="700"')}
       <rect x="40" y="70" width="240" height="12" fill="#fff"/><path d="M40 82 Q 160 130 280 82" stroke-dasharray="5 4"/>
       ${T(60, 160, 'flat: shallow section → large sag', 'font-size="12"')}
       <rect x="120" y="190" width="60" height="12" fill="url(#hatch)"/>${T(190, 202, 'section', 'font-size="11"')}
       <rect x="360" y="52" width="240" height="40" fill="#fff"/><path d="M360 92 Q 480 100 600 92" stroke-dasharray="5 4"/>
       ${T(370, 160, 'on edge: deep section → much stiffer', 'font-size="12"')}
       <rect x="470" y="175" width="12" height="60" fill="url(#hatch)"/>${T(490, 210, 'section', 'font-size="11"')}`),

    'fold': () => W('0 0 640 270',
      `${T(20, 24, 'flat sheet vs folded sheet', 'font-weight="700"')}
       <rect x="30" y="80" width="40" height="80" fill="url(#hatch)"/><rect x="250" y="80" width="40" height="80" fill="url(#hatch)"/>
       <path d="M70 80 Q 160 150 250 80" stroke-width="2.4"/>${T(110, 190, 'flat: collapses', 'font-size="12"')}
       <rect x="350" y="80" width="40" height="80" fill="url(#hatch)"/><rect x="570" y="80" width="40" height="80" fill="url(#hatch)"/>
       <line x1="390" y1="78" x2="570" y2="78" stroke-width="2.4"/>${T(420, 112, 'folded: spans', 'font-size="12"')}
       <path d="M400 220 l20 -30 l20 30 l20 -30 l20 30 l20 -30 l20 30 l20 -30 l20 30" stroke-width="2.4"/>
       ${T(405, 250, 'section: depth created by folding', 'font-size="11"')}`),

    'corrugation': () => W('0 0 640 230',
      `${T(20, 24, 'corrugated section (wave)', 'font-weight="700"')}
       <path d="${Array.from({ length: 9 }, (_, i) => { const x = 40 + i * 64; return `${i ? '' : 'M40 140 '}C ${x + 16} 60, ${x + 48} 60, ${x + 64} 140`; }).join(' ')}" stroke-width="3"/>
       <path d="${Array.from({ length: 9 }, (_, i) => { const x = 40 + i * 64; return `${i ? '' : 'M40 150 '}C ${x + 16} 70, ${x + 48} 70, ${x + 64} 150`; }).join(' ')}" stroke-width="1.2"/>
       ${arrow(330, 190, 330, 158, 1.2)}${arrow(330, 40, 330, 72, 1.2)}${T(340, 200, 'depth comes from the wave, not from thickness', 'font-size="12"')}`),

    'engel': () => W('0 0 640 330',
      `${['1  form-active', '2  vector-active', '3  section-active', '4  surface-active'].map((s, i) => `<rect x="${10 + (i % 2) * 315}" y="${10 + (i >> 1) * 160}" width="305" height="150"/>${T(22 + (i % 2) * 315, 32 + (i >> 1) * 160, s, 'font-weight="700"')}`).join('')}
       <path d="${catenary(40, 280, 60, 70, false)}" stroke-width="2.4"/><line x1="40" y1="60" x2="40" y2="150"/><line x1="280" y1="60" x2="280" y2="150"/>
       <path d="M355 140 L395 80 L435 140 L475 80 L515 140 L555 80 L595 140 M355 140 L595 140 M395 80 L555 80" stroke-width="2"/>
       <rect x="40" y="230" width="240" height="22" fill="url(#hatch)"/><line x1="50" y1="252" x2="50" y2="310" stroke-width="3"/><line x1="270" y1="252" x2="270" y2="310" stroke-width="3"/>
       <path d="M350 300 Q 480 170 610 300" stroke-width="3"/><path d="M372 300 Q 480 205 588 300" stroke-width="1"/>`),

    'load-path': () => W('0 0 640 300',
      `${T(20, 24, 'load path: from roof to ground', 'font-weight="700"')}
       <rect x="80" y="60" width="480" height="14" fill="url(#hatch)"/>${T(570, 72, 'slab', 'font-size="12"')}
       <rect x="80" y="74" width="480" height="26"/>${T(570, 92, 'beam', 'font-size="12"')}
       <rect x="110" y="100" width="20" height="140"/><rect x="510" y="100" width="20" height="140"/>${T(570, 170, 'columns', 'font-size="12"')}
       <rect x="90" y="240" width="60" height="18" fill="url(#hatch)"/><rect x="490" y="240" width="60" height="18" fill="url(#hatch)"/>${T(570, 254, 'foundations', 'font-size="12"')}
       ${ground(40, 600, 258)}
       ${arrow(320, 40, 320, 60, 2)}${arrow(300, 86, 140, 86, 1.6)}${arrow(340, 86, 500, 86, 1.6)}${arrow(120, 110, 120, 232, 2)}${arrow(520, 110, 520, 232, 2)}`),

    'iso-ribs': () => W('0 0 640 300',
      `${T(20, 24, 'isostatic ribs: ribs follow the lines of principal stress', 'font-weight="700"')}
       <rect x="40" y="50" width="560" height="220"/>
       ${Array.from({ length: 9 }, (_, i) => `<path d="M${40 + i * 70} 50 C ${80 + i * 60} 140, ${i * 70 - 20} 180, ${40 + i * 70} 270" stroke-width="2"/>`).join('')}
       ${Array.from({ length: 9 }, (_, i) => `<path d="M${40 + i * 70} 50 C ${i * 70} 140, ${100 + i * 70} 180, ${40 + i * 70} 270" stroke-width="1"/>`).join('')}`),

    'formwork': () => W('0 0 640 280',
      `${T(20, 24, 'cast in place: one huge timber mould', 'font-weight="700"')}
       <path d="M40 200 Q 160 70 280 200" stroke-width="3"/>
       ${Array.from({ length: 11 }, (_, i) => `<line x1="${50 + i * 22}" y1="${200 - Math.sin(Math.PI * (i + 0.5) / 11) * 100}" x2="${50 + i * 22}" y2="230" stroke-width="1"/>`).join('')}${ground(20, 300, 230)}
       ${T(40, 260, 'used once, very expensive for curves', 'font-size="11"')}
       ${T(340, 24, 'prefabricated: small units, one reusable mould', 'font-weight="700"')}
       ${Array.from({ length: 7 }, (_, i) => `<rect x="${360 + i * 36}" y="150" width="30" height="30" fill="${i === 3 ? 'url(#hatch)' : '#fff'}"/>`).join('')}
       <rect x="470" y="210" width="38" height="20" stroke-dasharray="4 3"/>${T(380, 250, 'mould → many identical pieces → assemble', 'font-size="11"')}
       ${arrow(489, 208, 489, 184, 1.2)}`),

    'ferro': () => W('0 0 640 240',
      `${T(20, 24, 'ferrocemento: many layers of fine steel mesh in mortar', 'font-weight="700"')}
       <rect x="60" y="70" width="520" height="70" fill="#fff" stroke-width="2"/>
       ${[0, 1, 2, 3, 4].map(k => `<path d="M70 ${82 + k * 12} ${Array.from({ length: 50 }, (_, i) => `L ${80 + i * 10} ${82 + k * 12 + (i % 2 ? 3 : -3)}`).join(' ')}" stroke-width="0.9"/>`).join('')}
       ${T(60, 170, 'very thin (a few centimetres), flexible, crack-resistant,', 'font-size="12"')}${T(60, 190, 'shaped without timber formwork', 'font-size="12"')}`)
  };
  return { get: id => (F[id] ? F[id]() : ''), has: id => !!F[id], ids: () => Object.keys(F) };
})();
