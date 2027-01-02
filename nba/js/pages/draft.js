/* DE LA QUADRA — novatos do Draft 2026: o melhor de cada quesito e a pick de cada um. */
import {$,setupShared,asset,esc,logo,name,playerLink,jsonFile,fetchMonth,MONTHS,currentDate,shortDate} from '../app.js?v=14';
import {DRAFT_METRICS,joinDraft,teamGamesPlayed,enoughGames,rankDraft} from '../draft-ranking.mjs?v=1';
import {pickValue,raceWeeks,raceTable} from '../rookie-race.mjs?v=1';
import {mountRaceChart,RACE_COLORS} from '../race-chart.js?v=1';
setupShared('leaders','Novatos do Draft 2026','O melhor em cada quesito e a pick de cada um.');
const root=$('#pageContent'),params=new URLSearchParams(location.search);
const MINIMUMS=[['half','Metade dos jogos do time'],['1','1 jogo'],['5','5 jogos'],['10','10 jogos']];
let phase=params.get('fase')==='preseason'?'preseason':'regular';
let metric=params.get('stat')==='pick'||DRAFT_METRICS.some(([id])=>id===params.get('stat'))?params.get('stat'):'pts';
let round=['1','2'].includes(params.get('rodada'))?params.get('rodada'):'all';
let minimum=MINIMUMS.some(([id])=>id===params.get('min'))?params.get('min'):'half';
const VIEWS=[['quesitos','Por quesito'],['corrida','Calouro do Ano'],['valor','Valor da pick']];
let view=VIEWS.some(([id])=>id===params.get('ver'))?params.get('ver'):'quesitos';
let data=null,race=null,raceState='idle';
const headshot=id=>'https://a.espncdn.com/i/headshots/nba/players/full/'+encodeURIComponent(id)+'.png';
const format=v=>v.toLocaleString('pt-BR',{minimumFractionDigits:1,maximumFractionDigits:1});
const gamesText=gp=>gp+(gp===1?' jogo':' jogos');
const unit=key=>['fgpct','threepct','rating'].includes(key)?'':' por jogo';
function syncURL(){
 const url=new URL(location.href),set=(key,value,standard)=>value===standard?url.searchParams.delete(key):url.searchParams.set(key,value);
 set('ver',view,'quesitos');set('stat',metric,'pts');set('fase',phase,'regular');set('rodada',round,'all');set('min',minimum,'half');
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
function changeMark(amount){
 if(!amount)return '<span class="draft-change">=</span>';
 return '<span class="draft-change '+(amount>0?'is-up':'is-down')+'">'+(amount>0?'▲':'▼')+' '+Math.abs(amount)+'</span>';
}
const portrait=(p,detail)=>'<span class="records-player"><img src="'+headshot(p.id)+'" alt="" loading="lazy" decoding="async" referrerpolicy="no-referrer" onerror="this.style.opacity=.2">'+
 '<span><a href="'+esc(playerLink(p.id,p.team))+'"><strong>'+esc(p.name)+'</strong></a><small><img src="'+esc(logo(p.team))+'" alt="'+esc(name(p.team))+'">'+esc(p.team)+' · pick #'+p.pick+'</small>'+
 '<small class="draft-origin">'+detail+'</small></span></span>';
const FORMULA='Produção = pontos + 1,2 × rebotes + 1,5 × assistências + 3 × roubos + 3 × tocos − perdas de bola.';
function valueHTML(eligible){
 const rows=pickValue(eligible),up=rows.filter(p=>p.gain>0).sort((a,b)=>b.gain-a.gain||b.value-a.value),
  down=rows.filter(p=>p.gain<0).sort((a,b)=>a.gain-b.gain||a.pick-b.pick);
 const list=(title,text,items)=>'<section class="draft-value"><h2>'+title+'</h2><p class="subtle">'+text+'</p>'+(items.length?
  '<div class="records-list">'+items.slice(0,10).map(p=>'<article class="draft-value-row">'+portrait(p,'Rende como a pick #'+p.redraft)+
   '<div class="records-value">'+changeMark(p.gain)+'<small>'+format(p.value)+' por jogo</small></div></article>').join('')+'</div>':
  '<div class="filler">Ninguém com esse mínimo de jogos.</div>')+'</section>';
 return '<div class="draft-value-grid">'+list('Acima da pick','Os achados do Draft: rendem mais que a posição em que saíram.',up)+
  list('Abaixo da pick','Ainda devem em relação à posição em que saíram.',down)+'</div>'+
  '<p class="leaders-disclaimer">Refizemos o Draft com os '+rows.length+' novatos que têm o mínimo de jogos: quem mais produz por jogo fica com a melhor pick do grupo. '+
  'Quem jogou menos que isso, por lesão ou por ter entrado pouco, fica fora. '+FORMULA+'</p>';
}
function raceHTML(){
 if(raceState==='error')return '<div class="filler"><b>Não foi possível carregar a corrida</b>Atualize a página para tentar novamente.</div>';
 if(!race)return '<div class="filler">Montando a corrida semana a semana…</div>';
 if(!race.length)return '<div class="filler"><b>A corrida ainda não começou</b>Ela aparece depois dos primeiros jogos.</div>';
 const week=race.at(-1),table=raceTable(race);
 return '<div class="records-heading"><div><span class="caps">SEMANA '+week.number+' • ATÉ '+esc(shortDate(week.last))+'</span><h2>Corrida de Calouro do Ano</h2></div></div>'+
  '<section class="card race-card"><h3>Produção por jogo do time, os 5 primeiros de hoje</h3><div id="raceChart"></div></section>'+
  '<div class="records-list">'+table.map((p,i)=>'<article class="draft-race-row"><span class="records-place">'+p.place+'º'+
   (i<5&&race.length>1?'<i style="background:'+RACE_COLORS[i]+'"></i>':'')+'</span>'+portrait(p,'Jogou '+p.gp+' de '+p.teamGames)+
   '<div>'+(p.moved===null?'<span class="draft-change">novo</span>':changeMark(p.moved))+'</div>'+
   '<div class="records-value"><strong>'+format(p.value)+'</strong><small>PRODUÇÃO</small></div></article>').join('')+'</div>'+
  '<details class="race-weeks"><summary>Ver os 3 primeiros de cada semana</summary><ol>'+[...race].reverse().map(w=>'<li><b>Semana '+w.number+'</b><small>até '+esc(shortDate(w.last))+'</small><span>'+
   w.ranking.slice(0,3).map(p=>p.place+'º '+esc(p.name)+' ('+format(p.value)+')').join(' · ')+'</span></li>').join('')+'</ol></details>'+
  '<p class="leaders-disclaimer">É uma estimativa do DE LA QUADRA, não a votação oficial. Somamos a produção da temporada e dividimos pelos jogos do time, então quem perde jogos cai. '+
  'As setas comparam com a semana anterior. '+FORMULA+'</p>';
}
async function loadRace(){
 if(raceState!=='idle')return;
 raceState='loading';
 try{
  const months=MONTHS.filter(m=>m<=currentDate().slice(0,7));
  const [rounds,...events]=await Promise.all([latest('data/player-rounds/2026-27.json'),...months.map(fetchMonth)]);
  race=raceWeeks(rounds.regular,new Map(events.flat().map(e=>[String(e.id),e.date])),data.picks);raceState='ready';
 }catch(error){console.warn('DLQ: corrida indisponível',error);raceState='error';}
 if(view==='corrida')render();
}
function render(){
 if(!data)return;
 const stats=data.board[phase]||[],teamGames=teamGamesPlayed(phase,stats,data.standings);
 const all=joinDraft(data.picks,stats,data.teams).filter(p=>view==='valor'||round==='all'||String(p.round)===round);
 const eligible=all.filter(p=>enoughGames(p,minimum,teamGames));
 const played=all.filter(p=>p.gp),byPick=metric==='pick';
 const rows=byPick?all:rankDraft(eligible,metric),selected=DRAFT_METRICS.find(([id])=>id===metric);
 const button=(attr,value,label,current)=>'<button type="button" '+attr+'="'+value+'" class="'+(current===value?'selected':'')+'" aria-pressed="'+(current===value)+'">'+label+'</button>';
 const date=stats.reduce((last,p)=>p.lastDate>last?p.lastDate:last,'');
 root.innerHTML='<nav class="tabs" aria-label="Jogadores"><a class="tab" href="'+esc(asset('melhores/'))+'">Ranking</a>'+
  '<a class="tab active" aria-current="page" href="'+esc(asset('draft/'))+'">Novatos</a>'+
  '<a class="tab" href="'+esc(asset('melhores/?aba=lesionados'))+'">Lesionados</a></nav>'+
  '<div class="draft-views" role="group" aria-label="O que ver">'+VIEWS.map(([id,label])=>button('data-draft-view',id,label,view)).join('')+'</div>'+
  (view==='corrida'?raceHTML():
  '<div class="draft-tools"><div class="leaders-phase" role="group" aria-label="Fase da temporada">'+
  button('data-draft-phase','regular','Temporada regular',phase)+button('data-draft-phase','preseason','Pré-temporada',phase)+'</div>'+
  (view==='valor'?'':'<div class="leaders-phase" role="group" aria-label="Rodada do Draft">'+button('data-draft-round','all','Todos',round)+
  button('data-draft-round','1','1ª rodada',round)+button('data-draft-round','2','2ª rodada',round)+'</div>')+
  '<label><span>Mínimo de jogos</span><select class="control" id="draftMinimum">'+MINIMUMS.map(([id,label])=>'<option value="'+id+'"'+(minimum===id?' selected':'')+'>'+label+'</option>').join('')+'</select></label></div>'+
  (view==='valor'?valueHTML(eligible):
  '<div class="records-grid">'+DRAFT_METRICS.map(item=>tile(item,eligible)).join('')+'</div>'+
  '<div class="records-heading"><div><span class="caps">DRAFT 2026 • '+(phase==='regular'?'TEMPORADA REGULAR':'PRÉ-TEMPORADA')+'</span>'+
  '<h2 id="draft-ranking" tabindex="-1">'+(byPick?'Todos na ordem do Draft':esc(selected[1])+unit(metric))+'</h2></div>'+
  '<button type="button" class="btn ghost" data-draft-metric="'+(byPick?'pts':'pick')+'">'+(byPick?'Ver ranking de pontos':'Ver na ordem do Draft')+'</button></div>'+
  (rows.length?'<div class="records-list">'+rows.map(row).join('')+'</div>':'<div class="filler"><b>Ninguém com esses filtros</b>Diminua o mínimo de jogos ou troque a rodada.</div>')+
  '<p class="leaders-disclaimer">'+played.length+' de '+all.length+' escolhidos já jogaram nesta fase'+
  (byPick?'. ':' e '+eligible.length+' têm o mínimo de jogos. ')+
  'Percentuais exigem um mínimo de arremessos. NOTA DLQ é uma avaliação própria, não oficial da NBA. Fontes: ESPN e NBA.com'+
  (date?'. Dados até '+date.split('-').reverse().join('/'):'')+'.</p>'));
 if(view!=='corrida')return;
 if(race?.length)mountRaceChart($('#raceChart'),race,raceTable(race,5));else loadRace();
}
root.addEventListener('click',e=>{
 const stat=e.target.closest('[data-draft-metric]'),season=e.target.closest('[data-draft-phase]'),turn=e.target.closest('[data-draft-round]'),tab=e.target.closest('[data-draft-view]');
 if(tab){view=tab.dataset.draftView;syncURL();render();root.querySelector('[data-draft-view="'+view+'"]')?.focus();return;}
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
