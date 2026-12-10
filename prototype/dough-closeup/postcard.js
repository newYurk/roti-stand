"use strict";
/* Карточка роти — сборка 108 (экран S13 макета H, mockups/ui/H/).
   Грузится ПОСЛЕ notebook.js и night.js и только смотрит на стенд. Тап по снимку в открытой тетради или по
   карточке ночного кадра открывает поверх игры лист крафт-бумаги: окошко места того часа, когда роти подан,
   сам роти крупно, метка, кому он ушёл, и рукой — дата, время и место. Оценок, счёта и сердечек нет.
   Под листом две кнопки: «показать миру» — системное «Поделиться» с картинкой JPEG 1080×1350 (на компьютере
   картинка скачивается файлом roti.jpg) и «в тетрадь» — закрыть; то же делает тап мимо листа. Сети нет.
   Зовут отсюда под typeof: notebook.js — postcardShow (тап по снимку), evening.js — postcardDown, postcardUp
   (тап по карточке ночного кадра) и postcardOpen. Для проверок: postcardSpots, postcardPaint.
   Слой — DOM-элемент #postcard в #stage (как #radioSheet): он назван в inUI стенда, поэтому касания по нему
   до стола, тетради и тележки не доходят, а его кнопки получают click.
   В Node-проверках (нет document или Image) файл ничего не делает. */

const PC_W = 1080, PC_H = 1350;                         // картинка 4:5; рисуется в единицах 360×450 — как лист на экране телефона
const PC_PAPER = "#dcb985", PC_INK = "#3a2a24", PC_WHERE_INK = "#7a3f17", PC_UNDER = "#3a2a24";
const PC_WHERE = { morning:"у школы", day:"у причала", evening:"у канала", night:"на ночном рынке", deep:"глубокой ночью" };
const PC_SKY = { morning:"#bfdde6", day:"#a8d8e6", evening:"#f2a45a", night:"#2b2a5c", deep:"#1c1f3d" };   // ?look=old: окошко — ровное небо
const PC_CROP = { morning:0.230, day:0.257, evening:0.247, night:0.233, deep:0.173 };   // верх выреза из crayon/band-<фаза>.jpg, доля высоты: ниже навеса, выше банок на стойке
const PC_FONT = 'Pangolin, "Comic Sans MS", "Marker Felt", system-ui, sans-serif';
const PC_BG = [58, 44, 30], PC_BG_TOL = 46;             // фон снимка (#3a2c1e в notebook.js) и допуск: JPEG его чуть шевелит
const PC_TAP = 12, PC_WAIT_MS = 1500;                   // тап — не дальше стольких CSS px; сколько ждать шрифт и картинки

let PC = null;                       // открытая карточка: { snap, from, ph, at, blob, file, url }
let pcEl = null;                     // слой: { root, card, share, keep }
let pcTap = null;                    // палец на карточке ночного кадра
let pcGen = 0;                       // поколение картинки: устаревшая не подменяет свежую
const pcPics = new Map();            // адрес → { im, ok, done, cut }

function pcCan(){ return typeof document !== "undefined" && typeof Image !== "undefined" && typeof Path2D !== "undefined" && !!document.getElementById; }
function pcCrayon(){ return typeof crayonOn !== "undefined" && !!crayonOn && typeof crayonFillPath === "function"; }
function postcardOpen(){ return !!PC; }
function pcLog(event, extra){ try{ if(typeof nbLog === "function") nbLog(event, extra, true); }catch(e){} }   // тихая строка в журнал тетради

// ─────────────────────────── что написано на карточке
// Фаза дня, в которой роти подан: её пишет notebookSnap (поле ph); у прежних снимков — по часу подачи.
function pcPhase(s){
  if(s && typeof s.ph === "string" && PC_WHERE[s.ph]) return s.ph;
  const d = s && s.ts ? new Date(s.ts) : null;
  if(d && !isNaN(d) && typeof crayonPhaseOf === "function") return crayonPhaseOf(d.getHours() + d.getMinutes()/60);
  return "evening";
}
// «1.12 · 18:05» — по часам телефона.
function pcWhen(ts){
  const d = ts ? new Date(ts) : null;
  if(!d || isNaN(d)) return "";
  return `${d.getDate()}.${d.getMonth() + 1} · ${String(d.getHours()).padStart(2, "0")}:${String(d.getMinutes()).padStart(2, "0")}`;
}

// ─────────────────────────── картинки и шрифт
function pcPic(url){
  let p = pcPics.get(url);
  if(!p){
    if(pcPics.size > 40) pcPics.clear();
    const im = new Image(); p = { im, ok:false, done:null, cut:null };
    p.done = new Promise(res => { im.onload = () => { p.ok = im.naturalWidth > 0; res(p); }; im.onerror = () => res(p); });
    im.src = url; pcPics.set(url, p);
  }
  return p;
}
// Картинка места для фазы: та, что уже на экране, или своя загрузка того же файла.
function pcBand(ph){
  if(typeof crayonBand !== "undefined" && crayonBand && typeof crayonPhase !== "undefined" && crayonPhase === ph) return crayonBand;
  const p = pcPic(`crayon/band-${ph}.jpg?v=${typeof CRAYON_V !== "undefined" ? CRAYON_V : ""}`);
  return p.ok ? p.im : null;
}
function pcBandWait(ph){ return pcPic(`crayon/band-${ph}.jpg?v=${typeof CRAYON_V !== "undefined" ? CRAYON_V : ""}`).done; }
function pcFontReady(text){ try{ return !document.fonts || !document.fonts.check || document.fonts.check("40px Pangolin", text); }catch(e){ return true; } }
function pcFontWait(text){ try{ return document.fonts.load("40px Pangolin", text).catch(() => null); }catch(e){ return Promise.resolve(null); } }
// Снимок роти без тёмного поля: фон #3a2c1e, связанный с краем кадра, становится прозрачным; тёмные места
// внутри роти не трогаются. Возвращает холст, рамку оставшегося и «на снимке лоток» (светлые углы рамки).
function pcCut(url){
  const p = pcPic(url);
  if(!p.ok) return null;
  if(p.cut) return p.cut;
  const im = p.im, w = im.naturalWidth, h = im.naturalHeight;
  const c = document.createElement("canvas"); c.width = w; c.height = h;
  const q = c.getContext("2d", { willReadFrequently:true });
  const whole = { c, box:{ x:0, y:0, w, h }, tray:false, keyed:false };
  if(!q) return null;
  q.drawImage(im, 0, 0);
  let D;
  try{ D = q.getImageData(0, 0, w, h); }catch(e){ return (p.cut = whole); }
  const d = D.data, bg = new Uint8Array(w*h), stack = [], tol = PC_BG_TOL*PC_BG_TOL;
  const push = i => {
    if(bg[i]) return;
    const r = d[i*4] - PC_BG[0], g = d[i*4 + 1] - PC_BG[1], b = d[i*4 + 2] - PC_BG[2];
    if(r*r + g*g + b*b <= tol){ bg[i] = 1; stack.push(i); }
  };
  for(let x = 0; x < w; x++){ push(x); push((h - 1)*w + x); }
  for(let y = 0; y < h; y++){ push(y*w); push(y*w + w - 1); }
  while(stack.length){
    const i = stack.pop(), x = i % w;
    if(x > 0) push(i - 1);
    if(x < w - 1) push(i + 1);
    if(i >= w) push(i - w);
    if(i < w*(h - 1)) push(i + w);
  }
  let x0 = w, y0 = h, x1 = -1, y1 = -1, n = 0;
  for(let i = 0; i < w*h; i++){
    if(bg[i]){ d[i*4 + 3] = 0; continue; }
    const x = i % w, y = (i - x)/w; n++;
    if(x < x0) x0 = x; if(x > x1) x1 = x; if(y < y0) y0 = y; if(y > y1) y1 = y;
    // кромка: JPEG размывает край в тёмное — пиксель рядом с фоном наполовину прозрачен
    if((x > 0 && bg[i - 1]) || (x < w - 1 && bg[i + 1]) || (i >= w && bg[i - w]) || (i < w*(h - 1) && bg[i + w])) d[i*4 + 3] = 90;
  }
  if(n < w*h*0.04 || n > w*h*0.985) return (p.cut = whole);   // фон не найден или съел всё — снимок как есть
  q.putImageData(D, 0, 0);
  const lum = (x, y) => { const i = (y*w + x)*4; return d[i] + d[i + 1] + d[i + 2]; }, inn = Math.round((x1 - x0)*0.03) + 3;
  const tray = lum(x0 + inn, y0 + inn) > 540 && lum(x1 - inn, y1 - inn) > 540 && lum(x1 - inn, y0 + inn) > 540;
  return (p.cut = { c, box:{ x:x0, y:y0, w:x1 - x0 + 1, h:y1 - y0 + 1 }, tray, keyed:true });
}
// Чего ещё нет для рисунка: обещания, которых стоит дождаться.
function pcMissing(snap, ph){
  const wait = [], text = pcWhen(snap.ts) + " " + PC_WHERE[ph];
  if(!pcFontReady(text)) wait.push(pcFontWait(text));
  if(!pcPic(snap.img).ok) wait.push(pcPic(snap.img).done);
  if(pcCrayon() && !pcBand(ph)) wait.push(pcBandWait(ph));
  return wait;
}

// ─────────────────────────── рисунок (единицы листа 360×450)
// Неровный прямоугольник: углы чуть сбиты (лист резали руками), край дрожит, как у мелка. Форма постоянная.
function pcRag(x, y, w, h, amp, seed){
  const P = new Path2D(), sk = amp*0.9;
  const pts = [[x + sk*Math.sin(seed), y + sk*Math.cos(seed*1.3)], [x + w + sk*Math.sin(seed*2.1), y + sk*Math.cos(seed*0.7)],
    [x + w + sk*Math.sin(seed*3.3), y + h + sk*Math.cos(seed*1.9)], [x + sk*Math.sin(seed*4.7), y + h + sk*Math.cos(seed*2.9)]];
  P.moveTo(pts[0][0], pts[0][1]);
  for(let e = 0; e < 4; e++){
    const [ax, ay] = pts[e], [bx, by] = pts[(e + 1)%4], len = Math.hypot(bx - ax, by - ay), n = Math.max(2, Math.round(len/6));
    const nx = -(by - ay)/len, ny = (bx - ax)/len;
    for(let i = 1; i <= n; i++){
      const t = i/n, j = i === n ? 0 : amp*(0.50*Math.sin(t*Math.PI*3 + e*1.9 + seed) + 0.32*Math.sin(i*1.7 + e + seed*2.3) + 0.18*Math.sin(i*4.1 + seed*0.7));
      P.lineTo(ax + (bx - ax)*t + nx*j, ay + (by - ay)*t + ny*j);
    }
  }
  P.closePath();
  return P;
}
// Неровный круг — ободок метки и штампа.
function pcRing(cx, cy, r, amp, seed){
  const P = new Path2D(), n = 56;
  for(let i = 0; i < n; i++){
    const a = i/n*Math.PI*2, k = r + amp*(0.55*Math.sin(a*5 + seed) + 0.30*Math.sin(a*11 + seed*2.3) + 0.15*Math.sin(a*23 + seed*0.7));
    if(i) P.lineTo(cx + Math.cos(a)*k, cy + Math.sin(a)*k); else P.moveTo(cx + Math.cos(a)*k, cy + Math.sin(a)*k);
  }
  P.closePath();
  return P;
}
function pcDisc(g, cx, cy, r, fill){
  if(pcCrayon() && typeof crayonBlob === "function"){ crayonBlob(g, cx, cy, r, r, fill, 0); return; }
  g.fillStyle = fill; g.beginPath(); g.ellipse(cx, cy, r, r, 0, 0, Math.PI*2); g.fill();
}
// Метка из тетради (nbMark) рисует ровные овалы; в облике мелками её овалы получают дрожащий край.
function pcRough(g, fn){
  const ell = g.ellipse;
  g.ellipse = function(cx, cy, rx, ry, rot, a0, a1){
    if(Math.abs(Math.abs(a1 - a0) - Math.PI*2) > 1e-3 || Math.max(rx, ry) < 1.2) return ell.call(g, cx, cy, rx, ry, rot, a0, a1);
    const n = 26, seed = (rx*0.71 + ry*1.37) % 6.283, jit = Math.min(0.10, 0.5/Math.max(rx, ry)), c = Math.cos(rot || 0), s = Math.sin(rot || 0);
    for(let i = 0; i < n; i++){
      const a = i/n*Math.PI*2, k = 1 + jit*(Math.sin(a*5 + seed)*0.6 + Math.sin(a*11 + seed*2.3)*0.4);
      const px = Math.cos(a)*rx*k, py = Math.sin(a)*ry*k, x = cx + px*c - py*s, y = cy + px*s + py*c;
      if(i) g.lineTo(x, y); else g.moveTo(x, y);
    }
    g.closePath();
  };
  try{ fn(); } finally { delete g.ellipse; }
}
// ─────────────────────────── части рисунка, общие для большой открытки и маленьких (тетрадь, ночной кадр)
// Роти: бумажный лоток с неровным краем, на нём снимок без тёмного поля. Рисуется вокруг (0, 0) в единицах большого
// листа, где лоток шириной PC_RS; маленькая открытка только сжимает холст — рисунок, цвет и доли те же.
const PC_RS = 150, PC_MR = 31;
function pcRoti(g, snap, CR){
  const cut = snap && snap.img ? pcCut(snap.img) : null, RS = PC_RS;
  const b = cut ? cut.box : { x:0, y:0, w:1, h:1 }, m = Math.max(b.w, b.h), pad = cut && cut.tray ? 0.015 : cut && cut.keyed ? 0.11 : 0;
  const k = RS/(m*(1 + 2*pad)), tw = (b.w + 2*pad*m)*k, th = (b.h + 2*pad*m)*k, tray = pcRag(-tw/2, -th/2, tw, th, 1.0, 2.6);
  const paper = typeof TRAY_PAPER !== "undefined" ? TRAY_PAPER : "#e8dcc2";
  g.save(); g.translate(2.5, 3.5); g.fillStyle = "rgba(70,40,16,0.38)"; g.fill(tray); g.restore();
  if(CR) crayonFillPath(g, tray, paper, -tw/2, -th/2, tw, th); else { g.fillStyle = paper; g.fill(tray); }
  if(cut){
    g.save(); g.clip(tray);
    g.drawImage(cut.c, b.x, b.y, b.w, b.h, -b.w*k/2, -b.h*k/2, b.w*k, b.h*k);
    g.restore();
  } else if(snap && !snap.img){
    // снимка нет (не уложился в предел веса) — роти мелком: золотой квадрат с корочкой, нарезан по третям
    const h = RS*0.36, sq = pcRag(-h, -h, 2*h, 2*h, 1.6, 3.3), gold = typeof crayonCol === "function" ? crayonCol("roti", "#c9a15a") : "#c9a15a";
    if(CR) crayonFillPath(g, sq, gold, -h, -h, 2*h, 2*h); else { g.fillStyle = gold; g.fill(sq); }
    g.save(); g.globalAlpha = 0.75; g.strokeStyle = "#7e3c10"; g.lineWidth = 2.2; g.lineCap = "round"; g.beginPath();
    for(const t of [-1/3, 1/3]){ g.moveTo(t*2*h, -h + 3); g.lineTo(t*2*h + 1.5, h - 3); g.moveTo(-h + 3, t*2*h); g.lineTo(h - 3, t*2*h + 1.5); }
    g.stroke(); g.restore();
  }
  g.save(); g.globalAlpha = CR ? 0.7 : 0.5; g.strokeStyle = "#a88f66"; g.lineWidth = 1.6; g.lineJoin = "round"; g.stroke(tray); g.restore();
}
// Метка, кому ушёл роти: бумажный кружок радиусом PC_MR вокруг (0, 0), внутри — та же метка, что в тетради (nbMark).
function pcSticker(g, snap, CR){
  const MR = PC_MR;
  pcDisc(g, 0, 0, MR, "#fbf4e2");
  if(typeof nbMark === "function"){
    const to = snap.to === "som" || snap.to === "dog" ? snap.to : "counter";
    const u = to === "som" ? 1.5 : to === "dog" ? 1.85 : 1.55, dy = to === "som" ? -3 : to === "dog" ? 1.5 : -6;
    g.save(); g.clip(pcRing(0, 0, MR - 2.2, 0.5, 0.9));
    try{ if(CR) pcRough(g, () => nbMark(g, 1, 1, to, 0, dy, u, snap.answer)); else nbMark(g, 1, 1, to, 0, dy, u, snap.answer); }catch(e){}
    g.restore();
  }
  // сборка 126: значок её заказа (румяное с лучиками / бледное) — поверх края кружка, слева снизу: внутри кружка его
  // срезал бы clip. Лицо в кружке говорит, попал ли.
  if(snap.to === "som" && (snap.want === "crunch" || snap.want === "soft") && typeof clarityRoti === "function"){
    try{ clarityRoti(g, -MR*0.80, MR*0.70, MR*0.03, 0, 0, snap.want === "soft"); }catch(e){}
  }
  g.save(); g.globalAlpha = 0.85; g.strokeStyle = "#a07a4a"; g.lineWidth = 1.7; g.stroke(pcRing(0, 0, MR - 1.2, CR ? 0.6 : 0, 0.9)); g.restore();
}
// Рисует карточку снимка в холст 1080×1350 тем, что уже загружено (шрифт, картинка места, снимок).
function postcardPaint(snap, c){
  if(!pcCan() || !snap) return null;
  c = c || document.createElement("canvas");
  if(c.width !== PC_W || c.height !== PC_H){ c.width = PC_W; c.height = PC_H; }
  const g = c.getContext("2d"); if(!g) return c;
  const CR = pcCrayon(), ph = pcPhase(snap), K = PC_W/360;
  g.setTransform(K, 0, 0, K, 0, 0);
  g.globalAlpha = 1; g.globalCompositeOperation = "source-over"; g.imageSmoothingEnabled = true; g.imageSmoothingQuality = "high";
  g.fillStyle = PC_UNDER; g.fillRect(0, 0, 360, 450);

  // лист: тень — тот же лист темнее, сдвинут вниз и вправо; по бумаге — косой ход мелка
  const sheet = pcRag(10, 9, 339, 430, 2.2, 1.7);
  g.save(); g.translate(3, 4); g.fillStyle = "rgba(14,8,5,0.6)"; g.fill(sheet); g.restore();
  g.fillStyle = PC_PAPER; g.fill(sheet);
  if(CR){
    g.save(); g.clip(sheet); g.globalAlpha = 0.22; g.strokeStyle = "#f6e3b8"; g.lineWidth = 0.8; g.beginPath();
    for(let t = -130; t < 450; t += 5.5){ g.moveTo(0, t); g.lineTo(180, t + 58 + 2*Math.sin(t*0.7)); g.lineTo(360, t + 122 + 2*Math.sin(t*1.3)); }
    g.stroke(); g.restore();
  }

  // окошко места: вырез из картинки этой фазы дня (в прежнем облике — ровное небо)
  const WX = 28, WY = 28, WW = 304, WH = 182, win = pcRag(WX, WY, WW, WH, 1.3, 4.1);
  g.save(); g.clip(win);
  g.fillStyle = PC_SKY[ph]; g.fillRect(WX - 5, WY - 5, WW + 10, WH + 10);
  const band = CR ? pcBand(ph) : null;
  if(band){
    const sw = band.naturalWidth, sh = Math.min(band.naturalHeight, sw*(WH + 8)/(WW + 8)), sy = Math.min(PC_CROP[ph]*band.naturalHeight, band.naturalHeight - sh);
    g.drawImage(band, 0, sy, sw, sh, WX - 4, WY - 4, WW + 8, WH + 8);
  }
  g.restore();
  if(CR){ g.save(); g.globalAlpha = 0.55; g.strokeStyle = "#8a6238"; g.lineWidth = 1.5; g.lineJoin = "round"; g.stroke(win); g.restore(); }

  // роти на бумажном лотке и метка, кому он ушёл (кружок на углу окошка) — те же части, что на маленьких открытках
  g.save(); g.translate(166, 301); g.rotate(-0.035); pcRoti(g, snap, CR); g.restore();
  g.save(); g.translate(298, 214); pcSticker(g, snap, CR); g.restore();

  // рукой: дата и время подачи, ниже — место
  g.save(); g.translate(32, 405); g.rotate(-0.022); g.textBaseline = "alphabetic"; g.textAlign = "left";
  g.fillStyle = PC_INK; g.font = `25px ${PC_FONT}`; g.fillText(pcWhen(snap.ts), 0, 0);
  g.fillStyle = PC_WHERE_INK; g.font = `21px ${PC_FONT}`; g.fillText(PC_WHERE[ph], 1, 24.5);
  g.restore();

  // зубец бумаги поверх всего листа
  if(CR && typeof crayonTooth !== "undefined" && crayonTooth){
    g.save(); g.setTransform(1, 0, 0, 1, 0, 0); g.globalAlpha = 0.5;
    const pat = g.createPattern(crayonTooth, "repeat");
    if(pat){ if(pat.setTransform) pat.setTransform(new DOMMatrix([2.6, 0, 0, 2.6, 0, 0])); g.fillStyle = pat; g.fillRect(0, 0, PC_W, PC_H); }
    g.restore();
  }
  return c;
}

// ─────────────────────────── маленькая открытка: снимок в тетради и в ночном кадре (облик мелками)
// Тот же лист крафта с рваным краем, тот же роти на лотке (pcRoti), та же метка в кружке (pcSticker) и время подачи
// рукой — без окошка места: на листе шириной в 60 px ему нет места, оно остаётся большой открытке. Квадрат листа
// занят роти; остаток (снизу у стоячей, справа у лежачей) — метка и время. Лист рисуется один раз в свой холст
// (pcMiniGet) и дальше кладётся в кадр картинкой: в кадре стенда ничего не считается заново.
// o: seed — форма края; plain — только роти (вчерашние в ночном кадре); veil — затемнение 0…1 (ночь без лампы);
//    pin — прищепка сверху (ночной кадр); tape — полоска скотча сверху (тетрадь); shadow — цвет тени листа.
const PC_MINI_M = 9;                  // поле вокруг листа в его холсте, CSS px: тень, прищепка, скотч
const PC_MINI_ROTI = 0.80;            // лоток роти — такая доля короткой стороны листа
const PC_MINI_F = 7;                  // CSS px: мельче время подачи на листе не пишется
const pcMinis = new Map();            // ключ → { c, k }
function pcTime(ts){
  const d = ts ? new Date(ts) : null;
  return !d || isNaN(d) ? "" : `${String(d.getHours()).padStart(2, "0")}:${String(d.getMinutes()).padStart(2, "0")}`;
}
function pcMiniPaint(g, snap, w, h, o){
  const CR = pcCrayon(), S = Math.min(w, h), wide = w > h*1.15, tall = h > w*1.15;
  const sheet = pcRag(0, 0, w, h, Math.max(0.8, S*0.014), o.seed || 1.7);
  // лист: тень — тот же лист темнее, сдвинут вниз и вправо; по бумаге — косой ход мелка; контур темнее заливки
  g.save(); g.translate(1 + S*0.016, 1.3 + S*0.022); g.fillStyle = o.shadow || "rgba(40,24,12,0.42)"; g.fill(sheet); g.restore();
  g.fillStyle = PC_PAPER; g.fill(sheet);
  g.save(); g.clip(sheet); g.globalAlpha = 0.24; g.strokeStyle = "#f6e3b8"; g.lineWidth = 0.7; g.beginPath();
  for(let t = -w*0.4; t < h; t += 3.1){ g.moveTo(-1, t); g.lineTo(w*0.5, t + w*0.17 + 0.5*Math.sin(t*0.7)); g.lineTo(w + 1, t + w*0.35 + 0.5*Math.sin(t*1.3)); }
  g.stroke(); g.restore();
  g.save(); g.globalAlpha = 0.5; g.strokeStyle = "#9c7740"; g.lineWidth = 0.8; g.lineJoin = "round"; g.stroke(sheet); g.restore();
  // роти — в квадрате листа, с тем же наклоном, что на большой открытке
  g.save(); g.translate(S*0.5 - S*0.01, S*0.5 + (tall ? S*0.02 : 0)); g.rotate(-0.035); g.scale(S*PC_MINI_ROTI/PC_RS, S*PC_MINI_ROTI/PC_RS);
  pcRoti(g, snap, CR); g.restore();
  if(!o.plain && (wide || tall)){
    // время мельче PC_MINI_F не читается (вчерашняя верёвка на коротком экране) — тогда на полосе одна метка, крупнее
    const F = Math.min(15, S*0.18), text = F >= PC_MINI_F ? pcTime(snap.ts) : "";
    let mx, my, mr, tx, ty, align;
    if(tall && !text){ const strip = h - S; mr = Math.min(strip*0.44, S*0.3); mx = w*0.5; my = S + strip*0.5 - S*0.035; }
    else if(tall){ const strip = h - S; mr = Math.min(strip*0.46, S*0.19); mx = w - mr - S*0.07; my = S + strip*0.5 - S*0.035; tx = S*0.085; ty = my + F*0.36; align = "left"; }
    else { const col = w - S; mr = Math.min(col*0.36, S*0.19); mx = S + col*0.5 - S*0.03; my = h*0.37; tx = mx; ty = my + mr + F*1.22; align = "center"; }
    g.save(); g.translate(mx, my); g.scale(mr/PC_MR, mr/PC_MR); pcSticker(g, snap, CR); g.restore();
    if(text){
      g.save(); g.translate(tx, ty); g.rotate(-0.03); g.textBaseline = "alphabetic"; g.textAlign = align;
      g.fillStyle = PC_INK; g.font = `${F.toFixed(2)}px ${PC_FONT}`; g.fillText(text, 0, 0); g.restore();
    }
  }
  if(o.pin){                                                // прищепка: деревянная, зажимает лист на верёвке
    const pw = Math.max(4.5, S*0.085), ph = pw*2.5, x = w*0.5 - pw*0.5, y = -ph*0.46, pin = pcRag(x, y, pw, ph, 0.35, 5.3);
    g.fillStyle = "#c9925a"; g.fill(pin);
    g.save(); g.globalAlpha = 0.7; g.strokeStyle = "#8a5a2c"; g.lineWidth = 0.7; g.stroke(pin);
    g.beginPath(); g.moveTo(x - 0.4, y + ph*0.40); g.lineTo(x + pw + 0.4, y + ph*0.37); g.stroke(); g.restore();
  }
  if(o.tape){                                               // скотч: полупрозрачная бумажная полоска поперёк верхнего края
    const tw = Math.max(14, S*0.24), th = tw*0.36;
    g.save(); g.translate(w*0.5 + S*0.04*Math.sin((o.seed || 1)*3.1), 0.5); g.rotate(-0.10 + 0.16*Math.sin((o.seed || 1)*1.9));
    const tape = pcRag(-tw/2, -th/2, tw, th, 0.45, 2.2 + (o.seed || 0));
    g.globalAlpha = 0.72; g.fillStyle = "#fbf4e2"; g.fill(tape);
    g.globalAlpha = 0.35; g.strokeStyle = "#a88f66"; g.lineWidth = 0.6; g.stroke(tape); g.restore();
  }
  if(o.veil > 0){                                           // ночь без лампы: лист темнеет вместе с тележкой, но слабее
    g.save(); g.setTransform(1, 0, 0, 1, 0, 0); g.globalCompositeOperation = "source-atop";
    g.fillStyle = `rgba(8,6,10,${Math.min(0.8, o.veil).toFixed(3)})`; g.fillRect(0, 0, g.canvas.width, g.canvas.height); g.restore();
  }
}
// Готовый холст маленькой открытки: w, h — CSS px, k — пикселей холста на CSS px.
function pcMiniGet(snap, w, h, k, o){
  const p = snap.img ? pcPic(snap.img) : null, text = o.plain ? "" : pcTime(snap.ts), font = !text || pcFontReady(text);
  const key = [snap.ts, snap.to, snap.answer || "", snap.want || "", snap.img ? snap.img.length : 0, w.toFixed(1), h.toFixed(1), k.toFixed(3), o.seed || 0, o.plain ? 1 : 0,
    (o.veil || 0).toFixed(2), o.pin ? 1 : 0, o.tape ? 1 : 0, o.shadow || "", !p || p.ok ? 1 : 0, font ? 1 : 0, pcCrayon() ? 1 : 0].join("|");
  let e = pcMinis.get(key);
  if(e) return e;
  if(!font) pcFontWait(text);
  if(pcMinis.size > 80) pcMinis.clear();
  const M = PC_MINI_M, c = document.createElement("canvas");
  c.width = Math.max(1, Math.ceil((w + 2*M)*k)); c.height = Math.max(1, Math.ceil((h + 2*M)*k));
  const g = c.getContext("2d");
  if(g){ g.setTransform(k, 0, 0, k, M*k, M*k); g.imageSmoothingEnabled = true; g.imageSmoothingQuality = "high"; try{ pcMiniPaint(g, snap, w, h, o); }catch(err){} }
  e = { c, k }; pcMinis.set(key, e);
  return e;
}
// Кладёт маленькую открытку в кадр стенда: (x, y, w, h) — прямоугольник листа в пикселях холста, k — пикселей холста на
// CSS px. o.rot — поворот вокруг точки (o.px, o.py) в долях листа (прищепка — 0.5, 0), o.press — под пальцем (лист
// чуть меньше). true — нарисована.
function postcardMini(g, snap, x, y, w, h, k, o){
  if(!pcCan() || !snap || !(w > 0) || !(h > 0) || !(k > 0)) return false;
  o = o || {};
  const e = pcMiniGet(snap, w/k, h/k, k, o), M = PC_MINI_M*k;
  const px = x + w*(o.px == null ? 0.5 : o.px), py = y + h*(o.py == null ? 0.5 : o.py), s = o.press ? 0.95 : 1;
  g.save(); g.translate(px, py);
  if(o.rot) g.rotate(o.rot);
  if(s !== 1) g.scale(s, s);
  g.drawImage(e.c, x - px - M, y - py - M);
  g.restore();
  return true;
}
// Под пальцем ли сейчас карточка ночного кадра (night.js рисует её прижатой).
function postcardPressed(){ return pcTap ? pcTap.snap : null; }

// ─────────────────────────── кнопки
// Бумажный журавлик простым контуром (в рамке 100×100, носом влево).
function pcCrane(g, x, y, s, color, w){
  const L = pts => { g.beginPath(); pts.forEach((p, i) => i ? g.lineTo(x + p[0]*s, y + p[1]*s) : g.moveTo(x + p[0]*s, y + p[1]*s)); g.stroke(); };
  g.save(); g.strokeStyle = color; g.lineWidth = w; g.lineCap = "round"; g.lineJoin = "round";
  L([[6, 41], [17, 29], [43, 58]]);                       // клюв и шея
  L([[17, 29], [35, 62], [50, 77], [65, 62], [93, 31], [57, 55]]);   // грудь, брюшко, хвост
  L([[43, 58], [39, 11], [57, 55]]);                      // крыло
  L([[48, 33], [68, 15], [61, 52]]);                      // второе крыло за ним
  L([[57, 55], [50, 77]]);                                // сгиб
  g.restore();
}
function pcIcons(){
  const CR = pcCrayon(), k = 3;
  const prep = (c, size) => { c.width = c.height = size*k; const g = c.getContext("2d"); if(g){ g.setTransform(k, 0, 0, k, 0, 0); g.clearRect(0, 0, size, size); } return g; };
  // «показать миру»: круглый штамп — бумажный кружок, двойной ободок краской, журавлик
  let g = prep(pcEl.share.querySelector("canvas"), 76);
  if(g){
    pcDisc(g, 38, 38, 35, "#fbf4e2");
    g.strokeStyle = "#b8432f"; g.lineJoin = "round";
    g.lineWidth = 2.2; g.stroke(pcRing(38, 38, 31, CR ? 0.7 : 0, 1.3));
    g.lineWidth = 0.9; g.stroke(pcRing(38, 38, 27.2, CR ? 0.5 : 0, 2.9));
    pcCrane(g, 16.5, 15.5, 0.43, "#3a2a24", 1.9);
  }
  // «в тетрадь»: та же тетрадь, что лежит на тележке, — коралловый переплёт, латунная ложка
  g = prep(pcEl.keep.querySelector("canvas"), 64);
  if(g){
    const cov = typeof nbCoverCol === "function" ? nbCoverCol() : null;   // сборка 111: в облике мелками обложка синяя, как в макете H
    const cover = cov ? cov[0] : typeof NB_COVER !== "undefined" ? NB_COVER : "#b5563f", spine = cov ? cov[1] : "#8a4b3c";
    const paper = typeof NB_PAPER !== "undefined" ? NB_PAPER : "#e8dcc0", brass = typeof NB_BRASS !== "undefined" ? NB_BRASS : "#d9a441";
    const box = (x, y, w, h, fill) => { if(CR && typeof crayonRect === "function") crayonRect(g, x, y, w, h, fill); else { g.fillStyle = fill; g.fillRect(x, y, w, h); } };
    g.save(); g.translate(32, 32); g.rotate(-0.06);
    box(-23, -17, 46, 34, cover); box(-23, 11, 46, 6, paper); box(-23, -17, 6, 34, spine);
    pcDisc(g, -3, -4, 4.6, brass); g.fillStyle = brass; g.fillRect(0, -5.2, 15, 2.4);
    g.restore();
  }
}

// ─────────────────────────── слой
const PC_CSS = `
#postcard{ position:absolute; inset:0; z-index:8; display:flex; flex-direction:column; align-items:center; justify-content:center;
  gap:18px; padding:14px 14px max(14px, env(safe-area-inset-bottom)); background:rgba(12,9,8,.74);
  opacity:0; transition:opacity .24s ease; touch-action:none; }
#postcard[hidden]{ display:none; }
#postcard.on{ opacity:1; }
#postcard:not(.on):not(.closing){ pointer-events:none; }
#postcard canvas{ position:static; inset:auto; display:block; width:auto; height:auto; }
#postcard #pcCard{ flex:none; max-width:100%; max-height:calc(100% - 128px); aspect-ratio:4/5;
  opacity:0; transform:scale(.97); transition:opacity .22s ease, transform .26s ease; }
#postcard.ready #pcCard{ opacity:1; transform:none; }
#pcRow{ flex:none; display:flex; gap:38px; align-items:flex-start; justify-content:center; }
#postcard button{ display:flex; flex-direction:column; align-items:center; justify-content:flex-start; gap:3px; min-width:84px; min-height:64px;
  margin:0; padding:0; background:none; border:0; border-radius:0; color:#f3e2bd; cursor:pointer; touch-action:manipulation;
  font:15px/1.15 Pangolin, "Comic Sans MS", system-ui, sans-serif; transition:opacity .2s ease; }
#postcard button:disabled{ opacity:.45; cursor:default; }
#postcard #pcShare canvas{ width:76px; height:76px; }
#postcard #pcKeep canvas{ width:64px; height:64px; margin:6px 0; }
#postcard button:active:not(:disabled) canvas{ transform:scale(.95); }
`;
function pcBuild(){
  if(pcEl) return pcEl;
  const stage = document.getElementById("stage");
  if(!stage || !document.createElement || !document.head) return null;
  const css = document.createElement("style"); css.textContent = PC_CSS; document.head.appendChild(css);
  const root = document.createElement("div"); root.id = "postcard"; root.hidden = true;
  root.innerHTML = '<canvas id="pcCard" width="' + PC_W + '" height="' + PC_H + '"></canvas><div id="pcRow">'
    + '<button id="pcShare" type="button" disabled><canvas></canvas><span>показать миру</span></button>'
    + '<button id="pcKeep" type="button"><canvas></canvas><span>в тетрадь</span></button></div>';
  stage.appendChild(root);
  pcEl = { root, card:root.querySelector("#pcCard"), share:root.querySelector("#pcShare"), keep:root.querySelector("#pcKeep") };
  pcIcons();
  // «Поделиться» зовётся прямо в обработчике касания: iOS не пускает его после ожидания.
  pcEl.share.addEventListener("click", e => { e.stopPropagation(); pcShare(); });
  pcEl.keep.addEventListener("click", e => { e.stopPropagation(); if(PC && performance.now() - PC.at < 350) return; postcardHide("keep"); });   // двойной тап по снимку не закрывает открытку
  root.addEventListener("click", e => {
    if(!PC || e.target === pcEl.card) return;               // тап по самому листу ничего не делает
    if(performance.now() - PC.at < 350) return;             // касание, которым карточку открыли
    postcardHide("out");
  });
  document.addEventListener("keydown", e => { if(PC && e.key === "Escape") postcardHide("esc"); });
  return pcEl;
}
// Картинка готовится заранее, сразу после рисунка: к касанию «показать миру» файл уже лежит.
// Сборка 109: считается сразу через toDataURL и в JPEG 0,92. toBlob в Chrome ждёт простоя главного потока, а стенд
// рисует кадр за кадром — на живой странице файл был готов через 6,8 с (замер 01.12), кнопка всё это время серая;
// PNG весил 2 МБ, JPEG — около 0,3 МБ. Кадр с листом сначала показывается, потом считается файл.
function pcBlob(card){
  const gen = ++pcGen;
  const done = blob => {
    if(PC !== card || gen !== pcGen || !blob) return;
    if(card.url) pcRevoke(card.url);
    card.blob = blob; card.url = URL.createObjectURL(blob);
    try{ card.file = new File([blob], "roti.jpg", { type:"image/jpeg" }); }catch(e){ card.file = null; }
    pcEl.share.disabled = false;
  };
  const make = () => {
    if(PC !== card || gen !== pcGen) return;
    try{
      const url = pcEl.card.toDataURL("image/jpeg", 0.92), bin = atob(url.slice(url.indexOf(",") + 1)), n = bin.length, u8 = new Uint8Array(n);
      for(let i = 0; i < n; i++) u8[i] = bin.charCodeAt(i);
      done(new Blob([u8], { type:"image/jpeg" }));
    }catch(e){ try{ pcEl.card.toBlob(done, "image/jpeg", 0.92); }catch(e2){} }
  };
  if(typeof requestAnimationFrame === "function") requestAnimationFrame(() => setTimeout(make, 0)); else setTimeout(make, 0);
}
function pcRevoke(url){ setTimeout(() => { try{ URL.revokeObjectURL(url); }catch(e){} }, 20000); }   // не сразу: скачивание файла могло только начаться
function pcShare(){
  const card = PC;
  if(!card || !card.url) return;
  const now = performance.now();
  if(card.sharing || now - (card.sharedAt || -1e9) < 400) return;   // меню уже открыто или открывается
  card.sharedAt = now;
  const f = card.file; let can = false;
  try{ can = !!f && typeof navigator !== "undefined" && typeof navigator.share === "function" && typeof navigator.canShare === "function" && navigator.canShare({ files:[f] }); }catch(e){ can = false; }
  if(can){
    // отмена (AbortError) — не ошибка; остальное тоже молча, строкой в журнал
    try{
      card.sharing = true;
      Promise.resolve(navigator.share({ files:[f] })).then(() => { card.sharing = false; pcLog("card-share", { how:"shared" }); },
        err => { card.sharing = false; pcLog("card-share", { how:err && err.name === "AbortError" ? "cancel" : "fail:" + String(err && err.name || err).slice(0, 30) }); });
    }catch(e){ card.sharing = false; pcLog("card-share", { how:"fail:" + String(e && e.name || e).slice(0, 30) }); }
    return;
  }
  const touchOnly = typeof matchMedia === "function" && matchMedia("(pointer:coarse)").matches;
  if(touchOnly){                                            // телефон без «Поделиться» с файлом (старый iOS, браузер внутри приложения): скачивание там молчит
    try{ const w = window.open(card.url, "_blank"); pcLog("card-share", { how:w ? "open" : "fail:open" }); }catch(e){ pcLog("card-share", { how:"fail:open" }); }
    return;
  }
  try{                                                      // на компьютере «Поделиться» с файлом нет — картинка скачивается
    const a = document.createElement("a"); a.href = card.url; a.download = "roti.jpg"; a.style.display = "none";
    document.body.appendChild(a); a.click(); a.remove();
    pcLog("card-share", { how:"file" });
  }catch(e){ pcLog("card-share", { how:"fail:file" }); }
}
// Открыть карточку снимка. true — открыта (тетрадь под ней остаётся как была).
function postcardShow(snap, from){
  if(!pcCan() || !snap || typeof snap.img !== "string" || !snap.img || (typeof eveDev !== "undefined" && eveDev)) return false;
  const el = pcBuild(); if(!el) return false;
  if(PC && PC.url) pcRevoke(PC.url);
  const card = { snap, from:from || "", ph:pcPhase(snap), at:performance.now(), blob:null, file:null, url:null, sharedAt:0 };
  PC = card; pcTap = null;
  el.share.disabled = true;
  el.root.classList.remove("on", "ready"); el.root.hidden = false;
  void el.root.offsetWidth;                                 // слой и лист проявляются плавно, без вспышки
  el.root.classList.add("on");
  const finish = () => {
    if(PC !== card) return;
    postcardPaint(snap, el.card); pcBlob(card);
    el.root.classList.add("ready");
  };
  const wait = pcMissing(snap, card.ph);
  if(!wait.length) finish();
  else {
    let painted = false;
    Promise.race([Promise.all(wait), new Promise(res => setTimeout(res, PC_WAIT_MS))]).then(() => { painted = true; finish(); }, () => { painted = true; finish(); });
    Promise.all(wait).then(() => { if(painted && PC === card && !card.sharing){ if(card.url) pcRevoke(card.url); card.blob = card.file = card.url = null; if(pcEl) pcEl.share.disabled = true; finish(); } }, () => {});   // опоздавшее — дорисовать
  }
  pcLog("card", { from:card.from, to:snap.to, ph:card.ph });
  return true;
}
function postcardHide(how){
  if(!PC) return;
  const card = PC; PC = null; pcGen++;
  if(card.url) pcRevoke(card.url);
  if(!pcEl) return;
  const root = pcEl.root;
  root.classList.remove("on", "ready"); root.classList.add("closing");   // 280 мс гаснет и ещё ловит касания: второй тап не уходит в тетрадь
  setTimeout(() => { root.classList.remove("closing"); if(!PC) root.hidden = true; }, 280);
  if(typeof eveIdleAt !== "undefined") eveIdleAt = performance.now();   // кольцо «тронь здесь» не вспыхивает сразу после открытки
}

// ─────────────────────────── ночной кадр: тап по карточке над стойкой (evening.js зовёт под typeof)
function pcNightAt(cx, cy){
  if(typeof nightFrameOn !== "function" || !nightFrameOn() || typeof nightRow !== "function" || typeof nightSnaps !== "function") return null;
  const G = eveGeo(), p = evePt(cx, cy), R = nightRow(G), pad = 4*G.u;
  // сборка 111: в облике мелками мишень — весь лист открытки (nightCardBox), в прежнем — квадрат снимка
  const box = (i, old) => typeof nightCardBox === "function" ? nightCardBox(R, i, old) : (C => C && { x:C.x, y:C.y, w:C.s, h:C.s })(old ? R.past[i] : R.cells[i]);
  const hit = (B, s) => B && s && s.img && p.x >= B.x - pad && p.x <= B.x + B.w + pad && p.y >= B.y - pad && p.y <= B.y + B.h + pad;
  const today = nightSnaps(), past = typeof nightPast === "function" ? nightPast() : [];
  for(let i = 0; i < R.cells.length; i++) if(hit(box(i, false), today[i])) return today[i];
  for(let i = 0; i < R.past.length; i++) if(hit(box(i, true), past[i])) return past[i];   // вчерашние, строкой ниже
  return null;
}
function postcardDown(id, cx, cy){
  if(!pcCan()) return false;
  if(PC) return true;                                       // пока карточка открыта, тележка молчит
  const s = pcNightAt(cx, cy);
  if(!s) return false;
  pcTap = { id, x:cx, y:cy, snap:s };
  return true;
}
function postcardUp(id, cx, cy, cancel){
  if(!pcTap || pcTap.id !== id) return false;
  const t = pcTap; pcTap = null;
  if(cancel) return true;
  const moved = Number.isFinite(cx) && Number.isFinite(cy) ? Math.hypot(cx - t.x, cy - t.y) : 0;
  if(moved <= PC_TAP && pcNightAt(t.x, t.y) === t.snap) postcardShow(t.snap, "night");
  return true;
}

// Где что, в CSS px окна — для проверок касаниями.
function postcardSpots(){
  const box = el => { if(!el) return null; const r = el.getBoundingClientRect(); return { x:r.left + r.width/2, y:r.top + r.height/2, w:r.width, h:r.height, left:r.left, top:r.top }; };
  let can = false;
  try{ can = !!(PC && PC.file) && typeof navigator.share === "function" && typeof navigator.canShare === "function" && navigator.canShare({ files:[PC.file] }); }catch(e){}
  return { open:!!PC, shown:!!(pcEl && !pcEl.root.hidden), ready:!!(PC && PC.url), from:PC ? PC.from : null, to:PC ? PC.snap.to : null, ph:PC ? PC.ph : null,
    text:PC ? [pcWhen(PC.snap.ts), PC_WHERE[PC.ph]] : null, kb:PC && PC.blob ? Math.round(PC.blob.size/1024) : 0, type:PC && PC.blob ? PC.blob.type : null, share:can,
    card:pcEl && PC ? box(pcEl.card) : null, shareBtn:pcEl && PC ? box(pcEl.share) : null, keepBtn:pcEl && PC ? box(pcEl.keep) : null };
}
