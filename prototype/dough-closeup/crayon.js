// Сборка 103: облик «восковые мелки на крафт-бумаге» (вариант H, выбор владелицы 23.11; макет — mockups/ui/H/).
// Стенд рисуется как раньше, меняется только одежда: небо и место над стойкой — запечённая картинка макета H
// для настоящего часа телефона (утро — у школы, день — у причала, вечер — канал, ночь — рынок, глубокая ночь —
// тележка спит), стол — стальная полоса мелком, тава — воронёный круг с рваным краем мелка, поверх всего кадра —
// зубец бумаги (как мелок цепляется за крафт). Физика, жесты и раскладка не меняются.
// Выключить: ?look=old (запоминается на устройстве), включить обратно: ?look=crayon. Час для проверки: ?h=19.5.
const CRAYON_PH = {
  morning: { sky:"#f3e2b0", table:"#b7c4c4", line:"#d4e8ea", tint:null,       tintA:0,    counter:["#b0703c","#8a5228"], ink:"#3a2a24", awn:["#3f9a93","#f3e6c8"] },
  day:     { sky:"#efe2c0", table:"#c3cbc8", line:"#f4f6ee", tint:null,       tintA:0,    counter:["#b0703c","#8a5228"], ink:"#3a2a24", awn:["#3f9a93","#f3e6c8"] },
  evening: { sky:"#e9a05c", table:"#b4a6a6", line:"#f2b06e", tint:"#ffc9a3",  tintA:0.10, counter:["#8a5030","#5c3420"], ink:"#fbe8c8", awn:["#39887f","#ecd9b4"] },
  night:   { sky:"#1f2150", table:"#8f8fa6", line:"#ffd25e", tint:"#5f62a3",  tintA:0.16, counter:["#6e4430","#3f2a22"], ink:"#f3e6c8", awn:["#2e6f73","#c9c0b4"] },
  deep:    { sky:"#262a3d", table:"#6f7084", line:"#b9b7d8", tint:"#3b3f7a",  tintA:0.18, counter:["#5a3c30","#33241e"], ink:"#dcd6f0", awn:["#285a62","#a9a4a8"] },
};
// Навес (сборка «одной рукой», #114): бирюза и крем макета H (awn1 #3f9a93, awn2 #f3e6c8); вечером и ночью полосы
// глуше, как стойка — под навесом свет лампы слабее, чем на столе.
const CRAYON_V = "2026-12-01-b105";
let crayonOn = false, crayonPhase = "evening", crayonBand = null, crayonTableImg = null, crayonTablePat = null, crayonTooth = null, crayonToothPat = null;

function crayonHour(){
  try {
    const q = new URLSearchParams(location.search).get("h");
    if(q === "next") return crayonNextHour();
    const h = parseFloat(q); if(isFinite(h)) return h;
  } catch(e) {}
  const d = new Date(); return d.getHours() + d.getMinutes()/60;
}
// Те же границы, что в макете H: до 5 — глубокая ночь, до 11 — утро, до 16 — день, до 19:30 — вечер, дальше ночь.
function crayonPhaseOf(h){ h = ((h%24)+24)%24; return h<5 ? "deep" : h<11 ? "morning" : h<16 ? "day" : h<19.5 ? "evening" : "night"; }
const CRAYON_ORDER = ["deep", "morning", "day", "evening", "night"], CRAYON_START = { deep:0, morning:5, day:11, evening:16, night:19.5 };
function crayonNextPhase(p){ return CRAYON_ORDER[(CRAYON_ORDER.indexOf(p) + 1) % CRAYON_ORDER.length]; }
// Для проверок (тесто на часть дня, evening.js): ?h=next — час, когда начинается часть дня, следующая за той, чей
// запас теста записан в сохранении (roti_evening.day = "дата|фаза"); без записи — следующая за настоящей. Считается
// один раз при открытии: каждая перезагрузка с ?h=next шагает на одну часть дня вперёд.
let crayonNextH = null;
function crayonNextHour(){
  if(crayonNextH !== null) return crayonNextH;
  let p = null;
  try { const s = JSON.parse(localStorage.getItem("roti_evening") || "null"); if(s && typeof s.day === "string") p = s.day.split("|")[1]; } catch(e) {}
  if(!CRAYON_START.hasOwnProperty(p)){ const d = new Date(); p = crayonPhaseOf(d.getHours() + d.getMinutes()/60); }
  return crayonNextH = CRAYON_START[crayonNextPhase(p)] + 0.25;
}

function crayonWanted(){
  try {
    const q = new URLSearchParams(location.search).get("look");
    if(q === "old" || q === "crayon"){ try { localStorage.setItem("roti_look", q); } catch(e) {} return q === "crayon"; }
    return (localStorage.getItem("roti_look") || "crayon") === "crayon";
  } catch(e) { return true; }
}

// Зубец бумаги: мелкие светлые и тёмные крапины, вытянутые по ходу мелка. Рисуется один раз в плитку 256².
function crayonMakeTooth(){
  const c = document.createElement("canvas"); c.width = c.height = 256;
  const q = c.getContext("2d"); let s = 7;
  const rnd = () => (s = (s*16807) % 2147483647) / 2147483647;
  for(let i=0;i<2600;i++){
    const x = rnd()*256, y = rnd()*256, w = 1 + rnd()*5, dark = rnd() < 0.55;
    q.fillStyle = dark ? `rgba(70,40,20,${0.10 + rnd()*0.22})` : `rgba(255,246,220,${0.10 + rnd()*0.25})`;
    q.fillRect(x, y, w, 1 + (rnd() < 0.3 ? 1 : 0));
  }
  return c;
}

function crayonInit(){
  if(typeof document === "undefined" || typeof Image === "undefined") return;   // Node-проверки: облик не нужен
  crayonOn = crayonWanted();
  try { document.body.classList.toggle("crayon", crayonOn); } catch(e) {}
  if(!crayonOn) return;
  crayonPhase = crayonPhaseOf(crayonHour());
  const band = new Image(); band.onload = () => { crayonBand = band; }; band.src = `crayon/band-${crayonPhase}.jpg?v=${CRAYON_V}`;
  const tab = new Image(); tab.onload = () => { crayonTableImg = tab; crayonTablePat = null; }; tab.src = `crayon/table-${crayonPhase}.jpg?v=${CRAYON_V}`;
  crayonTooth = crayonMakeTooth();
  // Час идёт: раз в минуту проверяем, не сменилась ли фаза. Сцена меняется только между роти (решение 23.11:
  // смена часа не прерывает руки), поэтому новая фаза ждёт, пока на столе и таве пусто.
  setInterval(() => {
    const p = crayonPhaseOf(crayonHour());
    if(p === crayonPhase || (typeof dish !== "undefined" && dish) || (typeof stepNo !== "undefined" && stepNo > 1)) return;
    crayonPhase = p; crayonBand = null; crayonTableImg = null; crayonTablePat = null;
    const b = new Image(); b.onload = () => { crayonBand = b; }; b.src = `crayon/band-${p}.jpg?v=${CRAYON_V}`;
    const t = new Image(); t.onload = () => { crayonTableImg = t; }; t.src = `crayon/table-${p}.jpg?v=${CRAYON_V}`;
  }, 60000);
}

// Рваный край мелка: эллипс из коротких штрихов с дрожью радиуса (детерминированно, без мерцания между кадрами).
function crayonEllipse(g, cx, cy, rx, ry, fill, jit, seed){
  g.fillStyle = fill; g.beginPath();
  const n = 72;
  for(let i=0;i<=n;i++){
    const a = i/n*Math.PI*2, k = 1 + jit*(Math.sin(a*7 + seed) * 0.5 + Math.sin(a*13 + seed*2.3) * 0.35 + Math.sin(a*29 + seed*0.7) * 0.15);
    const x = cx + Math.cos(a)*rx*k, y = cy + Math.sin(a)*ry*k;
    if(i) g.lineTo(x, y); else g.moveTo(x, y);
  }
  g.fill();
}

// Стол и тава мелком. Возвращает true, если нарисовал (тогда обычный стол не рисуется).
function crayonDrawTable(g, sx, sy){
  if(!crayonOn || (typeof frameOn !== "undefined" && frameOn)) return false;
  const P = CRAYON_PH[crayonPhase], W = cv.width*sx, H = cv.height*sy;
  g.fillStyle = P.table; g.fillRect(0, 0, W, H);
  if(crayonTableImg){
    if(!crayonTablePat){ crayonTablePat = g.createPattern(crayonTableImg, "repeat"); }
    if(crayonTablePat){
      const k = W / crayonTableImg.width;
      crayonTablePat.setTransform && crayonTablePat.setTransform(new DOMMatrix([k, 0, 0, k, 0, 0]));
      g.fillStyle = crayonTablePat; g.fillRect(0, 0, W, H);
    }
  }
  if(panKnock){ g.save(); g.translate(0, -panKnock*sy); }
  const pcx = prX(panC.x, panC.y)*sx, pcy = prY(panC.x, panC.y)*sy, rx = PAN_R*sx, ry = PAN_R*TILT*sy;
  crayonEllipse(g, pcx + rx*0.03, pcy + ry*0.11, rx*1.12, ry*1.15, crayonShade(g) || "rgba(40,25,20,0.35)", 0.020, 1.1);   // тень на столе: штрихом, вниз и вправо
  crayonEllipse(g, pcx, pcy, rx*1.07, ry*1.07, "#1f1d22", 0.016, 2.3);                         // борт
  crayonEllipse(g, pcx, pcy, rx*0.98, ry*0.98, "#2f2d33", 0.012, 3.7);                         // плита
  // штрихи мелка по плите: ход руки по кругу, светлее к краю
  g.save(); g.globalAlpha = 0.22; g.strokeStyle = "#6a6672"; g.lineWidth = Math.max(1, 2*sx);
  for(let i=0;i<5;i++){ g.beginPath(); g.ellipse(pcx, pcy, rx*(0.45 + i*0.11), ry*(0.45 + i*0.11), 0, 0.3 + i, 2.2 + i*0.9); g.stroke(); }
  g.globalAlpha = 0.30; g.strokeStyle = "#cfd6e8";
  g.beginPath(); g.ellipse(pcx - rx*0.22, pcy - ry*0.30, rx*0.32, ry*0.22, -0.3, Math.PI*1.05, Math.PI*1.55); g.stroke();   // блик
  g.restore();
  // сборка 105: лужица маргарина в покое — едва заметный отсвет (яркое горчичное пятно в центре кадра читалось
  // яичницей и тянуло взгляд); язычки газа под бортом — синие, пока на таве лежит лист
  g.save(); g.globalAlpha = 0.45;
  crayonEllipse(g, pcx, pcy, rx*0.24, ry*0.24, "#8a6c2c", 0.05, 5.1);   // лужица маргарина
  crayonEllipse(g, pcx - rx*0.03, pcy - ry*0.04, rx*0.11, ry*0.11, "#cfae52", 0.07, 6.2);
  g.restore();
  if(typeof phase !== "undefined" && phase === "PAN" && typeof dish !== "undefined" && dish){
    const t = performance.now()/1000;
    for(let i=0;i<9;i++){
      const a = Math.PI*(0.14 + 0.72*i/8), fl = 1 + 0.25*Math.sin(t*7 + i*1.9);
      crayonEllipse(g, pcx + Math.cos(a)*rx*1.02, pcy + Math.sin(a)*ry*1.06 + ry*0.05, rx*0.022, ry*0.085*fl, "#5587e1", 0.10, i + 0.3);
    }
  }
  drawFatAndButter(g, sx, sy);
  if(panKnock) g.restore();
  drawPanGlow(g, sx, sy);
  drawStretchTarget(g, sx, sy);
  return true;
}

// Небо и место над стойкой: картинка макета H, по ширине кадра, низом к стойке. Возвращает true, если нарисовал.
function crayonDrawSky(g, sx, sy, G){
  if(!crayonOn) return false;
  // сборка 105: пока картинка места грузится (сеть телефона), небо — ровный цвет этого часа, а не чужой блок
  if(!crayonBand){ g.fillStyle = CRAYON_PH[crayonPhase].sky; g.fillRect(0, 0, G.W*sx, G.counter.y1*sy); return true; }
  // Одной рукой (#114): низ картинки места (борт тележки макета, банки, бананы, яйца — нижние 19 %) не рисуется:
  // стойка стала низкой, и старая нарисованная стойка торчала бы над ней и по бокам. Место встаёт на стойку водой и землёй.
  const W = G.W*sx, bottom = G.counter.y1*sy, K = CRAYON_BAND_KEEP, h = W * crayonBand.height * K / crayonBand.width;
  if(bottom - h > 0){ g.fillStyle = CRAYON_PH[crayonPhase].sky; g.fillRect(0, 0, W, bottom - h + 1); }
  g.drawImage(crayonBand, 0, 0, crayonBand.width, crayonBand.height*K, 0, bottom - h, W, h);
  return true;
}
const CRAYON_BAND_KEEP = 0.81;
// Полосатый навес тележки у верхнего края кадра: n полос (бирюза / крем), низ каждой — зубец-дуга. Рисуется мелком
// (crayonQuad: рваный край, косой штрих, контур) один раз в свой холст и дальше кладётся картинкой — девять контуров
// со штрихом каждый кадр были бы лишней работой. Размеры — eveGeo().awn (evening.js), цвета — CRAYON_PH[фаза].awn.
let crayonAwnCache = null;
function crayonAwning(g, sx, sy, G){
  if(!crayonOn || !G || !G.awn || typeof Path2D === "undefined" || typeof document === "undefined") return false;
  const W = Math.round(G.W*sx), y1 = G.awn.y1*sy, d = G.awn.drop*sy, H = Math.ceil(y1 + d) + 4, key = W + "x" + H + crayonPhase;
  if(!crayonAwnCache || crayonAwnCache.key !== key){
    const c = document.createElement("canvas"); c.width = W; c.height = H;
    const q = c.getContext("2d"), P = CRAYON_PH[crayonPhase].awn, n = G.awn.n, w = W/(n - 0.4), x00 = -w*0.2;
    for(let i=0;i<n;i++){
      const x = x00 + i*w, pts = [{ x, y:-8 }, { x:x + w, y:-8 }, { x:x + w, y:y1 }];
      for(let k=1;k<6;k++) pts.push({ x:x + w - w*k/6, y:y1 + d*Math.sin(Math.PI*k/6) });   // зубец: дуга вниз
      pts.push({ x, y:y1 });
      crayonQuad(q, pts, P[i%2]);
    }
    // шов кромки: одна неровная линия мелком поперёк полос
    q.globalAlpha = 0.45; q.strokeStyle = crayonDarker(P[0], 0.55); q.lineWidth = Math.max(1, y1*0.03); q.beginPath();
    for(let x = 0; x <= W; x += 18) x ? q.lineTo(x, y1*0.80 + Math.sin(x*0.031)*y1*0.02) : q.moveTo(x, y1*0.80);
    q.stroke();
    crayonAwnCache = { key, c };
  }
  g.drawImage(crayonAwnCache.c, 0, 0);
  return true;
}
// Пока лампа не горит, кадр под небом приглушён (вечерняя механика «тронь лампу»). Днём слабее, ночью сильнее.
function crayonDim(){ return crayonOn ? { morning:0.14, day:0.10, evening:0.32, night:0.50, deep:0.55 }[crayonPhase] : 0.55; }
function crayonCounter(){ return crayonOn ? CRAYON_PH[crayonPhase].counter : null; }

// ─────────────── Тени штрихом (#114): в облике мелками тень — не серое пятно, а косой штрих тёплого тёмного цвета
// этого часа (STYLE.md: «тень — штрихом, не градиентом»). crayonShade(g) отдаёт узор для g.fillStyle: плитка со
// штрихами «\» (как штрих внутри предметов), нажим неровный, с пропусками; под штрихом — слабая заливка тем же
// цветом, чтобы пятно тени читалось целиком. dark — тень на чёрной таве: там цвет часа не виден, штрих почти чёрный.
// Узор привязан к холсту (или к слою блюда), поэтому не «кипит». Облик выключен — null: вызывающий рисует как раньше.
const CRAYON_SHADE = { morning:"#6b4a3c", day:"#6b4d3a", evening:"#5a2f3c", night:"#241c40", deep:"#17152c", pan:"#0d0809" };
const crayonShadeTiles = {}, crayonShadePats = typeof WeakMap !== "undefined" ? new WeakMap() : null;
function crayonShadeTile(col){
  const T = 128, c = document.createElement("canvas"); c.width = c.height = T;
  const q = c.getContext("2d"); let s = 11;
  const rnd = () => (s = (s*16807) % 2147483647) / 2147483647;
  q.globalAlpha = 0.16; q.fillStyle = col; q.fillRect(0, 0, T, T);
  q.strokeStyle = col; q.lineCap = "round"; q.lineJoin = "round";
  for(let i=0;i<8;i++){
    const c0 = i*16 + 4, w = 3.4 + rnd()*2.0, a = 0.46 + rnd()*0.28, ph = rnd()*6.283, cut = [];
    for(let t = 0; t <= T; t += 8) cut.push(rnd() < 0.10);
    for(const off of [-T, 0, T]){                          // тот же штрих со сдвигом на плитку: на стыках плиток узор сходится
      q.globalAlpha = a; q.lineWidth = w; q.beginPath();
      let pen = false;
      for(let t = 0, k = 0; t <= T; t += 8, k++){
        const x = c0 + off + t + Math.sin(t/T*12.566 + ph)*1.6;
        if(cut[k]){ pen = false; continue; }
        if(pen) q.lineTo(x, t); else { q.moveTo(x, t); pen = true; }
      }
      q.stroke();
    }
  }
  return c;
}
function crayonShadeCol(dark){ return CRAYON_SHADE[dark ? "pan" : crayonPhase] || CRAYON_SHADE.evening; }
function crayonShade(g, dark){
  if(!crayonOn || !crayonShadePats || !g || typeof g.createPattern !== "function" || typeof DOMMatrix === "undefined") return null;
  const key = dark ? "pan" : crayonPhase, W = typeof cv !== "undefined" && cv ? cv.width : 0;
  let M = crayonShadePats.get(g);
  if(!M || M.w !== W){ M = { w:W }; crayonShadePats.set(g, M); }
  if(M[key] === undefined){
    const tile = crayonShadeTiles[key] || (crayonShadeTiles[key] = crayonShadeTile(crayonShadeCol(dark)));
    const pat = g.createPattern(tile, "repeat");
    if(pat && pat.setTransform){ const k = Math.max(1, W/520)*0.5; pat.setTransform(new DOMMatrix([k, 0, 0, k, 0, 0])); }
    M[key] = pat || null;
  }
  return M[key];
}
// Тень-штрих овалом с рваным краем: под банкой, бутылочкой, псом. false — облик выключен, рисуй прежнюю.
function crayonShadow(g, cx, cy, rx, ry, dark){
  const p = crayonShade(g, dark); if(!p) return false;
  crayonEllipse(g, cx, cy, rx, ry, p, 0.03, (rx*0.71 + ry*1.37) % 6.283); return true;
}

// Поверх всего кадра: зубец бумаги и лёгкий тон часа (вечер теплее, ночь синее).
function crayonOver(c){
  if(!crayonOn || !crayonTooth) return;
  const P = CRAYON_PH[crayonPhase], cvs = c.canvas;
  c.save();
  if(P.tint && P.tintA){ c.globalCompositeOperation = "soft-light"; c.globalAlpha = P.tintA*2.2; c.fillStyle = P.tint; c.fillRect(0, 0, cvs.width, cvs.height); }
  c.globalCompositeOperation = "source-over"; c.globalAlpha = 0.55;
  // сборка 105: узор зубца создаётся один раз на холст и ширину, а не каждый кадр
  if(!crayonToothPat || crayonToothPat.c !== c || crayonToothPat.w !== cvs.width){
    const pat = c.createPattern(crayonTooth, "repeat");
    if(pat){ const k = Math.max(1, cvs.width/520); pat.setTransform && pat.setTransform(new DOMMatrix([k, 0, 0, k, 0, 0])); }
    crayonToothPat = { c, w:cvs.width, pat };
  }
  if(crayonToothPat.pat){ c.fillStyle = crayonToothPat.pat; c.fillRect(0, 0, cvs.width, cvs.height); }
  c.restore();
}

// ─────────────── Сборка 104: предметы на стойке и пёс — мелком
// Миска с шариками, радио, крышка, лампа, лотки с роти и пёс рисуются теми же овалами и прямоугольниками, что раньше
// (место и размер — прежние, касания не меняются), но край у них рваный, внутри — штрих мелка, по краю — контур
// темнее заливки. Цвета — из палитры макета H. Форма края зависит только от размера предмета, не от места:
// крышка в руке и пёс поверх роти не «дрожат» при движении.
const CRAYON_PROP = {
  bowlRim:"#8e9b9b", bowlIn:"#56605f", ball:"#f3e2bd",
  radio:"#b8432f", radioSpk:"#3a2a24", radioDial:"#e9c25a", radioAnt:"#7c706a",
  lidRim:"#7c8a8a", lidTop:"#b4bfbc", lidKnob:"#7e5226",   // сборка 105: крышка — светлый алюминий с деревянной ручкой: тёмная читалась второй тавой
  lampOn:"#e9733a", lampOff:"#5a4a42", bulbOn:"#ffd25e", bulbOff:"#6e6258", cordOn:"#3a2a24", cordOff:"#5a4a42",
  lump:"#f3e2bd", tray:"#efe3c6", roti:"#e9a53c", rotiEdge:"#b8621c", rotiCut:"rgba(126,60,16,.75)",
  fur:"#c9a878", ear:"#8a6a44", dark:"#3a2a24",
  board:"#c08a52", boardEdge:"#7e5226", trayPaper:"#f1e4c4", trayRim:"#c9b48a",
};
function crayonCol(key, old){ return crayonOn && CRAYON_PROP[key] ? CRAYON_PROP[key] : old; }
function crayonDarker(c, f){
  const m = /^#([0-9a-f]{2})([0-9a-f]{2})([0-9a-f]{2})$/i.exec(c);
  if(!m) return "rgba(40,25,20,0.5)";
  const d = i => Math.round(parseInt(m[i], 16)*f);
  return `rgb(${d(1)},${d(2)},${d(3)})`;
}
// Заливка готового контура как мелком: цвет, косой штрих темнее (тень снизу справа), контур темнее заливки.
function crayonFillPath(g, path, fill, x0, y0, w, h, grain){
  g.fillStyle = fill; g.fill(path);
  const m = Math.min(w, h), dark = crayonDarker(fill, 0.72);
  if(grain && m >= 10){
    // волокно тика: волнистые штрихи вдоль доски
    g.save(); g.clip(path); g.globalAlpha = 0.32; g.strokeStyle = dark; g.lineWidth = Math.max(1, m*0.02); g.beginPath();
    for(let i=1;i<6;i++){
      const yy = y0 + h*i/6;
      g.moveTo(x0, yy);
      for(let x = x0; x <= x0 + w; x += 24) g.lineTo(x, yy + Math.sin(x*0.021 + i*1.7)*m*0.03);
    }
    g.stroke(); g.restore();
  } else if(m >= 10){
    g.save(); g.clip(path);
    g.globalAlpha = 0.28; g.strokeStyle = dark; g.lineWidth = Math.max(1, m*0.035); g.beginPath();
    const step = Math.max(3, m*0.13);
    for(let t = -h; t < w; t += step){ g.moveTo(x0 + t + h*0.45, y0 + h*0.45); g.lineTo(x0 + t + h*1.05, y0 + h*1.05); }
    g.stroke(); g.restore();
  }
  if(m >= 4){
    g.save(); g.globalAlpha = 0.6; g.strokeStyle = dark; g.lineWidth = Math.max(1, Math.min(2.6, m*0.06)); g.lineJoin = "round";
    g.stroke(path); g.restore();
  }
}
function crayonBlob(g, cx, cy, rx, ry, fill, rot){
  if(!/^#/.test(fill)){ g.fillStyle = fill; g.beginPath(); g.ellipse(cx, cy, rx, ry, rot || 0, 0, Math.PI*2); g.fill(); return; }
  const seed = (rx*0.71 + ry*1.37) % 6.283, jit = Math.min(0.08, 1.4/Math.max(4, rx, ry));
  const n = 40, c = Math.cos(rot || 0), s = Math.sin(rot || 0);
  const P = new Path2D();
  for(let i=0;i<n;i++){
    const a = i/n*Math.PI*2, k = 1 + jit*(Math.sin(a*5 + seed)*0.55 + Math.sin(a*11 + seed*2.3)*0.30 + Math.sin(a*23 + seed*0.7)*0.15);
    const px = Math.cos(a)*rx*k, py = Math.sin(a)*ry*k, x = cx + px*c - py*s, y = cy + px*s + py*c;
    if(i) P.lineTo(x, y); else P.moveTo(x, y);
  }
  P.closePath();
  crayonFillPath(g, P, fill, cx - rx, cy - ry, 2*rx, 2*ry);
}
function crayonRect(g, x, y, w, h, fill, grain){
  if(w < 4 || h < 4 || !/^#/.test(fill)){ g.fillStyle = fill; g.fillRect(x, y, w, h); return; }
  const seed = (w*0.37 + h*0.91) % 6.283, amp = Math.min(1.2, Math.min(w, h)*0.06);
  const pts = [[x, y], [x + w, y], [x + w, y + h], [x, y + h]];
  const P = new Path2D(); P.moveTo(x, y);
  for(let e=0;e<4;e++){
    const [ax, ay] = pts[e], [bx, by] = pts[(e + 1)%4], len = Math.hypot(bx - ax, by - ay), n = Math.max(1, Math.round(len/14));
    const nx = -(by - ay)/len, ny = (bx - ax)/len;
    for(let i=1;i<=n;i++){
      const t = i/n, j = i === n ? 0 : amp*Math.sin(i*2.7 + e*1.9 + seed);
      P.lineTo(ax + (bx - ax)*t + nx*j, ay + (by - ay)*t + ny*j);
    }
  }
  P.closePath();
  crayonFillPath(g, P, fill, x, y, w, h, grain);
}
// Четырёхугольник в наклоне стола (доска, лоток): рваный край по сторонам, заливка, штрих или волокно, контур.
function crayonQuad(g, q, fill, grain){
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
  for(const p of q){ x0 = Math.min(x0, p.x); y0 = Math.min(y0, p.y); x1 = Math.max(x1, p.x); y1 = Math.max(y1, p.y); }
  const w = x1 - x0, h = y1 - y0, seed = (w*0.37 + h*0.91) % 6.283, amp = Math.min(1.4, Math.min(w, h)*0.02);
  const P = new Path2D(); P.moveTo(q[0].x, q[0].y);
  for(let e=0;e<q.length;e++){
    const a = q[e], b = q[(e + 1)%q.length], len = Math.hypot(b.x - a.x, b.y - a.y) || 1, n = Math.max(1, Math.round(len/16));
    const nx = -(b.y - a.y)/len, ny = (b.x - a.x)/len;
    for(let i=1;i<=n;i++){
      const t = i/n, j = i === n ? 0 : amp*Math.sin(i*2.7 + e*1.9 + seed);
      P.lineTo(a.x + (b.x - a.x)*t + nx*j, a.y + (b.y - a.y)*t + ny*j);
    }
  }
  P.closePath();
  crayonFillPath(g, P, fill, x0, y0, w, h, grain);
}

crayonInit();
