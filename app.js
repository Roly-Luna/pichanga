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
function matchHTML(match) {
  const home = team(match.home);
  const away = team(match.away);
  const isFinal = match.id === "final";
  const score = match.played
    ? '<strong class="match-score">' + Number(match.homeScore) + '<span>–</span>' + Number(match.awayScore) + '</strong>'
    : '<strong class="match-score pending">VS</strong>';
  return '<article class="match-card ' + (isFinal ? "final-match" : "") + '">' +
    '<div class="match-top"><span>' + esc(match.round) + '</span><span class="match-state ' + (match.played ? "played" : "") + '">' + (match.played ? "FINALIZADO" : "PENDIENTE") + '</span></div>' +
    '<div class="match-versus"><div class="match-side">' + logoHTML(home) + '<b>' + esc(teamName(match.home)) + '</b></div>' +
    (isFinal ? '<span class="cup-center" aria-label="Copa">🏆</span>' : '<span class="versus">VS</span>') +
    '<div class="match-side">' + logoHTML(away) + '<b>' + esc(teamName(match.away)) + '</b></div></div>' +
    score + '<div class="match-duration">14 min de juego <span>+</span> 3 min de rehidratación <b>· 17 min</b></div></article>';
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
    '<p class="final-duration">14 min de juego + 3 min de rehidratación</p>';
}
function render() {
  renderTeams();
  renderMatches();
  renderStandings();
  renderFinal();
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
  $("#admin-editor").innerHTML = '<div class="admin-title"><div><p class="eyebrow">CONFIGURACIÓN</p><h2>Equipos y escudos</h2><p>Completa los cuatro equipos. No se registran jugadores.</p></div></div>' +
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
  $("#admin-editor").innerHTML = '<div class="admin-title"><div><p class="eyebrow">MARCADOR</p><h2>Actualizar resultados</h2><p>Ingresa el marcador y marca cada partido como finalizado.</p></div></div>' +
    matches.map(match => {
      const isFinal = match.id === "final";
      const qualified = qualifiedTeams();
      const homeId = isFinal ? (qualified[0]?.id || "") : match.home;
      const awayId = isFinal ? (qualified[1]?.id || "") : match.away;
      const homeLabel = homeId ? teamName(homeId) : "Por definir";
      const awayLabel = awayId ? teamName(awayId) : "Por definir";
      return '<article class="score-editor-card ' + (isFinal ? "score-final" : "") + '"><div class="score-editor-heading"><strong>' + esc(match.round) + (isFinal ? ' 🏆' : '') + '</strong><span>' + (match.played ? "Finalizado" : "Pendiente") + '</span></div>' +
        '<div class="score-editor-row"><label><span>' + esc(homeLabel) + '</span><input type="number" min="0" max="99" inputmode="numeric" data-score-home="' + match.id + '" value="' + (match.homeScore ?? "") + '" ' + (isFinal && !homeId ? "disabled" : "") + '></label>' +
        '<b>:</b><label><span>' + esc(awayLabel) + '</span><input type="number" min="0" max="99" inputmode="numeric" data-score-away="' + match.id + '" value="' + (match.awayScore ?? "") + '" ' + (isFinal && !awayId ? "disabled" : "") + '></label></div>' +
        '<label class="finished-toggle"><input type="checkbox" data-played="' + match.id + '" ' + (match.played ? "checked" : "") + ' ' + (isFinal && !homeId ? "disabled" : "") + '> Resultado finalizado</label></article>';
    }).join("") + '<button class="primary-btn save-wide" id="save-scores" type="button">Guardar resultados</button>';
  $("#save-scores").addEventListener("click",() => {
    state.matches.forEach(match => {
      const homeInput = $('[data-score-home="' + match.id + '"]');
      const awayInput = $('[data-score-away="' + match.id + '"]');
      const playedInput = $('[data-played="' + match.id + '"]');
      if (homeInput && awayInput && playedInput) {
        match.homeScore = homeInput.value === "" ? "" : Math.max(0,Number(homeInput.value) || 0);
        match.awayScore = awayInput.value === "" ? "" : Math.max(0,Number(awayInput.value) || 0);
        match.played = playedInput.checked && homeInput.value !== "" && awayInput.value !== "";
      }
    });
    const qualified = qualifiedTeams();
    const final = finalMatch();
    if (qualified.length === 2) { final.home = qualified[0].id; final.away = qualified[1].id; }
    else { final.home = null; final.away = null; final.played = false; final.homeScore = ""; final.awayScore = ""; }
    persist();
    notify("Resultados guardados");
    adminView("scores");
  });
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
render();
initCloud();
