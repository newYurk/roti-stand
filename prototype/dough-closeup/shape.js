// Сборка 103 (#105): в разведённых кусках герой иногда видит фигуру.
// Грузится после stand.js; stand.js зовёт только shapeFrame() из drawDish и shapeDbgText() из строки прибора.
// Как это устроено (подробнее — MECHANICS.md, сборка 103):
//   1. Куски разведены (dishSpread ≥ SHAPE_SPREAD_MIN) и неподвижны SHAPE_STILL_MS — берём силуэт «как на столе»:
//      грани со сдвигом кусков и текущим поворотом, через screen(); по y делим на TILT, чтобы убрать наклон стола.
//   2. «Тело» — куски не меньше SHAPE_BODY_REL (0,6) от самого большого: уголки и обрезки глаз за фигуру не считает.
//   3. Растр SHAPE_N×SHAPE_N по рамке (аспект сохраняется), «закрытие» r=2 стягивает щели резов.
//   4. IoU с каждой фигурой библиотеки по снапам: зеркало × поворот −30…+30° шагом 5°.
//   5. Совпадение — лучший IoU ≥ SHAPE_THR и отрыв от второй фигуры ≥ SHAPE_MARGIN. Иначе тишина.
// Редкость: одна фигура на роти, та же фигура не дважды за вечер, молчим при тёте Сом, пока поворот движется и до разведения.
// Ни звука, ни счёта, ничего не пишется в сохранение.
"use strict";
const SHAPE_N = 32, SHAPE_PAD = 3;                       // сетка 32×32, поля 3 клетки (закрытию нужен запас)
const SHAPE_SPREAD_MIN = 2.5, SHAPE_STILL_MS = 400;
const SHAPE_BODY_REL = 0.6;                              // тело: куски не меньше 0,6 от самого большого
const SHAPE_THR = 0.80, SHAPE_MARGIN = 0.08;
const SHAPE_SNAPS = [-30, -25, -20, -15, -10, -5, 0, 5, 10, 15, 20, 25, 30];
const SHAPE_FADE_IN = 500, SHAPE_HOLD = 1500, SHAPE_FADE_OUT = 600;
const SHAPE_NOTE_MS = SHAPE_FADE_IN + SHAPE_HOLD + SHAPE_FADE_OUT + 200;
// Приёмка 01.12: показанная фигура доигрывает своё. Дрожь пальцев её не гасит (раньше сдвиг опорной точки на 2 px
// холста — 1 px экрана телефона — убирал контур в один кадр, а попытка на это роти уже была потрачена); отпустили
// пальцы — контур остаётся над съезжающимися кусками. Ушли с места заметно (поворот ≈ 7° и больше) или сделали новый
// рез — контур гаснет за SHAPE_FADE_FAST, а не пропадает.
const SHAPE_AWAY = 0.06, SHAPE_FADE_FAST = 220, SHAPE_GAP_MS = 250;

// Библиотека: фигуры из жизни героя, простые многоугольники (y вниз, единицы условные). Линии героя — до LINE_MAX знаков.
// marks (приёмка 01.12) — пометки поверх контура: жилки листа, сваи дома, мачта… Незамкнутые ломаные в тех же единицах;
// в сравнение силуэта не входят, только рисуются — чтобы ромб читался листом, а не рамкой вокруг роти.
const SHAPE_LIB = [
  { id: "elephant", line: "…слон, как в храме детства",
    polys: [[[30,18],[88,18],[96,56],[96,68],[30,68]], [[2,30],[34,12],[34,70],[22,70],[20,100],[8,100],[6,64]], [[34,68],[46,68],[46,100],[34,100]], [[74,68],[86,68],[86,100],[74,100]], [[90,18],[100,12],[100,40],[90,40]]] },
  { id: "boat", line: "…лодка, как у пристани утром",
    polys: [[[0,10],[100,10],[72,100],[28,100]]],
    marks: [[[9,36],[91,36]], [[50,10],[50,-34]], [[50,-34],[68,-25],[50,-16]]] },
  // Приёмка 01.12: лист вытянут (ширина 60 из 100, была 84). Прежний ромб почти совпадал с квадратом, повёрнутым углом
  // вверх: целый квадратный роти без единого реза «по фигуре» давал «лист» на 46 углах поворота из 72 (счёт до 0,87),
  // живьём — обычная сетка из трёх резов, повёрнутая на 33°. Вытянутый лист с повёрнутым квадратом не совпадает ни разу.
  { id: "leaf", line: "…лист. на таком давали рис",
    polys: [[[50,0],[80,50],[50,100],[20,50]]],
    marks: [[[50,7],[50,114]], [[50,34],[61,25]], [[50,34],[39,25]], [[50,56],[66,45]], [[50,56],[34,45]], [[50,78],[60,69]], [[50,78],[40,69]]] },
  { id: "fish", line: "…рыба. утренний улов у пирса",
    polys: [[[0,50],[22,24],[55,20],[75,45],[100,14],[100,86],[75,55],[55,80],[22,76]]],
    marks: [[[16,44],[20,42],[23,46],[19,48],[16,44]], [[31,36],[35,50],[31,64]]] },
  { id: "cat", line: "…кот. наш, бело-серый",
    polys: [[[14,0],[26,22],[44,22],[54,0],[60,34],[74,48],[90,42],[100,56],[92,80],[76,100],[20,100],[10,64],[20,40],[8,20]]] },
  { id: "house", line: "…дом на сваях. как у нас",
    polys: [[[0,50],[50,0],[100,50],[100,100],[0,100]]],
    marks: [[[0,50],[100,50]], [[42,100],[42,72],[58,72],[58,100]], [[14,100],[14,124]], [[86,100],[86,124]]] },
  { id: "tuktuk", line: "…тук-тук. Бангкок, пробка",
    polys: [[[0,52],[16,12],[58,12],[68,40],[100,52],[100,78],[0,78]], [[6,78],[28,78],[28,98],[6,98]], [[72,78],[94,78],[94,98],[72,98]]],
    marks: [[[23,22],[52,22],[59,40],[16,40],[23,22]]] },
  { id: "star", line: "…звезда. над тележкой, поздно",
    polys: [[[50,0],[62,36],[100,38],[70,60],[80,98],[50,76],[20,98],[30,60],[0,38],[38,36]]] },
];

// ─── растр ───
// многоугольники [[x,y]…] → сетка по чётно-нечётному правилу; map переводит исходные точки в клетки
function shapeFill(polys, map) {
  const N = SHAPE_N, grid = new Uint8Array(N * N);
  for (const poly of polys) {
    const n = poly.length;
    for (let j = 0; j < N; j++) {
      const y = j + 0.5, xs = [];
      for (let i = 0; i < n; i++) {
        const a = poly[i], b = poly[(i + 1) % n];
        const ay = map.oy + (a[1] - map.y0) * map.s, by = map.oy + (b[1] - map.y0) * map.s;
        if ((ay <= y) === (by <= y)) continue;
        const ax = map.ox + (a[0] - map.x0) * map.s, bx = map.ox + (b[0] - map.x0) * map.s;
        xs.push(ax + (y - ay) / (by - ay) * (bx - ax));
      }
      xs.sort((p, q) => p - q);
      for (let k = 0; k + 1 < xs.length; k += 2) {
        const c0 = Math.max(0, Math.ceil(xs[k] - 0.5)), c1 = Math.min(N - 1, Math.ceil(xs[k + 1] - 0.5) - 1);
        for (let c = c0; c <= c1; c++) grid[j * N + c] = 1;
      }
    }
  }
  return grid;
}
// рамка набора точек → отображение «в сетку с полями, по центру, аспект сохранён»
function shapeMapOf(polys) {
  let x0 = Infinity, x1 = -Infinity, y0 = Infinity, y1 = -Infinity;
  for (const p of polys) for (const q of p) { if (q[0] < x0) x0 = q[0]; if (q[0] > x1) x1 = q[0]; if (q[1] < y0) y0 = q[1]; if (q[1] > y1) y1 = q[1]; }
  const w = x1 - x0, h = y1 - y0, s = (SHAPE_N - 2 * SHAPE_PAD) / Math.max(w, h, 1e-9);
  return { s, x0, y0, ox: SHAPE_PAD + (SHAPE_N - 2 * SHAPE_PAD - w * s) / 2, oy: SHAPE_PAD + (SHAPE_N - 2 * SHAPE_PAD - h * s) / 2, w, h };
}
function shapeClose(grid, r = 2) {
  const N = SHAPE_N, tmp = new Uint8Array(N * N), out = new Uint8Array(N * N);
  const pass = (src, dst, fillWhenOut, op) => {   // квадратный элемент (2r+1)², отдельно по строкам и столбцам
    const t = new Uint8Array(N * N);
    for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
      let v = op === "max" ? 0 : 1;
      for (let d = -r; d <= r; d++) { const k = i + d, b = k < 0 || k >= N ? fillWhenOut : src[j * N + k]; if (op === "max" ? b : !b) { v = op === "max" ? 1 : 0; break; } }
      t[j * N + i] = v;
    }
    for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
      let v = op === "max" ? 0 : 1;
      for (let d = -r; d <= r; d++) { const k = j + d, b = k < 0 || k >= N ? fillWhenOut : t[k * N + i]; if (op === "max" ? b : !b) { v = op === "max" ? 1 : 0; break; } }
      dst[j * N + i] = v;
    }
  };
  pass(grid, tmp, 0, "max"); pass(tmp, out, 1, "min");
  return out;
}
function shapeIoU(a, b) {
  let i = 0, u = 0;
  for (let k = 0; k < a.length; k++) { const p = a[k], q = b[k]; if (p && q) i++; if (p || q) u++; }
  return u ? i / u : 0;
}
// поворот на a градусов вокруг центра рамки, зеркало по x
function shapeXform(polys, deg, mirror) {
  const c = Math.cos(deg * Math.PI / 180), s = Math.sin(deg * Math.PI / 180);
  return polys.map(p => p.map(([x, y]) => { if (mirror) x = 100 - x; x -= 50; y -= 50; return [50 + x * c - y * s, 50 + x * s + y * c]; }));
}
// растры библиотеки по снапам считаются один раз
let shapeLibCache = null;
function shapeLibrary() {
  if (shapeLibCache) return shapeLibCache;
  shapeLibCache = SHAPE_LIB.map(sh => {
    const snaps = [];
    for (const m of [0, 1]) for (const a of SHAPE_SNAPS) {
      const polys = shapeXform(sh.polys, a, m), map = shapeMapOf(polys);
      snaps.push({ a, m, polys, map, grid: shapeFill(polys, map), marks: shapeXform(sh.marks || [], a, m) });
    }
    return { id: sh.id, line: sh.line, snaps };
  });
  return shapeLibCache;
}
// Оценки по всем фигурам, по убыванию: { id, score, snap }
function shapeScores(grid) {
  const out = shapeLibrary().map(sh => {
    let best = -1, snap = null;
    for (const s of sh.snaps) { const v = shapeIoU(grid, s.grid); if (v > best) { best = v; snap = s; } }
    return { id: sh.id, score: best, snap };
  });
  return out.sort((p, q) => q.score - p.score);
}
// Решение: фигура или null. thr/margin — параметры для настройки в наборе.
function shapeDecide(grid, thr = SHAPE_THR, margin = SHAPE_MARGIN) {
  const sc = shapeScores(grid), a = sc[0], b = sc[1];
  return { sc, hit: a.score >= thr && a.score - b.score >= margin ? a : null };
}

// ─── силуэт кусков ───
// Многоугольники тела в «столе без наклона»: u = x экрана, v = y экрана / TILT.
// prX/prY стенда (перспектива по x и сжатие по y наклоном стола) снимаются обратно: фигура сравнивается «сверху».
function shapeFlat(q, sx, sy) {
  const yT = cvHor + (q.y / sy - cvHor) / TILT, k = 1 + ((yT - cvHor) / cvH) * PERSP;
  return [cvW * 0.5 + (q.x / sx - cvW * 0.5) / k, yT];
}
function shapeBodyPolys(faces, screen, sx = 1, sy = 1) {
  const piece = dishPieces(faces), shift = pieceShiftLive(faces), by = new Map(), all = [];
  faces.forEach((f, i) => {
    if (f.kind !== "dough") return;
    const o = shift && shift.get(f) || { x: 0, y: 0 };
    const poly = f.points.map(p => shapeFlat(screen({ x: p.x + o.x, y: p.y + o.y }), sx, sy));
    let list = by.get(piece[i]); if (!list) by.set(piece[i], list = []);
    list.push(poly); all.push(poly);
  });
  if (!all.length) return [];
  // Величина куска — место, которое он занимает на столе (клетки растра), а не сумма площадей граней: в конверте
  // слои лежат друг на друге, и кусок в четыре слоя «весил» вдвое больше такого же куска в два слоя (замер приёмки
  // 01.12 на живом конверте: шесть равных кусков сетки — сумма граней от 3,2 до 4,0 их места на столе).
  const map = shapeMapOf(all), size = new Map(); let big = 0;
  for (const [k, list] of by) { const g = shapeFill(list, map); let n = 0; for (let c = 0; c < g.length; c++) n += g[c]; size.set(k, n); if (n > big) big = n; }
  const polys = [];
  for (const [k, list] of by) if (size.get(k) >= SHAPE_BODY_REL * big) for (const q of list) polys.push(q);
  return polys;
}
function shapeSilhouette(faces, screen, sx = 1, sy = 1) {
  const polys = shapeBodyPolys(faces, screen, sx, sy); if (!polys.length) return null;
  const map = shapeMapOf(polys);
  return { grid: shapeClose(shapeFill(polys, map)), map };
}

// ─── состояние кадра ───
const shapeSt = { dish: null, eve: null, seen: new Set(), shown: false, sig: null, since: 0, checked: false, fig: null, dbg: "", last: 0 };
// ?shape=1 — два лучших балла каждой проверки в консоль. ?shape=<имя фигуры> (leaf, boat, house…) — то же и ещё: на первом
// же удержании разведённых кусков показывается эта фигура, каким бы ни был счёт (посмотреть облик; правило «не дважды
// за вечер» при этом не действует, «одна на роти» действует).
const SHAPE_Q = typeof location !== "undefined" && (/[?&]shape=([a-z0-9]+)(&|$)/.exec(location.search || "") || [])[1] || "";
const SHAPE_DEBUG = !!SHAPE_Q, SHAPE_FORCE = SHAPE_LIB.some(sh => sh.id === SHAPE_Q) ? SHAPE_Q : "";
function shapeDbgText() { return shapeSt.dbg ? " · фигура: " + shapeSt.dbg : ""; }
// Опорные точки — две точки самого материала: вершина первой грани теста и самая далёкая от неё. Поворот, который
// блюдо запоминает на отпускании (rotateDish), сохраняет порядок граней и вершин, поэтому на экране эти точки не
// прыгают (прежние (0,0) и (1,0) в координатах блюда после фиксации поворота оказывались в другом месте). Сдвиг кусков
// в них не входит: разведение идёт пятым числом.
function shapeRefs(faces) {
  const c = shapeRefs.c; if (c && c.faces === faces) return c;
  let a = null, b = null, far = -1;
  for (const f of faces) {
    if (f.kind !== "dough") continue;
    const p = f.points[0]; if (!a) { a = b = p; continue; }
    const d = (p.x - a.x) * (p.x - a.x) + (p.y - a.y) * (p.y - a.y); if (d > far) { far = d; b = p; }
  }
  return shapeRefs.c = { faces, a: a || { x: 0, y: 0 }, b: b || { x: 1, y: 0 } };
}
function shapeSigOf(screen, faces) { const r = shapeRefs(faces), a = screen(r.a), b = screen(r.b); return [a.x, a.y, b.x, b.y, dishSpread, faces.length]; }
function shapeMoved(s, t) {
  for (let i = 0; i < 4; i++) if (Math.abs(s[i] - t[i]) > 2) return true;
  return Math.abs(s[4] - t[4]) > 0.08 || s[5] !== t[5];
}
// Показанная фигура: ушли ли куски с того места, где она появилась (разведение не в счёт: куски съезжаются под ней)
function shapeAway(s, t) {
  const tol = Math.max(6, SHAPE_AWAY * Math.hypot(s[2] - s[0], s[3] - s[1]));
  for (let i = 0; i < 4; i++) if (Math.abs(s[i] - t[i]) > tol) return true;
  return s[5] !== t[5];                                  // новый рез (или отмена): граней стало другое число
}
function shapeQuiet() {
  if (typeof somSaysRaw === "function" && somSaysRaw()) return false;
  if (typeof somKnocks === "function" && somKnocks()) return false;
  return !dishGesture && !dishFlight && !dishMove;
}
// Одна проверка: считает, пишет в консоль при ?shape=1 и, если совпало и всё разрешено, запускает фигуру.
function shapeCheck(faces, screen, now, sx, sy, sig) {
  const sil = shapeSilhouette(faces, screen, sx, sy); if (!sil) return null;
  const r = shapeDecide(sil.grid), b = r.sc[1]; let a = r.sc[0];
  shapeSt.dbg = `${a.id} ${a.score.toFixed(2)} / ${b.id} ${b.score.toFixed(2)}`;
  if (SHAPE_DEBUG) console.log(`[shape] ${shapeSt.dbg}` + (r.hit ? " → СОВПАЛО" : "") + (r.hit && shapeSt.seen.has(a.id) ? " (уже была сегодня)" : "") + (SHAPE_FORCE ? ` · показываю ${SHAPE_FORCE} (отладка)` : ""));
  if (SHAPE_FORCE) { if (shapeSt.shown) return null; a = r.sc.find(x => x.id === SHAPE_FORCE); }
  else if (!r.hit || shapeSt.shown || shapeSt.seen.has(a.id)) return null;
  shapeSt.shown = true; shapeSt.seen.add(a.id);
  const line = shapeLibrary().find(s => s.id === a.id).line;
  shapeSt.fig = { id: a.id, snap: a.snap, map: sil.map, t0: now, sx, sy, sig, out: null, line, faces };
  dishNote(line); dish.noteUntil = now + SHAPE_NOTE_MS;
  return a.id;
}
function shapeReset() { shapeSt.sig = null; shapeSt.checked = false; shapeSt.fig = null; }
// Вызывается из drawDish каждый кадр на столе в режиме нарезки.
function shapeFrame(g, screen, faces, sx, sy) {
  const now = performance.now(), S = shapeSt;
  if (S.dish !== dish) { S.dish = dish; S.shown = false; shapeReset(); S.dbg = ""; }
  if (typeof EVE !== "undefined" && S.eve !== EVE) { S.eve = EVE; S.seen = new Set(); }
  if (S.fig && now - S.last > SHAPE_GAP_MS) S.fig = null;   // роти брали в руку (кадры на столе не шли): контур не возвращается
  S.last = now;
  const sig = shapeSigOf(screen, faces);
  if (S.fig) {                                             // показанная фигура доигрывает своё (см. SHAPE_AWAY)
    const F = S.fig;
    if (F.out === null && shapeAway(F.sig, sig)) {
      F.out = now;
      // ушли, пока контур только проявлялся, — его никто не видел: попытка на это роти не потрачена
      if (now - F.t0 < SHAPE_FADE_IN) { S.shown = false; S.seen.delete(F.id); if (dish.noteUntil) dish.noteUntil = now; }
    }
    // Приёмка 01.12 (вторая): поворот запоминается на отпускании пальцев (rotateDish, порог 1°, то есть почти всегда)
    // и пишет в строку «Повёрнуто на N°» — реплика героя пропадала в ту же секунду, как игрок отпускал куски.
    // Поворот узнаём по новому набору граней того же числа (рез меняет число граней, и тогда контур гаснет сам).
    if (F.out === null && faces !== F.faces && faces.length === F.faces.length && dish.message !== F.line && now < F.t0 + SHAPE_NOTE_MS) {
      dishNote(F.line); dish.noteUntil = F.t0 + SHAPE_NOTE_MS;
    }
    F.faces = faces;
    shapeDraw(g, sx, sy, now);
  }
  if (dishSpread < SHAPE_SPREAD_MIN) { S.sig = null; S.checked = false; return; }
  if (!S.sig || shapeMoved(S.sig, sig)) { S.sig = sig; S.since = now; S.checked = false; }
  if (!S.checked && !S.fig && now - S.since >= SHAPE_STILL_MS && shapeQuiet()) { S.checked = true; shapeCheck(faces, screen, now, sx, sy, sig); }
}
// Контур фигуры (приёмка 01.12). В облике мелков (crayonOn) — линия воскового мелка цвета сгущёнки (#fbf4e2, постоянный
// цвет из STYLE.md) с краем цвета корочки, сдвинутым на пиксель («сбитая приводка допустима»): её видно и на золотом
// роти, и на бумаге лотка, и на доске; толщина ≈ 3 px экрана, край дрожит на ±1 px и не «кипит» (дрожь задана именем
// фигуры). Зубец бумаги ложится поверх всего кадра (crayonOver) — и на эту линию. Прежняя линия (1 px экрана, бледно-
// оранжевая) на телефоне терялась на роти и читалась рамкой выделения. В прежнем облике (?look=old) и в Node линия прежняя.
// Контур поднят на высоту роти над столом (tableLiftCanvas), как линия ножа: раньше он лежал на 5–6 px экрана ниже кусков.
function shapeDraw(g, sx, sy, now) {
  const F = shapeSt.fig, t = now - F.t0, total = SHAPE_FADE_IN + SHAPE_HOLD + SHAPE_FADE_OUT;
  let alpha = t < SHAPE_FADE_IN ? t / SHAPE_FADE_IN : t < SHAPE_FADE_IN + SHAPE_HOLD ? 1 : 1 - (t - SHAPE_FADE_IN - SHAPE_HOLD) / SHAPE_FADE_OUT;
  if (F.out !== null) alpha *= 1 - (now - F.out) / SHAPE_FADE_FAST;
  if (t >= total || alpha <= 0) { shapeSt.fig = null; return; }
  const M = F.map, sn = F.snap, k = sn.map;
  const crayon = typeof crayonOn !== "undefined" && crayonOn;
  const up = typeof tableLiftCanvas === "function" ? tableLiftCanvas() * sy : 0;
  const px = (typeof devicePixelRatio === "number" ? Math.min(2, devicePixelRatio || 1) : 1) * sx;   // 1 px экрана в единицах холста
  const jit = crayon ? 0.3 : 0.7;                                                                    // дрожь, клеток сетки силуэта
  let seed0 = 0; for (const ch of F.id) seed0 = (seed0 * 31 + ch.charCodeAt(0)) >>> 0;
  let seed = seed0;
  const rnd = () => { seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0; return seed / 4294967296 - 0.5; };
  // точка фигуры → клетка сетки → u,v силуэта → холст (shapeFlat наоборот: наклон и перспектива стенда)
  const pt = (x, y) => {
    const gx = k.ox + (x - k.x0) * k.s + rnd() * jit, gy = k.oy + (y - k.y0) * k.s + rnd() * jit;
    const u = M.x0 + (gx - M.ox) / M.s, v = M.y0 + (gy - M.oy) / M.s;
    const yc = cvHor + (v - cvHor) * TILT, kk = 1 + ((v - cvHor) / cvH) * PERSP, xc = cvW * 0.5 + (u - cvW * 0.5) * kk;
    return [xc * sx, yc * sy - up];
  };
  const stroke = (poly, closed) => {                       // closed — контур (возврат в первую вершину), иначе пометка
    const n = poly.length, last = closed ? n : n - 1; let first = true;
    g.beginPath();
    for (let i = 0; i <= last; i++) {
      const a = poly[i % n], b = poly[(i + 1) % n], end = i === last;
      const steps = end ? 1 : Math.max(1, Math.round(Math.hypot(b[0] - a[0], b[1] - a[1]) * k.s / 3));
      for (let st = 0; st < steps; st++) {
        const f = end ? 0 : st / steps, q = pt(a[0] + (b[0] - a[0]) * f, a[1] + (b[1] - a[1]) * f);
        if (first) { g.moveTo(q[0], q[1]); first = false; } else g.lineTo(q[0], q[1]);
      }
    }
    g.stroke();
  };
  const A = v => (alpha * v).toFixed(3), thin = Math.max(1.2, 2 * sx);
  const passes = crayon
    ? [{ c: `rgba(126,60,16,${A(0.5)})`, w: 4.4 * px, d: 0.9 * px, same: true }, { c: `rgba(251,244,226,${A(0.96)})`, w: 3 * px, d: 0, same: true }]
    : [{ c: `rgba(244,190,110,${A(0.9)})`, w: thin, d: 0 }, { c: `rgba(255,226,170,${A(0.55)})`, w: thin, d: 0 }];
  g.save(); g.lineCap = "round"; g.lineJoin = "round";
  for (const P of passes) {
    if (P.same) seed = seed0;                               // край и мелок идут по одной и той же дрожащей линии
    g.strokeStyle = P.c; g.lineWidth = P.w;
    g.save(); g.translate(P.d, P.d);
    for (const poly of sn.polys) stroke(poly, true);
    for (const m of sn.marks) stroke(m, false);
    g.restore();
  }
  g.restore();
}
