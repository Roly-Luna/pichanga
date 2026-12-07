/* PICHANGA - torneo de futbol 7 */
const CONFIG = window.PICHANGA_CONFIG || {};
const STORAGE = "pichanga-tournament-v2";
const $ = selector => document.querySelector(selector);
const esc = value => String(value ?? "").replace(/[&<>"']/g, char => ({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[char]));
const initials = value => (value || "?").trim().split(/\s+/).slice(0,2).map(part => part[0]).join("").toUpperCase();
const fixtures = [
  ["m1","Partido 1","A","B"],
  ["m2","Partido 2","C","D"],
  ["m3","Partido 3","A","C"],
  ["m4","Partido 4","B","D"],
  ["m5","Partido 5","A","D"],
  ["m6","Partido 6","B","C"],
  ["final","Gran final",null,null]
];
/* Horario: 12 de diciembre de 2026, Cancha La 10. Partidos de 14 min + 2 min de descanso;
   tras el partido 6, 5 min de descanso y gran final de 15 min. Hora local del dispositivo. */
const EVENT = {year:2026,month:11,day:12,venue:"Cancha La 10",map:"https://maps.app.goo.gl/aZEw1sh8FGUuk4PF9"};
let KICKOFF = 19 * 60, GAME = 14, REST = 2, FINAL_REST = 5, FINAL_GAME = 15;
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
const slotDate = (id,edge) => new Date(EVENT.year,EVENT.month,EVENT.day,0,SLOTS[id][edge]);
const clock = minutes => {
  const h = Math.floor(minutes / 60), m = minutes % 60;
  return (h % 12 || 12) + ":" + String(m).padStart(2,"0") + (h < 12 ? " AM" : " PM");
};
const slotLabel = id => clock(SLOTS[id].start) + " – " + clock(SLOTS[id].end);
const pad = value => String(value).padStart(2,"0");
function countdown(ms) {
  const total = Math.max(0,Math.ceil(ms / 1000));
  const d = Math.floor(total / 86400), h = Math.floor(total % 86400 / 3600), m = Math.floor(total % 3600 / 60), s = total % 60;
  if (d) return d + (d === 1 ? " día " : " días ") + pad(h) + ":" + pad(m) + ":" + pad(s);
  return (h ? pad(h) + ":" : "") + pad(m) + ":" + pad(s);
}
const seed = () => ({
  version: 2,
  teams: ["A","B","C","D"].map(id => ({id,name:"",logo:""})),
  matches: fixtures.map(([id,round,home,away]) => ({id,round,home,away,homeScore:"",awayScore:"",played:false}))
});
function normalizeState(value) {
  if (!value || value.version !== 2) return seed();
  const base = seed();
  base.teams = base.teams.map(team => {
    const saved = value.teams?.find(item => item.id === team.id) || {};
    return {id:team.id,name:String(saved.name || ""),logo:typeof saved.logo === "string" ? saved.logo : ""};
  });
  base.matches = base.matches.map(match => {
    const saved = value.matches?.find(item => item.id === match.id) || {};
    return {...match,homeScore:saved.homeScore ?? "",awayScore:saved.awayScore ?? "",played:Boolean(saved.played)};
  });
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
    .sort((a,b) => b.pts-a.pts || b.dg-a.dg || b.gf-a.gf || a.id.localeCompare(b.id));
}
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
    '<div class="match-top"><span>' + esc(match.round) + '</span><span class="match-state ' + (match.played ? "played" : live ? "live" : "") + '">' + (match.played ? "FINALIZADO" : live ? "● EN VIVO" : "PENDIENTE") + '</span></div>' +
    '<div class="match-time">' + slotLabel(match.id) + '</div>' +
    '<div class="match-versus"><div class="match-side">' + logoHTML(home) + '<b>' + esc(teamName(match.home)) + '</b></div>' +
    (isFinal ? '<span class="cup-center" aria-label="Copa">🏆</span>' : '<span class="versus">VS</span>') +
    '<div class="match-side">' + logoHTML(away) + '<b>' + esc(teamName(match.away)) + '</b></div></div>' +
    score + '<div class="match-duration">14 min de juego <span>·</span> <b>' + rest + '</b></div></article>';
}
function renderMatches() {
  $("#match-list").innerHTML = groupMatches().map(matchHTML).join("");
}
function renderStandings() {
  const rows = standings();
  $("#standings-table").innerHTML = '<table><thead><tr><th>#</th><th>Equipo</th><th>PJ</th><th>PG</th><th>PE</th><th>PP</th><th>DG</th><th>PTS</th></tr></thead><tbody>' +
    rows.map((row,index) => '<tr class="' + (index < 2 ? "qualified" : "") + '"><td>' + (index+1) + '</td><td><span class="table-team">' + logoHTML(row,"table-logo") + '<b>' + esc(row.name) + '</b></span></td><td>' + row.pj + '</td><td>' + row.pg + '</td><td>' + row.pe + '</td><td>' + row.pp + '</td><td>' + row.dg + '</td><td><strong>' + row.pts + '</strong></td></tr>').join("") +
    '</tbody></table>';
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
  }
  const home = match.home ? team(match.home) : {id:"?",name:"Por definir",logo:""};
  const away = match.away ? team(match.away) : {id:"?",name:"Por definir",logo:""};
  $("#final-card").innerHTML = '<p class="final-kicker">🏆 POR LA COPA</p><div class="final-versus">' +
    '<div class="final-team">' + logoHTML(home,"final-logo") + '<strong>' + esc(home.name.trim() || "Por definir") + '</strong></div>' +
    '<div class="final-middle"><span>🏆</span><b>VS</b></div>' +
    '<div class="final-team">' + logoHTML(away,"final-logo") + '<strong>' + esc(away.name.trim() || "Por definir") + '</strong></div>' +
    '</div><div class="final-status">' + (qualified.length === 2 ? (match.played ? "FINALIZADO" : "FINALISTAS CLASIFICADOS") : "SE DEFINIRÁ AL COMPLETAR LOS 6 PARTIDOS") + '</div>' +
    (match.played ? '<div class="final-result">Resultado: ' + match.homeScore + ' – ' + match.awayScore + '</div>' : '') +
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
function boardHTML(match,center) {
  return '<div class="live-board"><div class="live-side">' + sideLogo(match.home) + '<b>' + esc(sideName(match.home)) + '</b></div>' +
    '<div class="live-center">' + center + '</div>' +
    '<div class="live-side">' + sideLogo(match.away) + '<b>' + esc(sideName(match.away)) + '</b></div></div>';
}
function upNextHTML(match,label) {
  if (!match) return "";
  return '<div class="live-next"><span>' + label + '</span><b>' + clock(SLOTS[match.id].start) + '</b> ' + esc(match.round) + ' · ' +
    esc(sideName(match.home)) + ' vs ' + esc(sideName(match.away)) + '</div>';
}
function timelineHTML(status) {
  return '<ol class="live-timeline">' + state.matches.map(match => {
    const isLive = status.match === match;
    const isNext = status.next === match && !isLive;
    const done = match.played || (!isLive && now() >= slotDate(match.id,"end"));
    return '<li class="' + (isLive ? "now" : isNext ? "next" : done ? "done" : "") + '"><b>' + clock(SLOTS[match.id].start).replace(" PM","") + '</b><span>' +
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
      boardHTML(match,'<strong class="live-score">' + score + '</strong><span class="live-minute" id="live-minute">' + minute + "'</span>") +
      '<div class="live-progress"><i id="live-bar" style="width:' + ((t - start) / (end - start) * 100).toFixed(1) + '%"><span class="live-ball" aria-hidden="true">⚽</span></i></div>' +
      '<p class="live-remaining">Quedan <b id="live-clock">' + countdown(end - t) + '</b></p>' +
      upNextHTML(status.next,status.next?.id === "final" ? "Gran final" : "Siguiente");
  } else if (status.phase === "before" || status.phase === "break") {
    const match = status.next;
    const isBefore = status.phase === "before";
    html = '<div class="live-head"><span class="live-badge ' + (isBefore ? "soon" : "rest") + '">' + (isBefore ? "PRÓXIMAMENTE" : "DESCANSO") + '</span><span>' +
      esc(match.round) + ' · ' + slotLabel(match.id) + '</span></div>' +
      boardHTML(match,'<span class="live-label">' + (isBefore ? "Arranca en" : "Empieza en") + '</span><strong class="live-countdown" id="live-clock">' + countdown(slotDate(match.id,"start") - t) + '</strong>') +
      '<p class="live-remaining">' + (isBefore ? "Sábado 12 de diciembre · 7:00 PM · " + EVENT.venue : (match.id === "final" ? "Prepárense: se viene la gran final 🏆" : "Hidratación · el siguiente equipo a la cancha")) + '</p>';
  } else {
    const final = finalMatch();
    const champion = final.played && final.homeScore !== final.awayScore
      ? sideName(Number(final.homeScore) > Number(final.awayScore) ? final.home : final.away) : "";
    html = '<div class="live-head"><span class="live-badge done">FINALIZADO</span><span>Gracias por jugar</span></div>' +
      '<div class="live-done">' + (champion ? '🏆<strong>' + esc(champion) + '</strong><span>Campeón de PICHANGA</span>' : '🏁<strong>Torneo terminado</strong><span>Revisa resultados y tabla</span>') + '</div>';
  }
  $("#live-panel").innerHTML = html + timelineHTML(status);
}
function tickLive() {
  const status = liveStatus();
  if (status.phase + (status.match?.id || "") + (status.next?.id || "") !== liveKey) { render(); return; }
  const t = now();
  const clockEl = $("#live-clock");
  if (status.phase === "live") {
    const start = slotDate(status.match.id,"start"), end = slotDate(status.match.id,"end");
    if (clockEl) clockEl.textContent = countdown(end - t);
    const bar = $("#live-bar");
    if (bar) bar.style.width = ((t - start) / (end - start) * 100).toFixed(1) + "%";
    const minuteEl = $("#live-minute");
    if (minuteEl) minuteEl.textContent = Math.min(SLOTS[status.match.id].end - SLOTS[status.match.id].start,Math.floor((t - start) / 60000) + 1) + "'";
  } else if (status.next && clockEl) {
    clockEl.textContent = countdown(slotDate(status.next.id,"start") - t);
  }
}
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
  adminView("teams");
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
  document.querySelectorAll(".admin-tab").forEach(tab => tab.classList.toggle("active",tab === button));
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
          state = normalizeState(payload.new.data);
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
function adminViewTeams() {
  $("#admin-editor").innerHTML = '<div class="admin-title"><div><p class="eyebrow">CONFIGURACIÓN</p><h2>Equipos y escudos</h2><p>Completa los cuatro equipos con su nombre y escudo.</p></div></div>' +
    '<div class="admin-team-grid">' + state.teams.map(item =>
      '<article class="admin-team-card"><div class="admin-team-label">EQUIPO ' + item.id + '</div>' +
      '<label>Nombre del equipo<input type="text" maxlength="40" data-name="' + item.id + '" value="' + esc(item.name) + '" placeholder="Escribe el nombre"></label>' +
      '<label>Logo del equipo<input type="url" data-logo="' + item.id + '" value="' + (item.logo.startsWith("data:") ? "" : esc(item.logo)) + '" placeholder="Pega el enlace del logo"></label>' +
      '<label class="upload-label">O subir logo<input type="file" accept="image/png,image/jpeg,image/webp,image/svg+xml" data-file="' + item.id + '"></label>' +
      '<div class="admin-preview">' + logoHTML(item,"preview-logo") + '<span>Vista previa</span></div></article>'
    ).join("") + '</div><button class="primary-btn save-wide" id="save-teams" type="button">Guardar equipos</button>';
  state.teams.forEach(item => {
    const input = document.querySelector('[data-file="' + item.id + '"]');
    input.addEventListener("change",event => {
      const file = event.target.files[0];
      if (!file) return;
      if (file.size > 350 * 1024) { notify("El logo debe pesar menos de 350 KB"); event.target.value = ""; return; }
      const reader = new FileReader();
      reader.onload = () => {
        item.logo = reader.result;
        const preview = event.target.closest(".admin-team-card").querySelector(".admin-preview");
        preview.innerHTML = logoHTML(item,"preview-logo") + "<span>Vista previa</span>";
      };
      reader.readAsDataURL(file);
    });
  });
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
function adminViewScores() {
  const matches = state.matches;
  $("#admin-editor").innerHTML = '<div class="admin-title"><div><p class="eyebrow">MARCADOR</p><h2>Actualizar resultados</h2><p>Actualiza el marcador durante el partido con «Guardar marcador» y se verá en vivo. Al terminar, pulsa «Terminar partido» (puedes reabrirlo si te equivocas).</p></div></div>' +
    matches.map(match => {
      const isFinal = match.id === "final";
      const qualified = qualifiedTeams();
      const homeId = isFinal ? (qualified[0]?.id || "") : match.home;
      const awayId = isFinal ? (qualified[1]?.id || "") : match.away;
      const homeLabel = homeId ? teamName(homeId) : "Por definir";
      const awayLabel = awayId ? teamName(awayId) : "Por definir";
      return '<article class="score-editor-card ' + (isFinal ? "score-final" : "") + '"><div class="score-editor-heading"><strong>' + esc(match.round) + (isFinal ? ' 🏆' : '') + ' <small>' + slotLabel(match.id) + '</small></strong><span>' + (match.played ? "Finalizado" : "Pendiente") + '</span></div>' +
        '<div class="score-editor-row"><label><span>' + esc(homeLabel) + '</span><input type="number" min="0" max="99" inputmode="numeric" data-score-home="' + match.id + '" value="' + (match.homeScore ?? "") + '" ' + (isFinal && !homeId ? "disabled" : "") + '></label>' +
        '<b>:</b><label><span>' + esc(awayLabel) + '</span><input type="number" min="0" max="99" inputmode="numeric" data-score-away="' + match.id + '" value="' + (match.awayScore ?? "") + '" ' + (isFinal && !awayId ? "disabled" : "") + '></label></div>' +
        '<div class="score-actions"><button class="secondary-btn" type="button" data-save-match="' + match.id + '" ' + (isFinal && !homeId ? "disabled" : "") + '>Guardar marcador</button>' +
        '<button class="' + (match.played ? "secondary-btn" : "primary-btn") + '" type="button" data-finish-match="' + match.id + '" ' + (isFinal && !homeId ? "disabled" : "") + '>' + (match.played ? "↺ Reabrir partido" : "Terminar partido") + '</button></div></article>';
    }).join("") + '<button class="primary-btn save-wide" id="save-scores" type="button">Guardar todos los marcadores</button>';
  /* Cada tarjeta tiene sus botones; guardan todos los marcadores para no perder cambios de otras tarjetas. */
  document.querySelectorAll("[data-save-match]").forEach(button => button.addEventListener("click",() => saveScores("Marcador guardado")));
  document.querySelectorAll("[data-finish-match]").forEach(button => button.addEventListener("click",() => {
    const id = button.dataset.finishMatch;
    const match = state.matches.find(item => item.id === id);
    if (match.played) { saveScores("Partido reabierto",id,false); return; }
    if ($('[data-score-home="' + id + '"]').value === "" || $('[data-score-away="' + id + '"]').value === "") {
      notify("Ingresa el marcador de ambos equipos");
      return;
    }
    saveScores("Partido terminado",id,true);
  }));
  $("#save-scores").addEventListener("click",() => saveScores("Resultados guardados"));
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
    }
  });
  const qualified = qualifiedTeams();
  const final = finalMatch();
  if (qualified.length === 2) { final.home = qualified[0].id; final.away = qualified[1].id; }
  else { final.home = null; final.away = null; final.played = false; final.homeScore = ""; final.awayScore = ""; }
  persist();
  notify(message);
  adminView("scores");
}
function adminView(type) {
  if (type === "scores") adminViewScores();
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
