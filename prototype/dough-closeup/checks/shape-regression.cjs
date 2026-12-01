#!/usr/bin/env node
'use strict';
// Сборка 103 (#105): в разведённых кусках герой иногда видит фигуру.
//   node checks/shape-regression.cjs "$PWD/stand.js"
// Чистый Node/vm, те же моки, что у model-regression.cjs: это не браузер. shape.js грузится в тот же контекст.
const assert = require('node:assert/strict');
const fs = require('node:fs'), path = require('node:path');
const quiet = console.log; console.log = () => {};
const H = require('./model-regression.cjs');
console.log = quiet;
const { boot, sourcePath } = H;
const SHAPE_SRC = fs.readFileSync(path.join(path.dirname(sourcePath), 'shape.js'), 'utf8');
let pass = 0, fail = 0;
function test(name, fn) {
  try { fn(); pass++; console.log('PASS ' + name); }
  catch (e) { fail++; console.log('FAIL ' + name + '\n     ' + String(e.message).split('\n')[0]); }
}
const TUNE = { com: 100, creep: 100, brk: 100 };
const J = x => JSON.stringify(x);
const R = (h, code) => JSON.parse(h.run('JSON.stringify(' + code + ')'));

// ── блюдо на нарезке с настоящими резами ────────────────────────────────────────────────────────
function cutDishWith(cuts, square = true) {          // cuts — пары точек в долях рамки блюда (0…1), концы за краем
  const h = boot(TUNE, 390, 844); h.run('stepNo=3;reset();'); h.tick(2);
  if (square) h.run('{const c=centerOfSheet(),R=sheetRadius();for(let i=0;i<N;i++){const x=px[i]-c.x,y=py[i]-c.y,k=targetAt(Math.atan2(y,x))/R;px[i]=prx[i]=c.x+x*k;py[i]=pry[i]=c.y+y*k;}}');
  h.run('{const c=centerOfSheet();xf={cx:c.x,cy:c.y};bakeTransform(panC.x-c.x,panC.y-c.y,0);xf=null;phase="PAN";measureThickness();startDish();}'); h.tick(2);
  h.run('dish.folds=1;startCutting();'); h.run(SHAPE_SRC);
  const bb = JSON.parse(h.run('JSON.stringify((()=>{let a=1e9,b=-1e9,c=1e9,d=-1e9;for(const f of dish.faces)for(const p of f.points){a=Math.min(a,p.x);b=Math.max(b,p.x);c=Math.min(c,p.y);d=Math.max(d,p.y)}return [a,b,c,d]})())'));
  const P = q => ({ x: bb[0] + (bb[1] - bb[0]) * q[0], y: bb[2] + (bb[3] - bb[2]) * q[1] });
  let made = 0;
  for (const [a, b] of cuts) if (h.run(`cutDish(${J(P(a))},${J(P(b))})`)) made++;
  return { h, made };
}
const ext = (p, q) => { const dx = q[0] - p[0], dy = q[1] - p[1]; return [[p[0] - dx * 1.5, p[1] - dy * 1.5], [q[0] + dx * 1.5, q[1] + dy * 1.5]]; };
const through = (ang, off) => { const c = Math.cos(ang), s = Math.sin(ang), p = [.5 - off * s, .5 + off * c]; return [[p[0] - c * 1.2, p[1] - s * 1.2], [p[0] + c * 1.2, p[1] + s * 1.2]]; };
function lcg(s) { return () => (s = (Math.imul(s, 1664525) + 1013904223) >>> 0) / 4294967296; }
// Развели и держим: настоящие кадры игры; возвращает id фигуры (или null) и число реплик героя.
function spreadAndHold(h, frames = 100) {
  h.run('globalThis.__notes=0;{const d=dishNote;globalThis.dishNote=function(t){__notes++;return d(t);};}');
  h.run('dishPinch={gesture:true};dishSpread=6;');
  h.tick(frames, 1 / 60, true);
  return { fig: h.run('shapeSt.fig&&shapeSt.fig.id||null'), shown: h.run('shapeSt.shown'), notes: h.run('__notes'), dbg: h.run('shapeSt.dbg') };
}

// ── блюдо-«трафарет»: клетки фигуры библиотеки как грани (для проверки показа и редкости) ────────
function stencilDish(id, deg = 0, mirror = 0) {
  const h = boot(TUNE, 390, 844); h.run('stepNo=3;reset();'); h.tick(2);
  h.run('{const c=centerOfSheet();xf={cx:c.x,cy:c.y};bakeTransform(panC.x-c.x,panC.y-c.y,0);xf=null;phase="PAN";measureThickness();startDish();}'); h.tick(2);
  h.run('dish.folds=1;startCutting();'); h.run(SHAPE_SRC);
  h.run('globalThis.EVE={};');
  setStencil(h, id, deg, mirror);
  h.run(`{
    globalThis.__screen=p=>{const pose=dishPose(),x=pose.x+p.x*pose.scale,y=pose.y+p.y*pose.scale;return{x:prX(x,y),y:prY(x,y)};};
    globalThis.__g=new Proxy({},{get:(t,k)=>k in t?t[k]:(()=>{}),set:(t,k,v)=>{t[k]=v;return true;}});
    globalThis.__notes=0;{const d=dishNote;globalThis.dishNote=function(t){__notes++;return d(t);};}
  }`);
  return h;
}
function setStencil(h, id, deg = 0, mirror = 0) {
  h.run(`{
    const sh=SHAPE_LIB.find(s=>s.id===${J(id)}), polys=shapeXform(sh.polys,${deg},${mirror}), M=shapeMapOf(polys), n=48, faces=[];
    const inside=(x,y)=>polys.some(p=>{let c=false;for(let i=0,j=p.length-1;i<p.length;j=i++){if((p[i][1]>y)!==(p[j][1]>y)&&x<(p[j][0]-p[i][0])*(y-p[i][1])/(p[j][1]-p[i][1])+p[i][0])c=!c;}return c;});
    const x0=M.x0,y0=M.y0,sz=Math.max(M.w,M.h)/n, k=1.6/Math.max(M.w,M.h), cx=(M.w)/2, cy=(M.h)/2;
    for(let j=0;j<n;j++)for(let i=0;i<n;i++){const x=x0+i*sz,y=y0+j*sz; if(!inside(x+sz/2,y+sz/2))continue;
      const q=(a,b)=>({x:(a-x0-cx)*k,y:(b-y0-cy)*k}); faces.push({points:[q(x,y),q(x+sz,y),q(x+sz,y+sz),q(x,y+sz)],kind:"dough"});}
    dish.faces=faces; dish.cuts=[{a:{x:0,y:0},b:{x:1,y:0},width:.018}];
  }`);
}
// n кадров по 16,7 мс прямо в shapeFrame (без остальной отрисовки)
const frames = (h, n, ms = 16.7) => { for (let i = 0; i < n; i++) { h.advance(ms); h.run('shapeFrame(__g,__screen,dish.faces,1,1)'); } };
const ids = (() => { const h = boot(TUNE, 390, 844); h.run(SHAPE_SRC); return R(h, 'SHAPE_LIB.map(s=>s.id)'); })();

// ── (a) каждая фигура библиотеки, поданная как свой силуэт, узнаётся с отрывом ───────────────────
test('library has 6–8 shapes, hero lines are short, in Russian, without exclamation marks', () => {
  const h = boot(TUNE, 390, 844); h.run(SHAPE_SRC);
  const lib = R(h, 'SHAPE_LIB.map(s=>({id:s.id,line:s.line}))');
  assert.ok(lib.length >= 6 && lib.length <= 8, 'n=' + lib.length);
  const max = h.run('LINE_MAX');
  for (const s of lib) { assert.ok(s.line.length <= max, s.id + ' ' + s.line.length); assert.ok(!/!/.test(s.line)); assert.match(s.line, /[а-я]/); }
});
for (const id of ids) test(`(a) ${id}: its own silhouette is recognised as itself with margin`, () => {
  const h = boot(TUNE, 390, 844); h.run(SHAPE_SRC);
  const r = R(h, `(()=>{const sh=SHAPE_LIB.find(s=>s.id===${J(id)}),m=shapeMapOf(sh.polys),g=shapeClose(shapeFill(sh.polys,m)),d=shapeDecide(g);return {hit:d.hit&&d.hit.id,a:d.sc[0].score,b:d.sc[1].score};})()`);
  assert.equal(r.hit, id); assert.ok(r.a - r.b >= 0.15, `margin ${(r.a - r.b).toFixed(2)}`);
});
// ── (e) повороты: заявлено зеркало и поворот в пределах ±30° (шаг снапов 10°) ───────────────────
for (const id of ids) test(`(e) ${id}: mirrored and turned by every snap (−30…30°, step 5°) still itself`, () => {
  const h = boot(TUNE, 390, 844); h.run(SHAPE_SRC);
  const bad = R(h, `(()=>{const sh=SHAPE_LIB.find(s=>s.id===${J(id)}),bad=[];for(const m of [0,1])for(const a of SHAPE_SNAPS){const p=shapeXform(sh.polys,a,m),g=shapeClose(shapeFill(p,shapeMapOf(p))),d=shapeDecide(g);if(!d.hit||d.hit.id!==${J(id)})bad.push([a,m,d.sc[0].id,+d.sc[0].score.toFixed(2)]);}return bad;})()`);
  assert.deepEqual(bad, []);
});
test('(e) off the snaps by 2.5° the shapes (except the pointed star) are still found; a quarter turn is not claimed', () => {
  const h = boot(TUNE, 390, 844); h.run(SHAPE_SRC);
  const r = R(h, `(()=>{const out={off:[],quarter:[]};for(const sh of SHAPE_LIB){
    for(const a of [-27.5,2.5,17.5]){const p=shapeXform(sh.polys,a,0),d=shapeDecide(shapeClose(shapeFill(p,shapeMapOf(p))));if(sh.id!=="star"&&(!d.hit||d.hit.id!==sh.id))out.off.push([sh.id,a,+d.sc[0].score.toFixed(2)]);}
    const q=shapeXform(sh.polys,90,0),dq=shapeDecide(shapeClose(shapeFill(q,shapeMapOf(q))));if(dq.hit&&dq.hit.id===sh.id&&!["leaf","star"].includes(sh.id))out.quarter.push(sh.id);}
    return out;})()`);
  assert.deepEqual(r, { off: [], quarter: [] });
});

// ── (b) обычные резы почти никогда ничего не напоминают ─────────────────────────────────────────
test('(b) uncut circle and square at full spread: no figure; 12 ordinary cut sets: no figure in ≥ 80 %', () => {
  let none = 0, total = 0; const rows = [];
  for (const sq of [true, false]) {
    const { h } = cutDishWith([], sq); const r = spreadAndHold(h); total++; if (!r.fig) none++; rows.push(`${sq ? 'sq' : 'disc'}0:${r.dbg}`);
  }
  assert.equal(none, 2, 'uncut: ' + rows.join(' | '));
  none = 0; total = 0; const rnd = lcg(7);
  for (let i = 0; i < 12; i++) {
    const n = 2 + Math.floor(rnd() * 3), cuts = []; for (let k = 0; k < n; k++) cuts.push(through(rnd() * Math.PI, (rnd() - .5) * .6));
    const { h, made } = cutDishWith(cuts, i % 3 !== 2); assert.ok(made >= 1);
    const r = spreadAndHold(h); total++; if (!r.fig) none++; rows.push(`#${i}:${r.fig ? 'FIG ' : ''}${r.dbg || '—'}`);
  }
  assert.ok(none / total >= 0.8, `no figure ${none}/${total}: ${rows.join(' | ')}`);
  console.log(`     ordinary cut sets without a figure: ${none}/${total}`);
});
// Приёмка 01.12: целый роти — не фигура ни под каким углом. Раньше «лист» (ромб 84:100) давали квадрат на 46 углах из 72
// и прямоугольник 1,2:1 на 34 из 72; живьём — обычная сетка из трёх резов, повёрнутая на 33°.
test('(b) a plain square, a disc and rectangles up to 2:1, turned to any angle (step 2.5°): square and disc never match, a rectangle in ≤ 4 angles of 72', () => {
  const h = boot(TUNE, 390, 844); h.run(SHAPE_SRC);
  const r = R(h, `(()=>{const rect=(w,h)=>[[[50-w/2,50-h/2],[50+w/2,50-h/2],[50+w/2,50+h/2],[50-w/2,50+h/2]]],
    disc=[Array.from({length:48},(_,i)=>[50+50*Math.cos(i/48*2*Math.PI),50+50*Math.sin(i/48*2*Math.PI)])],
    B={square:rect(100,100),r12:rect(100,83),r15:rect(100,67),r2:rect(100,50),disc},out={};
    for(const k in B){let n=0,best=0;for(let a=0;a<180;a+=2.5){const p=shapeXform(B[k],a,0),d=shapeDecide(shapeClose(shapeFill(p,shapeMapOf(p))));if(d.hit)n++;best=Math.max(best,d.sc[0].score);}out[k]=[n,+best.toFixed(2)];}
    return out;})()`);
  console.log('     hits of 72 angles, best score: ' + JSON.stringify(r));
  assert.equal(r.square[0], 0); assert.equal(r.disc[0], 0);
  for (const k of ['r12', 'r15', 'r2']) assert.ok(r[k][0] <= 4, k + ' ' + r[k][0]);
});
test('(b) an ordinary grid of cuts (1 along + 2 across) on a square and on a round sheet, turned by 15…75° and spread: no figure', () => {
  const grid = [[[-.2, .5], [1.2, .5]], [[1 / 3, -.2], [1 / 3, 1.2]], [[2 / 3, -.2], [2 / 3, 1.2]]], rows = [];
  for (const sq of [true, false]) for (const deg of [15, 30, 45, 60, 75]) {
    const { h, made } = cutDishWith(grid, sq); assert.equal(made, 3);
    h.tick(120, 1 / 60, true);                                                       // роти съехал на лоток
    assert.equal(h.run(`rotateDish(${deg}*Math.PI/180)`), true);
    const r = spreadAndHold(h); rows.push(`${sq ? 'sq' : 'disc'} ${deg}°: ${r.fig ? 'FIG ' : ''}${r.dbg}`);
    assert.equal(r.fig, null, rows[rows.length - 1]);
  }
  console.log('     ' + rows.filter((_, i) => i % 5 === 1).join(' | '));
});
test('body: a piece is measured by its place on the table, not by the number of folded layers', () => {
  const h = stencilDish('house');
  h.run(`{const cell=(x,y)=>({points:[{x,y},{x:x+.1,y},{x:x+.1,y:y+.1},{x,y:y+.1}],kind:"dough"}),faces=[];
    for(let j=0;j<8;j++)for(let i=0;i<4;i++){faces.push(cell(-.45+i*.1,-.4+j*.1));       // левый кусок: один слой
      for(let l=0;l<3;l++)faces.push(cell(.05+i*.1,-.4+j*.1));}                           // правый, того же размера: три слоя
    dish.faces=faces;}`);
  assert.equal(h.run('new Set(dishPieces(dish.faces)).size'), 2);
  assert.equal(h.run('shapeBodyPolys(dish.faces,__screen,1,1).length'), 32 + 96, 'both pieces are the body');
});
test('(b) a deliberately shaped cut set (four cuts along a long diamond) gets the leaf, with the hero\'s line', () => {
  const cuts = [ext([.5, .02], [.79, .5]), ext([.79, .5], [.5, .98]), ext([.5, .98], [.21, .5]), ext([.21, .5], [.5, .02])];
  const { h, made } = cutDishWith(cuts); assert.equal(made, 4);
  const r = spreadAndHold(h); assert.equal(r.fig, 'leaf', r.dbg); assert.equal(r.notes, 1);
  assert.match(h.run('dish.message'), /лист/); assert.equal(h.run('loopErrs'), 0);
  assert.match(h.nodes.get('stats').textContent, /фигура: leaf/);   // отладочная строка прибора
});

// Приёмка 01.12 (вторая): поворот, запомненный на отпускании пальцев, не забирает строку у героя.
test('(f) twist committed on release (rotateDish → «Повёрнуто на N°»): the hero\'s line stays for its time, the outline too', () => {
  const cuts = [ext([.5, .02], [.79, .5]), ext([.79, .5], [.5, .98]), ext([.5, .98], [.21, .5]), ext([.21, .5], [.5, .02])];
  const { h } = cutDishWith(cuts);
  // как на телефоне: два пальца ведут поворот (предпросмотр dishTwist) и разводят; держат; отпускают — поворот запоминается
  h.tick(120, 1 / 60, true);                                                       // роти съехал на лоток
  assert.equal(h.run('beginTwist("touch",{raw:0})'), true); h.run('dishTwist.angle=12*Math.PI/180;');
  const r = spreadAndHold(h, 70); assert.equal(r.fig, 'leaf', r.dbg); assert.ok(h.run('performance.now()-shapeSt.fig.t0') > 500, 'past the fade-in');
  h.run('dishPinch=null;'); assert.equal(h.run('endTwist(true)'), true);
  assert.match(h.run('dish.message'), /Повёрнуто/, 'rotateDish writes its own line');
  h.tick(3, 1 / 60, true);
  assert.match(h.run('dish.message'), /лист/); assert.match(h.nodes.get('live').textContent, /лист/);
  assert.equal(h.run('shapeSt.fig&&shapeSt.fig.id'), 'leaf'); assert.equal(h.run('shapeSt.fig.out'), null);
  h.tick(200, 1 / 60, true);
  assert.doesNotMatch(h.run('dish.message'), /лист/, 'after its time the line gives way'); assert.equal(h.run('loopErrs'), 0);
});

// ── (c) редкость ────────────────────────────────────────────────────────────────────────────────
test('(c) one figure per roti: holding, wiggling and re-holding gives one line, not two', () => {
  const h = stencilDish('fish'); h.run('dishPinch={gesture:true};dishSpread=6;');
  frames(h, 60); assert.equal(h.run('shapeSt.fig&&shapeSt.fig.id'), 'fish'); assert.equal(h.run('__notes'), 1);
  frames(h, 200);                                                                    // фигура погасла
  assert.equal(h.run('shapeSt.fig'), null);
  h.run('dishSpread=4.5'); frames(h, 60); h.run('dishSpread=6'); frames(h, 60);
  assert.equal(h.run('__notes'), 1); assert.equal(h.run('shapeSt.fig'), null);
});
test('(c) the figure holds ≈1.5 s between fades and then is gone', () => {
  const h = stencilDish('house'); h.run('dishPinch={gesture:true};dishSpread=6;');
  frames(h, 24); assert.equal(h.run('shapeSt.fig'), null, 'not before ~0.4 s of stillness');
  frames(h, 10); assert.equal(h.run('shapeSt.fig&&shapeSt.fig.id'), 'house');
  frames(h, 120); assert.equal(h.run('shapeSt.fig&&shapeSt.fig.id'), 'house', 'still there ~2 s later');
  frames(h, 100); assert.equal(h.run('shapeSt.fig'), null, 'gone ~4.5 s later');
});
test('(c) the same shape is not shown twice in one evening, but a new roti may get another; a new evening resets', () => {
  const h = stencilDish('leaf'); h.run('dishPinch={gesture:true};dishSpread=6;');
  frames(h, 60); assert.equal(h.run('__notes'), 1);
  h.run('dish.history=[];shapeSt.dish=null;'); h.run('dish={...dish};');             // другое роти: тот же набор граней
  frames(h, 60); assert.equal(h.run('__notes'), 1, 'leaf again, same evening → nothing');
  h.run('EVE={};dish={...dish};'); frames(h, 60); assert.equal(h.run('__notes'), 2, 'new evening → leaf may come again');
});
test('(c) a different shape on the next roti of the same evening is allowed', () => {
  const h = stencilDish('boat'); h.run('dishPinch={gesture:true};dishSpread=6;'); frames(h, 60); assert.equal(h.run('__notes'), 1);
  setStencil(h, 'cat'); h.run('dish={...dish};'); frames(h, 60);
  assert.equal(h.run('__notes'), 2); assert.equal(h.run('shapeSt.seen.has("boat")&&shapeSt.seen.has("cat")'), true);
});

// ── (f) показанная фигура доигрывает своё (приёмка 01.12) ────────────────────────────────────────
// сдвиг всего блюда на экране на __off px холста: так в трафарете изображается дрожь пальцев и уход с места
const shiftable = h => h.run('{const s=__screen;globalThis.__off=0;globalThis.__screen=p=>{const q=s(p);return{x:q.x+__off,y:q.y};};}');
test('(f) a shown figure survives finger jitter (3 px) and plays to its end', () => {
  const h = stencilDish('house'); shiftable(h); h.run('dishPinch={gesture:true};dishSpread=6;');
  frames(h, 40); assert.equal(h.run('shapeSt.fig&&shapeSt.fig.id'), 'house');
  for (let i = 0; i < 60; i++) { h.run(`__off=${i % 2 ? 3 : -3};`); frames(h, 1); }      // секунду пальцы дрожат на ±3 px
  assert.equal(h.run('shapeSt.fig&&shapeSt.fig.id'), 'house'); assert.equal(h.run('shapeSt.fig.out'), null);
  frames(h, 120); assert.equal(h.run('shapeSt.fig'), null); assert.equal(h.run('__notes'), 1);
});
test('(f) fingers released: the pieces slide back, the outline stays for the rest of its time', () => {
  const h = stencilDish('boat'); h.run('dishPinch={gesture:true};dishSpread=6;');
  frames(h, 40); h.run('dishPinch=null;dishSpread=1;');
  frames(h, 60); assert.equal(h.run('shapeSt.fig&&shapeSt.fig.id'), 'boat'); assert.equal(h.run('shapeSt.fig.out'), null);
  frames(h, 120); assert.equal(h.run('shapeSt.fig'), null);
});
test('(f) moved clearly away (60 px): the outline fades in ≈0.2 s instead of vanishing in one frame; no second line', () => {
  const h = stencilDish('fish'); shiftable(h); h.run('dishPinch={gesture:true};dishSpread=6;');
  frames(h, 80); h.run('__off=60;'); frames(h, 2);
  assert.equal(h.run('shapeSt.fig&&shapeSt.fig.id'), 'fish', 'still drawn on the next frames'); assert.notEqual(h.run('shapeSt.fig.out'), null);
  frames(h, 20); assert.equal(h.run('shapeSt.fig'), null, 'gone ≈0.33 s later');
  frames(h, 60); assert.equal(h.run('__notes'), 1); assert.equal(h.run('shapeSt.shown'), true);
});
test('(f) moved away while the outline was still fading in: nobody saw it, the roti keeps its chance', () => {
  const h = stencilDish('leaf'); shiftable(h); h.run('dishPinch={gesture:true};dishSpread=6;');
  frames(h, 30); assert.equal(h.run('shapeSt.fig&&shapeSt.fig.id'), 'leaf'); assert.ok(h.run('performance.now()-shapeSt.fig.t0') < 300);
  h.run('__off=60;'); frames(h, 20); assert.equal(h.run('shapeSt.fig'), null);
  assert.equal(h.run('shapeSt.shown'), false); assert.equal(h.run('shapeSt.seen.has("leaf")'), false);
  frames(h, 40); assert.equal(h.run('shapeSt.fig&&shapeSt.fig.id'), 'leaf', 'held still again → it comes'); assert.equal(h.run('__notes'), 2);
});
test('(f) roti taken in hand (no table frames for 0.3 s): the outline does not come back', () => {
  const h = stencilDish('house'); h.run('dishPinch={gesture:true};dishSpread=6;');
  frames(h, 40); assert.equal(h.run('shapeSt.fig&&shapeSt.fig.id'), 'house');
  h.advance(300); frames(h, 1); assert.equal(h.run('shapeSt.fig'), null);
});

// ── (d) молчим при тёте Сом, до разведения и пока поворот движется ───────────────────────────────
test('(d) nothing while tía Som speaks; she stops → the figure may come', () => {
  const h = stencilDish('tuktuk'); h.run('dishPinch={gesture:true};dishSpread=6;globalThis.somSaysRaw=()=>true;');
  frames(h, 120); assert.equal(h.run('__notes'), 0); assert.equal(h.run('shapeSt.shown'), false);
  h.run('globalThis.somSaysRaw=()=>false;'); frames(h, 5); assert.equal(h.run('__notes'), 1);
});
test('(d) nothing while she knocks (guest) either', () => {
  const h = stencilDish('tuktuk'); h.run('dishPinch={gesture:true};dishSpread=6;globalThis.somKnocks=()=>true;');
  frames(h, 120); assert.equal(h.run('__notes'), 0);
});
test('(d) nothing below the spread threshold (2.4), figure at 2.5', () => {
  const h = stencilDish('elephant'); h.run('dishPinch={gesture:true};dishSpread=2.4;'); frames(h, 120); assert.equal(h.run('__notes'), 0);
  h.run('dishSpread=2.5;'); frames(h, 60); assert.equal(h.run('__notes'), 1);
});
test('(d) nothing while the twist is still moving; it comes after the fingers stop', () => {
  const h = stencilDish('star'); h.run('dishPinch={gesture:true};dishSpread=6;');
  for (let i = 0; i < 90; i++) { h.run(`dishSpread=${6 - (i % 2) * 0.5};`); frames(h, 1); }   // дрожит каждый кадр
  assert.equal(h.run('__notes'), 0);
  h.run('dishSpread=6;'); frames(h, 40); assert.equal(h.run('__notes'), 1);
});
test('(d) nothing off the cut step: fold mode, served mode', () => {
  const h = stencilDish('fish'); h.run('dishPinch={gesture:true};dishSpread=6;');
  h.run('dish.mode="fold";'); h.run('shapeSt.checked=false;'); frames(h, 5);
  // shapeFrame вызывает только drawDish в режиме нарезки: проверяем сам вызов в stand.js
  const src = fs.readFileSync(sourcePath, 'utf8');
  assert.match(src, /shapeFrame\(g,screen,faces,sx,sy\)/); assert.match(src, /dish\.mode==="cut" && !moving && !slide && faces===dish\.faces\) shapeFrame/);
});
test('hint line: shown figure writes the hero\'s line into the dish message and holds it ~2.6 s', () => {
  const h = stencilDish('elephant'); h.run('dishPinch={gesture:true};dishSpread=6;'); frames(h, 40);
  assert.match(h.run('dish.message'), /слон/); assert.ok(h.run('dish.noteUntil-performance.now()') > 1500);
});

console.log(`\n${pass}/${pass + fail}`);
process.exit(fail ? 1 : 0);
