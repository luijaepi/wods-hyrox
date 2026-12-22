// ══════════════════════════════════════════════════════════════ PLAN — solo datos y cálculo de fechas
// Sin DOM: este fichero también lo cargan los tests (node --test).
//
// Marcadores dentro de los textos (los resuelve fillTokens en app.js):
//   {push:75} {pull:75} {farm:100} {bag:100} {ball}  → kg al % del peso de TU categoría
//   {p:serie} {p:tempo} {p:hx}                       → ritmos que salen de tu 15K

const PLAN_START = '2027-04-26';            // lunes siguiente al 15K de Valencia
const DEFAULT_RACE = '2027-10-17';          // PROVISIONAL: la temporada 27/28 no está publicada
const BASE_WEEKS = 25, MIN_WEEKS = 20, MAX_WEEKS = 40;

// ── Pesos de competición, temporada 26/27 (trineo con su peso incluido). Revisar al salir el reglamento 27/28.
const LOADS = {
  H: { push:152, pull:103, farm:24, bag:20, ball:6, target:'3,00 m' },
  M: { push:102, pull:78,  farm:16, bag:10, ball:4, target:'2,70 m' },
};
const CATEGORIES = [
  { id:'',    label:'Sin decidir', loads:null },
  { id:'ih',  label:'Individual · Open masculino', loads:'H' },
  { id:'im',  label:'Individual · Open femenino',  loads:'M' },
  { id:'dh',  label:'Dobles · masculino', loads:'H', doubles:true },
  { id:'dm',  label:'Dobles · femenino',  loads:'M', doubles:true },
  { id:'dx',  label:'Dobles · mixto',     loads:'H', doubles:true },
];

const PHASES = [
  { id:'reset', short:'RESET', label:'Recuperar del 15K', color:'#6ee7b7',
    objetivo:'Acabas de correr 15 km: el pulso se recupera en días, pero <b>tendones y músculo tardan unas dos semanas</b>. Aquí no se gana forma, se asimila la que ya tienes. Lo que sí haces: tocar por primera vez las máquinas, sin sudar.',
    vol:'2 semanas suaves', clave:'Volver sin molestias', zona:'Z1-Z2' },
  { id:'base', short:'BASE', label:'Fuerza y técnica', color:'#47c9ff',
    objetivo:'Traes motor de corredor; te falta <b>fuerza para mover peso</b> y técnica en 8 estaciones nuevas. Dos días de gym, dos de carrera. Las estaciones se aprenden <b>descansado</b> y a peso ligero: aprender un gesto con fatiga es aprenderlo mal.',
    vol:'2 carreras + 2 gym', clave:'Técnica de las 8 estaciones', zona:'Z2 + tempo Z3' },
  { id:'build', short:'BUILD', label:'Correr con fatiga', color:'#e8ff47',
    objetivo:'Aparece lo que hace distinto a HYROX: <b>correr justo después de una estación</b>. Los sábados encadenas carrera y estación, primero corto y después más largo. Suben los kilos del lunes y los pesos se acercan a los de competición. Coincide con el calor: <b>en julio y agosto manda la FC, no el ritmo</b>.',
    vol:'2 carreras + 2 gym', clave:'Sábado: carrera + estación', zona:'Z2 · Z3 · Z4' },
  { id:'race', short:'ESPECÍF.', label:'Específico HYROX', color:'#b97cff',
    objetivo:'Peso de competición, orden de competición y ritmo de competición. Dos simulaciones largas (semanas 19 y 22 del plan base) para llegar sabiendo <b>qué ritmo sostienes y qué estación te rompe</b>. El lunes mantiene la fuerza con menos series.',
    vol:'2 carreras + 2 gym', clave:'Simulaciones', zona:'Ritmo HYROX' },
  { id:'taper', short:'AFINE', label:'Llegar fresco', color:'#ffc247',
    objetivo:'Baja el volumen (−30%, −50%, −70%) y se mantienen toques cortos de ritmo y de estación. <b>Lo que no esté hecho ya no se hace</b>: entrenar de más ahora solo resta.',
    vol:'Bajando cada semana', clave:'Dormir y soltar', zona:'Toques cortos' },
];

// ── Las 25 semanas. sab = { t: título, dur, m: pasos, tip }. `d` = descarga. `drop` = prescindible si la carrera se adelanta
// (nunca una descarga ni una semana con control; el número indica el orden en que se quitan).
const WEEKS = [
  { n:1, ph:'reset', lun:'Paseo 30 min', mie:'Descanso o bici suave 25 min', vie:'20 min trote muy suave',
    nota:'Semana de no hacer nada útil a propósito. Si el viernes algo tira al trotar, camina.',
    sab:{ t:'CONOCER LAS MÁQUINAS', dur:'25-30\'', m:['Movilidad general 8\'','SkiErg 3×2\' muy suave, 1\' de pausa: solo el gesto','Remo 3×2\' muy suave, 1\' de pausa','Anota qué material tiene tu gym: trineo, saco, wall ball, kettlebells pesadas'], tip:'Saber ya qué falta en tu gym te da meses para buscar dónde entrenar el trineo.' } },
  { n:2, ph:'reset', drop:5, lun:'Gym ligero · 2 series', mie:'25 min Z2', vie:'30 min Z2',
    nota:'Vuelve la rutina. Todo tiene que sentirse fácil: RPE 5-6 como mucho.',
    sab:{ t:'PRIMER CIRCUITO SUAVE', dur:'35\'', m:['2 vueltas sin prisa, técnica pura:','SkiErg 300 m · Remo 300 m','Farmers carry 2×20 m a {farm:60}','Zancada andando sin peso 2×10 m','Wall ball ligera (o sentadilla + lanzamiento sin pared) 2×8'], tip:'Descansa lo que haga falta entre ejercicios. Hoy no hay cronómetro.' } },

  { n:3, ph:'base', lun:'Gym A', mie:'35 min Z2 + 6 rectas', vie:'40 min Z2',
    nota:'Empieza el plan de verdad. El lunes ahora es gym y el rodaje fácil pasa al viernes: así ningún día duro toca con otro.',
    sab:{ t:'TÉCNICA I: TIRAR', dur:'50\'', m:['SkiErg 5×250 m a ritmo cómodo, 1\' de pausa','Remo 5×250 m a ritmo cómodo, 1\' de pausa','Trineo: tirar 4×12,5 m a {pull:50}','Farmers carry 4×25 m a {farm:75}'], tip:'En SkiErg y remo busca metros por tirón, no frecuencia. Apunta tu ritmo /500 m: es tu punto de partida.' } },
  { n:4, ph:'base', drop:3, lun:'Gym B', mie:'Fartlek 6×2\' Z3', vie:'45 min Z2',
    nota:'Vuelve la calidad del miércoles, con un formato que ya conoces.',
    sab:{ t:'TÉCNICA II: EMPUJAR', dur:'50\'', m:['Trineo: empujar 6×12,5 m a {push:50}, 90" de pausa','Zancada andando 4×10 m, sin saco','Wall balls 6×8 con {ball}','Remo 1.000 m Z2 para terminar'], tip:'Trineo: brazos firmes, cadera baja, pasos cortos. Si se para, es demasiado peso para aprender.' } },
  { n:5, ph:'base', lun:'Gym A', mie:'Tempo 2×10\' Z3', vie:'50 min Z2',
    nota:'La semana más cargada de este bloque. Agujetas nuevas en espalda alta y dorsal: normal por el SkiErg.',
    sab:{ t:'LAS 8 POR PRIMERA VEZ', dur:'60\'', m:['Una vuelta completa, descansando entre estaciones:','SkiErg 500 m · Trineo empujar 25 m a {push:60} · Trineo tirar 25 m a {pull:60}','Burpee broad jump 3×5 m, paso a paso','Remo 500 m · Farmers 50 m a {farm:75}','Zancadas 20 m con {bag:50} · Wall balls 20 con {ball}'], tip:'El burpee broad jump se empieza poco a poco: con 85 kg, 80 m son muchos aterrizajes. Cae suave y sin prisa.' } },
  { n:6, ph:'base', d:1, lun:'Gym B · 1 serie menos', mie:'30 min Z2 + 4 rectas', vie:'Check Z2 · 30 min',
    nota:'Descarga y control: el mismo circuito de 30 minutos que usaste para el 15K. Misma vara de medir.',
    sab:{ t:'TÉCNICA SUAVE', dur:'35\'', m:['SkiErg 3×300 m + Remo 3×300 m, cómodo','Farmers 3×25 m a {farm:75}','Wall balls 4×6 con {ball}','Movilidad de tobillo y cadera 10\''], tip:'Sal con ganas de más. Esa es la señal de una buena descarga.' } },
  { n:7, ph:'base', lun:'Gym A', mie:'4×1 km a {p:serie}, rec 2\'', vie:'50 min Z2',
    nota:'Primeras series de 1 km: la distancia que repetirás 8 veces en carrera.',
    sab:{ t:'PRIMER ENCADENADO', dur:'60\'', m:['3 vueltas, 2\' de pausa entre vueltas:','500 m de carrera en Z2-Z3','SkiErg 300 m','Farmers 50 m a {farm:85}','Aparte: trineo empujar 4×12,5 m a {push:65} y tirar 4×12,5 m a {pull:65}'], tip:'Fíjate en los primeros 200 m tras cada estación: las piernas pesan y se pasa. No aceleres para compensar.' } },
  { n:8, ph:'base', lun:'Gym B', mie:'5×1 km a {p:serie}, rec 2\'', vie:'50 min Z2',
    nota:'Una serie más que la semana pasada, al mismo ritmo. Que la quinta salga igual que la primera.',
    sab:{ t:'RESISTENCIA DE PIERNA', dur:'55\'', m:['Zancadas 4×15 m con {bag:50}','Wall balls 5×12 con {ball}','Trineo tirar 4×12,5 m a {pull:70}','Burpee broad jump 4×8 m','Remo 1.000 m constante: apunta el tiempo'], tip:'Mucho trabajo de cuádriceps: el domingo tendrás agujetas. Camina, no te quedes en el sofá.' } },
  { n:9, ph:'base', d:1, lun:'Gym A · 1 serie menos', mie:'TEST 5K', vie:'35 min Z2 muy suave',
    nota:'Descarga con test: comprueba que la fuerza no te ha quitado carrera. Igualar el tiempo de febrero ya es buena noticia, porque corres menos kilómetros.',
    sab:{ t:'TÉCNICA SUAVE II', dur:'35\'', m:['Trineo empujar 4×12,5 m a {push:50}: solo postura','SkiErg 500 m + Remo 500 m cómodos','Burpee broad jump 3×5 m, aterrizaje silencioso','Movilidad 10\''], tip:'El lunes empieza lo específico. Llega con ganas.' } },

  { n:10, ph:'build', lun:'Gym B', mie:'Tempo 3×1,5 km a {p:tempo}, rec 2\'', vie:'55 min Z2',
    nota:'Empieza lo específico: a partir de aquí, casi todos los sábados se corre entre estaciones. Y entra el calor: bebe antes de salir aunque sean las 6:00.',
    sab:{ t:'CARRERA + ESTACIÓN I', dur:'60\'', m:['4 rondas de: 800 m a {p:hx} + una estación','1ª SkiErg 500 m · 2ª Trineo empujar 25 m a {push:75}','3ª Remo 500 m · 4ª Farmers 100 m a {farm:85}','Descanso 2\' tras cada estación'], tip:'El ritmo HYROX debe parecerte lento al principio. Si te parece bien desde el minuto 1, vas rápido.' } },
  { n:11, ph:'build', drop:2, lun:'Gym A', mie:'6×1 km a {p:serie}, rec 90"', vie:'60 min Z2',
    nota:'Semana pico del bloque. El viernes llega a la hora: come algo antes, ya sabes qué te sienta bien.',
    sab:{ t:'CARRERA + ESTACIÓN II', dur:'60\'', m:['4 rondas de: 800 m a {p:hx} + una estación','1ª Trineo tirar 25 m a {pull:75} · 2ª Burpee broad jump 20 m','3ª Zancadas 30 m con {bag:75} · 4ª Wall balls 25 con {ball}','Descanso 2\' tras cada estación'], tip:'Son las 4 estaciones que más piernas gastan. Parte las wall balls en series desde el principio: 10-8-7.' } },
  { n:12, ph:'build', d:1, lun:'Gym B · 1 serie menos', mie:'30 min Z2 + 4 rectas', vie:'Check Z2 · 30 min',
    nota:'Descarga. En julio los metros por latido bajan por el calor: compáralo sabiendo eso.',
    sab:{ t:'TÉCNICA CON CABEZA', dur:'35\'', m:['Tu peor estación hasta hoy: 15\' de técnica a peso ligero','SkiErg 500 m + Remo 500 m cómodos','Wall balls 3×10 buscando ritmo de respiración','Movilidad 10\''], tip:'Grábate en vídeo una serie de tu peor estación: verás el fallo en 10 segundos.' } },
  { n:13, ph:'build', drop:4, lun:'Gym A', mie:'5×1 km a {p:serie}, rec 75"', vie:'55 min Z2',
    nota:'Menos descanso entre series, mismo ritmo. Con más de 24 °C, añade 10-15"/km sin remordimientos.',
    sab:{ t:'CARRERA + ESTACIÓN III', dur:'65\'', m:['5 rondas de: 800 m a {p:hx} + una estación, 90" de pausa','1ª SkiErg 750 m · 2ª Trineo empujar 25 m a {push:85}','3ª Trineo tirar 25 m a {pull:85} · 4ª Burpee broad jump 30 m','5ª Remo 750 m'], tip:'Es la primera mitad de la carrera en orden real. Quédate con cómo llegas al remo.' } },
  { n:14, ph:'build', lun:'Gym B · sin fallo', mie:'4×800 m a {p:hx}, rec 90"', vie:'40 min Z2',
    nota:'Semana de media simulación: el lunes y el miércoles aflojan para que el sábado sea de verdad.',
    sab:{ t:'MEDIA SIMULACIÓN', dur:'60-75\'', sim:'half', m:['8 rondas en orden real: 500 m de carrera + media estación','SkiErg 500 m · Empujar 25 m a {push:85} · Tirar 25 m a {pull:85} · BBJ 40 m','Remo 500 m · Farmers 100 m a {farm:100} · Zancadas 50 m con {bag:75} · Wall balls 50 con {ball}','Cronometra con la pestaña SIM: guarda cada parcial'], tip:'Objetivo: terminar corriendo las 8 veces, no hacer marca. Los parciales te dirán en qué trabajar en agosto.' } },
  { n:15, ph:'build', drop:1, lun:'Gym A', mie:'6×1 km a {p:serie}, rec 75"', vie:'60 min Z2',
    nota:'Agosto: si te vas de vacaciones, la carrera se mantiene y el gym se sustituye por la versión sin material (pestaña EST).',
    sab:{ t:'SEGUNDA MITAD', dur:'65\'', m:['4 rondas de: 1 km a {p:hx} + una estación, 90" de pausa','1ª Remo 1.000 m · 2ª Farmers 200 m a {farm:100}','3ª Zancadas 50 m con {bag:100} · 4ª Wall balls 40 con {ball}'], tip:'La segunda mitad es donde se pierde el tiempo de verdad: zancadas y wall balls llegan con las piernas vacías.' } },
  { n:16, ph:'build', d:1, lun:'Gym B · 1 serie menos', mie:'TEST 5K', vie:'35 min Z2',
    nota:'Descarga con test. Si el 5K mejora, actualiza tus ritmos en la pestaña SIM antes de entrar en la fase específica.',
    sab:{ t:'SUELTA', dur:'35\'', m:['SkiErg 1.000 m al 80%: apunta el tiempo','10\' de pausa andando y movilidad','Remo 1.000 m al 80%: apunta el tiempo','Farmers 2×50 m a {farm:100}'], tip:'Compáralo con tu ritmo /500 m de la semana 3. La diferencia es técnica y fuerza a partes iguales.' } },

  { n:17, ph:'race', lun:'Gym A · fuerza', mie:'6×1 km a {p:hx}, rec 60"', vie:'60 min Z2',
    nota:'El ritmo del miércoles baja y el descanso también: ahora se entrena repetir, no correr rápido.',
    sab:{ t:'ESPECÍFICO I', dur:'70\'', m:['5 rondas de: 1 km a {p:hx} + estación a peso de carrera, 60" de pausa','1ª SkiErg 1.000 m · 2ª Empujar 50 m a {push:90}','3ª Tirar 50 m a {pull:90} · 4ª BBJ 40 m · 5ª Remo 1.000 m'], tip:'50 m de trineo son 4 largos de 12,5 m. Descansa de pie agarrado al trineo, no te vayas de él.' } },
  { n:18, ph:'race', lun:'Gym B · fuerza', mie:'Tempo 3×2 km a {p:tempo}, rec 3\'', vie:'65 min Z2',
    nota:'La semana con más volumen de todo el plan. Sueño y comida cuentan tanto como el entreno.',
    sab:{ t:'ESPECÍFICO II', dur:'70\'', m:['4 rondas de: 1 km a {p:hx} + estación a peso de carrera, 60" de pausa','1ª BBJ 60 m · 2ª Farmers 200 m a {farm:100}','3ª Zancadas 80 m con {bag:100} · 4ª Wall balls 60 con {ball}'], tip:'Decide hoy tu reparto de wall balls para la carrera (por ejemplo 20-15-15-10…) y no lo cambies más.' } },
  { n:19, ph:'race', lun:'Gym A · 2 series', mie:'4×1 km a {p:hx}, rec 90"', vie:'40 min Z2',
    nota:'Simulación grande el sábado: llega descansado y desayunado.',
    sab:{ t:'SIMULACIÓN 6+6', dur:'80-95\'', sim:'six', m:['6 rondas seguidas: 1 km a {p:hx} + estación completa','SkiErg 1.000 m · Empujar 50 m a {push:100} · Tirar 50 m a {pull:100}','Remo 1.000 m · Farmers 200 m a {farm:100} · Wall balls 70 con {ball}','Mismo desayuno y mismo gel que piensas usar en carrera'], tip:'Sin burpees largos ni zancadas pesadas a propósito: son lo que más agujetas deja y no aportan más hoy.' } },
  { n:20, ph:'race', d:1, lun:'Gym B · 1 serie menos', mie:'30 min Z2 + 4 rectas', vie:'Check Z2 · 30 min',
    nota:'Descarga obligatoria tras la simulación. Repasa los parciales: tu estación más floja es el plan de las dos semanas siguientes.',
    sab:{ t:'ESTACIÓN DÉBIL', dur:'40\'', m:['Tu peor estación de la simulación: 4 series cortas a peso de carrera, descanso completo','SkiErg 500 m + Remo 500 m cómodos','Movilidad 10\''], tip:'Se ataca una, no tres.' } },
  { n:21, ph:'race', lun:'Gym A · fuerza', mie:'7×1 km a {p:hx}, rec 60"', vie:'60 min Z2',
    nota:'Última semana dura de verdad. 7×1 km a ritmo HYROX: si los clavas, los 8 km de la carrera no te dan miedo.',
    sab:{ t:'ESPECÍFICO III', dur:'75\'', m:['5 rondas de: 1 km a {p:hx} + estación a peso de carrera, transición sin parar','1ª Empujar 50 m a {push:100} · 2ª Tirar 50 m a {pull:100}','3ª BBJ 60 m · 4ª Zancadas 100 m con {bag:100} · 5ª Wall balls 75 con {ball}'], tip:'Las cinco más duras juntas. Si aguantas el ritmo en el último kilómetro, vas muy bien.' } },
  { n:22, ph:'race', lun:'Gym B · 2 series', mie:'4×1 km a {p:hx}, rec 90"', vie:'35 min Z2',
    nota:'Ensayo general a tres semanas: lejos para recuperar, cerca para recordar.',
    sab:{ t:'ENSAYO GENERAL', dur:'85-100\'', sim:'dress', m:['8 rondas en orden real: 1 km a {p:hx} + media estación a peso de carrera','SkiErg 500 m · Empujar 25 m · Tirar 25 m · BBJ 40 m','Remo 500 m · Farmers 100 m · Zancadas 50 m · Wall balls 50','Ropa, zapatillas, desayuno y gel de carrera'], tip:'Los 8 km completos y las 8 estaciones a la mitad: ensayas toda la carrera sin el destrozo de hacerla entera.' } },

  { n:23, ph:'taper', lun:'Gym A · ligero', mie:'5×1 km a {p:hx}, rec 90"', vie:'45 min Z2',
    nota:'Primer recorte (−30%). La intensidad se queda, el volumen se va.',
    sab:{ t:'TOQUES I', dur:'45\'', m:['3 rondas de: 1 km a {p:hx} + estación, 2\' de pausa','1ª Empujar 25 m a {push:100} · 2ª Farmers 100 m a {farm:100} · 3ª Wall balls 30 con {ball}','SkiErg 500 m suave para soltar'], tip:'Practica las transiciones: salir trotando de la estación, sin pararte a respirar.' } },
  { n:24, ph:'taper', lun:'Gym B · ligero', mie:'4×800 m a {p:hx}, rec 2\'', vie:'35 min Z2',
    nota:'−50%. Piernas raras, sueño irregular y dudas: todo normal en el afine. Ya te pasó antes del 15K.',
    sab:{ t:'TOQUES II', dur:'30\'', m:['2 rondas de: 800 m a {p:hx} + SkiErg 300 m + Wall balls 15 con {ball}','Trineo empujar 2×12,5 m a {push:80}','Movilidad 10\''], tip:'Último día con trineo. Que se sienta ligero.' } },
  { n:25, ph:'taper', lun:'Movilidad 15 min', mie:'20 min con 3×2\' a {p:hx}', vie:'Descanso',
    nota:'Semana de carrera, pensada para competir en domingo. Si te toca antes: la víspera, la activación del sábado; dos días antes, descanso; y lo que no quepa, no se hace.',
    sab:{ t:'ACTIVACIÓN (VÍSPERA)', dur:'15\'', m:['8\' de trote muy suave','3 rectas de 15"','Movilidad de cadera y tobillo','Nada de peso, nada de saltos'], tip:'Si ya has competido, hoy toca sofá.' } },
];
// Si la carrera cae más tarde, las semanas de más se rellenan antes de la fase específica con bloques que acaban siempre en descarga
// (3 de carga como mucho). Si sobra una sola, va tras la 11, donde solo había 2 semanas de carga seguidas.
const EXTRA_BLOCKS = { 0:[13, 11, 15, 12], 2:[13, 12], 3:[13, 11, 12] };

// ── Fechas: siempre a mediodía UTC para que ni la zona horaria ni el cambio de hora muevan un día.
const DAY_MS = 864e5;
const isoToT = iso => Date.parse(iso + 'T12:00:00Z');
const tToIso = t => new Date(t).toISOString().slice(0, 10);
const addDays = (iso, n) => tToIso(isoToT(iso) + n * DAY_MS);
const dayDiff = (a, b) => Math.round((isoToT(b) - isoToT(a)) / DAY_MS);
const DAY_OFFSET = { lun:0, mar:1, mie:2, jue:3, vie:4, sab:5, dom:6 };

const weeksUntil = raceIso => Math.floor(dayDiff(PLAN_START, raceIso) / 7) + 1;
function raceDateError(iso) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(iso || '') || isNaN(isoToT(iso))) return 'Fecha no válida.';
  const n = weeksUntil(iso);
  if (n < MIN_WEEKS) return `Quedarían ${Math.max(0, n)} semanas desde el 15K. Desde cero hacen falta al menos ${MIN_WEEKS}: mejor una carrera posterior al ${addDays(PLAN_START, (MIN_WEEKS - 1) * 7).split('-').reverse().join('/')}.`;
  if (n > MAX_WEEKS) return `Son ${n} semanas: demasiado lejos para este plan (máximo ${MAX_WEEKS}).`;
  return '';
}
// Plan real: cada semana con su posición (i), su fecha de inicio y la semana tipo de la que sale (n).
function buildSchedule(raceIso) {
  const total = weeksUntil(raceIso);
  let list = WEEKS.slice();
  if (total < BASE_WEEKS) {
    const out = list.filter(w => w.drop).sort((a, b) => a.drop - b.drop).slice(0, BASE_WEEKS - total);
    list = list.filter(w => !out.includes(w));
  } else if (total > BASE_WEEKS) {
    const clone = n => {
      const w = WEEKS.find(x => x.n === n);
      return Object.assign({}, w, { extra:true, vie:w.vie.replace('Check Z2 · 30 min', '30 min Z2'), nota:'Semana de más porque tu carrera cae después de lo previsto. Mantiene lo ganado y alarga la base antes de lo específico.' });
    };
    let left = total - BASE_WEEKS;
    const extra = [];
    if (left % 4 === 1) { list.splice(11, 0, clone(10)); left--; }
    if (left % 4) extra.push(...EXTRA_BLOCKS[left % 4].map(clone));
    for (let k = 0; k < Math.floor(left / 4); k++) extra.push(...EXTRA_BLOCKS[0].map(clone));
    list.splice(list.findIndex(w => w.ph === 'race'), 0, ...extra);
  }
  // Gym A/B por posición: así la alternancia no se rompe al quitar o añadir semanas.
  return list.map((w, k) => Object.assign({}, w, { i:k + 1, start:addDays(PLAN_START, k * 7), lun:w.lun.replace(/Gym [AB]/, 'Gym ' + (k % 2 ? 'B' : 'A')) }));
}

// ── Controles: la fecha sale de la semana en la que caen, así siguen al plan si se mueve.
const CHECKS = [
  { id:'ref', type:'z2', fixed:'2026-11-23', title:'Referencia Z2', pre:{ km:'3,30', tiempo:'29:57', fc:'143', cad:'160' }, why:'Tu rodaje del 23 de noviembre de 2026. La misma referencia que en el plan del 15K, para no perder la serie histórica.' },
  { id:'z2a', type:'z2', n:6, day:'vie', title:'Check Z2 #1', why:'Seis semanas después del 15K y con más gym que carrera: comprueba que el motor sigue ahí.' },
  { id:'t5a', type:'test', n:9, day:'mie', title:'Test 5K #1', why:'Cierra la fase de base. De aquí salen tus ritmos para el verano.' },
  { id:'z2b', type:'z2', n:12, day:'vie', title:'Check Z2 #2', why:'En pleno julio: con calor, que baje un poco es normal.' },
  { id:'half', type:'sim', n:14, day:'sab', title:'Media simulación', why:'Primera vez que haces las 8 estaciones en orden y corriendo entre ellas.' },
  { id:'t5b', type:'test', n:16, day:'mie', title:'Test 5K #2', why:'Actualiza los ritmos antes de la fase específica.' },
  { id:'six', type:'sim', n:19, day:'sab', title:'Simulación 6+6', why:'La prueba de nutrición, ritmo y peso real.' },
  { id:'z2c', type:'z2', n:20, day:'vie', title:'Check Z2 #3', why:'El último: con menos calor debería verse la mejora de todo el verano.' },
  { id:'dress', type:'sim', n:22, day:'sab', title:'Ensayo general', why:'Todo como el día de la carrera. Lo que falle aquí aún tiene arreglo.' },
  { id:'race', type:'race', title:'HYROX', why:'El resultado final.' },
];
function buildChecks(schedule, raceIso) {
  return CHECKS.map(c => {
    if (c.fixed) return Object.assign({}, c, { date:c.fixed, wk:0 });
    if (c.type === 'race') return Object.assign({}, c, { date:raceIso, wk:schedule.length, day:'race' });
    const w = schedule.find(x => x.n === c.n && !x.extra);
    return Object.assign({}, c, { date:addDays(w.start, DAY_OFFSET[c.day]), wk:w.i });
  });
}

if (typeof module !== 'undefined') module.exports = { PLAN_START, DEFAULT_RACE, BASE_WEEKS, MIN_WEEKS, MAX_WEEKS, LOADS, CATEGORIES, PHASES, WEEKS, CHECKS, buildSchedule, buildChecks, raceDateError, weeksUntil, addDays, dayDiff };
