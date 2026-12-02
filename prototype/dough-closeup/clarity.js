"use strict";
/* Сборка 117 — понятность (плейтест владелицы 01.12: «ничего не понятно: кому что нравится, в чём состоит игра,
   чего запоминать, не запоминать, почему она продолжает стоять, когда ей дали»). Решение Claude ⚑ (по её слову).
   Грузится после cues.js, до shape.js; только рисует и ничего не меняет в ходе вечера.
   1. Вывеска цели: бумажный ярлык там, где потом встанет Сом, — «Испеки 3 роти. Тётя Сом любит румяное и
      хрустящее.» Висит с начала вечера, пока из миски не взят первый шарик.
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
  if(EVE.over || EVE.ball || EVE.rotiDone > 0 || EVE.ballsLeft < EVE_BALLS) return false;
  return !(typeof GST !== "undefined" && GST.here);
}
function clarityGoalLines(){
  return [`Испеки ${typeof EVE_BALLS === "number" ? EVE_BALLS : 3} роти.`, "Тётя Сом любит румяное и хрустящее."];
}
// Что сейчас в облаке над Сом: "want" — хочет хрустящее; "more" — хочет ещё одно; "crunch"/"nod" — ответ; null — облака нет.
function clarityWish(){
  if(clarityQuiet() || typeof GST === "undefined" || !GST.here) return null;
  if(gAnswer > 0){ const a = GST.answers[GST.answers.length - 1]; return a ? a.answer : null; }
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
  const x = Math.min(G.lamp.x - G.lamp.s*1.3 - rx, R.x + R.w*0.80 + rx*0.35);
  const y = Math.max((G.awn ? G.awn.y1 + G.awn.drop : 0) + ry + 2*u, R.y + R.h*0.16);
  return { x, y, rx, ry, head:{ x:R.x + R.w*0.60, y:R.y + R.h*0.34 } };
}
function clarityBlob(g, x, y, rx, ry, fill){
  if(typeof crayonBlob === "function" && typeof crayonOn !== "undefined" && crayonOn) crayonBlob(g, x, y, rx, ry, fill);
  else { g.fillStyle = fill; g.beginPath(); g.ellipse(x, y, Math.max(.5, rx), Math.max(.5, ry), 0, 0, Math.PI*2); g.fill(); }
}
function clarityBubble(g, sx, sy, G){
  const wish = clarityWish(); if(!wish) return null;
  const B = clarityBubbleAt(G), u = G.u, k = u*sx;
  const t = typeof performance !== "undefined" ? performance.now()/1000 : 0, bob = Math.sin(t*2.4)*1.5*u;
  const X = B.x*sx, Y = (B.y + bob)*sy;
  g.save(); g.lineCap = "round"; g.lineJoin = "round";
  // хвостик-кружочки к голове
  for(const [f, r] of [[0.42, 5], [0.70, 3.2]]){
    const px = B.x + (B.head.x - B.x)*f, py = B.y + B.ry*0.6 + (B.head.y - B.y - B.ry*0.6)*f;
    clarityBlob(g, px*sx, py*sy, r*k, r*k, "#fbf4e2");
  }
  g.globalAlpha = 0.25; clarityBlob(g, X + 1.5*k, Y + 2.5*k, B.rx*sx, B.ry*sy, "#3a2a24"); g.globalAlpha = 1;
  clarityBlob(g, X, Y, B.rx*sx, B.ry*sy, "#fbf4e2");
  g.strokeStyle = "rgba(58,42,36,0.55)"; g.lineWidth = Math.max(1, 1.6*k);
  g.beginPath(); g.ellipse(X, Y, B.rx*sx, B.ry*sy, 0, 0, Math.PI*2); g.stroke();
  if(wish === "want" || wish === "more") clarityRoti(g, X - (wish === "more" ? 14*k : 0), Y, k*(wish === "more" ? 1.2 : 1.5), t);
  if(wish === "more"){
    g.fillStyle = CLARITY_INK; g.font = `${(18*k).toFixed(1)}px ${CLARITY_FONT}`; g.textAlign = "center"; g.textBaseline = "middle";
    g.fillText("+1", X + 29*k, Y + 1*k);
  }
  if(wish === "crunch"){ clarityHeart(g, X - 17*k, Y + 1*k, 13*k); clarityGiftMini(g, sx, sy, "jam", B.x + 18*u, B.y + 13*u, u); }
  if(wish === "nod"){ claritySmile(g, X - 17*k, Y + 1*k, 13*k); clarityGiftMini(g, sx, sy, "bananas", B.x + 19*u, B.y + 14*u, u); }
  g.restore();
  return { ...B, wish };
}
// Румяное хрустящее роти: золотой конверт с корочкой и лучиками хруста по бокам.
function clarityRoti(g, x, y, k, t){
  const h = 10*k, gold = typeof crayonCol === "function" ? crayonCol("roti", "#d9a441") : "#d9a441";
  g.save(); g.translate(x, y); g.rotate(-0.12);
  if(typeof crayonRect === "function" && typeof crayonOn !== "undefined" && crayonOn) crayonRect(g, -h, -h*0.8, 2*h, 1.6*h, "#d6a04a");
  else { g.fillStyle = "#d6a04a"; g.fillRect(-h, -h*0.8, 2*h, 1.6*h); }
  g.strokeStyle = "#8a4a1c"; g.lineWidth = Math.max(1, 1.8*k); g.strokeRect(-h, -h*0.8, 2*h, 1.6*h);
  g.globalAlpha = 0.7; g.beginPath(); g.moveTo(0, -h*0.8); g.lineTo(0, h*0.8); g.moveTo(-h, 0); g.lineTo(h, 0); g.stroke();   // резы крестом, как роти в тетради (сгиб «V» читался как письмо-конверт)
  g.fillStyle = "#a8582a"; for(const [a, b] of [[-0.45, 0.35], [0.3, 0.45], [0.55, -0.1]]){ g.beginPath(); g.ellipse(a*h, b*h, 1.6*k, 1.2*k, 0, 0, Math.PI*2); g.fill(); }   // румяные пятна
  g.globalAlpha = 0.6 + 0.4*Math.abs(Math.sin(t*3));                        // хруст: лучики мигают
  g.strokeStyle = "#7e3c10"; g.lineWidth = Math.max(1, 2*k);
  for(const s of [-1, 1]) for(const a of [-0.55, 0, 0.55]){
    const c = Math.cos(a), si = Math.sin(a);
    g.beginPath(); g.moveTo(s*(h + 2.5*k)*c, (h*0.8 + 2*k)*si); g.lineTo(s*(h + 8*k)*c, (h*0.8 + 7*k)*si); g.stroke();
  }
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
function claritySmile(g, x, y, r){
  g.save(); g.strokeStyle = CLARITY_INK; g.lineWidth = Math.max(1, r*0.22); g.lineCap = "round";
  g.beginPath(); g.arc(x, y - r*0.2, r*0.75, Math.PI*0.15, Math.PI*0.85); g.stroke();
  g.fillStyle = CLARITY_INK;
  for(const s of [-1, 1]){ g.beginPath(); g.ellipse(x + s*r*0.38, y - r*0.55, r*0.12, r*0.16, 0, 0, Math.PI*2); g.fill(); }
  g.restore();
}
// Подарок в облаке — тот же рисунок, что на полке (guestGift), только мельче.
function clarityGiftMini(g, sx, sy, gift, x, y, u){
  if(typeof guestGift === "function") guestGift(g, sx, sy, gift, x, y, u);
}

// ─────────────────────────── кадр (evening.js зовёт после подсказок cues.js, до ночи и тетради)
let clarityLast = { goal:null, bubble:null };
function clarityDraw(g, sx, sy, G){
  clarityLast = { goal:null, bubble:null };
  if(clarityGoalOn()){
    const S = guestSlot(G);
    clarityLast.goal = clarityLabel(g, sx, sy, G, clarityGoalLines(), G.W/2, S.y0 + S.h*0.5, { size:15, big:21, max:Math.min(G.W - 28*G.u, 330*G.u) });
  }
  if(typeof GST !== "undefined" && GST.here) clarityLast.bubble = clarityBubble(g, sx, sy, G);
}
// Для проверок: что видно сейчас, в CSS px окна.
function claritySpots(){
  const r = cv.getBoundingClientRect(), k = r.width/cv.width, ky = r.height/cv.height;
  const box = b => b ? { x:r.left + b.x0*k, y:r.top + b.y0*ky, w:b.w*k, h:b.h*ky, rows:b.rows } : null;
  const B = clarityLast.bubble;
  return { goal:clarityGoalOn(), goalLines:clarityGoalLines(), goalBox:box(clarityLast.goal), wish:clarityWish(),
    bubble:B ? { x:r.left + B.x*k, y:r.top + B.y*ky, rx:B.rx*k, ry:B.ry*ky, wish:B.wish } : null,
    memo:typeof NB !== "undefined" ? !NB.memo : null, leaving:typeof gGone !== "undefined" ? +gGone.toFixed(2) : 0 };
}
