/* PICHANGA - torneo de futbol 7 */
const CONFIG = window.PICHANGA_CONFIG || {};
const STORAGE = "pichanga-tournament-v2";
const $ = selector => document.querySelector(selector);
const esc = value => String(value ?? "").replace(/[&<>"']/g, char => ({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[char]));
const initials = value => (value || "?").trim().split(/\s+/).slice(0,2).map(part => part[0]).join("").toUpperCase();
/* 3 equipos, ida y vuelta. Orden rotativo: nadie juega 3 seguidos y cada equipo descansa
   exactamente 2 partidos, uno cada 3 (C descansa en P1 y P4, A en P2 y P5, B en P3 y P6).
   En la vuelta se invierte el local. */
const TEAM_IDS = ["A","B","C"];
const FORMAT = "3-equipos-ida-vuelta";
const fixtures = [
  ["m1","Partido 1","A","B","Ida"],
  ["m2","Partido 2","B","C","Ida"],
  ["m3","Partido 3","C","A","Ida"],
  ["m4","Partido 4","B","A","Vuelta"],
  ["m5","Partido 5","C","B","Vuelta"],
  ["m6","Partido 6","A","C","Vuelta"],
  ["final","Gran final",null,null,""]
];
/* Horario: 12 de diciembre de 2026, Cancha La 10. Partidos de 12 min + 2 min de descanso;
   tras el partido 6, 5 min de descanso y gran final de 15 min. Hora local del dispositivo.
   El administrador puede mover todo el horario con el control de retraso (state.delay, en segundos). */
const EVENT = {year:2026,month:11,day:12,venue:"Cancha La 10",map:"https://maps.app.goo.gl/aZEw1sh8FGUuk4PF9"};
let KICKOFF = 19 * 60, GAME = 12, REST = 2, FINAL_REST = 5, FINAL_GAME = 15;
/* Modo prueba SOLO en local: ?inicio=14:15&duracion=2 mueve el torneo a HOY a esa hora,
   con partidos de N minutos (descansos de 1 min). En el sitio publicado se ignora. */
const testParams = new URLSearchParams(location.search);
if (["localhost","127.0.0.1"].includes(location.hostname) && /^\d{1,2}:\d{2}$/.test(testParams.get("inicio") || "")) {
  const today = new Date();
  const [h,m] = testParams.get("inicio").split(":").map(Number);
  Object.assign(EVENT,{year:today.getFullYear(),month:today.getMonth(),day:today.getDate()});
  KICKOFF = h * 60 + m;
  GAME = Math.max(1,Number(testParams.get("duracion")) || GAME);
  FINAL_GAME = GAME;
  REST = FINAL_REST = 1;
}
const SLOTS = {};
fixtures.forEach(([id],index) => {
  const start = id === "final" ? KICKOFF + 5 * (GAME + REST) + GAME + FINAL_REST : KICKOFF + index * (GAME + REST);
  SLOTS[id] = {start,end:start + (id === "final" ? FINAL_GAME : GAME)};
});
/* Para probar el panel en vivo: agrega ?hora=19:20 a la URL (simula esa hora el día del torneo). */
const simulated = new URLSearchParams(location.search).get("hora");
const clockOffset = /^\d{1,2}:\d{2}$/.test(simulated || "")
  ? new Date(EVENT.year,EVENT.month,EVENT.day,...simulated.split(":").map(Number)) - Date.now() : 0;
const now = () => new Date(Date.now() + clockOffset);
const delaySeconds = () => Number(state?.delay) || 0;
const slotDate = (id,edge) => new Date(EVENT.year,EVENT.month,EVENT.day,0,0,SLOTS[id][edge] * 60 + delaySeconds());
const clock = minutes => {
  const h = Math.floor(minutes / 60), m = minutes % 60;
  return (h % 12 || 12) + ":" + String(m).padStart(2,"0") + (h < 12 ? " AM" : " PM");
};
const delayMinutes = () => Math.round(delaySeconds() / 60);
const startLabel = id => clock(SLOTS[id].start + delayMinutes());
const slotLabel = id => startLabel(id) + " – " + clock(SLOTS[id].end + delayMinutes());
function delayText() {
  const min = delayMinutes();
  if (!min) return "A tiempo";
  return (min > 0 ? "+" + min + " min de retraso" : "Adelantado " + Math.abs(min) + " min");
}
const pad = value => String(value).padStart(2,"0");
function countdown(ms) {
  const total = Math.max(0,Math.ceil(ms / 1000));
  const d = Math.floor(total / 86400), h = Math.floor(total % 86400 / 3600), m = Math.floor(total % 3600 / 60), s = total % 60;
  if (d) return d + (d === 1 ? " día " : " días ") + pad(h) + ":" + pad(m) + ":" + pad(s);
  return (h ? pad(h) + ":" : "") + pad(m) + ":" + pad(s);
}
const seed = () => ({
  version: 2,
  format: FORMAT,
  delay: 0,
  teams: TEAM_IDS.map(id => ({id,name:"",logo:""})),
  matches: fixtures.map(([id,round,home,away,leg]) => ({id,round,leg,home,away,homeScore:"",awayScore:"",homePens:"",awayPens:"",played:false}))
});
function normalizeState(value) {
  if (!value || value.version !== 2) return seed();
  const base = seed();
  base.teams = base.teams.map(team => {
    const saved = value.teams?.find(item => item.id === team.id) || {};
    return {id:team.id,name:String(saved.name || ""),logo:typeof saved.logo === "string" ? saved.logo : ""};
  });
  /* Si los datos guardados son de otro formato (p. ej. 4 equipos), los marcadores no
     corresponden a estos cruces: se conservan los equipos y se empieza con resultados limpios. */
  if (value.format !== FORMAT) return base;
  base.matches = base.matches.map(match => {
    const saved = value.matches?.find(item => item.id === match.id) || {};
    return {...match,homeScore:saved.homeScore ?? "",awayScore:saved.awayScore ?? "",homePens:saved.homePens ?? "",awayPens:saved.awayPens ?? "",played:Boolean(saved.played)};
  });
  base.delay = Math.max(-10800,Math.min(10800,Math.round(Number(value.delay) || 0)));
  return base;
}
function loadState() {
  try { return normalizeState(JSON.parse(localStorage.getItem(STORAGE))); }
  catch { return seed(); }
}
let state = loadState();
let supabaseClient = null;
let isAdmin = false;

function team(id) {
  const item = state.teams.find(entry => entry.id === id);
  return item || {id:"?",name:"Por definir",logo:""};
}
function teamName(id) {
  const item = team(id);
  return item.name.trim() || "Equipo " + item.id;
}
function logoHTML(item, className = "team-logo") {
  return item.logo
    ? '<span class="' + className + '"><img src="' + esc(item.logo) + '" alt="Escudo de ' + esc(teamName(item.id)) + '"></span>'
    : '<span class="' + className + ' logo-placeholder">' + esc(initials(teamName(item.id))) + '</span>';
}
function groupMatches() {
  return state.matches.filter(match => match.id !== "final");
}
function standings() {
  const rows = state.teams.map(item => ({id:item.id,name:teamName(item.id),logo:item.logo,pj:0,pg:0,pe:0,pp:0,gf:0,gc:0,pts:0}));
  groupMatches().filter(match => match.played).forEach(match => {
    const home = rows.find(row => row.id === match.home);
    const away = rows.find(row => row.id === match.away);
    if (!home || !away) return;
    const hs = Number(match.homeScore) || 0;
    const as = Number(match.awayScore) || 0;
    home.pj++; away.pj++;
    home.gf += hs; home.gc += as;
    away.gf += as; away.gc += hs;
    if (hs > as) { home.pg++; away.pp++; home.pts += 3; }
    else if (hs < as) { away.pg++; home.pp++; away.pts += 3; }
    else { home.pe++; away.pe++; home.pts++; away.pts++; }
  });
  return rows.map(row => ({...row,dg:row.gf-row.gc}))
    .sort((a,b) => b.pts-a.pts || b.dg-a.dg || b.gf-a.gf || headToHead(a.id,b.id) || a.id.localeCompare(b.id));
}
/* Enfrentamiento directo (suma de ida y vuelta): negativo si "a" le hizo más goles a "b". */
function headToHead(a,b) {
  let goalsA = 0, goalsB = 0;
  groupMatches().filter(item => item.played && ((item.home === a && item.away === b) || (item.home === b && item.away === a))).forEach(match => {
    goalsA += Number(match.home === a ? match.homeScore : match.awayScore);
    goalsB += Number(match.home === b ? match.homeScore : match.awayScore);
  });
  return goalsB - goalsA;
}
/* El equipo que no juega ese partido de liga. */
function restingTeam(match) {
  if (!match || match.id === "final" || !match.home) return null;
  return TEAM_IDS.find(id => id !== match.home && id !== match.away) || null;
}
/* Ganador de un partido; en empate decide por penales (solo la final los usa). */
function winnerId(match) {
  if (!match?.played || !match.home || !match.away) return null;
  const hs = Number(match.homeScore), as = Number(match.awayScore);
  if (hs !== as) return hs > as ? match.home : match.away;
  if (match.homePens === "" || match.awayPens === "" || Number(match.homePens) === Number(match.awayPens)) return null;
  return Number(match.homePens) > Number(match.awayPens) ? match.home : match.away;
}
const hasPens = match => match.homePens !== "" && match.awayPens !== "" && Number(match.homeScore) === Number(match.awayScore);
const pensText = match => hasPens(match) ? "Penales " + Number(match.homePens) + " – " + Number(match.awayPens) : "";
function qualifiedTeams() {
  if (groupMatches().filter(match => match.played).length !== 6) return [];
  return standings().slice(0,2);
}
function finalMatch() {
  return state.matches.find(match => match.id === "final");
}
function persist() {
  localStorage.setItem(STORAGE,JSON.stringify(state));
  render();
  if (supabaseClient && isAdmin) saveCloud();
}
function notify(message) {
  const toast = $("#toast");
  toast.textContent = message;
  toast.classList.add("show");
  clearTimeout(notify.timer);
  notify.timer = setTimeout(() => toast.classList.remove("show"),2400);
}
function renderTeams() {
  $("#team-list").innerHTML = state.teams.map(item =>
    '<article class="team-card">' + logoHTML(item) +
    '<div class="team-card-name">' + esc(teamName(item.id)) + '</div>' +
    '<span class="team-tag">EQUIPO ' + item.id + '</span></article>'
  ).join("");
}
const hasScore = match => match.homeScore !== "" && match.awayScore !== "";
function matchHTML(match) {
  const home = team(match.home);
  const away = team(match.away);
  const isFinal = match.id === "final";
  const live = !match.played && liveStatus().match === match;
  const score = match.played || (live && hasScore(match))
    ? '<strong class="match-score' + (live ? " live" : "") + '">' + Number(match.homeScore) + '<span>–</span>' + Number(match.awayScore) + '</strong>'
    : '<strong class="match-score pending">VS</strong>';
  const rest = match.id === "m6" ? "Luego 5 min de descanso y la gran final" : "Luego 2 min de descanso";
  return '<article class="match-card ' + (isFinal ? "final-match" : "") + (live ? " is-live" : "") + '">' +
    '<div class="match-top"><span>' + esc(match.round) + (match.leg ? ' <em class="match-leg">' + match.leg + '</em>' : '') + '</span><span class="match-state ' + (match.played ? "played" : live ? "live" : "") + '">' + (match.played ? "FINALIZADO" : live ? "● EN VIVO" : "PENDIENTE") + '</span></div>' +
    '<div class="match-time">' + slotLabel(match.id) + '</div>' +
    '<div class="match-versus"><div class="match-side">' + logoHTML(home) + '<b>' + esc(teamName(match.home)) + '</b></div>' +
    (isFinal ? '<span class="cup-center" aria-label="Copa">🏆</span>' : '<span class="versus">VS</span>') +
    '<div class="match-side">' + logoHTML(away) + '<b>' + esc(teamName(match.away)) + '</b></div></div>' +
    score + (restingTeam(match) ? '<div class="match-rest">😴 Descansa: <b>' + esc(teamName(restingTeam(match))) + '</b></div>' : '') +
    '<div class="match-duration">12 min de juego <span>·</span> <b>' + rest + '</b></div></article>';
}
function renderMatches() {
  $("#match-list").innerHTML = groupMatches().map(matchHTML).join("");
}
function standingsHTML() {
  const rows = standings();
  return '<table><thead><tr><th>#</th><th>Equipo</th><th>PJ</th><th>PG</th><th>PE</th><th>PP</th><th>DG</th><th>PTS</th></tr></thead><tbody>' +
    rows.map((row,index) => '<tr class="' + (index < 2 ? "qualified" : "") + '"><td>' + (index+1) + '</td><td><span class="table-team">' + logoHTML(row,"table-logo") + '<b>' + esc(row.name) + '</b></span></td><td>' + row.pj + '</td><td>' + row.pg + '</td><td>' + row.pe + '</td><td>' + row.pp + '</td><td>' + row.dg + '</td><td><strong>' + row.pts + '</strong></td></tr>').join("") +
    '</tbody></table>';
}
function renderStandings() {
  $("#standings-table").innerHTML = standingsHTML();
}
function renderFinal() {
  const match = finalMatch();
  const qualified = qualifiedTeams();
  if (qualified.length === 2) {
    match.home = qualified[0].id;
    match.away = qualified[1].id;
  } else {
    match.home = null;
    match.away = null;
    match.played = false;
    match.homeScore = "";
    match.awayScore = "";
    match.homePens = "";
    match.awayPens = "";
  }
  const champion = winnerId(match);
  const home = match.home ? team(match.home) : {id:"?",name:"Por definir",logo:""};
  const away = match.away ? team(match.away) : {id:"?",name:"Por definir",logo:""};
  $("#final-card").innerHTML = '<p class="final-kicker">🏆 POR LA COPA</p><div class="final-versus">' +
    '<div class="final-team">' + logoHTML(home,"final-logo") + '<strong>' + esc(home.name.trim() || "Por definir") + '</strong></div>' +
    '<div class="final-middle"><span>🏆</span><b>VS</b></div>' +
    '<div class="final-team">' + logoHTML(away,"final-logo") + '<strong>' + esc(away.name.trim() || "Por definir") + '</strong></div>' +
    '</div><div class="final-status">' + (qualified.length === 2 ? (match.played ? "FINALIZADO" : "FINALISTAS CLASIFICADOS") : "SE DEFINIRÁ AL COMPLETAR LOS 6 PARTIDOS") + '</div>' +
    (match.played ? '<div class="final-result">Resultado: ' + match.homeScore + ' – ' + match.awayScore + (hasPens(match) ? '<small>' + pensText(match) + '</small>' : '') + '</div>' : '') +
    (champion ? '<div class="final-champion">🏆 Campeón: <b>' + esc(teamName(champion)) + '</b></div>' : '') +
    '<p class="final-time">' + slotLabel("final") + '</p>' +
    '<p class="final-duration">15 min de juego · después de 5 min de descanso</p>';
}
function liveStatus(t = now()) {
  const list = state.matches;
  if (t < slotDate(list[0].id,"start")) return {phase:"before",next:list[0]};
  for (let index = 0; index < list.length; index++) {
    const match = list[index];
    if (t < slotDate(match.id,"start")) return {phase:"break",next:match};
    if (t < slotDate(match.id,"end")) return {phase:"live",match,next:list[index + 1] || null};
  }
  return {phase:"done"};
}
function sideName(id) {
  return id ? teamName(id) : "Por definir";
}
function sideLogo(id) {
  return logoHTML(id ? team(id) : {id:"?",name:"Por definir",logo:""},"live-logo");
}
function restLine(match) {
  const id = restingTeam(match);
  return id ? '<p class="live-rest">😴 Descansa: <b>' + esc(sideName(id)) + '</b></p>' : '';
}
function boardHTML(match,center) {
  return '<div class="live-board"><div class="live-side">' + sideLogo(match.home) + '<b>' + esc(sideName(match.home)) + '</b></div>' +
    '<div class="live-center">' + center + '</div>' +
    '<div class="live-side">' + sideLogo(match.away) + '<b>' + esc(sideName(match.away)) + '</b></div></div>';
}
function upNextHTML(match,label) {
  if (!match) return "";
  return '<div class="live-next"><span>' + label + '</span><b>' + startLabel(match.id) + '</b> ' + esc(match.round) + ' · ' +
    esc(sideName(match.home)) + ' vs ' + esc(sideName(match.away)) + '</div>';
}
function timelineHTML(status) {
  return '<ol class="live-timeline">' + state.matches.map(match => {
    const isLive = status.match === match;
    const isNext = status.next === match && !isLive;
    const done = match.played || (!isLive && now() >= slotDate(match.id,"end"));
    return '<li class="' + (isLive ? "now" : isNext ? "next" : done ? "done" : "") + '"><b>' + startLabel(match.id).replace(/ [AP]M/,"") + '</b><span>' +
      (match.id === "final" ? "Final 🏆" : match.round.replace("Partido ","P")) + '</span></li>';
  }).join("") + '</ol>';
}
let liveKey = "";
function renderLive() {
  const status = liveStatus();
  const t = now();
  liveKey = status.phase + (status.match?.id || "") + (status.next?.id || "");
  let html = "";
  if (status.phase === "live") {
    const match = status.match;
    const start = slotDate(match.id,"start"), end = slotDate(match.id,"end");
    const minute = Math.min(SLOTS[match.id].end - SLOTS[match.id].start,Math.floor((t - start) / 60000) + 1);
    const score = hasScore(match) ? Number(match.homeScore) + '<i>–</i>' + Number(match.awayScore) : "VS";
    html = '<div class="live-head"><span class="live-badge">EN VIVO</span><span>' + esc(match.round) + ' · ' + slotLabel(match.id) + '</span></div>' +
      boardHTML(match,'<strong class="live-score">' + score + '</strong><span class="live-minute" data-live-minute>' + minute + "'</span>") +
      '<div class="live-progress"><i data-live-bar style="width:' + ((t - start) / (end - start) * 100).toFixed(1) + '%"><span class="live-ball" aria-hidden="true">⚽</span></i></div>' +
      (hasPens(match) ? '<p class="live-pens">' + pensText(match) + '</p>' : '') +
      '<p class="live-remaining">Quedan <b data-live-clock>' + countdown(end - t) + '</b>' + (delayMinutes() ? ' · <span class="live-delay">' + delayText() + '</span>' : '') + '</p>' +
      restLine(match) +
      upNextHTML(status.next,status.next?.id === "final" ? "Gran final" : "Siguiente");
  } else if (status.phase === "before" || status.phase === "break") {
    const match = status.next;
    const isBefore = status.phase === "before";
    html = '<div class="live-head"><span class="live-badge ' + (isBefore ? "soon" : "rest") + '">' + (isBefore ? "PRÓXIMAMENTE" : "DESCANSO") + '</span><span>' +
      esc(match.round) + ' · ' + slotLabel(match.id) + '</span></div>' +
      restLine(match) + boardHTML(match,'<span class="live-label">' + (isBefore ? "Arranca en" : "Empieza en") + '</span><strong class="live-countdown" data-live-clock>' + countdown(slotDate(match.id,"start") - t) + '</strong>') +
      '<p class="live-remaining">' + (delayMinutes() ? '<span class="live-delay">' + delayText() + '</span> · ' : '') + (isBefore ? "Sábado 12 de diciembre · " + startLabel("m1") + " · " + EVENT.venue : (match.id === "final" ? "Prepárense: se viene la gran final 🏆" : "Hidratación · el siguiente equipo a la cancha")) + '</p>';
  } else {
    const final = finalMatch();
    const champion = winnerId(final) ? sideName(winnerId(final)) : "";
    html = '<div class="live-head"><span class="live-badge done">FINALIZADO</span><span>Gracias por jugar</span></div>' +
      '<div class="live-done">' + (champion ? '🏆<strong>' + esc(champion) + '</strong><span>Campeón de PICHANGA' + (hasPens(final) ? ' · ' + pensText(final) : '') + '</span>' : '🏁<strong>Torneo terminado</strong><span>Revisa resultados y tabla</span>') + '</div>';
  }
  html += timelineHTML(status);
  document.querySelectorAll("[data-live]").forEach(panel => { panel.innerHTML = html; });
}
function tickLive() {
  const status = liveStatus();
  if (status.phase + (status.match?.id || "") + (status.next?.id || "") !== liveKey) { render(); updateDelayControls(); return; }
  const t = now();
  const all = selector => document.querySelectorAll(selector);
  if (status.phase === "live") {
    const start = slotDate(status.match.id,"start"), end = slotDate(status.match.id,"end");
    const minute = Math.min(SLOTS[status.match.id].end - SLOTS[status.match.id].start,Math.floor((t - start) / 60000) + 1) + "'";
    all("[data-live-clock]").forEach(el => { el.textContent = countdown(end - t); });
    all("[data-live-bar]").forEach(el => { el.style.width = ((t - start) / (end - start) * 100).toFixed(1) + "%"; });
    all("[data-live-minute]").forEach(el => { el.textContent = minute; });
  } else if (status.next) {
    all("[data-live-clock]").forEach(el => { el.textContent = countdown(slotDate(status.next.id,"start") - t); });
  }
}
/* Aviso de gol: solo para el partido que se está jugando, cuando sube el marcador en vivo. */
function announceGoals(previous,next) {
  const live = liveStatus().match;
  if (!live) return;
  const before = previous.matches.find(item => item.id === live.id);
  const after = next.matches.find(item => item.id === live.id);
  if (!before || !after) return;
  const scorer = Number(after.homeScore || 0) > Number(before.homeScore || 0) ? after.home
    : Number(after.awayScore || 0) > Number(before.awayScore || 0) ? after.away : null;
  if (!scorer) return;
  const banner = $("#goal-banner");
  banner.innerHTML = '<span>⚽</span><b>¡GOOOL!</b><strong>' + esc(sideName(scorer)) + '</strong><em>' +
    esc(sideName(after.home)) + ' ' + Number(after.homeScore || 0) + ' – ' + Number(after.awayScore || 0) + ' ' + esc(sideName(after.away)) + '</em>';
  banner.classList.remove("show");
  void banner.offsetWidth;
  banner.classList.add("show");
  clearTimeout(announceGoals.timer);
  announceGoals.timer = setTimeout(() => banner.classList.remove("show"),4500);
}
async function shareTournament() {
  const url = location.origin + location.pathname;
  const text = "PICHANGA ⚽ Torneo de fútbol 7 · Sábado 12 de diciembre, 7:00 PM · " + EVENT.venue + ". Sigue los partidos en vivo:";
  if (navigator.share) {
    try { await navigator.share({title:"PICHANGA",text,url}); } catch {}
    return;
  }
  window.open("https://wa.me/?text=" + encodeURIComponent(text + " " + url),"_blank","noopener");
}
document.addEventListener("click",event => {
  if (event.target.closest("[data-share]")) shareTournament();
});
function render() {
  renderTeams();
  renderStandings();
  renderFinal();
  renderMatches();
  renderLive();
}
function switchTab(name) {
  document.querySelectorAll(".tab").forEach(button => button.classList.toggle("active",button.dataset.tab === name));
  document.querySelectorAll(".view").forEach(view => view.classList.toggle("hidden",view.id !== "view-" + name));
}
document.addEventListener("click",event => {
  const tab = event.target.closest("[data-tab]");
  if (tab) switchTab(tab.dataset.tab);
});
function showAdmin() {
  $("#admin-modal").classList.add("hidden");
  $(".container").classList.add("hidden");
  $(".topbar").classList.add("hidden");
  $("#admin-dashboard").classList.remove("hidden");
  adminView("scores");
}
function showPublic() {
  $("#admin-dashboard").classList.add("hidden");
  $(".container").classList.remove("hidden");
  $(".topbar").classList.remove("hidden");
}
$("#admin-open").addEventListener("click",() => $("#admin-modal").classList.remove("hidden"));
$("#admin-close").addEventListener("click",() => $("#admin-modal").classList.add("hidden"));
$("#admin-modal").addEventListener("click",event => {
  if (event.target.id === "admin-modal") $("#admin-modal").classList.add("hidden");
});
$("#back-to-public").addEventListener("click",showPublic);
$("#logout").addEventListener("click",async () => {
  if (supabaseClient) await supabaseClient.auth.signOut();
  isAdmin = false;
  showPublic();
});
document.addEventListener("click",event => {
  const button = event.target.closest("[data-admin]");
  if (!button || !isAdmin) return;
  adminView(button.dataset.admin);
});
async function initCloud() {
  if (!CONFIG.supabaseUrl || !CONFIG.supabaseAnonKey || !window.supabase) {
    $("#connection-label").textContent = "Modo local";
    return;
  }
  try {
    supabaseClient = window.supabase.createClient(CONFIG.supabaseUrl,CONFIG.supabaseAnonKey);
    const {data:authData} = await supabaseClient.auth.getSession();
    const user = authData?.session?.user;
    if (user && (user.email || "").toLowerCase() === (CONFIG.adminEmail || "").toLowerCase()) isAdmin = true;
    const {data,error} = await supabaseClient.from("tournament_state").select("data").eq("id",1).single();
    if (error) throw error;
    if (data?.data?.version === 2) {
      state = normalizeState(data.data);
      localStorage.setItem(STORAGE,JSON.stringify(state));
    } else {
      state = seed();
      if (isAdmin) await saveCloud();
    }
    render();
    supabaseClient.channel("pichanga-live-v2")
      .on("postgres_changes",{event:"UPDATE",schema:"public",table:"tournament_state",filter:"id=eq.1"},payload => {
        if (!isAdmin && payload.new?.data?.version === 2) {
          const previous = state;
          state = normalizeState(payload.new.data);
          announceGoals(previous,state);
          localStorage.setItem(STORAGE,JSON.stringify(state));
          render();
        }
      }).subscribe(status => {
        $("#connection-label").textContent = status === "SUBSCRIBED" ? "En vivo" : "Conectando";
      });
    $("#connection-label").textContent = "En vivo";
    if (isAdmin) showAdmin();
  } catch (error) {
    console.error("Supabase:",error);
    $("#connection-label").textContent = "Sin conexión";
  }
}
async function saveCloud() {
  if (!supabaseClient) return;
  const {error} = await supabaseClient.from("tournament_state")
    .update({data:state,updated_at:new Date().toISOString()}).eq("id",1);
  if (error) notify("No se pudo guardar: " + error.message);
}
/* Quita el fondo blanco SOLO del contorno: parte de los bordes de la imagen y borra el blanco
   conectado a ellos (relleno por inundación). El blanco dentro del escudo se conserva. */
function removeWhiteEdges(src) {
  return new Promise((resolve,reject) => {
    const img = new Image();
    if (!src.startsWith("data:")) img.crossOrigin = "anonymous";
    img.onload = () => {
      try {
        const scale = Math.min(1,400 / Math.max(img.naturalWidth || 400,img.naturalHeight || 400));
        const w = Math.max(1,Math.round((img.naturalWidth || 400) * scale)), h = Math.max(1,Math.round((img.naturalHeight || 400) * scale));
        const canvas = document.createElement("canvas");
        canvas.width = w; canvas.height = h;
        const ctx = canvas.getContext("2d");
        ctx.drawImage(img,0,0,w,h);
        const data = ctx.getImageData(0,0,w,h);
        const px = data.data;
        const whiteness = i => {
          const r = px[i], g = px[i + 1], b = px[i + 2];
          return Math.max(r,g,b) - Math.min(r,g,b) < 30 ? Math.min(r,g,b) : 0;
        };
        const isBackground = p => px[p * 4 + 3] === 0 || whiteness(p * 4) >= 225;
        const removed = new Uint8Array(w * h);
        const queue = [];
        for (let x = 0; x < w; x++) queue.push(x,(h - 1) * w + x);
        for (let y = 0; y < h; y++) queue.push(y * w,y * w + w - 1);
        while (queue.length) {
          const p = queue.pop();
          if (removed[p] || !isBackground(p)) continue;
          removed[p] = 1;
          px[p * 4 + 3] = 0;
          const x = p % w;
          if (x > 0) queue.push(p - 1);
          if (x < w - 1) queue.push(p + 1);
          if (p >= w) queue.push(p - w);
          if (p < w * (h - 1)) queue.push(p + w);
        }
        /* Suaviza el borde: los píxeles claros pegados al fondo quitado se vuelven semitransparentes. */
        for (let p = 0; p < w * h; p++) {
          if (removed[p]) continue;
          const x = p % w;
          const touches = (x > 0 && removed[p - 1]) || (x < w - 1 && removed[p + 1]) || (p >= w && removed[p - w]) || (p < w * (h - 1) && removed[p + w]);
          const white = whiteness(p * 4);
          if (touches && white > 170) px[p * 4 + 3] = Math.round(px[p * 4 + 3] * (255 - white) / 85);
        }
        if (!removed.some(Boolean)) { resolve(null); return; }
        ctx.putImageData(data,0,0);
        resolve(canvas.toDataURL("image/png"));
      } catch (error) { reject(error); }
    };
    img.onerror = reject;
    img.src = src;
  });
}
function adminViewTeams() {
  $("#admin-editor").innerHTML = '<div class="admin-title"><div><p class="eyebrow">CONFIGURACIÓN</p><h2>Equipos y escudos</h2><p>Completa los tres equipos con su nombre y escudo.</p></div></div>' +
    '<div class="admin-team-grid">' + state.teams.map(item =>
      '<article class="admin-team-card"><div class="admin-team-label">EQUIPO ' + item.id + '</div>' +
      '<label>Nombre del equipo<input type="text" maxlength="40" data-name="' + item.id + '" value="' + esc(item.name) + '" placeholder="Escribe el nombre"></label>' +
      '<label>Logo del equipo<input type="url" data-logo="' + item.id + '" value="' + (item.logo.startsWith("data:") ? "" : esc(item.logo)) + '" placeholder="Pega el enlace del logo"></label>' +
      '<label class="upload-label">O subir logo<input type="file" accept="image/png,image/jpeg,image/webp,image/svg+xml" data-file="' + item.id + '"></label>' +
      '<div class="admin-preview">' + logoHTML(item,"preview-logo") + '<span>Vista previa</span>' +
      '<button class="secondary-btn" type="button" data-clean-logo="' + item.id + '" ' + (item.logo ? "" : "disabled") + '>Quitar fondo blanco</button></div></article>'
    ).join("") + '</div><button class="primary-btn save-wide" id="save-teams" type="button">Guardar equipos</button>';
  state.teams.forEach(item => {
    const input = document.querySelector('[data-file="' + item.id + '"]');
    input.addEventListener("change",event => {
      const file = event.target.files[0];
      if (!file) return;
      if (file.size > 350 * 1024) { notify("El logo debe pesar menos de 350 KB"); event.target.value = ""; return; }
      const reader = new FileReader();
      reader.onload = async () => {
        item.logo = reader.result;
        try { item.logo = await removeWhiteEdges(reader.result) || reader.result; } catch {}
        updatePreview(item);
      };
      reader.readAsDataURL(file);
    });
  });
  document.querySelectorAll("[data-clean-logo]").forEach(button => button.addEventListener("click",async () => {
    const item = state.teams.find(entry => entry.id === button.dataset.cleanLogo);
    const typed = $('[data-logo="' + item.id + '"]').value.trim();
    const source = typed || item.logo;
    if (!source) return;
    button.disabled = true;
    button.textContent = "Procesando...";
    try {
      const clean = await removeWhiteEdges(source);
      if (clean) {
        item.logo = clean;
        $('[data-logo="' + item.id + '"]').value = "";
        notify("Fondo quitado. Pulsa «Guardar equipos»");
      } else notify("Este logo no tiene fondo blanco en los bordes");
    } catch {
      notify("No se pudo procesar ese enlace. Descarga la imagen y súbela.");
    }
    updatePreview(item);
  }));
  $("#save-teams").addEventListener("click",() => {
    state.teams.forEach(item => {
      item.name = $('[data-name="' + item.id + '"]').value.trim();
      const logo = $('[data-logo="' + item.id + '"]').value.trim();
      if (logo) item.logo = logo;
    });
    persist();
    notify("Equipos guardados");
    adminView("teams");
  });
}
function updatePreview(item) {
  const preview = document.querySelector('[data-file="' + item.id + '"]').closest(".admin-team-card").querySelector(".admin-preview");
  preview.querySelector(".preview-logo").outerHTML = logoHTML(item,"preview-logo");
  const button = preview.querySelector("[data-clean-logo]");
  button.disabled = !item.logo;
  button.textContent = "Quitar fondo blanco";
}
function adminViewScores() {
  const matches = state.matches;
  $("#admin-editor").innerHTML = '<div class="admin-title"><div><p class="eyebrow">MARCADOR</p><h2>Actualizar resultados</h2><p>Actualiza el marcador durante el partido con «Guardar marcador» y se verá en vivo. Al terminar, pulsa «Terminar partido» (puedes reabrirlo si te equivocas).</p></div></div>' +
    '<article class="delay-card"><div class="delay-info"><strong>⏱ Horario</strong><span data-delay-label>' + delayText() + '</span></div>' +
    '<button class="primary-btn delay-start" type="button" data-delay="start"></button>' +
    '<div class="delay-actions"><button class="secondary-btn" type="button" data-delay="-60">−1 min</button><button class="secondary-btn" type="button" data-delay="60">+1 min</button>' +
    '<button class="secondary-btn" type="button" data-delay="300">+5 min</button><button class="secondary-btn" type="button" data-delay="reset">A tiempo</button></div>' +
    '<p class="delay-help">Si el partido empezó tarde, pulsa el botón verde cuando suene el silbato: todo el horario se ajusta para todos.</p></article>' +
    matches.map(match => {
      const isFinal = match.id === "final";
      const qualified = qualifiedTeams();
      const homeId = isFinal ? (qualified[0]?.id || "") : match.home;
      const awayId = isFinal ? (qualified[1]?.id || "") : match.away;
      const homeLabel = homeId ? teamName(homeId) : "Por definir";
      const awayLabel = awayId ? teamName(awayId) : "Por definir";
      return '<article class="score-editor-card ' + (isFinal ? "score-final" : "") + '"><div class="score-editor-heading"><strong>' + esc(match.round) + (isFinal ? ' 🏆' : '') + ' <small data-slot="' + match.id + '">' + slotLabel(match.id) + '</small></strong><span>' + (match.played ? "Finalizado" : "Pendiente") + '</span></div>' +
        '<div class="score-editor-row"><label><span>' + esc(homeLabel) + '</span><input type="number" min="0" max="99" inputmode="numeric" data-score-home="' + match.id + '" value="' + (match.homeScore ?? "") + '" ' + (isFinal && !homeId ? "disabled" : "") + '></label>' +
        '<b>:</b><label><span>' + esc(awayLabel) + '</span><input type="number" min="0" max="99" inputmode="numeric" data-score-away="' + match.id + '" value="' + (match.awayScore ?? "") + '" ' + (isFinal && !awayId ? "disabled" : "") + '></label></div>' +
        (isFinal ? '<div class="pens-row"><span>Penales <small>(solo si empatan)</small></span><input type="number" min="0" max="99" inputmode="numeric" aria-label="Penales ' + esc(homeLabel) + '" data-pen-home value="' + (match.homePens ?? "") + '" ' + (!homeId ? "disabled" : "") + '><b>:</b><input type="number" min="0" max="99" inputmode="numeric" aria-label="Penales ' + esc(awayLabel) + '" data-pen-away value="' + (match.awayPens ?? "") + '" ' + (!homeId ? "disabled" : "") + '></div>' : '') +
        '<div class="score-actions"><button class="secondary-btn" type="button" data-save-match="' + match.id + '" ' + (isFinal && !homeId ? "disabled" : "") + '>Guardar marcador</button>' +
        '<button class="' + (match.played ? "secondary-btn" : "primary-btn") + '" type="button" data-finish-match="' + match.id + '" ' + (isFinal && !homeId ? "disabled" : "") + '>' + (match.played ? "↺ Reabrir partido" : "Terminar partido") + '</button></div></article>';
    }).join("") + '<button class="primary-btn save-wide" id="save-scores" type="button">Guardar todos los marcadores</button>' +
    '<button class="danger-btn" id="reset-scores" type="button">Reiniciar resultados (todo 0 – 0 y abierto)</button>';
  /* Cada tarjeta tiene sus botones; guardan todos los marcadores para no perder cambios de otras tarjetas. */
  document.querySelectorAll("[data-save-match]").forEach(button => button.addEventListener("click",() => saveScores("Marcador guardado")));
  document.querySelectorAll("[data-finish-match]").forEach(button => button.addEventListener("click",() => {
    const id = button.dataset.finishMatch;
    const match = state.matches.find(item => item.id === id);
    if (match.played) { saveScores("Partido reabierto",id,false); return; }
    const homeValue = $('[data-score-home="' + id + '"]').value, awayValue = $('[data-score-away="' + id + '"]').value;
    if (homeValue === "" || awayValue === "") {
      notify("Ingresa el marcador de ambos equipos");
      return;
    }
    if (id === "final" && Number(homeValue) === Number(awayValue)) {
      const penHome = $("[data-pen-home]").value, penAway = $("[data-pen-away]").value;
      if (penHome === "" || penAway === "" || Number(penHome) === Number(penAway)) {
        notify("La final está empatada: ingresa los penales con un ganador");
        $("[data-pen-home]").focus();
        return;
      }
    }
    saveScores("Partido terminado",id,true);
  }));
  $("#save-scores").addEventListener("click",() => saveScores("Resultados guardados"));
  $("#reset-scores").addEventListener("click",() => {
    if (!confirm("¿Reiniciar TODOS los partidos a 0 – 0 y abiertos, sin penales ni retraso? Los equipos se conservan. Esto no se puede deshacer.")) return;
    state.matches.forEach(match => Object.assign(match,{homeScore:match.id === "final" ? "" : 0,awayScore:match.id === "final" ? "" : 0,homePens:"",awayPens:"",played:false}));
    state.delay = 0;
    persist();
    notify("Resultados reiniciados: todo 0 – 0");
    adminView("scores");
  });
  document.querySelectorAll("[data-delay]").forEach(button => button.addEventListener("click",() => changeDelay(button.dataset.delay)));
  updateDelayControls();
}
/* El partido al que apunta «Empieza ahora»: el que corre según el horario, o el siguiente. */
function delayTarget() {
  const status = liveStatus();
  return status.match || status.next || null;
}
function updateDelayControls() {
  const label = $("[data-delay-label]");
  if (!label) return;
  label.textContent = delayText();
  const target = delayTarget();
  const start = $(".delay-start");
  start.disabled = !target;
  start.textContent = target ? "▶ Empieza ahora: " + target.round : "Torneo terminado";
  document.querySelectorAll("[data-slot]").forEach(el => { el.textContent = slotLabel(el.dataset.slot); });
}
function changeDelay(action) {
  if (action === "reset") state.delay = 0;
  else if (action === "start") {
    const target = delayTarget();
    if (!target) return;
    state.delay = delaySeconds() + Math.round((now() - slotDate(target.id,"start")) / 1000);
  } else state.delay = delaySeconds() + Number(action);
  state.delay = Math.max(-10800,Math.min(10800,state.delay));
  persist();
  updateDelayControls();
  notify(action === "start" ? "¡Partido en marcha! Horario ajustado" : "Horario: " + delayText());
}
function saveScores(message,changedId = null,finished = false) {
  state.matches.forEach(match => {
    const homeInput = $('[data-score-home="' + match.id + '"]');
    const awayInput = $('[data-score-away="' + match.id + '"]');
    if (homeInput && awayInput) {
      const played = match.id === changedId ? finished : match.played;
      match.homeScore = homeInput.value === "" ? "" : Math.max(0,Math.floor(Number(homeInput.value)) || 0);
      match.awayScore = awayInput.value === "" ? "" : Math.max(0,Math.floor(Number(awayInput.value)) || 0);
      match.played = played && homeInput.value !== "" && awayInput.value !== "";
      if (match.id === "final") {
        const tied = match.homeScore !== "" && match.homeScore === match.awayScore;
        const penHome = $("[data-pen-home]")?.value ?? "", penAway = $("[data-pen-away]")?.value ?? "";
        match.homePens = tied && penHome !== "" ? Math.max(0,Math.floor(Number(penHome)) || 0) : "";
        match.awayPens = tied && penAway !== "" ? Math.max(0,Math.floor(Number(penAway)) || 0) : "";
        if (match.played && tied && !winnerId(match)) match.played = false;
      }
    }
  });
  const qualified = qualifiedTeams();
  const final = finalMatch();
  if (qualified.length === 2) { final.home = qualified[0].id; final.away = qualified[1].id; }
  else { final.home = null; final.away = null; final.played = false; final.homeScore = ""; final.awayScore = ""; final.homePens = ""; final.awayPens = ""; }
  persist();
  notify(message);
  adminView("scores");
}
function adminViewStandings() {
  $("#admin-editor").innerHTML = '<div class="admin-title"><div><p class="eyebrow">POSICIONES</p><h2>Tabla de clasificación</h2><p>Se actualiza al guardar cada marcador. Los 2 primeros pasan a la final.</p></div></div>' +
    '<div class="table-wrap">' + standingsHTML() + '</div>';
}
function adminView(type) {
  document.querySelectorAll(".admin-tab").forEach(tab => tab.classList.toggle("active",tab.dataset.admin === type));
  if (type === "scores") adminViewScores();
  else if (type === "standings") adminViewStandings();
  else adminViewTeams();
}
$("#login-form").addEventListener("submit",async event => {
  event.preventDefault();
  const button = $("#login-submit");
  button.disabled = true;
  button.textContent = "Verificando...";
  $("#login-error").textContent = "";
  if (!supabaseClient) {
    $("#login-error").textContent = "No hay conexión con Supabase.";
    button.disabled = false;
    button.textContent = "Ingresar";
    return;
  }
  try {
    const email = (CONFIG.adminEmail || "").trim().toLowerCase();
    const {data,error} = await supabaseClient.auth.signInWithPassword({email,password:$("#password").value});
    if (error) throw error;
    if ((data.user?.email || "").toLowerCase() !== email) throw new Error("Esta cuenta no tiene permisos de organización.");
    isAdmin = true;
    showAdmin();
    notify("Sesión iniciada");
  } catch (error) {
    $("#login-error").textContent = /invalid login credentials/i.test(error.message) ? "Contraseña incorrecta." : error.message;
  } finally {
    button.disabled = false;
    button.textContent = "Ingresar";
  }
});
function applyTheme(theme) {
  document.documentElement.dataset.theme = theme;
  document.querySelectorAll("[data-theme-toggle]").forEach(button => {
    button.textContent = theme === "dark" ? "☀️" : "🌙";
    button.title = theme === "dark" ? "Tema claro" : "Tema oscuro";
  });
  document.querySelector('meta[name="theme-color"]').content = theme === "dark" ? "#0a1410" : "#ffffff";
}
document.addEventListener("click",event => {
  if (!event.target.closest("[data-theme-toggle]")) return;
  const theme = document.documentElement.dataset.theme === "dark" ? "light" : "dark";
  localStorage.setItem("pichanga-theme",theme);
  applyTheme(theme);
});
applyTheme(document.documentElement.dataset.theme || "light");
render();
setInterval(tickLive,1000);
initCloud();
