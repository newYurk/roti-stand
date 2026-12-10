"use strict";
/* Подсказки без слов для жарки, переворота и нарезки (#118; решение владелицы 19.09: основная игра без слов).
   Грузится последним; рамка вечера зовёт отсюда под typeof: cueDraw (кадр, рядом с кольцом «тронь здесь»),
   cueWordless и cueQuiet (служебная строка). Только в облике мелками (crayonOn): в прежнем облике (?look=old),
   в режиме стенда (eveDev) и в проверках Node (этот файл там не грузится) всё как было.
   Манера — та же, что у кольца (evening.js, eveRingAt): рисунок мелом, появляется после CUE_MS простоя,
   уходит при первом касании, не мигает (проступает за CUE_IN_S и дальше стоит), ни слов, ни цифр, ни полосок.
   Что рисуется:
   — роти жарится (конверт сложен, лежит на таве): над ним три струйки пара;
   — низ готов, верх ещё нет: ближний правый угол сам приподнимается и показывает румяную изнанку (тот же
     cornerLift, что от касания края, — только картинка), от угла — пунктирная стрелка «мах от края»;
   — обе стороны хотя бы «бледные» (сборка 123; было — только «хруст»): кольцо на середине роти и пунктирная
     стрелка на стол — «можно снимать» (Сом кивнёт); приговор «хруст» (тот же fryVerdict, что у строки и у Сом) —
     вдобавок лучики хруста по бокам роти, как в её облаке: дождался лучиков — будет сердце;
   — роти на доске, не нарезан: намеченные пунктиром резы от края до края (один вдоль, два поперёк; сделанный
     рез свою линию снимает) и, пока нет ни одного реза, нож справа от доски у конца линии «вдоль»;
   — роти нарезан и лежит на лотке: кольцо на его середине (там его берут) и пунктирная дуга вверх — к тёте Сом,
     если она ждёт роти, к псу, если ждёт он (сборка 118), иначе к стойке. Конец дуги — там, где окажется САМ роти: в руке он идёт впереди пальца
     (stand.js: serveAim) и висит над прицелом на CARRY_ABOVE_CSS, так что палец остаётся ниже конца дуги.
   Все места считаются от самого роти (dish.hull, dishPose) и от мест вечера (eveGeo): тава, стол и доска
   переедут — подсказки переедут вместе с ними. Чисел механики здесь нет. */

const CUE_MS = 2500;              // простой до подсказки, мс: как у кольца (EVE_RING_MS)
// Сборка 118 (свежий глаз 02.12: «когда снимать — непонятно», «на доске пусто»): «готово — снимай» и намеченные резы
// проступают почти сразу — палец отпущен на CUE_FAST_MS, а не после простоя CUE_MS: это ответ на «что дальше», а не напоминание.
const CUE_FAST_MS = 450;
const CUE_FLICK_S = 0.22, CUE_FLICK_EVERY = 1.6;   // сборка 121: стрелка переворота выстреливает за 0,22 с, раз в 1,6 с
const CUE_IN_S = 0.6;             // подсказка проступает за столько секунд; уходит сразу
const CUE_CHALK = "#fff6dc", CUE_SHADE = "#4a2c1a";   // мел и его тёмный край: штрих читается и на стали, и на светлом столе утра, и на тесте
// Слова служебной строки, которые в облике мелками заменены рисунком (начало строки). В режиме стенда они остаются.
const CUE_BLADE = "#eef1ea";      // клинок ножа — светлая сталь: виден на столе любого часа и на доске
const CUE_QUIET = ["режь от края до края", "ещё рез", "теперь поперёк", "ещё один рез", "поджарилось", "нарезано"];

let cueAt = 0, cueFingers = 0, cueMouse = false;   // последнее касание экрана, пальцев на экране, кнопка мыши
let cueSeen = {};                                  // когда проступила каждая подсказка (для плавного появления)
let cueFry = { at:-1e9, v:null };                  // приговор жарки считается раз в четверть секунды, не каждый кадр
let cueShown = null;                               // что нарисовано в последнем кадре — для проверок (cueSpots)
let cueKnifeImg = null;

function cueIdleMs(){ return performance.now() - Math.max(cueAt, eveIdleAt); }   // сборка 123: milk.js прячет свою подсказку, когда зовёт стрелка
function cueLook(){ return typeof crayonOn !== "undefined" && crayonOn; }
function cueWordless(){ return cueLook() && !eveDev; }
function cueQuiet(line){ return cueWordless() && typeof line === "string" && CUE_QUIET.some(w => line.startsWith(w)); }

// Чего сейчас ждёт роти. null — подсказок нет: игрок занят, идёт перелёт, открыта тетрадь, крышка на таве.
function cueWants(){
  if(!cueLook() || eveDev || !EVE.lamp || EVE.over || EVE.lid || !EVE.ball || eveDrag) return null;
  if(typeof notebookOpen === "function" && notebookOpen()) return null;
  if(typeof postcardOpen === "function" && postcardOpen()) return null;
  const sheet = eveEl("radioSheet"); if(sheet && !sheet.hidden) return null;
  if(!dish || !dish.hull || dish.hull.length < 3 || dishGesture || dishFlight || dishMove || dishTwist || dishBack) return null;
  const now = performance.now(), idle = now - Math.max(cueAt, eveIdleAt);
  if(cueFingers > 0 || cueMouse || idle < CUE_FAST_MS) return null;
  if(dish.mode === "cut"){
    if(!dish.cutBounds) return null;
    if(!cutEnough()) return { cut:true };                            // сборка 118: резы — сразу, как роти лёг на доску
    // сборка 123 (свежий глаз 3: «после нарезки сразу две подсказки»): пока зовёт сгущёнка (milk.js), стрелка к Сом ждёт
    // обычный простой CUE_MS — и сгущёнка тогда прячется; сгущёнку уже лили (или её подсказки нет) — стрелка сразу.
    const milkFirst = typeof milkPoured === "function" && !milkPoured() && typeof milkHintOn === "function";
    return idle >= (milkFirst ? CUE_MS : CUE_FAST_MS) && dish.tray && dish.cutCenter ? { serve:true } : null;      // нарезан и съехал на лоток: неси
  }
  if(dish.mode !== "fold" || phase !== "PAN" || !dish.thermal || !envelopeDone()) return null;
  if(now - cueFry.at > 250 || cueFry.faces !== dish.faces){
    const b = dishSideMean("cook", "contactWeights"), t = dishSideMean("cook", "topWeights"), v = fryVerdict(b, t, +dishCrisp.toFixed(1));
    // Сборка 123 (свежий глаз 3: «всё получило одинаковое сердечко — улучшать нечего»): «можно снимать» — уже когда
    // обе стороны хотя бы «бледные» (съедобно: Сом кивнёт), а хруст, который она любит, виден отдельно — лучики
    // хруста вокруг роти на таве, те же, что в её облаке. Снял по кольцу без лучиков — мягкое, дождался лучиков — хрустящее; сердце — если это то, что она заказала (сборка 124).
    // Сборка 125 (свежий глаз 4: «как сделать хрустящее — не показано; снял по кольцу — промах»): роти для Сом, и она
    // заказала хрустящее (guest.js guestOrder) — кольцо «можно снимать» ждёт лучиков; до них зовёт уголок переворота:
    // хруст — это обе стороны румяные. Мягкий заказ, пёс и тележка без Сом — кольцо по-прежнему с «бледного».
    const forSom = typeof guestOrder === "function" && typeof GST !== "undefined" && GST.here && GST.answers.length < 2;
    const lo = Math.min(fryStep(b), fryStep(t)), crunch = v === "crunch", take = crunch || (lo >= 1 && !(forSom && guestOrder() === "crunch"));
    cueFry = { at:now, faces:dish.faces, v:{ steam:true, take, crunch, flip:!take && fryStep(b) >= 2 && fryStep(t) < 2 } };
  }
  if(cueFry.v.take) return cueFry.v;                                 // сборка 118: «готово» — сразу, уголок уже не зовёт
  return idle >= CUE_MS ? cueFry.v : null;
}
function cueFade(key, on, now){
  if(!on){ delete cueSeen[key]; return 0; }
  if(!(key in cueSeen)) cueSeen[key] = now;
  const k = Math.min(1, (now - cueSeen[key])/1000/CUE_IN_S);
  return k*k*(3 - 2*k);
}
// Точка блюда → пиксели холста, как screen в drawDish; на столе верх кусков нарисован выше плоскости стола.
function cueScreen(){
  const pose = dishPose(), up = dish.mode === "cut" ? tableLiftCanvas() : 0;
  return p => { const x = pose.x + p.x*pose.scale, y = pose.y + p.y*pose.scale; return { x:prX(x, y), y:prY(x, y) - up }; };
}
function cueBox(pts){
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
  for(const p of pts){ x0 = Math.min(x0, p.x); y0 = Math.min(y0, p.y); x1 = Math.max(x1, p.x); y1 = Math.max(y1, p.y); }
  return { x0, y0, x1, y1, x:(x0 + x1)/2, y:(y0 + y1)/2 };
}

// ─────────────────────────── мел
// Штрих мелом: под кремовой линией — тёмная шире и прозрачнее (контур темнее заливки, STYLE.md).
function cueStroke(g, path, lw, alpha, dash){
  g.setLineDash(dash || []);
  g.globalAlpha = alpha*0.42; g.strokeStyle = CUE_SHADE; g.lineWidth = lw*2.1; g.beginPath(); path(); g.stroke();
  g.globalAlpha = alpha; g.strokeStyle = CUE_CHALK; g.lineWidth = lw; g.beginPath(); path(); g.stroke();
  g.setLineDash([]);
}
// Пунктирная стрелка по ломаной (пиксели холста): куда вести палец.
function cueArrow(g, sx, sy, pts, u, alpha){
  const lw = Math.max(1.5, 2.6*u*sx), n = pts.length, a = pts[n - 2], b = pts[n - 1];
  const ang = Math.atan2((b.y - a.y)*sy, (b.x - a.x)*sx), h = 10*u*sx;
  cueStroke(g, () => { pts.forEach((p, i) => i ? g.lineTo(p.x*sx, p.y*sy) : g.moveTo(p.x*sx, p.y*sy)); }, lw, alpha, [6*u*sx, 7*u*sx]);
  cueStroke(g, () => {
    g.moveTo(b.x*sx - Math.cos(ang - 0.5)*h, b.y*sy - Math.sin(ang - 0.5)*h); g.lineTo(b.x*sx, b.y*sy);
    g.lineTo(b.x*sx - Math.cos(ang + 0.5)*h, b.y*sy - Math.sin(ang + 0.5)*h);
  }, lw, alpha);
}
// Кольцо «возьми здесь» — той же рукой, что кольцо у миски (eveRingDraw): неровный овал, без пунктира.
function cueRing(g, sx, sy, R, u, alpha){
  const n = 40;
  cueStroke(g, () => {
    for(let i=0;i<=n;i++){
      const a = i/n*Math.PI*2, w = 1 + 0.035*Math.sin(a*5 + 1.3), x = (R.x + Math.cos(a)*R.rx*w)*sx, y = (R.y + Math.sin(a)*R.ry*w)*sy;
      i ? g.lineTo(x, y) : g.moveTo(x, y);
    }
  }, Math.max(1.5, 2.6*u*sx), alpha);
}

// ─────────────────────────── жарка: пар
// Три струйки над дальним краем роти, на тёмной стали. Волна идёт вверх медленно (один гребень — около 6 с);
// струйки не появляются и не гаснут по очереди — стоят, пока роти жарится и руки свободны.
function cueSteam(g, sx, sy, B, u, alpha){
  const t = performance.now()/1000, w = B.x1 - B.x0, lw = Math.max(1.5, 2.6*u*sx);
  g.save(); g.lineCap = "round"; g.lineJoin = "round"; g.strokeStyle = CUE_CHALK; g.setLineDash([]);
  for(let i=0;i<3;i++){
    const x0 = B.x0 + w*(0.25 + 0.25*i), h = (i === 1 ? 46 : 34)*u, amp = (i === 1 ? 5.5 : 4.5)*u, n = 18;
    // три прохода мелом разной длины: струйка плотнее в середине и сходит на нет к концам
    for(const [f0, f1, al] of [[0, 1, 0.24], [0.14, 0.86, 0.26], [0.3, 0.7, 0.26]]){
      g.lineWidth = lw; g.globalAlpha = alpha*al; g.beginPath();
      for(let k=0;k<=n;k++){
        const f = f0 + (f1 - f0)*k/n, y = B.y0 - 7*u - f*h, x = x0 + amp*Math.sin(f*Math.PI*2.3 - t*1.05 + i*2.1)*(0.3 + 0.7*f);
        k ? g.lineTo(x*sx, y*sy) : g.moveTo(x*sx, y*sy);
      }
      g.stroke();
    }
  }
  g.restore();
}

// ─────────────────────────── переворот: угол сам показывает изнанку
// Тот же cornerLift, что ставит касание края (stand.js): только картинка — тепло, контакт и материал не меняются.
// Подсказка держит угол поднятым, пока видна; ушла (касание, переворот, сняли) — угол ложится сам.
function cueCorner(on){
  if(on){
    if(cornerLift) return;
    let V = null, best = -Infinity;
    for(const p of dish.hull){ const s = p.x + p.y; if(s > best){ best = s; V = p; } }   // ближний правый угол: под большим пальцем
    const c = dishCentroid(), R = Math.hypot(c.x - V.x, c.y - V.y);
    if(R > 1e-6) cornerLift = { a:{ x:V.x, y:V.y }, n:{ x:(c.x - V.x)/R, y:(c.y - V.y)/R }, R, t0:performance.now(), up:null, cue:true };
  } else if(cornerLift && cornerLift.cue && cornerLift.up === null) cornerLift.up = performance.now();
}

// ─────────────────────────── нарезка: линии и нож
// Рамка роти на доске: оси конверта (dish.env едет с тестом — после поворота роти линии остаются вдоль его сторон),
// A — та, что на экране смотрит вправо, B — к игроку.
function cueCutFrame(){
  const E = dish.env; let A = { x:1, y:0 }, B = { x:0, y:1 };
  if(E && E.u && E.v){
    const [h, d] = Math.abs(E.u.x) >= Math.abs(E.v.x) ? [E.u, E.v] : [E.v, E.u];
    A = h.x < 0 ? { x:-h.x, y:-h.y } : { x:h.x, y:h.y }; B = d.y < 0 ? { x:-d.x, y:-d.y } : { x:d.x, y:d.y };
  }
  let a0 = Infinity, a1 = -Infinity, b0 = Infinity, b1 = -Infinity;
  for(const p of dish.hull){ const a = p.x*A.x + p.y*A.y, b = p.x*B.x + p.y*B.y; a0 = Math.min(a0, a); a1 = Math.max(a1, a); b0 = Math.min(b0, b); b1 = Math.max(b1, b); }
  return { A, B, a0, a1, b0, b1, P:(a, b) => ({ x:A.x*a + B.x*b, y:A.y*a + B.y*b }) };
}
// Какие резы ещё намечены: один вдоль (через середину) и два поперёк (по третям) — три реза двух направлений,
// ровно столько просит cutEnough. Сделанный рез снимает ближайшую к нему линию своего направления.
function cueCutLines(F){
  const w = F.a1 - F.a0, h = F.b1 - F.b0, am = (F.a0 + F.a1)/2, bm = (F.b0 + F.b1)/2, ov = 0.09*Math.max(w, h);
  const L = [
    { along:true,  at:bm,       a:F.P(F.a0 - ov, bm), b:F.P(F.a1 + ov, bm), tol:h/3 },
    { along:false, at:am + w/6, a:F.P(am + w/6, F.b0 - ov), b:F.P(am + w/6, F.b1 + ov), tol:w/4 },
    { along:false, at:am - w/6, a:F.P(am - w/6, F.b0 - ov), b:F.P(am - w/6, F.b1 + ov), tol:w/4 },
  ];
  for(const c of dish.cuts){
    const dx = c.b.x - c.a.x, dy = c.b.y - c.a.y, l = Math.hypot(dx, dy) || 1, mx = (c.a.x + c.b.x)/2, my = (c.a.y + c.b.y)/2;
    const ca = Math.abs((dx*F.A.x + dy*F.A.y)/l), cb = Math.abs((dx*F.B.x + dy*F.B.y)/l);
    if(Math.max(ca, cb) < CUT_FAMILY_COS) continue;                    // наискось — ни одну линию не снимает
    const along = ca >= cb, at = along ? mx*F.B.x + my*F.B.y : mx*F.A.x + my*F.A.y;
    let hit = null;
    for(const q of L) if(!q.done && q.along === along && Math.abs(q.at - at) < q.tol && (!hit || Math.abs(q.at - at) < Math.abs(hit.at - at))) hit = q;
    if(hit) hit.done = true;
  }
  return L.filter(q => !q.done);
}
// Нож мелком: клинок — светлая сталь, ручка — дерево (цвета крышки и её ручки, CRAYON_PROP). Рисуется один раз
// в свою картинку (остриё слева), дальше кладётся на стол drawImage — так он проступает целиком, вместе с контуром.
function cueKnife(u){
  const k = Math.max(1, Math.round(u*2)/2);
  if(cueKnifeImg && cueKnifeImg.k === k) return cueKnifeImg;
  const c = document.createElement("canvas"), W = 76, H = 26; c.width = Math.ceil(W*k); c.height = Math.ceil(H*k);
  const q = c.getContext("2d"), P = (x, y) => ({ x:x*k, y:y*k });
  const blade = [[2, 10], [15, 5.6], [44, 5], [44, 18.4], [19, 18.6], [8, 15]], grip = [[44, 7], [71, 7.8], [72, 16.6], [44, 17.2]];
  q.fillStyle = "rgba(40,25,20,0.30)";                                 // тень на столе — плоская, как под тавой
  for(const sh of [blade, grip]){ q.beginPath(); sh.forEach(([x, y], i) => i ? q.lineTo((x + 1.6)*k, (y + 2.6)*k) : q.moveTo((x + 1.6)*k, (y + 2.6)*k)); q.closePath(); q.fill(); }
  crayonQuad(q, blade.map(([x, y]) => P(x, y)), CUE_BLADE);            // клинок: обух сверху, лезвие сходит к острию
  crayonQuad(q, grip.map(([x, y]) => P(x, y)), CRAYON_PROP.lidKnob);   // ручка — дерево, как ручка крышки
  q.fillStyle = "rgba(58,42,36,.6)"; for(const x of [52, 63]){ q.beginPath(); q.arc(x*k, 12.2*k, 1.3*k, 0, Math.PI*2); q.fill(); }   // заклёпки
  return cueKnifeImg = { img:c, k, W, H };
}

// ─────────────────────────── кадр (evening.js зовёт рядом с кольцом; g — холст кадра, G — eveGeo())
function cueDraw(g, sx, sy, G){
  const now = performance.now(), W = cueWants(), u = G.u;
  const al = { steam:cueFade("steam", W && W.steam, now), flip:cueFade("flip", W && W.flip, now), take:cueFade("take", W && W.take, now), cut:cueFade("cut", W && W.cut, now), serve:cueFade("serve", W && W.serve, now) };
  if(dish && dish.mode === "fold") cueCorner(!!(W && W.flip));
  cueShown = null;
  if(!W || typeof g.setLineDash !== "function") return;
  const S = cueScreen(), hull = dish.hull.map(S), B = cueBox(hull), breath = 0.80 + 0.12*Math.sin(now/1000*2.2);
  const shown = cueShown = { steam:!!W.steam, flip:null, take:null, crunch:false, cut:null, serve:null };
  g.save(); g.lineCap = "round"; g.lineJoin = "round";
  if(dish.mode === "fold" && panKnock) g.translate(0, -panKnock*sy);   // стук Сом: роти подпрыгнул — рисунок вместе с ним
  if(W.steam) cueSteam(g, sx, sy, B, u, al.steam);
  if(W.flip){
    // от поднятого угла — наружу, вправо и чуть вверх: мах от края (у готового конверта он переворачивает в любую сторону)
    let V = hull[0]; for(const p of hull) if(p.x + p.y > V.x + V.y) V = p;
    const L = 58*u, pts = [];
    for(let i=0;i<=8;i++){ const f = i/8; pts.push({ x:V.x + 7*u + L*f, y:V.y - 3*u - 13*u*Math.sin(f*Math.PI/2) }); }
    // Сборка 121 (свежий глаз 02.12, п. 1): стрелка не стоит, а «выстреливает» — за CUE_FLICK_S от угла до конца,
    // потом держится и гаснет; раз в CUE_FLICK_EVERY секунд. Так читается рывок, а не медленное ведение.
    const ph = (now/1000) % CUE_FLICK_EVERY, grow = Math.min(1, ph/CUE_FLICK_S), e = 1 - (1 - grow)*(1 - grow);
    const fade = ph > CUE_FLICK_EVERY - 0.35 ? Math.max(0, (CUE_FLICK_EVERY - ph)/0.35) : 1;
    const n = Math.max(2, Math.round(1 + e*8)), part = pts.slice(0, n);
    if(e < 1){ const f = e*8 - (n - 2), a = pts[n - 2], b = pts[n - 1]; part[n - 1] = { x:a.x + (b.x - a.x)*Math.min(1, f), y:a.y + (b.y - a.y)*Math.min(1, f) }; }
    cueArrow(g, sx, sy, part, u, al.flip*fade);
    shown.flip = { from:pts[0], to:pts[pts.length - 1] };
  }
  if(W.take){
    // кольцо на середине роти и стрелка на стол: бери за середину и снимай
    const R = { x:B.x, y:B.y, rx:Math.min(24*u, (B.x1 - B.x0)*0.30), ry:Math.min(15*u, (B.y1 - B.y0)*0.34) };
    cueRing(g, sx, sy, R, u, al.take*breath);
    const from = { x:B.x, y:B.y1 + 9*u }, to = { x:G.work.x, y:G.work.y - 4*u };
    cueArrow(g, sx, sy, [from, { x:(from.x + to.x)/2, y:(from.y + to.y)/2 }, to], u, al.take*breath);
    shown.take = { at:{ x:R.x, y:R.y }, from, to, crunch:!!W.crunch };
  }
  if(W.take && W.crunch){
    // сборка 123: хруст дошёл — лучики хруста по бокам роти мигают, как у роти в облаке Сом (clarity.js, clarityRoti)
    const a = al.take*(0.55 + 0.45*Math.abs(Math.sin(now/1000*3))), hw = (B.x1 - B.x0)/2, hh = (B.y1 - B.y0)/2, lw = Math.max(1.5, 2.4*u*sx);
    for(const sgn of [-1, 1]) for(const ang of [-0.55, 0, 0.55]){
      const c = Math.cos(ang), si = Math.sin(ang), x0 = B.x + sgn*(hw + 5*u)*c, y0 = B.y + (hh*0.7 + 3*u)*si, x1 = B.x + sgn*(hw + 15*u)*c, y1 = B.y + (hh*0.7 + 11*u)*si;
      cueStroke(g, () => { g.moveTo(x0*sx, y0*sy); g.lineTo(x1*sx, y1*sy); }, lw, a, null);
    }
    shown.crunch = true;
  }
  if(W.cut){
    const F = cueCutFrame(), L = cueCutLines(F), lw = Math.max(1.5, 2.2*u*sx);
    for(const q of L){
      const a = S(q.a), b = S(q.b);
      cueStroke(g, () => { g.moveTo(a.x*sx, a.y*sy); g.lineTo(b.x*sx, b.y*sy); }, lw, al.cut*breath, [6*u*sx, 8*u*sx]);
    }
    shown.cut = { lines:L.map(q => ({ a:S(q.a), b:S(q.b), along:q.along })), knife:null };
    if(L.length && L[0].along && !dish.cuts.length){
      // нож — пока не сделан первый рез: лежит справа от доски, у конца линии «вдоль», остриём к роти
      const q = L[0], tip = S(q.b), back = S(q.a), ang = Math.atan2((tip.y - back.y)*sy, (tip.x - back.x)*sx);
      const K = cueKnife(u*sx), s = u*sx/K.k;
      g.save(); g.globalAlpha = al.cut; g.translate(tip.x*sx, tip.y*sy); g.rotate(ang);
      g.drawImage(K.img, 2*u*sx, -K.H/2*u*sx, K.img.width*s, K.img.height*s);
      g.restore();
      shown.cut.knife = { x:tip.x + Math.cos(ang)*40*u, y:tip.y + Math.sin(ang)*40*u };
    }
  }
  if(W.serve){
    const P = cueServePath(G, S(dish.cutCenter), B, u);
    cueRing(g, sx, sy, P.ring, u, al.serve*breath);
    cueArrow(g, sx, sy, P.pts, u, al.serve*breath);
    shown.serve = { at:{ x:P.ring.x, y:P.ring.y }, from:P.pts[0], to:P.pts[P.pts.length - 1], som:P.som, aim:P.aim };
  }
  g.restore();
}

// ─────────────────────────── подача: дуга от середины нарезанного роти вверх
// Куда роти долетает: к тёте Сом, если она за стойкой и ждёт роти (те же условия, что у guestTakes), — ей в руки:
// низ её рамки, но на 14 px выше нижней границы зоны «ей» (guestSlot().zone.y1), чтобы роти, донесённый чуть
// ниже конца стрелки, всё равно попал к ней; тогда сам роти встаёт у её груди, а не на лице. #119: она берёт любое роти,
// сырое тоже, — дуга к таве «дожарить» (сборка 114) снята. Иначе — середина высоты стойки, по горизонтали на полпути от роти к середине стойки.
// Это точка ПРИЦЕЛА (по ней stand.js решает, кому роти отдан); сам роти нарисован выше прицела на CARRY_ABOVE_CSS —
// туда и ведёт стрелка: игрок ведёт картинку роти к концу дуги, палец при этом идёт ниже (serveAim, SERVE_LEAD).
function cueServePath(G, c, B, u){
  const som = typeof GST !== "undefined" && GST.here && !GST.gone && typeof gAnswer !== "undefined" && gAnswer <= 0
    && GST.answers.length < 2 && typeof guestSlot === "function";
  let aim;
  if(som){ const Sl = guestSlot(G); aim = { x:Sl.x0 + Sl.w/2, y:Math.max(Sl.y0 + Sl.h*0.6, Math.min(Sl.y0 + Sl.h*0.9, Sl.zone.y1 - 14*u)) }; }
  else if(typeof nightDogWaiting === "function" && nightDogWaiting() && typeof nightDogBox === "function"){
    const D = nightDogBox(G); aim = { x:(D.x0 + D.x1)/2, y:(D.y0 + D.y1)/2 };      // сборка 118: третье роти — псу, он ждёт
  }
  else { const C = G.counter; aim = { x:(c.x + (C.x0 + C.x1)/2)/2, y:(C.y0 + C.y1)/2 }; }
  const lift = (typeof CARRY_ABOVE_CSS !== "undefined" ? CARRY_ABOVE_CSS : 40)*u;
  const tip = { x:aim.x, y:Math.max(6*u, aim.y - lift) };
  const ring = { x:c.x, y:c.y, rx:Math.min(22*u, (B.x1 - B.x0)*0.22), ry:Math.min(14*u, (B.y1 - B.y0)*0.24) };
  // дуга: выходит из-над кольца вверх и выгибается наружу (от середины кадра), к концу — прямо на цель
  const down = tip.y > c.y;                                         // к псу дуга идёт вниз — выходит из-под кольца
  const from = { x:c.x, y:down ? c.y + ring.ry + 9*u : c.y - ring.ry - 9*u }, side = c.x >= G.W/2 ? 1 : -1;
  const ctl = { x:(side > 0 ? Math.max(from.x, tip.x) : Math.min(from.x, tip.x)) + side*40*u, y:(from.y + tip.y)/2 - 0.15*(from.y - tip.y) };
  const pts = [];
  for(let i=0;i<=14;i++){
    const f = i/14, a = (1 - f)*(1 - f), b = 2*f*(1 - f), d = f*f;
    pts.push({ x:a*from.x + b*ctl.x + d*tip.x, y:a*from.y + b*ctl.y + d*tip.y });
  }
  return { ring, pts, som, aim };
}

// Что видно сейчас и где, в CSS px окна — для проверок касаниями.
function cueSpots(){
  const r = cv.getBoundingClientRect(), k = r.width/cv.width, ky = r.height/cv.height, c = p => p ? { x:+(r.left + p.x*k).toFixed(1), y:+(r.top + p.y*ky).toFixed(1) } : null;
  const s = cueShown, W = cueWants();
  return { on:!!W, idle:Math.round(performance.now() - Math.max(cueAt, eveIdleAt)), fingers:cueFingers,
    steam:!!(s && s.steam), corner:!!(cornerLift && cornerLift.cue),
    flip:s && s.flip ? { from:c(s.flip.from), to:c(s.flip.to) } : null,
    take:s && s.take ? { at:c(s.take.at), from:c(s.take.from), to:c(s.take.to), crunch:!!s.take.crunch } : null, crunch:!!(s && s.crunch),
    serve:s && s.serve ? { at:c(s.serve.at), from:c(s.serve.from), to:c(s.serve.to), aim:c(s.serve.aim), som:s.serve.som } : null,
    cut:s && s.cut ? { lines:s.cut.lines.map(q => ({ a:c(q.a), b:c(q.b), along:q.along })), knife:c(s.cut.knife) } : null };
}

// Касание экрана: подсказки уходят сразу и ждут нового простоя. Слушаем окно сами: баночку сгущёнки, бутылочку
// масла и банан забирают их обёртки раньше, чем касание дойдёт до рамки вечера (eveningDown).
if(typeof window !== "undefined" && window.addEventListener){
  const seen = e => { cueAt = performance.now(); if(e && e.touches) cueFingers = e.touches.length; };
  for(const k of ["touchstart", "touchmove", "touchend", "touchcancel"]) window.addEventListener(k, seen, { capture:true, passive:true });
  window.addEventListener("pointerdown", e => { cueAt = performance.now(); if(e.pointerType !== "touch") cueMouse = true; }, true);
  for(const k of ["pointerup", "pointercancel"]) window.addEventListener(k, e => { cueAt = performance.now(); cueMouse = false; }, true);
  // кнопку мыши отпустили за окном (pointerup туда не пришёл) или окно ушло в фон — иначе подсказки молчали бы до следующего клика
  window.addEventListener("pointermove", e => { if(cueMouse && e.pointerType !== "touch" && !e.buttons) cueMouse = false; }, { capture:true, passive:true });
  window.addEventListener("blur", () => { cueMouse = false; cueFingers = 0; });
  window.addEventListener("wheel", () => { cueAt = performance.now(); }, { capture:true, passive:true });   // колесо крутит роти на доске
}
