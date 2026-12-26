// Bird friends: wall display. Plain script, no build step.
{
const $ = id => document.getElementById(id);
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const store = {
  get(k, d) { try { const v = localStorage.getItem('bf.' + k); return v == null ? d : JSON.parse(v); } catch { return d; } },
  set(k, v) { try { localStorage.setItem('bf.' + k, JSON.stringify(v)); } catch {} }
};

const S = {
  lib: [], places: [], parts: [], approved: {},
  mode: store.get('mode', 'wc'),            // 'wc' watercolor | 'an' anatomical
  zip: store.get('zip', '78757'),
  cfg: Object.assign({ key: '', look: 3, thr: 0.7, demo: false }, store.get('cfg', {})),
  sightings: [], source: '', lastOk: 0
};

const ICON = {
  wc: '<svg viewBox="0 0 24 24"><path d="M14.5 4.5l5 5L10 19l-4.5.5L6 15z"/><path d="M13 6l5 5"/><path d="M5.5 19.5c-1 .8-2.3 1-3 .5 1.2-.9 1-2.6 2.3-3.4"/></svg>',
  an: '<svg viewBox="0 0 24 24"><path d="M12 3l4 9-4 9-4-9z"/><path d="M12 12v5"/><circle cx="12" cy="11.5" r="1.2"/></svg>',
  close: '<svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="10"/><path d="M8.5 8.5l7 7M15.5 8.5l-7 7"/></svg>',
  play: '<svg viewBox="0 0 24 24"><path d="M7 5l12 7-12 7z"/></svg>',
  stop: '<svg viewBox="0 0 24 24"><rect x="6" y="6" width="12" height="12"/></svg>',
  ear: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5"><path d="M7 2v20M17 2v20M2 12h20"/></svg>',
  binoc: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6"><circle cx="7" cy="15" r="4"/><circle cx="17" cy="15" r="4"/><path d="M9 8h6M7 11V5h3v6M14 11V5h3v6"/></svg>'
};

// ---------- placeholder silhouette (shown until plates are approved, M-07) ----------
const CROWN = 'C128 36 136 32 144 33 C152 34 157 40 158 47';
const CREST = 'C127 34 128 24 129 14 L146 32 C152 34 157 40 158 47';
const BODY = 'M176 55 L158 61 C156 66 152 70 150 74 C148 88 140 104 122 112 C108 118 92 118 80 112 L66 112 L16 134 L10 124 L58 100 C56 90 62 76 76 66 C92 56 110 50 124 44 ';
const ANCHOR = { Crown:[140,34], Nape:[122,46], Mantle:[100,57], 'Wing bars':[104,80], Primaries:[80,96], Rump:[61,97], Tail:[30,125],
  Breast:[146,84], Belly:[115,112], Bill:[168,55], 'Eye-ring':[148,46] };
let uid = 0;
function silhouette(sp, flip) {
  const id = 'c' + (++uid), d = BODY + (sp.crest ? CREST : CROWN) + ' Z';
  const hatch = Array.from({ length: 16 }, (_, i) => `<path d="M${40 + i * 9} 125 l40 -70"/>`).join('');
  return `<svg viewBox="0 0 200 160" aria-hidden="true"><g class="sil" ${flip ? 'transform="matrix(-1 0 0 1 200 0)"' : ''}>
    <clipPath id="${id}"><path d="${d}"/></clipPath>
    <path d="${d}"/><path d="M80 78 C100 64 126 66 134 80 C118 92 96 96 64 104 Z" opacity=".35"/>
    <path d="M100 115 L97 140 M112 113 L114 140" stroke-width="3" style="stroke:var(--sil)"/>
    <g class="hatch" clip-path="url(#${id})">${hatch}</g>
    <circle cx="148" cy="46" r="2.4" style="fill:var(--paper);stroke:none"/></g></svg>`;
}

// page 2 label layer: standard parts + 1-3 species marks, drawn over the plate, never painted in
function markAnchor(m) {
  const t = m.toLowerCase();
  if (/crest|crown/.test(t)) return [134, 22];
  if (/bill/.test(t)) return [170, 56];
  if (/mask|face/.test(t)) return [154, 53];
  if (/eyebrow/.test(t)) return [146, 40];
  if (/necklace|throat/.test(t)) return [150, 70];
  if (/back/.test(t)) return [92, 60];
  if (/tail/.test(t)) return [22, 128];
  return [120, 90];
}
function labelLayer(sp, given) {
  const items = given || [
    ...S.parts.map(p => ({ t: p, a: ANCHOR[p] })),
    ...(sp.marks || []).map(m => ({ t: m, a: markAnchor(m), u: 1 }))
  ];
  const L = items.filter(i => i.a[0] < 118).sort((a, b) => a.a[1] - b.a[1]);
  const R = items.filter(i => i.a[0] >= 118).sort((a, b) => a.a[1] - b.a[1]);
  const col = (arr, x, anchor) => arr.map((it, i) => {
    const y = 10 + (i + .5) * (150 / arr.length);
    return `<line x1="${x + (anchor === 'end' ? 2 : -2)}" y1="${y - 2}" x2="${it.a[0]}" y2="${it.a[1]}"/><circle cx="${it.a[0]}" cy="${it.a[1]}" r=".9"/>
      <text x="${x}" y="${y}" text-anchor="${anchor}" class="${it.u ? 'uniq' : ''}">${esc(it.t)}</text>`;
  }).join('');
  return `<svg class="labels" viewBox="-70 0 340 160" aria-hidden="true">${col(L, -8, 'end')}${col(R, 208, 'start')}</svg>`;
}

// ---------- places, time ----------
const place = () => S.places.find(p => p.zip === S.zip) || S.places[0];
const stOf = (s, p) => s.st?.[p.as || p.id];   // a place can share another place's bird list (Albie's House uses Austin's)
function sunTimes(lat, lon, day = new Date()) {   // NOAA approximation, returns Date objects
  const rad = Math.PI / 180, start = new Date(day.getFullYear(), 0, 0);
  const n = Math.floor((day - start) / 864e5), g = 2 * Math.PI / 365 * (n - 1);
  const eq = 229.18 * (.000075 + .001868 * Math.cos(g) - .032077 * Math.sin(g) - .014615 * Math.cos(2 * g) - .040849 * Math.sin(2 * g));
  const dec = .006918 - .399912 * Math.cos(g) + .070257 * Math.sin(g) - .006758 * Math.cos(2 * g) + .000907 * Math.sin(2 * g);
  const ha = Math.acos(Math.cos(90.833 * rad) / (Math.cos(lat * rad) * Math.cos(dec)) - Math.tan(lat * rad) * Math.tan(dec)) / rad;
  const utc0 = Date.UTC(day.getFullYear(), day.getMonth(), day.getDate());
  return { rise: new Date(utc0 + (720 - 4 * (lon + ha) - eq) * 6e4), set: new Date(utc0 + (720 - 4 * (lon - ha) - eq) * 6e4) };
}
const ago = d => { const m = Math.round((Date.now() - d) / 6e4); return m < 1 ? 'just now' : m < 60 ? m + ' min ago' : Math.round(m / 60) + ' h ago'; };
const today = () => { const d = new Date(); return `${d.getFullYear()}-${d.getMonth() + 1}-${d.getDate()}`; };

// ---------- data: BirdWeather stations, then eBird, then demo ----------
function box(p, km) {
  const dLat = km / 111, dLon = km / (111 * Math.cos(p.lat * Math.PI / 180));
  return { ne: { lat: p.lat + dLat, lon: p.lon + dLon }, sw: { lat: p.lat - dLat, lon: p.lon - dLon } };
}
async function birdweather(p) {
  // Checked against the live endpoint 2026-12-21: works, CORS open (access-control-allow-origin: *).
  const q = `query($ne:InputLocation,$sw:InputLocation,$period:InputDuration,$c:Float){
    detections(first:250, ne:$ne, sw:$sw, period:$period, confidenceGte:$c){ nodes{ timestamp confidence species{ scientificName commonName } } } }`;
  const r = await fetch('https://app.birdweather.com/graphql', { method: 'POST', headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ query: q, variables: { ...box(p, 5), period: { count: S.cfg.look, unit: 'hour' }, c: S.cfg.thr } }), signal: AbortSignal.timeout(15000) });
  const j = await r.json();
  const nodes = j?.data?.detections?.nodes;
  if (!Array.isArray(nodes)) throw new Error('birdweather');
  return nodes.map(n => ({ sci: n.species?.scientificName, t: new Date(n.timestamp), conf: n.confidence, src: 'heard' }));
}
async function ebird(p) {
  if (!S.cfg.key) throw new Error('no key');
  const u = `https://api.ebird.org/v2/data/obs/geo/recent?lat=${p.lat}&lng=${p.lon}&dist=10&back=1`;
  const r = await fetch(u, { headers: { 'X-eBirdApiToken': S.cfg.key }, signal: AbortSignal.timeout(15000) });
  if (!r.ok) throw new Error('ebird ' + r.status);
  return (await r.json()).map(o => ({ sci: o.sciName, t: new Date(String(o.obsDt).replace(' ', 'T')), n: o.howMany || 1, src: 'rep' }));
}
function demo(p) {
  const pool = S.lib.filter(s => stOf(s, p)), out = [], now = Date.now();
  let seed = Math.floor(now / 6e5) + p.zip.length;
  const rnd = () => (seed = (seed * 9301 + 49297) % 233280) / 233280;
  const k = 4 + Math.floor(rnd() * 4);
  for (let i = 0; i < k && pool.length; i++) {   // demo shows approved birds first
    const ok = pool.filter(s => S.approved[s.id]), from = ok.length ? ok : pool;
    const s = pool.splice(pool.indexOf(from[Math.floor(rnd() * from.length)]), 1)[0];
    const c = 1 + Math.floor(rnd() * 9);
    for (let j = 0; j < c; j++) out.push({ sci: s.sci, t: new Date(now - rnd() * S.cfg.look * 36e5), conf: .7 + rnd() * .3, src: 'heard' });
  }
  return out;
}
// Last fallback with no live reports: birds usually present here this season (from species.json status), not live data.
const seasonNow = () => { const m = new Date().getMonth() + 1; return m >= 11 || m <= 3 ? 'winter' : m >= 5 && m <= 8 ? 'summer' : m <= 4 ? 'spring' : 'fall'; };
function usual(p) {
  const se = seasonNow(), fits = st => st === 'Resident' || (st === 'Winter' && se === 'winter') || (st === 'Summer' && se === 'summer') ||
    (/Migrant/.test(st || '') && (se === 'spring' || se === 'fall'));
  const pool = S.lib.filter(s => fits(stOf(s, p)) && S.approved[s.id]), out = [];
  let seed = Math.floor(Date.now() / 18e5) + p.zip.length;   // a new set of birds every 30 minutes
  const rnd = () => (seed = (seed * 9301 + 49297) % 233280) / 233280;
  for (let i = 0; i < 6 && pool.length; i++) out.push({ sci: pool.splice(Math.floor(rnd() * pool.length), 1)[0].sci, t: null, n: 0, src: 'usual' });
  return out;
}
async function refresh() {
  const p = place(), allow = new Set(S.lib.filter(s => !p.id || stOf(s, p)).map(s => s.sci));
  let raw = [], src = 'demo';
  if (!S.cfg.demo) {
    try { raw = (await birdweather(p)).filter(r => allow.has(r.sci) && !(r.conf < S.cfg.thr)); src = 'BirdWeather stations near ' + p.zip; } catch {}
    if (!raw.length) try { raw = (await ebird(p)).filter(r => allow.has(r.sci)); src = 'eBird reports near ' + p.zip; } catch {}
    if (!raw.length) { raw = usual(p); src = 'usual'; }
  }
  if (!raw.length) { raw = demo(p); src = 'demo'; }
  const by = {};
  for (const r of raw) {
    if (!allow.has(r.sci) || (r.conf != null && r.conf < S.cfg.thr)) continue;
    const o = by[r.sci] ??= { sci: r.sci, last: r.t, count: 0, src: r.src };
    o.count += r.n || 1; if (r.t > o.last) o.last = r.t;
  }
  S.sightings = Object.values(by).sort((a, b) => b.last - a.last).slice(0, 8);
  S.source = src; S.lastOk = Date.now();
  const log = store.get('today', {});
  const ids = log.d === today() ? log.ids : [];
  for (const s of S.sightings) if (s.src !== 'usual' && !ids.includes(s.sci)) ids.push(s.sci);
  store.set('today', { d: today(), ids });
  draw();
}

// ---------- home: a painted oak branch, one per season ----------
// Watercolor branch in four seasons (same shape), one engraved branch for pen mode, on transparent ground over the paper.
// Perches sit on the painted limbs' upper edges, found from the unprocessed winter painting.
// They are chosen so that every bird's tap area (birds are capped at robin size on the branch) stays at least 48 points from its neighbours.
// A landscape screen shows the branch as painted; a portrait screen turns it about 30 degrees so it climbs from
// the bottom-left corner into the upper right and fills about 80% of the height. Birds always stay upright.
// A perch is [x, y, tallest a bird may be there]. cling is a spot on the side of a steep limb, [x, y, lean from upright in degrees],
// for a bird painted gripping a trunk (home.cling in approved.json); it stands in for the first perch.
const LAYOUT = {
  L: { view: '0 0 1440 1000', perch: [[766, 310], [622, 714], [470, 404], [278, 628], [1142, 342], [1054, 747]], cling: [850, 455, 45] },
  P: { view: '0 0 1000 1440', perch: [[502, 958], [207, 784], [601, 458], [841, 797], [222, 1007, 225], [856, 243, 240]], cling: [505, 735, 28], m: [0.8271, -0.4775, 0.4775, 0.8271, -374.3241, 674.3769] }
};
const BIRD_W = 175;   // 25% larger than before, so birds are the focal point
let perches = [], clingAt = null, orient = '';
function layout() {
  const o = innerHeight > innerWidth ? 'P' : 'L', Lo = LAYOUT[o];
  if (o === orient) return false;
  orient = o; $('scene').setAttribute('viewBox', Lo.view);
  $('tree').setAttribute('transform', Lo.m ? `matrix(${Lo.m.join(' ')})` : '');
  perches = Lo.perch.map(([x, y, tall = Infinity]) => ({ x, y, tall, edge: +Lo.view.split(' ')[2], w: BIRD_W }));
  clingAt = { x: Lo.cling[0], y: Lo.cling[1], lean: Lo.cling[2], w: BIRD_W };
  return true;
}
function season(d = new Date()) {   // by equinox and solstice dates, northern hemisphere
  const q = new URLSearchParams(location.search).get('season');
  if (['spring', 'summer', 'autumn', 'winter'].includes(q)) return q;
  const md = (d.getMonth() + 1) * 100 + d.getDate();
  return md >= 1221 || md < 320 ? 'winter' : md < 621 ? 'spring' : md < 922 ? 'summer' : 'autumn';
}
function buildTree() {
  const src = `branch/${S.mode === 'an' ? 'an' : season()}.webp`, img = $('branch');
  if (img && img.getAttribute('href') !== src) img.setAttribute('href', src);
}
// A bird painted on the side of a trunk: turned so its feet and tail tip both rest on a limb that leans `lean` degrees from upright.
function clinging(hm, x, y, len, lean) {
  const k = len / hm.h, [gx, gy, tx, ty] = hm.cling, turn = lean - Math.atan2(gx - tx, ty - gy) * 180 / Math.PI;
  return { x: x - gx * k, y: y - gy * k, w: hm.w * k, h: len, turn: `rotate(${turn.toFixed(1)} ${x} ${y})` };
}
function figure(sp, right, P) {   // bird drawn so its toes rest on the perch point
  figure.box = null;
  const A = S.approved[sp.id], hm = A?.home?.[S.mode];
  if (hm?.cling && P.lean != null) {
    const b = clinging(hm, P.x, P.y, P.w * 1.5 * Math.min(A.size || 1, 1), P.lean), a = P.lean * Math.PI / 180;
    figure.box = { x: b.x, y: b.y, w: b.w, h: b.h, flip: hm.right };
    return `<g transform="${b.turn}"><circle class="halo" cx="${(b.x + b.w * .3).toFixed(1)}" cy="${(b.y + b.h * .42).toFixed(1)}" r="${(b.h * .5).toFixed(1)}"/>` +
      `<rect class="hit" x="${(b.x - 12).toFixed(1)}" y="${(b.y - 12).toFixed(1)}" width="${(b.w + 44).toFixed(1)}" height="${(b.h + 24).toFixed(1)}" rx="24"/></g>` +
      `<circle class="tapdot" cx="${(P.x + 34 * Math.cos(a)).toFixed(1)}" cy="${(P.y + 34 * Math.sin(a)).toFixed(1)}" r="5.5"/>` +
      `<image href="${esc(hm.src)}" x="${b.x.toFixed(1)}" y="${b.y.toFixed(1)}" width="${b.w.toFixed(1)}" height="${b.h.toFixed(1)}" transform="${b.turn}"/>`;
  }
  const flip = hm ? !!right !== !!hm.right : right;   // most birds are painted facing left; home.right marks the others
  if (hm?.bare) {   // twig-free cut-out: toes land on the painted branch, with a soft contact shadow
    const fx = flip ? 1 - hm.fx : hm.fx, fit = Math.min((P.x - 4) / fx, (P.edge - 4 - P.x) / (1 - fx));   // never past the side of the scene
    const w = Math.min(P.w * 1.43 * Math.min(A.size || 1, 1), P.tall * hm.w / hm.h, fit),   // 10% larger again (chris, 21 Dec)
         // large birds capped at robin size so tap areas keep their spacing
       h = w * hm.h / hm.w;
    const x = P.x - w * fx, y = P.y + 8 - h * hm.fy;   // toes sink a little, gripping round the limb
    figure.box = { x, y, w, h, flip: right };
    const cx = x + w / 2, cy = y + h * .5, r = Math.max(w, h) * .62;   // soft halo: clears leaves behind the bird and marks a touch target
    return `<circle class="halo" cx="${cx.toFixed(1)}" cy="${cy.toFixed(1)}" r="${r.toFixed(1)}"/>` +
      `<rect class="hit" x="${(x - 12).toFixed(1)}" y="${(y - 12).toFixed(1)}" width="${(w + 24).toFixed(1)}" height="${(h * hm.fy + 44).toFixed(1)}" rx="24"/>` +
      `<ellipse class="shade" cx="${P.x.toFixed(1)}" cy="${(P.y + 2).toFixed(1)}" rx="${(w * .22).toFixed(1)}" ry="7"/>` +
      `<circle class="tapdot" cx="${P.x.toFixed(1)}" cy="${(P.y + 30).toFixed(1)}" r="5.5"/>` +
      `<image href="${esc(hm.src)}" x="${x.toFixed(1)}" y="${y.toFixed(1)}" width="${w.toFixed(1)}" height="${h.toFixed(1)}" ${flip ? `transform="matrix(-1 0 0 1 ${(2 * x + w).toFixed(1)} 0)"` : ''}/>`;
  }
  if (hm) {   // older cut-out that still carries the plate's own oak sprig
    const w = P.w * 1.45, h = w * hm.h / hm.w, x = P.x - w / 2, y = P.y - h * .86;
    return `<image href="${esc(hm.src)}" x="${x.toFixed(1)}" y="${y.toFixed(1)}" width="${w.toFixed(1)}" height="${h.toFixed(1)}" ${flip ? `transform="matrix(-1 0 0 1 ${2 * P.x} 0)"` : ''}/>`;
  }
  const h = P.w * .8, x = P.x - P.w * (flip ? .475 : .525), y = P.y - h * .875;
  return silhouette(sp, flip).replace('<svg ', `<svg x="${x.toFixed(1)}" y="${y.toFixed(1)}" width="${P.w}" height="${h}" `);
}
// labeled engraving plate: image in 1200x896 units, labels in side columns placed near their points
function labeledPlate(src, items = []) {
  const side = arr => { const ys = arr.map(i => i.y); for (let i = 1; i < ys.length; i++) ys[i] = Math.max(ys[i], ys[i - 1] + 58);
    const over = ys.length ? ys[ys.length - 1] - 850 : 0; if (over > 0) { ys[ys.length - 1] -= over; for (let i = ys.length - 2; i >= 0; i--) ys[i] = Math.min(ys[i], ys[i + 1] - 58); } return ys; };
  const col = (arr, x, anchor) => { const ys = side(arr); return arr.map((it, n) => `<line x1="${x + (anchor === 'end' ? 12 : -12)}" y1="${ys[n]}" x2="${it.x}" y2="${it.y}"/><circle cx="${it.x}" cy="${it.y}" r="4.5"/><text x="${x}" y="${ys[n] + 9}" text-anchor="${anchor}" class="${it.u ? 'uniq' : ''}">${esc(it.t)}</text>`).join(''); };
  const xs = items.map(i => i.x).sort((a, b) => a - b), mid = xs.length ? (xs[0] + xs[xs.length - 1]) / 2 : 600;   // split around the subject's own middle
  const L = items.filter(i => i.x < mid).sort((a, b) => a.y - b.y), R = items.filter(i => i.x >= mid).sort((a, b) => a.y - b.y);
  return `<svg class="lp" viewBox="-470 30 2140 840" role="img"><image href="${esc(src)}" x="0" y="0" width="1200" height="896"/><g class="labels2">${col(L, -30, 'end')}${col(R, 1230, 'start')}</g></svg>`;
}
const binoc = P => `<g transform="translate(${P.x + P.w * .3} ${P.y - P.w * .95}) scale(1.6)" opacity=".7" style="stroke:var(--ink);fill:none;stroke-width:1.4"><circle cx="7" cy="15" r="4"/><circle cx="17" cy="15" r="4"/><path d="M9 8h6M7 11V5h3v6M14 11V5h3v6"/></g>`;
// pen mode only: a field-guide callout with each bird's name, placed beside the bird where it clears the others
function callouts(parts, W, H) {
  const FS = 36, LH = 40, placed = parts.filter(p => p.box).map(p => ({ x0: p.box.x, y0: p.box.y, x1: p.box.x + p.box.w, y1: p.box.y + p.box.h }));
  const hit = r => r.x0 < 12 || r.x1 > W - 12 || r.y0 < 12 || r.y1 > H - 12 || placed.some(q => r.x0 < q.x1 + 8 && r.x1 > q.x0 - 8 && r.y0 < q.y1 + 8 && r.y1 > q.y0 - 8);
  return parts.map(({ x, box: b }) => {
    if (!b) return '';
    const name = x.sp.com, cut = name.length > 13 && name.includes(' ') ? name.lastIndexOf(' ', Math.ceil(name.length / 2) + 2) : -1;
    const lines = cut > 0 ? [name.slice(0, cut), name.slice(cut + 1)] : [name];
    const tw = Math.max(...lines.map(l => l.length)) * FS * .5, th = lines.length * LH;
    const ax = b.x + b.w * (b.flip ? .72 : .28), ay = b.y + b.h * .3;   // a point on the bird's head and shoulder
    const head = b.flip ? 1 : -1, gap = 46;
    const tries = [[head, -1], [head, 0], [-head, -1], [-head, 0], [0, -1], [head, 1], [-head, 1], [0, 1]];
    for (const [sx, sy, force] of [...tries, [head, -1, 1], [-head, -1, 1]]) {   // last resort: allow touching a neighbour, never leave a bird unnamed
      let tx, anchor, ty = sy < 0 ? b.y - th * .4 : sy > 0 ? b.y + b.h - th * .3 : ay - th / 2;
      if (sx < 0) { tx = b.x - gap; anchor = 'end'; } else if (sx > 0) { tx = b.x + b.w + gap; anchor = 'start'; } else { tx = b.x + b.w / 2; anchor = 'middle'; ty = sy > 0 ? b.y + b.h + 34 : b.y - th - 30; }
      const r = { x0: anchor === 'end' ? tx - tw : anchor === 'middle' ? tx - tw / 2 : tx, y0: ty, y1: ty + th };
      r.x1 = r.x0 + tw;
      if (force ? (r.x0 < 12 || r.x1 > W - 12) : hit(r)) continue;
      placed.push(r);
      const ex = anchor === 'end' ? tx + 10 : anchor === 'start' ? tx - 10 : tx, ey = anchor === 'middle' ? (sy > 0 ? ty - 6 : ty + th + 6) : ty + th / 2 - 4;
      return `<g class="callout"><line x1="${ax.toFixed(1)}" y1="${ay.toFixed(1)}" x2="${ex.toFixed(1)}" y2="${ey.toFixed(1)}"/><circle cx="${ax.toFixed(1)}" cy="${ay.toFixed(1)}" r="5"/>` +
        `<text x="${tx.toFixed(1)}" y="${ty.toFixed(1)}" text-anchor="${anchor}">${lines.map((l, k) => `<tspan x="${tx.toFixed(1)}" dy="${k ? LH : FS * .82}">${esc(l)}</tspan>`).join('')}</text></g>`;
    }
    return '';
  });
}
function draw() {
  const flock = $('flock'), sp = sci => S.lib.find(s => s.sci === sci);
  let list = S.sightings.map(s => ({ s, sp: sp(s.sci) })).filter(x => x.sp), faded = false;
  if (!list.length) {   // quiet state: the empty limb with today's earlier visitors faded back
    const log = store.get('today', {});
    list = (log.d === today() ? log.ids : []).slice(-5).map(sci => ({ s: null, sp: sp(sci) })).filter(x => x.sp);
    faded = true;
  }
  list = list.slice(0, perches.length);
  const c = list.findIndex(x => S.approved[x.sp.id]?.home?.[S.mode]?.cling);
  if (c > 0) [list[0], list[c]] = [list[c], list[0]];   // only one spot to cling to, and no place has two such birds
  const W = orient === 'P' ? 1000 : 1440, H = orient === 'P' ? 1440 : 1000;
  const parts = list.map((x, i) => {
    const P = i === 0 && c >= 0 ? clingAt : perches[i], right = P.x > W * .62 ? 1 : i % 2;   // near the right edge birds face out, so tails stay on the screen
    return { x, i, P, html: figure(x.sp, right, P), box: figure.box };
  });
  const tags = S.mode === 'an' ? callouts(parts, W, H) : [];
  flock.innerHTML = parts.map(({ x, i, P, html }) =>
    `<g class="bird" data-i="${i}" role="button" tabindex="0" aria-label="${esc(x.sp.com)}">${html}${tags[i] || ''}${x.s?.src === 'rep' ? binoc(P) : ''}</g>`).join('');
  flock.querySelectorAll('.bird').forEach((b, i) => {
    b.onclick = () => openCard(list[+b.dataset.i]);
    setTimeout(() => b.classList.add(faded ? 'faded' : 'in'), 60 + i * 350);
  });
}
function setMode(m) {
  S.mode = m; store.set('mode', m);
  document.body.classList.toggle('an', m === 'an');
  buildTree();
  $('modeBtn').innerHTML = ICON[m === 'wc' ? 'an' : 'wc'];   // shows the mode you switch to
  const bs = document.querySelectorAll('.bird');
  bs.forEach(b => b.classList.remove('in'));
  setTimeout(draw, bs.length ? 900 : 0);
}

// ---------- detail card ----------
let closeT, audio, page = 1;
function openCard(x) {
  page = 1; renderCard(x);
  $('detail').classList.add('on');
  clearTimeout(closeT); closeT = setTimeout(closeCard, 60000);
}
function closeCard() { closeZoom(); $('detail').classList.remove('on'); clearTimeout(closeT); if (audio) { audio.pause(); audio = null; } }
function renderCard(x) {
  const sp = x.sp, ap = S.approved[sp.id] || {}, p = place(), an = S.mode === 'an';
  const sexes = sp.alike ? [['m', 'Sexes look alike']] : [['m', 'Male'], ['f', 'Female']];
  let plates;
  if (an && ap.an) {   // anatomical study sheet: full bird, skull, one plate special to this bird, and its feathers
    const set = [['full', 'Full bird'], ['skull', 'Skull'], ['third', ap.an.thirdName || 'Study'], ['feather', 'Feathers']].filter(([k]) => ap.an[k]);
    plates = `<div class="sheet ${page === 2 ? 'bare' : ''}" id="sheet">${set.map(([k, t]) => `<figure class="plate">${labeledPlate(ap.an[k], ap.labels?.[k])}<figcaption>${t}</figcaption></figure>`).join('')}</div>
      <div class="dots">${set.map((_, i) => `<button class="dot" data-i="${i}" aria-label="Plate ${i + 1}"></button>`).join('')}</div>`;
  } else if (!an && ap.wc) {
    const set = ap.wc.feather ? [...sexes, ['feather', 'Feathers']] : sexes;
    plates = `<div class="plates n${set.length}">${set.map(([k, t]) => `<div class="plate"><div class="fig"><img src="${esc(ap.wc[k] || ap.wc.m)}" alt=""></div>${t}</div>`).join('')}</div>`;
  } else {
    plates = `<div class="plates ${an && page === 2 ? 'lab' : ''}">${sexes.slice(0, an && page === 2 ? 1 : 2).map(([k, t]) => `<div class="plate"><div class="fig">${silhouette(sp, 0)}${an && page === 2 ? labelLayer(sp) : ''}</div>${t}</div>`).join('')}</div>`;
  }
  const au = ap.audio;
  const status = stOf(sp, p) || 'Not on this location’s list';
  const s = x.s;
  $('card').innerHTML = `
    <button class="xbtn" id="cx" aria-label="Back to the birds">${ICON.close}</button>
    <h2>${esc(sp.com)}</h2><div class="sci">${esc(sp.sci)}</div>
    ${plates}
    <div class="row">
      <button class="pill" id="song" ${au ? '' : 'disabled'}>${ICON.play}<span>${au ? 'Play song' : 'Song awaiting approval'}</span></button>
      ${an ? `<button class="pill" id="pg">${ap.an ? (page === 1 ? 'Hide labels' : 'Show labels') : (page === 1 ? 'Show labeled parts' : 'Hide labels')}</button>` : ''}
    </div>
    <div class="facts"><span><b>${esc(p.name.split(',')[0])}:</b> ${esc(status)}</span>
      ${s?.src === 'usual' ? `<span><b>Usually here in ${seasonNow()}</b> (no live reports nearby right now)</span>`
        : s ? `<span><b>${s.src === 'rep' ? 'Reported' : 'Last heard'}:</b> ${ago(s.last)}</span><span><b>Today:</b> ${s.count}</span>` : '<span>Seen earlier today</span>'}</div>
    <p class="prof">${sp.profile ? esc(sp.profile) : 'Profile not yet written.'}</p>
    ${ap[S.mode] ? '' : '<div class="draft">Silhouette shown until this bird’s plates are approved.' + (sp.profile ? ' Profile is a draft awaiting approval.' : '') + '</div>'}
    <button class="cmode" id="cm" aria-label="${S.mode === 'wc' ? 'Show black-and-white engraving' : 'Show watercolor'}">${ICON[S.mode === 'wc' ? 'an' : 'wc']}</button>
    <div class="cred">Data: ${S.source === 'demo' ? 'demo data (no live source connected)' : S.source === 'usual' ? 'birds usually here in ' + seasonNow() + ' (no live reports)' : esc(S.source)}${S.source.startsWith('eBird') ? ' · eBird.org' : S.source.startsWith('BirdWeather') ? ' · BirdWeather' : ''}${au ? ' · Song: ' + esc(au.recordist) + ', xeno-canto ' + esc(au.xc) + ', ' + esc(au.license) : ''}</div>`;
  const sh = $('sheet');
  if (sh) document.querySelectorAll('.dot').forEach(d => d.onclick = e => { e.stopPropagation(); sh.children[+d.dataset.i].scrollIntoView({ behavior: 'smooth', block: 'nearest', inline: 'start' }); });
  $('cx').onclick = e => { e.stopPropagation(); closeCard(); };
  document.querySelectorAll('#card .plate').forEach(f => f.onclick = e => {   // tap a plate to see it full screen
    const art = f.querySelector('svg.lp, .fig img, .fig svg'); if (!art) return;
    e.stopPropagation();
    if (!sh) return openZoom([art.cloneNode(true)]);
    openZoom([...sh.querySelectorAll('svg.lp')].map(a => a.cloneNode(true)), [...sh.children].indexOf(f), sh.classList.contains('bare'));   // the bird's anatomical plates open as a carousel
  });
  $('cm').onclick = e => { e.stopPropagation(); page = 1; setMode(S.mode === 'wc' ? 'an' : 'wc'); renderCard(x); $('card').scrollTop = 0; clearTimeout(closeT); closeT = setTimeout(closeCard, 60000); };   // same bird, other art style
  const pg = $('pg'); if (pg) pg.onclick = e => { e.stopPropagation(); page = page === 1 ? 2 : 1; renderCard(x); };
  const sb = $('song');
  if (au) sb.onclick = e => {
    e.stopPropagation();
    if (audio) { audio.pause(); audio = null; sb.innerHTML = ICON.play + '<span>Play song</span>'; return; }
    audio = new Audio(au.src); audio.volume = .6;
    audio.onended = () => { audio = null; sb.innerHTML = ICON.play + '<span>Play song</span>'; };
    audio.play().catch(() => {}); sb.innerHTML = ICON.stop + '<span>Stop</span>';
  };
}
// ---------- full-screen plate: pinch, drag, double-tap or scroll to zoom; swipe for the bird's other plates ----------
// i = plate being shown or moved to, pos = where the carousel is now (fractional mid-swipe). Both run past the ends, and zApply wraps them.
const Z = { k: 1, x: 0, y: 0, pts: new Map(), d0: 0, k0: 1, lastTap: 0, n: 0, i: 0, pos: 0, raf: 0, sw: null };
const zMod = i => ((i % Z.n) + Z.n) % Z.n;
function zApply() {   // each plate sits at its shortest distance around the loop, so the last one leads into the first
  [...$('zin').children].forEach((el, j) => {
    const off = zMod(j - Z.pos + Z.n / 2) - Z.n / 2, cur = j === zMod(Z.i);
    el.style.transform = `translate(calc(${off * 100}% + ${cur ? Z.x : 0}px),${cur ? Z.y : 0}px) scale(${cur ? Z.k : 1})`;
    el.style.visibility = Math.abs(off) < 1 ? '' : 'hidden';
  });
}
function zClamp() { Z.k = Math.min(4, Math.max(1, Z.k)); if (Z.k === 1) { Z.x = 0; Z.y = 0; } }
function openZoom(nodes, i = 0, bare = false) {
  const zin = $('zin'); cancelAnimationFrame(Z.raf);
  zin.replaceChildren(...nodes.map(n => { const d = document.createElement('div'); d.className = 'zs'; d.appendChild(n); return d; }));
  zin.classList.toggle('bare', bare); $('zoom').classList.toggle('many', nodes.length > 1);
  $('zdots').innerHTML = nodes.length > 1 ? nodes.map((_, j) => `<button class="dot" data-i="${j}" aria-label="Plate ${j + 1}"></button>`).join('') : '';
  Object.assign(Z, { k: 1, x: 0, y: 0, k0: 1, lastTap: 0, n: nodes.length, i, pos: i, sw: null }); Z.pts.clear(); zApply(); zDots(); $('zoom').classList.add('on');
}
function zDots() { [...$('zdots').children].forEach((d, j) => d.setAttribute('aria-current', j === zMod(Z.i))); }
function zGo(i) {   // glide to plate i and leave the card behind on the same plate
  cancelAnimationFrame(Z.raf);
  if (i !== Z.i) { Object.assign(Z, { k: 1, x: 0, y: 0, k0: 1, i }); zDots(); const sh = $('sheet'); if (sh) sh.scrollLeft = sh.children[zMod(i)].offsetLeft - sh.children[0].offsetLeft; }
  const from = Z.pos, t0 = performance.now(), ms = matchMedia('(prefers-reduced-motion:reduce)').matches ? 0 : 320;
  const step = now => {
    const t = ms ? Math.min(1, Math.max(0, now - t0) / ms) : 1;
    Z.pos = t < 1 ? from + (i - from) * (1 - (1 - t) ** 3) : i; zApply();
    if (t < 1) Z.raf = requestAnimationFrame(step);
  };
  step(t0);
}
function closeZoom() { cancelAnimationFrame(Z.raf); $('zoom').classList.remove('on'); $('zin').innerHTML = ''; }
function zoomAt(k, cx, cy) {   // keep the point under the finger still while scaling
  const r = $('zoom').getBoundingClientRect(), ox = cx - r.left - r.width / 2, oy = cy - r.top - r.height / 2, k1 = Math.min(4, Math.max(1, k));
  Z.x = ox - (ox - Z.x) * k1 / Z.k; Z.y = oy - (oy - Z.y) * k1 / Z.k; Z.k = k1; zClamp(); zApply();
}
(() => {
  const zv = $('zoom');
  $('zx').onclick = e => { e.stopPropagation(); closeZoom(); clearTimeout(closeT); closeT = setTimeout(closeCard, 60000); };   // back to the bird card
  $('zdots').onclick = e => {
    const d = e.target.closest('.dot'); if (!d) return;
    clearTimeout(closeT); closeT = setTimeout(closeCard, 60000);
    let s = +d.dataset.i - zMod(Z.i); if (Math.abs(s) > Z.n / 2) s -= Math.sign(s) * Z.n;   // the short way around
    zGo(Z.i + s);
  };
  zv.addEventListener('pointerdown', e => {
    if (e.target.closest('#zx, .dot')) return;
    zv.setPointerCapture(e.pointerId); Z.pts.set(e.pointerId, [e.clientX, e.clientY]);
    clearTimeout(closeT); closeT = setTimeout(closeCard, 60000);
    if (Z.pts.size === 2) { const [a, b] = [...Z.pts.values()]; Z.d0 = Math.hypot(a[0] - b[0], a[1] - b[1]); Z.k0 = Z.k; if (Z.sw) { Z.sw = null; zGo(Z.i); } }
    if (Z.pts.size === 1) { const now = Date.now(); if (now - Z.lastTap < 300) zoomAt(Z.k > 1.2 ? 1 : 2.5, e.clientX, e.clientY); Z.lastTap = now; }
    if (Z.pts.size === 1 && Z.k === 1 && Z.n > 1) { cancelAnimationFrame(Z.raf); Z.sw = { x: e.clientX, y: e.clientY, pos: Z.pos, on: false, v: 0, t: e.timeStamp }; }
  });
  zv.addEventListener('pointermove', e => {
    if (!Z.pts.has(e.pointerId)) return;
    const prev = Z.pts.get(e.pointerId); Z.pts.set(e.pointerId, [e.clientX, e.clientY]);
    if (Z.pts.size === 2) { const [a, b] = [...Z.pts.values()]; zoomAt(Z.k0 * Math.hypot(a[0] - b[0], a[1] - b[1]) / Z.d0, (a[0] + b[0]) / 2, (a[1] + b[1]) / 2); }
    else if (Z.k > 1) { Z.x += e.clientX - prev[0]; Z.y += e.clientY - prev[1]; zApply(); }
    else if (Z.sw) {
      const s = Z.sw, dx = e.clientX - s.x;
      if (!s.on && Math.abs(dx) > 10 && Math.abs(dx) > Math.abs(e.clientY - s.y)) { s.on = true; Z.lastTap = 0; }   // a swipe never counts as half of a double tap
      s.v = (e.clientX - prev[0]) / Math.max(1, e.timeStamp - s.t); s.t = e.timeStamp;
      if (s.on) { Z.pos = s.pos - dx / zv.clientWidth; zApply(); }
    }
  });
  const up = e => {
    if (!Z.pts.delete(e.pointerId)) return;
    if (Z.pts.size < 2) Z.k0 = Z.k;
    if (!Z.pts.size && Z.k > 1 && Z.k < 1.08) { Z.k = 1; zClamp(); zApply(); }   // a pinch that ends almost at full size lands there, so swiping works again
    const s = Z.sw; Z.sw = null; if (!s) return;
    const dx = e.clientX - s.x, v = e.timeStamp - s.t < 80 ? s.v : 0, dir = Math.sign(dx);
    const turn = s.on && e.type === 'pointerup' && (Math.abs(v) > .3 ? Math.sign(v) === dir : Math.abs(dx) > zv.clientWidth * .18);   // a flick, or a slow drag far enough
    zGo(turn ? Z.i - dir : Z.i);
  };
  zv.addEventListener('pointerup', up); zv.addEventListener('pointercancel', up);
  zv.addEventListener('wheel', e => { e.preventDefault(); zoomAt(Z.k * Math.exp(-e.deltaY / 300), e.clientX, e.clientY); }, { passive: false });
})();
$('detail').onclick = e => { if (e.target.id === 'detail') closeCard(); else { clearTimeout(closeT); closeT = setTimeout(closeCard, 60000); } };

// ---------- zip pad (M-03) ----------
let typed = '';
function drawPad() {
  const by = store.get('locBy', 'zip'), cur = k => p => p.zip === S.zip && by === k ? 'cur' : '';
  $('houses').innerHTML = S.places.filter(p => p.house).map(p => `<button class="${cur('house')(p)}" data-z="${p.zip}" data-by="house">${esc(p.house)}</button>`).join('');
  $('cities').innerHTML = S.places.filter(p => p.city).map(p => `<button class="${cur('city')(p)}" data-z="${p.zip}" data-by="city">${esc(p.city)}</button>`).join('');
  const pres = S.places.map(p => `<button class="pre ${cur('zip')(p)}" data-z="${p.zip}" style="grid-column:span ${S.places.length === 2 ? '1' : '1'}">${p.zip}</button>`).join('');
  $('pad').innerHTML = `<div id="zipField">${typed || '&nbsp;'}</div>${[1,2,3,4,5,6,7,8,9].map(n => `<button data-d="${n}">${n}</button>`).join('')}
    <button data-d="back" aria-label="Delete">&#x2039;</button><button data-d="0">0</button><button data-d="ok" aria-label="Done">&#x2713;</button>
    <div style="grid-column:1/-1;display:grid;grid-template-columns:repeat(${S.places.length > 3 ? 3 : S.places.length},1fr);gap:12px">${pres}</div>`;
}
// a short card naming the chosen place, then a quick fade back to the birds
let placeT;
function showPlace() {
  const p = place(), by = store.get('locBy', 'zip'), st = p.name.split(',').pop().trim();
  const title = by === 'house' && p.house ? p.house : by === 'city' && p.city ? p.city : p.zip;
  const sub = by === 'house' ? `${p.city || p.name.split(',')[0]}, ${st}` : by === 'city' ? `${st} · ${p.zip}` : p.name;
  const el = $('placeCard');
  el.innerHTML = `<svg viewBox="0 0 24 24"><path d="M12 21s-6.5-5.6-6.5-11a6.5 6.5 0 0 1 13 0c0 5.4-6.5 11-6.5 11z"/><circle cx="12" cy="10" r="2.4"/></svg><h2>${esc(title)}</h2><p>${esc(sub)}</p>`;
  clearTimeout(placeT); el.classList.remove('out'); el.classList.add('on');
  placeT = setTimeout(() => { el.classList.add('out'); placeT = setTimeout(() => el.classList.remove('on', 'out'), 700); }, 1500);
}
function useZip(z) {
  if (!S.places.some(p => p.zip === z)) {   // offline ZCTA lookup for other zips comes later; unknown zips shake
    const f = $('zipField'); f.classList.remove('shake'); void f.offsetWidth; f.classList.add('shake'); typed = ''; setTimeout(() => { f.innerHTML = '&nbsp;'; }, 450); return;
  }
  S.zip = z; store.set('zip', z); typed = ''; S.sightings = [];
  showPlace(); setTimeout(() => $('zip').classList.remove('on'), 350);   // the card covers the panel, then fades to home
  draw(); refresh(); night();
}
['houses', 'cities'].forEach(id => $(id).onclick = e => {   // whichever section was tapped last sets the location
  const b = e.target.closest('button[data-z]'); if (!b) return;
  store.set('locBy', b.dataset.by); useZip(b.dataset.z);
});
$('pad').onclick = e => {
  const b = e.target.closest('button'); if (!b) return;
  if (b.dataset.z) { store.set('locBy', 'zip'); return useZip(b.dataset.z); }
  const d = b.dataset.d;
  if (d === 'back') typed = typed.slice(0, -1);
  else if (d === 'ok') { if (typed.length === 5) { store.set('locBy', 'zip'); return useZip(typed); } }
  else if (typed.length < 5) typed += d;
  $('zipField').innerHTML = typed || '&nbsp;';
  if (typed.length === 5) setTimeout(() => { if (typed.length === 5) { store.set('locBy', 'zip'); useZip(typed); } }, 350);
};
$('zip').onclick = e => { if (e.target.id === 'zip' || e.target.id === 'loc' || e.target.closest('.lhead')) { typed = ''; $('zip').classList.remove('on'); } };

// long-press the pin for setup (hidden from the wordless home screen)
let lp, longFired = false;
$('zipBtn').addEventListener('pointerdown', () => { longFired = false; lp = setTimeout(() => { longFired = true; openSetup(); }, 1500); });
['pointerup', 'pointerleave', 'pointercancel'].forEach(ev => $('zipBtn').addEventListener(ev, () => clearTimeout(lp)));
$('zipBtn').onclick = () => { if (longFired) return; typed = ''; drawPad(); $('zip').classList.add('on'); $('zip').scrollTop = 0; };
$('modeBtn').onclick = () => setMode(S.mode === 'wc' ? 'an' : 'wc');

function openSetup() {
  $('ebKey').value = S.cfg.key; $('look').value = S.cfg.look; $('thr').value = S.cfg.thr; $('demo').checked = S.cfg.demo;
  $('status').textContent = `Location ${place().name} (${S.zip}). Source: ${S.source || 'none yet'}. Updated ${S.lastOk ? ago(S.lastOk) : 'never'}. Species on list: ${S.lib.length}. Approved: ${Object.keys(S.approved).length}.`;
  $('setup').classList.add('on');
}
$('setupForm').onsubmit = e => {
  e.preventDefault();
  S.cfg = { key: $('ebKey').value.trim(), look: Math.min(24, Math.max(1, +$('look').value || 3)), thr: Math.min(.99, Math.max(.1, +$('thr').value || .7)), demo: $('demo').checked };
  store.set('cfg', S.cfg); $('setup').classList.remove('on'); refresh();
};
$('setupClose').onclick = () => $('setup').classList.remove('on');

// ---------- night dimming (F-09), burn-in drift (N-05) ----------
let wakeUntil = 0;
function night() { }   // night dimming turned off at chris's request (2026-12-25)

setInterval(buildTree, 3600000);   // season changes over at midnight-ish
setInterval(() => { const a = () => Math.round(Math.random() * 16 - 8); $('stage').style.transform = `translate(${a()}px,${a()}px)`; }, 600000);

// ---------- About page (info button, upper left) ----------
let aboutT;
const KEY_ICONS = {
  game: '<svg viewBox="0 0 24 24"><path d="M4 8h4.2a2.3 2.3 0 1 1 4.4 0H17v4.4a2.3 2.3 0 1 1 0 4.4V21H4v-4.2a2.3 2.3 0 1 0 0-4.4z"/></svg>',
  info: '<svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="9.5"/><path d="M12 11v6"/><circle cx="12" cy="7.6" r=".6" fill="currentColor"/></svg>',
  pin: '<svg viewBox="0 0 24 24"><path d="M12 21s-6.5-5.6-6.5-11a6.5 6.5 0 0 1 13 0c0 5.4-6.5 11-6.5 11z"/><circle cx="12" cy="10" r="2.4"/></svg>',
  bird: '<svg viewBox="0 0 24 24"><path d="M4 15c3 0 5-1 6.5-3.5C12 9 13.5 7 16 7c1.6 0 2.6.8 3.2 1.6L21.5 9l-2 .9c0 4.6-3.6 8.1-8.5 8.1H4z"/><path d="M9 18l-1.5 3M12 18l-.5 3"/><circle cx="16.3" cy="9" r=".5" fill="currentColor"/></svg>'
};
function sampleCard(mode) {
  const id = 'norcar', sp = (S.lib || []).find(s => s.id === id) || { com: 'Northern Cardinal', sci: 'Cardinalis cardinalis', profile: '' };
  const ap = S.approved[id] || {}, an = mode === 'an';
  const n = k => `<span class="num" data-k="${k}">${k}</span>`, R = 'style="position:relative"';
  const plates = an && ap.an
    ? `<div ${R}>${n(3)}<div class="sheet"><figure class="plate">${labeledPlate(ap.an.full, ap.labels?.full)}<figcaption>Full bird</figcaption></figure></div></div>
       <div class="dots" ${R}>${n(4)}<span class="dot"></span><span class="dot"></span><span class="dot"></span></div>`
    : `<div class="plates" ${R}>${n(3)}${[['m', 'Male'], ['f', 'Female']].map(([k, t]) => `<div class="plate"><div class="fig"><img src="${esc(ap.wc?.[k] || '')}" alt=""></div>${t}</div>`).join('')}</div>`;
  return `<div class="card v-${mode}">
    <span class="xbtn">${n(1)}${ICON.close}</span>
    <div ${R.replace('"', '"display:inline-block;')}>${n(2)}<h2>${esc(sp.com)}</h2><div class="sci">${esc(sp.sci)}</div></div>
    ${plates}
    <div class="row"><button class="pill" ${R}>${n(an ? 5 : 4)}${ICON.play}<span>Play song</span></button>${an ? `<button class="pill" ${R}>${n(6)}Hide labels</button>` : ''}</div>
    <div class="facts" ${R}>${n(an ? 7 : 5)}<span><b>Austin:</b> Resident</span><span><b>Last heard:</b> 12 min ago</span><span><b>Today:</b> 4</span></div>
    ${an ? '' : `<p class="prof" ${R}>${n(6)}${esc(sp.profile || '')}</p>
    <div class="cred" ${R}>${n(7)}Data: eBird.org · Song: recordist, xeno-canto XC000000, CC BY-NC-SA</div>`}
  </div>`;
}
const NOTES = {
  wc: [
    ['Close', 'The circled X takes you back to the birds on the branch. Cards also close on their own after a minute.'],
    ['Names', 'The common name, with the scientific (Latin) name in italics below it.'],
    ['Plates', 'Watercolor of the male and the female, or one plate when they look alike, with one wing feather and one tail feather. Tap a picture to open it full screen, then pinch or double-tap to zoom.'],
    ['Play song', 'Plays a five-second field recording of the bird once.'],
    ['Where and when', 'How this bird occurs at your location (for example, resident all year), when it was last heard or reported nearby, and how many times today.'],
    ['Profile', 'A short field-guide note on what to look and listen for.'],
    ['Credits', 'Where the sighting data came from, and who recorded the song, with its license.']
  ],
  an: [
    ['Close', 'Back to the birds on the branch.'],
    ['Names', 'Common and scientific name.'],
    ['Labeled plate', 'An antique-style engraving with leader-line labels. Labels in italics mark features special to this bird. Tap to open it full screen, then swipe left or right for the other plates, or pinch to zoom.'],
    ['Plate dots', 'Each bird has the full bird, the skull, one study chosen for that bird, such as the head, foot or wing, and a wing and tail feather. Swipe or tap a dot to turn the page.'],
    ['Play song', 'Plays a five-second field recording once.'],
    ['Hide labels', 'Shows the plates without their labels, so you can test yourself. Tap again to bring them back.'],
    ['Where and when', 'Status at your location, last heard or reported, and count today.']
  ]
};
function aboutDemo(mode) {
  return `<div class="demo" data-mode="${mode}">${sampleCard(mode)}<ol class="notes v-${mode}">${NOTES[mode].map(([b, t], i) => `<li data-k="${i + 1}"><span class="num">${i + 1}</span><b>${b}</b>${t}</li>`).join('')}</ol><svg class="leads"></svg></div>`;
}
function wireLeads() {   // place each note beside its numbered spot on the sample card and draw a leader line to it
  document.querySelectorAll('#about .demo').forEach(d => {
    const svg = d.querySelector('.leads'), ol = d.querySelector('.notes');
    if (getComputedStyle(svg).display === 'none') { ol.style.height = ''; return; }
    const R = d.getBoundingClientRect(), O = ol.getBoundingClientRect(), C = d.querySelector('.card').getBoundingClientRect();
    let bottom = 0, lines = '';
    [...ol.children].forEach(li => {
      const b = d.querySelector(`.card .num[data-k="${li.dataset.k}"]`).getBoundingClientRect();
      const ty = b.top + b.height / 2 - R.top, top = Math.max(ty - 12, bottom);
      li.style.top = top + 'px'; bottom = top + li.offsetHeight + 14;
      lines += `<circle cx="${C.right - R.left}" cy="${ty}" r="2.5"/><line x1="${C.right - R.left}" y1="${ty}" x2="${O.left - R.left - 6}" y2="${top + 12}"/><circle cx="${O.left - R.left - 6}" cy="${top + 12}" r="2.5"/>`;
    });
    ol.style.height = bottom + 'px';
    svg.innerHTML = lines;
  });
}
// Credits and licenses: built from approved.json, so every song on the wall is credited here.
const ccUrl = l => { const m = /^CC (BY(?:-[A-Z]{2})*) ([\d.]+)/.exec(l || ''); return m ? `https://creativecommons.org/licenses/${m[1].toLowerCase()}/${m[2]}/` : ''; };
const ext = (u, t) => esc(t);   // plain text only: no way to leave the app from the wall (chris 2026-12-21)
function creditsHtml() {
  const rows = S.lib.filter(s => S.approved[s.id]?.audio).sort((a, b) => a.com.localeCompare(b.com)).map(s => {
    const a = S.approved[s.id].audio, n = String(a.xc).replace(/\D/g, ''), cu = ccUrl(a.license);
    return `<tr><td>${esc(s.com)}</td><td>${esc(a.recordist)}</td><td>${ext('https://xeno-canto.org/' + n, a.xc)}</td><td>${esc(a.license)}</td></tr>`;
  }).join('');
  return `<h3 id="credits">Credits and licenses</h3>
    <p class="crednote">Bird Friends is a personal, non-commercial project. Nothing here is sold, and no advertising or tracking is used.</p>
    <h4>Sighting data</h4>
    <ul class="credlist">
      <li>${ext('https://www.birdweather.com', 'BirdWeather')}: public detections from BirdNET listening stations near the chosen location.</li>
      <li>${ext('https://ebird.org', 'eBird')}, Cornell Lab of Ornithology: recent reports, used only on devices where someone has entered their own free eBird API key. Data used under the eBird API Terms of Use.</li>
      <li>When neither has recent reports, the branch shows birds that are usually present at that location in the current season. Those are not live sightings.</li>
    </ul>
    <h4>Bird songs</h4>
    <p class="crednote">Field recordings from ${ext('https://xeno-canto.org', 'xeno-canto')}, trimmed to five seconds. Each is used under the Creative Commons license shown; the trimmed clips are shared under the same terms. Each recording can be found on xeno-canto.org by its XC number. License texts: ${[...new Set(S.lib.map(s => ccUrl(S.approved[s.id]?.audio?.license)).filter(Boolean))].map(u => esc(u.replace('https://', ''))).join(', ')}.</p>
    <table class="credtab"><thead><tr><th>Bird</th><th>Recordist</th><th>Recording</th><th>License</th></tr></thead><tbody>${rows}</tbody></table>
    <h4>Pictures and text</h4>
    <p class="crednote">Watercolor and engraving plates and the oak branches were made for this project with Google's Gemini image model and reviewed by hand. Bird profiles were written for this project.</p>`;
}
function openAbout() {
  const k = KEY_ICONS;
  $('aboutpg').innerHTML = `
    <button class="xbtn" id="ax" aria-label="Back to the birds">${ICON.close}</button>
    <h1>Bird Friends</h1>
    <div class="by">Created by Chris · December 2026</div>
    <p class="lede">Bird Friends is a living field guide for the wall. It shows the birds that have been heard or reported near home in the last few hours, perched on an oak branch that changes with the seasons. Its purpose is simple: to help our family notice, name and learn the birds around us, in watercolor or in the style of an antique anatomical engraving.</p>
    <h3>The home screen</h3>
    <div class="homekeys">
      <div>${k.bird}<span><b>Tap a bird</b>Opens its card. The birds change as new sightings come in, about every 10 minutes.</span></div>
      <div>${ICON.wc}<span><b>Lower left: art style</b>Switches between watercolor and black-and-white anatomical engraving. In engraving style, each bird is labeled with its name.</span></div>
      <div>${k.pin}<span><b>Lower right: location</b>Choose a family house, a city, or type a zip code. Whichever you tap last is used.</span></div>
      <div>${k.game}<span><b>Upper right: games</b>Matching pairs each bird with a drawing of its skull, head, foot, wings or feathers. Song Identification plays a song and asks which of three birds at your location is singing.</span></div>
      <div>${k.info}<span><b>Upper left: about</b>Opens this page.</span></div>
    </div>
    <p style="margin-top:14px">The branch follows the seasons on its own, from spring blossom to bare winter limbs.</p>
    <h3>The watercolor card</h3>
    ${aboutDemo('wc')}
    <h3>The anatomical card</h3>
    ${aboutDemo('an')}
    ${creditsHtml()}
    <div class="thanks"><p>Thank you for using Bird Friends.</p><p>If you have suggestions or compliments, email Chris.</p></div>`;
  $('about').classList.add('on'); $('about').scrollTop = 0;
  requestAnimationFrame(wireLeads);
  document.querySelectorAll('#about img, #about image').forEach(im => im.addEventListener('load', wireLeads));
  setTimeout(wireLeads, 600);
  $('ax').onclick = closeAbout;
  clearTimeout(aboutT); aboutT = setTimeout(closeAbout, 300000);
}
function closeAbout() { $('about').classList.remove('on'); clearTimeout(aboutT); }
$('infoBtn').onclick = openAbout;
$('about').addEventListener('scroll', () => { clearTimeout(aboutT); aboutT = setTimeout(closeAbout, 300000); }, { passive: true });
addEventListener('resize', () => { if ($('about').classList.contains('on')) wireLeads(); });

// ---------- matching game (first game behind the puzzle button) ----------
// Three rounds of three pairs: a watercolor on the left, one engraving of the same bird on the right.
// Every round mixes parts (chris 2026-12-25): one skull and two of the plates special to each bird.
// Round 1 uses the birds of the chosen place; rounds 2 and 3 use every bird and get harder.
// Made for a five-year-old: no score, no timer, and every round can be solved by looking, because the skull's bill
// never resembles another bill in the round and at most one plate is a foot, skeleton or loose feather.
// A new bird needs a line in BILL before its skull is used; without one its other plate still appears.
const BILL = {
  hook: ['rethaw', 'coohaw', 'turvul', 'monpar1'], hummer: ['annhum', 'bkchum', 'rthhum'], spear: ['grbher3', 'greegr', 'ycnher', 'belkin'],
  duck: ['wooduc'], corm: ['doccor'], chisel: ['norfli', 'dowwoo', 'rebwoo', 'gofwoo', 'pilwoo'],
  cone: ['houfin', 'lesgol', 'houspa', 'whcspa', 'norcar', 'caltow', 'amegfi', 'robgro', 'indbun', 'paibun', 'daejun', 'purfin', 'eastow'],
  dove: ['moudov', 'eurcol', 'whwdov'], wren: ['bewwre', 'carwre'], stout: ['amecro', 'grtgra', 'blujay', 'cowscj1', 'eursta'],
  thin: ['yerwar', 'ruckin', 'blkpho', 'verfly', 'stfly', 'yelwar'], tit: ['bkcchi', 'tuftit', 'bkctit']
};
const BILL_SAY = {
  hook: 'A hooked bill, strong enough to tear food apart.', hummer: 'A long, thin bill for reaching into flowers.', spear: 'A long, pointed bill for catching fish and other prey.',
  duck: 'A broad, flat bill for feeding at the water.', corm: 'A long bill with a hooked tip for gripping fish.', chisel: 'A strong, pointed bill for digging out insects.',
  cone: 'A short, cone-shaped bill for cracking seeds.', dove: 'A small, slender bill for picking up seeds.', wren: 'A thin, slightly curved bill for poking into small gaps.',
  tit: 'A short, sturdy bill for seeds and insects.',
  stout: 'A strong, all-purpose bill for many kinds of food.', thin: 'A small bill for catching insects.',
  monpar1: 'A strong, curved bill for cracking seeds.'
};
const billOf = sp => Object.keys(BILL).find(k => BILL[k].includes(sp.id)) || sp.id;
const BOLD = ['hook', 'hummer', 'spear', 'duck', 'corm', 'cone'];   // bills a child can spot; round 1 skulls come only from these
// Plates that do not match the real bird, found in the accuracy check of 2026-12-25. All have been redrawn; list a plate here to keep it out of the game.
const SKIP = {
  skull: [],
  third: []
};
const KIN = [   // birds of one color or build, for round 3
  ['norcar', 'scatan', 'verfly', 'houfin', 'purfin'], ['lesgol', 'amegfi', 'balori', 'yerwar', 'yelwar'], ['amecro', 'grtgra', 'eursta', 'rewbla', 'blkpho'],
  ['blujay', 'cowscj1', 'easblu', 'indbun', 'belkin'], ['tuftit', 'bkctit', 'bkcchi', 'normoc', 'daejun'],
  ['bewwre', 'carwre', 'herthr', 'houspa', 'whcspa', 'caltow'], ['grbher3', 'greegr', 'ycnher', 'doccor'],
  ['eastow', 'amerob', 'robgro', 'balori'], ['pilwoo', 'rebwoo', 'gofwoo', 'dowwoo', 'norfli'], ['rthhum', 'annhum', 'bkchum']
];
const kinOf = sp => KIN.findIndex(k => k.includes(sp.id));
const shuffle = a => { a = [...a]; for (let i = a.length - 1; i > 0; i--) { const k = Math.floor(Math.random() * (i + 1)); [a[i], a[k]] = [a[k], a[i]]; } return a; };
const AGAIN = '<svg viewBox="0 0 24 24"><path d="M19.5 12a7.5 7.5 0 1 1-2.2-5.3"/><path d="M19.5 3.5v4h-4"/></svg>';
const G = { round: 0, sel: null, busy: false, left: 0, rounds: [], run: 0 };
let gameT, gAudio;
const thirdOf = s => S.approved[s.id].an.thirdName, isBlind = s => ['Foot', 'Skeleton', 'Feathers'].includes(thirdOf(s));   // plates that show no face or plumage pattern
function dealRound(pool, level) {   // returns [{ sp, kind }] with the skull first, or null
  const kin = level === 3 ? shuffle(KIN) : [null];
  for (const k of kin) {
    const from = k ? pool.filter(s => k.includes(s.id)) : pool;
    for (const a of shuffle(from.filter(s => BILL[billOf(s)] && !SKIP.skull.includes(s.id) && (level > 1 || BOLD.includes(billOf(s)))))) {
      const rest = shuffle(from.filter(s => s !== a && !SKIP.third.includes(s.id) && billOf(s) !== billOf(a)));
      for (const b of rest) for (const c of rest) {
        if (b === c || thirdOf(b) === thirdOf(c)) continue;
        const blind = isBlind(b) + isBlind(c);
        if (level === 1 ? blind : level === 2 ? blind !== 1 : blind > 1) continue;
        if ([b, c].some(x => isBlind(x) && !BOLD.includes(billOf(a)) && !BOLD.includes(billOf(x)))) continue;   // a foot or feather is found by ruling out the skull, so that skull must be unmistakable
        if (level < 3 && [[a, b], [a, c], [b, c]].some(([x, y]) => billOf(x) === billOf(y) || (kinOf(x) >= 0 && kinOf(x) === kinOf(y)))) continue;   // no lookalikes yet
        return [{ sp: a, kind: 'skull' }, { sp: b, kind: 'third' }, { sp: c, kind: 'third' }];
      }
    }
  }
  return null;
}
function dealGame() {
  const p = place(), out = [];
  let pool = S.lib.filter(s => S.approved[s.id]?.wc?.m && S.approved[s.id].an?.skull && S.approved[s.id].an.third);
  for (const level of [1, 2, 3]) {
    const r = dealRound(level === 1 ? pool.filter(s => stOf(s, p)) : pool, level);
    if (r) { out.push(r); pool = pool.filter(s => !r.some(x => x.sp === s)); }   // no bird twice in a game
  }
  return out;
}
const stopSong = () => { if (gAudio) { gAudio.onplaying = gAudio.onended = null; gAudio.pause(); gAudio = null; } };
const gameIdle = () => { clearTimeout(gameT); gameT = setTimeout(closeGame, 180000); };   // a wall display always finds its way back to the birds
const after = (ms, f) => { const run = G.run; setTimeout(() => { if (run === G.run) f(); }, ms); };   // dropped if the game was closed or restarted
function openGame() {
  $('game').setAttribute('aria-label', 'Matching game');
  G.run++; G.rounds = dealGame(); G.round = 0;
  if (!G.rounds.length) return;
  stopSong(); $('game').classList.add('on'); gameIdle(); startRound();
}
function closeGame() { G.run++; stopSong(); clearTimeout(gameT); $('game').classList.remove('on'); $('game').innerHTML = ''; }
const say = (h, p = '') => { $('gsay').innerHTML = `<h2>${esc(h)}</h2>${p ? `<p>${esc(p)}</p>` : ''}`; };
function gameShell(html) {
  $('game').innerHTML = `<button class="xbtn" id="gx" aria-label="Back to the birds">${ICON.close}</button>${html}`;
  $('gx').onclick = closeGame;
}
function matchPaper(b, im) {   // plates are wider than the square: continue each plate's own paper color above and below it
  try {
    const c = document.createElement('canvas'), n = 12; c.width = n; c.height = 9;
    const x = c.getContext('2d'); x.drawImage(im, 0, 0, n, 9);
    const row = y => { const d = x.getImageData(0, y, n, 1).data, m = [0, 0, 0]; for (let i = 0; i < d.length; i += 4) for (let k = 0; k < 3; k++) m[k] += d[i + k] / n; return `rgb(${m.map(Math.round).join(',')})`; };
    b.style.background = `linear-gradient(${row(0)} 20%,${row(8)} 80%)`;
  } catch {}
}
function startRound() {
  const pairs = G.rounds[G.round];
  G.sel = null; G.busy = false; G.left = pairs.length;
  const tile = side => ({ sp: s, kind }, i) => { const ap = S.approved[s.id];   // the label never names the bird
    return `<button class="gt" data-side="${side}" data-id="${esc(s.id)}" aria-label="${side === 'l' ? 'Bird' : 'Drawing'} ${i + 1}"><img src="${esc(side === 'l' ? ap.wc.m : ap.an[kind])}" alt="" draggable="false"></button>`; };
  gameShell(`<div class="gboard"><div class="gcol l">${shuffle(pairs).map(tile('l')).join('')}</div>
    <div class="gmid"><div class="gdots" role="img" aria-label="Round ${G.round + 1} of ${G.rounds.length}">${G.rounds.map((_, i) => `<i class="${i <= G.round ? 'on' : ''}"></i>`).join('')}</div><div class="gsay" id="gsay" aria-live="polite"></div></div>
    <div class="gcol r">${shuffle(pairs).map(tile('r')).join('')}</div></div>`);
  say(`Round ${G.round + 1}`, 'Tap a bird, then tap the drawing that belongs to it.');
  const run = G.run;
  document.querySelectorAll('#game .gt').forEach(b => {
    b.onclick = () => tapTile(b);
    const im = b.firstElementChild, show = () => { matchPaper(b, im); if (run === G.run) b.classList.add('in'); };
    im.decode ? im.decode().then(show, show) : show();
  });
}
function tapTile(b) {
  gameIdle();
  if (G.busy || b.classList.contains('gone') || b.classList.contains('hit2')) return;
  const a = G.sel;
  if (a === b) { b.classList.remove('sel'); G.sel = null; return; }
  if (!a || a.dataset.side === b.dataset.side) { a?.classList.remove('sel'); b.classList.add('sel'); G.sel = b; return; }
  G.sel = null; G.busy = true; a.classList.remove('sel');
  if (a.dataset.id !== b.dataset.id) {
    [a, b].forEach(t => t.classList.add('no'));
    return after(600, () => { [a, b].forEach(t => t.classList.remove('no')); G.busy = false; });
  }
  const { sp, kind } = G.rounds[G.round].find(x => x.sp.id === a.dataset.id), au = S.approved[sp.id].audio;
  [a, b].forEach(t => t.classList.add('hit2')); $('game').classList.add('listen');
  say(sp.com, (kind === 'skull' && (BILL_SAY[sp.id] || BILL_SAY[billOf(sp)])) || thirdOf(sp));
  G.left--;
  let started = false;
  const hold = () => { if (started) return; started = true; after(4000, () => {   // the song plays for four seconds, then the pair fades
    stopSong(); [a, b].forEach(t => { t.classList.add('gone'); t.classList.remove('hit2'); t.tabIndex = -1; });
    $('game').classList.remove('listen'); G.busy = false;
    if (!G.left) after(1100, () => { G.round++; G.round < G.rounds.length ? startRound() : endGame(); });
  }); };
  stopSong();
  if (au) { gAudio = new Audio(au.src); gAudio.volume = .6; gAudio.onplaying = hold; gAudio.play().catch(hold); }
  after(au ? 1500 : 0, hold);   // no sound, or a slow one, never holds up the game
}
function endGame() {
  const birds = G.rounds.flat().map(x => x.sp);
  gameShell(`<div class="gend"><div class="gseen">${birds.map(s => `<figure><img src="${esc(S.approved[s.id].wc.m)}" alt="">${esc(s.com)}</figure>`).join('')}</div>
    ${endButtons('song')}</div>`);
  wireEnd(openGame, openSongs);
}

// ---------- games card and song identification game ----------
const GAME_ICON = {   // two columns of three boxes; one zigzag sound line
  match: '<svg viewBox="0 0 24 24"><rect x="4.5" y="2.5" width="5" height="5" rx=".8"/><rect x="4.5" y="9.5" width="5" height="5" rx=".8"/><rect x="4.5" y="16.5" width="5" height="5" rx=".8"/><rect x="14.5" y="2.5" width="5" height="5" rx=".8"/><rect x="14.5" y="9.5" width="5" height="5" rx=".8"/><rect x="14.5" y="16.5" width="5" height="5" rx=".8"/></svg>',
  song: '<svg viewBox="0 0 24 24"><path d="M1.5 12h2.2L5.6 8.5 8 16.5 10.6 3.5 13.6 20.5 16.2 7 18.4 15.2 20.2 12h2.3"/></svg>'
};
const endButtons = other => `<h2>Play again?</h2>
    <div class="gbtns"><button class="pill main" id="gy">${AGAIN}Play again</button><button class="pill" id="go">${GAME_ICON[other]}${other === 'match' ? 'Matching' : 'Song Identification'}</button><button class="pill" id="gn">${KEY_ICONS.bird}Back to the birds</button></div>`;
function wireEnd(again, other) { $('gy').onclick = again; $('go').onclick = other; $('gn').onclick = closeGame; gameIdle(); }
function openGames() {
  G.run++; stopSong();
  $('game').setAttribute('aria-label', 'Games'); $('game').classList.remove('listen');
  gameShell(`<div class="gmenu"><h2>Games</h2><div class="gpick">
    <button id="pm">${GAME_ICON.match}<span>Matching</span></button>
    <button id="ps">${GAME_ICON.song}<span>Song Identification</span></button></div></div>`);
  $('pm').onclick = openGame; $('ps').onclick = openSongs;
  $('game').classList.add('on'); gameIdle();
}

// Song identification: a song plays and the player taps the bird that sings it, out of three watercolors.
// Three rounds of three songs, always from the birds of the chosen place, never the same answer twice.
// Round 1: famous sounds against birds that look and sound different. Round 2: less familiar songs, same rule.
// Round 3: one of the wrong choices has a similar voice (but never similar looks).
// A new bird can be an answer in round 2 with no extra work; add it to FAMOUS or VOICE to use it in rounds 1 or 3.
const FAMOUS = ['amecro', 'moudov', 'blujay', 'rethaw', 'wiltur', 'norcar', 'bkcchi', 'grtgra', 'eurcol', 'whwdov', 'amerob', 'norfli', 'dowwoo', 'rebwoo', 'gofwoo', 'pilwoo', 'monpar1', 'cowscj1', 'belkin', 'wooduc', 'grbher3'];
const NOT_ANSWER = ['turvul', 'doccor', 'bkchum', 'rthhum', 'cedwax'];   // hisses, grunts, wing noise, or too high-pitched for many ears; still used as wrong choices
const VOICE = [   // birds that sound alike
  ['moudov', 'eurcol', 'whwdov'], ['norcar', 'carwre', 'tuftit', 'balori'], ['amerob', 'robgro', 'scatan', 'houfin', 'purfin', 'indbun', 'paibun', 'easblu', 'amegfi', 'lesgol'],
  ['yelwar', 'yerwar', 'ruckin', 'daejun', 'caltow', 'eastow', 'herthr', 'whcspa', 'bewwre'], ['amecro', 'blujay', 'cowscj1', 'grtgra', 'monpar1', 'eursta', 'houspa'],
  ['norfli', 'dowwoo', 'rebwoo', 'gofwoo', 'pilwoo', 'belkin'], ['bkcchi', 'bkctit', 'whbnut', 'blkpho', 'stfly', 'verfly'], ['rethaw', 'coohaw'],
  ['grbher3', 'greegr', 'ycnher', 'doccor'], ['annhum', 'bkchum', 'rthhum']
];
const voiceOf = s => VOICE.findIndex(k => k.includes(s.id));
const sameVoice = (a, b) => voiceOf(a) >= 0 && voiceOf(a) === voiceOf(b);
const sameLook = (a, b) => billOf(a) === billOf(b) || (kinOf(a) >= 0 && kinOf(a) === kinOf(b));
const sameKin = (a, b) => kinOf(a) >= 0 && kinOf(a) === kinOf(b);
function dealSongs() {   // returns up to nine cards [{ sp, picks, level }]
  const p = place(), pool = S.lib.filter(s => stOf(s, p) && S.approved[s.id]?.wc?.m && S.approved[s.id].audio);
  const cards = [], shown = new Map(), answered = new Set();
  const fresh = a => shuffle(a).sort((x, y) => (shown.get(x) || 0) - (shown.get(y) || 0));   // birds not yet seen in this game come first
  for (const level of [1, 3, 2]) {   // round 3 is the choosiest, so it picks before round 2
    let n = 0;
    for (const a of fresh(pool.filter(s => !answered.has(s) && !NOT_ANSWER.includes(s.id) && (level === 1) === FAMOUS.includes(s.id)))) {
      if (n === 3) break;
      const others = fresh(pool.filter(s => s !== a && !answered.has(s)));
      const b = others.find(s => level === 3 ? sameVoice(a, s) && !sameKin(a, s) : !sameVoice(a, s) && !sameLook(a, s));
      const c = b && others.find(s => s !== b && !sameVoice(a, s) && !sameVoice(b, s) && !sameLook(a, s) && !sameLook(b, s));
      if (!c) continue;
      cards.push({ sp: a, picks: shuffle([a, b, c]), level }); answered.add(a); n++;
      [a, b, c].forEach(s => shown.set(s, (shown.get(s) || 0) + 1));
    }
  }
  return cards.sort((x, y) => x.level - y.level);
}
const Q = { cards: [], i: 0, busy: false };
// One player for the whole game: iPad Safari lets a player start by itself only after a tap has started that same player.
const player = new Audio(); player.preload = 'auto';
function playClip(sp, begin, end) {
  stopSong(); gAudio = player;
  player.src = S.approved[sp.id].audio.src;
  player.onplaying = begin; player.onended = end;
  player.play().catch(e => { if (e.name === 'NotAllowedError') $('sp')?.classList.add('ask'); });   // blocked: the button asks for a tap
}
function openSongs() {
  G.run++; Q.cards = dealSongs(); Q.i = 0;
  if (!Q.cards.length) return;
  $('game').setAttribute('aria-label', 'Song identification game'); $('game').classList.add('on'); songCard();
}
function playQuestion() {
  const b = $('sp'); b.classList.remove('ask');
  playClip(Q.cards[Q.i].sp, () => b.classList.add('on'), () => b.classList.remove('on'));
}
// The bough along the bottom: each bird found flies down and perches, left to right, until all nine are there.
const BOUGH = [[95, 108], [290, 93], [468, 130], [640, 123], [820, 117], [1000, 131], [1192, 122], [1392, 118], [1585, 128]];   // where toes rest, in 1680 x 205 units
function boughBird(sp, i, fly = '') {
  const A = S.approved[sp.id], hm = A.home?.wc, [px, py] = BOUGH[i]; if (!hm) return '';
  if (hm.cling) {   // hitching along the bough, feet and tail on the bark
    const b = clinging(hm, px + 20, py + 5, 165, 90);
    return `<g class="bb ${fly ? 'fly' : ''}" data-id="${esc(sp.id)}" style="transform-origin:${px}px ${py}px;${fly}"><image href="${esc(hm.src)}" x="${b.x.toFixed(1)}" y="${b.y.toFixed(1)}" width="${b.w.toFixed(1)}" height="${b.h.toFixed(1)}" transform="${b.turn}"/></g>`;
  }
  const k = Math.min(150 * Math.min(A.size || 1, 1) / hm.w, 135 / hm.h), w = hm.w * k, h = hm.h * k;
  return `<g class="bb ${fly ? 'fly' : ''}" data-id="${esc(sp.id)}" style="transform-origin:${px}px ${py}px;${fly}"><image href="${esc(hm.src)}" x="${(px - w * hm.fx).toFixed(1)}" y="${(py + 5 - h * hm.fy).toFixed(1)}" width="${w.toFixed(1)}" height="${h.toFixed(1)}"/></g>`;
}
const bough = n => `<svg class="bough" id="bough" viewBox="0 0 1680 205" role="img" aria-label="${n} of ${Q.cards.length} birds on the branch"><image href="branch/bough.webp" width="1680" height="205"/>${Q.cards.slice(0, n).map((c, i) => boughBird(c.sp, i)).join('')}</svg>`;
function land(sp, from) {   // the bird leaves its picture and glides down to the next free perch
  const el = $('bough'), box = el.getBoundingClientRect(), f = from.getBoundingClientRect(), u = 1680 / (box.width || 1680), [px, py] = BOUGH[Q.i] || [];
  if (px === undefined) return;
  const dx = (f.left + f.width / 2 - box.left) * u - px, dy = (f.top + f.height * .7 - box.top) * u - py;
  el.insertAdjacentHTML('beforeend', boughBird(sp, Q.i, `--dx:${dx.toFixed(0)}px;--dy:${dy.toFixed(0)}px`));
  el.setAttribute('aria-label', `${Q.i + 1} of ${Q.cards.length} birds on the branch`);
}
const NOTE = ['<path d="M9 18V5l8-2v4l-8 2"/><ellipse cx="6.6" cy="18.2" rx="2.7" ry="2.1"/>', '<path d="M8 18V6l11-2.5V16"/><path d="M8 9.5L19 7"/><ellipse cx="5.6" cy="18.2" rx="2.6" ry="2"/><ellipse cx="16.6" cy="16.2" rx="2.6" ry="2"/>'];
const notes = n => `<span class="notes5" aria-hidden="true">${Array.from({ length: n }, (_, i) => `<svg viewBox="0 0 24 24" style="left:${Math.round(12 + 76 * i / Math.max(1, n - 1))}%;animation-delay:${(i * 7 % n) * .28}s">${NOTE[i % 2]}</svg>`).join('')}</span>`;

function songCard() {
  const { sp, picks, level } = Q.cards[Q.i], round = Q.cards.filter(c => c.level === level), k = round.indexOf(Q.cards[Q.i]);
  Q.busy = false; gameIdle();
  gameShell(`<div class="sround"><b>Round ${level}</b><div class="gdots" role="img" aria-label="Question ${k + 1} of ${round.length}">${round.map((_, i) => `<i class="${i <= k ? 'on' : ''}"></i>`).join('')}</div></div>
    <div class="sboard"><button class="splay" id="sp" aria-label="Play the song again">${ICON.play}</button><h2 id="sq" aria-live="polite">Which bird is singing?</h2>
    <div class="stri">${picks.map((s, i) => `<button class="sb" data-id="${esc(s.id)}" aria-label="Bird ${i + 1}"><span class="pic"><img src="${esc(S.approved[s.id].wc.m)}" alt="" draggable="false"></span><span class="nm" aria-live="polite"></span></button>`).join('')}</div></div>${bough(Q.i)}`);
  $('sp').onclick = () => { gameIdle(); if (!Q.busy) playQuestion(); };
  playQuestion();   // called directly from the tap on the first card, which is what allows sound on iPad
  document.querySelectorAll('#game .sb').forEach(b => {
    b.onclick = () => pickBird(b, sp);
    const im = b.querySelector('img'), show = () => b.classList.add('in');
    im.decode ? im.decode().then(show, show) : show();
  });
  const next = Q.cards[Q.i + 1];   // have the next card ready
  if (next) { next.picks.forEach(s => { new Image().src = S.approved[s.id].wc.m; }); fetch(S.approved[next.sp.id].audio.src).catch(() => {}); }
}
function pickBird(b, sp) {
  gameIdle();
  if (Q.busy || b.classList.contains('out')) return;
  if (b.dataset.id !== sp.id) {   // a quick shake, then that bird dims; the others stay in play
    b.classList.add('no', 'out'); b.setAttribute('aria-disabled', 'true');
    return after(500, () => b.classList.remove('no'));
  }
  Q.busy = true;
  document.querySelectorAll('#game .sb').forEach(x => x.classList.add(x === b ? 'yes' : 'out'));
  const nm = b.querySelector('.nm'); nm.textContent = sp.com; void nm.offsetWidth; nm.classList.add('in');
  b.insertAdjacentHTML('beforeend', notes(6));   // it hops while its song plays, with notes floating up
  let started = false;
  const hold = () => { if (started) return; started = true; after(4000, () => {   // four seconds of song, as in the matching game
    stopSong(); land(sp, b); document.querySelector('#game .sboard').classList.add('bye');
    after(1500, () => { Q.i++; Q.i < Q.cards.length ? songCard() : endSongs(); });
  }); };
  $('sp').classList.remove('on', 'ask');
  playClip(sp, hold, null);
  after(1500, hold);   // a missing or slow song never holds up the game
}
// Seconds into the clip where the liveliest three seconds begin, for songs that start slowly. Others start at 0.
const CHORUS_FROM = { amecro: 1.1, carwre: 2, cedwax: 1.5, coohaw: 1.4, daejun: 1.2, dowwoo: 1, easblu: 1.7, grtgra: 1.4, norcar: 1.7, normoc: 1.4, purfin: 1.6, rethaw: 1.6, stfly: 1.4 };
function endSongs() {
  gameShell(`<div class="gend songs"><div class="gseen">${Q.cards.map(({ sp: s }) => `<button data-id="${esc(s.id)}" aria-label="Play the song of the ${esc(s.com)}"><img src="${esc(S.approved[s.id].wc.m)}" alt="">${esc(s.com)}</button>`).join('')}</div>
    ${endButtons('match')}</div>${bough(Q.cards.length)}`);
  wireEnd(openSongs, openGame);
  const tiles = [...document.querySelectorAll('#game .gseen button')];
  const quiet = () => { document.querySelectorAll('#game .gseen .on, #bough .on').forEach(x => x.classList.remove('on')); document.querySelector('#game .gseen .notes5')?.remove(); };
  const sing = (b, begin, end) => {   // light up the picture and its bird on the branch while the song plays
    quiet(); b.classList.add('on'); b.insertAdjacentHTML('beforeend', notes(4));
    $('bough').querySelector(`.bb[data-id="${b.dataset.id}"]`)?.classList.add('on');
    playClip(S.lib.find(s => s.id === b.dataset.id), begin, end);
  };
  let chorus = true;
  const turn = i => {   // the dawn chorus: each bird sings for three seconds, then all nine hop together
    if (!chorus) return;
    if (i === tiles.length) { stopSong(); quiet(); chorus = false; $('bough').classList.add('all'); return after(2600, () => $('bough').classList.remove('all')); }
    const from = CHORUS_FROM[tiles[i].dataset.id];
    let started = false;
    const hold = () => { if (started) return; started = true; after(3000, () => turn(i + 1)); };
    sing(tiles[i], hold, null);
    if (from) player.addEventListener('loadedmetadata', () => { if (chorus) player.currentTime = from; }, { once: true });
    after(1500, hold);   // a missing song never stops the chorus
  };
  tiles.forEach(b => b.onclick = () => {   // tap a bird to hear it again; this ends the chorus
    gameIdle(); const was = !chorus && b.classList.contains('on');
    chorus = false; $('bough').classList.remove('all');
    if (was) { stopSong(); return quiet(); }
    sing(b, null, quiet);
  });
  after(900, () => turn(0));
}
$('gameBtn').onclick = openGames;

// ---------- boot ----------
(async () => {
  setMode(S.mode);
  try {
    const [lib, ap] = await Promise.all([fetch('data/species.json').then(r => r.json()), fetch('data/approved.json').then(r => r.json()).catch(() => ({}))]);
    S.lib = lib.species; S.places = lib.places; S.parts = lib.parts; S.approved = ap.species || {};
  } catch { S.lib = []; }
  if (!S.places.some(p => p.zip === S.zip)) S.zip = S.places[0]?.zip || S.zip;
  layout(); buildTree(); night(); draw(); refresh();
  addEventListener('resize', () => { if (layout()) draw(); });
  setInterval(refresh, 600000);   // every 10 minutes, inside the 30-minute target (F-02)
  if (location.hash === '#credits') { openAbout(); setTimeout(() => $('credits')?.scrollIntoView(), 300); }   // linkable credits page
})();
}
