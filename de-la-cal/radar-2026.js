/* DE LA CAL · Radar editorial e comparações 2026.
 * UI alimentada apenas pelo arquivo brasileiro.json / arquivo de partidas existente.
 */
(function(scope){
"use strict";
const E=(tag,parent,cls,content)=>{
  const node=document.createElement(tag);
  if(cls)node.className=cls;
  if(content!==undefined&&content!==null)node.textContent=String(content);
  if(parent)parent.append(node);
  return node;
};
const slug=name=>String(name).normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().replace(/[^a-z0-9]+/g,'-');
const url=name=>'#club/bra.1/'+slug(name);
const fmt=(value,n=1)=>Number(value||0).toLocaleString('pt-BR',{minimumFractionDigits:n,maximumFractionDigits:n});
const pct=(a,b)=>b?Math.round((a/b)*100):0;
const form=(parent,games)=>{
  const line=E('span',parent,'form-list');
  if(!games.length){E('small',line,'form-empty','Sem partidas');return line}
  for(const game of games){const pill=E('span',line,'form-token form-'+game.result,game.result);pill.title='Rodada '+game.round+' · '+game.opponent+' · '+game.gf+' × '+game.ga}
  return line;
};
function teamAnchor(parent,name,crest){
  const link=E('a',parent,'team-link',name);
  link.href=url(name);
  if(typeof crest==='function')crest(link,name,26);
  return link;
}
function statCell(parent,label,value,sub){
  const item=E('div',parent,'club-stat');
  E('span',item,'club-stat-label',label);
  E('strong',item,'club-stat-value',value);
  if(sub)E('small',item,'club-stat-sub',sub);
  return item;
}
function section(parent,label,title,cls=''){
  const box=E('section',parent,'insight-section '+cls);
  E('small',box,'insight-kicker',label);
  E('h3',box,'insight-title',title);
  return box;
}
const metrics=[
  {key:'attack',title:'Melhor ataque',label:'Gols marcados',val:t=>t.goalsFor,format:t=>t.goalsFor+' gols',rank:t=>t.goalsFor,sort:'desc'},
  {key:'defense',title:'Melhor defesa',label:'Gols sofridos',val:t=>t.goalsAgainst,format:t=>t.goalsAgainst+' gols',rank:t=>t.goalsAgainst,sort:'asc'},
  {key:'home',title:'Mais forte em casa',label:'Pontos por jogo como mandante',val:t=>t.home.games?t.home.points/t.home.games:0,format:t=>fmt(t.home.games?t.home.points/t.home.games:0,2)+' pts/j',rank:t=>t.home.games?t.home.points/t.home.games:0,sort:'desc'},
  {key:'away',title:'Mais forte fora',label:'Pontos por jogo como visitante',val:t=>t.away.games?t.away.points/t.away.games:0,format:t=>fmt(t.away.games?t.away.points/t.away.games:0,2)+' pts/j',rank:t=>t.away.games?t.away.points/t.away.games:0,sort:'desc'},
  {key:'form',title:'Melhor fase',label:'Pontos nos últimos 5 jogos',val:t=>t.lastFivePoints,format:t=>t.lastFivePoints+' de 15 pts',rank:t=>t.lastFivePoints,sort:'desc'},
  {key:'clean',title:'Mais jogos sem sofrer',label:'Jogos sem sofrer gols',val:t=>t.cleanSheets,format:t=>t.cleanSheets+' jogos',rank:t=>t.cleanSheets,sort:'desc'}
];
function ordered(all,metric){
  const m=metric||metrics[0];
  return [...all].sort((a,b)=>{
    const d=m.rank(a)-m.rank(b);
    return (m.sort==='asc'?d:-d)||(a.position??99)-(b.position??99);
  });
}
function renderRadar(anchor,matches,table,crest){
  const old=document.querySelector('#league-insights');
  if(old)old.remove();
  const all=scope.DLCStats.summary(matches,table).filter(t=>t.games>0);
  if(!anchor||!all.length)return;
  const wrap=section(null,'DADOS DA TEMPORADA 2026','Radar do Brasileirão','radar-section');
  wrap.id='league-insights';
  E('p',wrap,'insight-intro','Comparativos calculados a partir dos placares registrados. Selecione uma categoria para explorar o ranking.');
  const controls=E('div',wrap,'radar-metrics');
  const list=E('div',wrap,'radar-leaderboard');
  const topTitle=E('div',list,'radar-leaderboard-title');
  const listRows=E('div',list,'radar-rows');
  const buttons=[];
  function choose(metric){
    buttons.forEach(button=>button.setAttribute('aria-pressed',String(button.dataset.metric===metric.key)));
    topTitle.replaceChildren();
    E('div',topTitle,'radar-leaderboard-name','TOP 5 · '+metric.label);
    E('div',topTitle,'radar-leaderboard-hint','SÉRIE A 2026');
    listRows.replaceChildren();
    const sorted=ordered(all,metric);
    const vals=all.map(t=>metric.val(t));
    const highest=Math.max(...vals,0),lowest=Math.min(...vals);
    sorted.slice(0,5).forEach((team,i)=>{
      const row=E('div',listRows,'radar-row');
      E('strong',row,'radar-place',String(i+1).padStart(2,'0'));
      const detail=E('div',row,'radar-team');
      teamAnchor(detail,team.name,crest);
      const track=E('div',detail,'radar-progress');
      const fill=E('span',track,'radar-progress-fill');
      const normalized=metric.sort==='asc'
        ? (highest===lowest?100:20+80*(highest-metric.val(team))/(highest-lowest))
        : (highest===0?0:metric.val(team)/highest*100);
      fill.style.width=Math.max(0,Math.min(100,normalized))+'%';
      E('b',row,'radar-number',metric.format(team));
    });
  }
  for(const metric of metrics){
    const team=ordered(all,metric)[0];
    const btn=E('button',controls,'radar-metric');
    btn.type='button';btn.dataset.metric=metric.key;btn.setAttribute('aria-pressed','false');
    E('small',btn,'radar-label',metric.title);
    const entry=E('span',btn,'radar-main');E('span',entry,'radar-team-name',team.name);if(typeof crest==='function')crest(entry,team.name,25);
    E('strong',btn,'radar-value',metric.format(team));
    btn.addEventListener('click',()=>choose(metric));
    buttons.push(btn);
  }
  anchor.insertAdjacentElement('afterend',wrap);
  choose(metrics[0]);
}
function renderStandingsForm(table,matches,standings){
  if(!table)return;
  const all=scope.DLCStats.summary(matches,standings),byTeam=new Map(all.map(t=>[t.name,t]));
  const head=table.querySelector('thead tr');
  const body=table.querySelector('tbody');
  if(!head||!body)return;
  const old=head.querySelector('.form-col');if(old)old.remove();
  for(const tr of body.rows)for(const cell of [...tr.cells])if(cell.classList.contains('table-form'))cell.remove();
  E('th',head,'form-col','Últimos 5');
  for(const tr of body.rows){
    const name=tr.cells[1]?.textContent?.trim(),team=byTeam.get(name);
    const td=E('td',tr,'table-form');
    if(team)form(td,team.lastFive);
    else E('span',td,'form-empty','—');
  }
}
function sideLine(parent,label,data){
  const card=E('div',parent,'venue-card');
  E('small',card,'venue-title',label);
  const line=E('div',card,'venue-keyline');
  E('strong',line,'venue-points',data.points+' pts');
  E('span',line,'venue-games',data.games+' jogos');
  const bar=E('div',card,'venue-bar');
  E('i',bar,'venue-fill').style.width=Math.min(100,data.games?data.points/(data.games*3)*100:0)+'%';
  E('p',card,'venue-record',data.wins+'V · '+data.draws+'E · '+data.losses+'D');
  E('p',card,'venue-goals',data.goalsFor+' marcados · '+data.goalsAgainst+' sofridos');
}
function renderClub(area,name,matches,standings,crest){
  const stats=scope.DLCStats.summary(matches,standings).find(t=>t.name===name);
  if(!stats||stats.games===0)return;
  const sectionBox=section(area,'RAIO-X DO CLUBE','Temporada em números','club-insight');
  const top=E('div',sectionBox,'club-stats-grid');
  statCell(top,'Partidas',stats.games);
  statCell(top,'Aproveitamento',fmt(stats.successRate,0)+'%',stats.points+' pontos pelos placares');
  statCell(top,'Vitórias',stats.wins,stats.draws+' empates · '+stats.losses+' derrotas');
  statCell(top,'Gols marcados',stats.goalsFor,fmt(stats.goalsPerGame,2)+' por jogo');
  statCell(top,'Gols sofridos',stats.goalsAgainst,fmt(stats.concededPerGame,2)+' por jogo');
  statCell(top,'Saldo de gols',(stats.goalDifference>0?'+':'')+stats.goalDifference);
  statCell(top,'Jogos sem sofrer',stats.cleanSheets,pct(stats.cleanSheets,stats.games)+'% dos jogos');
  statCell(top,'Jogos com 3+ gols',stats.over25,pct(stats.over25,stats.games)+'% dos jogos');
  const bottom=E('div',sectionBox,'club-detail-bottom');
  const formBox=E('div',bottom,'club-lastfive');
  E('h4',formBox,null,'Últimos cinco jogos');
  form(formBox,stats.lastFive);
  const matchesBox=E('div',formBox,'club-form-matches');
  for(const game of [...stats.lastFive].reverse()){
    const line=E('a',matchesBox,'club-recent-match');
    line.href='#match/bra.1/br-'+slug(game.isHome?name:game.opponent)+'-'+slug(game.isHome?game.opponent:name);
    E('span',line,'club-recent-round','R'+game.round);
    E('span',line,'club-recent-result form-'+game.result,game.result);
    E('span',line,'club-recent-opponent',(game.isHome?'vs ':'@ ')+game.opponent);
    E('b',line,'club-recent-score',game.gf+' : '+game.ga);
  }
  const venues=E('div',bottom,'venue-grid');
  sideLine(venues,'MANDANTE',stats.home);
  sideLine(venues,'VISITANTE',stats.away);
  E('small',sectionBox,'insight-source','Fonte: placares registrados do Brasileirão 2026. Não inclui partidas futuras.');
}
function comparisonRow(parent,label,a,b,unit,format){
  const row=E('div',parent,'compare-row');
  E('span',row,'compare-value',format(a)+unit);
  E('span',row,'compare-label',label);
  E('span',row,'compare-value compare-value-right',format(b)+unit);
  const bands=E('div',row,'compare-bands');
  const max=Math.max(a,b,0);
  const left=E('div',bands,'compare-half compare-left');
  E('i',left,'compare-fill').style.width=(max?Math.max(0,a/max*100):0)+'%';
  const right=E('div',bands,'compare-half compare-right');
  E('i',right,'compare-fill').style.width=(max?Math.max(0,b/max*100):0)+'%';
}
function renderMatch(area,g,matches,standings,crest){
  const [round,leftName,rightName]=g;
  const all=scope.DLCStats.summary(matches,standings);
  const home=all.find(t=>t.name===leftName),away=all.find(t=>t.name===rightName);
  if(!home||!away)return;
  const card=section(area,'COMPARAÇÃO · BRASILEIRÃO 2026','Os números do confronto','match-insight');
  const teams=E('div',card,'compare-teams');
  const left=E('div',teams,'compare-team');teamAnchor(left,leftName,crest);form(left,home.lastFive);
  const right=E('div',teams,'compare-team compare-team-away');teamAnchor(right,rightName,crest);form(right,away.lastFive);
  const chart=E('div',card,'compare-chart');
  comparisonRow(chart,'Pontos somados',home.points,away.points,'',n=>String(n));
  comparisonRow(chart,'Gols por jogo',home.goalsPerGame,away.goalsPerGame,'',n=>fmt(n,2));
  comparisonRow(chart,'Aproveitamento',home.successRate,away.successRate,'%',n=>fmt(n,0));
  comparisonRow(chart,'Últimos cinco (pts)',home.lastFivePoints,away.lastFivePoints,'',n=>String(n));
  const h2h=scope.DLCStats.meetings(matches,leftName,rightName);
  const box=E('div',card,'h2h-box');
  E('h4',box,null,'Confrontos diretos no Brasileirão 2026');
  if(!h2h.length)E('p',box,'insight-muted','Não há encontro concluído registrado nesta temporada.');
  for(const game of h2h){
    const line=E('a',box,'h2h-line');line.href='#match/bra.1/br-'+slug(game[1])+'-'+slug(game[2]);
    E('span',line,null,'Rodada '+game[0]);
    E('b',line,null,game[1]+'  '+game[3]+' × '+game[4]+'  '+game[2]);
  }
  E('small',card,'insight-source','Comparação considera toda a campanha registrada até a última atualização, inclusive partidas posteriores a esta rodada, quando houver.');
}
function renderClubDirectory(area,clubs,matches,standings,crest){
  const byTeam=new Map(scope.DLCStats.summary(matches,standings).map(t=>[t.name,t]));
  const bar=E('div',area,'club-directory-toolbar');
  const search=E('input',bar,'club-directory-search');
  search.type='search';search.placeholder='Pesquisar clube…';
  search.setAttribute('aria-label','Pesquisar clube na Série A');
  const counter=E('span',bar,'club-directory-count');
  const grid=E('div',area,'club-directory-grid');
  const names=Object.keys(clubs).sort((a,b)=>(byTeam.get(a)?.position??99)-(byTeam.get(b)?.position??99));
  const items=[];
  for(const name of names){
    const st=byTeam.get(name);
    const card=E('a',grid,'club-directory-card');card.href=url(name);
    const crestHolder=E('span',card,'club-directory-crest');
    if(typeof crest==='function')crest(crestHolder,name,43);
    const middle=E('div',card,'club-directory-detail');
    E('span',middle,'club-directory-rank',st?.position?st.position+'º NA TABELA':'BRASILEIRÃO 2026');
    E('strong',middle,'club-directory-name',name);
    if(st)form(middle,st.lastFive);
    const right=E('div',card,'club-directory-points');
    E('b',right,null,st?(st.tablePoints??st.points):'—');
    E('small',right,null,'PONTOS');
    items.push({name,card});
  }
  function apply(){
    const q=slug(search.value).replace(/-$/,'');
    let shown=0;
    for(const item of items){
      const visible=slug(item.name).includes(q);
      item.card.hidden=!visible;if(visible)shown++;
    }
    counter.textContent=shown+' de '+items.length+' clubes';
  }
  search.addEventListener('input',apply);apply();
}
scope.DLCUI={renderRadar,renderStandingsForm,renderClub,renderMatch,renderClubDirectory};
})(window);
