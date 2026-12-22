// ══════════════════════════════════════════════════════════════ UTILIDADES
const $ = id => document.getElementById(id);
const esc = v => String(v == null ? '' : v).replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;');
const _mem = {};
// Prefijo hx_ : en GitHub Pages todas tus apps comparten dominio y, por tanto, localStorage.
function lsGet(key, def) {
  try { const v = localStorage.getItem(key); return v == null ? def : JSON.parse(v); }
  catch (e) { return key in _mem ? JSON.parse(_mem[key]) : def; }
}
function lsSet(key, val) {
  const s = JSON.stringify(val);
  _mem[key] = s;
  try { localStorage.setItem(key, s); } catch (e) {}
}
const K = { set:'hx_settings', log:'hx_log', checks:'hx_checks', lessons:'hx_lessons', novato:'hx_novato', sim:'hx_sim', sims:'hx_sims' };

function todayISO() {
  const n = new Date();
  return `${n.getFullYear()}-${String(n.getMonth() + 1).padStart(2, '0')}-${String(n.getDate()).padStart(2, '0')}`;
}
const fmtDateEs = (iso, o) => new Date(iso + 'T12:00:00Z').toLocaleDateString('es-ES', Object.assign({ timeZone:'UTC' }, o || { weekday:'short', day:'numeric', month:'short' }));
function parseKm(s) { const n = parseFloat(String(s || '').replace(',', '.')); return n > 0 ? n : 0; }
// "29:57", "29'57" → m:s · "1:52:30" → h:m:s
function parseDur(s) {
  const p = String(s || '').trim().split(/[^0-9]+/).filter(Boolean).map(Number);
  if (!p.length) return 0;
  return p.length === 1 ? p[0] * 60 : p.length === 2 ? p[0] * 60 + p[1] : p[0] * 3600 + p[1] * 60 + p[2];
}
function fmtPace(sec) { sec = Math.floor(sec + 1e-6); return `${Math.floor(sec / 60)}'${String(sec % 60).padStart(2, '0')}"`; }
function fmtDur(sec) {
  sec = Math.round(sec);
  const h = Math.floor(sec / 3600), m = Math.floor((sec % 3600) / 60), s = String(sec % 60).padStart(2, '0');
  return h ? `${h}:${String(m).padStart(2, '0')}:${s}` : `${m}:${s}`;
}
const fmtNum = (x, d) => x.toFixed(d).replace('.', ',');
const signed = (x, txt) => (x > 0 ? '+' : x < 0 ? '−' : '±') + txt;

// ══════════════════════════════════════════════════════════════ AJUSTES, CALENDARIO Y MARCADORES
const settings = () => Object.assign({ cat:'', race:DEFAULT_RACE, t15:'', est:{} }, lsGet(K.set, {}));
let SCHEDULE, CHECK_LIST, RACE;
function rebuildPlan() {
  RACE = raceDateError(settings().race) ? DEFAULT_RACE : settings().race;
  SCHEDULE = buildSchedule(RACE);
  CHECK_LIST = buildChecks(SCHEDULE, RACE);
}
rebuildPlan();
function setSetting(k, v) { const s = settings(); s[k] = v; lsSet(K.set, s); }
const category = () => CATEGORIES.find(c => c.id === settings().cat) || CATEGORIES[0];

// Tu tiempo del 15K: el que escribas aquí o, si abres esta app en el mismo navegador que la del 15K, el que apuntaste allí.
function t15Sec() {
  const own = parseDur(settings().t15); if (own) return own;
  const old = (lsGet('mm21k_checks', {}) || {}).race;
  return old ? parseDur(old.tiempo) : 0;
}
const P15 = () => t15Sec() / 15;
const PACE = { serie:[-20, -10, '15K −10/20"'], tempo:[-5, 5, 'ritmo 15K'], hx:[15, 30, 'ritmo HYROX (15K +15/30")'] };
function paceTxt(k) {
  const [a, b, fallback] = PACE[k], p = P15();
  return p ? `${fmtPace(p + a)}-${fmtPace(p + b)}/km` : fallback;
}
function loadTxt(k, pct) {
  const L = category().loads, val = x => {
    const v = LOADS[x][k] * pct / 100;
    return k === 'ball' ? LOADS[x].ball : pct === 100 ? v : k === 'push' || k === 'pull' ? Math.round(v / 5) * 5 : k === 'farm' ? Math.round(v / 2) * 2 : Math.round(v);
  };
  const pre = k === 'farm' ? '2×' : '';
  return L ? `${pre}${val(L)} kg` : `${pre}${val('H')} kg (H) / ${pre}${val('M')} kg (M)`;
}
const fillTokens = s => String(s).replace(/\{(\w+)(?::(\w+))?\}/g, (m, k, v) => k === 'p' ? paceTxt(v) : loadTxt(k, +v || 100));

// ══════════════════════════════════════════════════════════════ ESTADO
const weekNow = () => Math.floor(dayDiff(PLAN_START, todayISO()) / 7) + 1;   // <1 = aún no ha empezado
const clampWeek = i => Math.min(SCHEDULE.length, Math.max(1, i));
const DAYS = [
  { id:'lun', tab:'LUN', color:'#ff6b9d', kind:'gym', name:'Lunes' },
  { id:'mie', tab:'MIÉ', color:'#47c9ff', kind:'run', name:'Miércoles' },
  { id:'vie', tab:'VIE', color:'#6ee7b7', kind:'run', name:'Viernes' },
  { id:'sab', tab:'SÁB', color:'#e8ff47', kind:'hybrid', name:'Sábado' },
];
const RACE_DAY = { id:'race', tab:'🏁', color:'#ffc247', kind:'race', name:'Carrera' };
const daysFor = w => w.i === SCHEDULE.length ? DAYS.concat(RACE_DAY) : DAYS;
const WD = ['dom', 'lun', 'mar', 'mie', 'jue', 'vie', 'sab'];
const dateOf = (w, d) => d.id === 'race' ? RACE : addDays(w.start, DAY_OFFSET[d.id]);

let curWeek = clampWeek(weekNow());
let curDayId = (() => {
  if (todayISO() === RACE) return 'race';
  // En día libre, la próxima sesión de la semana (el domingo, la del sábado).
  return ({ lun:'lun', mar:'mie', mie:'mie', jue:'vie', vie:'vie', sab:'sab', dom:'sab' })[weekNow() < 1 ? 'lun' : WD[new Date().getDay()]];
})();
let curView = 'train';

function switchView(v) {
  curView = v;
  document.querySelectorAll('.view').forEach(el => el.classList.toggle('active', el.id === 'view-' + v));
  document.querySelectorAll('.nav-pill').forEach(el => el.classList.toggle('active', el.id === 'pill-' + v));
  $('tabs').style.display = v === 'train' ? '' : 'none';
  ({ train:renderTrain, est:renderEst, sim:renderSim, log:renderLog, guia:renderGuidePage })[v]();
  updateTimerVisibility();
  toTop();
}
const toTop = () => window.scrollTo({ top:0, behavior:'instant' });
function updateTimerVisibility() {
  const show = tRun || (curView === 'train' && ['lun', 'sab'].includes(curDayId)) || curView === 'est';
  document.body.classList.toggle('no-timer', !show);
}
function fitTitle() {
  document.querySelectorAll('.view.active .hero-title').forEach(el => {
    let size = 46; el.style.fontSize = size + 'px';
    while (el.scrollWidth > el.parentElement.clientWidth && size > 18) el.style.fontSize = --size + 'px';
  });
}

// ══════════════════════════════════════════════════════════════ PIEZAS
function dz(label, body, o) {
  o = o || {};
  return `<details class="dz"${o.open ? ' open' : ''}><summary>${label}${o.meta ? `<span class="dz-meta">${o.meta}</span>` : ''}<span class="dz-ico">+</span></summary><div class="dz-bd${o.flush ? ' flush' : ''}">${body}</div></details>`;
}
const ciList = (arr, col) => arr.map(x => `<div class="ci"><div class="ci-dot" style="background:${col}"></div><div>${fillTokens(x)}</div></div>`).join('');
const hero = (eyebrow, title, sub, col) => `<div class="hero"><div class="hero-eyebrow">${eyebrow}</div><div class="hero-title" style="color:${col}">${title}</div>${sub ? `<div class="hero-sub">${sub}</div>` : ''}</div>`;
const todayCard = (col, lbl, val, meta, extra) => `<div class="today" style="border-color:${col}44;background:${col}0d"><div class="today-lbl" style="color:${col}">${lbl}</div><div class="today-val">${val}</div>${meta ? `<div class="today-meta">${meta}</div>` : ''}${extra || ''}</div>`;
const card = (col, fmt, nm, moves, tip) => `<div class="wod" style="border-color:${col}44;background:${col}09;margin-top:10px">
  <div class="wod-top"><div><div class="wod-fmt" style="color:${col}">${fmt}</div><div class="wod-nm">${nm}</div></div></div><div class="wod-div"></div>
  <div class="wod-moves">${moves.map((m, i) => `<div class="wod-mv"><div class="wod-n">${String(i + 1).padStart(2, '0')}</div><div>${fillTokens(m)}</div></div>`).join('')}</div>
  ${tip ? `<details class="wod-why"><summary>💡 POR QUÉ</summary><div class="wod-tip">${fillTokens(tip)}</div></details>` : ''}</div>`;
const exCard = (col, nm, right, chips, note, extra) => `<details class="ex"><summary><div class="ex-bar" style="background:${col}"></div>
  <div class="ex-r1"><div class="ex-nm">${nm}</div>${right ? `<div class="ex-kg" style="color:${col}">${right}</div>` : ''}</div>
  <div class="ex-chips">${chips.map(c => `<span class="chip">${c}</span>`).join('')}<span class="ex-more">CÓMO</span></div></summary><div class="ex-note">${note}</div>${extra || ''}</details>`;
const ytLink = q => `<a class="yt-link" href="https://www.youtube.com/results?search_query=${encodeURIComponent(q)}" target="_blank" rel="noopener">▶ Ver en YouTube</a>`;

// ══════════════════════════════════════════════════════════════ RUTINA
function renderNav(w) {
  $('phase-row').innerHTML = PHASES.map(p => `<button class="phase-pill ${p.id === w.ph ? 'active' : ''} ${weekNow() >= 1 && SCHEDULE[clampWeek(weekNow()) - 1].ph === p.id ? 'iscurrent' : ''}" onclick="goWeek(${SCHEDULE.find(x => x.ph === p.id).i})">${p.short}</button>`).join('');
  $('week-row').innerHTML = `<button class="wk-btn" onclick="goWeek(${w.i - 1})" ${w.i === 1 ? 'disabled' : ''} aria-label="Semana anterior">‹</button>
    <div class="wk-mid" onclick="goWeek(${clampWeek(weekNow())})"><b>Semana ${w.i}</b> de ${SCHEDULE.length}${w.i === weekNow() ? ' <span class="prog-now-tag">AHORA</span>' : ''}${w.d ? ' · 🔋 descarga' : ''}<span>${fmtDateEs(w.start, { day:'numeric', month:'short' })} – ${fmtDateEs(addDays(w.start, 6), { day:'numeric', month:'short' })}</span></div>
    <button class="wk-btn" onclick="goWeek(${w.i + 1})" ${w.i === SCHEDULE.length ? 'disabled' : ''} aria-label="Semana siguiente">›</button>`;
  $('tabs').innerHTML = daysFor(w).map(d => `<button class="tab" style="${d.id === curDayId ? `color:${d.color};border-bottom-color:${d.color}` : ''}" onclick="selDay('${d.id}')">${d.tab}</button>`).join('');
}
function goWeek(i) {
  curWeek = clampWeek(i);
  if (curDayId === 'race' && curWeek !== SCHEDULE.length) curDayId = 'lun';
  renderTrain(); toTop();
}
function selDay(id) { curDayId = id; renderTrain(); updateTimerVisibility(); toTop(); }

const RUN_KINDS = [
  [/TEST 5K/, 'TEST 5K', 'Al máximo sostenible, bien repartido', ['15\' de trote suave y 3-4 progresiones', 'Km 1 contenido, km 2-4 constantes, km 5 lo que quede', 'Apunta tiempo, FC media y máxima en LOG → Controles'], 'De aquí salen tus ritmos. Hazlo en llano y siempre en el mismo sitio.'],
  [/Check Z2/, 'CHECK Z2', 'Mismo circuito y mismas condiciones de siempre', ['30 minutos justos, a ritmo de conversación', 'No persigas el ritmo: el check mide lo que sale solo', 'Apunta km, tiempo, FC y cadencia en LOG → Controles'], 'Comparamos metros por latido con tu referencia del 23 de noviembre de 2026.'],
  [/^Descanso/, 'DESCANSO', 'Hoy se entrena no entrenando', ['Nada, o un paseo corto', 'Si te apetece: movilidad suave (pestaña EST)'], 'El cuerpo mejora mientras se recupera.'],
  [/Fartlek/, 'FARTLEK', 'Cambios de ritmo por sensaciones', ['Bloque de la tarjeta de arriba: Z3 (146-156 lpm)', 'Recupera 2\' trotando entre cambios', '10\' de vuelta a la calma'], 'Controlado: el último cambio tiene que salir igual que el primero.'],
  [/Tempo/, 'TEMPO', '"Cómodamente duro"', ['Bloque de la tarjeta de arriba, en Z3 (146-156 lpm)', 'Recupera 2-3\' trotando entre bloques', '10\' de vuelta a la calma'], 'Eleva el ritmo que puedes sostener: la base de los 8 kilómetros.'],
  [/\{p:hx\}/, 'RITMO HYROX', 'Aprender a repetir, no a correr rápido', ['Repeticiones de la tarjeta de arriba a {p:hx}', 'Recuperación andando o trotando muy suave', '10\' de vuelta a la calma'], 'Tiene que sobrarte en la primera. Se busca que la última sea idéntica.'],
  [/\{p:serie\}/, 'SERIES 1 KM', 'La distancia exacta de la carrera', ['Repeticiones de la tarjeta de arriba a {p:serie}', 'Z4 al final de cada una (157-166 lpm)', '10\' de vuelta a la calma'], 'Correr aquí algo más rápido hace que el ritmo HYROX se sienta cómodo.'],
  [/.*/, 'RODAJE Z2', 'Fácil de verdad: test del habla', ['Z2 (134-145 lpm), siempre conversacional', 'Si hay rectas: 20" alegres al final, 1\' andando entre ellas', 'Con calor manda la FC, no el ritmo'], 'Mantiene el motor que construiste para el 15K sin gastar piernas.'],
];

function renderTrain() {
  const w = SCHEDULE[curWeek - 1], ph = PHASES.find(p => p.id === w.ph);
  const d = daysFor(w).find(x => x.id === curDayId) || DAYS[0], col = d.color;
  renderNav(w);
  const date = dateOf(w, d), now = weekNow();
  const eyebrow = d.kind === 'race' ? fmtDateEs(date, { weekday:'long', day:'numeric', month:'long', year:'numeric' }) : `${fmtDateEs(date, { weekday:'long', day:'numeric', month:'long' })} · ${ph.label}`;
  const lbl = w.i === now ? 'Esta semana' : `Semana ${w.i}`;
  const note = `<div class="today-note">${w.nota}</div>`;
  let html = '';

  if (d.kind !== 'race' && date >= RACE) html = hero(eyebrow, 'HECHO', '', col) + todayCard(col, 'Después de la carrera', 'Descanso', 'Ya has competido: paseo, comida y sueño');
  else if (d.kind === 'race') html = raceDayHTML(d, eyebrow);
  else if (d.kind === 'gym') {
    const m = /Gym ([AB])/.exec(w.lun);
    if (!m) html = hero(eyebrow, 'SUAVE', 'Hoy no hay gym', col) + todayCard(col, lbl, w.lun, 'Sin cargas', note);
    else {
      const g = GYM[w.ph], light = w.d ? '<div class="banner ok">🔋 <b>Descarga:</b> una serie menos por ejercicio y un 10-15% menos de peso.</div>' : /2 series/.test(w.lun) ? '<div class="banner ok">✌️ <b>Solo 2 series</b> por ejercicio esta semana.</div>' : '';
      html = hero(eyebrow, 'GYM ' + m[1], 'Fuerza que se nota en las estaciones', col)
        + todayCard(col, lbl, fillTokens(w.lun), `${g[m[1]].length} ejercicios · 50-60 min`, note) + light
        + `<div class="dz-group">${dz('📏 Reglas de carga', `<div class="rules"><p>📈 ${g.prog}</p><p>⚠️ ${g.caution}</p><p>🧭 Los kilos parten de los que cerrarías en la Fase 3 del 15K. Son una guía: manda el RPE.</p></div>`)}${dz('🔆 Calentamiento', ciList(GYM_WARM, col))}</div>`
        + `<div class="dz-group"><div class="dz-group-lbl">💪 Ejercicios · toca para ver la técnica</div>${g[m[1]].map(x => exCard(col, x.nm, fillTokens(x.kg), [x.sets, 'RPE ' + x.rpe, '⏱ ' + x.rest], `<b>Te sirve para:</b> ${x.for}.<br>${x.note}`)).join('')}</div>`
        + `<div class="dz-group">${dz('🧊 Vuelta a la calma', ciList(GYM_COOL, col))}</div>`;
    }
  } else if (d.kind === 'run') {
    const raw = w[d.id], [, title, sub, moves, tip] = RUN_KINDS.find(k => k[0].test(raw));
    const rest = title === 'DESCANSO', quality = !rest && !['RODAJE Z2', 'CHECK Z2'].includes(title), check = CHECK_LIST.find(c => c.wk === w.i && c.day === d.id);
    html = hero(eyebrow, title, sub, col) + todayCard(col, lbl, fillTokens(raw), rest ? '' : quality ? 'Calidad · no en ayunas' : 'Suave · 6:00 en ayunas vale si dura menos de 60 min', note)
      + (check ? checkBanner(check) : '')
      + (rest ? '' : `<div class="dz-group">${dz('🔆 Calentamiento', ciList(quality ? RUN_WARM_Q : RUN_WARM, col))}</div>`)
      + card(col, quality ? 'CALIDAD' : rest ? 'LIBRE' : 'SUAVE', title, moves, tip)
      + (rest ? '' : `<div class="dz-group">${dz('🧊 Vuelta a la calma', ciList(RUN_COOL, col))}</div>`)
      + (/p:/.test(raw) && !P15() ? '<div class="banner warn" onclick="switchView(\'sim\')">⏱ Mete tu tiempo del 15K en la pestaña SIM y aquí verás minutos exactos. Toca para ir →</div>' : '');
  } else {
    const s = w.sab, check = CHECK_LIST.find(c => c.wk === w.i && c.day === 'sab'), warm = w.ph === 'reset' || w.i === SCHEDULE.length ? null : HYB_WARM;
    html = hero(eyebrow, s.t, s.sim ? 'Sesión de control' : 'La sesión más importante de la semana', col) + todayCard(col, lbl, s.dur, 'Carrera y estaciones · los trineos incluyen su propio peso', note)
      + (check ? checkBanner(check) : '')
      + (s.sim ? `<button class="cbtn" onclick="simType='${s.sim}'; switchView('sim'); $('sim-box').scrollIntoView()">⏱ ABRIR CRONÓMETRO</button>` : '')
      + (warm ? `<div class="dz-group">${dz('🔆 Calentamiento', ciList(warm, col))}</div>` : '')
      + card(col, 'SÁBADO', s.t, s.m, s.tip)
      + `<div class="dz-group">${dz('🧰 ¿Te falta material?', '<div class="rules"><p>Cada ficha de la pestaña <b>EST</b> trae su alternativa. Sin trineo se puede preparar un HYROX, pero no llegar sin haberlo probado: busca un sitio para hacerlo al menos 6 veces.</p></div>')}${warm ? dz('🧊 Vuelta a la calma', ciList(HYB_COOL, col)) : ''}</div>`;
  }

  const start = dayDiff(todayISO(), PLAN_START);
  const pre = start > 0 ? `<div class="banner ok">⏳ Este plan empieza el <b>lunes 26 de abril de 2027</b> (en ${start} días). Hasta entonces manda el del 15K: no añadas nada de aquí.</div>` : '';
  const setup = settings().cat && settings().race !== DEFAULT_RACE ? '' : `<div class="banner ck-banner" onclick="switchView('sim')">⚙️ ${settings().cat ? 'La fecha es <b>provisional</b>: confírmala cuando salga el calendario 27/28' : 'Elige tu <b>categoría</b> para ver tus kilos exactos'}. Toca para ir →</div>`;
  const lesson = lessonOn() && !w.extra && LESSONS.find(l => l.n === w.n);
  $('page').innerHTML = pre + html + (d.kind === 'race' ? '' : `
    <div class="dz-group"><div class="dz-group-lbl">Contexto</div>${setup}${lesson ? lessonCard(lesson) : ''}
      ${dz(`🗺 ${ph.label}`, phaseTable(ph, w), { flush:true, meta:`${SCHEDULE.filter(x => x.ph === ph.id).length} sem` })}
      ${dz('🧭 Por qué esta semana tipo', '<div class="rules"><p><b>Lunes</b> gym · <b>Miércoles</b> calidad · <b>Viernes</b> Z2 · <b>Sábado</b> HYROX. Los mismos cuatro días que en el 15K, con otro reparto.</p><p>Cada día duro va seguido de uno libre o suave, y el sábado llega tras un rodaje fácil, no tras pesas.</p><p><b>Martes y jueves:</b> 12\' de movilidad (pestaña EST). <b>Domingo:</b> descanso.</p></div>')}</div>`);
  linkGlossary($('page'));
  requestAnimationFrame(fitTitle);
}
function phaseTable(ph, w) {
  return `<div style="padding:12px 16px 4px"><div class="phase-info-obj">${ph.objetivo}</div><div class="phase-stats" style="margin-bottom:12px">
    <div class="phase-stat"><b>Volumen</b><span>${ph.vol}</span></div><div class="phase-stat"><b>Clave</b><span>${ph.clave}</span></div><div class="phase-stat"><b>Zona</b><span>${ph.zona}</span></div></div></div>
    <table class="prog-table"><thead><tr><th>Sem</th><th>Mié</th><th>Vie</th><th>Sáb</th></tr></thead><tbody>${SCHEDULE.filter(x => x.ph === ph.id).map(x => `<tr class="${x.i === w.i ? 'prog-now' : ''}" onclick="goWeek(${x.i})"><td class="prog-wk">${x.i}${x.d ? ' 🔋' : ''}</td><td class="prog-km">${fillTokens(x.mie)}</td><td class="prog-km">${x.vie}</td><td class="prog-km">${x.sab.t}</td></tr>`).join('')}</tbody></table>`;
}
function checkBanner(c) {
  return `<div class="ck-today"><div class="today-lbl" style="color:var(--sab)">📍 ${checkDone(c) ? 'Control registrado' : 'Toca control'}</div><div class="ck-today-t">${c.title}</div><div class="ck-today-why">${c.why}</div><button class="cbtn" onclick="goCheck('${c.id}')">${checkDone(c) ? 'Ver resultado' : 'Apuntar resultado'} →</button></div>`;
}
function raceDayHTML(d, eyebrow) {
  const e = estimate(), hx = paceTxt('hx');
  return hero(eyebrow, 'HYROX', '8 km y 8 estaciones. Todo lo demás ya está hecho.', d.color)
    + todayCard(d.color, category().label, e.total ? `≈ ${fmtDur(e.total)}` : '8 × (1 km + estación)', e.total ? 'Estimación con tus ajustes de SIM' : 'Completa SIM para ver tu estimación')
    + card(d.color, 'PLAN', 'POR BLOQUES', [
      `<b>Km 1-3</b> · ${hx}, por la parte lenta. La euforia de la salida es el error nº 1, igual que en el 15K.`,
      '<b>SkiErg</b> controlado. <b>Trineos</b>: para solo al final de cada largo, y sin alejarte.',
      `<b>Km 4-6</b> · ${hx}, constante. Burpees a un ritmo que no cambie; en el remo recuperas pulso y tomas el gel si lo llevas ensayado.`,
      '<b>Farmers</b> sin soltar. <b>Zancadas</b> sin parar, aunque sean lentas.',
      '<b>Km 7-8</b> · lo que quede, con pasos cortos al salir de las zancadas.',
      '<b>Wall balls</b> · el reparto que decidiste en la semana 18. Baja bien: una repetición nula se paga doble.',
    ], '<b>Mentalidad:</b> piensa solo en el bloque en el que estás. Y acelera donde es gratis: la Roxzone.')
    + `<div class="dz-group">${dz('🎒 Días antes', ciList(['Hidratos algo más altos los 2 días previos, sin atracón', 'Duerme bien dos noches antes', 'Consulta tu hora de salida y calcula el desayuno 2-3 h antes', 'Zapatillas con agarre y ropa ya probada', 'Llega con más de una hora; calienta 10 min'], d.color))}${dz('🍌 Después', ciList(['Camina 10 min', 'Proteína + hidratos en la primera hora', '48-72 h de paseos; una semana sin intensidad', 'Apunta tu tiempo en LOG y pásame el reporte final'], d.color))}</div>
      <button class="cbtn" onclick="goCheck('race')">Apuntar resultado →</button>`;
}

// ══════════════════════════════════════════════════════════════ EST — estaciones y movilidad
let estMode = 'est', curMov = WD[new Date().getDay()];
function setEst(m) { estMode = m; renderEst(); toTop(); }
function selMov(id) { curMov = id; renderEst(); }
function renderEst() {
  const mode = `<div class="mode-row"><button class="mode-btn ${estMode === 'est' ? 'on tec' : ''}" onclick="setEst('est')">🛷 Estaciones</button><button class="mode-btn ${estMode === 'mov' ? 'on mov' : ''}" onclick="setEst('mov')">🧘 Movilidad</button></div>`;
  if (estMode === 'est') {
    const L = category().loads;
    $('est-page').innerHTML = mode + hero('En orden de carrera', 'ESTACIONES', 'Cada una llega después de 1 km corriendo', 'var(--mie)')
      + STATIONS.map((s, i) => {
        const kg = L ? s.load(LOADS[L]) : (a => a[0] === a[1] ? a[0] : `H ${a[0]}<br>M ${a[1]}`)([s.load(LOADS.H), s.load(LOADS.M)]);
        return exCard('var(--mie)', `${i + 1}. ${s.ico} ${s.nm}`, '', [s.dist, kg], `<b>Objetivo:</b> ${s.goal}.`,
          `<div class="rules">${s.how.map(h => `<p>✅ ${h}</p>`).join('')}<p>❌ ${s.err}</p><p>🩹 ${s.body}</p><p>🧰 <b>Sin material:</b> ${s.alt}</p></div>${ytLink(s.yt)}`);
      }).join('')
      + '<div class="banner warn">⚖️ Pesos de la temporada 26/27 tomados de guías que citan el reglamento. Tu carrera será de la 27/28: comprueba el <b>reglamento oficial</b> cuando salga.</div>';
  } else {
    const m = MOV_DAYS.find(x => x.id === curMov), keys = m.exs.filter(k => E[k].key).length;
    $('est-page').innerHTML = mode + hero(m.sub, 'MOVILIDAD', '', 'var(--mov)')
      + `<div class="seg-row mov">${MOV_DAYS.map(x => `<button class="seg ${x.id === curMov ? 'active' : ''} ${x.id === WD[new Date().getDay()] ? 'istoday' : ''}" onclick="selMov('${x.id}')">${x.label}</button>`).join('')}</div>`
      + todayCard('#ff9f47', `${m.label} · ${m.total}`, m.sub, keys && keys < m.exs.length ? `Con prisa: solo los ${keys} CLAVE` : '', `<div class="today-note">${m.why}</div>`)
      + m.exs.map(k => exCard('var(--mov)', E[k].nm, '', [E[k].dur].concat(E[k].key ? 'CLAVE' : []), E[k].note)).join('');
  }
  linkGlossary($('est-page'));
  requestAnimationFrame(fitTitle);
}

// ══════════════════════════════════════════════════════════════ SIM — ajustes, estimación y cronómetro de parciales
let simType = 'half', simIv = null;
function estimate() {
  const p = P15(), own = settings().est, st = STATIONS.map(s => parseDur(own[s.id]) || s.est), rox = parseDur(own.rox) || 570;
  const work = st.reduce((a, b) => a + b, 0), run = p ? 8 * (p + 22) : 0;
  return { run, work, rox, st, total:p ? run + work + rox : 0 };
}
const SIMS = {
  half:{ label:'Media', run:'500 m', st:['ski', 'push', 'pull', 'bbj', 'row', 'farm', 'lunge', 'wall'], q:' (½)' },
  six:{ label:'6+6', run:'1 km', st:['ski', 'push', 'pull', 'row', 'farm', 'wall'], q:'' },
  dress:{ label:'Ensayo', run:'1 km', st:['ski', 'push', 'pull', 'bbj', 'row', 'farm', 'lunge', 'wall'], q:' (½)' },
  race:{ label:'Completa', run:'1 km', st:['ski', 'push', 'pull', 'bbj', 'row', 'farm', 'lunge', 'wall'], q:'' },
};
const simSegs = t => SIMS[t].st.flatMap((id, i) => [`🏃 ${SIMS[t].run} · nº ${i + 1}`, `${STATIONS.find(s => s.id === id).ico} ${STATIONS.find(s => s.id === id).nm}${SIMS[t].q}`]);

function renderSim() {
  const s = settings(), e = estimate(), left = dayDiff(todayISO(), RACE);
  $('sim-page').innerHTML = hero(left >= 0 ? `Faltan ${left} días` : 'Ya has competido', 'TU HYROX', fmtDateEs(RACE, { weekday:'long', day:'numeric', month:'long', year:'numeric' }) + (s.race === DEFAULT_RACE ? ' · fecha provisional' : ''), '#ffc247')
    + `<div class="set-card">
      <label class="set-row"><span>Fecha de carrera</span><input class="log-input" type="date" id="set-race" value="${RACE}" onchange="changeRace(this.value)"></label>
      <div id="race-err" class="set-err"></div>
      <label class="set-row"><span>Categoría</span><select class="log-input" onchange="setSetting('cat', this.value); renderSim()">${CATEGORIES.map(c => `<option value="${c.id}" ${c.id === s.cat ? 'selected' : ''}>${c.label}</option>`).join('')}</select></label>
      <label class="set-row"><span>Tiempo en 15K</span><input class="log-input" inputmode="numeric" placeholder="2:00:00" value="${esc(s.t15 || (t15Sec() ? fmtDur(t15Sec()) : ''))}" onchange="setSetting('t15', this.value); renderSim()"></label>
      ${P15() ? `<div class="ck-res"><div class="ck-stat"><b>Serie 1 km</b><span>${paceTxt('serie').replace('/km', '')}</span></div><div class="ck-stat"><b>Tempo</b><span>${paceTxt('tempo').replace('/km', '')}</span></div><div class="ck-stat"><b>HYROX</b><span>${paceTxt('hx').replace('/km', '')}</span></div></div>` : '<div class="today-meta">Con tu tiempo del 15K salen los ritmos exactos de cada sesión.</div>'}
    </div>
    <div class="banner warn">📅 El calendario 27/28 aún no estaba publicado en diciembre de 2026. El 17 de octubre es una suposición: en 2026 Valencia fue a mitad de octubre. Cambia la fecha y <b>el plan se recoloca solo</b> (de ${MIN_WEEKS} a ${MAX_WEEKS} semanas).</div>
    <div class="dz-group"><div class="dz-group-lbl">🎯 Estimación</div>
      ${todayCard('#ffc247', 'Tiempo orientativo', e.total ? fmtDur(e.total) : '—', e.total ? `carrera ${fmtDur(e.run)} · estaciones ${fmtDur(e.work)} · Roxzone ${fmtDur(e.rox)}` : 'Falta tu tiempo del 15K', '<div class="today-note">Los tiempos de estación son supuestos prudentes de debut, no datos tuyos. Cámbialos por los reales según los midas.</div>')}
      ${dz('✏️ Tiempos por estación', STATIONS.map((x, i) => `<label class="set-row"><span>${x.ico} ${x.nm}</span><input class="log-input" inputmode="numeric" placeholder="${fmtDur(x.est)}" value="${esc(s.est[x.id])}" onchange="setEstTime('${x.id}', this.value)"></label>`).join('') + `<label class="set-row"><span>🚪 Roxzone (total)</span><input class="log-input" inputmode="numeric" placeholder="9:30" value="${esc(s.est.rox)}" onchange="setEstTime('rox', this.value)"></label>`)}
    </div>
    <div class="dz-group" id="sim-box"></div>
    <div class="dz-group">${dz('💾 Copia de seguridad', `<div class="rules"><p>Todo se guarda solo en este teléfono. Si borras la app o los datos del navegador, se pierde: haz una copia de vez en cuando.</p></div><button class="cbtn ghost" onclick="exportData()">Descargar copia</button><label class="cbtn ghost">Restaurar copia<input type="file" accept="application/json,.json" hidden onchange="importData(this)"></label><div id="bk-msg" class="set-err"></div>`)}</div>`;
  renderSimBox();
  linkGlossary($('sim-page'));
  requestAnimationFrame(fitTitle);
}
function setEstTime(id, v) { const s = settings(); s.est = Object.assign({}, s.est, { [id]:v }); lsSet(K.set, s); renderSim(); }
function changeRace(v) {
  const err = raceDateError(v);
  if (err) { $('race-err').textContent = err; $('set-race').value = RACE; return; }
  setSetting('race', v); rebuildPlan(); curWeek = clampWeek(weekNow()); if (curDayId === 'race') curDayId = 'lun';
  renderSim();
}
// El cronómetro guarda marcas de tiempo: sobrevive a bloquear la pantalla y a cerrar la app.
const simState = () => lsGet(K.sim, null);
function renderSimBox() {
  const st = simState(), box = $('sim-box'); if (!box) return;
  clearInterval(simIv);
  let h = '<div class="dz-group-lbl">⏱ Simulación con parciales</div>';
  if (st) {
    const segs = simSegs(st.type), n = st.laps.length;
    h += `<div class="sim-run"><div class="today-lbl" style="color:var(--sab)">${SIMS[st.type].label} · ${n + 1} de ${segs.length}</div><div class="sim-now">${segs[n]}</div><div class="sim-clk" id="sim-seg">0:00</div><div class="today-meta">Total <span id="sim-tot">0:00</span>${segs[n + 1] ? ` · después: ${segs[n + 1]}` : ''}</div>
      <button class="cbtn sim-lap" onclick="simLap()">${n + 1 === segs.length ? '🏁 TERMINAR' : 'SIGUIENTE →'}</button>
      <div class="gl-actions"><button class="gl-btn" onclick="simUndo()" ${n ? '' : 'disabled'}>Deshacer</button><button class="gl-btn" onclick="simCancel(this)">Descartar</button></div></div>`;
  } else h += `<div class="seg-row">${Object.entries(SIMS).map(([k, x]) => `<button class="seg ${k === simType ? 'active' : ''}" onclick="simType='${k}'; renderSimBox()">${x.label}</button>`).join('')}</div>
      <div class="today-meta" style="margin:8px 0">${SIMS[simType].st.length} × (${SIMS[simType].run} + ${SIMS[simType].q ? 'media estación' : 'estación completa'}). Un toque en cada cambio; la transición cuenta en el tramo siguiente.</div>
      <button class="cbtn" onclick="simStart()">INICIAR ${SIMS[simType].label.toUpperCase()}</button>`;
  h += lsGet(K.sims, []).slice().reverse().slice(0, 6).map(x => dz(`${SIMS[x.type].label} · ${fmtDateEs(x.date, { day:'numeric', month:'short' })}`, `<div class="rules">${simLines(x).map(l => `<p>${l}</p>`).join('')}</div>`, { meta:fmtDur(x.laps[x.laps.length - 1] / 1000) })).join('');
  box.innerHTML = h;
  if (st) { const tick = () => {
    const el = $('sim-seg'); if (!el) return clearInterval(simIv);
    const now = Date.now() - st.start; el.textContent = fmtDur(Math.floor((now - (st.laps[st.laps.length - 1] || 0)) / 1000)); $('sim-tot').textContent = fmtDur(Math.floor(now / 1000));
  }; tick(); simIv = setInterval(tick, 250); }
}
const simLines = x => simSegs(x.type).map((s, i) => `${s} · <b>${fmtDur((x.laps[i] - (x.laps[i - 1] || 0)) / 1000)}</b>`);
function simStart() { lsSet(K.sim, { type:simType, start:Date.now(), date:todayISO(), laps:[] }); renderSimBox(); }
function simLap() {
  const st = simState(), t = Date.now() - st.start;
  if (t - (st.laps[st.laps.length - 1] || 0) < 1500) return;   // doble toque
  st.laps.push(t);
  if (st.laps.length < simSegs(st.type).length) lsSet(K.sim, st);
  else {
    lsSet(K.sims, lsGet(K.sims, []).concat({ type:st.type, date:st.date, laps:st.laps }));
    lsSet(K.sim, null);
    if (st.type !== 'race' && !checkData(st.type).tiempo) setCheckField(st.type, 'tiempo', fmtDur(t / 1000));
  }
  renderSimBox();
}
function simUndo() { const st = simState(); st.laps.pop(); lsSet(K.sim, st); renderSimBox(); }
function simCancel(btn) { if (btn.dataset.sure) { lsSet(K.sim, null); renderSimBox(); } else { btn.dataset.sure = 1; btn.textContent = '¿Seguro? Toca otra vez'; } }

function exportData() {
  const data = {}; Object.values(K).forEach(k => { const v = lsGet(k, null); if (v !== null) data[k] = v; });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([JSON.stringify(data, null, 1)], { type:'application/json' }));
  a.download = `hyrox-copia-${todayISO()}.json`; a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 5000);
}
function importData(inp) {
  const f = inp.files[0]; if (!f) return;
  f.text().then(t => {
    const data = JSON.parse(t), keys = Object.values(K).filter(k => data && k in data);
    if (!keys.length) throw new Error('vacía');
    keys.forEach(k => lsSet(k, data[k]));
    location.reload();
  }).catch(() => { $('bk-msg').textContent = 'Ese archivo no es una copia de esta app. No se ha cambiado nada.'; });
}

// ══════════════════════════════════════════════════════════════ LOG
// Clave = lunes de la semana: si mueves la fecha de carrera, lo apuntado sigue en su sitio.
const logWeekStart = () => { const t = todayISO(); return addDays(t, -((new Date(t + 'T12:00:00Z').getUTCDay() + 6) % 7)); };
const logWeek = () => SCHEDULE.find(w => w.start === logWeekStart());
function setLog(dk, f, v) {
  const all = lsGet(K.log, {}), wk = logWeekStart();
  all[wk] = all[wk] || {};
  if (dk) { all[wk][dk] = all[wk][dk] || {}; all[wk][dk][f] = v; } else all[wk][f] = v;
  lsSet(K.log, all);
  if (dk && $('ls-' + dk)) { $('ls-' + dk).textContent = logStatus(all[wk][dk]); $('ls-' + dk).classList.toggle('done', !!all[wk][dk].done); }
}
const logStatus = x => [x.km && x.km + ' km', x.feel && '😊' + x.feel, x.done && '✓'].filter(Boolean).join(' · ');
const inp = (l, ph, val, on, mode) => `<div class="log-input-lbl">${l}</div><input class="log-input" type="text" inputmode="${mode || 'text'}" placeholder="${ph}" value="${esc(val)}" oninput="${on}">`;
function renderLog() {
  const w = logWeek(), cur = lsGet(K.log, {})[logWeekStart()] || {};
  const rows = !w ? `<div class="empty-log">El registro semanal se activa el 26 de abril de 2027. Hasta entonces, apunta en la app del 15K.</div>` : `<div class="log-week">${daysFor(w).map(d => {
    const x = cur[d.id] || {}, run = d.kind !== 'gym', S = (f) => `setLog('${d.id}','${f}',this.value)`;
    return `<details class="log-day" ${d.id === WD[new Date().getDay()] ? 'open' : ''}><summary class="log-day-sum"><span class="log-day-name" style="color:${d.color}">${d.tab}</span><span class="log-day-title">${d.kind === 'hybrid' ? w.sab.t : d.kind === 'race' ? 'HYROX' : fillTokens(w[d.id])}</span><span class="log-status ${x.done ? 'done' : ''}" id="ls-${d.id}">${logStatus(x)}</span><span class="dz-ico">+</span></summary>
      <div class="log-day-row"><div class="log-day-hd"><div class="sleep-lbl">Sensación 1-5</div><div class="log-feel">${[1, 2, 3, 4, 5].map(n => `<button class="feel-btn ${x.feel === n ? 'sel' : ''}" onclick="setLog('${d.id}','feel',${n}); this.parentNode.querySelectorAll('button').forEach(b => b.classList.toggle('sel', b === this))">${n}</button>`).join('')}</div></div>
      <div class="log-checks">${[['done', 'Sesión ✓'], ['molestia', 'Molestia']].map(([f, l]) => `<button class="chk-btn ${x[f] ? 'on' : ''}" onclick="setLog('${d.id}','${f}',this.classList.toggle('on'))">${l}</button>`).join('')}</div>
      <div class="log-inputs">${run ? `<div class="log-input-row">${inp('Km', '6,2', x.km, S('km'), 'decimal')}${inp('Ritmo', '8\'10', x.ritmo, S('ritmo'))}</div><div class="log-input-row">${inp('FC', '143', x.fc, S('fc'), 'numeric')}${inp('Cad.', '168', x.cad, S('cad'), 'numeric')}</div>` : ''}
      <div class="log-input-row"><div class="log-input-lbl">Nota</div><textarea class="log-textarea" placeholder="${run ? 'Estación más dura, molestias…' : 'Kilos usados, qué subir…'}" oninput="${S('nota')}">${esc(x.nota)}</textarea></div></div></div></details>`;
  }).join('')}</div>${dz('🌙 Resumen de la semana', `<div class="log-input-row" style="padding:8px 0">${inp('Sueño', '7,5 h', cur.sueno, "setLog('','sueno',this.value)", 'decimal')}${inp('Energía', '1-5', cur.energia, "setLog('','energia',this.value)", 'numeric')}</div><textarea class="log-textarea" placeholder="Nota de la semana…" oninput="setLog('','nota',this.value)">${esc(cur.nota)}</textarea>`)}`;
  const past = Object.entries(lsGet(K.log, {})).filter(([k]) => k !== logWeekStart()).sort((a, b) => b[0].localeCompare(a[0]));
  $('log-page').innerHTML = hero(w ? `Semana ${w.i} de ${SCHEDULE.length}` : 'Antes de empezar', 'REGISTRO', '', 'var(--text)')
    + `<button class="cbtn" onclick="openReport()">📤 PASAR REPORTE</button>` + rows
    + `<div class="dz-group"><div class="dz-group-lbl">📍 Controles</div><div class="ck-card"><div class="today-lbl" style="color:var(--lun)">Eficiencia aeróbica · checks Z2</div><div class="ck-card-sub">Metros por latido · más alto = mejor motor</div><div class="ck-chart" id="ck-chart">${checkChart()}</div></div>
      ${CHECK_LIST.map(c => `<details class="dz ck-item" id="chk-${c.id}"><summary><span class="ck-dot ${checkState(c)}"></span><span class="ck-ttl">${c.title}</span><span class="dz-meta">${fmtDateEs(c.date, { day:'numeric', month:'short' })}</span><span class="dz-ico">+</span></summary><div class="dz-bd">${checkBody(c)}</div></details>`).join('')}</div>
    <div class="dz-group"><div class="dz-group-lbl">🗂 Historial</div>${past.map(([k, v]) => dz(`Semana del ${fmtDateEs(k, { day:'numeric', month:'short' })}`, `<div class="rules">${logLines(v).map(l => `<p>${esc(l)}</p>`).join('') || '<p>Sin datos</p>'}</div>`)).join('') || '<div class="empty-log">Aquí aparecerán tus semanas anteriores.</div>'}</div>`;
  requestAnimationFrame(fitTitle);
}
function logLines(v) {
  const out = DAYS.concat(RACE_DAY).filter(d => v[d.id]).map(d => {
    const x = v[d.id];
    return `${d.name}: ` + ([x.done && '✓ hecha', x.km && `${x.km} km`, x.ritmo && `ritmo ${x.ritmo}`, x.fc && `FC ${x.fc}`, x.cad && `cadencia ${x.cad}`, x.feel && `sensación ${x.feel}/5`, x.molestia && '⚠️ molestia', x.nota && `"${x.nota}"`].filter(Boolean).join(' · ') || 'sin registrar');
  });
  const s = [v.sueno && `sueño ${v.sueno} h`, v.energia && `energía ${v.energia}/5`, v.nota].filter(Boolean).join(' · ');
  return s ? out.concat('Semana: ' + s) : out;
}

// ══════════════════════════════════════════════════════════════ CONTROLES
const checkById = id => CHECK_LIST.find(c => c.id === id);
const checkData = id => Object.assign({}, checkById(id).pre || {}, lsGet(K.checks, {})[id] || {});
function setCheckField(id, f, v) {
  const all = lsGet(K.checks, {}); all[id] = Object.assign({}, all[id], { [f]:v }); lsSet(K.checks, all);
  if ($('ckres-' + id)) $('ckres-' + id).innerHTML = checkResult(checkById(id));
  if ($('ck-chart')) $('ck-chart').innerHTML = checkChart();
}
function checkNums(c) {
  const d = checkData(c.id), sec = parseDur(d.tiempo), km = c.type === 'test' ? 5 : parseKm(d.km), fc = parseInt(d.fc, 10) || 0;
  if (!sec || (c.type === 'z2' && !km)) return null;
  return { sec, km, fc, pace:km ? sec / km : 0, eff:km && fc ? km * 1000 / (sec / 60) / fc : 0 };
}
const checkDone = c => !!checkNums(c);
const checkState = c => checkDone(c) ? 'done' : c.date === todayISO() ? 'today' : c.date < todayISO() ? 'miss' : 'next';
function checkResult(c) {
  const r = checkNums(c); if (!r) return `<div class="ck-verdict">${c.type === 'z2' ? 'Rellena km, tiempo y FC para ver la comparación.' : 'Rellena el tiempo.'}</div>`;
  if (c.type === 'z2') {
    const ref = checkNums(checkById('ref')), dE = c.id !== 'ref' && r.eff && ref.eff ? (r.eff / ref.eff - 1) * 100 : null;
    return `<div class="ck-res"><div class="ck-stat"><b>Ritmo</b><span>${fmtPace(r.pace)}</span></div><div class="ck-stat"><b>m/latido</b><span>${r.eff ? fmtNum(r.eff, 2) : '—'}</span></div><div class="ck-stat"><b>vs ref.</b><span class="${dE > 0 ? 'up' : dE < 0 ? 'down' : ''}">${dE == null ? '—' : signed(dE, fmtNum(Math.abs(dE), 1) + '%')}</span></div></div>`
      + (dE == null ? '' : `<div class="ck-verdict">${dE >= 3 ? '🟢 <b>Por encima de tu referencia:</b> el motor sigue creciendo.' : dE > -3 ? '🟡 <b>Estable.</b> Con dos días de gym, mantener ya es bueno.' : '🟠 <b>Por debajo.</b> Mira calor, sueño y cansancio del sábado antes de preocuparte. Si se repite, lo hablamos.'}</div>`);
  }
  if (c.type === 'test') return `<div class="ck-verdict">🎯 <b>${fmtPace(r.pace)}/km</b> → ritmo 15K equivalente ≈ ${fmtPace(r.pace + 25)}/km (5K + 20-30", la regla del plan anterior).</div><button class="cbtn ghost" onclick="setSetting('t15', '${fmtDur((r.pace + 25) * 15)}'); this.textContent='✓ Ritmos actualizados'">Actualizar mis ritmos con este test</button>`;
  return `<div class="ck-verdict">⏱ <b>${fmtDur(r.sec)}</b>${c.type === 'race' && estimate().total ? ` · estimación: ${fmtDur(estimate().total)}` : ''}</div>`;
}
function checkBody(c) {
  const d = checkData(c.id), on = f => `setCheckField('${c.id}','${f}',this.value)`;
  return `<div class="ck-why">${c.why}</div><div class="log-inputs"><div class="log-input-row">${c.type === 'z2' ? inp('Km', '3,30', d.km, on('km'), 'decimal') : ''}${inp('Tiempo', c.type === 'z2' ? '30:00' : c.type === 'test' ? '38:00' : '1:15:00', d.tiempo, on('tiempo'))}</div>
    <div class="log-input-row">${inp('FC', '143', d.fc, on('fc'), 'numeric')}${c.type === 'z2' ? inp('Cad.', '168', d.cad, on('cad'), 'numeric') : ''}</div>
    <div class="log-input-row"><div class="log-input-lbl">Nota</div><textarea class="log-textarea" placeholder="Cómo fue, calor, sueño, molestias…" oninput="${on('nota')}">${esc(d.nota)}</textarea></div></div><div id="ckres-${c.id}">${checkResult(c)}</div>`;
}
function checkChart() {
  const z = CHECK_LIST.filter(c => c.type === 'z2').map(c => [c, checkNums(c)]), v = z.map(x => x[1] && x[1].eff).filter(Boolean), lo = Math.min(...v) * 0.97, hi = Math.max(...v);
  return z.map(([c, r]) => `<div class="ck-col"><div class="ck-val">${r && r.eff ? fmtNum(r.eff, 2) : '—'}</div><div class="ck-bar ${r && r.eff ? '' : 'empty'}" style="height:${r && r.eff ? Math.round(24 + 56 * (r.eff - lo) / (hi - lo)) : 28}px${c.id === 'ref' ? ';background:var(--muted2)' : ''}"></div><div class="ck-lbl">${fmtDateEs(c.date, { day:'numeric', month:'short' }).toUpperCase()}</div></div>`).join('');
}
function goCheck(id) { switchView('log'); requestAnimationFrame(() => { const el = $('chk-' + id); el.open = true; el.scrollIntoView({ block:'start' }); }); }

// ══════════════════════════════════════════════════════════════ REPORTE
function buildReport() {
  const w = logWeek(), cur = lsGet(K.log, {})[logWeekStart()] || {}, L = [`📋 REPORTE HYROX · ${fmtDateEs(todayISO(), { weekday:'long', day:'numeric', month:'long' })}`];
  L.push(w ? `Semana ${w.i} de ${SCHEDULE.length} · ${PHASES.find(p => p.id === w.ph).label}${w.d ? ' · descarga' : ''}` : 'Fuera del plan (empieza el 26 abr 2027)');
  L.push(`Carrera: ${fmtDateEs(RACE)} · ${category().label}${P15() ? ` · 15K ${fmtDur(t15Sec())}` : ''}`);
  if (w) L.push('', '🗓 PLAN', `Lun ${w.lun} · Mié ${fillTokens(w.mie)} · Vie ${w.vie} · Sáb ${w.sab.t}`, '', '✍️ HECHO', ...(logLines(cur).map(x => '• ' + x)));
  const ck = CHECK_LIST.filter(checkDone).map(c => { const r = checkNums(c), n = checkData(c.id).nota; return `• ${c.title}: ${[fmtDur(r.sec), r.pace && `${fmtPace(r.pace)}/km`, r.fc && `FC ${r.fc}`, c.type === 'z2' && r.eff && `${fmtNum(r.eff, 2)} m/latido`, n].filter(Boolean).join(' · ')}`; });
  if (ck.length) L.push('', '📍 CONTROLES', ...ck);
  const sim = lsGet(K.sims, []).slice(-1)[0];
  if (sim) L.push('', `⏱ ÚLTIMA SIMULACIÓN (${SIMS[sim.type].label}, ${fmtDateEs(sim.date)}): ${fmtDur(sim.laps[sim.laps.length - 1] / 1000)}`, ...simLines(sim).map(x => '  ' + x.replace(/<\/?b>/g, '')));
  return L.concat('', '❓ Dudas / molestias: ').join('\n');
}
function openReport() {
  $('rep-text').value = buildReport(); $('rep-copy').textContent = 'Copiar';
  $('rep-share').style.display = navigator.share ? '' : 'none'; $('rep-sheet').classList.add('open');
}
const closeReport = () => $('rep-sheet').classList.remove('open');
function copyReport() {
  const ta = $('rep-text'), ok = () => { $('rep-copy').textContent = '✓ Copiado'; };
  const fallback = () => { ta.focus(); ta.select(); if (document.execCommand('copy')) ok(); };
  navigator.clipboard ? navigator.clipboard.writeText(ta.value).then(ok, fallback) : fallback();
}
const shareReport = () => navigator.share({ title:'Reporte HYROX', text:$('rep-text').value }).catch(() => {});

// ══════════════════════════════════════════════════════════════ LECCIONES Y GUÍA
const lessonOn = () => lsGet(K.novato, true) !== false;
const lessonRead = n => !!lsGet(K.lessons, {})[n];
function toggleLesson(n, btn) { const a = lsGet(K.lessons, {}); a[n] = !a[n]; lsSet(K.lessons, a); btn.classList.toggle('on', a[n]); btn.textContent = a[n] ? '✓ Aprendida' : 'Marcar como aprendida'; }
const lessonBody = l => `<div class="ls-d">${l.d}</div><div class="ls-how"><b>Cómo:</b> ${l.h}</div><button class="ls-read ${lessonRead(l.n) ? 'on' : ''}" onclick="toggleLesson(${l.n}, this)">${lessonRead(l.n) ? '✓ Aprendida' : 'Marcar como aprendida'}</button>`;
const lessonCard = l => `<details class="lesson"><summary><div class="ls-ico">${l.ico}</div><div style="flex:1;min-width:0"><div class="ls-k">🎓 Lección de la semana</div><div class="ls-t">${l.t}</div></div><span class="dz-ico">+</span></summary><div class="ls-bd">${lessonBody(l)}</div></details>`;
function openLesson(n) { const l = LESSONS.find(x => x.n === n); $('gl-body').innerHTML = `<div class="gl-cat">🎓 Lección</div><div class="gl-term">${l.ico} ${l.t}</div>${lessonBody(l)}`; $('gl-sheet').classList.add('open'); }

const GL_BY_KEY = Object.fromEntries(GLOSSARY.map(g => [g.k, g]));
const GL_ALIAS = new Map(); GLOSSARY.forEach(g => g.a.forEach(a => GL_ALIAS.set(a.toLowerCase(), g.k)));
const GL_RE = new RegExp('(?<![\\p{L}\\p{N}])(' + [...GL_ALIAS.keys()].sort((x, y) => y.length - x.length).map(a => a.replace(/[.*+?^${}()|[\]\\\/]/g, '\\$&')).join('|') + ')(?![\\p{L}\\p{N}])', 'giu');
const GL_SKIP = 'summary,button,input,select,textarea,th,label,a,.banner,.today-lbl,.today-val,.dz-group-lbl,.hero,.phase-stat,.ck-res,.gl';
function linkGlossary(root) {
  const used = new Set(), nodes = [], walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT, { acceptNode:n => n.nodeValue.trim() && !n.parentElement.closest(GL_SKIP) ? NodeFilter.FILTER_ACCEPT : NodeFilter.FILTER_REJECT });
  while (walker.nextNode()) nodes.push(walker.currentNode);
  nodes.forEach(node => {
    const text = node.nodeValue; let last = 0, frag = null;
    for (const m of text.matchAll(GL_RE)) {
      const key = GL_ALIAS.get(m[1].toLowerCase()); if (!key || used.has(key)) continue;
      used.add(key); frag = frag || document.createDocumentFragment();
      frag.append(text.slice(last, m.index));
      const s = document.createElement('span'); s.className = 'gl'; s.dataset.k = key; s.textContent = m[1]; frag.append(s);
      last = m.index + m[1].length;
    }
    if (frag) { frag.append(text.slice(last)); node.replaceWith(frag); }
  });
}
function openGlossary(k) { const g = GL_BY_KEY[k]; $('gl-body').innerHTML = `<div class="gl-cat">${GLOSSARY_CATS.find(c => c[0] === g.c)[1]}</div><div class="gl-term">${g.t}</div><div class="gl-text">${g.d}</div>${g.h ? `<div class="gl-how"><b>Cómo:</b> ${g.h}</div>` : ''}`; $('gl-sheet').classList.add('open'); }
const closeGlossary = () => $('gl-sheet').classList.remove('open');
document.addEventListener('click', e => { const el = e.target.closest('.gl'); if (el) { e.preventDefault(); e.stopPropagation(); openGlossary(el.dataset.k); } }, true);

let guideQuery = '';
function renderGuide() {
  const q = guideQuery.trim().toLowerCase();
  $('guide-list').innerHTML = GLOSSARY_CATS.map(([c, l]) => {
    const it = GLOSSARY.filter(g => g.c === c && (!q || (g.t + g.d + (g.h || '')).toLowerCase().includes(q)));
    return it.length ? `<div class="dz-group"><div class="dz-group-lbl">${l}</div>${it.map(g => `<div class="guide-item"><div class="guide-term">${g.t}</div><div class="guide-text">${g.d}</div>${g.h ? `<div class="guide-how">${g.h}</div>` : ''}</div>`).join('')}</div>` : '';
  }).join('') || '<div class="empty-log">Nada con ese nombre.</div>';
}
function renderGuidePage() {
  $('guide-page').innerHTML = hero(`${GLOSSARY.length} conceptos`, 'GUÍA', '', 'var(--sab)')
    + `<div class="nv-row"><div><div class="nv-t">🎓 Lección semanal</div><div class="nv-s">Una por semana en RUTINA, justo antes de necesitarla</div></div><button class="nv-sw ${lessonOn() ? 'on' : ''}" onclick="lsSet(K.novato, !lessonOn()); renderGuidePage()" aria-label="Lección semanal"></button></div>
    <div class="dz-group">${dz(`🎓 Las ${LESSONS.length} lecciones`, LESSONS.map(l => `<div class="ls-row" onclick="openLesson(${l.n})"><span class="ls-row-t">${l.ico} ${l.t}</span>${lessonRead(l.n) ? '<span class="ls-ok">✓</span>' : ''}</div>`).join(''), { meta:`${LESSONS.filter(l => lessonRead(l.n)).length}/${LESSONS.length}` })}</div>
    <input class="log-input guide-search" type="search" placeholder="Buscar: Roxzone, Z2, trineo…" value="${esc(guideQuery)}" oninput="guideQuery=this.value; renderGuide()"><div id="guide-list"></div>`;
  renderGuide(); requestAnimationFrame(fitTitle);
}


// ══════════════════════════════════════════════════════════════ TIMER
// Con marcas de tiempo: iOS congela la página al bloquear la pantalla, así que contar ticks
// se paraba. Así, al volver, el reloj muestra el tiempo real transcurrido.
let tSec=0,tRun=false,tDown=false,tIv=null,tSelBtn=null,tEndAt=0,tStartAt=0,tAudio=null;
function fmt(s){const m=Math.floor(Math.abs(s)/60);return `${m}:${(Math.abs(s)%60).toString().padStart(2,'0')}`;}
function updT(){
  const el=document.getElementById('tnum');
  el.textContent=fmt(tSec);
  el.classList.remove('go','warn');
  if(tRun){ el.classList.add(tDown&&tSec<=10?'warn':'go'); }
}
function setGoBtn(running){
  const b=document.getElementById('tgo');
  b.textContent=running?'PAUSA':'INICIAR';
  b.className='tbtn '+(running?'t-stop':'t-go');
}
// iPhone no vibra desde la web: aviso sonoro. El AudioContext se crea en el toque de INICIAR (iOS lo exige).
function unlockAudio(){
  try{
    if(!tAudio){ const AC=window.AudioContext||window.webkitAudioContext; if(AC) tAudio=new AC(); }
    if(tAudio&&tAudio.state==='suspended') tAudio.resume();
  }catch(e){}
}
function beep(){
  try{
    if(!tAudio) return;
    [0,0.35,0.7].forEach((t,i)=>{
      const o=tAudio.createOscillator(), g=tAudio.createGain();
      o.type='sine'; o.frequency.value=i===2?1320:880;
      g.gain.setValueAtTime(0.0001,tAudio.currentTime+t);
      g.gain.exponentialRampToValueAtTime(0.4,tAudio.currentTime+t+0.02);
      g.gain.exponentialRampToValueAtTime(0.0001,tAudio.currentTime+t+0.25);
      o.connect(g); g.connect(tAudio.destination);
      o.start(tAudio.currentTime+t); o.stop(tAudio.currentTime+t+0.3);
    });
  }catch(e){}
  try{navigator.vibrate&&navigator.vibrate([200,100,200,100,400]);}catch(e){}
}
function tTick(){
  const now=Date.now();
  if(tDown){
    tSec=Math.max(0,Math.ceil((tEndAt-now)/1000));
    if(tSec<=0){
      clearInterval(tIv); tRun=false; setGoBtn(false);
      if(tSelBtn){tSelBtn.classList.remove('sel');tSelBtn=null;}
      updT(); document.getElementById('tnum').classList.add('warn');
      beep(); return;
    }
  } else {
    tSec=Math.floor((now-tStartAt)/1000);
  }
  updT();
}
function tSet(s,btn){
  tReset();
  tSelBtn=btn; btn.classList.add('sel');
  tSec=s; tDown=true; updT();
}
function tToggle(){
  unlockAudio();
  if(tRun){ tTick(); clearInterval(tIv); tRun=false; setGoBtn(false); updT(); return; }
  tRun=true; setGoBtn(true);
  if(tDown) tEndAt=Date.now()+tSec*1000; else tStartAt=Date.now()-tSec*1000;
  tIv=setInterval(tTick,250);
  updT(); updateTimerVisibility();
}
function tReset(){
  clearInterval(tIv); tRun=false; tDown=false; tSec=0;
  setGoBtn(false);
  if(tSelBtn){tSelBtn.classList.remove('sel');tSelBtn=null;}
  updT();
}
document.addEventListener('visibilitychange',()=>{ if(!document.hidden&&tRun) tTick(); });

// ══════════════════════════════════════════════════════════════ ARRANQUE
renderTrain();
updateTimerVisibility();
window.addEventListener('resize', fitTitle);
if (document.fonts && document.fonts.ready) document.fonts.ready.then(fitTitle);
if ('serviceWorker' in navigator && location.protocol === 'https:') navigator.serviceWorker.register('sw.js').catch(() => {});
// iOS mantiene la app viva en segundo plano: al volver otro día se recarga para mostrar el entreno de hoy.
const LOADED_AT = Date.now(), LOADED_DAY = todayISO();
document.addEventListener('visibilitychange', () => {
  if (document.hidden || tRun || simState()) return;
  if (todayISO() !== LOADED_DAY || Date.now() - LOADED_AT > 6 * 3600 * 1000) location.reload();
});
