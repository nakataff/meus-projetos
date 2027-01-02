/* DE LA QUADRA — novatos do Draft 2026: o melhor de cada quesito e a pick de cada um. */
import {$,setupShared,asset,esc,logo,name,playerLink,jsonFile} from '../app.js?v=14';
import {DRAFT_METRICS,joinDraft,teamGamesPlayed,enoughGames,rankDraft} from '../draft-ranking.mjs?v=1';
setupShared('leaders','Novatos do Draft 2026','O melhor em cada quesito e a pick de cada um.');
const root=$('#pageContent'),params=new URLSearchParams(location.search);
const MINIMUMS=[['half','Metade dos jogos do time'],['1','1 jogo'],['5','5 jogos'],['10','10 jogos']];
let phase=params.get('fase')==='preseason'?'preseason':'regular';
let metric=params.get('stat')==='pick'||DRAFT_METRICS.some(([id])=>id===params.get('stat'))?params.get('stat'):'pts';
let round=['1','2'].includes(params.get('rodada'))?params.get('rodada'):'all';
let minimum=MINIMUMS.some(([id])=>id===params.get('min'))?params.get('min'):'half';
let data=null;
const headshot=id=>'https://a.espncdn.com/i/headshots/nba/players/full/'+encodeURIComponent(id)+'.png';
const format=v=>v.toLocaleString('pt-BR',{minimumFractionDigits:1,maximumFractionDigits:1});
const gamesText=gp=>gp+(gp===1?' jogo':' jogos');
const unit=key=>['fgpct','threepct','rating'].includes(key)?'':' por jogo';
function syncURL(){
 const url=new URL(location.href),set=(key,value,standard)=>value===standard?url.searchParams.delete(key):url.searchParams.set(key,value);
 set('stat',metric,'pts');set('fase',phase,'regular');set('rodada',round,'all');set('min',minimum,'half');
 history.replaceState(null,'',url.pathname+url.search);
}
function tile([key,label,short],players){
 const best=rankDraft(players,key)[0];
 return '<button type="button" class="records-tile draft-tile'+(key===metric?' is-active':'')+'" data-draft-metric="'+key+'" aria-pressed="'+(key===metric)+'">'+
  '<span>'+esc(label)+'</span><b>'+(best?format(best.value):'—')+' <small>'+esc(short)+'</small></b>'+
  (best?'<span class="draft-pick">PICK #'+best.pick+'</span>':'')+
  '<span class="records-tile-name">'+(best?esc(best.name):'Ninguém no mínimo de jogos')+'</span>'+
  (best?'<img class="records-tile-photo" src="'+headshot(best.id)+'" alt="" loading="lazy" decoding="async" referrerpolicy="no-referrer" onerror="this.style.opacity=.12">':'')+'</button>';
}
function row(p){
 const byPick=metric==='pick',short=DRAFT_METRICS.find(([id])=>id===metric)?.[2];
 const title=p.inLeague?'<a href="'+esc(playerLink(p.id,p.team))+'"><strong>'+esc(p.name)+'</strong></a>':'<strong>'+esc(p.name)+'</strong>';
 const traded=p.selectedBy&&p.selectedBy!==p.team?' · escolhido por '+esc(p.selectedBy):'';
 return '<article class="draft-row'+(byPick?' is-order':'')+'">'+
  (byPick?'':'<span class="records-place">'+p.place+'º</span>')+
  '<span class="draft-number" aria-label="Pick '+p.pick+'"><b>#'+p.pick+'</b><small>'+p.round+'ª rod.</small></span>'+
  '<span class="records-player"><img src="'+headshot(p.id)+'" alt="" loading="lazy" decoding="async" referrerpolicy="no-referrer" onerror="this.style.opacity=.2">'+
  '<span>'+title+'<small><img src="'+esc(logo(p.team))+'" alt="'+esc(name(p.team))+'">'+esc(p.team)+' · '+(p.gp?gamesText(p.gp):'não jogou')+'</small>'+
  '<small class="draft-origin">'+esc(p.college)+traded+'</small></span></span>'+
  (byPick?'<div class="draft-line">'+['pts','reb','ast'].map(key=>'<span><b>'+(p.gp?format(p.stats[key]/p.gp):'—')+'</b><small>'+key.toUpperCase()+'</small></span>').join('')+'</div>':
  '<div class="records-value"><strong>'+format(p.value)+'</strong><small>'+esc(short)+'</small></div>')+'</article>';
}
function render(){
 if(!data)return;
 const stats=data.board[phase]||[],teamGames=teamGamesPlayed(phase,stats,data.standings);
 const all=joinDraft(data.picks,stats,data.teams).filter(p=>round==='all'||String(p.round)===round);
 const eligible=all.filter(p=>enoughGames(p,minimum,teamGames));
 const played=all.filter(p=>p.gp),byPick=metric==='pick';
 const rows=byPick?all:rankDraft(eligible,metric),selected=DRAFT_METRICS.find(([id])=>id===metric);
 const button=(attr,value,label,current)=>'<button type="button" '+attr+'="'+value+'" class="'+(current===value?'selected':'')+'" aria-pressed="'+(current===value)+'">'+label+'</button>';
 const date=stats.reduce((last,p)=>p.lastDate>last?p.lastDate:last,'');
 root.innerHTML='<nav class="tabs" aria-label="Jogadores"><a class="tab" href="'+esc(asset('melhores/'))+'">Ranking</a>'+
  '<a class="tab active" aria-current="page" href="'+esc(asset('draft/'))+'">Novatos</a>'+
  '<a class="tab" href="'+esc(asset('melhores/?aba=lesionados'))+'">Lesionados</a></nav>'+
  '<div class="draft-tools"><div class="leaders-phase" role="group" aria-label="Fase da temporada">'+
  button('data-draft-phase','regular','Temporada regular',phase)+button('data-draft-phase','preseason','Pré-temporada',phase)+'</div>'+
  '<div class="leaders-phase" role="group" aria-label="Rodada do Draft">'+button('data-draft-round','all','Todos',round)+
  button('data-draft-round','1','1ª rodada',round)+button('data-draft-round','2','2ª rodada',round)+'</div>'+
  '<label><span>Mínimo de jogos</span><select class="control" id="draftMinimum">'+MINIMUMS.map(([id,label])=>'<option value="'+id+'"'+(minimum===id?' selected':'')+'>'+label+'</option>').join('')+'</select></label></div>'+
  '<div class="records-grid">'+DRAFT_METRICS.map(item=>tile(item,eligible)).join('')+'</div>'+
  '<div class="records-heading"><div><span class="caps">DRAFT 2026 • '+(phase==='regular'?'TEMPORADA REGULAR':'PRÉ-TEMPORADA')+'</span>'+
  '<h2 id="draft-ranking" tabindex="-1">'+(byPick?'Todos na ordem do Draft':esc(selected[1])+unit(metric))+'</h2></div>'+
  '<button type="button" class="btn ghost" data-draft-metric="'+(byPick?'pts':'pick')+'">'+(byPick?'Ver ranking de pontos':'Ver na ordem do Draft')+'</button></div>'+
  (rows.length?'<div class="records-list">'+rows.map(row).join('')+'</div>':'<div class="filler"><b>Ninguém com esses filtros</b>Diminua o mínimo de jogos ou troque a rodada.</div>')+
  '<p class="leaders-disclaimer">'+played.length+' de '+all.length+' escolhidos já jogaram nesta fase'+
  (byPick?'. ':' e '+eligible.length+' têm o mínimo de jogos. ')+
  'Percentuais exigem um mínimo de arremessos. NOTA DLQ é uma avaliação própria, não oficial da NBA. Fontes: ESPN e NBA.com'+
  (date?'. Dados até '+date.split('-').reverse().join('/'):'')+'.</p>';
}
root.addEventListener('click',e=>{
 const stat=e.target.closest('[data-draft-metric]'),season=e.target.closest('[data-draft-phase]'),turn=e.target.closest('[data-draft-round]');
 if(stat)metric=stat.dataset.draftMetric;
 else if(season)phase=season.dataset.draftPhase;
 else if(turn)round=turn.dataset.draftRound;
 else return;
 syncURL();render();
 if(stat){
  const heading=$('#draft-ranking'),calm=window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
  heading.scrollIntoView?.({behavior:calm?'auto':'smooth',block:'start'});heading.focus({preventScroll:true});
 }
});
root.addEventListener('change',e=>{if(e.target.id==='draftMinimum'){minimum=e.target.value;syncURL();render();}});
async function latest(file){
 const response=await fetch(asset(file),{cache:'no-cache'});
 if(!response.ok)throw Error('HTTP '+response.status);
 return response.json();
}
Promise.all([jsonFile('data/draft/2026.json'),latest('data/player-leaders/2026-27.json'),
 latest('data/standings/2026-27.json').catch(()=>null),jsonFile('data/search.json').catch(()=>null)
]).then(([draft,board,standings,search])=>{
 data={picks:draft.players,board,standings,teams:new Map((search?.players||[]).map(([id,,team])=>[String(id),team]))};
 render();
}).catch(error=>{
 console.warn('DLQ: novatos indisponíveis',error);
 root.innerHTML='<div class="filler"><b>Não foi possível carregar os novatos</b>Atualize a página para tentar novamente.</div>';
});
