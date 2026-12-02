"use strict";
/* Рамка вечера без гостя — шаг 1 v0 (docs/v0-step1-evening-frame.md).
   Грузится ПОСЛЕ stand.js и только водит его: зажгла лампу → три шарика из миски → три роти на
   стойку → крышка на таву. Своей физики и своих жестов теста здесь нет. Стенд зовёт отсюда
   eveningActive / eveningDown / eveningMove / eveningUp / eveningDraw / eveningUpdate / eveningLive /
   eveningCounterHit / eveningServed / eveningExport — всё под typeof, поэтому без этого
   файла (проверки в Node) и в режиме стенда (?dev=1, «панель стенда» в радио) стенд работает как раньше.
   Правило владелицы 17.11: без украшений — лампа, миска, шарики, крышка, радио и небо здесь плоские
   фигуры в палитре стенда; ни свечения, ни теней, ни звуков. Движение — только то, что что-то сообщает:
   негорящая лампа покачивается (сборка 80) — это вход в игру. Слова — только в радио
   и в одной служебной строке сверху (#live); мелкая подсказка стенда (#hint) в игре спрятана: на
   маленьком телефоне она вместе со строкой ложилась на радио и стойку.
   Гость (guest.js, шаг 2 v0) грузится после этого файла; отсюда его зовут под typeof: guestUpdate,
   guestDraw, guestDrawOver, guestServe, guestWatch, guestReset, guestState, guestExport, guestTook. Без него вечер
   идёт как в шаге 1.
   Тетрадь (notebook.js, шаг 3 v0) грузится после гостя; её зовут так же под typeof: notebookDown / Move / Up,
   notebookUpdate, notebookDrawItem, notebookDraw, notebookSnap, notebookNewEvening, notebookOpen,
   notebookState, notebookExport. Её снимки лежат в том же сохранении (roti_evening.notebook) и вечер
   заново не стирает прошлые вечера. Экран не гаснет, пока лампа горит (eveWakeSync, внизу файла).
   Пёс и ночной кадр (night.js, шаг 4 v0) грузятся последними; их зовут под typeof: nightDogHit, nightServe,
   nightTook, nightUpdate, nightDrawUnder, nightDrawOver, nightDraw, nightReset, nightState, nightExport.
   С ним строка «вечер окончен» пустая: конец вечера показывает ночной кадр.
   Полка и номер вечера (shelf.js, шаг 5 v0) — после ночи; их зовут под typeof: shelfNewEvening, shelfDown, shelfUp,
   shelfUpdate, shelfLive, shelfState, shelfExport. Сохранение несёт n (номер вечера) и shelf.
   ТЕСТО НА ЧАСТЬ ДНЯ (решение 01.12, п. 1; #117): три шарика — запас одной части дня (фазы crayon.js: глубокая ночь,
   утро, день, вечер, ночь). Кончились — тележка закрыта до следующей части дня (или того же часа завтра): крышка
   на таве, открытки на верёвке, миска под крышкой и мелом знак, когда тесто вернётся. Новая часть дня приносит
   свежий запас сама — и на открытой странице, и при запуске. Сохранение несёт day = "дата|фаза" (eveDay). Часов
   нет без crayon.js (проверки в Node) — там прежний круг: ком в ночном кадре начинает следующий вечер сразу. */

const EVE_KEY = "roti_evening", EVE_VERSION = 1, EVE_BALLS = 3;
const EVE_WAKE_IDLE_MS = 5*60*1000; // экран держится включённым столько после последнего касания или события вечера
const EVE_IDLE_HINT_MS = 6000;      // подсказка «шарик в миске» / «накрой крышкой» — только если она стоит
const EVE_LID_ON = 0.6;             // крышка легла, если её середина ближе этой доли радиуса тавы к центру
const EVE_SKY = ["#5b4a55", "#40384a", "#292838", "#14141d"];   // сумерки → вечер → поздний вечер → ночь
const EVE_COUNT = ["ни одного", "один", "два", "три"];
// Негорящая лампа качается (сборка 80, плейтест 17.11 п. 11: тёмный экран 30 с не пускал в игру — отвечала
// только тусклая лампа в углу). Раз в EVE_SWING_EVERY секунд она покачивается сама; любой тап в темноте
// мимо неё (миска, тава, стол) качает её сильнее — глаз идёт к тому, что шевельнулось. Слов нет.
const EVE_SWING_EVERY = 5, EVE_SWING_FIRST = 1.5, EVE_SWING_S = 1.8, EVE_SWING_IDLE = 0.16, EVE_SWING_TAP = 0.34;   // с, с, с, рад, рад

function eveFresh(){ return { v:EVE_VERSION, lamp:false, ballsLeft:EVE_BALLS, rotiDone:0, lid:false, over:false, ball:false }; }
let EVE = eveFresh();
let eveEvents = [];                 // журнал вечера: не вытесняется шлепками из общего gestures (там предел 200)
let eveDev = false;                 // режим стенда: панель видна, рамка вечера не рисуется и не слушает
let eveDrag = null;                 // крышка в руке: {id, x, y, dx, dy} в пикселях холста
let eveIdleAt = 0, eveStage = "", eveRestartArmed = 0;
let eveGuestRaw = null;             // сохранённый гость, пока guest.js ещё не загрузился (он читает это при запуске)
let eveNbRaw = null;                // сохранённая тетрадь, пока notebook.js ещё не загрузился
let eveShelfRaw = null;             // сохранённая полка и номер вечера, пока shelf.js ещё не загрузился
let eveNightRaw = null;             // сохранённые пёс и ночной кадр, пока night.js ещё не загрузился
let eveServePt = null;              // где отпущен роти (client px): гость смотрит, над ним ли
let eveSwing = { a:0, t:0, wait:EVE_SWING_FIRST, n:0 };
let eveDay = null;                  // часть дня, к которой относится запас: "ГГГГ-ММ-ДД|фаза" (ставится лампой и крышкой)
let eveDayFirst = true, eveDayAt = -1e9, eveNod = 0;   // первая сверка после запуска; когда сверяли; знак часа кивает (с)   // качание негорящей лампы: размах, возраст, до следующего, счётчик (для проверок)
const eveRoot = document.documentElement || document.body;
const eveEl = id => document.getElementById(id);

function eveningActive(){ return !eveDev; }

// ─────────────────────────── сохранение и журнал
function eveLoad(){
  try{
    const s = JSON.parse(localStorage.getItem(EVE_KEY) || "null");
    if(!s || s.v !== EVE_VERSION) return;
    const n = (x, max) => Math.max(0, Math.min(max, Math.round(+x) || 0));
    EVE = { v:EVE_VERSION, lamp:!!s.lamp, ballsLeft:n(s.ballsLeft, EVE_BALLS), rotiDone:n(s.rotiDone, EVE_BALLS),
      lid:!!s.lid, over:!!s.over, ball:!!s.ball };
    if(Array.isArray(s.events)) eveEvents = s.events.slice(-80);
    if(s.guest && typeof s.guest === "object") eveGuestRaw = s.guest;
    if(s.notebook && typeof s.notebook === "object") eveNbRaw = s.notebook;
    if(s.night && typeof s.night === "object") eveNightRaw = s.night;
    if(s.shelf && typeof s.shelf === "object") eveShelfRaw = s.shelf;
    // сохранение до сборки «тесто на часть дня» части дня не знает — берём её из времени последней записи
    eveDay = typeof s.day === "string" ? s.day : (EVE.lamp || EVE.over) && s.ts ? eveDayFromTs(s.ts) : null;
  }catch(e){}
}
function eveStageNow(){
  if(!EVE.lamp) return EVE.over ? "over" : "dusk";
  if(!EVE.ball) return "free";
  return dish ? dish.mode : phase === "TABLE" ? "step" + stepNo : "pan";
}
function eveSave(){
  eveStage = eveStageNow();
  const guest = typeof guestState === "function" ? guestState() : eveGuestRaw || undefined;
  const notebook = typeof notebookState === "function" ? notebookState() : eveNbRaw || undefined;
  const night = typeof nightState === "function" ? nightState() : eveNightRaw || undefined;
  const shelf = typeof shelfState === "function" ? shelfState() : eveShelfRaw || undefined;   // полка и номер вечера (shelf.js)
  try{ localStorage.setItem(EVE_KEY, JSON.stringify({ ...EVE, n:shelf ? shelf.n : 1, day:eveDay || undefined, stage:eveStage, events:eveEvents, guest, notebook, night, shelf, ts:new Date().toISOString() })); }catch(e){}
  eveWakeSync();
}
function eveLog(event, extra){
  const row = { event, ballsLeft:EVE.ballsLeft, rotiDone:EVE.rotiDone, ...(extra || {}), ts:new Date().toISOString() };
  eveEvents.push(row); if(eveEvents.length > 80) eveEvents.shift();
  gestures.push({ ...measurementContext(), kind:"evening", ...row });
  if(gestures.length > 200) gestures.shift();
  try{ localStorage.setItem("dough_gestures", JSON.stringify(gestures)); }catch(e){}
  eveIdleAt = performance.now();
  eveSave();
}
function eveningExport(){ return { state:{ ...EVE, stage:eveStageNow(), day:eveDay, closed:eveDayClosed() }, events:eveEvents, guest:typeof guestExport === "function" ? guestExport() : undefined,
  notebook:typeof notebookExport === "function" ? notebookExport() : undefined,
  night:typeof nightExport === "function" ? nightExport() : undefined,
  shelf:typeof shelfExport === "function" ? shelfExport() : undefined }; }

// ─────────────────────────── стенд под рамкой
// Свежий комок на столе (шаг 1). Журнал пробы не трогаем — это не «заново» стенда.
function eveFreshLump(){
  stepNo = 1;
  try{ localStorage.setItem("dough_step", "1"); }catch(e){}
  syncStepButtons(); reset();
}
// Привести стенд к сохранённому вечеру: при запуске, после «начать заново» и при выходе из режима стенда.
// Начатый шарик начинается с комка — узлы листа не сохраняются (принято для v0). Комок лежит на столе,
// на таве пусто — крышка паузы не нужна; остаётся только крышка оконченного вечера.
function eveApply(){
  eveDrag = null;
  if(eveDev){ sheetHidden = false; fryHold = false; return; }
  eveFreshLump();
  if(!EVE.over) EVE.lid = false;
  sheetHidden = !(EVE.lamp && EVE.ball);
  fryHold = EVE.lid;
  eveIdleAt = performance.now();
  eveHintRefresh();
  eveSave();
}
function eveHintRefresh(){ syncStepButtons(); }
function eveSetDev(on){
  eveDev = !!on;
  if(eveRoot && eveRoot.classList) eveRoot.classList.toggle("dev", eveDev);
  const p = eveEl("panel"); if(p) p.hidden = !eveDev;
  const b = eveEl("evPanel"); if(b) b.textContent = eveDev ? "спрятать панель стенда" : "панель стенда";
}

// ─────────────────────────── переходы вечера
function eveLight(){
  if(EVE.lamp || EVE.over) return;
  EVE.lamp = true; if(eveDayOn()) eveDay = eveDayKey();   // запас начат в этой части дня
  eveLog("lamp");
  eveTakeBall();                    // первый шарик ложится на стол сам
}
function eveTakeBall(){
  if(!EVE.lamp || EVE.ball || EVE.lid || EVE.over || EVE.ballsLeft <= 0) return false;
  EVE.ballsLeft--; EVE.ball = true;
  eveFreshLump(); sheetHidden = false;
  eveLog("ball"); eveHintRefresh();
  return true;
}
// Стенд зовёт это, когда нарезанный роти отпущен над стойкой (после своего serveDish()).
function eveningServed(){
  // Гость смотрит первым, до сброса стенда: ему нужен хруст поданного роти и место, где его отпустили.
  // Не ей — может быть, псу (night.js): роти отпущен над ним, внизу экрана.
  const to = (typeof guestServe === "function" ? guestServe(eveServePt) : null) || (typeof nightServe === "function" ? nightServe(eveServePt) : null)
    || (typeof nightServeCounter === "function" ? nightServeCounter() : null);   // сборка 118: пёс ждёт — роти над пустой стойкой его
  if(typeof notebookSnap === "function") notebookSnap(to || "counter");   // снимок в тетрадь — тоже до сброса: роти ещё цел
  EVE.rotiDone = Math.min(EVE_BALLS, EVE.rotiDone + 1); EVE.ball = false;
  eveFreshLump(); sheetHidden = true;
  if(!to && typeof guestWatch === "function") guestWatch(eveServePt);     // роти унесли мимо неё на стойку — она поворачивает голову вслед
  eveLog("serve", to ? { to } : undefined); eveHintRefresh();
}
function eveSwingStart(a){ eveSwing.a = a; eveSwing.t = 0; eveSwing.wait = EVE_SWING_EVERY; eveSwing.n++; }
// Угол лампы на шнуре, радианы: два с половиной качания, затухая. 0 — висит прямо.
function eveLampAngle(){
  const u = eveSwing.t/EVE_SWING_S;
  return eveSwing.a > 0 && u < 1 ? eveSwing.a*Math.sin(u*Math.PI*5)*(1 - u)*(1 - u) : 0;
}
function eveSwingUpdate(dt){
  if(EVE.lamp || EVE.over){ eveSwing.a = 0; eveSwing.wait = EVE_SWING_FIRST; return; }
  eveSwing.t += dt; eveSwing.wait -= dt;
  if(eveSwing.wait <= 0) eveSwingStart(EVE_SWING_IDLE);
}
function eveLidHome(){ return EVE.lamp && !EVE.over && !EVE.lid && !EVE.ball && EVE.ballsLeft === 0; }
function eveLidEnd(){
  EVE.lid = true; EVE.over = true; EVE.lamp = false; fryHold = true;
  if(eveDayOn()) eveDay = eveDayKey();                    // запас потрачен в этой части дня: тесто вернётся в следующей
  eveLog("lid-end", eveDay ? { day:eveDay } : undefined); eveHintRefresh();
}
// Пауза нужна, только когда на таве что-то жарится: пустую таву накрывать незачем, а в конце вечера
// (крышка ждёт на столе) крышка на таве читалась бы как «закрыто».
function eveFrying(){ return EVE.ball && phase === "PAN"; }
function eveLidPause(){
  if(eveDev || !EVE.lamp || EVE.over || EVE.lid || !eveFrying()) return;
  eveDrag = null;
  EVE.lid = true; fryHold = true;
  eveLog("lid-pause"); eveHintRefresh();
}
function eveLidOff(){
  EVE.lid = false; fryHold = false;
  eveLog("lid-off"); eveHintRefresh();
}
// from: "lump" — ком в ночном кадре (без часов), "day" — пришла новая часть дня, "radio" — тот же запас сначала.
// Тетради и полке новая часть дня — то же, что ком: следующий вечер (страница закрыта, номер n растёт).
function eveNewEvening(from){
  const wasOver = EVE.over, as = from === "day" ? "lump" : from, was = eveDay;
  if(typeof notebookNewEvening === "function") notebookNewEvening(as, wasOver);
  if(typeof shelfNewEvening === "function") shelfNewEvening(as, wasOver);   // до сброса гостьи: полке нужны вчерашние ответы
  EVE = eveFresh();
  if(from !== "radio") eveDay = null;                      // радио начинает тот же запас: часть дня остаётся его
  eveGuestRaw = null; eveNightRaw = null;
  if(typeof guestReset === "function") guestReset();
  if(typeof nightReset === "function") nightReset();
  eveLog("restart", from === "day" ? { from, was, now:eveDayKey() } : { from });
  eveApply();
}

// ─────────────────────────── тесто на часть дня (решение 01.12, п. 1; #117)
// Часы — crayon.js (crayonHour с ?h=, crayonPhaseOf). Без него (проверки в Node) часов нет и всё по-старому.
const EVE_DAY_CHECK_MS = 1000;      // как часто сверять часть дня на открытой странице
const EVE_NOD_S = 0.9;              // касание закрытой тележки: знак часа кивает
function eveDayOn(){ return typeof crayonPhaseOf === "function" && typeof crayonHour === "function"; }
function eveDayKeyAt(d, h){ const z = n => String(n).padStart(2, "0"); return `${d.getFullYear()}-${z(d.getMonth() + 1)}-${z(d.getDate())}|${crayonPhaseOf(h)}`; }
function eveDayKey(){ return eveDayOn() ? eveDayKeyAt(new Date(), crayonHour()) : null; }
function eveDayFromTs(ts){ const d = new Date(ts); return eveDayOn() && isFinite(d.getTime()) ? eveDayKeyAt(d, d.getHours() + d.getMinutes()/60) : null; }
// Тележка закрыта: запас этой части дня потрачен. Пока так — миска под крышкой, тесто не приходит.
function eveDayClosed(){ return eveDayOn() && EVE.over && !!eveDay && eveDay === eveDayKey(); }
// Какая часть дня принесёт тесто: следующая за нынешней.
function eveDayNextPhase(){ const k = eveDayKey(); return k && typeof crayonNextPhase === "function" ? crayonNextPhase(k.split("|")[1]) : null; }
// Сверка части дня (eveningUpdate, раз в секунду). При запуске свежий запас приходит, если сохранённый — из другой
// части дня (потрачен или брошен на середине: начатый шарик после перезагрузки и так начинается с кома). На открытой
// странице — только когда тележка закрыта: смена часа посреди роти руки не прерывает (решение 23.11). Тетрадь,
// открытка, радио или крышка в руке — подождать: новая часть дня не выдёргивает страницу из-под пальца.
function eveDaySync(){
  if(!eveDayOn() || eveDev) return;
  const now = performance.now(), first = eveDayFirst;
  if(!first && now - eveDayAt < EVE_DAY_CHECK_MS) return;
  eveDayFirst = false; eveDayAt = now;
  const key = eveDayKey();
  if(!EVE.over){
    if(!EVE.lamp) return;
    if(!eveDay){ eveDay = key; return; }                   // начатый запас без записи части дня: он этой части
    if(!first || eveDay === key) return;
  } else if(eveDay === key) return;
  const sheet = eveEl("radioSheet");
  if(!first && (eveDrag || (sheet && !sheet.hidden) || (typeof notebookOpen === "function" && notebookOpen()) || (typeof postcardOpen === "function" && postcardOpen()))) return;
  eveNewEvening("day");
}

// ─────────────────────────── раскладка (пиксели холста)
// Всё считается от тавы и рабочей зоны стенда: над тавой — небо и стойка, под тестом — миска.
function eveGeo(){
  const W = cv.width, H = cv.height, r = cv.getBoundingClientRect(), u = W / Math.max(1, r.width);
  const pan = { x:prX(panC.x, panC.y), y:prY(panC.x, panC.y) };
  const wz = zone("work"), work = { x:prX(wz.cx, wz.cy), y:prY(wz.cx, wz.cy) };
  const A = Math.max(72*u, pan.y - PAN_R*TILT*1.16);       // свободная полоса над тавой
  const sky = { y0:0, y1:A*0.50 };
  // Стойка: 30 % полосы; на низком экране (полоса уже 300 px) тоньше, до 40 px — место над ней нужно
  // гостье (шаг 2: на 375×667 её рамка была 100×91 px). Нижний край стойки не двигается.
  const chOld = A >= 300*u ? A*0.30 : Math.min(A*0.30, Math.max(40*u, A*0.30 - (300*u - A)*0.55));
  // Одной рукой (#114, #116): стойка низкая — борт тика 30–44 px вместо плиты в четверть экрана (на 390×844 было
  // 95 px, стало 43). Нижний край по-прежнему на месте; освободившаяся высота — месту и гостье, над ними навес.
  const ch = Math.min(chOld, Math.max(30*u, Math.min(44*u, A*0.135)));
  const counter = { x0:W*0.04, x1:W*0.96, y0:A*0.92 - ch, y1:A*0.92 };
  // Навес тележки: полосы во всю ширину у верхнего края, зубцы вниз (crayon.js рисует; в прежнем облике его нет).
  // В альбоме (900×420, 844×390) полоса над тавой — всего 72 px, и навес в 22 px с зубцами закрывал место и абажур
  // лампы: там навес — узкая кромка у самого верха (≈10 px с зубцами), полосы уже, зубцы глубже — чтобы читался
  // навесом, а не бордюром. Низ навеса выше абажура (верх абажура — lamp.y − lamp.s). Портрет не меняется.
  const wide = W > H;
  const ah = wide ? Math.max(6*u, Math.min(10*u, A*0.09)) : Math.max(22*u, Math.min(46*u, A*0.145));
  const awn = wide ? { y1:ah, drop:ah*0.45, n:Math.max(5, Math.round(W/(30*u))) } : { y1:ah, drop:ah*0.24, n:Math.max(5, Math.round(W/(44*u))) };
  const ls = Math.max(12*u, Math.min(22*u, A*0.10));
  const lamp = { x:W - 46*u, y:A*0.34, s:ls, hit:Math.max(36*u, ls*1.9) };
  const radio = { x0:counter.x0 + 8*u, y1:counter.y0 + 3*u, w:40*u, h:24*u };
  radio.y0 = radio.y1 - radio.h; radio.x = radio.x0 + radio.w/2; radio.y = radio.y0 + radio.h/2; radio.hit = 32*u;
  // сборка 105: миска на 24 px выше — нижний её край попадал в полосу «домой» айфона (нижние 34 pt)
  // Одной рукой (#116): на коротком портретном экране (Safari с панелями 390×664, iPhone SE 375×548 — кадр шире 1 : 1,76) полоски
  // «домой» под страницей нет (под ней панель Safari или кнопка SE) — миска на 30 px ниже, из-под растянутого листа.
  const short = H > W ? Math.max(0, Math.min(1, (1.76 - H/W)/0.06)) : 0;   // только портрет: в альбоме миска на прежнем месте
  const bowl = { x:work.x, y:H - (64 - 30*short)*u, rx:62*u, ry:24*u };
  const lidR = PAN_R*1.08;                              // крышка закрывает плиту с бортом: ни лист, ни маргарин из-под неё не торчат
  const lump = { x:work.x, y:work.y, r:34*u };
  // Тетрадь лежит на столе справа от миски, под большим пальцем (была у радио на стойке, 190 px от верха).
  const note = { w:44*u, h:30*u, x:Math.min(W - 40*u, bowl.x + bowl.rx + 46*u), y:bowl.y - 3*u };
  return { W, H, u, pan, work, A, sky, counter, lamp, radio, bowl, lidR, lump, awn, note };
}
function evePt(cx, cy){
  const r = cv.getBoundingClientRect();
  return { x:(cx - r.left)*cv.width/Math.max(1, r.width), y:(cy - r.top)*cv.height/Math.max(1, r.height) };
}
function eveInEllipse(p, c, rx, ry){ const a = (p.x - c.x)/rx, b = (p.y - c.y)/ry; return a*a + b*b <= 1; }
function eveLidAt(G){
  if(eveDrag) return { x:eveDrag.x, y:eveDrag.y };
  if(EVE.lid) return G.pan;
  if(eveLidHome()) return G.work;
  return null;
}
function eveOverPan(G, p){ return eveInEllipse(p, G.pan, PAN_R*EVE_LID_ON, PAN_R*TILT*EVE_LID_ON); }
// Стойка: роти подан, если палец отпущен выше нижнего края стойки — или над псом (night.js), когда он берёт.
function eveningCounterHit(client){
  eveServePt = client;
  if(eveDev) return false;
  return evePt(client.x, client.y).y <= eveGeo().counter.y1 || (typeof nightDogHit === "function" && nightDogHit(client));
}
// Где что лежит, в CSS px окна — для проверок касаниями.
function eveningSpots(){
  const G = eveGeo(), r = cv.getBoundingClientRect(), k = r.width/cv.width, ky = r.height/cv.height;
  const c = p => ({ x:r.left + p.x*k, y:r.top + p.y*ky });
  const lid = eveLidAt(G);
  // counter — куда вести ПАЛЕЦ, чтобы роти лёг на стойку: роти в руке идёт впереди пальца (stand.js: serveAim),
  // поэтому палец останавливается ниже самой стойки. counterMid — середина стойки на экране; serveLine — ниже этой
  // высоты пальца роти до стойки ещё не донесён (прицел у её нижнего края).
  const cm = c({ x:(G.counter.x0 + G.counter.x1)/2, y:(G.counter.y0 + G.counter.y1)/2 }), cb = r.top + G.counter.y1*ky;
  const fy = y => typeof serveFingerY === "function" ? serveFingerY(y) : y;
  return { lamp:c(G.lamp), radio:c(G.radio), bowl:c(G.bowl), pan:c(G.pan), work:c(G.work), lump:c(G.lump),
    counter:{ x:cm.x, y:fy(cm.y) }, counterMid:cm, serveLine:fy(cb), counterTop:r.top + G.counter.y0*ky, awning:r.top + (G.awn.y1 + G.awn.drop)*ky,
    counterBottom:cb, lid:lid ? c(lid) : null, lidHome:eveLidHome(), panR:PAN_R*k,
    swing:+eveLampAngle().toFixed(4), swings:eveSwing.n };
}

// ─────────────────────────── ввод (стенд зовёт первым; true — касание забрано)
function eveningDown(id, cx, cy, t){
  if(eveDev) return false;
  eveIdleAt = performance.now();                           // трогает экран — значит, не стоит: подсказка простоя ждёт
  if(!eveWake) eveWakeSync();                              // вернулась после долгого простоя — экран снова держится
  const sheet = eveEl("radioSheet");
  if(sheet && !sheet.hidden) return true;
  if(typeof postcardOpen === "function" && postcardOpen()) return true;             // карточка роти открыта (postcard.js): тележка молчит
  if(typeof notebookDown === "function" && notebookDown(id, cx, cy)) return true;   // тетрадь: открыта — забирает всё; закрыта — своё место рядом с радио
  const G = eveGeo(), p = evePt(cx, cy);
  if(Math.hypot(p.x - G.radio.x, p.y - G.radio.y) <= G.radio.hit){ eveRadio(true); return true; }
  if(typeof shelfDown === "function" && shelfDown(id, cx, cy)) return true;         // банка на полке (shelf.js)
  if(EVE.over){
    if(typeof postcardDown === "function" && postcardDown(id, cx, cy)) return true; // ночной кадр: тап по снимку — карточка роти (postcard.js)
    if(eveDayOn()){                                        // тележка закрыта до следующей части дня: миска и знак только кивают
      const S = eveDaySign(G);
      if(eveInEllipse(p, G.bowl, G.bowl.rx*1.15, G.bowl.ry*1.6) || Math.hypot(p.x - S.x, p.y - S.y) <= S.r*1.8){ eveNod = EVE_NOD_S; eveLog("closed-tap", { day:eveDay }); }
      if(typeof clarityClosedTap === "function") clarityClosedTap();   // сборка 118: любое касание закрытой тележки — ярлык «когда новое тесто»
      return true;
    }
    if(eveInEllipse(p, G.lump, G.lump.r*1.5, G.lump.r*1.5)) eveNewEvening("lump");
    return true;
  }
  if(!EVE.lamp){                                           // до лампы стол на жесты не отвечает
    // сборка 105: вечер начинает и касание миски с тестом — она под большим пальцем, а лампа в верхнем углу
    // (решение 23.11: экран стоя, одной рукой; в верхних углах ничего важного). Лампа работает как раньше.
    if(Math.hypot(p.x - G.lamp.x, p.y - G.lamp.y) <= G.lamp.hit || eveInEllipse(p, G.bowl, G.bowl.rx*1.15, G.bowl.ry*1.6)) eveLight();
    else eveSwingStart(EVE_SWING_TAP);                     // тап в темноте: лампа качнулась — «начни с меня»
    return true;
  }
  if(typeof clarityGoalTap === "function" && clarityGoalTap(G, p)) return true;   // сборка 121: облако Сом или лампа — вывеска цели снова
  const lid = eveLidAt(G);
  if(lid && !eveDrag && eveInEllipse(p, lid, G.lidR, G.lidR*TILT)){
    eveDrag = { id, x:lid.x, y:lid.y, dx:lid.x - p.x, dy:lid.y - p.y };
    return true;
  }
  if(EVE.lid || eveDrag) return true;                      // тава под крышкой: всё ждёт, пока крышку не снимут
  if(!EVE.ball){                                           // стол свободен: отвечает только миска
    if(eveInEllipse(p, G.bowl, G.bowl.rx*1.15, G.bowl.ry*1.6)) eveTakeBall();
    return true;
  }
  return false;                                            // шарик в работе: жесты — стенду, миска молчит
}
function eveningMove(id, cx, cy, t){
  if(typeof notebookMove === "function" && notebookMove(id, cx, cy)) return true;
  if(!eveDrag || eveDrag.id !== id) return false;
  const p = evePt(cx, cy);
  eveDrag.x = p.x + eveDrag.dx; eveDrag.y = p.y + eveDrag.dy;
  return true;
}
function eveningUp(id, cx, cy, t, cancel){
  if(typeof notebookUp === "function" && notebookUp(id, cx, cy, cancel)) return true;
  if(typeof postcardUp === "function" && postcardUp(id, cx, cy, cancel)) return true;
  if(typeof shelfUp === "function" && shelfUp(id, cx, cy, cancel)) return true;
  if(!eveDrag || eveDrag.id !== id) return false;
  if(Number.isFinite(cx) && Number.isFinite(cy)){ const p = evePt(cx, cy); eveDrag.x = p.x + eveDrag.dx; eveDrag.y = p.y + eveDrag.dy; }
  const G = eveGeo(), on = eveOverPan(G, eveDrag), wasOn = EVE.lid;
  eveDrag = null;
  if(cancel) return true;                                  // отменённое касание: крышка остаётся, где была
  if(!wasOn && on) eveLidEnd();                            // конец вечера: крышка с стола легла на таву
  else if(wasOn && !on) eveLidOff();                       // пауза снята: крышку унесли в сторону
  return true;
}

// ─────────────────────────── радио: единственное место со словами
function eveRadio(open){
  const sheet = eveEl("radioSheet"); if(!sheet) return;
  sheet.hidden = !open;
  eveRestartArmed = 0;
  const rb = eveEl("evRestart"); if(rb) rb.textContent = "начать заново";
  const bd = eveEl("evBuild"); if(bd) bd.textContent = "сборка " + BUILD.split("·").pop().trim() + " · " + BUILD.split("·")[0].trim();
  if(open) eveLog("radio");
}
function eveBind(id, fn){ const el = eveEl(id); if(el) el.addEventListener("click", fn); }
eveBind("radioSheet", e => { if(e && e.target && e.target.id === "radioSheet") eveRadio(false); });
eveBind("evClose", () => eveRadio(false));
eveBind("radioBtn", () => eveRadio(true));
eveBind("evRestart", () => {
  // Второе нажатие подтверждает: одно случайное касание не должно стирать вечер.
  if(!eveRestartArmed){ eveRestartArmed = 1; const b = eveEl("evRestart"); if(b) b.textContent = "точно заново? нажми ещё раз"; return; }
  eveRadio(false);
  if(eveDev) eveSetDev(false);
  eveNewEvening("radio");
});
eveBind("evPanel", () => {
  eveRadio(false);
  eveSetDev(!eveDev);
  eveApply();
  if(typeof resize === "function") resize();
});
eveBind("evLog", async () => {
  const b = eveEl("evLog"), r = await copyPlayLog();
  if(b){ b.textContent = r.ok ? `скопировано (${r.n})` : "не скопировалось"; setTimeout(() => { b.textContent = "скопировать журнал"; }, 1800); }
});

// ─────────────────────────── служебная строка сверху
// Стенд зовёт это каждый кадр со своей строкой (cur). null — оставить её как есть; иначе — наши слова.
// Сборка 80: слова игры пишет сам стенд — одна короткая строка, подсказка гаснет после первого удачного
// жеста (stand.js: tip/learn). Здесь остались только слова рамки (крышка, миска) и замена двух строк
// прибора стенда про кнопки, которых в игре нет («сейчас порвётся», «заново»).
const EVE_WORDS = [
  ["порвался без", "порвался — неси на таву"],
  ["лист уже порван", "порван — неси на таву"],
];
function eveningLive(cur){
  if(eveDev) return null;
  if(typeof notebookOpen === "function" && notebookOpen()) return "";   // в тетради слов нет
  if(EVE.over) return typeof nightDraw === "function" ? "" : `вечер окончен · ${EVE_COUNT[EVE.rotiDone] || EVE.rotiDone} роти`;   // с night.js конец вечера — ночной кадр, без слов
  if(!EVE.lamp) return "";
  if(EVE.lid) return "крышка — сдвинь её в сторону";
  const idle = performance.now() - eveIdleAt > EVE_IDLE_HINT_MS;
  // #118: в облике мелками миску и крышку показывает кольцо (eveRingAt, через 2,5 с) — слова через 6 с простоя
  // там не пишутся; жарку и нарезку показывает рисунок (cues.js), и строки о них тоже молчат. В прежнем облике
  // и в проверках Node (cues.js там нет) слова остаются; в режиме стенда строки стенда никто не трогает.
  const quiet = typeof cueWordless === "function" && cueWordless();
  if(!EVE.ball) return !idle || quiet ? "" : EVE.ballsLeft > 0 ? "следующий шарик — в миске" : "накрой таву крышкой";
  const m = typeof cur === "string" ? cur : "";
  if(typeof shelfLive === "function"){ const s = shelfLive(m); if(s) return s; }   // варенье в руке; бананов нет
  for(const [from, to] of EVE_WORDS) if(m.startsWith(from)) return to;
  if(quiet && cueQuiet(m)) return "";
  return null;
}

// ─────────────────────────── «тронь здесь» без слов (сборка 105)
// Кольцо мелком, как в макете H: показывает, чего ждёт тележка, когда игрок стоит дольше EVE_RING_MS.
// Лампа не горит — кольцо у миски (с неё вечер и начинается); стол свободен — миска; шарики кончились —
// крышка и стрелка к таве; вечер окончен — ком теста (следующий вечер). Во время жеста и в тетради кольца нет.
const EVE_RING_MS = 2500;
function eveRingAt(G){
  if(eveDev || eveDrag || (typeof notebookOpen === "function" && notebookOpen()) || (typeof postcardOpen === "function" && postcardOpen())) return null;   // сборка 110: и под открыткой роти кольца нет
  const sheet = eveEl("radioSheet"); if(sheet && !sheet.hidden) return null;
  if(performance.now() - eveIdleAt < EVE_RING_MS) return null;
  const B = G.bowl, bowl = { x:B.x, y:B.y, rx:B.rx*1.22, ry:B.ry*1.75 };
  if(EVE.over) return eveDayOn() ? null : { x:G.lump.x, y:G.lump.y, rx:G.lump.r*1.55, ry:G.lump.r*1.3 };   // закрытая тележка ничего не ждёт
  if(!EVE.lamp) return bowl;
  if(EVE.lid || EVE.ball) return null;
  if(EVE.ballsLeft > 0) return bowl;
  const lid = eveLidAt(G);
  return lid ? { x:lid.x, y:lid.y, rx:G.lidR*0.34, ry:G.lidR*TILT*0.34, to:{ x:G.pan.x, y:G.pan.y + PAN_R*TILT*0.55 } } : null;
}
function eveRingDraw(g, sx, sy, R, u){
  const t = performance.now()/1000, k = 1 + 0.045*Math.sin(t*2.2), n = 48;
  g.save(); g.strokeStyle = "#fff6dc"; g.lineCap = "round"; g.lineJoin = "round";
  g.lineWidth = Math.max(1.5, 2.6*u*sx); g.globalAlpha = 0.6 + 0.3*Math.sin(t*2.2);
  g.beginPath();
  for(let i=0;i<=n;i++){
    const a = i/n*Math.PI*2, w = k*(1 + 0.03*Math.sin(a*5 + 1.3)), x = (R.x + Math.cos(a)*R.rx*w)*sx, y = (R.y + Math.sin(a)*R.ry*w)*sy;
    i ? g.lineTo(x, y) : g.moveTo(x, y);
  }
  g.stroke();
  if(R.to){                                                // стрелка: куда нести
    const x0 = R.x*sx, y0 = (R.y - R.ry*1.5)*sy, x1 = R.to.x*sx, y1 = R.to.y*sy, h = 9*u*sx;
    g.setLineDash([6*u*sx, 7*u*sx]); g.beginPath(); g.moveTo(x0, y0); g.lineTo(x1, y1 + h); g.stroke(); g.setLineDash([]);
    g.beginPath(); g.moveTo(x1 - h*0.8, y1 + h*1.1); g.lineTo(x1, y1); g.lineTo(x1 + h*0.8, y1 + h*1.1); g.stroke();
  }
  g.restore();
}

// ─────────────────────────── знак часа мелом (закрытая тележка)
// Над миской под крышкой — рисунок той части дня, что принесёт тесто: восход (утро), солнце с лучами (день),
// закат в воду (вечер), месяц (ночь), месяц со звёздами (глубокая ночь). Без цифр и слов (решение 19.09).
// От крышки миски к знаку — пунктир мелком, как стрелка кольца «тронь здесь»: «миска откроется тогда».
function eveDaySign(G){ const r = G.lump.r*0.9; return { x:G.bowl.x, y:G.bowl.y - G.bowl.ry - r*2.1, r }; }
function eveDaySignDraw(g, sx, sy, G, CR){
  const ph = eveDayNextPhase(); if(!ph) return;
  const S = eveDaySign(G), u = G.u, r = S.r;
  const ink = CR && typeof CRAYON_PH !== "undefined" && CRAYON_PH[crayonPhase] && crayonPhase !== "morning" && crayonPhase !== "day" ? CRAYON_PH[crayonPhase].ink : CR ? "#3a2a24" : "#f3e6c8";
  const sun = "#e9c25a", eve = "#e9733a", moon = "#f3e6c8";
  const nod = eveNod > 0 ? 0.22*Math.sin((1 - eveNod/EVE_NOD_S)*Math.PI*3)*(eveNod/EVE_NOD_S) : 0;
  const X = (dx, dy) => (S.x + dx*Math.cos(nod) - dy*Math.sin(nod))*sx, Y = (dx, dy) => (S.y + dx*Math.sin(nod) + dy*Math.cos(nod))*sy;
  const line = (pts, w, col, a) => { g.globalAlpha = a == null ? 0.85 : a; g.strokeStyle = col || ink; g.lineWidth = Math.max(1.2, w*u*sx); g.beginPath();
    pts.forEach(([a1, b1], i) => i ? g.lineTo(X(a1, b1), Y(a1, b1)) : g.moveTo(X(a1, b1), Y(a1, b1))); g.stroke(); };
  const blob = (dx, dy, rr, col) => { g.globalAlpha = 1;
    if(CR && typeof crayonBlob === "function") crayonBlob(g, X(dx, dy), Y(dx, dy), rr*sx, rr*sy, col);
    else { g.fillStyle = col; g.beginPath(); g.ellipse(X(dx, dy), Y(dx, dy), rr*sx, rr*sy, 0, 0, Math.PI*2); g.fill(); } };
  const rays = (n, a0, a1, r0, r1) => { for(let i=0;i<n;i++){ const a = a0 + (a1 - a0)*(n > 1 ? i/(n - 1) : 0.5); line([[Math.cos(a)*r0, Math.sin(a)*r0], [Math.cos(a)*r1, Math.sin(a)*r1]], 2.4); } };
  const horizon = dy => line([[-r*1.55, dy], [-r*0.5, dy + r*0.04], [r*0.4, dy - r*0.03], [r*1.55, dy]], 2.6);
  g.save(); g.lineCap = "round"; g.lineJoin = "round";
  // пунктир от крышки миски к знаку
  if(typeof g.setLineDash === "function"){ g.setLineDash([5*u*sx, 6*u*sx]); g.globalAlpha = 0.55; g.strokeStyle = ink; g.lineWidth = Math.max(1, 2*u*sx);
    g.beginPath(); g.moveTo(S.x*sx, (G.bowl.y - G.bowl.ry*0.9)*sy); g.lineTo(S.x*sx, (S.y + r*1.15)*sy); g.stroke(); g.setLineDash([]); }
  if(ph === "day"){ blob(0, 0, r*0.62, sun); rays(9, 0, Math.PI*2*8/9, r*0.85, r*1.25); }
  else if(ph === "morning" || ph === "evening"){
    // восход: полсолнца над водой, лучи вверх; закат: полсолнца ниже, тёплое, лучей нет — над водой лишь край
    const dy = ph === "morning" ? r*0.25 : -r*0.05, R0 = r*0.66;
    g.save(); g.beginPath(); g.rect(-1e4, -1e4, 3e4, Y(0, dy + r*0.12) + 1e4); g.clip();
    blob(0, dy, R0, ph === "morning" ? sun : eve); g.restore();
    if(ph === "morning") rays(5, -Math.PI*0.92, -Math.PI*0.08, R0 + r*0.22, R0 + r*0.6);
    horizon(dy + r*0.12);
    line([[-r*0.9, dy + r*0.42], [-r*0.2, dy + r*0.40]], 2, null, 0.6);   // рябь на воде
    line([[r*0.1, dy + r*0.62], [r*0.8, dy + r*0.60]], 2, null, 0.6);
  } else {
    // месяц: круг без круга со сдвигом — рогами вправо; глубокая ночь — ещё две звезды
    const d = 0.55, y0 = Math.sqrt(1 - d*d/4), t0 = Math.atan2(y0, d/2), n = 24, pts = [];
    for(let i=0;i<=n;i++){ const a = t0 + (2*Math.PI - 2*t0)*i/n; pts.push([Math.cos(a), Math.sin(a)]); }
    for(let i=0;i<=n;i++){ const a = Math.PI + t0 - 2*t0*i/n; pts.push([d + Math.cos(a), Math.sin(a)]); }
    const R0 = r*0.8, rot = -0.35, P = typeof Path2D !== "undefined" ? new Path2D() : null;
    const MX = (a, b) => X(R0*(a*Math.cos(rot) - b*Math.sin(rot)) - r*0.15, R0*(a*Math.sin(rot) + b*Math.cos(rot))), MY = (a, b) => Y(R0*(a*Math.cos(rot) - b*Math.sin(rot)) - r*0.15, R0*(a*Math.sin(rot) + b*Math.cos(rot)));
    if(P){
      pts.forEach(([a, b], i) => i ? P.lineTo(MX(a, b), MY(a, b)) : P.moveTo(MX(a, b), MY(a, b))); P.closePath();
      g.globalAlpha = 1;
      if(CR && typeof crayonFillPath === "function") crayonFillPath(g, P, moon, X(-R0, -R0), Y(-R0, -R0), 2*R0*sx, 2*R0*sy);
      else { g.fillStyle = moon; g.fill(P); }
    }
    const star = (dx, dy, k) => { line([[dx - k, dy], [dx + k, dy]], 2.2); line([[dx, dy - k], [dx, dy + k]], 2.2); };
    star(r*0.95, -r*0.55, r*0.2);
    if(ph === "deep"){ star(r*0.7, r*0.55, r*0.14); star(-r*1.2, -r*0.75, r*0.12); }
  }
  g.restore();
}

// ─────────────────────────── кадр
function eveningUpdate(dt){
  if(eveDev) return;
  if(frameOn) setFrame("");                                // рамы-картинки — прибор стенда; вечер идёт на своём столе
  eveSwingUpdate(dt);
  eveDaySync();                                            // новая часть дня — новый запас теста
  if(eveNod > 0) eveNod = Math.max(0, eveNod - dt);
  if(eveStageNow() !== eveStage) eveSave();                // шаг сменился — сохранить
  if(typeof guestUpdate === "function") guestUpdate(dt);
  if(typeof notebookUpdate === "function") notebookUpdate(dt);
  if(typeof nightUpdate === "function") nightUpdate(dt);
  if(typeof shelfUpdate === "function") shelfUpdate(dt);
  if(eveWake && !eveWakeWanted()) eveWakeSync();           // телефон оставлен на 5 минут — экран отпускается
}
// Нарезанный роти на лотке стойки: квадрат полушириной hw и полувысотой hh (наклон стола), резы — по третям.
function eveCounterRoti(g, sx, sy, x, y, hw, hh, u){
  const K = (key, old) => typeof crayonCol === "function" ? crayonCol(key, old) : old;   // сборка 104: мелком — цвета макета H
  g.fillStyle = K("rotiEdge", "#8a6232"); g.fillRect((x - hw)*sx, (y - hh + Math.max(.5, u))*sy, 2*hw*sx, 2*hh*sy);   // кромка снизу
  if(typeof crayonOn !== "undefined" && crayonOn) crayonRect(g, (x - hw)*sx, (y - hh)*sy, 2*hw*sx, 2*hh*sy, K("roti", "#c9a15a"));
  else { g.fillStyle = "#c9a15a"; g.fillRect((x - hw)*sx, (y - hh)*sy, 2*hw*sx, 2*hh*sy); }
  g.strokeStyle = K("rotiCut", "rgba(92,60,28,.7)"); g.lineWidth = Math.max(1, 0.8*u*sx); g.beginPath();
  for(const k of [-1/3, 1/3]){
    g.moveTo((x + k*2*hw)*sx, (y - hh)*sy); g.lineTo((x + k*2*hw)*sx, (y + hh)*sy);
    g.moveTo((x - hw)*sx, (y + k*2*hh)*sy); g.lineTo((x + hw)*sx, (y + k*2*hh)*sy);
  }
  g.stroke();
}
function eveningDraw(g, sx, sy, layer){
  if(eveDev) return;
  const G = eveGeo(), u = G.u;
  // сборка 104: в облике мелками овалы и прямоугольники — с рваным краем, штрихом и контуром (crayon.js), цвета — K()
  const CR = typeof crayonOn !== "undefined" && crayonOn;
  const K = (key, old) => typeof crayonCol === "function" ? crayonCol(key, old) : old;
  const ell = (c, rx, ry, fill) => { if(CR){ crayonBlob(g, c.x*sx, c.y*sy, Math.max(.5, rx*sx), Math.max(.5, ry*sy), fill); return; } g.fillStyle = fill; g.beginPath(); g.ellipse(c.x*sx, c.y*sy, Math.max(.5, rx*sx), Math.max(.5, ry*sy), 0, 0, Math.PI*2); g.fill(); };
  const box = (x, y, w, h, fill, grain) => { if(CR){ crayonRect(g, x*sx, y*sy, w*sx, h*sy, fill, grain); return; } g.fillStyle = fill; g.fillRect(x*sx, y*sy, w*sx, h*sy); };
  if(layer === 0){
    // небо темнеет с каждым готовым роти; ночь — когда вечер окончен
    // сборка 103: в облике мелками небо и место — картинка макета H для настоящего часа (crayon.js)
    if(!(typeof crayonDrawSky === "function" && crayonDrawSky(g, sx, sy, G)))
      box(0, G.sky.y0, G.W, G.sky.y1 - G.sky.y0, EVE_SKY[EVE.over ? 3 : Math.min(3, EVE.rotiDone)]);
    if(typeof guestDraw === "function") guestDraw(g, sx, sy, G);   // гость за стойкой и полка с подарками — стойка ляжет поверх
    if(typeof crayonAwning === "function") crayonAwning(g, sx, sy, G);   // полосатый навес над местом и гостьей (#114)
    // стойка и готовые роти на ней
    const C = G.counter;
    const CC = typeof crayonCounter === "function" ? crayonCounter() : null;   // сборка 103: тик мелком
    // одной рукой (#114): в облике мелками борт идёт от края до края кадра (по бокам торчала стойка с картинки места),
    // нижняя кромка — корочка, а не чёрная линия
    const cx0 = CR ? -2*u : C.x0, cw = CR ? G.W + 4*u : C.x1 - C.x0;
    box(cx0, C.y0, cw, C.y1 - C.y0, CC ? CC[0] : "#3a2c1e", true);
    box(cx0, C.y0, cw, Math.max(1, 2*u), CC ? CC[1] : "#4a3a24");
    box(cx0, C.y1 - Math.max(1, 2*u), cw, Math.max(1, 2*u), CR ? "rgba(126,60,16,.6)" : "#1d150e");
    const cm = { x:(C.x0 + C.x1)/2, y:(C.y0 + C.y1)/2 }, ry = Math.min(11*u, (C.y1 - C.y0)*0.32);
    const onCounter = EVE.rotiDone - (typeof guestTook === "function" ? guestTook() : 0) - (typeof nightTook === "function" ? nightTook() : 0);   // отданные гостю и псу на стойке не лежат
    // сборка 85: роти уходит на стойку в бумажном лотке — лоток под ним
    // сборка 91 (ревью 18.11, п. 4): роти на лотке квадратный, как весь вечер (был круглой лепёшкой), и нарезан
    // 2+2, как его подали: квадрат в наклоне стола, тонкие линии резов, тонкая тёмная кромка снизу
    // сборка 105: в облике мелками на стойке лежит снимок ТВОЕГО роти (тот же, что в тетради: с его жаркой и
    // сгущёнкой), а не одинаковый значок — значок был золотым, а настоящий роти на доске бледнее
    const mine = CR && typeof notebookEvening === "function" && typeof nbPic === "function" ? notebookEvening().filter(s => s.to === "counter") : [];
    for(let i=0;i<onCounter;i++){
      const x = cm.x + (i - 1)*66*u;
      box(x - 30*u, cm.y - ry*1.25, 60*u, ry*2.5, K("tray", "#e8dcc2"));
      const im = mine[i] && mine[i].img ? nbPic(mine[i].img) : null;
      if(im && im.width){ const c = im.width*0.08, hw = 26*u, hh = ry*1.08; g.drawImage(im, c, c, im.width - 2*c, im.height - 2*c, (x - hw)*sx, (cm.y - hh)*sy, 2*hw*sx, 2*hh*sy); }
      else eveCounterRoti(g, sx, sy, x, cm.y, 21*u, Math.min(ry*0.95, 21*u*TILT*1.6), u);
    }
    // радио
    const R = G.radio;
    box(R.x0 + R.w*0.78, R.y0 - 9*u, Math.max(1, 1.5*u), 9*u, K("radioAnt", "#8b7f6e"));
    box(R.x0, R.y0, R.w, R.h, K("radio", "#4b4338"));
    ell({ x:R.x0 + R.w*0.30, y:R.y }, R.h*0.30, R.h*0.30, K("radioSpk", "#2a2622"));
    box(R.x0 + R.w*0.58, R.y0 + R.h*0.30, R.w*0.30, R.h*0.16, K("radioDial", "#d98b3a"));
    if(typeof notebookDrawItem === "function") notebookDrawItem(g, sx, sy, G);   // тетрадь рядом с радио
    // миска: сколько шариков осталось
    const B = G.bowl;
    ell(B, B.rx, B.ry, K("bowlRim", "#8b7f6e"));
    ell({ x:B.x, y:B.y - 2*u }, B.rx*0.88, B.ry*0.80, K("bowlIn", "#1d150e"));
    for(let i=0;i<EVE.ballsLeft;i++) ell({ x:B.x + (i - 1)*30*u, y:B.y - 4*u }, 13*u, 12*u, K("ball", "#f0e0b0"));
    if(EVE.over && eveDayOn()){                            // тележка закрыта: пустая миска под крышкой, как тава
      ell({ x:B.x, y:B.y - 3*u }, B.rx*0.97, B.ry*0.92, K("lidRim", "#2a2622"));
      ell({ x:B.x, y:B.y - 5*u }, B.rx*0.90, B.ry*0.78, K("lidTop", "#5d564b"));
      ell({ x:B.x, y:B.y - 5*u - B.ry*0.22 }, B.rx*0.15, B.ry*0.30, K("lidKnob", "#2a2622"));
    }
    if(typeof nightDrawUnder === "function") nightDrawUnder(g, sx, sy, G);   // пёс под тележкой, слева от миски
    return;
  }
  if(typeof guestDrawOver === "function") guestDrawOver(g, sx, sy, G);   // роти несут гостье: она видна поверх него
  if(typeof nightDrawOver === "function") nightDrawOver(g, sx, sy, G);   // и пёс тоже
  // крышка: дома на столе (конец вечера), в руке или на таве
  const lid = eveLidAt(G);
  if(lid){
    ell(lid, G.lidR, G.lidR*TILT, K("lidRim", "#2a2622"));
    ell(lid, G.lidR*0.94, G.lidR*TILT*0.94, K("lidTop", "#5d564b"));
    ell({ x:lid.x, y:lid.y - G.lidR*TILT*0.06 }, G.lidR*0.13, G.lidR*TILT*0.13, K("lidKnob", "#2a2622"));
  }
  // вечер окончен: ком теста на столе — касание начинает следующий вечер. Сборка 94: ком лежит под сумерками
  // вместе со столом (ревью 18.11, п. 6) — яркий шарик при пустой миске читался недоделанным действием.
  if(EVE.over && !eveDayOn()) ell(G.lump, G.lump.r, G.lump.r*0.8, K("lump", "#f0e0b0"));   // с часами кома нет: тесто придёт само
  // лампа не горит — тележка в сумерках: один плоский тёмный слой, без градиента
  // сборка 103: в облике мелками сумерки зависят от часа — днём лампа почти не нужна, ночью без неё темно
  // сборка 105: в облике мелками сумерки ложатся на весь кадр — раньше они начинались с ровной линии посреди неба
  if(!EVE.lamp) box(0, CR ? 0 : G.sky.y1, G.W, G.H - (CR ? 0 : G.sky.y1), `rgba(8,6,10,${typeof crayonDim === "function" ? crayonDim() : 0.55})`);
  // лампа над тележкой
  const L = G.lamp, s = L.s, swing = eveLampAngle();
  g.save();
  if(swing){ g.translate(L.x*sx, 0); g.rotate(swing); g.translate(-L.x*sx, 0); }   // качается на шнуре, вокруг точки подвеса
  box(L.x - Math.max(.5, 0.75*u), 0, Math.max(1, 1.5*u), L.y - s, EVE.lamp ? K("cordOn", "#1d150e") : K("cordOff", "#4b4338"));   // негорящая: шнур виден на тёмном небе
  const shadeCol = EVE.lamp ? K("lampOn", "#d98b3a") : K("lampOff", "#3a342d");
  const bulb = () => ell({ x:L.x, y:L.y + s*0.42 }, s*0.5, s*0.5, EVE.lamp ? K("bulbOn", "#f0c674") : K("bulbOff", "#4b4338"));
  if(CR && typeof crayonQuad === "function" && typeof Path2D !== "undefined"){
    // #114: абажур мелком — тот же раструб на том же месте, но с рваным краем, штрихом и контуром; лампочка
    // выглядывает из-под него (раньше лежала поверх), у шнура — колпачок темнее
    bulb();
    crayonQuad(g, [[-0.45, -1], [0.45, -1], [1.15, 0.15], [-1.15, 0.15]].map(([a, b]) => ({ x:(L.x + s*a)*sx, y:(L.y + s*b)*sy })), shadeCol);
    box(L.x - s*0.22, L.y - s*1.13, s*0.44, s*0.17, EVE.lamp ? "#a8532a" : "#41352f");
  } else {
  g.fillStyle = shadeCol;
  g.beginPath();
  g.moveTo((L.x - s*0.45)*sx, (L.y - s)*sy); g.lineTo((L.x + s*0.45)*sx, (L.y - s)*sy);
  g.lineTo((L.x + s*1.15)*sx, (L.y + s*0.15)*sy); g.lineTo((L.x - s*1.15)*sx, (L.y + s*0.15)*sy);
  g.closePath(); g.fill();
  bulb();
  }
  g.restore();
  if(CR && typeof crayonGlow === "function") crayonGlow(g, sx, sy, G, swing);   // сборка 120: тёплый свет лампы на стойку и Сом (crayon.js)
  if(EVE.over && eveDayOn()) eveDaySignDraw(g, sx, sy, G, CR);   // знак мелом: когда вернётся тесто — поверх сумерек
  { const R = eveRingAt(G); if(R && typeof g.setLineDash === "function") eveRingDraw(g, sx, sy, R, u); }   // «тронь здесь» — поверх сумерек
  if(typeof cueDraw === "function") cueDraw(g, sx, sy, G);            // подсказки без слов: жарка, переворот, нарезка (cues.js, #118)
  if(typeof clarityDraw === "function") clarityDraw(g, sx, sy, G);    // сборка 117: вывеска цели и облако над Сом (clarity.js)
  if(typeof nightDraw === "function") nightDraw(g, sx, sy, G);         // ночной кадр: снимки вечера над стойкой
  if(typeof notebookDraw === "function") notebookDraw(g, sx, sy, G);   // открытая тетрадь — поверх всей сцены
}

// ─────────────────────────── экран не гаснет (Screen Wake Lock)
// Жарка — минуты без касаний, телефон заблокировался бы раньше. Пока лампа горит и страница видна,
// стенд держит экран включённым; свернули — система отпускает сама, вернулись — просим снова;
// вечер окончен — отпускаем. Оставила телефон с зажжённой лампой — через 5 минут без касаний отпускаем
// тоже (жарка одного роти короче); первое касание просит снова.
// Где navigator.wakeLock нет или в нём отказано — ничего не происходит.
let eveWake = null, eveWakeAsk = false;
function eveWakeWanted(){ return !eveDev && EVE.lamp && !EVE.over && !document.hidden && performance.now() - eveIdleAt < EVE_WAKE_IDLE_MS; }
function eveWakeSync(){
  if(!eveWakeWanted()){
    if(eveWake){ const w = eveWake; eveWake = null; try{ w.release(); }catch(e){} }
    return;
  }
  if(eveWake || eveWakeAsk) return;
  const wl = typeof navigator !== "undefined" && navigator ? navigator.wakeLock : null;
  if(!wl || typeof wl.request !== "function") return;
  try{
    const p = wl.request("screen");
    if(!p || typeof p.then !== "function") return;
    eveWakeAsk = true;
    p.then(lock => {
      eveWakeAsk = false;
      if(!lock) return;
      if(!eveWakeWanted()){ try{ lock.release(); }catch(e){} return; }
      eveWake = lock;
      if(typeof lock.addEventListener === "function") lock.addEventListener("release", () => { if(eveWake === lock) eveWake = null; });
    }, () => { eveWakeAsk = false; });
  }catch(e){ eveWakeAsk = false; }
}

// ─────────────────────────── запуск
// Свернула приложение или позвонили — крышка сама ложится на таву, жарка стоит.
document.addEventListener("visibilitychange", () => { if(document.hidden) eveLidPause(); eveWakeSync(); });
{ const s = eveEl("radioSheet"); if(s) s.hidden = true; }
eveLoad();
eveSetDev(/[?&]dev=1(&|$)/.test(String((typeof location !== "undefined" && location.search) || "")));
eveApply();
