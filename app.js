/* PICHANGA - aplicación del torneo */
const CONFIG=window.PICHANGA_CONFIG||{};
window.addEventListener('error',event=>{const detail=(event.message||'Error desconocido')+' (línea '+(event.lineno||'?')+')';const label=document.getElementById('connection-label');if(label)label.textContent='Error JS: '+detail;const toast=document.getElementById('toast');if(toast){toast.textContent=detail;toast.classList.add('show')}console.error('PICHANGA runtime error:',event.error||event.message,'at',event.filename,event.lineno,event.colno)});
window.addEventListener('unhandledrejection',event=>{const label=document.getElementById('connection-label');if(label)label.textContent='Error de conexión';console.error(event.reason)});
const hasCloud=Boolean(CONFIG.supabaseUrl&&CONFIG.supabaseAnonKey&&!CONFIG.supabaseUrl.includes('TU_'));
const STORAGE='pichanga-tournament-v1';
const $=s=>document.querySelector(s);
const initials=n=>(n||'?').trim().split(/\s+/).slice(0,2).map(x=>x[0]).join('').toUpperCase();
const seed=()=>({teams:[{id:'a',name:'Equipo A',logo:'',players:[]},{id:'b',name:'Equipo B',logo:'',players:[]},{id:'c',name:'Equipo C',logo:'',players:[]}],matches:[['m1','Jornada 1','a','b'],['m2','Jornada 2','b','c'],['m3','Jornada 3','c','a'],['m4','Jornada 4','b','a'],['m5','Jornada 5','c','b'],['m6','Jornada 6','a','c'],['final','Gran final','a','b']].map(([id,round,home,away])=>({id,round,home,away,played:false,homeScore:0,awayScore:0,events:[]}))});
function normalizeState(value){
 const fallback=seed();
 if(!value||typeof value!=='object')return fallback;
 const sourceTeams=Array.isArray(value.teams)?value.teams:fallback.teams;
 const teams=sourceTeams.map((item,index)=>({
  id:String(item?.id??'team-'+(index+1)),
  name:String(item?.name??'Equipo '+(index+1)),
  logo:typeof item?.logo==='string'?item.logo:'',
  players:Array.isArray(item?.players)?item.players.map(player=>String(player)):[]
 }));
 const sourceMatches=Array.isArray(value.matches)?value.matches:fallback.matches;
 const matches=sourceMatches.map((item,index)=>{
  const base=fallback.matches[index]||{};
  return {
   ...base,
   ...(item&&typeof item==='object'?item:{}),
   id:String(item?.id??base.id??'match-'+(index+1)),
   round:String(item?.round??base.round??'Partido '+(index+1)),
   home:String(item?.home??base.home??teams[0]?.id??''),
   away:String(item?.away??base.away??teams[1]?.id??''),
   played:Boolean(item?.played),
   homeScore:Number.isFinite(Number(item?.homeScore))?Math.max(0,Number(item.homeScore)):0,
   awayScore:Number.isFinite(Number(item?.awayScore))?Math.max(0,Number(item.awayScore)):0,
   events:Array.isArray(item?.events)?item.events.filter(event=>event&&typeof event==='object'):[]
  };
 });
 return {teams:teams.length?teams:fallback.teams,matches:matches.length?matches:fallback.matches};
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
function tableHTML(rows){return '<div class="table-wrap"><table><thead><tr><th>Pos.</th><th>Equipo</th><th>PJ</th><th>PG</th><th>PE</th><th>PP</th><th>GF</th><th>GC</th><th>DG</th><th>PTS</th></tr></thead><tbody>'+rows.map((r,i)=>'<tr class="'+(i<2?'qualified':'')+'"><td><span class="rank">'+(i+1)+'</span></td><td><span class="team-name"><span class="mini-crest">'+esc(initials(r.name))+'</span>'+esc(r.name)+'</span></td>'+['PJ','PG','PE','PP','GF','GC','DG','PTS'].map(k=>'<td><b>'+(r[k]??0)+'</b></td>').join('')+'</tr>').join('')+'</tbody></table></div>'}
function scorerHTML(rows,limit){if(!rows.length)return '<div class="empty">Todavía no hay goles registrados.</div>';return rows.slice(0,limit||99).map((r,i)=>'<div class="scorer-row"><span class="scorer-avatar">'+(i+1)+'</span><span class="scorer-info"><strong>'+esc(r.player)+'</strong><small>'+esc(r.team)+'</small></span><b class="goals">'+r.goals+' ⚽</b></div>').join('')}
function render(){const played=state.matches.filter(m=>m.played).length;$('#connection-label').textContent=hasCloud?(supabaseClient?'En vivo':'Conectando'):'Vista local';$('#match-progress').textContent=played+' de 7 partidos jugados';$('#featured-matches').innerHTML=state.matches.slice(0,3).map(matchCard).join('');$('#all-matches').innerHTML=state.matches.map(matchCard).join('');const rows=standings();$('#mini-standings').innerHTML=tableHTML(rows);$('#standings-table').innerHTML=tableHTML(rows);$('#mini-scorers').innerHTML=scorerHTML(scorers(),4);$('#scorers-table').innerHTML=scorerHTML(scorers());$('#team-list').innerHTML=state.teams.map(t=>'<article class="team-card"><div class="team-head">'+crest(t,'team-logo')+'<div><h3>'+esc(t.name)+'</h3><small>'+(t.players||[]).length+' jugadores</small></div></div><ul class="player-list">'+(t.players||[]).map((p,i)=>'<li><span>'+esc(p)+'</span><small>#'+(i+1)+'</small></li>').join('')+'</ul>'+((t.players||[]).length?'':'<p class="muted">Plantilla pendiente de registrar.</p>')+'</article>').join('');$('#updated-at').textContent='Actualizado '+new Date().toLocaleTimeString('es-PE',{hour:'2-digit',minute:'2-digit'})}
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
async function initCloud(){if(!hasCloud){$('#connection-label').textContent='Vista local';return}try{supabaseClient=window.supabaseClient.createClient(CONFIG.supabaseUrl,CONFIG.supabaseAnonKey);const {data:authData}=await supabaseClient.auth.getSession();const currentUser=authData?.session?.user;if(currentUser&&(currentUser.email||'').toLowerCase()===(CONFIG.adminEmail||'').toLowerCase()){session=authData.session;isAdmin=true;}const {data,error}=await supabaseClient.from('tournament_state').select('data').eq('id',1).single();if(error)throw error;if(data?.data){state=normalizeState(data.data);localStorage.setItem(STORAGE,JSON.stringify(state));render()}channel=supabaseClient.channel('pichanga-live').on('postgres_changes',{event:'UPDATE',schema:'public',table:'tournament_state',filter:'id=eq.1'},payload=>{if(!isAdmin){state=payload.new.data;localStorage.setItem(STORAGE,JSON.stringify(state));render()}}).subscribe(s=>{$('#connection-label').textContent=s==='SUBSCRIBED'?'En vivo':'Conectando'});$('#connection-label').textContent='En vivo';if(isAdmin)showAdminDashboard()}catch(err){console.error(err);$('#connection-label').textContent='Sin conexión en vivo';notify('No se pudo conectar con la base de datos')}}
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
 const pairs=[];
 if(teams.length===3){for(let round=0;round<2;round++)for(let i=0;i<teams.length;i++)for(let j=i+1;j<teams.length;j++){const home=round===0?teams[i]:teams[j],away=round===0?teams[j]:teams[i];pairs.push({id:'m'+(pairs.length+1),round:'Jornada '+(pairs.length+1),home:home.id,away:away.id,played:false,homeScore:0,awayScore:0,events:[]})}}
 else{for(let i=0;i<teams.length;i++)for(let j=i+1;j<teams.length;j++)pairs.push({id:'m'+(pairs.length+1),round:'Jornada '+(pairs.length+1),home:teams[i].id,away:teams[j].id,played:false,homeScore:0,awayScore:0,events:[]})}
 const first=teams[0],second=teams[1];
 pairs.push({id:'final',round:'Gran final',home:first.id,away:second.id,played:false,homeScore:0,awayScore:0,events:[]});
 return pairs
}
function adminView(type){const el=$('#admin-editor');if(type==='reset'){if(confirm('¿Restablecer todos los equipos, partidos y goles?')){state=seed();persist();notify('Torneo restablecido')}return}if(type==='teams'){
 const cards=state.teams.map((t,i)=>'<div class="editor-row team-editor-card"><div class="team-editor-head"><strong>Equipo '+(i+1)+'</strong>'+(state.teams.length>3?'<button type="button" class="text-btn danger" data-remove-team="'+t.id+'">Eliminar equipo</button>':'')+'</div><label>Nombre del equipo<input data-team-name="'+t.id+'" value="'+esc(t.name)+'" maxlength="35" placeholder="Nombre del equipo"></label><label>Escudo del equipo<input type="file" accept="image/png,image/jpeg,image/webp,image/svg+xml" data-team-file="'+t.id+'"><small class="muted">PNG, JPG, WEBP o SVG, máximo 500 KB</small></label><label>O pega una URL de imagen<input data-team-logo="'+t.id+'" value="'+esc(t.logo||'')+'" placeholder="https://..."></label><div class="team-logo-preview">'+crest(t,'team-logo')+'</div><label>Jugadores (mínimo 7, máximo 8, uno por línea)<textarea data-team-players="'+t.id+'" rows="7" placeholder="Jugador 1&#10;Jugador 2&#10;...">'+esc((t.players||[]).join('\n'))+'</textarea></label><small class="muted">Registrados: <b data-player-count="'+t.id+'">'+(t.players||[]).length+'</b>/8</small></div>').join('');
 el.innerHTML='<div class="admin-section-title"><div><h3>Registro de equipos</h3><p class="muted">Completa los datos, escudo y plantilla de cada equipo</p></div><span class="admin-count">'+state.teams.length+'/4 equipos</span></div>'+cards+'<div class="admin-team-actions">'+(state.teams.length<4?'<button type="button" class="btn btn-outline" id="add-team">+ Agregar equipo</button>':'<span class="muted">Máximo de 4 equipos alcanzado</span>')+'<button type="button" class="btn btn-primary" id="save-teams">Guardar equipos</button></div><p class="muted admin-hint">Cada equipo debe tener entre 7 y 8 jugadores. Al cambiar la cantidad de equipos, el calendario se vuelve a generar y se reinician los marcadores.</p>';
 state.teams.forEach(t=>{
  const input=document.querySelector('[data-team-file="'+t.id+'"]');
  if(input)input.addEventListener('change',e=>{const file=e.target.files[0];if(!file)return;if(file.size>500*1024){notify('La imagen supera los 500 KB');e.target.value='';return}const reader=new FileReader();reader.onload=()=>{t.logo=reader.result;const preview=e.target.closest('.editor-row').querySelector('.team-logo-preview');preview.innerHTML=crest(t,'team-logo')};reader.readAsDataURL(file)});
  const players=document.querySelector('[data-team-players="'+t.id+'"]');
  if(players)players.addEventListener('input',()=>{const n=players.value.split('\n').map(x=>x.trim()).filter(Boolean).length;const count=document.querySelector('[data-player-count="'+t.id+'"]');if(count)count.textContent=Math.min(n,8)});
 });
 const add=$('#add-team');
 if(add)add.onclick=()=>{if(state.teams.length>=4)return;state.teams.push({id:'team-'+Date.now(),name:'Equipo '+(state.teams.length+1),logo:'',players:[]});adminView('teams')};
 document.querySelectorAll('[data-remove-team]').forEach(btn=>btn.onclick=()=>{if(state.teams.length<=3)return;if(!confirm('¿Eliminar este equipo? Se reiniciará el calendario y se borrarán los marcadores actuales.'))return;state.teams=state.teams.filter(t=>t.id!==btn.dataset.removeTeam);state.matches=makeFixtures(state.teams);persist();adminView('teams')});
 $('#save-teams').onclick=()=>{let valid=true;state.teams.forEach(t=>{const name=$('[data-team-name="'+t.id+'"]').value.trim();const players=$('[data-team-players="'+t.id+'"]').value.split('\n').map(x=>x.trim()).filter(Boolean);if(!name||players.length<7||players.length>8){valid=false;return}t.name=name;t.logo=$('[data-team-logo="'+t.id+'"]').value.trim()||t.logo;t.players=players});if(!valid){notify('Revisa los nombres y registra entre 7 y 8 jugadores por equipo');return}persist();notify('Equipos, escudos y plantillas guardados');adminView('teams')};
 return
}el.innerHTML='<h3>Resultados y goleadores</h3>'+state.matches.map(m=>'<div class="editor-row"><strong>'+esc(m.round)+': '+esc(team(m.home).name)+' vs '+esc(team(m.away).name)+'</strong><label>Fecha del partido<input type="date" data-date="'+m.id+'" value="'+(m.date||'')+'"></label><p class="muted">Horario fijo: 7:00 p. m. a 9:00 p. m. · Lugar: La 10</p><div class="two-col"><label>Goles '+esc(team(m.home).name)+'<input type="number" min="0" max="99" data-home="'+m.id+'" value="'+m.homeScore+'"></label><label>Goles '+esc(team(m.away).name)+'<input type="number" min="0" max="99" data-away="'+m.id+'" value="'+m.awayScore+'"></label></div><label><input type="checkbox" data-played="'+m.id+'" '+(m.played?'checked':'')+'> Partido finalizado</label><label>Goleadores (una línea por gol, formato: Equipo|Jugador)<textarea rows="3" data-events="'+m.id+'">'+(m.events||[]).map(x=>team(x.teamId).name+'|'+x.player).join('\n')+'</textarea></label></div>').join('')+'<button class="btn btn-primary full" id="save-results">Guardar resultados</button>';$('#save-results').onclick=()=>{state.matches.forEach(m=>{m.homeScore=Math.max(0,+$('[data-home="'+m.id+'"]').value||0);m.awayScore=Math.max(0,+$('[data-away="'+m.id+'"]').value||0);m.date=$('[data-date="'+m.id+'"]').value;m.startTime='19:00';m.endTime='21:00';m.location='La 10';m.played=$('[data-played="'+m.id+'"]').checked;m.events=$('[data-events="'+m.id+'"]').value.split('\n').map(line=>{const [tn,...pn]=line.split('|');const t=state.teams.find(x=>x.name.trim().toLowerCase()===tn.trim().toLowerCase());return t&&pn.join('|').trim()?{teamId:t.id,player:pn.join('|').trim()}:null}).filter(Boolean)});const finalMatch=state.matches.find(x=>x.id==='final');const qualified=standings().slice(0,2);if(finalMatch&&qualified.length===2){finalMatch.home=qualified[0].id;finalMatch.away=qualified[1].id}persist();notify('Resultados y goleadores guardados')}}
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