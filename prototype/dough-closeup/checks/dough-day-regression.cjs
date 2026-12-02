#!/usr/bin/env node
'use strict';
// Dough per part of day (decision 01.12, item 1; #117): three balls are the supply of ONE part of day (the phases of
// crayon.js: deep < 5, morning < 11, day < 16, evening < 19.5, night). Spent — the cart is closed (lid, night frame,
// the bowl under a lid, a chalk sign of the part that brings the dough) until the next part of day (or the same part
// tomorrow); a touch does not open it. A new part of day brings a fresh supply by itself: on load and on an open page
// (only while the cart is closed — a part change mid-roti does not stop the hands). The save keeps day = "date|phase";
// saves written before this build get it from their ts. ?h= sets the hour, ?h=next — the part after the saved one.
// Pure Node/vm with the mocks of model-regression.cjs: stand.js, crayon.js (the clock; its look stays off — no Image in
// Node) and the scripts of index.html after it run in ONE context. The other Node sets do not load crayon.js: there is
// no clock and the old cycle (the lump starts the next evening at once) is what they test.
//   node prototype/dough-closeup/checks/dough-day-regression.cjs path/to/stand.js [--only Y1,Y3]
// Script shortcuts, named where used: the three roti of a supply are set by script (EVE.ballsLeft/rotiDone + a notebook
// snapshot) — the roti themselves are covered by evening/night/second-evening sets; the lamp and the lid go by touches.
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const assert = require('node:assert/strict');
const H = require('./model-regression.cjs');
const { boot } = H;
const dir = path.dirname(H.sourcePath);
const load = f => ({ file: path.join(dir, f), src: fs.readFileSync(path.join(dir, f), 'utf8') });
const crayon = load('crayon.js');
const sideScripts = ['counter-item.js', 'drizzle.js', 'banana.js', 'egg.js', 'evening.js', 'guest.js', 'notebook.js', 'night.js', 'shelf.js'].map(load);
const args = process.argv.slice(3);
const only = (() => { const i = args.indexOf('--only'); return i >= 0 && args[i + 1] ? new Set(args[i + 1].split(',')) : null; })();
const results = [];
function test(id, name, fn) {
  if (only && !only.has(id)) return;
  const t0 = Date.now();
  try { const result = fn() || {}; results.push({ id, name, status: 'PASS', seconds: (Date.now() - t0) / 1000, result }); }
  catch (err) { results.push({ id, name, status: 'FAIL', seconds: (Date.now() - t0) / 1000, error: err.stack }); }
  const r = results.at(-1);
  console.log(`${r.status} ${id} ${name} (${r.seconds.toFixed(1)} s)` + (r.status === 'FAIL' ? `\n     ${String(r.error).split('\n').slice(0, 3).join('\n     ')}` : ''));
  if (r.result && r.result.summary) console.log('     ' + r.result.summary);
}
const TUNE = { com: 100, creep: 100, brk: 100 };
const FRAME = 'step(1/60); bananaUpdate(1/60); eggUpdate(1/60); drizzleUpdate(1/60); eveningUpdate(1/60);';
const z = n => String(n).padStart(2, '0');
const today = (() => { const d = new Date(); return `${d.getFullYear()}-${z(d.getMonth() + 1)}-${z(d.getDate())}`; })();
const tsAt = hour => { const d = new Date(); d.setHours(hour, 0, 0, 0); return d.toISOString(); };

function stand({ storage = [], search = '', clock = true } = {}) {
  const h = boot(TUNE, 390, 844, { storage });
  h.context.location.search = search;
  h.context.URLSearchParams = URLSearchParams;                 // crayonHour reads ?h= through it
  h.context.document.readyState = 'complete';
  if (clock) vm.runInContext(crayon.src, h.context, { filename: crayon.file, timeout: 10000 });
  for (const s of sideScripts) vm.runInContext(s.src, h.context, { filename: s.file, timeout: 10000 });
  h.J = code => JSON.parse(h.run(`JSON.stringify(${code})`));
  h.eve = () => h.J('EVE');
  h.spots = () => h.J('eveningSpots()');
  h.saved = () => JSON.parse(h.storage.get('roti_evening') || 'null');
  h.events = () => h.J('gestures.filter(g=>g.kind==="evening").map(g=>g.event)');
  h.frames = (n = 1) => { for (let i = 0; i < n; i++) { h.advance(1000 / 60); h.run(FRAME); } };
  h.draw = () => h.run('eveningDraw(cv.getContext("2d"),1,1,0); eveningDraw(cv.getContext("2d"),1,1,1); true');
  h.frames(1);                                                 // the first frame: the part of day is checked at once
  return h;
}
const reload = (h, opts = {}) => stand({ storage: [...h.storage], ...opts });
const tap = (h, p, id = 't1') => { h.touch('start', id, p.x, p.y); h.frames(3); h.touch('end', id, p.x, p.y); h.frames(3); };
function drag(h, a, b, n = 20) {
  h.touch('start', 't1', a.x, a.y); h.frames(2);
  for (let k = 1; k <= n; k++) { h.touch('move', 't1', a.x + (b.x - a.x) * k / n, a.y + (b.y - a.y) * k / n); h.frames(1); }
  h.touch('end', 't1', b.x, b.y); h.frames(3);
}
// the whole supply: lamp by touch, three roti by script (shortcut), the lid onto the tava by touch
function spend(h) {
  if (!h.eve().lamp) tap(h, h.spots().lamp);
  h.run('notebookSnap("counter"); EVE.ballsLeft=0; EVE.rotiDone=3; EVE.ball=false; eveFreshLump(); sheetHidden=true; eveLog("serve");');
  h.frames(2);
  const S = h.spots(); assert.ok(S.lidHome && S.lid, 'the lid waits on the table');
  drag(h, S.lid, S.pan);
  assert.equal(h.eve().over, true, 'the lid on the tava closes the cart');
}

test('Y1', 'three roti at 18 h → lid → the cart is closed: no lump, the bowl and the sign only nod, the ring does not call, it stays closed for minutes', () => {
  const h = stand({ search: '?h=18' });
  assert.equal(h.run('eveDayKey()'), `${today}|evening`);
  spend(h);
  assert.equal(h.run('eveDay'), `${today}|evening`, 'the spent part is the one of the lid');
  assert.equal(h.saved().day, `${today}|evening`, 'the save keeps it');
  assert.equal(h.run('eveDayClosed()'), true); assert.equal(h.run('eveDayNextPhase()'), 'night');
  const S = h.spots(), sign = h.J('(()=>{const G=eveGeo(),S=eveDaySign(G),r=cv.getBoundingClientRect(),k=r.width/cv.width;return {x:r.left+S.x*k,y:r.top+S.y*k}})()');
  tap(h, S.lump); tap(h, S.bowl); tap(h, sign); tap(h, S.pan);
  assert.equal(h.eve().over, true, 'no touch opens the cart');
  assert.equal(h.events().filter(e => e === 'closed-tap').length, 2, 'the bowl and the sign nod (two taps), the lump place and the tava do nothing');
  assert.ok(h.run('eveNod') > 0, 'the sign nods');
  h.frames(60 * 5); h.advance(10 * 60 * 1000); h.frames(120);
  assert.equal(h.eve().over, true, 'ten minutes later, still the same part: closed');
  assert.equal(h.run('eveRingAt(eveGeo())'), null, 'the ring has nothing to show');
  h.draw();
  assert.deepEqual(h.errors, []);
  return { summary: `day ${h.run('eveDay')}, next ${h.run('eveDayNextPhase()')}, events ${h.events().slice(-6).join(' ')}` };
});

test('Y2', 'reload at 18 h — still closed on the night frame; reload at 20 h — a fresh supply: dusk, three balls, n 2, the spent evening is a notebook page', () => {
  const h = stand({ search: '?h=18' }); spend(h);
  const r18 = reload(h, { search: '?h=18' }); r18.frames(30);
  assert.equal(r18.eve().over, true, 'the same part after a reload: closed');
  assert.equal(r18.run('nightFrameOn()'), true);
  const r20 = reload(r18, { search: '?h=20' });
  const e = r20.eve();
  assert.deepEqual([e.over, e.lamp, e.ballsLeft, e.rotiDone, e.lid], [false, false, 3, 0, false], 'fresh: dusk, three balls');
  assert.equal(r20.run('SHF.n'), 2, 'the next evening (shelf.js counts it like the lump did)');
  assert.equal(r20.J('NB.evenings.length'), 1); assert.equal(r20.J('NB.cur'), false, 'the spent part is a finished page');
  const last = r20.J('eveEvents.at(-1)');
  assert.deepEqual([last.event, last.from, last.was, last.now], ['restart', 'day', `${today}|evening`, `${today}|night`]);
  assert.equal(r20.saved().day, undefined, 'the fresh supply belongs to no part until the lamp');
  tap(r20, r20.spots().bowl);
  assert.equal(r20.eve().lamp, true); assert.equal(r20.saved().day, `${today}|night`, 'the lamp writes the part');
  return { summary: `restart ${JSON.stringify(last)}`.slice(0, 160) };
});

test('Y3', 'on an open page the next part brings the dough by itself, but waits while the notebook is open', () => {
  const h = stand({ search: '?h=19' }); spend(h);
  h.run('nbOpen("tap")'); assert.equal(h.run('notebookOpen()'), true);
  h.context.location.search = '?h=19.6';
  h.frames(120);
  assert.equal(h.eve().over, true, 'the notebook is open: the new part waits');
  h.run('nbClose("tap")'); h.frames(70);
  assert.equal(h.eve().over, false, 'closed notebook: within a second the fresh supply is there');
  assert.equal(h.eve().ballsLeft, 3);
  return { summary: `fresh at ${h.run('eveDayKey()')}` };
});

test('Y4', 'a part change mid-roti does not stop the hands; the supply closed in the new part spends the new part', () => {
  const h = stand({ search: '?h=19' });
  tap(h, h.spots().lamp);
  assert.equal(h.run('eveDay'), `${today}|evening`);
  const before = h.eve();
  h.context.location.search = '?h=20'; h.frames(60 * 3);
  assert.deepEqual(h.eve(), before, 'nothing changed: lamp, balls, the ball on the table');
  assert.equal(h.run('stepNo'), 1); assert.equal(h.run('eveDay'), `${today}|evening`);
  spend(h);
  assert.equal(h.run('eveDay'), `${today}|night`, 'the lid fell at night: the night is spent');
  h.frames(120); assert.equal(h.eve().over, true, 'closed until the deep night');
  const r = reload(h, { search: '?h=19' });
  assert.equal(r.eve().over, false, 'an hour «back» is another part: fresh (the ?h= clock is only for checks)');
  return { summary: `day ${h.run('eveDay')}` };
});

test('Y5', 'saves of build 114 (no day): the part comes from ts; over without ts — fresh; an unfinished supply of another part — fresh on load', () => {
  const base = { v: 1, lamp: false, ballsLeft: 0, rotiDone: 3, lid: true, over: true, ball: false, n: 1 };
  const at = (save, search) => stand({ storage: [['roti_evening', JSON.stringify(save)]], search });
  const a = at({ ...base, ts: tsAt(17) }, '?h=18');
  assert.equal(a.eve().over, true, 'closed at 17 h, opened at 18 h: the same evening, closed'); assert.equal(a.run('eveDay'), `${today}|evening`);
  const b = at({ ...base, ts: tsAt(12) }, '?h=18');
  assert.equal(b.eve().over, false, 'closed at noon, opened at 18 h: fresh'); assert.equal(b.eve().ballsLeft, 3);
  const c = at({ ...base }, '?h=18');
  assert.equal(c.eve().over, false, 'no ts: nothing to keep it closed — fresh');
  const mid = { ...base, lamp: true, ballsLeft: 2, rotiDone: 0, lid: false, over: false, ball: true };
  const d = at({ ...mid, ts: tsAt(17) }, '?h=18');
  assert.deepEqual([d.eve().lamp, d.eve().ballsLeft], [true, 2], 'mid-supply, the same part: it goes on');
  const e = at({ ...mid, ts: tsAt(17) }, '?h=21');
  assert.deepEqual([e.eve().lamp, e.eve().ballsLeft, e.eve().over], [false, 3, false], 'mid-supply of another part: fresh on load');
  const f = at({ ...mid }, '?h=21');
  assert.deepEqual([f.eve().lamp, f.eve().ballsLeft], [true, 2], 'mid-supply without ts: adopted by this part');
  assert.equal(f.run('eveDay'), `${today}|night`);
  return { summary: 'ts 17 h → closed at 18 h; ts 12 h → fresh; no ts → fresh; mid-supply kept in its part, fresh in another' };
});

test('Y6', '?h=next opens on the part after the saved one (a debug step: each reload walks one part on)', () => {
  const h = stand({ search: '?h=18' }); spend(h);
  const n1 = reload(h, { search: '?h=next' });
  assert.equal(n1.run('crayonHour()'), 19.75); assert.equal(n1.eve().over, false, 'next part: fresh');
  spend(n1); assert.equal(n1.run('eveDay'), `${today}|night`);
  const n2 = reload(n1, { search: '?h=next' });
  assert.equal(n2.run('crayonHour()'), 0.25); assert.equal(n2.eve().over, false);
  return { summary: `evening → ${n1.run('eveDayKey()')} → ${n2.run('eveDayKey()')}` };
});

test('Y7', 'without crayon.js (no clock) the old cycle stays: the lump starts the next evening at once; the save has no day', () => {
  const h = stand({ clock: false });
  assert.equal(h.run('eveDayOn()'), false);
  spend(h);
  assert.equal(h.saved().day, undefined);
  tap(h, h.spots().lump);
  assert.equal(h.eve().over, false); assert.equal(h.eve().ballsLeft, 3);
  return { summary: 'lump → new evening' };
});

const failed = results.filter(r => r.status === 'FAIL').length;
console.log(`\n${results.length - failed}/${results.length} passed`);
try {
  const out = path.join(dir, '..', '..', 'runs', 'checks'); fs.mkdirSync(out, { recursive: true });
  fs.writeFileSync(path.join(out, 'dough-day-results.json'), JSON.stringify({ sourcePath: H.sourcePath, createdAt: new Date().toISOString(), results }, null, 2));
} catch (e) {}
process.exitCode = failed ? 1 : 0;
