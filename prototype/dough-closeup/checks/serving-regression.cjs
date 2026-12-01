#!/usr/bin/env node
'use strict';
// Build 85 — the serving batch (docs/serving-batch-spec.md): the filling by taps (one tap of the middle of the open
// sheet pours a square heap of 10–14 banana slices into the dashed square, the second tap the egg; a short tap is the
// filling, a led or held finger goes to the stand as before — a carry, a press), the paper tray (a roti «нарезано»
// slides onto it by itself), the condensed milk (a touch of the bottle by the tray takes it, a finger led over the
// roti lays a thin white stripe — drizzle.js as the jam, flat; the stripe goes up with the tray), the roti in the hand
// (about 60 % of its size, hanging 40 px above the finger; the release is judged by the finger).
// Pure Node/vm with the mocks of model-regression.cjs: stand.js and every script of index.html after it (counter-item,
// drizzle, banana, egg, evening, guest, notebook, night, shelf, milk) run in ONE context in the order of index.html.
// Every action of the player goes through the stand's real window touch handlers. This is not a browser: how the
// heap, the tray, the bottle and the stripe LOOK is a live question (the owner looks at the frames herself).
//   node prototype/dough-closeup/checks/serving-regression.cjs path/to/stand.js [--only P1,P3]
// Script shortcuts, named where used: the dough of every ball is set to the stretch target (stretched); evenings
// start from saves written by script (saveMid); the fry waits model time until «бледное».
// The helpers down to serve() are copied from second-evening-regression.cjs (kept in step by hand).
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const assert = require('node:assert/strict');
const H = require('./model-regression.cjs');
const { boot, lcg } = H;
// the scripts index.html loads after stand.js, in its order (drizzle.js is the jam gesture here)
const sideScripts = ['counter-item.js', 'drizzle.js', 'banana.js', 'egg.js', 'evening.js', 'guest.js', 'notebook.js', 'night.js', 'shelf.js', 'milk.js'].map(f => ({ file: path.join(path.dirname(H.sourcePath), f), src: fs.readFileSync(path.join(path.dirname(H.sourcePath), f), 'utf8') }));
const args = process.argv.slice(3);
const only = (() => { const i = args.indexOf('--only'); return i >= 0 && args[i + 1] ? new Set(args[i + 1].split(',')) : null; })();
const results = [];
function test(id, name, fn) {
  if (only && !only.has(id)) return;
  const t0 = Date.now();
  try { const result = fn() || {}; results.push({ id, name, status: 'PASS', seconds: (Date.now() - t0) / 1000, result }); }
  catch (err) { results.push({ id, name, status: 'FAIL', seconds: (Date.now() - t0) / 1000, error: err.stack, result: err.partial }); }
  const r = results.at(-1);
  console.log(`${r.status} ${id} ${name} (${r.seconds.toFixed(1)} s)` + (r.status === 'FAIL' ? `\n     ${String(r.error).split('\n').slice(0, 3).join('\n     ')}` : ''));
  if (r.result && r.result.summary) console.log('     ' + r.result.summary);
}
const TUNE = { com: 100, creep: 100, brk: 100 };
const FRAME = 'step(1/60); bananaUpdate(1/60); eggUpdate(1/60); drizzleUpdate(1/60); eveningUpdate(1/60);';   // what loop() runs besides drawing (eveningUpdate calls guestUpdate)
const W = 390, HH = 844;

// ── boot: stand.js, then evening.js in the same context ───────────────────────────────────────
function evening({ storage = [], search = '', w = W, hh = HH } = {}) {
  const h = boot(TUNE, w, hh, { storage });
  h.context.location.search = search;
  h.context.document.readyState = 'complete';
  for (const s of sideScripts) vm.runInContext(s.src, h.context, { filename: s.file, timeout: 10000 });
  h.J = code => JSON.parse(h.run(`JSON.stringify(${code})`));
  h.eve = () => h.J('EVE');
  h.spots = () => h.J('eveningSpots()');
  h.saved = () => JSON.parse(h.storage.get('roti_evening') || 'null');
  h.events = () => h.J('gestures.filter(g=>g.kind==="evening").map(g=>g.event)');
  h.frames = (n = 1) => { for (let i = 0; i < n; i++) { h.advance(1000 / 60); h.run(FRAME); } };
  return h;
}
const reload = (h, opts = {}) => evening({ storage: [...h.storage], ...opts });
const tap = (h, p, id = 't1') => { h.touch('start', id, p.x, p.y); h.frames(3); h.touch('end', id, p.x, p.y); h.frames(3); };
// pts: [{x,y,t}] in client px and ms from touchstart; frames at 60 Hz in between; the last point is the release.
function drive(h, pts, { settle = 40 } = {}) {
  const t0 = h.getTime(); let next = 1000 / 60;
  const to = t => { const d = t0 + t - h.getTime(); if (d > 0) h.advance(d); };
  h.touch('start', 't1', pts[0].x, pts[0].y);
  for (let i = 1; i < pts.length; i++) {
    const p = pts[i];
    while (next <= p.t) { to(next); h.run(FRAME); next += 1000 / 60; }
    to(p.t); h.touch(i === pts.length - 1 ? 'end' : 'move', 't1', p.x, p.y);
  }
  h.frames(settle);
}
// A straight stroke a → b at v CSS px/s, 60 Hz, ±1 px jitter, `hold` ms before the first move.
function line(a, b, { v = 300, hold = 120, stop = 40, seed = 1 } = {}) {
  const rnd = lcg(seed), L = Math.hypot(b.x - a.x, b.y - a.y), T = L / v * 1000, pts = [{ x: a.x, y: a.y, t: 0 }];
  for (let t = 8; t < T; t += 1000 / 60) pts.push({ x: a.x + (b.x - a.x) * t / T + 2 * rnd(), y: a.y + (b.y - a.y) * t / T + 2 * rnd(), t: hold + t });
  pts.push({ x: b.x, y: b.y, t: hold + T }); pts.push({ x: b.x, y: b.y, t: hold + T + stop });
  return pts;
}
const light = h => tap(h, h.spots().lamp);

// ── one ball by touches ───────────────────────────────────────────────────────────────────────
function flatten(h) {
  let holds = 0;
  while (h.run('stepNo') === 1 && holds < 12) {
    const c = h.J('__harness.toClient(centerOfSheet().x,centerOfSheet().y)');
    h.touch('start', 't1', c.x, c.y); h.frames(170); h.touch('end', 't1', c.x, c.y); h.frames(10); holds++;
  }
  assert.equal(h.run('stepNo'), 2, 'pressing the lump leads to step 2');
  return holds;
}
function stretch(h) {
  let n = 0;
  for (; n < 40 && h.run('stepNo') === 2; n++) {
    assert.equal(h.run('action.state'), 'RESTING');
    H.stroke(h, { angle: Math.PI / 8 + n * Math.PI / 4, speed: 1.5, dist: 2.4, hz: 60, jitter: 1, seed: n + 1 });
    h.frames(20);
  }
  assert.equal(h.run('stepNo'), 3, `the sheet reaches step 3 by slow pulls (did ${n})`);
  return n;
}
// script shortcut for the dough work of balls 2 and 3: a stretched square sheet on the table
function stretched(h) {
  h.run('stepNo=3;reset();'); h.frames(2);
  h.run('{const c=centerOfSheet(),R=sheetRadius();for(let i=0;i<N;i++){const x=px[i]-c.x,y=py[i]-c.y,k=targetAt(Math.atan2(y,x))/R;px[i]=prx[i]=c.x+x*k;py[i]=pry[i]=c.y+y*k;}}');
  h.frames(2);
}
function toPan(h) {
  const c = h.J('__harness.toClient(centerOfSheet().x,centerOfSheet().y)'), p = h.spots().pan;
  drive(h, line(c, p, { v: 320, hold: 100 }), { settle: 90 });
  assert.equal(h.run('phase'), 'PAN', 'the sheet carried by the middle lies on the tava');
  assert.equal(h.run('!!dish&&dish.mode'), 'fold');
}
function envelope(h) {
  for (const k of [2, 3, 0, 1]) {
    const e = h.J(`(()=>{const E=dish.env,a=${k}<2?E.u:E.v,s=${k}%2?-1:1,d={x:a.x*s,y:a.y*s},hk=E.h[${k}];
      const hu=dish.hull.reduce((m,p)=>Math.max(m,(p.x-E.c.x)*d.x+(p.y-E.c.y)*d.y),0)/hk;
      return [__harness.dishToClient({x:E.c.x+d.x*hk*hu*.97,y:E.c.y+d.y*hk*hu*.97}),__harness.dishToClient(E.c)]})()`);
    const a = e[0], m = e[1], b = { x: a.x + (m.x - a.x) * 0.85, y: a.y + (m.y - a.y) * 0.85 };
    drive(h, line(a, b, { v: 170, hold: 150, stop: 60, seed: k + 3 }));
  }
  assert.equal(h.run('dish.folds'), 4, 'four folds');
  assert.equal(h.run('envelopeDone()'), true, 'the envelope is done');
}
function toTable(h) {
  const c = h.J('(()=>{const b=dishBounds();return __harness.dishToClient({x:(b.left+b.right)/2,y:(b.top+b.bottom)/2})})()'), w = h.spots().work;
  drive(h, line(c, w, { v: 320, hold: 60 }), { settle: 60 });
  assert.equal(h.run('dish.mode'), 'cut', 'the envelope carried by the middle lies on the table');
}
const rotiBox = h => h.J(`(()=>{const b=dish.cutBounds,up=tableLiftCanvas()*cv.getBoundingClientRect().height/cv.height,
  P=(x,y)=>{const q=__harness.dishToClient({x,y});return {x:q.x,y:q.y-up}};
  return {c:P(dish.cutCenter.x,dish.cutCenter.y),l:P(b.left,dish.cutCenter.y),r:P(b.right,dish.cutCenter.y),t:P(dish.cutCenter.x,b.top),b:P(dish.cutCenter.x,b.bottom)}})()`);
// Build 80: «нарезано» is three edge-to-edge cuts of two directions (1 + 2); one cut no longer serves.
function cut(h) {
  const B = rotiBox(h), w = B.r.x - B.l.x, dx = w * 0.2, dy = (B.b.y - B.t.y) * 0.2;
  drive(h, line({ x: B.l.x - dx, y: B.c.y }, { x: B.r.x + dx, y: B.c.y }, { v: 380, hold: 60 }));
  assert.equal(h.run('dish.cuts.length'), 1, 'one cut through the envelope');
  assert.equal(h.run('cutEnough()'), false, 'one cut is not «нарезано»');
  for (const k of [-1, 1]) drive(h, line({ x: B.c.x + k * w / 6, y: B.t.y - dy }, { x: B.c.x + k * w / 6, y: B.b.y + dy }, { v: 380, hold: 60 }));
  assert.equal(h.run('dish.cuts.length'), 3, 'three cuts, each from edge to edge');
  assert.equal(h.run('cutEnough()'), true, 'two across one: «нарезано»');
}
function serve(h, to) {
  const B = rotiBox(h);
  to = to || h.spots().counter;
  drive(h, line(B.c, to, { v: 420, hold: 80 }), { settle: 30 });
}

const until = (h, cond, max = 60 * 400) => { let n = 0; while (!h.run(cond) && n < max) { h.frames(1); n++; } assert.ok(h.run(cond), `waited ${n} frames for ${cond}`); return n; };
const onPan = h => { stretched(h); toPan(h); };
const PALE = 'fryStep(meanCook())>=1';
function finish(h) { if (!h.run('envelopeDone()')) envelope(h); if (!h.run(PALE)) until(h, PALE); toTable(h); cut(h); h.frames(30); }
const snapOf = (to, k) => ({ to, img: null, crisp: 1, step: 1, ts: `2026-11-17T12:0${k}:00.000Z` });
function saveMid(done, { n = 2, sh = {} } = {}) {
  return [['roti_evening', JSON.stringify({ v: 1, lamp: true, ballsLeft: 3 - done - 1, rotiDone: done, lid: false, over: false, ball: true, n,
    guest: { v: 1, here: false, gone: true, knocked: false, answers: [], gifts: [], taken: 0, events: [] },
    notebook: { v: 1, cur: false, peeked: true, evenings: [{ ts: '2026-11-16T12:00:00.000Z', snaps: ['som', 'som', 'dog'].map((to, k) => snapOf(to, k)) }], events: [] },
    shelf: { v: 1, n, bananas: 0, jam: 0, jar: false, empty: false, banBall: 0, jamBall: 0, som: { jar: false, early: false }, jarIn: null, begun: true, events: [], ...sh } })]];
}
const sheetMid = h => h.J('(()=>{const b=dishBounds();return __harness.dishToClient({x:(b.left+b.right)/2,y:(b.top+b.bottom)/2})})()');
const kinds = h => h.J('(()=>{const F=dish.filling||[];return {banana:F.filter(f=>(f.kind||"banana")==="banana").length,egg:F.filter(f=>f.kind==="egg").length}})()');
const panLog = h => h.J('gestures.filter(g=>g.kind==="pan").map(g=>g.outcome)');
// a milk stroke across the roti on the tray, a little off the cut lines
function milkStroke(h, dy = 0.3, v = 260) {
  const B = rotiBox(h), y = B.c.y + (B.b.y - B.c.y) * dy, a = { x: B.l.x + (B.c.x - B.l.x) * 0.3, y }, b = { x: B.r.x - (B.r.x - B.c.x) * 0.3, y };
  drive(h, line(a, b, { v, hold: 60 }), { settle: 12 });
}
function go(h, from, to, v = 420) {
  const L = Math.hypot(to.x - from.x, to.y - from.y), n = Math.max(1, Math.ceil(L / (v / 60)));
  for (let i = 1; i <= n; i++) { h.touch('move', 't1', from.x + (to.x - from.x) * i / n, from.y + (to.y - from.y) * i / n); h.frames(1); }
  return { x: to.x, y: to.y };
}
// where the carried roti is drawn: centre of the roti and the shown scale against the scale on the table
const shown = h => h.J(`(()=>{const p=dishShownPose(),t=dishPose(),c=dish.cutCenter,r=cv.getBoundingClientRect();
  const X=p.x+c.x*p.scale,Y=p.y+c.y*p.scale;return {x:r.left+prX(X,Y)*r.width/cv.width,y:r.top+prY(X,Y)*r.height/cv.height,k:p.scale/t.scale}})()`);

// ── checks ────────────────────────────────────────────────────────────────────────────────────
test('P1', 'one tap of the middle of the open sheet pours a square heap of 10–14 banana slices inside the dashed square; it costs one banana of the bunch; one undo takes the whole heap', () => {
  const h = evening({ storage: saveMid(0, { sh: { bananas: 2 } }) });
  onPan(h); h.frames(3);
  const c = sheetMid(h); tap(h, c);
  const k = kinds(h);
  assert.ok(k.banana >= 10 && k.banana <= 14, `10–14 slices (${k.banana})`); assert.equal(k.egg, 0, 'the first tap is the banana only');
  const G = h.J(`(()=>{const E=dish.env,out=[];for(const f of dish.filling){const a=(f.x-E.c.x)*E.u.x+(f.y-E.c.y)*E.u.y,q=(f.x-E.c.x)*E.v.x+(f.y-E.c.y)*E.v.y;
    out.push({a,q,in:a+f.radius<=E.h[0]/2&&a-f.radius>=-E.h[1]/2&&q+f.radius<=E.h[2]/2&&q-f.radius>=-E.h[3]/2})}return out})()`);
  assert.ok(G.every(g => g.in), 'every slice lies wholly inside the dashed square');
  const ext = v => Math.max(...v) - Math.min(...v), su = ext(G.map(g => g.a)), sv = ext(G.map(g => g.q)), ratio = su / sv;
  assert.ok(ratio > 0.75 && ratio < 1.33, `a square heap, not a strip (${su.toFixed(3)} × ${sv.toFixed(3)})`);
  assert.equal(h.J('SHF').bananas, 1, 'the heap takes one banana off the bunch');
  h.run('undoDish()'); assert.equal(kinds(h).banana, 0, 'one undo takes the whole heap');
  tap(h, c); assert.ok(kinds(h).banana >= 10, 'the heap again'); assert.equal(h.J('SHF').bananas, 1, '… on the same roti it costs nothing more');
  assert.equal(h.run('loopErrs'), 0); assert.deepEqual(h.errors, []);
  return { summary: `${k.banana} slices, heap ${su.toFixed(3)} × ${sv.toFixed(3)} (ratio ${ratio.toFixed(2)}); bunch 2 → 1` };
});

test('P2', 'the second tap pours the egg over the heap; the third tap lays nothing; with no bananas on the shelf the first tap is the egg; the egg is not rationed', () => {
  const h = evening({ storage: saveMid(0, { sh: { bananas: 2 } }) });
  onPan(h); h.frames(3);
  const c = sheetMid(h); tap(h, c); const k1 = kinds(h);
  tap(h, c); const k2 = kinds(h);
  assert.equal(k2.banana, k1.banana, 'the second tap lays no more banana'); assert.ok(k2.egg >= 3, `the egg (${k2.egg} puddles)`);
  const over = h.J(`(()=>{const B=dish.filling.filter(f=>f.kind!=="egg"),E=dish.filling.filter(f=>f.kind==="egg");
    const x0=Math.min(...B.map(f=>f.x-f.radius)),x1=Math.max(...B.map(f=>f.x+f.radius)),y0=Math.min(...B.map(f=>f.y-f.radius)),y1=Math.max(...B.map(f=>f.y+f.radius));
    const last=dish.faces.filter(f=>f.kind==="filling").at(-1);
    return {inHeap:E.every(e=>e.x>=x0&&e.x<=x1&&e.y>=y0&&e.y<=y1),top:last.fill}})()`);
  assert.ok(over.inHeap, 'every puddle of the egg lies over the heap'); assert.equal(over.top, 'egg', 'the egg lies on top of the banana');
  tap(h, c); assert.deepEqual(kinds(h), k2, 'the third tap lays nothing');
  // no bananas: the first tap is the egg at once
  const e = evening({ storage: saveMid(0) });
  onPan(e); e.frames(3); tap(e, sheetMid(e));
  assert.deepEqual({ b: kinds(e).banana, egg: kinds(e).egg > 0 }, { b: 0, egg: true }, 'an empty shelf: the first tap is the egg');
  assert.equal(e.run('fillingNext()'), null, 'and then nothing more');
  assert.equal(h.run('loopErrs'), 0); assert.deepEqual(h.errors, []); assert.deepEqual(e.errors, []);
  return { summary: `banana ${k1.banana}, then egg ${k2.egg} puddles over the heap; empty shelf → egg ${kinds(e).egg}` };
});

test('P3', 'a short tap does not start a carry; a led finger or a held one lays no banana and goes to the stand (press, «сначала заверни края»); the carry of the envelope to the table drops nothing', () => {
  const h = evening({ storage: saveMid(0, { sh: { bananas: 2 } }) });
  onPan(h); h.frames(3);
  const c = sheetMid(h), log0 = panLog(h).length;
  // held 300 ms without moving: a press
  h.touch('start', 't1', c.x, c.y); h.frames(18); assert.ok(h.run('!!dishGesture'), 'a held finger reaches the stand within 300 ms'); h.touch('end', 't1', c.x, c.y); h.frames(5);
  assert.equal(kinds(h).banana, 0, 'a held finger lays no banana'); assert.equal(panLog(h).at(-1), 'press', 'it is a press');
  // led from the middle 70 px in 200 ms
  drive(h, line(c, { x: c.x + 70, y: c.y + 10 }, { v: 350, hold: 20 }), { settle: 10 });
  assert.equal(kinds(h).banana, 0, 'a led finger lays no banana');
  // 9 px drift in 100 ms (within the slop): still a tap
  const log1 = panLog(h).length;
  h.touch('start', 't1', c.x, c.y); h.frames(2); h.touch('move', 't1', c.x + 6, c.y + 6); h.frames(2); h.touch('end', 't1', c.x + 6, c.y + 6);
  assert.equal(h.run('!!dishGesture'), false, 'a short tap never became a stand gesture'); h.frames(3);
  const b = kinds(h).banana; assert.ok(b >= 10, `a short tap is the filling (${b})`); assert.equal(panLog(h).length, log1, 'and the stand logged nothing for it');
  tap(h, c); const k = kinds(h); assert.ok(k.egg > 0);
  envelope(h); until(h, PALE); toTable(h);
  assert.deepEqual(kinds(h), k, 'carried to the table by the middle: nothing fell off');
  assert.equal(h.run('loopErrs'), 0); assert.deepEqual(h.errors, []);
  return { summary: `hold 300 ms → ${panLog(h).slice(log0, log0 + 1)}; lead 70 px → no banana; tap with 8 px drift → ${b} slices; carried with ${k.banana}+${k.egg}` };
});

test('P4', 'after «нарезано» the roti slides onto the paper tray by itself: smaller, at the right edge of the table, clear of the dog; undoing the cut slides it back onto the board', () => {
  const out = [];
  for (const [w, hh] of [[390, 844], [375, 667]]) {
    const h = evening({ storage: saveMid(0, { sh: { bananas: 2 } }), w, hh });
    onPan(h); h.frames(3); const c = sheetMid(h); tap(h, c); tap(h, c);
    envelope(h); until(h, PALE); toTable(h);
    const board = h.J('dishPose()'); assert.equal(h.run('!!dish.tray'), false, 'cut not yet: on the board');
    cut(h); h.frames(30);
    assert.equal(h.run('dish.tray'), true, '«нарезано»: on the tray');
    const tray = h.J('dishPose()'); assert.ok(tray.scale / board.scale <= 0.85 + 1e-6 && tray.scale / board.scale > 0.6, `the roti on the tray is a bit smaller (×${(tray.scale / board.scale).toFixed(3)})`);
    const T = h.J(`(()=>{const T=trayRect(),p=dishPose(),r=cv.getBoundingClientRect(),C=(x,y)=>{const X=p.x+x*p.scale,Y=p.y+y*p.scale;return {x:r.left+prX(X,Y)*r.width/cv.width,y:r.top+prY(X,Y)*r.height/cv.height}};
      return {a:C(T.left,T.top),b:C(T.right,T.bottom)}})()`);
    const W = h.J('(()=>{const z=zone("work"),r=cv.getBoundingClientRect(),C=(x,y)=>({x:r.left+prX(x,y)*r.width/cv.width,y:r.top+prY(x,y)*r.height/cv.height});return {a:C(z.x,z.y),b:C(z.x+z.w,z.y+z.h)}})()');
    assert.ok(T.a.y >= W.a.y - 1 && T.b.y <= W.b.y + 1, `the tray lies on the table (tray y ${T.a.y.toFixed(0)}…${T.b.y.toFixed(0)}, table ${W.a.y.toFixed(0)}…${W.b.y.toFixed(0)})`);
    // build 85b: the whole tray lies on the board (the live check: its right half hung off the board)
    const BD = h.J(`(()=>{const B=boardRect(),r=cv.getBoundingClientRect(),C=(x,y)=>({x:r.left+prX(x,y)*r.width/cv.width,y:r.top+prY(x,y)*r.height/cv.height});return [C(B.x0,B.y0),C(B.x1,B.y0),C(B.x1,B.y1),C(B.x0,B.y1)]})()`);
    const TQ = h.J(`(()=>{const T=trayRect(),p=dishPose(),r=cv.getBoundingClientRect(),C=(x,y)=>{const X=p.x+x*p.scale,Y=p.y+y*p.scale;return {x:r.left+prX(X,Y)*r.width/cv.width,y:r.top+prY(X,Y)*r.height/cv.height}};
      return [C(T.left,T.top),C(T.right,T.top),C(T.right,T.bottom),C(T.left,T.bottom)]})()`);
    const inQuad = (Q, q) => Q.every((a, i) => { const b = Q[(i + 1) % 4]; return (b.x - a.x) * (q.y - a.y) - (b.y - a.y) * (q.x - a.x) >= -0.5; });
    assert.ok(TQ.every(q => inQuad(BD, q)), `the tray lies on the board (tray ${TQ.map(q => q.x.toFixed(0) + ',' + q.y.toFixed(0)).join(' ')}; board ${BD.map(q => q.x.toFixed(0) + ',' + q.y.toFixed(0)).join(' ')})`);
    const edge = Math.min(BD[1].x - TQ[1].x, BD[2].x - TQ[2].x);
    assert.ok(edge < (BD[1].x - BD[0].x) * 0.08, `at the right edge of the board (${edge.toFixed(0)} px from it)`);
    const Z = h.J('nightSpots()').zone;
    assert.ok(Z.x1 < T.a.x || Z.y0 > T.b.y, 'the zone of the dog does not reach the tray');
    // drawn: the tray under the roti, the milk bottle beside it
    const drawn = h.run('(()=>{let n=0;const k=drawTray;drawTray=function(){n++;return k.apply(this,arguments)};try{drawDish(ctx,1,1)}finally{drawTray=k}return n})()');
    assert.equal(drawn, 1, 'drawDish draws the tray');
    const M = h.J('milkSpots()'); assert.ok(M.at && (M.at.x > T.b.x || M.at.x < T.a.x), 'the bottle stands beside the tray');
    const bowl = h.J('(()=>{const G=eveGeo(),r=cv.getBoundingClientRect(),k=r.width/cv.width;return {x:r.left+G.bowl.x*k,y:r.top+G.bowl.y*r.height/cv.height,r:G.bowl.rx*1.15*k}})()');
    const gap = Math.hypot(M.at.x - bowl.x, M.at.y - bowl.y) - bowl.r - 30;
    assert.ok(gap > 0, `the bottle's touch zone is clear of the bowl's (${gap.toFixed(0)} px apart)`);
    assert.ok(Z.x1 < M.at.x - 30 || Z.y0 > M.at.y + 30, 'and of the dog');
    h.run('undoDish()'); h.frames(30); assert.equal(h.run('dish.tray'), false, 'the cut undone: back on the board');
    assert.ok(Math.abs(h.J('dishPose()').scale - board.scale) < 1e-9);
    assert.equal(h.run('loopErrs'), 0); assert.deepEqual(h.errors, []);
    out.push(`${w}×${hh}: tray ${T.a.x.toFixed(0)}…${T.b.x.toFixed(0)} × ${T.a.y.toFixed(0)}…${T.b.y.toFixed(0)} (×${(tray.scale / board.scale).toFixed(3)}) on the board ${BD[3].x.toFixed(0)}…${BD[2].x.toFixed(0)} × ${BD[0].y.toFixed(0)}…${BD[3].y.toFixed(0)}, ${edge.toFixed(0)} px from its right edge, table top ${W.a.y.toFixed(0)}, dog zone x1 ${Z.x1.toFixed(0)} y0 ${Z.y0.toFixed(0)}, bottle ${M.at.x.toFixed(0)},${M.at.y.toFixed(0)}, ${gap.toFixed(0)} px clear of the bowl`);
  }
  return { summary: out.join(' · ') };
});

test('P5', 'the milk: a touch of the tin takes it, a finger led over the roti lays a thin creamy translucent stream with a highlight (0.5 of the jam, dark edge), the tin goes back after one stream; the stripe lies on the roti and goes up with the tray; a second touch of the tin puts it back unused', () => {
  const h = evening({ storage: saveMid(0, { sh: { bananas: 2 } }) });
  onPan(h); h.frames(3); const c = sheetMid(h); tap(h, c); tap(h, c); finish(h);
  const M = h.J('milkSpots()'); assert.equal(M.can, true);
  tap(h, M.at); assert.equal(h.run('milkArmed'), true, 'a touch of the bottle takes it'); assert.equal(h.run('drizzleModeOn'), true);
  tap(h, M.at); assert.equal(h.run('milkArmed'), false, 'touched again: put back'); assert.equal(h.run('drizzleStrokes'), 0, 'no stripe from the bottle touches');
  tap(h, M.at); milkStroke(h); h.frames(3);
  assert.equal(h.run('drizzleStrokes'), 1, 'one stripe on the roti'); assert.equal(h.run('milkArmed'), false, 'the bottle went back after the stripe');
  assert.equal(h.run('_trails[0].tint.milk'), true, 'the stripe is milk');
  // build 92: creamy and translucent with a highlight (was opaque white, «like toothpaste»)
  const fill = h.run('_trails[0].tint.fill').match(/[\d.]+/g).map(Number);
  // build 95 (review 18.11 p. 5): ivory — warm (red over blue), not white, nearly opaque, still letting the dough through a little
  assert.ok(fill[0] > fill[2] + 40 && fill[1] > fill[2] + 25 && fill[2] < 200 && fill[3] < 0.97 && fill[3] > 0.85, `ivory (${h.run('_trails[0].tint.fill')})`);
  assert.equal(typeof h.run('_trails[0].tint.gloss'), 'string', 'with a highlight');
  assert.equal(typeof h.run('_trails[0].tint.edge'), 'string', 'with a dark edge (build 85b)');
  // build 95: thicker (was 0.5 of the jam — «a thin white thread»), still a little thinner than the jam
  const wk = h.run('_flatWidth(_trails[0].tint)/_flatWidth(null)'); assert.ok(Math.abs(wk - 0.8) < 1e-6, `0.8 of the jam (×${wk})`);
  // the stripe goes with the tray: its points stay inside the drawn roti while the finger carries it up
  const inside = () => h.J(`(()=>{const p=dishShownPose(),pts=_trails[0].pts.filter(q=>q&&!q.break);
    const S=pts.map(q=>_screen(q.x,q.y,q.face)),H=dish.hull.map(q=>({x:prX(p.x+q.x*p.scale,p.y+q.y*p.scale),y:prY(p.x+q.x*p.scale,p.y+q.y*p.scale)}));
    const inPoly=(P,x,y)=>{let s=false;for(let i=0,j=P.length-1;i<P.length;j=i++){const a=P[i],b=P[j];if((a.y>y)!==(b.y>y)&&x<(b.x-a.x)*(y-a.y)/(b.y-a.y)+a.x)s=!s}return s};
    return {all:S.every(s=>inPoly(H,s.x,s.y)),y:S[0].y,n:S.length}})()`);
  const before = inside(); assert.ok(before.all && before.n > 3, 'the stripe lies on the roti');
  const B = rotiBox(h), counterY = h.spots().counterBottom;
  h.touch('start', 't1', B.c.x, B.c.y); h.frames(3);
  const at = go(h, B.c, { x: B.c.x, y: (B.c.y + counterY) / 2 });
  const mid = inside(); assert.equal(h.run('!!(dishGesture&&dishGesture.carry)'), true, 'the tray is in the hand');
  assert.ok(mid.all, 'in the hand the stripe is still on the roti'); assert.ok(before.y - mid.y > 80, `and it went up with it (${(before.y - mid.y).toFixed(0)} canvas px)`);
  go(h, at, { x: B.c.x, y: counterY - 30 }); h.touch('end', 't1', B.c.x, counterY - 30); h.frames(30);
  assert.equal(h.eve().rotiDone, 1, 'served with the milk on it');
  assert.equal(h.run('loopErrs'), 0); assert.deepEqual(h.errors, []);
  // build 85b, the live check's stroke: from left of the roti to right of it, along the first (horizontal) cut, 12 px
  // down over its length. The stripe lies on every piece the finger crossed — no piece the line passes is bare —
  // and breaks only where it goes from one piece to another (a cut).
  const along = [];
  for (const [w, hh] of [[390, 844], [375, 667]]) {
    const g = evening({ storage: saveMid(0, { sh: { bananas: 2 } }), w, hh });
    onPan(g); g.frames(3); const c2 = sheetMid(g); tap(g, c2); tap(g, c2); finish(g);
    tap(g, g.J('milkSpots()').at); const R = rotiBox(g);
    drive(g, line({ x: R.l.x - 10, y: R.c.y - 6 }, { x: R.r.x + 10, y: R.c.y + 6 }, { v: 1040, hold: 60 }), { settle: 12 });
    g.frames(3); assert.equal(g.run('drizzleStrokes'), 1, `${w}: one stripe`);
    const S = g.J(`(()=>{const segs=[];let cur=null;for(const q of _trails[0].pts){ if(!q||q.break){cur=null;continue;}
        const o=_shiftOf(q.face),s=_screen(q.x,q.y,q.face); if(!cur){cur={o,x0:s.x,x1:s.x,n:0};segs.push(cur);}
        if(Math.abs(cur.o.x-o.x)>1e-9||Math.abs(cur.o.y-o.y)>1e-9) cur.mixed=true; cur.x0=Math.min(cur.x0,s.x); cur.x1=Math.max(cur.x1,s.x); cur.n++; }
      const pieces=new Set(segs.map(s=>s.o.x.toFixed(4)+'/'+s.o.y.toFixed(4)));
      const cols=new Set(segs.map(s=>s.o.x.toFixed(4)));
      let gap=0; const xs=segs.slice().sort((a,b)=>a.x0-b.x0); for(let i=1;i<xs.length;i++) gap=Math.max(gap,xs[i].x0-xs[i-1].x1);
      const k=cv.getBoundingClientRect().width/cv.width; return {segs:segs.length,pieces:pieces.size,cols:cols.size,mixed:segs.some(s=>s.mixed),gap:gap*k,span:(xs.at(-1).x1-xs[0].x0)*k}})()`);
    assert.equal(S.mixed, false, `${w}: a stripe segment never spans two pieces`);
    assert.equal(S.cols, 3, `${w}: the stripe lies on all three columns of pieces it crossed (${S.cols})`);
    assert.ok(S.gap < 16, `${w}: breaks only at the cut lines (widest ${S.gap.toFixed(1)} CSS px)`);
    assert.ok(S.span > (R.r.x - R.l.x) * 0.85, `${w}: from edge to edge (${S.span.toFixed(0)} of ${(R.r.x - R.l.x).toFixed(0)} px)`);
    assert.equal(g.run('loopErrs'), 0); assert.deepEqual(g.errors, []);
    along.push(`${w}: ${S.segs} pieces of stripe on ${S.pieces} pieces (${S.cols} columns), widest break ${S.gap.toFixed(1)} px, ${S.span.toFixed(0)} of ${(R.r.x - R.l.x).toFixed(0)} px`);
  }
  return { summary: `stripe ${before.n} points, ×${wk} of the jam width; went up ${(before.y - mid.y).toFixed(0)} px with the tray, inside the roti all the way; along the cut: ${along.join(' · ')}` };
});

test('P9', 'build 92 — the food looks like food: the heap is slices of different sizes overlapping, the egg has one yolk and a white past the heap, the milk tin is drawn (not the bottle), the milk stream lies as a zigzag across a straight finger and sags into the cut gaps (390×844, 375×667)', () => {
  const out = [];
  for (const [w, hh] of [[390, 844], [375, 667]]) {
    const h = evening({ storage: saveMid(0, { sh: { bananas: 2 } }), w, hh });
    onPan(h); h.frames(3); const c = sheetMid(h); tap(h, c);
    const B = h.J(`(()=>{const F=dish.filling.filter(f=>(f.kind||"banana")==="banana");let ov=0;
      for(let i=0;i<F.length;i++)for(let j=i+1;j<F.length;j++)if(Math.hypot(F[i].x-F[j].x,F[i].y-F[j].y)<F[i].radius+F[j].radius-1e-6)ov++;
      const r=F.map(f=>f.radius);return {n:F.length,ov,rk:Math.max(...r)/Math.min(...r)}})()`);
    assert.ok(B.ov >= 6, `${w}: slices overlap (${B.ov} overlapping pairs)`);
    assert.ok(B.rk > 1.25, `${w}: of different sizes (largest/smallest ${B.rk.toFixed(2)})`);
    tap(h, c);
    const E = h.J(`(()=>{const F=dish.filling,B=F.filter(f=>(f.kind||"banana")==="banana"),E=F.filter(f=>f.kind==="egg");
      const ext=(L,s)=>Math.max(...L.map(f=>s*(f.x+f.y)/Math.SQRT2+f.radius));
      return {past:ext(E,1)>ext(B,1)&&ext(E,-1)>ext(B,-1)}})()`);
    assert.ok(E.past, `${w}: the egg white runs a little past the heap`);
    h.run('__yolk=0,__white=0;{const y=drawEggYolk;drawEggYolk=function(){__yolk++;return y.apply(this,arguments)};const f=drawEggFilm;drawEggFilm=function(){__white++;return f.apply(this,arguments)}}');
    h.run('draw()'); assert.ok(h.run('__yolk') > 0 && h.run('__white') > 0, `${w}: the white and the yolk are drawn`);
    finish(h);
    h.run('drizzleDraw(cv.getContext("2d"))'); assert.equal(h.run('milkShown'), 'tin', `${w}: the milk is a tin standing by the tray`);
    tap(h, h.J('milkSpots()').at);
    h.run('drizzleDraw(cv.getContext("2d"))'); assert.equal(h.run('milkShown'), 'pour', `${w}: taken — the tin tilts to pour`);
    const R = rotiBox(h), y = R.c.y + (R.b.y - R.c.y) * 0.3;
    drive(h, line({ x: R.l.x + (R.c.x - R.l.x) * 0.2, y }, { x: R.r.x - (R.r.x - R.c.x) * 0.2, y }, { v: 260, hold: 60 }), { settle: 12 });
    h.frames(3); assert.equal(h.run('drizzleStrokes'), 1);
    // the stream against the straight finger line: it swings to both sides, more than once
    const Z = h.J(`(()=>{const k=cv.getBoundingClientRect().height/cv.height,r=cv.getBoundingClientRect();
      const S=_trails[0].pts.filter(q=>q&&!q.break).map(q=>{const s=_screen(q.x,q.y,q.face);return {x:r.left+s.x*k,y:r.top+s.y*k}});
      const my=S.reduce((a,s)=>a+s.y,0)/S.length;let flips=0,prev=0,amp=0;
      for(const s of S){const d=s.y-my;amp=Math.max(amp,Math.abs(d));const sg=Math.abs(d)>1?Math.sign(d):0;if(sg&&prev&&sg!==prev)flips++;if(sg)prev=sg}
      return {flips,amp}})()`);
    assert.ok(Z.flips >= 3 && Z.amp > 2.5, `${w}: a zigzag (${Z.flips} swings, ±${Z.amp.toFixed(1)} CSS px)`);
    h.run('__sag=0;{const s=_sag;_sag=function(){const r=s.apply(this,arguments);if(r)__sag++;return r}}'); h.run('drizzleDraw(cv.getContext("2d"))');
    assert.ok(h.run('__sag') >= 1, `${w}: it sags into the cut gap it crossed (${h.run('__sag')} per frame)`);
    // build 95 (review 18.11 p. 5): at every crossed gap it runs into the cut and pools at the joint
    h.run('__pool=0;{const s=_pool;_pool=function(){__pool++;return s.apply(this,arguments)}}'); h.run('drizzleDraw(cv.getContext("2d"))');
    assert.equal(h.run('__pool'), h.run('__sag') / 2, `${w}: a pool at every gap it sags into (${h.run('__pool')} pools)`);
    assert.equal(h.run('_trails[0].tint.pool'), true);
    assert.equal(h.run('loopErrs'), 0); assert.deepEqual(h.errors, []);
    out.push(`${w}: ${B.n} slices, ${B.ov} overlaps, sizes ×${B.rk.toFixed(2)}; zigzag ${Z.flips} swings ±${Z.amp.toFixed(1)} px; sags ${h.run('__sag')}`);
  }
  return { summary: out.join(' · ') };
});

test('P6', 'one hand (#116): the roti in the hand is drawn at 60 % and hangs 40 px above the AIM; at and below the grab point the aim is the finger, above it the roti runs ahead (×2.75); the release is judged by the aim: aim below the counter — not served, aim over the counter (the finger far below it, in the lower two thirds) — served (390×844, 375×667)', () => {
  const out = [];
  for (const [w, hh] of [[390, 844], [375, 667]]) {
    const h = evening({ storage: saveMid(0, { sh: { bananas: 2 } }), w, hh });
    onPan(h); finish(h);
    const B = rotiBox(h), S0 = h.spots(), cb = S0.counterBottom, line = S0.serveLine;
    assert.ok(line > cb + 100 && line > hh / 3, `the finger line of the counter (${line.toFixed(0)}) is far below the counter (${cb.toFixed(0)}), in the lower two thirds`);
    h.touch('start', 't1', B.c.x, B.c.y); h.frames(3);
    let at = go(h, B.c, { x: B.c.x + 30, y: B.c.y + 14 });               // sideways and down: no lead
    let s = shown(h); const up0 = at.y - s.y;
    assert.ok(Math.abs(s.k - 0.6) < 1e-6, `drawn at 60 % (${s.k})`);
    assert.ok(Math.abs(up0 - 40) < 1.5 && Math.abs(at.x - s.x) < 1.5, `at the grab height it hangs 40 px above the finger (${up0.toFixed(1)} px up, ${(s.x - at.x).toFixed(1)} px aside)`);
    // the finger to the height that puts the AIM 20 px under the counter (between the counter and the far rim of the
    // tava). 20 px of the FINGER under the finger line would put the aim 55 px under the counter — over the middle
    // of the tava, where the roti goes back to fry (build 88) instead of back on the tray (the WIP run failed so).
    at = go(h, at, { x: B.c.x, y: h.run(`serveFingerY(${cb + 20})`) }); s = shown(h); const up1 = at.y - s.y;
    assert.ok(Math.abs(up1 - 40 - 1.75 * (B.c.y - at.y)) < 1.5, `above the grab point it runs ahead: 40 px + 1.75 × the rise (${up1.toFixed(1)} px up at a rise of ${(B.c.y - at.y).toFixed(0)})`);
    assert.ok(at.y > line, `the finger is below the finger line of the counter (${at.y.toFixed(0)} > ${line.toFixed(0)})`);
    h.touch('end', 't1', at.x, at.y); h.frames(30);
    assert.equal(h.eve().rotiDone, 0, 'the aim is still below the counter: not served'); assert.equal(h.run('dish.mode'), 'cut', 'the roti is back on the tray');
    assert.equal(h.run('dish.tray'), true);
    const B2 = rotiBox(h); h.touch('start', 't1', B2.c.x, B2.c.y); h.frames(3);
    at = go(h, B2.c, { x: B2.c.x, y: h.spots().serveLine - 6 }); h.frames(2);
    assert.ok(at.y > hh / 3 + 60, `the finger stays in the lower two thirds (${at.y.toFixed(0)} of ${hh})`);
    h.touch('end', 't1', at.x, at.y); h.frames(30);
    assert.equal(h.eve().rotiDone, 1, 'the aim over the counter: served');
    assert.equal(h.run('loopErrs'), 0); assert.deepEqual(h.errors, []);
    out.push(`${w}×${hh}: ×${s.k.toFixed(2)}, ${up0.toFixed(1)} px above the finger at the grab height, ${up1.toFixed(0)} px ahead at the line; counter bottom ${cb.toFixed(0)}, finger line ${line.toFixed(0)}: aim 20 px under the counter → not served, finger 6 px above the line → served`);
  }
  return { summary: out.join(' · ') };
});

test('P7', 'an evening of three roti by touches — banana heap (while the bunch lasts), egg and milk on every roti, carried up on the tray; the notebook photo has the tray, the cuts, the filling and the milk', () => {
  const h = evening({ storage: saveMid(0, { sh: { bananas: 2 } }) });
  // what nbShot (the notebook photo) draws: the tray and the milk stripe, counted while it runs (the mock canvas is shared)
  h.run('__tray=0;__milk=0;__in=0;{const s=nbShot;nbShot=function(){__in=1;try{return s.apply(this,arguments)}finally{__in=0}};const k=drawTray;drawTray=function(){if(__in)__tray++;return k.apply(this,arguments)};const d=drizzlePaint;drizzlePaint=function(){if(__in&&_trails.some(t=>t.tint&&t.tint.milk))__milk++;return d.apply(this,arguments)}}');
  const rows = [];
  for (let i = 0; i < 3; i++) {
    if (i) { tap(h, h.spots().bowl); assert.equal(h.eve().ball, true); }
    onPan(h); h.frames(3); const c = sheetMid(h); tap(h, c); tap(h, c);
    const k = kinds(h); assert.ok(k.egg > 0, `roti ${i + 1}: egg`); if (i < 2) assert.ok(k.banana >= 10, `roti ${i + 1}: banana heap`);
    finish(h); assert.equal(h.run('dish.tray'), true);
    tap(h, h.J('milkSpots()').at); milkStroke(h); h.frames(3); assert.equal(h.run('drizzleStrokes'), 1, `roti ${i + 1}: milk`);
    const B = rotiBox(h); drive(h, line(B.c, h.spots().counter, { v: 420, hold: 80 }), { settle: 30 });
    assert.equal(h.eve().rotiDone, i + 1, `roti ${i + 1} served`);
    rows.push(`${k.banana}+${k.egg}`);
  }
  const snaps = h.J('notebookEvening()');
  assert.equal(snaps.length, 3, 'three photos'); assert.equal(h.run('__tray'), 3, 'each photo draws the tray'); assert.equal(h.run('__milk'), 3, 'and the milk stripe');
  assert.equal(h.run('loopErrs'), 0); assert.deepEqual(h.errors, []);
  return { summary: `banana+egg per roti: ${rows.join(', ')}; photos ${snaps.length}, with tray ${h.run('__tray')}, with milk ${h.run('__milk')}` };
});

// Build 85b — the live check, 375×667: the first short tap (70 ms, no move) on the open sheet sometimes did nothing.
// The tap's length was measured by the clock when the handler ran: a long frame between touchstart and touchend (the
// sheet has just landed on the tava — heat and relief are rebuilt; here also after a carry test, as in the live run)
// made a 70 ms tap reach the handler 200+ ms late — a hold, given to the stand. Reproduced by blocking the clock for
// 220 ms between the two touches: the touchend carries its own time (timeStamp = touchstart + 70 ms).
test('P8', 'a short tap is the filling even when a long frame falls between touchstart and touchend (right after the sheet lands on the tava, after a carry): the heap, then the egg; a real hold across a long frame is still a press', () => {
  const out = [];
  for (const [w, hh] of [[375, 667], [390, 844]]) {
    const h = evening({ storage: saveMid(0, { sh: { bananas: 2 } }), w, hh });
    onPan(h); h.frames(3);
    // the live run's carry test: led from the middle 60 px right and 40 px up, 0.3 s hold — no filling — then back
    const c0 = h.spots().pan;
    drive(h, line(c0, { x: c0.x + 60, y: c0.y - 40 }, { v: 300, hold: 300 }), { settle: 30 });
    assert.equal(kinds(h).banana, 0, `${w}: the carry laid nothing`);
    if (h.run('phase') !== 'PAN' || h.run('dish.mode') !== 'fold') toPan(h);
    const c = sheetMid(h), log0 = panLog(h).length;
    // a real hold across a long frame: the stalled frame waits, the next ordinary frame gives it to the stand
    let t0 = h.getTime();
    h.touch('start', 't1', c.x, c.y); h.advance(220); h.run(FRAME);
    assert.equal(h.run('!!dishGesture'), false, `${w}: the frame right after a stall does not decide (a lifted finger may wait in the queue)`);
    h.frames(3); assert.equal(h.run('!!dishGesture'), true, `${w}: still held — the stand has it`);
    h.touch('end', 't1', c.x, c.y, { timeStamp: t0 + 300 }); h.frames(5);
    assert.equal(kinds(h).banana, 0, `${w}: a hold lays no filling`); assert.equal(panLog(h).at(-1), 'press', `${w}: it is a press`);
    // a 70 ms tap, the touchend handled right after a 220 ms frame
    t0 = h.getTime(); const log1 = panLog(h).length;
    h.touch('start', 't1', c.x, c.y); h.advance(220); h.touch('end', 't1', c.x, c.y, { timeStamp: t0 + 70 }); h.frames(3);
    const a = kinds(h);
    assert.ok(a.banana >= 10 && a.banana <= 14, `${w}: the first tap is the heap (${a.banana}+${a.egg})`);
    assert.equal(panLog(h).length, log1, `${w}: the stand got nothing from it`);
    // the second, with the stalled frame run before the touchend
    t0 = h.getTime();
    h.touch('start', 't1', c.x, c.y); h.advance(220); h.run(FRAME); h.touch('end', 't1', c.x, c.y, { timeStamp: t0 + 70 }); h.frames(3);
    const b = kinds(h);
    assert.ok(b.egg > 0 && b.banana === a.banana, `${w}: the second tap is the egg (${b.banana}+${b.egg})`);
    assert.equal(h.run('!!dishGesture'), false); assert.equal(h.run('loopErrs'), 0); assert.deepEqual(h.errors, []);
    out.push(`${w}×${hh}: hold across a 220 ms frame → ${panLog(h)[log0]}; 70 ms taps across 220 ms frames → ${a.banana}, then +${b.egg} egg`);
  }
  return { summary: out.join(' · ') };
});

test('P10', 'build 96 — the egg is one puddle, holes are see-through, the dashes go after the first fold: without bananas the first tap is the egg (5 puddles as before), drawn as ONE white around all of them (every puddle centre inside its outline, no clover dips); on the table a torn sheet has no dark fill — the layer is cut out (destination-out); on the tava the open sheet keeps its torn cells, its shadow is clipped out of them, no dark fill; the fold guide strokes 4 sides on the open sheet and none after one fold (390×844, 375×667)', () => {
  const out = [];
  for (const [w, hh] of [[390, 844], [375, 667]]) {
    const h = evening({ storage: saveMid(0), w, hh });   // mid-evening, the shelf has no bananas
    stretched(h);
    const torn = h.J(`(()=>{const c=centerOfSheet(),R=sheetRadius();const hole=(fx,fy,rk)=>{let b=-1,bd=1e9;for(let i=0;i<N;i++){const d=Math.hypot(px[i]-c.x-fx*R,py[i]-c.y-fy*R);if(d<bd){bd=d;b=i}}
      const rad=Math.max(R0,R)*2/(GRID-1)*rk;let n=0;for(const k of cons){if(k.broken)continue;if(Math.hypot((px[k.a]+px[k.b])/2-px[b],(py[k.a]+py[k.b])/2-py[b])<rad&&breakCon(k))n++}return n};
      return [hole(.35,.3,1.6),hole(0,.97,1.8)]})()`);
    assert.ok(torn[0] > 0 && torn[1] > 0, `${w}: two holes torn (${torn})`);
    h.frames(2);
    h.run(`__fills=[];__ops=[];__eo=0;{const g=cv.getContext("2d");let v="",o="source-over";
      Object.defineProperty(g,"fillStyle",{get:()=>v,set:x=>{v=x;__fills.push(String(x))},configurable:true});
      Object.defineProperty(g,"globalCompositeOperation",{get:()=>o,set:x=>{o=x;__ops.push(String(x))},configurable:true});
      const c=g.clip;g.clip=function(r){if(r==="evenodd")__eo++;return c.apply(this,arguments)};
      __cut=0;const cs=cutSheetHoles;cutSheetHoles=function(c){__cut++;const o=c.globalCompositeOperation;const r=cs.apply(this,arguments);__ops.push("cut:"+o);return r}}`);
    const dark = () => h.J('__fills.filter(x=>x==="#100a06"||x==="#1c1712").length');
    h.run('__fills.length=0;__ops.length=0;draw()');
    const loops = h.J('(buildHoleChains(),holeChains.filter(c=>c.cyclic).length)');
    assert.ok(loops >= 1, `${w}: a closed hole inside the sheet (${loops})`);
    assert.equal(dark(), 0, `${w}: no dark fill in the holes on the table`);
    assert.ok(h.run('__cut') >= 1, `${w}: the sheet layer is cut out at the holes (cutSheetHoles ${h.run('__cut')})`);
    toPan(h);
    const D = h.J('({cells:dish.holeCells.length,loops:dish.holeLoops.length,open:dishHolesOpen(dish.faces)})');
    assert.ok(D.cells > 0 && D.loops >= 1 && D.open, `${w}: the tava sheet keeps its holes ${JSON.stringify(D)}`);
    h.run('__fills.length=0;__eo=0;draw()');
    assert.equal(dark(), 0, `${w}: no dark fill in the holes on the tava`);
    assert.ok(h.run('__eo') >= 1, `${w}: the shadow on the steel is clipped out of the holes`);
    tap(h, sheetMid(h));
    const kinds = h.J('dish.filling.map(f=>f.kind||"banana")');
    assert.ok(kinds.length === 5 && kinds.every(k => k === 'egg'), `${w}: no bananas — the first tap is the egg, 5 puddles (${kinds})`);
    h.run(`__blob=0;__gs=0;{const f=drawEggFilm;drawEggFilm=function(){if(arguments[6])__blob++;return f.apply(this,arguments)};
      const d=drawFoldGuide;drawFoldGuide=function(){const g=arguments[0],s=g.stroke;let n=0;g.stroke=function(){n++;return s.apply(this,arguments)};try{return d.apply(this,arguments)}finally{g.stroke=s;__gs+=n}}}`);
    h.run('draw()');
    assert.equal(h.run('__blob'), 1, `${w}: one white for the whole egg`);
    assert.equal(h.run('__gs'), 4, `${w}: the fold guide on the open sheet`);
    const B = h.J(`(()=>{const B=eggBlobLocal(),E=dish.filling.filter(f=>f.kind==="egg");const r=B.pts.map(p=>Math.hypot(p.x-B.o.x,p.y-B.o.y));
      return {inside:E.every(f=>pointInPoly(B.pts,f.x,f.y)),rk:Math.min(...r)/Math.max(...r)}})()`);
    assert.ok(B.inside, `${w}: every puddle centre is inside the one white`);
    assert.ok(B.rk > 0.6, `${w}: no clover dips between the puddles (min/max radius ${B.rk.toFixed(2)})`);
    const e = h.J(`(()=>{const E=dish.env,a=E.v,d={x:a.x,y:a.y},hk=E.h[2];
      const hu=dish.hull.reduce((m,p)=>Math.max(m,(p.x-E.c.x)*d.x+(p.y-E.c.y)*d.y),0)/hk;
      return [__harness.dishToClient({x:E.c.x+d.x*hk*hu*.97,y:E.c.y+d.y*hk*hu*.97}),__harness.dishToClient(E.c)]})()`);
    drive(h, line(e[0], { x: e[0].x + (e[1].x - e[0].x) * 0.85, y: e[0].y + (e[1].y - e[0].y) * 0.85 }, { v: 170, hold: 150, stop: 60, seed: 5 }));
    assert.equal(h.run('dish.folds'), 1, `${w}: one fold`);
    h.run('__gs=0;__blob=0;draw()');
    assert.equal(h.run('__gs'), 0, `${w}: no dashes after the first fold`);
    assert.equal(h.run('__blob'), 1, `${w}: the white is still one puddle after the fold`);
    assert.equal(h.run('dishHolesOpen(dish.faces)'), false, `${w}: folded — the open-sheet hole drawing is off`);
    assert.equal(h.run('loopErrs'), 0); assert.deepEqual(h.errors, []);
    out.push(`${w}: torn ${torn.join('+')} links, ${loops} closed hole(s), tava cells ${D.cells}; egg 5 puddles in one white (min/max radius ${B.rk.toFixed(2)})`);
  }
  return { summary: out.join(' · ') };
});

const okN = results.filter(r => r.status === 'PASS').length;
try { const dir = path.join(path.dirname(H.sourcePath), '..', '..', 'runs', 'checks'); fs.mkdirSync(dir, { recursive: true }); fs.writeFileSync(path.join(dir, 'serving-results.json'), JSON.stringify(results, null, 1)); } catch (e) {}
console.log(`\nserving: ${okN}/${results.length} passed`);
process.exitCode = okN === results.length ? 0 : 1;
