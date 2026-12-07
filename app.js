/* PICHANGA - aplicación del torneo */
const CONFIG=window.PICHANGA_CONFIG||{};
window.addEventListener('error',event=>{const detail=(event.message||'Error desconocido')+' (línea '+(event.lineno||'?')+')';const label=document.getElementById('connection-label');if(label)label.textContent='Error JS: '+detail;const toast=document.getElementById('toast');if(toast){toast.textContent=detail;toast.classList.add('show')}console.error('PICHANGA runtime error:',event.error||event.message,'at',event.filename,event.lineno,event.colno)});
window.addEventListener('unhandledrejection',event=>{const label=document.getElementById('connection-label');if(label)label.textContent='Error de conexión';console.error(event.reason)});
const hasCloud=Boolean(CONFIG.supabaseUrl&&CONFIG.supabaseAnonKey&&!CONFIG.supabaseUrl.includes('TU_'));
const STORAGE='pichanga-tournament-v1';
const $=s=>document.querySelector(s);
const initials=n=>(n||'?').trim().split(/\s+/).slice(0,2).map(x=>x[0]).join('').toUpperCase();
const seed=()=>({teams:[],matches:[]});
function normalizeState(value){
 const sourceTeams=Array.isArray(value?.teams)?value.teams:[];
 const teams=sourceTeams.filter(item=>{
  const name=String(item?.name||'').trim();
  const placeholder=/^equipo\\s+[abc123]$/i.test(name);
  return !(placeholder&&!(item?.players||[]).length&&!item?.logo);
 }).map((item,index)=>({
  id:String(item?.id??'team-'+(index+1)),
  name:String(item?.name??''),
  logo:typeof item?.logo==='string'?item.logo:'',
  players:Array.isArray(item?.players)?item.players.map(player=>String(player)):[]
 }));
 const validIds=new Set(teams.map(item=>item.id));
 const sourceMatches=Array.isArray(value?.matches)?value.matches:[];
 const matches=teams.length>=2?sourceMatches.filter(item=>validIds.has(String(item?.home))&&validIds.has(String(item?.away))).map((item,index)=>({
  ...item,
  id:String(item?.id??'match-'+(index+1)),
  round:String(item?.round??'Partido '+(index+1)),
  home:String(item.home),
  away:String(item.away),
  played:Boolean(item?.played),
  homeScore:Number.isFinite(Number(item?.homeScore))?Math.max(0,Number(item.homeScore)):0,
  awayScore:Number.isFinite(Number(item?.awayScore))?Math.max(0,Number(item.awayScore)):0,
  events:Array.isArray(item?.events)?item.events.filter(event=>event&&typeof event==='object'):[]
 })):[];
 return {teams,matches};
}
let state=load(),supabaseClient=null,channel=null,isAdmin=false,session=null;
function load(){try{return normalizeState(JSON.parse(localStorage.getItem(STORAGE)))}catch(error){console.warn('Estado local inválido, se inicia un torneo limpio:',error);return seed()}}
function persist(){state=normalizeState(state);localStorage.setItem(STORAGE,JSON.stringify(state));render();if(supabaseClient&&isAdmin)saveCloud()}
function notify(msg){const t=$('#toast');t.textContent=msg;t.classList.add('show');setTimeout(()=>t.classList.remove('show'),2600)}
function team(id){return state.teams.find(t=>t.id===id)||{name:'Por definir',logo:''}}
function crest(t,cls='crest'){return t.logo?'<span class="'+cls+'"><img alt="Escudo '+esc(t.name)+'" src="'+t.logo+'"></span>':'<span class="'+cls+'">'+esc(initials(t.name))+'</span>'}
function esc(s){return String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]))}
function standings(){const rows=state.teams.map(t=>({id:t.id,name:t.name,logo:t.logo,PJ:0,PG:0,PE:0,PP:0,GF:0,GC:0,PTS:0}));state.matches.filter(m=>m.played&&m.id!=='final').forEach(m=>{const h=rows.find(x=>x.id===m.home),a=rows.find(x=>x.id===m.away);if(!h||!a)return;h.PJ++;a.PJ++;h.GF+=+m.homeScore;h.GC+=+m.awayScore;a.GF+=+m.awayScore;a.GC+=+m.homeScore;if(+m.homeScore>+m.awayScore){h.PG++;a.PP++;h.PTS+=3}else if(+m.homeScore<+m.awayScore){a.PG++;h.PP++;a.PTS+=3}else{h.PE++;a.PE++;h.PTS++;a.PTS++}});return rows.map(r=>({...r,DG:r.GF-r.GC})).sort((a,b)=>b.PTS-a.PTS||b.DG-a.DG||b.GF-a.GF)}
function scorers(){const list=[];state.matches.filter(m=>m.played).forEach(m=>(m.events||[]).forEach(e=>{if(e.player&&e.teamId)list.push({player:e.player,team:team(e.teamId).name,teamId:e.teamId})}));const map={};list.forEach(x=>{const k=x.teamId+'|'+x.player;map[k]=map[k]||{...x,goals:0};map[k].goals++});return Object.values(map).sort((a,b)=>b.goals-a.goals||a.player.localeCompare(b.player))}
const MAP_URL='https://maps.app.goo.gl/4njX5PUoU2cSb4GV7';
function calendarUrl(m){if(!m.date)return '';const d=m.date.replaceAll('-','');const details='Partido del torneo PICHANGA. Horario: 7:00 p. m. a 9:00 p. m.\\nLugar: La 10\\nUbicación: '+MAP_URL;return 'https://calendar.google.com/calendar/render?action=TEMPLATE&text='+encodeURIComponent('PICHANGA - '+m.round)+'&dates='+d+'T190000/'+d+'T210000&ctz=America%2FLima&details='+encodeURIComponent(details)+'&location='+encodeURIComponent('La 10 - '+MAP_URL);}
function calendarActions(m){if(!m.date)return '<span class="schedule-pending">Fecha por confirmar para activar el recordatorio</span>';return '<div class="calendar-actions"><a class="calendar-link" href="'+calendarUrl(m)+'" target="_blank" rel="noopener">Añadir a Google Calendar</a><button class="calendar-link calendar-download" type="button" data-ics="'+m.id+'">Descargar .ics con alarma</button></div>';}
function matchCard(m){const h=team(m.home),a=team(m.away);const dateLabel=m.date?new Date(m.date+'T12:00:00').toLocaleDateString('es-PE',{day:'numeric',month:'short',year:'numeric'}):'Fecha por confirmar';return '<article class="match-card"><div class="match-top"><span>'+esc(m.round)+'</span><span class="status '+(m.played?'done':'')+'">'+(m.played?'FINALIZADO':'PROGRAMADO')+'</span></div><div class="match-teams"><div class="match-team">'+crest(h)+'<span>'+esc(h.name)+'</span></div><div class="score">'+(m.played?m.homeScore+' <small>–</small> '+m.awayScore:'VS')+'</div><div class="match-team">'+crest(a)+'<span>'+esc(a.name)+'</span></div></div><div class="match-date">'+dateLabel+' · 7:00 p. m. – 9:00 p. m.</div><div class="match-location"><a href="'+MAP_URL+'" target="_blank" rel="noopener">La 10 · Ver ubicación</a></div>'+calendarActions(m)+'</article>';}
function tableHTML(rows){if(!rows.length)return '<div class="empty">Todavía no hay equipos registrados.</div>';return '<div class="table-wrap"><table><thead><tr><th>Pos.</th><th>Equipo</th><th>PJ</th><th>PG</th><th>PE</th><th>PP</th><th>GF</th><th>GC</th><th>DG</th><th>PTS</th></tr></thead><tbody>'+rows.map((r,i)=>'<tr class="'+(i<2?'qualified':'')+'"><td><span class="rank">'+(i+1)+'</span></td><td><span class="team-name"><span class="mini-crest">'+esc(initials(r.name))+'</span>'+esc(r.name)+'</span></td>'+['PJ','PG','PE','PP','GF','GC','DG','PTS'].map(k=>'<td><b>'+(r[k]??0)+'</b></td>').join('')+'</tr>').join('')+'</tbody></table></div>'}
function scorerHTML(rows,limit){if(!rows.length)return '<div class="empty">Todavía no hay goles registrados.</div>';return rows.slice(0,limit||99).map((r,i)=>'<div class="scorer-row"><span class="scorer-avatar">'+(i+1)+'</span><span class="scorer-info"><strong>'+esc(r.player)+'</strong><small>'+esc(r.team)+'</small></span><b class="goals">'+r.goals+' ⚽</b></div>').join('')}
function render(){const played=state.matches.filter(m=>m.played).length;const meta=document.querySelector('.hero-meta');if(meta)meta.innerHTML='<span>⚽ '+state.teams.length+' equipos</span><span>🏆 Todos contra todos + final</span>';$('#connection-label').textContent=hasCloud?(supabaseClient?'En vivo':'Conectando'):'Vista local';$('#match-progress').textContent=played+' de 7 partidos jugados';$('#featured-matches').innerHTML=state.matches.length?state.matches.slice(0,3).map(matchCard).join(''):'<div class="empty">Los partidos aparecerán cuando el organizador registre los equipos.</div>';$('#all-matches').innerHTML=state.matches.length?state.matches.map(matchCard).join(''):'<div class="empty">Calendario pendiente de registro de equipos.</div>';const rows=standings();$('#mini-standings').innerHTML=tableHTML(rows);$('#standings-table').innerHTML=tableHTML(rows);$('#mini-scorers').innerHTML=scorerHTML(scorers(),4);$('#scorers-table').innerHTML=scorerHTML(scorers());$('#team-list').innerHTML=state.teams.length?state.teams.map(t=>'<article class="team-card"><div class="team-head">'+crest(t,'team-logo')+'<div><h3>'+esc(t.name)+'</h3><small>'+(t.players||[]).length+' jugadores</small></div></div><ul class="player-list">'+(t.players||[]).map((p,i)=>'<li><span>'+esc(p)+'</span><small>#'+(i+1)+'</small></li>').join('')+'</ul>'+((t.players||[]).length?'':'<p class="muted">Plantilla pendiente de registrar.</p>')+'</article>').join(''):'<div class="empty">Los equipos y sus plantillas se publicarán cuando el organizador los registre.</div>';$('#updated-at').textContent='Actualizado '+new Date().toLocaleTimeString('es-PE',{hour:'2-digit',minute:'2-digit'})}
function switchTab(name){document.querySelectorAll('.tab').forEach(b=>b.classList.toggle('active',b.dataset.tab===name));document.querySelectorAll('.view').forEach(v=>v.classList.toggle('hidden',v.id!=='view-'+name))}
window.switchTab=switchTab;
document.addEventListener('click',e=>{const tab=e.target.closest('[data-tab]');if(tab)switchTab(tab.dataset.tab);const go=e.target.closest('[data-go]');if(go)switchTab(go.dataset.go)});
function openAdmin(){
 if(isAdmin){showAdminDashboard();return}
 $('#admin-modal').classList.remove('hidden');
 $('#login-panel').classList.remove('hidden');
 $('#login-error').textContent='';
 $('#password').value='';
}
window.openPichangaAdmin=openAdmin;
const adminOpenButton=document.getElementById('admin-open');
if(adminOpenButton)adminOpenButton.addEventListener('click',openAdmin);
$('#admin-close').addEventListener('click',()=>$('#admin-modal').classList.add('hidden'));
$('#admin-modal').addEventListener('click',e=>{if(e.target.id==='admin-modal')$('#admin-modal').classList.add('hidden')});
async function initCloud(){if(!hasCloud){$('#connection-label').textContent='Vista local';return}try{supabaseClient=window.supabase.createClient(CONFIG.supabaseUrl,CONFIG.supabaseAnonKey);const {data:authData}=await supabaseClient.auth.getSession();const currentUser=authData?.session?.user;if(currentUser&&(currentUser.email||'').toLowerCase()===(CONFIG.adminEmail||'').toLowerCase()){session=authData.session;isAdmin=true;}const {data,error}=await supabaseClient.from('tournament_state').select('data').eq('id',1).single();if(error)throw error;if(data?.data){state=normalizeState(data.data);localStorage.setItem(STORAGE,JSON.stringify(state));render()}channel=supabaseClient.channel('pichanga-live').on('postgres_changes',{event:'UPDATE',schema:'public',table:'tournament_state',filter:'id=eq.1'},payload=>{if(!isAdmin){state=payload.new.data;localStorage.setItem(STORAGE,JSON.stringify(state));render()}}).subscribe(s=>{$('#connection-label').textContent=s==='SUBSCRIBED'?'En vivo':'Conectando'});$('#connection-label').textContent='En vivo';if(isAdmin)showAdminDashboard()}catch(err){console.error(err);$('#connection-label').textContent='Sin conexión en vivo';notify('No se pudo conectar con la base de datos')}}
async function saveCloud(){if(!supabaseClient)return;const {error}=await supabaseClient.from('tournament_state').update({data:state,updated_at:new Date().toISOString()}).eq('id',1);if(error)notify('No se pudo guardar en la nube: '+error.message)}
function showAdminDashboard(){
 $('#admin-modal').classList.add('hidden');
 $('#public-header').classList.add('hidden');
 $('#public-site').classList.add('hidden');
 $('#admin-dashboard').classList.remove('hidden');
 adminView('teams');
}
function showPublicTournament(){
 $('#admin-dashboard').classList.add('hidden');
 $('#public-header').classList.remove('hidden');
 $('#public-site').classList.remove('hidden');
}
$('#login-form').addEventListener('submit',async e=>{
 e.preventDefault();
 const email=(CONFIG.adminEmail||'pichanga.admin@pichanga.local').trim().toLowerCase(),password=$('#password').value;
 const submit=$('#login-submit');submit.disabled=true;submit.textContent='Verificando...';
 $('#login-error').textContent='';
 if(!supabaseClient){$('#login-error').textContent='No hay conexión con Supabase. Revisa config.js y vuelve a cargar.';submit.disabled=false;submit.textContent='Ingresar al panel';return}
 try{
  const {data,error}=await supabaseClient.auth.signInWithPassword({email,password});
  if(error){
   const message=error.message||'Error de autenticación';
   $('#login-error').textContent=/invalid login credentials/i.test(message)?'Usuario interno o contraseña incorrectos. Verifica que hayas creado pichanga.admin@pichanga.local en Supabase → Authentication → Users y que tenga la contraseña correcta.':message;
   return;
  }
  if((data.user?.email||'').toLowerCase()!==email){
   await supabaseClient.auth.signOut();
   $('#login-error').textContent='Esta cuenta no tiene permisos de organización.';
   return;
  }
  session=data.session;isAdmin=true;showAdminDashboard();notify('Sesión iniciada');
 }catch(err){
  $('#login-error').textContent='No se pudo conectar con Supabase: '+(err.message||'inténtalo nuevamente');
 }finally{
  submit.disabled=false;submit.textContent='Ingresar al panel';
 }
});
$('#logout').addEventListener('click',async()=>{
 if(supabaseClient)await supabaseClient.auth.signOut();
 isAdmin=false;session=null;$('#admin-editor').innerHTML='';
 showPublicTournament();notify('Sesión cerrada');
});
$('#back-to-public').addEventListener('click',showPublicTournament);
document.addEventListener('click',e=>{const b=e.target.closest('[data-admin]');if(b&&isAdmin){document.querySelectorAll('.admin-nav [data-admin]').forEach(x=>x.classList.toggle('active',x===b));adminView(b.dataset.admin)}});

function makeFixtures(teams){
 if(!Array.isArray(teams)||teams.length<2)return [];
 const pairs=[];
 if(teams.length===3){
  for(let round=0;round<2;round++)for(let i=0;i<teams.length;i++)for(let j=i+1;j<teams.length;j++){
   const home=round===0?teams[i]:teams[j],away=round===0?teams[j]:teams[i];
   pairs.push({id:'m'+(pairs.length+1),round:'Jornada '+(pairs.length+1),home:home.id,away:away.id,played:false,homeScore:0,awayScore:0,events:[]});
  }
 }else{
  for(let i=0;i<teams.length;i++)for(let j=i+1;j<teams.length;j++){
   pairs.push({id:'m'+(pairs.length+1),round:'Jornada '+(pairs.length+1),home:teams[i].id,away:teams[j].id,played:false,homeScore:0,awayScore:0,events:[]});
  }
 }
 const qualified=teams.slice(0,2);
 pairs.push({id:'final',round:'Gran final',home:qualified[0].id,away:qualified[1].id,played:false,homeScore:0,awayScore:0,events:[]});
 return pairs;
}
function adminView(type){
 const el=$('#admin-editor');
 if(type==='reset'){
  if(confirm('¿Borrar todos los equipos, partidos y resultados para empezar desde cero?')){
   state=seed();persist();adminView('teams');notify('Torneo limpio. Ya puedes registrar los equipos');
  }
  return;
 }
 if(type==='teams'){
  const cards=state.teams.map((t,i)=>'<article class="editor-row team-editor-card"><div class="team-editor-head"><div><span class="team-index">0'+(i+1)+'</span><strong>Equipo '+(i+1)+'</strong></div>'+(state.teams.length>1?'<button type="button" class="text-btn danger" data-remove-team="'+t.id+'">Eliminar</button>':'')+'</div><div class="admin-field-grid"><label class="admin-field">Nombre del equipo<input data-team-name="'+t.id+'" value="'+esc(t.name)+'" maxlength="35" placeholder="Ej. Los Galácticos"></label><label class="admin-field">Escudo del equipo<input class="file-input" type="file" accept="image/png,image/jpeg,image/webp,image/svg+xml" data-team-file="'+t.id+'"><small>PNG, JPG, WEBP o SVG · máximo 500 KB</small></label></div><label class="admin-field">O pega una URL de imagen<input data-team-logo="'+t.id+'" value="'+(t.logo.startsWith('data:')?'':esc(t.logo))+'" placeholder="https://..."></label><div class="team-editor-bottom"><div class="team-logo-preview">'+crest(t,'team-logo')+'<span>Vista previa del escudo</span></div><label class="admin-field players-field">Plantilla <span class="field-hint">Registra entre 7 y 8 jugadores, uno por línea</span><textarea data-team-players="'+t.id+'" rows="7" placeholder="Nombre del jugador 1&#10;Nombre del jugador 2&#10;Nombre del jugador 3">'+esc((t.players||[]).join('\n'))+'</textarea><small class="player-counter"><b data-player-count="'+t.id+'">'+(t.players||[]).length+'</b> de 8 jugadores</small></label></div></article>').join('');
  const empty=state.teams.length?'':'<div class="admin-empty"><div class="admin-empty-icon">⚽</div><h3>Tu torneo empieza aquí</h3><p>Aún no has registrado equipos. Añade los participantes reales y sus plantillas para generar el calendario.</p><button type="button" class="btn btn-primary" id="add-first-team">+ Registrar primer equipo</button></div>';
  el.innerHTML='<div class="admin-section-title"><div><h3>Equipos participantes</h3><p class="muted">Registra los nombres, escudos y jugadores de cada equipo</p></div><span class="admin-count">'+state.teams.length+'/4 equipos</span></div>'+empty+cards+'<div class="admin-team-actions">'+(state.teams.length<4?'<button type="button" class="btn btn-outline" id="add-team">+ Agregar equipo</button>':'<span class="muted">Máximo de 4 equipos alcanzado</span>')+(state.teams.length>=2?'<button type="button" class="btn btn-primary" id="save-teams">Guardar equipos y generar calendario</button>':'')+'</div><p class="muted admin-hint">Para generar el calendario necesitas al menos 2 equipos. Cada plantilla debe tener entre 7 y 8 jugadores. Con 3 equipos se generan 6 jornadas y una final.</p>';
  state.teams.forEach(t=>{
   const input=document.querySelector('[data-team-file="'+t.id+'"]');
   if(input)input.addEventListener('change',e=>{
    const file=e.target.files[0];if(!file)return;
    if(file.size>500*1024){notify('La imagen supera los 500 KB');e.target.value='';return}
    const reader=new FileReader();reader.onload=()=>{t.logo=reader.result;const preview=e.target.closest('.editor-row').querySelector('.team-logo-preview');preview.innerHTML=crest(t,'team-logo')+'<span>Escudo cargado</span>'};reader.readAsDataURL(file);
   });
   const players=document.querySelector('[data-team-players="'+t.id+'"]');
   if(players)players.addEventListener('input',()=>{
    const n=players.value.split('\n').map(x=>x.trim()).filter(Boolean).length;
    const count=document.querySelector('[data-player-count="'+t.id+'"]');if(count)count.textContent=n;
    count?.parentElement?.classList.toggle('invalid-count',n>8||n<7);
   });
  });
  const addTeam=()=>{
   if(state.teams.length>=4)return;
   state.teams=state.teams.map(t=>{
    const name=$('[data-team-name="'+t.id+'"]')?.value.trim()??t.name;
    const players=$('[data-team-players="'+t.id+'"]')?.value.split('\n').map(x=>x.trim()).filter(Boolean)??t.players;
    const logoUrl=$('[data-team-logo="'+t.id+'"]')?.value.trim();
    return {...t,name,players,logo:logoUrl||t.logo};
   });
   state.teams.push({id:'team-'+Date.now(),name:'',logo:'',players:[]});
   adminView('teams');
  };
  const add=$('#add-team');if(add)add.onclick=addTeam;
  const first=$('#add-first-team');if(first)first.onclick=addTeam;
  document.querySelectorAll('[data-remove-team]').forEach(btn=>btn.onclick=()=>{
   if(!confirm('¿Eliminar este equipo? Se reiniciará el calendario y se borrarán los resultados actuales.'))return;
   state.teams=state.teams.filter(t=>t.id!==btn.dataset.removeTeam);state.matches=makeFixtures(state.teams);persist();adminView('teams');
  });
  const save=$('#save-teams');
  if(save)save.onclick=()=>{
   const updated=state.teams.map(t=>{
    const name=$('[data-team-name="'+t.id+'"]').value.trim();
    const players=$('[data-team-players="'+t.id+'"]').value.split('\n').map(x=>x.trim()).filter(Boolean);
    const logoInput=$('[data-team-logo="'+t.id+'"]').value.trim();
    if(!name||players.length<7||players.length>8) return null;
    return {...t,name,players,logo:logoInput||t.logo};
   });
   if(updated.some(x=>!x)){notify('Completa el nombre y registra entre 7 y 8 jugadores por equipo');return}
   const changed=updated.length!==state.teams.length||updated.some((t,i)=>t.id!==state.teams[i].id);
   state.teams=updated;
   if(changed||!state.matches.length)state.matches=makeFixtures(state.teams);
   persist();notify('Equipos guardados correctamente');adminView('teams');
  };
  return;
 }
 if(type==='matches'){
  if(state.matches.length===0){el.innerHTML='<div class="admin-empty"><div class="admin-empty-icon">📋</div><h3>Primero registra los equipos</h3><p>Cuando tengas al menos dos equipos y sus plantillas, aquí aparecerá el calendario para asignar fechas y resultados.</p><button type="button" class="btn btn-primary" data-admin="teams">Ir a equipos y jugadores</button></div>';return}
  el.innerHTML='<div class="admin-section-title"><div><h3>Partidos y resultados</h3><p class="muted">Asigna la fecha, registra el marcador y los goleadores</p></div><span class="admin-count">'+state.matches.length+' partidos</span></div>'+state.matches.map(m=>'<article class="editor-row match-editor-card"><div class="team-editor-head"><strong>'+esc(m.round)+'</strong><span class="match-editor-versus">'+esc(team(m.home).name)+' <b>VS</b> '+esc(team(m.away).name)+'</span></div><label class="admin-field">Fecha del partido<input type="date" data-date="'+m.id+'" value="'+(m.date||'')+'"></label><p class="match-fixed-info">19:00–21:00 · La 10 · <a href="'+MAP_URL+'" target="_blank" rel="noopener">Ver ubicación</a></p><div class="admin-field-grid score-fields"><label class="admin-field">Goles '+esc(team(m.home).name)+'<input type="number" min="0" max="99" data-home="'+m.id+'" value="'+m.homeScore+'"></label><label class="admin-field">Goles '+esc(team(m.away).name)+'<input type="number" min="0" max="99" data-away="'+m.id+'" value="'+m.awayScore+'"></label></div><label class="check-field"><input type="checkbox" data-played="'+m.id+'" '+(m.played?'checked':'')+'> Marcar partido como finalizado</label><label class="admin-field">Goleadores <span class="field-hint">Una línea por gol, formato: Nombre del equipo | Jugador</span><textarea rows="3" data-events="'+m.id+'">'+(m.events||[]).map(x=>team(x.teamId).name+' | '+x.player).join('\n')+'</textarea></label></article>').join('')+'<button class="btn btn-primary full" id="save-results" type="button">Guardar todos los resultados</button>';
  $('#save-results').onclick=()=>{
   state.matches.forEach(m=>{
    m.homeScore=Math.max(0,+$('[data-home="'+m.id+'"]').value||0);m.awayScore=Math.max(0,+$('[data-away="'+m.id+'"]').value||0);
    m.date=$('[data-date="'+m.id+'"]').value;m.startTime='19:00';m.endTime='21:00';m.location='La 10';m.played=$('[data-played="'+m.id+'"]').checked;
    m.events=$('[data-events="'+m.id+'"]').value.split('\n').map(line=>{const [tn,...pn]=line.split('|');const t=state.teams.find(x=>x.name.trim().toLowerCase()===tn.trim().toLowerCase());return t&&pn.join('|').trim()?{teamId:t.id,player:pn.join('|').trim()}:null}).filter(Boolean);
   });
   const finalMatch=state.matches.find(x=>x.id==='final'),qualified=standings().slice(0,2);
   if(finalMatch&&qualified.length===2){finalMatch.home=qualified[0].id;finalMatch.away=qualified[1].id}
   persist();notify('Resultados y goleadores guardados');
  };
  return;
 }
 el.innerHTML='<div class="admin-empty"><h3>¿Reiniciar el torneo?</h3><p>Esto elimina los equipos, las plantillas y los marcadores guardados. Esta acción no se puede deshacer.</p><button class="btn btn-danger" id="confirm-reset" type="button">Borrar y empezar de nuevo</button></div>';
 $('#confirm-reset').onclick=()=>{if(confirm('¿Seguro? Se eliminarán los datos actuales del torneo.')){state=seed();persist();adminView('teams');notify('Torneo reiniciado')}};
}
function downloadCalendar(matchId){
 const m=state.matches.find(x=>x.id===matchId);if(!m||!m.date){notify('Primero asigna la fecha del partido desde Administración');return}
 const d=m.date.replaceAll('-','');
 const stamp=new Date().toISOString().replace(/[-:]/g,'').replace(/\\.\\d{3}/,'');
 const escIcs=s=>String(s).replace(/\\\\/g,'\\\\\\\\').replace(/,/g,'\\\\,').replace(/;/g,'\\\\;').replace(/\\n/g,'\\\\n');
 const lines=['BEGIN:VCALENDAR','VERSION:2.0','PRODID:-//PICHANGA//Torneo//ES','CALSCALE:GREGORIAN','BEGIN:VEVENT','UID:'+m.id+'-'+d+'@pichanga','DTSTAMP:'+stamp,'DTSTART;TZID=America/Lima:'+d+'T190000','DTEND;TZID=America/Lima:'+d+'T210000','SUMMARY:'+escIcs('PICHANGA - '+m.round),'LOCATION:'+escIcs('La 10'),'DESCRIPTION:'+escIcs('Partido PICHANGA\\nUbicación: '+MAP_URL),'BEGIN:VALARM','TRIGGER:-PT30M','ACTION:DISPLAY','DESCRIPTION:Tu partido de PICHANGA empieza en 30 minutos','END:VALARM','END:VEVENT','END:VCALENDAR'];
 const blob=new Blob([lines.join('\\r\\n')],{type:'text/calendar;charset=utf-8'});const url=URL.createObjectURL(blob);const link=document.createElement('a');link.href=url;link.download='pichanga-'+m.id+'.ics';link.click();URL.revokeObjectURL(url);notify('Recordatorio descargado. Ábrelo para añadirlo a tu calendario');
}
document.addEventListener('click',e=>{const btn=e.target.closest('[data-ics]');if(btn)downloadCalendar(btn.dataset.ics);});
window.addEventListener('error',event=>{
 const label=document.getElementById('connection-label');
 const detail=(event.message||'Error desconocido')+' (línea '+(event.lineno||'?')+')';
 if(label)label.textContent='Error JS: '+detail;
 const toast=document.getElementById('toast');
 if(toast){toast.textContent='Error JavaScript: '+detail;toast.classList.add('show')}
 console.error('PICHANGA runtime error:',event.error||event.message,'at',event.filename,event.lineno,event.colno);
});
window.addEventListener('unhandledrejection',event=>{console.error('PICHANGA async error:',event.reason);const label=$('#connection-label');if(label)label.textContent='Error de conexión'});
render();initCloud();