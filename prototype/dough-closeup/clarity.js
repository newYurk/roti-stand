"use strict";
/* Сборка 117 — понятность (плейтест владелицы 01.12: «ничего не понятно: кому что нравится, в чём состоит игра,
   чего запоминать, не запоминать, почему она продолжает стоять, когда ей дали»). Решение Claude ⚑ (по её слову).
   Грузится после cues.js, до shape.js; только рисует и ничего не меняет в ходе вечера.
   1. Вывеска цели: бумажный ярлык там, где потом встанет Сом, — «Испеки 3 роти. Тётя Сом любит румяное и
      хрустящее.» Висит с начала вечера, пока из миски не взят первый шарик. (Сборка 124: третья строка — «Какое она
      хочет — смотри в облаке»: заказ у каждого роти свой, guest.js guestOrder.)
   2. Облако над Сом (сама она по-прежнему без слов): пока ждёт — золотое роти с хрустом-лучиками; ответила —
      сердце и банка варенья (хруст) или улыбка и бананы (кивок), то, что ложится на полку; ждёт второе — роти
      и «+1»: видно, зачем она осталась. После второго она машет и уходит (guest.js: guestLeaving).
   3. Ярлык (clarityLabel) — тот же бумажный ярлык, что служебная строка сверху (сборка 105); им же пишет
      тетрадь строку «помнит сама» (notebook.js: nbMemoDraw). */

const CLARITY_FONT = 'Pangolin, "Comic Sans MS", system-ui, sans-serif';
const CLARITY_PAPER = "#f3e6c8", CLARITY_INK = "#3a2a24";

function clarityQuiet(){
  if(typeof eveDev !== "undefined" && eveDev) return true;
  if(typeof notebookOpen === "function" && notebookOpen()) return true;
  if(typeof postcardOpen === "function" && postcardOpen()) return true;
  const sheet = typeof eveEl === "function" ? eveEl("radioSheet") : null;
  return !!(sheet && !sheet.hidden);
}
// Вывеска цели видна: вечер идёт или ждёт лампы, из миски ещё ничего не взято, Сом нет.
function clarityGoalOn(){
  if(clarityQuiet() || typeof EVE === "undefined") return false;
  if(!EVE.over && clarityGoalAgain()) return true;                 // сборка 121: вернули касанием облака Сом или лампы
  if(EVE.over || EVE.ball || EVE.rotiDone > 0 || EVE.ballsLeft < EVE_BALLS) return false;
  return !(typeof GST !== "undefined" && GST.here);
}
// Сборка 121 (свежий глаз 02.12: «табличка цели исчезает от первого касания, и вернуть её нельзя»): касание облака
// над Сом или лампы возвращает вывеску на CLARITY_GOAL_AGAIN_S. evening.js зовёт clarityGoalTap до крышки.
const CLARITY_GOAL_AGAIN_S = 3;
let clarityGoalAt = -1e9;
function clarityGoalAgain(){
  const t = (typeof performance !== "undefined" ? performance.now() : 0) - clarityGoalAt;
  return t >= 0 && t < CLARITY_GOAL_AGAIN_S*1000;
}
function clarityGoalTap(G, p){
  if(clarityQuiet() || typeof EVE === "undefined" || EVE.over || !EVE.lamp) return false;
  const inE = (B, k) => B && ((p.x - B.x)/(B.rx*k))**2 + ((p.y - B.y)/(B.ry*k))**2 <= 1;
  // облако пса — не цель: на коротком экране (375×548) оно лежит у края доски, и касание съедало начало реза
  const hit = inE(clarityLast.bubble, 1.15) || Math.hypot(p.x - G.lamp.x, p.y - G.lamp.y) <= G.lamp.hit;
  if(!hit) return false;
  clarityGoalAt = typeof performance !== "undefined" ? performance.now() : 0;
  if(typeof eveLog === "function") eveLog("goal-again", {});
  return true;
}
// Сборка 121 (свежий глаз 02.12, п. 5: «крышка — зачем, слов «закрываем лавку» нет»): шарики кончились — на крышке
// бумажная табличка «Закрыто», пока её несут и пока она лежит на таве до ночи.
function clarityLidOn(){
  if(clarityQuiet() || typeof EVE === "undefined" || !EVE.lamp || EVE.over || EVE.ball || EVE.ballsLeft > 0) return false;
  return typeof eveLidAt === "function" && !!eveLidAt(eveGeo());
}
// Сборка 118 (свежий глаз: «зачем 3 роти, если Сом берёт два, и кому третье?»): на вывеске — кому каждое.
function clarityGoalLines(){
  return [`Испеки ${typeof EVE_BALLS === "number" ? EVE_BALLS : 3} роти:`, "два — тёте Сом, одно — псу.", "Какое она хочет — смотри в облаке."];
}
// Что сейчас в облаке над Сом: "want" — хочет роти (какое — guestOrder, сборка 124); "more" — хочет ещё одно; "crunch"/"nod" — ответ (угадал заказ / нет); null — облака нет.
function clarityWish(){
  if(clarityQuiet() || typeof GST === "undefined" || !GST.here) return null;
  if(gAnswer > 0){ const a = GST.answers[GST.answers.length - 1]; return a ? a.answer : null; }
  // сборка 123 (свежий глаз 3: «хмурится с кулаком без причины»): пока она стучит или ждёт с кулаком на стойке,
  // в облаке — роти и стрелка переворота: стук — про «переверни», а не про «ты опаздываешь».
  // Только когда стук и правда про переворот: конверт сложен и видимая сторона ещё не дожарена (guestWantsFlip). Стук
  // «теплее» после переворота (новая ступень жарки) и первый стук над раскрытым листом — без стрелки.
  const flipNow = typeof guestWantsFlip === "function" && guestWantsFlip() && typeof envelopeDone === "function" && envelopeDone();
  if(flipNow && ((typeof gKnock !== "undefined" && gKnock > 0) || (typeof guestUrging === "function" && guestUrging()))) return "flip";
  return GST.answers.length ? "more" : "want";
}

// ─────────────────────────── бумажный ярлык (пиксели холста; size — CSS px)
// Ширина строки; где measureText нет (проверки в Node) — оценка по числу букв.
function clarityMeasure(g, t){
  if(typeof g.measureText === "function") return g.measureText(t).width;
  const m = /([\d.]+)px/.exec(g.font || ""); return t.length*(m ? +m[1] : 15)*0.5;
}
function clarityWrap(g, text, max){
  const out = []; let cur = "";
  for(const w of text.split(" ")){
    const t = cur ? cur + " " + w : w;
    if(cur && clarityMeasure(g, t) > max){ out.push(cur); cur = w; } else cur = t;
  }
  if(cur) out.push(cur);
  return out;
}
function clarityLabel(g, sx, sy, G, lines, cx, cy, o){
  o = o || {};
  const u = G.u, k = u*sx, size = (o.size || 15)*k, big = (o.big || o.size || 15)*k, max = (o.max || G.W - 40*u)*sx - 24*k;
  g.save(); g.globalAlpha = o.alpha == null ? 1 : o.alpha;
  const rows = [];
  lines.forEach((t, i) => {
    const f = `${(i === 0 ? big : size).toFixed(1)}px ${CLARITY_FONT}`; g.font = f;
    clarityWrap(g, t, max).forEach(r => rows.push({ t:r, f, h:(i === 0 ? big : size)*1.22 }));
  });
  let w = 0, h = 0;
  rows.forEach(r => { g.font = r.f; w = Math.max(w, clarityMeasure(g, r.t)); h += r.h; });
  const pw = w + 24*k, ph = h + 12*k, x0 = cx*sx - pw/2, y0 = cy*sy - ph/2;
  g.translate(cx*sx, cy*sy); g.rotate(o.rot == null ? -0.012 : o.rot); g.translate(-cx*sx, -cy*sy);
  g.fillStyle = "rgba(58,42,36,0.35)"; clarityRag(g, x0, y0 + 2*k, pw, ph, k); g.fill();
  if(typeof crayonFillPath === "function" && typeof Path2D !== "undefined" && typeof crayonOn !== "undefined" && crayonOn){
    const p = new Path2D(); clarityRag(p, x0, y0, pw, ph, k); crayonFillPath(g, p, CLARITY_PAPER, x0, y0, pw, ph);
  } else { g.fillStyle = CLARITY_PAPER; clarityRag(g, x0, y0, pw, ph, k); g.fill(); }
  g.fillStyle = CLARITY_INK; g.textAlign = "center"; g.textBaseline = "middle";
  let y = y0 + 6*k;
  rows.forEach(r => { g.font = r.f; g.fillText(r.t, cx*sx, y + r.h/2); y += r.h; });
  g.restore();
  return { x0:x0/sx, y0:y0/sy, w:pw/sx, h:ph/sy, rows:rows.length };
}
// Прямоугольник с чуть неровными углами, как у ярлыка служебной строки.
function clarityRag(p, x, y, w, h, k){
  const r = [4, 9, 5, 10].map(v => Math.min(v*k, h/2));
  if(p.beginPath) p.beginPath();
  p.moveTo(x + r[0], y); p.lineTo(x + w - r[1], y); p.quadraticCurveTo(x + w, y, x + w, y + r[1]);
  p.lineTo(x + w, y + h - r[2]); p.quadraticCurveTo(x + w, y + h, x + w - r[2], y + h);
  p.lineTo(x + r[3], y + h); p.quadraticCurveTo(x, y + h, x, y + h - r[3]);
  p.lineTo(x, y + r[0]); p.quadraticCurveTo(x, y, x + r[0], y); p.closePath();
}

// ─────────────────────────── облако над Сом
// Где облако (пиксели холста): справа от её головы, по рамке её картинки (с «села» и наклоном).
function clarityBubbleAt(G){
  const S = guestSlot(G), pic = guestPic() || 1, R = guestPicRect(G, S, pic), u = G.u;
  const rx = 46*u, ry = 33*u;   // 38×28 → 46×33: на телефоне рисунок в облаке был мелким
  if(typeof guestArtReady === "function" && guestArtReady()){   // сборка 119: Сом — картинка Draw Things; облако справа от её головы, не на лице
    const A = guestArtRect(S, pic, R.dy), hx = S.x0 + S.w/2, hy = A.y + A.h*0.13, hr = A.h*0.155;   // сборка 120: полуширина головы с серьгами — 0,155 высоты картинки (было 0,11: облако заходило на щёку)
    const x = Math.min(G.lamp.x - G.lamp.s*1.3 - rx, hx + hr + rx*0.98);
    const y = Math.max((G.awn ? G.awn.y1 + G.awn.drop : 0) + ry + 2*u, hy - ry*0.35);
    return { x, y, rx, ry, head:{ x:hx + hr*0.6, y:hy } };
  }
  const x = Math.min(G.lamp.x - G.lamp.s*1.3 - rx, R.x + R.w*0.80 + rx*0.35);
  const y = Math.max((G.awn ? G.awn.y1 + G.awn.drop : 0) + ry + 2*u, R.y + R.h*0.16);
  return { x, y, rx, ry, head:{ x:R.x + R.w*0.60, y:R.y + R.h*0.34 } };
}
function clarityBlob(g, x, y, rx, ry, fill){
  if(typeof crayonBlob === "function" && typeof crayonOn !== "undefined" && crayonOn) crayonBlob(g, x, y, rx, ry, fill);
  else { g.fillStyle = fill; g.beginPath(); g.ellipse(x, y, Math.max(.5, rx), Math.max(.5, ry), 0, 0, Math.PI*2); g.fill(); }
}
// Облако (пиксели холста; B — где и куда хвостик, wish — что в нём). Общее у Сом и у пса (сборка 118).
// order — какое роти: "soft" — бледное, иначе румяное с лучиками (сборка 124: заказ Сом и то, что она получила).
function clarityCloud(g, sx, sy, G, B, wish, flash, order){
  const u = G.u, k = u*sx;
  const t = typeof performance !== "undefined" ? performance.now()/1000 : 0, bob = Math.sin(t*2.4)*1.5*u;
  const pulse = flash > 0 ? 1 + 0.10*Math.abs(Math.sin(flash*Math.PI*3)) : 1;      // ненарезанный роти ей: облако вздрагивает
  const X = B.x*sx, Y = (B.y + bob)*sy, RX = B.rx*sx*pulse, RY = B.ry*sy*pulse;
  g.save(); g.lineCap = "round"; g.lineJoin = "round";
  // хвостик-кружочки к голове
  for(const [f, r] of [[0.42, 5], [0.70, 3.2]]){
    const px = B.x + (B.head.x - B.x)*f, py = B.y + B.ry*0.6*Math.sign(B.head.y - B.y || 1) + (B.head.y - B.y - B.ry*0.6*Math.sign(B.head.y - B.y || 1))*f;
    clarityBlob(g, px*sx, py*sy, r*k, r*k, "#fbf4e2");
  }
  g.globalAlpha = 0.25; clarityBlob(g, X + 1.5*k, Y + 2.5*k, RX, RY, "#3a2a24"); g.globalAlpha = 1;
  clarityBlob(g, X, Y, RX, RY, "#fbf4e2");
  g.strokeStyle = "rgba(58,42,36,0.55)"; g.lineWidth = Math.max(1, 1.6*k);
  g.beginPath(); g.ellipse(X, Y, RX, RY, 0, 0, Math.PI*2); g.stroke();
  const sc = B.rx/(46*u);                                   // облако пса меньше — рисунок в нём тоже (46 — rx облака Сом, CSS px)
  // сборка 125 (свежий глаз 4: «подсказка переворота нарисована хрустящим значком — кажется, она передумала»): в облаке
  // переворота — роти её заказа (мягкое — бледное), стрелка рядом.
  if(wish === "flip"){ clarityRoti(g, X - 14*k*sc, Y, k*sc*1.15, t, 0, order === "soft"); clarityFlipArrow(g, X + 24*k*sc, Y, 12*k*sc, t); }
  if(wish === "want" || wish === "more") clarityRoti(g, X - (wish === "more" ? 14*k*sc : 0), Y, k*sc*(wish === "more" ? 1.2 : 1.5), t, flash, order === "soft");
  if(wish === "more"){
    g.fillStyle = CLARITY_INK; g.font = `${(18*k*sc).toFixed(1)}px ${CLARITY_FONT}`; g.textAlign = "center"; g.textBaseline = "middle";
    g.fillText("+1", X + 29*k*sc, Y + 1*k);
  }
  // сборка 118 (свежий глаз: «жёлтая штука в облаке — банан, подарок или оценка?»): в облаке только её лицо;
  // подарок не рисуется здесь, а летит от неё на полку (shelf.js, дугой). Хруст — широкая улыбка и сердце, кивок — улыбка.
  // сборка 122 (проверка свежим глазом 2: «румяное и хрустящее» нигде не проверяется): в ответе — КАКОЕ роти она получила.
  // хруст — румяное с лучиками и сердце; кивок — бледное и простая улыбка.
  // сборка 124: «crunch» — угадал её заказ (сердце), «nod» — не угадал (улыбка); роти — то, что она получила (order).
  if(wish === "crunch"){ clarityRoti(g, X - 16*k*sc, Y, k*sc*1.0, t, 0, order === "soft"); clarityHeart(g, X + 21*k*sc, Y + 1*k, 12*k*sc); }
  // сборка 125 (свежий глаз 4: «провал выглядит как успех — улыбка читается как „понравилось“»): не угадал — в облаке
  // роти, которое она ХОТЕЛА, и ровный рот «м-м»: «я просила вот такое». Сердце — только за попадание.
  if(wish === "nod"){ clarityRoti(g, X - 16*k*sc, Y, k*sc*1.0, t, 0, order !== "crunch"); clarityMeh(g, X + 21*k*sc, Y + 1*k, 12*k*sc); }
  g.restore();
  return { ...B, wish };
}
function clarityBubble(g, sx, sy, G){
  const wish = clarityWish(); if(!wish) return null;
  return clarityCloud(g, sx, sy, G, clarityBubbleAt(G), wish, wish === "want" || wish === "more" ? clarityFlashK() : 0, clarityOrder(wish));
}
// Сборка 124: какое роти рисовать в облаке Сом — её заказ, пока ждёт; полученное, пока отвечает.
function clarityOrder(wish){
  if(wish === "want" || wish === "more" || wish === "flip") return typeof guestOrder === "function" ? guestOrder() : "crunch";
  const a = typeof GST !== "undefined" ? GST.answers[GST.answers.length - 1] : null;
  if(a && wish === "nod" && a.want) return a.want;                       // сборка 125: промах — рисуем, что она хотела
  return a && a.got ? a.got : (wish === "crunch" ? "crunch" : "soft");   // старые сохранения без got: как в сборке 122
}
// ─────────────────────────── облако над псом (сборка 118): третье роти — его
// Над его головой, правее, меньше облака Сом. Пока ест — сердце.
function clarityDogWish(){
  if(clarityQuiet() || typeof nightDogBox !== "function" || typeof nightDogPose !== "function") return null;
  if(nightDogPose() === 2) return "dog-eat";
  return typeof nightDogWaiting === "function" && nightDogWaiting() ? "want" : null;
}
function clarityDogAt(G){
  const D = nightDogBox(G), u = G.u, rx = 34*u, ry = 25*u;
  // сборка 119: пёс — картинка Draw Things; облако над его настоящей головой (сидящий выше рамки)
  const A = typeof nightArtReady === "function" && nightArtReady() ? nightArtRect(G, nightDogPose()) : null;
  const head = A ? A.head : { x:D.x0 + D.w*0.84, y:D.y0 + D.h*0.22 }, top = A ? Math.min(D.y0, A.y) : D.y0;
  const x = Math.max(rx + 4*u, Math.min(G.W - rx - 4*u, D.x0 + D.w*0.70)), y = top - ry - 10*u;
  return { x, y, rx, ry, head };
}
function clarityDogCloud(g, sx, sy, G){
  const wish = clarityDogWish(); if(!wish) return null;
  const B = clarityDogAt(G);
  if(wish === "dog-eat"){
    const C = clarityCloud(g, sx, sy, G, B, "none", 0), k = G.u*sx;
    clarityHeart(g, B.x*sx, B.y*sy, 13*k);
    return { ...C, wish };
  }
  return clarityCloud(g, sx, sy, G, B, wish, 0);
}

// ─────────────────────────── ненарезанный роти — к ней (сборка 118)
// Свежий глаз: «понесла целую роти к Сом — ничего не произошло». stand.js зовёт это, когда штрих по ненарезанному роти
// на доске закончился выше нижнего края стойки (пыталась отнести): крест в её облаке мигает — сначала резать.
const CLARITY_FLASH_S = 1.2;
let clarityFlashAt = -1e9;
function clarityUncutTry(client){
  if(typeof GST === "undefined" || !GST.here || typeof eveGeo !== "function" || !client) return false;
  if(evePt(client.x, client.y).y > eveGeo().counter.y1) return false;
  clarityFlashAt = typeof performance !== "undefined" ? performance.now() : 0;
  if(typeof guestLog === "function") guestLog("uncut-try");
  return true;
}
function clarityFlashK(){
  const t = (typeof performance !== "undefined" ? performance.now() : 0) - clarityFlashAt;
  return t >= 0 && t < CLARITY_FLASH_S*1000 ? 1 - t/1000/CLARITY_FLASH_S : 0;
}

// ─────────────────────────── тележка закрыта: когда новое тесто (сборка 118)
// Свежий глаз: «после ночи тупик — ничего не нажимается, закончилась ли игра?». Касание миски, знака часа или пустого
// места ночного кадра (evening.js: eveningDown) — на CLARITY_CLOSED_S бумажный ярлык у миски: когда тесто вернётся.
const CLARITY_CLOSED_S = 2.5;
const CLARITY_WHEN = { deep:"после полуночи", morning:"утром", day:"днём", evening:"вечером", night:"ночью" };
let clarityClosedAt = -1e9;
function clarityClosedTap(){ clarityClosedAt = typeof performance !== "undefined" ? performance.now() : 0; }
function clarityClosedOn(){
  if(clarityQuiet() || typeof EVE === "undefined" || !EVE.over) return false;
  const t = (typeof performance !== "undefined" ? performance.now() : 0) - clarityClosedAt;
  return t >= 0 && t < CLARITY_CLOSED_S*1000;
}
function clarityClosedLines(){
  const ph = typeof eveDayNextPhase === "function" ? eveDayNextPhase() : null;
  const at = ph && typeof CRAYON_START !== "undefined" && CRAYON_START[ph] != null ? CRAYON_START[ph] : null;
  const hh = at == null ? "" : `, с ${Math.floor(at)}:${String(Math.round((at % 1)*60)).padStart(2, "0")}`;
  return ["Тесто кончилось.", ph ? `Новое — ${CLARITY_WHEN[ph] || "потом"}${hh}.` : "Новое — в следующий раз."];
}

// Румяное хрустящее роти: золотой конверт с корочкой и лучиками хруста по бокам.
// pale — бледное роти (ответ «кивок», сборка 122): светлое, без румяных пятен и без лучиков хруста.
function clarityRoti(g, x, y, k, t, flash, pale){
  const h = 10*k, fill = pale ? "#e4cc94" : "#d6a04a", gold = typeof crayonCol === "function" ? crayonCol("roti", "#d9a441") : "#d9a441";
  g.save(); g.translate(x, y); g.rotate(-0.12);
  if(typeof crayonRect === "function" && typeof crayonOn !== "undefined" && crayonOn) crayonRect(g, -h, -h*0.8, 2*h, 1.6*h, fill);
  else { g.fillStyle = fill; g.fillRect(-h, -h*0.8, 2*h, 1.6*h); }
  g.strokeStyle = "#8a4a1c"; g.lineWidth = Math.max(1, 1.8*k); g.strokeRect(-h, -h*0.8, 2*h, 1.6*h);
  g.globalAlpha = 0.7; g.beginPath(); g.moveTo(0, -h*0.8); g.lineTo(0, h*0.8); g.moveTo(-h, 0); g.lineTo(h, 0); g.stroke();
  if(flash > 0 && Math.sin(flash*Math.PI*6) > 0){                         // сборка 118: «сначала нарежь» — крест вспыхивает
    g.globalAlpha = 1; g.strokeStyle = "#c8432f"; g.lineWidth = Math.max(1.5, 3*k);
    g.beginPath(); g.moveTo(0, -h*0.95); g.lineTo(0, h*0.95); g.moveTo(-h*1.1, 0); g.lineTo(h*1.1, 0); g.stroke();
    g.strokeStyle = "#8a4a1c"; g.lineWidth = Math.max(1, 1.8*k);
  }   // резы крестом, как роти в тетради (сгиб «V» читался как письмо-конверт)
  if(pale){ g.restore(); return; }
  g.fillStyle = "#a8582a"; for(const [a, b] of [[-0.45, 0.35], [0.3, 0.45], [0.55, -0.1]]){ g.beginPath(); g.ellipse(a*h, b*h, 1.6*k, 1.2*k, 0, 0, Math.PI*2); g.fill(); }   // румяные пятна
  g.globalAlpha = 0.6 + 0.4*Math.abs(Math.sin(t*3));                        // хруст: лучики мигают
  g.strokeStyle = "#7e3c10"; g.lineWidth = Math.max(1, 2*k);
  for(const s of [-1, 1]) for(const a of [-0.55, 0, 0.55]){
    const c = Math.cos(a), si = Math.sin(a);
    g.beginPath(); g.moveTo(s*(h + 2.5*k)*c, (h*0.8 + 2*k)*si); g.lineTo(s*(h + 8*k)*c, (h*0.8 + 7*k)*si); g.stroke();
  }
  g.restore();
}
// Стрелка переворота (сборка 123): дуга почти по кругу с наконечником — «переверни»; чуть качается, как мах.
function clarityFlipArrow(g, x, y, r, t){
  g.save(); g.translate(x, y); g.rotate(0.25*Math.sin(t*5));
  g.strokeStyle = CLARITY_INK; g.fillStyle = CLARITY_INK; g.lineWidth = Math.max(1.2, r*0.22); g.lineCap = "round";
  const a0 = -Math.PI*0.15, a1 = Math.PI*1.35;
  g.beginPath(); g.arc(0, 0, r, a0, a1); g.stroke();
  const ex = Math.cos(a1)*r, ey = Math.sin(a1)*r, tx = -Math.sin(a1), ty = Math.cos(a1), hl = r*0.55;
  g.beginPath(); g.moveTo(ex + tx*hl*0.9, ey + ty*hl*0.9);
  g.lineTo(ex + (-tx*0.2 + Math.cos(a1)*0.55)*hl, ey + (-ty*0.2 + Math.sin(a1)*0.55)*hl);
  g.lineTo(ex + (-tx*0.2 - Math.cos(a1)*0.55)*hl, ey + (-ty*0.2 - Math.sin(a1)*0.55)*hl); g.closePath(); g.fill();
  g.restore();
}
function clarityHeart(g, x, y, r){
  g.save(); g.translate(x, y);
  const p = typeof Path2D !== "undefined" ? new Path2D() : null, q = p || g;
  if(!p) g.beginPath();
  q.moveTo(0, r*0.9); q.bezierCurveTo(-r*1.3, -r*0.1, -r*0.7, -r*1.1, 0, -r*0.4); q.bezierCurveTo(r*0.7, -r*1.1, r*1.3, -r*0.1, 0, r*0.9);
  if(p && typeof crayonFillPath === "function" && typeof crayonOn !== "undefined" && crayonOn) crayonFillPath(g, p, "#c8432f", -r*1.3, -r*1.1, r*2.6, r*2);
  else { g.fillStyle = "#c8432f"; p ? g.fill(p) : g.fill(); }
  g.restore();
}
// Сборка 125: «м-м» — не то, что просила: глаза точками, рот ровной чертой, чуть вниз к краю.
function clarityMeh(g, x, y, r){
  g.save(); g.strokeStyle = CLARITY_INK; g.lineWidth = Math.max(1, r*0.22); g.lineCap = "round"; g.fillStyle = CLARITY_INK;
  g.beginPath(); g.moveTo(x - r*0.55, y + r*0.12); g.lineTo(x + r*0.55, y + r*0.26); g.stroke();
  for(const s of [-1, 1]){ g.beginPath(); g.ellipse(x + s*r*0.38, y - r*0.45, r*0.12, r*0.16, 0, 0, Math.PI*2); g.fill(); }
  g.restore();
}
function claritySmile(g, x, y, r, big){
  g.save(); g.strokeStyle = CLARITY_INK; g.lineWidth = Math.max(1, r*0.22); g.lineCap = "round"; g.fillStyle = CLARITY_INK;
  if(big){                                                  // хруст: рот открыт в улыбке, глаза зажмурены дугами
    g.beginPath(); g.moveTo(x - r*0.72, y); g.arc(x, y, r*0.72, 0, Math.PI); g.closePath(); g.fill();
    g.fillStyle = "#c8432f"; g.beginPath(); g.ellipse(x, y + r*0.45, r*0.32, r*0.18, 0, 0, Math.PI*2); g.fill();   // язык
    for(const s of [-1, 1]){ g.beginPath(); g.arc(x + s*r*0.40, y - r*0.42, r*0.20, Math.PI*1.1, Math.PI*1.9); g.stroke(); }
    g.restore(); return;
  }
  g.beginPath(); g.arc(x, y - r*0.2, r*0.75, Math.PI*0.15, Math.PI*0.85); g.stroke();
  for(const s of [-1, 1]){ g.beginPath(); g.ellipse(x + s*r*0.38, y - r*0.55, r*0.12, r*0.16, 0, 0, Math.PI*2); g.fill(); }
  g.restore();
}

// ─────────────────────────── кадр (evening.js зовёт после подсказок cues.js, до ночи и тетради)
let clarityLast = { goal:null, bubble:null, dog:null, closed:null, lid:null };
function clarityDraw(g, sx, sy, G){
  clarityLast = { goal:null, bubble:null, dog:null, closed:null, lid:null };
  if(clarityLidOn()){
    const L = eveLidAt(G);
    clarityLast.lid = clarityLabel(g, sx, sy, G, ["Закрыто"], L.x, L.y - G.lidR*TILT*0.12, { size:15, big:17, rot:-0.06 });
  }
  // облака — раньше вывески: вывеска, возвращённая касанием облака (сборка 121), ложится поверх него, а не под ним
  if(typeof GST !== "undefined" && GST.here) clarityLast.bubble = clarityBubble(g, sx, sy, G);
  clarityLast.dog = clarityDogCloud(g, sx, sy, G);
  if(clarityGoalOn()){
    const S = guestSlot(G);
    clarityLast.goal = clarityLabel(g, sx, sy, G, clarityGoalLines(), G.W/2, S.y0 + S.h*0.5, { size:15, big:21, max:Math.min(G.W - 28*G.u, 330*G.u) });
  }
  if(clarityClosedOn()){
    const S = typeof eveDaySign === "function" ? eveDaySign(G) : { x:G.bowl.x, y:G.bowl.y - G.bowl.ry, r:0 }, u = G.u;
    clarityLast.closed = clarityLabel(g, sx, sy, G, clarityClosedLines(), Math.max(110*u, Math.min(G.W - 110*u, S.x)), S.y - S.r - 30*u,
      { size:14, big:17, max:Math.min(G.W - 28*u, 300*u) });
  }
}
// Для проверок: что видно сейчас, в CSS px окна.
function claritySpots(){
  const r = cv.getBoundingClientRect(), k = r.width/cv.width, ky = r.height/cv.height;
  const box = b => b ? { x:r.left + b.x0*k, y:r.top + b.y0*ky, w:b.w*k, h:b.h*ky, rows:b.rows } : null;
  const B = clarityLast.bubble, D = clarityLast.dog;
  return { dog:D ? { x:r.left + D.x*k, y:r.top + D.y*ky, rx:D.rx*k, ry:D.ry*ky, wish:D.wish } : null, dogWish:clarityDogWish(),
    closed:clarityClosedOn(), closedLines:clarityClosedLines(), closedBox:box(clarityLast.closed), lid:clarityLidOn(), lidBox:box(clarityLast.lid), goalAgain:clarityGoalAgain(), flash:+clarityFlashK().toFixed(2), goal:clarityGoalOn(), goalLines:clarityGoalLines(), goalBox:box(clarityLast.goal), wish:clarityWish(),
    bubble:B ? { x:r.left + B.x*k, y:r.top + B.y*ky, rx:B.rx*k, ry:B.ry*ky, wish:B.wish } : null,
    memo:typeof NB !== "undefined" ? !NB.memo : null, leaving:typeof gGone !== "undefined" ? +gGone.toFixed(2) : 0 };
}
