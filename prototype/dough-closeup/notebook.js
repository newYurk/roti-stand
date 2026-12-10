"use strict";
/* Тетрадь — шаг 3 v0 (docs/v0-step3-notebook.md).
   Грузится ПОСЛЕ guest.js и только смотрит на стенд: в момент подачи снимает роти видом сверху
   (маленький JPEG) и помнит, кому он ушёл; лежит на тележке рядом с радио; по касанию выезжает
   листом снизу — слева один рисунок рукой Мали (роти с лучами хруста и маленькая Сом), справа мои
   роти этого вечера с меткой, кто съел. Слов в тетради нет, пустых рамок, счётчиков и оценок тоже.
   Рамка вечера (evening.js) зовёт отсюда под typeof: notebookDown / notebookMove / notebookUp,
   notebookUpdate, notebookDrawItem, notebookDraw, notebookSnap, notebookNewEvening, notebookOpen,
   notebookState, notebookExport. Без этого файла вечер идёт как в шаге 2.
   Сборка 108: тап по снимку в открытой тетради открывает карточку этого роти (postcard.js, под typeof).
   Пока тетрадь открыта, жарка стоит, как под крышкой (тот же fryHold стенда), гостья ждёт (guest.js).
   Правило владелицы 17.11: плоские фигуры в палитре стенда, без свечения и частиц; из движения —
   только выезд листа. Сама тетрадь открывается один раз за вечер, после первого ответа Сом, на 1,2 с. */

const NB_V = 1;
const NB_EVENINGS = 7, NB_PER_EVENING = 3;             // хранится 7 оконченных вечеров по три роти и идущий — до 24 снимков
const NB_SHOT_PX = 240, NB_SHOT_BYTES = 30*1024;       // снимок: сторона в пикселях и предел веса JPEG
const NB_SHOT_Q = [0.72, 0.58, 0.44, 0.30];            // качество JPEG по убыванию, пока не уложится в предел
const NB_SLIDE_S = 0.18, NB_PEEK_S = 1.2, NB_SWIPE = 40;   // выезд листа, показ «сама», свайп (CSS px)
const NB_QUIET_S = 2.5;                                // показ «сама» — не раньше, чем через столько после подачи или загрузки
const NB_PAPER = "#e8dcc0", NB_INK = "#3a2c1e", NB_COVER = "#b5563f", NB_BRASS = "#d9a441";
const NB_PHASES = ["morning", "day", "evening", "night", "deep"];   // фазы дня из crayon.js: в какой подан роти (поле ph снимка)
// сборка 111, облик мелками (макет H, экран S21): синяя обложка, страницы в клетку с пятнами масла, рисунок Мали мелком,
// снимки — маленькие открытки на крафте (postcard.js), дата вечера рукой. В прежнем облике и в Node всё как было.
const NB_H = { cover:"#3f5f7a", spine:"#2c4558", page:"#f4ead2", page2:"#efe3c8", grid:"#9fb6c8", fold:"#a49478", oil:"#d8b778", oil2:"#e0c890", stain:"#b88a4a", ink:"#3a2a24",
  gold:"#e9a53c", crust:"#b8621c", cut:"#6a3410", skin:"#b47650", hair:"#221916", ring:"#e9c25a", blouse:"#c4532f" };
const NB_FONT = 'Pangolin, "Comic Sans MS", "Marker Felt", system-ui, sans-serif';   // тот же, что на открытке
const NB_TILT = [-0.022, 0.016, -0.012];               // как вклеены открытки: постоянный наклон, рад

// memo (сборка 117, плейтест 01.12: «чего запоминать, не запоминать»): строка «тетрадь помнит сама» видна, пока
// тетрадь не закрыли первый раз; потом не показывается. «Стереть всё» возвращает её.
function nbFresh(){ return { v:NB_V, cur:false, peeked:false, memo:false, evenings:[] }; }
let NB = nbFresh();
let nbEvents = [];                   // журнал тетради: хранится в roti_evening.notebook.events
// Живёт только в кадре: открыта ли (0 нет, 1 — открыла рука, 2 — приоткрылась сама), выезд листа 0…1,
// остаток показа, страница, палец на листе, пальцы на экране (сама она не открывается под пальцем).
let nbMode = 0, nbAnim = 0, nbPeek = 0, nbPage = 0, nbDrag = null, nbOpenAt = 0;
// Сборка 123 (свежий глаз 3: «тетрадь открылась сама посреди игры и закрылась — фраза отвечает на вопрос, которого не было»):
// сама она больше не открывается. В тот же момент, что раньше (после первого ответа Сом), тетрадь на столе подпрыгивает
// и над ней мерцает звёздочка NB_NUDGE_S секунд — «тут записано»; строку «помнит сама» игрок видит, когда откроет сам.
const NB_NUDGE_S = 2.2;
let nbNudge = 0;
let nbQuiet = NB_QUIET_S;            // сколько ещё ждать до показа «сама»: заводится подачей и загрузкой страницы
const nbTouches = new Set();
const nbPics = new Map();            // data URL → Image

// ─────────────────────────── сохранение и журнал
function notebookState(){ return { ...NB, events:nbEvents }; }
// В выгрузку журнала картинки не кладутся: только кто съел и сколько весит снимок.
function notebookExport(){
  return { state:{ cur:NB.cur, peeked:NB.peeked, memo:!!NB.memo, open:nbMode, page:nbPage,
    evenings:NB.evenings.map(e => ({ ts:e.ts, n:e.n, snaps:e.snaps.map(s => ({ to:s.to, crisp:s.crisp, step:s.step, kb:nbKb(s.img), ts:s.ts, ...(s.ph ? { ph:s.ph } : {}) })) })) }, events:nbEvents };
}
function nbBytes(url){ return typeof url === "string" ? Math.floor((url.length - url.indexOf(",") - 1)*3/4) : 0; }
function nbKb(url){ return +(nbBytes(url)/1024).toFixed(1); }
function nbLoad(){
  const s = typeof eveNbRaw !== "undefined" ? eveNbRaw : null;
  if(!s || s.v !== NB_V || !Array.isArray(s.evenings)) return;
  const snap = x => x && (x.to === "som" || x.to === "counter" || x.to === "dog")
    ? { to:x.to, img:typeof x.img === "string" && x.img.startsWith("data:image/") ? x.img : null, crisp:+x.crisp || 0, step:Math.round(+x.step) || 0, ts:x.ts,
      ...(x.answer === "nod" || x.answer === "crunch" ? { answer:x.answer } : {}),
      ...(x.want === "crunch" || x.want === "soft" ? { want:x.want } : {}),
      ...(typeof x.ph === "string" && NB_PHASES.includes(x.ph) ? { ph:x.ph } : {}) } : null;
  // n — номер вечера (shelf.js, шаг 5): по нему ночной кадр находит «вчера». Пока идёт вечер, страниц на одну
  // больше: семь оконченных и сегодняшняя.
  const evenings = s.evenings.map(e => ({ ts:e && e.ts, ...(e && +e.n > 0 ? { n:Math.round(+e.n) } : {}), snaps:(e && Array.isArray(e.snaps) ? e.snaps : []).map(snap).filter(Boolean).slice(0, NB_PER_EVENING) }))
    .filter(e => e.snaps.length).slice(-(NB_EVENINGS + (s.cur ? 1 : 0)));
  NB = { v:NB_V, cur:!!s.cur && evenings.length > 0, peeked:!!s.peeked, memo:!!s.memo, evenings };
  if(Array.isArray(s.events)) nbEvents = s.events.slice(-60);
}
// quiet — листание: строка остаётся в журнале тетради (уйдёт в сохранение со следующим событием), но
// не переписывает всё сохранение со снимками на каждый свайп и не вытесняет замеры из общего журнала.
function nbLog(event, extra, quiet){
  const row = { event, ...(extra || {}), ts:new Date().toISOString() };
  nbEvents.push(row); if(nbEvents.length > 60) nbEvents.shift();
  if(quiet) return;
  gestures.push({ ...measurementContext(), kind:"notebook", ...row });
  if(gestures.length > 200) gestures.shift();
  try{ localStorage.setItem("dough_gestures", JSON.stringify(gestures)); }catch(e){}
  eveSave();
}
// Страницы для листания: прошедшие вечера по порядку и последним — этот вечер (пустой, пока не подано).
function nbPages(){ return NB.cur ? NB.evenings : NB.evenings.concat([{ snaps:[] }]); }

// ─────────────────────────── снимок поданного роти
// Вид сверху, без наклона стола: те же грани, что на стенде (drawDishFaces), в отдельный маленький
// холст. Зовётся из eveningServed() ДО сброса стенда — роти ещё цел.
// Цвет — жареной стороны: сверху у конверта клапаны, а жарится низ, и по виду сверху прожарку было
// не различить (замер сборки 76). На время снимка каждому участку листа ставится большая из его двух
// сторон, но не меньше средней прожарки стороны, лежавшей на таве; после снимка всё возвращается.
function nbFriedSide(draw){
  const T = dish.thermal, keep = [];
  if(!Array.isArray(T)) return draw();
  let m = 0;
  try{ m = Math.max(dishSideMean("cook", "contactWeights"), dishSideMean("cook", "topWeights")) || 0; }catch(e){ m = 0; }
  try{
    for(const t of T){
      if(!t || !Array.isArray(t.cook)) continue;
      keep.push([t, t.cook]);
      const v = Math.max(+t.cook[0] || 0, +t.cook[1] || 0, m);
      t.cook = [v, v];
    }
    return draw();
  } finally { for(const [t, c] of keep) t.cook = c; }
}
function nbShot(){
  if(typeof dish === "undefined" || !dish || !dish.faces || !dish.faces.length) return null;
  const c = document.createElement("canvas"); c.width = c.height = NB_SHOT_PX;
  const g = c.getContext && c.getContext("2d"); if(!g) return null;
  // Роти в лотке (сборка 85): кадр берёт по лотку, лоток — бумажный прямоугольник под роти, как на столе.
  const T = dish.tray && typeof trayRect === "function" ? trayRect() : null;
  const b = T || dishBounds(), w = Math.max(1e-6, b.right - b.left, b.bottom - b.top), k = NB_SHOT_PX*(T ? 0.90 : 0.80)/w;
  const cx = (b.left + b.right)/2, cy = (b.top + b.bottom)/2, zk = k/ROTI_R_MM*0.6;
  g.fillStyle = "#3a2c1e"; g.fillRect(0, 0, NB_SHOT_PX, NB_SHOT_PX);
  const screen = p => ({ x:NB_SHOT_PX/2 + (p.x - cx)*k, y:NB_SHOT_PX*0.52 + (p.y - cy)*k });
  if(T && typeof drawTray === "function") drawTray(g, screen, NB_SHOT_PX/160);
  nbFriedSide(() => drawDishFaces(g, dish.faces, screen, stackHeights(dish.faces), zk, true, pieceShiftLive(dish.faces)));
  if(typeof drizzlePaint === "function") drizzlePaint(g, screen, k);   // полоса варенья (шаг 5) и сгущёнки (сборка 85) видна и на снимке
  if(typeof c.toDataURL !== "function") return null;
  for(const q of NB_SHOT_Q){
    const url = c.toDataURL("image/jpeg", q);
    if(typeof url === "string" && url.startsWith("data:image/") && nbBytes(url) <= NB_SHOT_BYTES) return url;
  }
  return null;                                           // не уложился — запись остаётся без картинки
}
function notebookSnap(to){
  let img = null;
  try{ img = nbShot(); }catch(e){ img = null; }          // снимок не должен сорвать подачу
  // Старые страницы здесь не выбрасываются: «начать вечер заново» снимет сегодняшнюю страницу, и выброшенная
  // пропала бы зря. Лишнее уходит в notebookNewEvening, когда вечер окончен.
  if(!NB.cur){ NB.evenings.push({ ts:new Date().toISOString(), ...(typeof shelfN === "function" ? { n:shelfN() } : {}), snaps:[] }); NB.cur = true; }
  const ev = NB.evenings[NB.evenings.length - 1];
  const stepOf = typeof guestStepOf === "function" ? guestStepOf : () => 0;
  let step = 0, answer, want;
  try{ step = Math.max(stepOf(dishSideMean("cook", "contactWeights")), stepOf(dishSideMean("cook", "topWeights"))); }catch(e){}
  if(to === "som" && typeof GST !== "undefined" && GST.answers.length){ const a = GST.answers[GST.answers.length - 1]; step = Math.max(step, a.step || 0); answer = a.answer; want = a.want; }
  to = to === "som" || to === "dog" ? to : "counter";       // «dog» — шаг 4 (night.js): роти ушёл псу
  const snap = { to, img, crisp:+(+dishCrisp || 0).toFixed(1), step, ts:new Date().toISOString() };
  // сборка 108: фаза дня, в которой роти подан, — её место рисует карточка роти (postcard.js). В облике мелками это
  // место на экране (оно меняется только между роти), в прежнем облике — фаза по часу телефона.
  if(typeof crayonPhaseOf === "function"){
    const ph = typeof crayonOn !== "undefined" && crayonOn ? crayonPhase : crayonPhaseOf(crayonHour());
    if(NB_PHASES.includes(ph)) snap.ph = ph;
  }
  if(to === "som" && (answer === "nod" || answer === "crunch")) snap.answer = answer;   // лицо ответа (сборка 80)
  if(to === "som" && (want === "crunch" || want === "soft")) snap.want = want;          // её заказ (сборка 126)
  ev.snaps.push(snap);
  while(ev.snaps.length > NB_PER_EVENING) ev.snaps.shift();
  nbQuiet = NB_QUIET_S;
  nbLog("snap", { to, kb:nbKb(img), n:ev.snaps.length });
}
// Снимки этого вечера (для ночного кадра, шаг 4).
function notebookEvening(){ return NB.cur ? NB.evenings[NB.evenings.length - 1].snaps : []; }
// Снимки прошлого вечера (для ночного кадра второго вечера, шаг 5).
// Вчера — последняя страница с меньшим номером вечера: вечер, оконченный и начатый заново из радио,
// оставляет вторую страницу с тем же номером, и она не «вчера». У страниц без номера (сборка 78) — по порядку.
function notebookYesterday(){
  if(!NB.cur) return [];
  const E = NB.evenings, cur = E[E.length - 1];
  for(let i = E.length - 2; i >= 0; i--) if(!(cur.n > 0) || !(E[i].n > 0) || E[i].n < cur.n) return E[i].snaps;
  return [];
}
// evening.js зовёт это из eveNewEvening. «Начать вечер заново» посреди вечера — тот же вечер с начала:
// его снимки стираются. Оконченный вечер остаётся страницей; следующий начнётся с новой.
function notebookNewEvening(from, wasOver){
  if(NB.cur && !wasOver && from === "radio") NB.evenings.pop();
  NB.cur = false; NB.peeked = false;
  while(NB.evenings.length > NB_EVENINGS) NB.evenings.shift();   // хранится семь оконченных вечеров
  nbMode = 0; nbAnim = 0; nbPeek = 0; nbNudge = 0; nbDrag = null; nbPage = nbPages().length - 1; nbQuiet = NB_QUIET_S;
}

// ─────────────────────────── открыть и закрыть
function notebookOpen(){ return nbMode !== 0; }
function nbOpen(how){
  nbMode = how === "peek" ? 2 : 1; nbPeek = how === "peek" ? NB_PEEK_S : 0;
  nbPage = nbPages().length - 1; nbDrag = null; nbOpenAt = performance.now();
  fryHold = true;                                        // жарка стоит, как под крышкой
  if(how === "peek") NB.peeked = true;
  nbLog("open", { how });
}
function nbClose(how){
  if(!nbMode) return;
  nbMode = 0; nbPeek = 0; nbDrag = null; NB.memo = true;   // строку «помнит сама» прочли — дальше её нет
  fryHold = EVE.lid;                                     // крышка, если лежит, держит жарку дальше
  nbLog("close", { how, seconds:+((performance.now() - nbOpenAt)/1000).toFixed(1) });
}
function nbTurn(d){
  const n = nbPages().length, to = Math.max(0, Math.min(n - 1, nbPage + d));
  if(to === nbPage) return false;
  nbPage = to; nbLog("page", { page:to, of:n }, true);
  return true;
}
function notebookUpdate(dt){
  if(eveDev){ if(nbMode){ nbMode = 0; nbDrag = null; } nbAnim = 0; return; }
  nbAnim = Math.max(0, Math.min(1, nbAnim + (nbMode ? dt : -dt)/NB_SLIDE_S));
  if(nbNudge > 0) nbNudge = Math.max(0, nbNudge - dt);
  if(nbMode === 2){ nbPeek -= dt; if(nbPeek <= 0) nbClose("auto"); return; }
  // Сама — один раз за вечер: Сом ответила в первый раз, ответ отстоял, прошло 2,5 с после подачи (или
  // после загрузки страницы: ответ Сом перезагрузку не переживает, и без этой паузы лист выезжал на первом
  // кадре), на экране нет пальцев, меню радио закрыто, стол свободен. Взяла следующий шарик раньше —
  // показ ждёт следующей подачи, а не выезжает на тесто посреди работы.
  if(nbMode || NB.peeked || !NB.cur) return;
  if(nbQuiet > 0){ nbQuiet -= dt; return; }
  const radio = eveEl("radioSheet");
  if(EVE.lamp && !EVE.lid && !EVE.over && !EVE.ball && nbTouches.size === 0 && (!radio || radio.hidden)
    && typeof GST !== "undefined" && GST.answers.length >= 1 && gAnswer <= 0){ NB.peeked = true; nbNudge = NB_NUDGE_S; nbLog("nudge"); }
}

// ─────────────────────────── раскладка (пиксели холста)
function nbGeo(G){
  const u = G.u, R = G.radio;
  // одной рукой (#116): тетрадь лежит на столе справа от миски (eveGeo().note), а не у радио на стойке
  const item = G.note ? { x0:G.note.x - G.note.w/2, w:G.note.w, h:G.note.h, y1:G.note.y + G.note.h/2 } : { x0:R.x0 + R.w + 8*u, w:30*u, h:21*u, y1:R.y1 };
  item.y0 = item.y1 - item.h; item.x1 = item.x0 + item.w; item.x = item.x0 + item.w/2; item.y = item.y0 + item.h/2;
  const h = Math.min(G.H*0.58, 400*u), x0 = G.W*0.03, x1 = G.W*0.97, y0 = G.H - h*nbAnim;
  const pad = 9*u, foot = 38*u, mid = (x0 + x1)/2;
  const left = { x0:x0 + pad, x1:mid - pad*0.5, y0:y0 + pad, y1:y0 + h - foot };
  const right = { x0:mid + pad*0.5, x1:x1 - pad, y0:y0 + pad, y1:y0 + h - foot };
  const ay = y0 + h - foot*0.5;
  const row = (right.y1 - right.y0)/NB_PER_EVENING, side = Math.min(row - 8*u, right.x1 - right.x0 - 40*u);
  const cells = [0, 1, 2].map(i => ({ x:right.x0 + 2*u, y:right.y0 + row*i + (row - side)/2, s:side,
    mx:(right.x0 + 2*u + side + right.x1)/2, my:right.y0 + row*(i + 0.5) }));
  return { u, item, sheet:{ x0, x1, y0, h, mid }, left, right, cells,
    prev:{ x:x0 + 30*u, y:ay }, next:{ x:x1 - 30*u, y:ay }, arrowHit:28*u };
}
function nbItemHit(G, p){
  const N = nbGeo(G), I = N.item, u = G.u;
  if(p.x < I.x0 - 7*u || p.x > I.x1 + 14*u || Math.abs(p.y - I.y) > 24*u) return false;
  return Math.abs(p.x - I.x) <= Math.abs(p.x - G.radio.x);    // у самого радио касание — радио
}
function nbCrayon(){ return typeof crayonOn !== "undefined" && !!crayonOn && typeof crayonRect === "function" && typeof Path2D !== "undefined"; }
function nbCards(){ return nbCrayon() && typeof postcardMini === "function"; }   // снимки — маленькими открытками
function nbCoverCol(){ return nbCrayon() ? [NB_H.cover, NB_H.spine] : [NB_COVER, "#8a4b3c"]; }   // обложка и корешок: их же берёт кнопка «в тетрадь»
// Прямоугольник снимка i на странице (пиксели холста): его рисуют и по нему попадают. В прежнем облике — квадрат снимка;
// в облике мелками — лист открытки: квадрат и место метки справа от него.
function nbCardBox(N, i){
  const C = N.cells[i];
  if(!C) return null;
  if(!nbCards()) return { x:C.x, y:C.y, w:C.s, h:C.s };
  const u = N.u;
  return { x:C.x + 2*u, y:C.y + 3*u, w:N.right.x1 - C.x - 3*u, h:C.s - 6*u };
}
// Где что, в CSS px окна — для проверок касаниями.
function notebookSpots(){
  const G = eveGeo(), N = nbGeo(G), r = cv.getBoundingClientRect(), k = r.width/cv.width, ky = r.height/cv.height;
  const c = p => ({ x:r.left + p.x*k, y:r.top + p.y*ky }), pages = nbPages(), pg = pages[Math.min(nbPage, pages.length - 1)];
  return { open:nbMode, anim:nbAnim, page:nbPage, pages:pages.length, peeked:NB.peeked, nudge:+nbNudge.toFixed(2), item:c(N.item),
    itemBox:{ ...c({ x:N.item.x0, y:N.item.y0 }), w:N.item.w*k, h:N.item.h*ky },
    sheet:{ x0:r.left + N.sheet.x0*k, x1:r.left + N.sheet.x1*k, y0:r.top + N.sheet.y0*ky, h:N.sheet.h*ky },
    leftPage:c({ x:(N.left.x0 + N.left.x1)/2, y:(N.left.y0 + N.left.y1)/2 }),
    prev:nbPage > 0 ? c(N.prev) : null, next:nbPage < pages.length - 1 ? c(N.next) : null,
    snaps:pg.snaps.map((s, i) => ({ to:s.to, kb:nbKb(s.img), ...c({ x:N.cells[i].x + N.cells[i].s/2, y:N.cells[i].y + N.cells[i].s/2 }), s:N.cells[i].s*k,
      box:(B => ({ ...c(B), w:B.w*k, h:B.h*ky }))(nbCardBox(N, i)) })) };
}

// ─────────────────────────── ввод (evening.js зовёт первым; true — касание забрано)
function notebookDown(id, cx, cy){
  nbTouches.add(id);
  if(eveDev) return false;
  if(nbMode === 2){ nbClose("pass"); return false; }      // приоткрылась сама: касание её закрывает и идёт дальше, к столу
  const G = eveGeo(), p = evePt(cx, cy);
  if(nbMode === 1){
    if(!nbDrag){
      const N = nbGeo(G), near = a => Math.hypot(p.x - a.x, p.y - a.y) <= N.arrowHit;
      nbDrag = { id, x0:p.x, y0:p.y, x:p.x, y:p.y, arrow:near(N.prev) ? -1 : near(N.next) ? 1 : 0 };
    }
    return true;
  }
  // Второй палец посреди жеста тетрадь не открывает: крышка в руке, тесто или роти под пальцем —
  // иначе лист съедал движение первого пальца, а несомый роти подавался из-под открытой тетради.
  if(typeof eveDrag !== "undefined" && eveDrag) return false;
  if(nbTouches.size > 1 || (typeof dishGesture !== "undefined" && dishGesture)
    || (typeof action !== "undefined" && action && action.state !== "RESTING")) return false;
  if(nbItemHit(G, p)){ nbOpen("touch"); return true; }
  return false;
}
function notebookMove(id, cx, cy){
  if(!nbDrag || nbDrag.id !== id) return nbMode === 1;
  const p = evePt(cx, cy); nbDrag.x = p.x; nbDrag.y = p.y;
  return true;
}
// Снимок под тапом: и нажатие, и отпускание — внутри одной ячейки открытой страницы.
function nbSnapAt(d){
  const i = nbSnapIndex(d), pages = nbPages(), pg = pages[Math.min(nbPage, pages.length - 1)];
  return i < 0 ? null : pg.snaps[i];
}
function nbSnapIndex(d){
  const N = nbGeo(eveGeo()), pages = nbPages(), pg = pages[Math.min(nbPage, pages.length - 1)];
  const inside = (B, x, y) => !!B && x >= B.x && x <= B.x + B.w && y >= B.y && y <= B.y + B.h;
  for(let i = 0; i < pg.snaps.length && i < N.cells.length; i++){ const B = nbCardBox(N, i); if(inside(B, d.x0, d.y0) && inside(B, d.x, d.y)) return i; }
  return -1;
}
function notebookUp(id, cx, cy, cancel){
  nbTouches.delete(id);
  if(!nbDrag || nbDrag.id !== id) return false;
  const d = nbDrag; nbDrag = null;
  if(Number.isFinite(cx) && Number.isFinite(cy)){ const p = evePt(cx, cy); d.x = p.x; d.y = p.y; }
  if(cancel || nbMode !== 1) return true;
  const dx = d.x - d.x0, dy = d.y - d.y0, u = eveGeo().u;
  if(Math.abs(dx) >= NB_SWIPE*u && Math.abs(dx) > Math.abs(dy)){ nbTurn(dx < 0 ? 1 : -1); return true; }   // свайп влево — к следующему вечеру
  if(d.arrow && nbTurn(d.arrow)) return true;
  // сборка 108: тап по снимку — карточка этого роти (postcard.js), тетрадь под ней остаётся открытой;
  // тап мимо снимков и по снимку без картинки закрывает тетрадь, как раньше
  if(typeof postcardShow === "function"){ const s = nbSnapAt(d); if(s && s.img && postcardShow(s, "notebook")) return true; }
  nbClose("touch");
  return true;
}

// ─────────────────────────── кадр
// Тетрадь на тележке: коралловый переплёт, латунная ложка на обложке, срез страниц снизу.
function notebookDrawItem(g, sx, sy, G){
  if(eveDev) return;
  const I = nbGeo(G).item, u = G.u;
  g.save();
  if(nbNudge > 0){
    // сборка 123: «тут записано» — тетрадь подпрыгивает (три раза, затухая), над ней мерцает звёздочка мелом
    const t = NB_NUDGE_S - nbNudge, k = nbNudge/NB_NUDGE_S, hop = Math.abs(Math.sin(t*Math.PI*2.2))*6*u*k;
    g.translate(0, -hop*sy);
    const sx0 = (I.x0 + I.w + 2*u)*sx, sy0 = (I.y0 - 4*u)*sy, r = (4 + 2*Math.abs(Math.sin(t*7)))*u*sx;
    g.save(); g.strokeStyle = "#fff6dc"; g.lineWidth = Math.max(1.2, 1.8*u*sx); g.lineCap = "round"; g.globalAlpha = 0.5 + 0.5*k;
    g.beginPath(); for(let i = 0; i < 4; i++){ const a = i*Math.PI/4; g.moveTo(sx0 - Math.cos(a)*r, sy0 - Math.sin(a)*r); g.lineTo(sx0 + Math.cos(a)*r, sy0 + Math.sin(a)*r); } g.stroke();
    g.restore();
  }
  notebookDrawItemAt(g, sx, sy, I, u);
  g.restore();
}
function notebookDrawItemAt(g, sx, sy, I, u){
  if(nbCrayon()){
    // сборка 111: мелком — рваный край, штрих и контур, как у радио рядом; обложка синяя (макет H), место и размер прежние
    const R = (x, y, w, h, fill) => crayonRect(g, x*sx, y*sy, w*sx, h*sy, fill);
    R(I.x0, I.y0, I.w, I.h, NB_H.cover);
    R(I.x0 + 3*u, I.y1 - 4.5*u, I.w - 3*u, 4.5*u, NB_H.page);          // срез страниц
    R(I.x0, I.y0, 4.5*u, I.h, NB_H.spine);                              // корешок
    crayonBlob(g, (I.x0 + I.w*0.44)*sx, (I.y0 + I.h*0.38)*sy, 4.2*u*sx, 3.2*u*sy, NB_BRASS, 0);   // латунная ложка
    g.fillStyle = NB_BRASS; g.beginPath();
    g.moveTo((I.x0 + I.w*0.44 + 3*u)*sx, (I.y0 + I.h*0.38 - 0.9*u)*sy); g.lineTo((I.x0 + I.w*0.44 + 14*u)*sx, (I.y0 + I.h*0.38 - 0.5*u)*sy);
    g.lineTo((I.x0 + I.w*0.44 + 14*u)*sx, (I.y0 + I.h*0.38 + 0.9*u)*sy); g.lineTo((I.x0 + I.w*0.44 + 3*u)*sx, (I.y0 + I.h*0.38 + 0.7*u)*sy); g.closePath(); g.fill();
    return;
  }
  const box = (x, y, w, h, fill) => { g.fillStyle = fill; g.fillRect(x*sx, y*sy, w*sx, h*sy); };
  box(I.x0, I.y0, I.w, I.h, NB_COVER);
  box(I.x0, I.y1 - 4*u, I.w, 4*u, NB_PAPER);
  box(I.x0, I.y0, 4*u, I.h, "#8a4b3c");
  g.fillStyle = NB_BRASS;
  g.beginPath(); g.ellipse((I.x0 + I.w*0.42)*sx, (I.y0 + I.h*0.40)*sy, 4*u*sx, 3*u*sy, 0, 0, Math.PI*2); g.fill();
  box(I.x0 + I.w*0.42 + 3*u, I.y0 + I.h*0.40 - 0.8*u, 11*u, 1.6*u, NB_BRASS);
}
function nbPic(url){
  if(!url || typeof Image === "undefined") return null;
  let im = nbPics.get(url);
  if(!im){ im = new Image(); im.src = url; nbPics.set(url, im); }
  return im.complete && im.naturalWidth > 0 ? im : null;
}
// Метка «кто съел»: маленькая Сом (как её заглушка у стойки), морда пса (шаг 4) или стойка с роти.
// Для роти, отданного Сом, под снимком — лицо её ответа (answer "nod"/"crunch"): кивок (ровный рот,
// голова чуть наклонена) или хруст (глаза закрыты, крошки). Без ответа (старое сохранение) — прежняя метка.
// Сборка 126 (свежий глаз 4: «тетрадь не хранит, что она хотела»): у лица Сом — значок её заказа: румяное роти с
// лучиками или бледное (тот же рисунок, что в её облаке, clarity.js clarityRoti). Лицо рядом говорит, попал ли.
function nbWant(g, sx, sy, x, y, u, want){
  if((want !== "crunch" && want !== "soft") || typeof clarityRoti !== "function") return;
  const t = typeof performance !== "undefined" ? performance.now()/1000 : 0;
  try{ clarityRoti(g, (x - 19*u)*sx, (y + 15*u)*sy, 0.55*u*sx, t, 0, want === "soft"); }catch(e){}
}
function nbMark(g, sx, sy, to, x, y, u, answer, want){
  const ell = (cx, cy, rx, ry, fill) => { g.fillStyle = fill; g.beginPath(); g.ellipse(cx*sx, cy*sy, rx*sx, ry*sy, 0, 0, Math.PI*2); g.fill(); };
  if(to === "som"){
    const face = answer === "nod" || answer === "crunch" ? answer : null;
    // облик мелками: та же Сом, что у стойки (crayonSom) — по плечи, лицо её ответа; иначе прежняя плоская метка
    const art = typeof guestArtHead === "function" ? guestArtHead(face === "crunch" ? 4 : face === "nod" ? 3 : 1) : null;
    if(art){ const H = 38*u, W = H*1.1; g.drawImage(art, (x - W/2)*sx, (y - 16*u)*sy, W*sx, H*sy); nbWant(g, sx, sy, x, y, u, want); return; }   // сборка 119: голова с картинки Draw Things
    if(typeof guestCrayon === "function" && guestCrayon() && g.getTransform){
      const t = g.getTransform(), k = Math.hypot(t.a, t.b) || 1, H = 38*u, W = H*1.1;
      const im = crayonSom(face === "crunch" ? 4 : face === "nod" ? 3 : 1, Math.max(8, Math.round(W*sx*k/4)*4), 0, 0);
      if(im){ g.drawImage(im, (x - W/2)*sx, (y - 16*u)*sy, W*sx, H*sy); nbWant(g, sx, sy, x, y, u, want); return; }
    }
    const stroke = (pts, w, color) => {
      g.strokeStyle = color; g.lineWidth = Math.max(1, w*u*sx); g.lineCap = "round"; g.beginPath();
      g.moveTo(pts[0][0]*sx, pts[0][1]*sy);
      if(pts.length === 3) g.quadraticCurveTo(pts[1][0]*sx, pts[1][1]*sy, pts[2][0]*sx, pts[2][1]*sy);
      else g.lineTo(pts[1][0]*sx, pts[1][1]*sy);
      g.stroke();
    };
    ell(x, y + 14*u, 13*u, 7*u, "#8a4b3c");                 // плечи
    ell(x, y - 12*u, 4*u, 3.6*u, "#2a2622");                // пучок
    const hy = y - 2*u, tilt = face === "nod" ? 0.16 : 0;   // в кивке голова чуть наклонена
    g.save();
    if(tilt){ g.translate(x*sx, hy*sy); g.rotate(tilt); g.translate(-x*sx, -hy*sy); }
    ell(x, hy, 10*u, 11*u, "#2a2622");                      // волосы
    ell(x, hy + 3*u, 8*u, 9*u, "#c08a5a");                  // лицо
    for(const s of [-1, 1]){
      g.strokeStyle = "#e0a23a"; g.lineWidth = Math.max(1, 1.4*u*sx); g.beginPath();
      g.ellipse((x + s*9.5*u)*sx, (hy + 8*u)*sy, 2.2*u*sx, 2.6*u*sy, 0, 0, Math.PI*2); g.stroke();
    }
    if(face === "crunch"){                                   // глаза закрыты (дуги), рот дугой, крошки
      for(const s of [-1, 1]) stroke([[x + s*1.6*u, hy + 4*u], [x + s*3.4*u, hy + 5.5*u], [x + s*5*u, hy + 4*u]], 0.9, "#1d150e");
      stroke([[x - 3*u, hy + 8*u], [x, hy + 10.5*u], [x + 3*u, hy + 8*u]], 0.9, "#1d150e");
      for(const [cx, cy] of [[-3, 8.5], [2, 8], [3, 11], [-2.5, 11.5], [0.5, 13], [-1, 13]]) ell(x + cx*u, hy + cy*u, 0.65*u, 0.75*u, "#f0c674");
    } else if(face === "nod"){                               // глаза открыты, рот — ровная черта
      for(const s of [-1, 1]) ell(x + s*2.4*u, hy + 5*u, 1.15*u, 1.25*u, "#1d150e");
      stroke([[x - 3*u, hy + 8.5*u], [x + 3*u, hy + 8.5*u]], 0.9, "#1d150e");
    }
    g.restore();
    return;
  }
  if(to === "dog"){                                        // те же цвета, что у пса под тележкой (night.js)
    const rot = (cx, cy, rx, ry, a, fill) => { g.fillStyle = fill; g.beginPath(); g.ellipse(cx*sx, cy*sy, rx*sx, ry*sy, a, 0, Math.PI*2); g.fill(); };
    rot(x - 9*u, y - 4*u, 4*u, 9*u, 0.45, "#8b7f6e"); rot(x + 9*u, y - 4*u, 4*u, 9*u, -0.45, "#8b7f6e");
    ell(x, y + 1*u, 10*u, 10*u, "#d9d2c0");
    ell(x, y + 6*u, 5.5*u, 4.5*u, "#f3ead4");
    ell(x, y + 4.5*u, 2.2*u, 1.7*u, "#1d150e");
    ell(x - 4*u, y - 1.5*u, 1.3*u, 1.5*u, "#1d150e"); ell(x + 4*u, y - 1.5*u, 1.3*u, 1.5*u, "#1d150e");
    return;
  }
  g.fillStyle = "#3a2c1e"; g.fillRect((x - 14*u)*sx, (y + 2*u)*sy, 28*u*sx, 9*u*sy);
  g.fillStyle = "#4a3a24"; g.fillRect((x - 14*u)*sx, (y + 2*u)*sy, 28*u*sx, Math.max(1, 2*u*sy));
  ell(x, y - 1*u, 10*u, 4.5*u, "#c9a15a");
}
// Рука Мали: один рисунок тушью — роти, лучи хруста вокруг и маленькая довольная Сом рядом.
// Линии чуть неровные (детерминированная «дрожь»), слов нет. Статус — эскиз: лучи как знак хруста
// владелицей не утверждены (критик, п. 12; 19.09 — словарь знаков не утверждается).
function nbMali(g, sx, sy, P, u){
  const pw = P.x1 - P.x0, ph = P.y1 - P.y0, m = Math.min(pw, ph*0.62);
  const cx = P.x0 + pw*0.47, cy = P.y0 + ph*0.36, r = m*0.27;
  g.save();
  g.strokeStyle = NB_INK; g.lineWidth = Math.max(1, 1.7*u*sx); g.lineCap = "round"; g.lineJoin = "round";
  const line = pts => { g.beginPath(); pts.forEach((p, i) => i ? g.lineTo(p[0]*sx, p[1]*sy) : g.moveTo(p[0]*sx, p[1]*sy)); g.stroke(); };
  // роти: скруглённый квадрат конверта, обведён дважды, как пером
  for(const [k, ph0] of [[1, 0.4], [0.965, 2.1]]){
    const pts = [];
    for(let i = 0; i <= 48; i++){
      const t = i/48*Math.PI*2, c = Math.cos(t), s = Math.sin(t), w = 1 + 0.025*Math.sin(5*t + ph0);
      pts.push([cx + Math.sign(c)*Math.pow(Math.abs(c), 0.62)*r*k*w, cy + Math.sign(s)*Math.pow(Math.abs(s), 0.62)*r*0.94*k*w]);
    }
    line(pts);
  }
  // два реза крест-накрест
  line([[cx - r*0.80, cy + r*0.05], [cx - r*0.2, cy - r*0.03], [cx + r*0.82, cy + r*0.04]]);
  line([[cx + r*0.03, cy - r*0.76], [cx - r*0.03, cy], [cx + r*0.04, cy + r*0.78]]);
  // лучи хруста: короткие штрихи вокруг, длинный через один; в сторону Сом — без лучей
  for(let i = 0; i < 16; i++){
    const a = i/16*Math.PI*2 + 0.2;
    if(a > 0.35 && a < 1.25) continue;
    const r0 = r*1.26, r1 = r*(i%2 ? 1.46 : 1.62), j = 0.06*Math.sin(i*2.3);
    line([[cx + Math.cos(a)*r0, cy + Math.sin(a)*r0], [cx + Math.cos(a + j)*r1, cy + Math.sin(a + j)*r1]]);
  }
  // маленькая Сом: пучок, лицо, серьги-кольца, глаза закрыты, улыбка, плечи
  const hx = P.x0 + pw*0.70, hy = P.y0 + ph*0.74, h = m*0.115;
  const arc = (x, y, rx, ry, a0, a1) => { g.beginPath(); g.ellipse(x*sx, y*sy, Math.max(.5, rx*sx), Math.max(.5, ry*sy), 0, a0, a1); g.stroke(); };
  arc(hx, hy, h, h*1.15, 0, Math.PI*2);
  arc(hx, hy - h*1.45, h*0.42, h*0.36, 0, Math.PI*2);
  for(const s of [-1, 1]){
    arc(hx + s*h*1.12, hy + h*0.75, h*0.20, h*0.26, 0, Math.PI*2);
    arc(hx + s*h*0.42, hy - h*0.12, h*0.24, h*0.20, 0.15*Math.PI, 0.85*Math.PI);
  }
  arc(hx, hy + h*0.36, h*0.36, h*0.30, 0.1*Math.PI, 0.9*Math.PI);
  arc(hx, hy + h*2.75, h*2.0, h*1.5, 1.14*Math.PI, 1.86*Math.PI);
  g.restore();
}
// Открытая тетрадь: поверх всей сцены (evening.js зовёт последним в верхнем слое).
function notebookDraw(g, sx, sy, G){
  if(eveDev || nbAnim <= 0) return;
  const N = nbGeo(G), u = G.u, S = N.sheet;
  const box = (x, y, w, h, fill) => { g.fillStyle = fill; g.fillRect(x*sx, y*sy, w*sx, h*sy); };
  box(0, 0, G.W, G.H, `rgba(8,6,10,${(0.55*nbAnim).toFixed(3)})`);   // сцена затемнена: один плоский слой
  if(nbCards()){ nbDrawCrayon(g, sx, sy, G, N); nbMemoDraw(g, sx, sy, G, N); return; }
  box(S.x0, S.y0, S.x1 - S.x0, S.h, NB_COVER);                       // переплёт
  box(S.x0 + 4*u, S.y0 + 4*u, S.x1 - S.x0 - 8*u, S.h, NB_PAPER);     // разворот
  box(S.mid - Math.max(.5, 0.75*u), S.y0 + 4*u, Math.max(1, 1.5*u), S.h, "#b9a988");   // сгиб
  nbMali(g, sx, sy, N.left, u);
  const pages = nbPages(), pg = pages[Math.min(nbPage, pages.length - 1)];
  pg.snaps.forEach((s, i) => {
    const C = N.cells[i], im = nbPic(s.img);
    box(C.x, C.y, C.s, C.s, "#f3ead4");                              // белое поле карточки
    const q = 3*u;
    if(im) g.drawImage(im, (C.x + q)*sx, (C.y + q)*sy, (C.s - 2*q)*sx, (C.s - 2*q)*sy);
    else {                                                           // снимка нет — плоский роти, как на стойке
      box(C.x + q, C.y + q, C.s - 2*q, C.s - 2*q, "#3a2c1e");
      g.fillStyle = "#c9a15a"; g.beginPath(); g.ellipse((C.x + C.s/2)*sx, (C.y + C.s/2)*sy, C.s*0.30*sx, C.s*0.28*sy, 0, 0, Math.PI*2); g.fill();
    }
    nbMark(g, sx, sy, s.to, C.mx, C.my, u, s.answer, s.want);
  });
  // стрелки «листать» — только туда, где есть вечер
  g.fillStyle = NB_INK;
  const tri = (A, d) => { g.beginPath(); g.moveTo((A.x + d*9*u)*sx, (A.y - 9*u)*sy); g.lineTo((A.x - d*7*u)*sx, A.y*sy); g.lineTo((A.x + d*9*u)*sx, (A.y + 9*u)*sy); g.closePath(); g.fill(); };
  if(nbPage > 0) tri(N.prev, 1);
  if(nbPage < pages.length - 1) tri(N.next, -1);
}

// ─────────────────────────── открытая тетрадь мелком (сборка 111)
// Неровный прямоугольник и пятно — края дрожат, форма постоянная (зависит только от размера и зерна).
function nbRag(x, y, w, h, amp, seed){
  const P = new Path2D(), pts = [[x, y], [x + w, y], [x + w, y + h], [x, y + h]];
  P.moveTo(x, y);
  for(let e = 0; e < 4; e++){
    const [ax, ay] = pts[e], [bx, by] = pts[(e + 1)%4], len = Math.hypot(bx - ax, by - ay) || 1, n = Math.max(2, Math.round(len/9));
    const nx = -(by - ay)/len, ny = (bx - ax)/len;
    for(let i = 1; i <= n; i++){
      const t = i/n, j = i === n ? 0 : amp*(0.55*Math.sin(t*Math.PI*3 + e*1.9 + seed) + 0.30*Math.sin(i*1.7 + e + seed*2.3) + 0.15*Math.sin(i*4.1 + seed*0.7));
      P.lineTo(ax + (bx - ax)*t + nx*j, ay + (by - ay)*t + ny*j);
    }
  }
  P.closePath();
  return P;
}
function nbBlob(cx, cy, rx, ry, amp, seed){
  const P = new Path2D(), n = 44;
  for(let i = 0; i < n; i++){
    const a = i/n*Math.PI*2, k = 1 + amp*(0.5*Math.sin(a*3 + seed) + 0.3*Math.sin(a*7 + seed*2.3) + 0.2*Math.sin(a*13 + seed*0.7));
    if(i) P.lineTo(cx + Math.cos(a)*rx*k, cy + Math.sin(a)*ry*k); else P.moveTo(cx + Math.cos(a)*rx*k, cy + Math.sin(a)*ry*k);
  }
  P.closePath();
  return P;
}
// Ход мелка: ломаная с круглыми концами, второй проход светлее и чуть в сторону — воск ложится неровно.
function nbChalk(g, pts, w, color, alpha){
  const run = (dx, dy, lw, a) => {
    g.globalAlpha = a; g.lineWidth = lw; g.beginPath();
    pts.forEach((p, i) => { const j = 0.35*Math.sin(i*2.3 + p[0]*0.31 + p[1]*0.17); if(i) g.lineTo(p[0] + dx + j, p[1] + dy - j); else g.moveTo(p[0] + dx, p[1] + dy); });
    g.stroke();
  };
  g.save(); g.strokeStyle = color; g.lineCap = "round"; g.lineJoin = "round";
  run(0, 0, w, alpha == null ? 0.9 : alpha); run(w*0.22, -w*0.16, w*0.45, 0.35);
  g.restore();
}
// Рука Мали мелком: тот же рисунок, что пером (nbMali), — роти, лучи хруста вокруг и маленькая довольная Сом, — но
// закрашен: золото роти с корочкой, рыжие лучи, у Сом лицо, пучок, серьги и кофта. Единицы — CSS px страницы.
function nbMaliCrayon(g, P){
  const pw = P.x1 - P.x0, ph = P.y1 - P.y0, m = Math.min(pw, ph*0.62);
  const cx = P.x0 + pw*0.47, cy = P.y0 + ph*0.38, r = m*0.27, H = NB_H;
  const roti = new Path2D();
  for(let i = 0; i <= 48; i++){
    const t = i/48*Math.PI*2, c = Math.cos(t), s = Math.sin(t), w = 1 + 0.03*Math.sin(5*t + 0.4) + 0.012*Math.sin(11*t + 2.1);
    const x = cx + Math.sign(c)*Math.pow(Math.abs(c), 0.62)*r*w, y = cy + Math.sign(s)*Math.pow(Math.abs(s), 0.62)*r*0.94*w;
    if(i) roti.lineTo(x, y); else roti.moveTo(x, y);
  }
  roti.closePath();
  crayonFillPath(g, roti, H.gold, cx - r, cy - r, 2*r, 2*r);
  g.save(); g.clip(roti);
  for(let i = 0; i < 18; i++){                              // подпалины: тёмные крапины, как на роти макета
    const a = i*2.4, d = r*(0.2 + 0.62*((i*37)%17)/17), x = cx + Math.cos(a)*d, y = cy + Math.sin(a)*d*0.9;
    g.globalAlpha = 0.55; g.fillStyle = i%3 ? "#c8742a" : "#7e3c10"; g.fill(nbBlob(x, y, r*(0.035 + 0.03*((i*13)%7)/7), r*0.028, 0.25, i));
  }
  g.globalAlpha = 0.5; g.strokeStyle = H.crust; g.lineWidth = r*0.13; g.lineJoin = "round"; g.stroke(roti);   // корочка по краю
  g.restore();
  nbChalk(g, [[cx - r*0.80, cy + r*0.05], [cx - r*0.2, cy - r*0.03], [cx + r*0.82, cy + r*0.04]], 2.3, H.cut, 0.85);   // два реза крест-накрест
  nbChalk(g, [[cx + r*0.03, cy - r*0.76], [cx - r*0.03, cy], [cx + r*0.04, cy + r*0.78]], 2.3, H.cut, 0.85);
  for(let i = 0; i < 16; i++){                              // лучи хруста: длинный через один; в сторону Сом — без лучей
    const a = i/16*Math.PI*2 + 0.2;
    if(a > 0.35 && a < 1.25) continue;
    const r0 = r*1.28, r1 = r*(i%2 ? 1.48 : 1.66), j = 0.06*Math.sin(i*2.3);
    nbChalk(g, [[cx + Math.cos(a)*r0, cy + Math.sin(a)*r0], [cx + Math.cos(a + j)*r1, cy + Math.sin(a + j)*r1]], 3, i%2 ? H.gold : H.crust, 0.9);
  }
  // маленькая Сом: кофта, пучок, волосы, лицо, серьги, глаза закрыты, улыбка
  const hx = P.x0 + pw*0.70, hy = P.y0 + ph*0.76, h = m*0.115;
  g.save(); g.beginPath(); g.rect(hx - h*3, hy - h*3, h*6, h*5.55); g.clip();   // плечи: верх овала, низ срезан ровно, как у наклейки
  crayonBlob(g, hx, hy + h*2.75, h*2.0, h*1.5, H.blouse, 0);
  g.restore();
  crayonBlob(g, hx, hy - h*1.5, h*0.5, h*0.44, H.hair, 0);
  crayonBlob(g, hx, hy - h*0.12, h*1.12, h*1.25, H.hair, 0);
  crayonBlob(g, hx, hy + h*0.12, h*0.92, h*1.02, H.skin, 0);
  g.save(); g.lineCap = "round";
  for(const s of [-1, 1]){
    g.globalAlpha = 0.95; g.strokeStyle = H.ring; g.lineWidth = 1.6; g.beginPath(); g.ellipse(hx + s*h*1.08, hy + h*0.85, h*0.2, h*0.26, 0, 0, Math.PI*2); g.stroke();
    g.strokeStyle = H.ink; g.lineWidth = 1.5; g.beginPath(); g.ellipse(hx + s*h*0.40, hy + h*0.02, h*0.22, h*0.18, 0, 0.15*Math.PI, 0.85*Math.PI); g.stroke();
  }
  g.strokeStyle = H.ink; g.lineWidth = 1.5; g.beginPath(); g.ellipse(hx, hy + h*0.44, h*0.34, h*0.28, 0, 0.1*Math.PI, 0.9*Math.PI); g.stroke();
  g.restore();
}
// Разворот без снимков: обложка, две страницы в клетку, пятна масла, сгиб, рисунок Мали. Единицы — CSS px от угла листа.
function nbSpreadPaint(g, N){
  const u = N.u, S = N.sheet, w = (S.x1 - S.x0)/u, h = S.h/u, H = NB_H, mid = w/2, B = 4;
  const rel = P => ({ x0:(P.x0 - S.x0)/u, x1:(P.x1 - S.x0)/u, y0:(P.y0 - S.y0)/u, y1:(P.y1 - S.y0)/u });
  // обложка: низ уходит за край экрана; косой штрих темнее, контур темнее заливки
  const cover = nbRag(0, 0, w, h + 14, 1.5, 0.9);
  g.fillStyle = H.cover; g.fill(cover);
  g.save(); g.clip(cover); g.globalAlpha = 0.3; g.strokeStyle = H.spine; g.lineWidth = 1.6; g.beginPath();
  for(let t = -h; t < w; t += 7){ g.moveTo(t, 0); g.lineTo(t + h*0.55, h + 14); }
  g.stroke(); g.restore();
  g.save(); g.globalAlpha = 0.7; g.strokeStyle = H.spine; g.lineWidth = 1.6; g.lineJoin = "round"; g.stroke(cover); g.restore();
  // страницы
  const pages = [[B, B, mid - B - 0.4, h + 10, H.page, 2.3], [mid + 0.4, B + 0.6, mid - B - 0.4, h + 10, H.page2, 3.9]];
  for(const [x, y, pw, ph, fill, seed] of pages){
    const pg = nbRag(x, y, pw, ph, 1.1, seed);
    g.fillStyle = fill; g.fill(pg);
    g.save(); g.clip(pg);
    g.strokeStyle = H.grid; g.lineWidth = 0.8; g.lineCap = "round";
    g.globalAlpha = 0.55; g.beginPath();                    // клетка: строки ярче, столбцы слабее
    for(let yy = y + 15; yy < h + 2; yy += 13){ g.moveTo(x, yy + 0.6*Math.sin(yy*0.9 + seed)); for(let xx = x + 30; xx <= x + pw + 30; xx += 30) g.lineTo(xx, yy + 0.6*Math.sin(xx*0.05 + yy*0.9 + seed)); }
    g.stroke();
    g.globalAlpha = 0.30; g.beginPath();
    for(let xx = x + 9; xx < x + pw; xx += 13){ g.moveTo(xx + 0.5*Math.sin(xx*0.7 + seed), y); for(let yy = y + 40; yy <= h + 40; yy += 40) g.lineTo(xx + 0.5*Math.sin(yy*0.04 + xx*0.7 + seed), yy); }
    g.stroke();
    g.restore();
    g.save(); g.globalAlpha = 0.55; g.strokeStyle = "#b9a988"; g.lineWidth = 1; g.lineJoin = "round"; g.stroke(pg); g.restore();
  }
  // пятна масла и след от жестянки
  const L = rel(N.left), R = rel(N.right), lw = L.x1 - L.x0, lh = L.y1 - L.y0;
  g.save();
  g.globalAlpha = 0.42; g.fillStyle = H.oil; g.fill(nbBlob(L.x0 + lw*0.26, L.y0 + lh*0.74, 27, 19, 0.16, 1.3));
  g.globalAlpha = 0.5; g.fillStyle = H.oil2; g.fill(nbBlob(L.x0 + lw*0.80, L.y0 + lh*0.10, 13, 9, 0.2, 4.2));
  g.globalAlpha = 0.4; g.fillStyle = H.oil; g.fill(nbBlob(R.x0 + (R.x1 - R.x0)*0.52, h - 13, 20, 11, 0.18, 2.6));
  g.globalAlpha = 0.5; g.strokeStyle = H.stain; g.lineWidth = 1.5; g.stroke(nbBlob(L.x0 + lw*0.22, L.y0 + lh*0.985, 21, 19, 0.05, 5.7));
  g.restore();
  // сгиб: короткие штрихи вдоль корешка
  g.save(); g.globalAlpha = 0.5; g.strokeStyle = H.fold; g.lineWidth = 1; g.lineCap = "round"; g.beginPath();
  for(let yy = B + 3; yy < h + 4; yy += 5){ g.moveTo(mid - 4.5, yy); g.lineTo(mid + 4.5, yy + 3 + Math.sin(yy)); }
  g.moveTo(mid, B); g.lineTo(mid + 0.6, h + 10);
  g.stroke(); g.restore();
  nbMaliCrayon(g, L);
}
let nbSpreadBake = null;             // запечённый разворот: { key, c, M, k }
function nbSpreadGet(N, k){
  const u = N.u, S = N.sheet, w = (S.x1 - S.x0)/u, h = S.h/u, key = [w.toFixed(1), h.toFixed(1), k.toFixed(3)].join("|");
  if(nbSpreadBake && nbSpreadBake.key === key) return nbSpreadBake;
  const M = 4, c = document.createElement("canvas");
  c.width = Math.max(1, Math.ceil((w + 2*M)*k)); c.height = Math.max(1, Math.ceil((h + M)*k));
  const g = c.getContext("2d");
  if(g){ g.setTransform(k, 0, 0, k, M*k, M*k); try{ nbSpreadPaint(g, N); }catch(e){} }
  return (nbSpreadBake = { key, c, M, k });
}
// «23.11» — дата вечера рукой, по часам телефона.
function nbDate(ts){
  const d = ts ? new Date(ts) : null;
  return !d || isNaN(d) ? "" : `${d.getDate()}.${d.getMonth() + 1}`;
}
function nbDrawCrayon(g, sx, sy, G, N){
  const u = G.u, k = u*sx, S = N.sheet, e = nbSpreadGet(N, k);
  g.drawImage(e.c, S.x0*sx - e.M*k, S.y0*sy - e.M*k);
  const pages = nbPages(), pg = pages[Math.min(nbPage, pages.length - 1)];
  // дата вечера — рукой, в верхнем углу левой страницы (слов нет: только число и месяц)
  const date = nbDate(pg.snaps.length ? pg.snaps[0].ts : pg.ts);
  if(date){
    g.save(); g.translate((N.left.x0 + 4*u)*sx, (N.left.y0 + 21*u)*sy); g.rotate(-0.03);
    g.fillStyle = NB_H.ink; g.textAlign = "left"; g.textBaseline = "alphabetic"; g.font = `${(23*k).toFixed(1)}px ${NB_FONT}`; g.fillText(date, 0, 0);
    g.restore();
  }
  const press = nbDrag && !nbDrag.arrow ? nbSnapIndex(nbDrag) : -1;
  pg.snaps.forEach((s, i) => {
    const B = nbCardBox(N, i); if(!B) return;
    postcardMini(g, s, B.x*sx, B.y*sy, B.w*sx, B.h*sy, k, { seed:2.3 + i*1.3, tape:true, rot:press === i ? 0 : NB_TILT[i], press:press === i, shadow:"rgba(70,40,16,0.36)" });
  });
  // «листать» — уголком мелка, только туда, где есть вечер
  const chev = (A, d) => {
    g.save(); g.scale(sx, sy);
    nbChalk(g, [[A.x + d*6*u, A.y - 9*u], [A.x - d*5*u, A.y], [A.x + d*6*u, A.y + 9*u]], 3.2*u, NB_H.ink, 0.85);
    g.restore();
  };
  if(nbPage > 0) chev(N.prev, 1);
  if(nbPage < pages.length - 1) chev(N.next, -1);
}

// Сборка 117: одна строка ярлыком под листом, пока тетрадь не закрыли первый раз (NB.memo).
const NB_MEMO = "Тетрадь помнит вечера сама — запоминать ничего не нужно.";
function nbMemoDraw(g, sx, sy, G, N){
  if(NB.memo || nbAnim < 0.5 || typeof clarityLabel !== "function") return;
  const S = N.sheet, u = G.u;
  clarityLabel(g, sx, sy, G, [NB_MEMO], G.W/2, Math.max(40*u, S.y0 - 30*u), { size:14, max:G.W - 24*u, alpha:Math.min(1, (nbAnim - 0.5)*2) });   // над листом: под ним край экрана
}

// ─────────────────────────── запуск
// Свернула приложение с открытой тетрадью — она закрывается; паузу дальше держит крышка (evening.js).
document.addEventListener("visibilitychange", () => { if(document.hidden) nbClose("hidden"); });
nbLoad();
nbPage = nbPages().length - 1;
