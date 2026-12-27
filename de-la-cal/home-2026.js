/* DE LA CAL · Página principal e cartão de placar.
 * O cartão é o mesmo na página principal, no calendário e na ficha do clube.
 */
(function(scope){
"use strict";
const E=(tag,parent,cls,content)=>{
 const node=document.createElement(tag);if(cls)node.className=cls;
 if(content!==undefined&&content!==null)node.textContent=String(content);
 if(parent)parent.append(node);return node;
};
const TZ="America/Sao_Paulo";
const whole=v=>v===null||v===undefined||v===""||!Number.isInteger(Number(v))?null:Number(v);

/* Resultado para o mandante: "V", "E", "D", ou null enquanto o jogo não acabou.
 * Nos mata-matas a fonte marca o vencedor mesmo com placar igual (pênaltis). */
function outcome(game){
 const h=whole(game.home.score),a=whole(game.away.score);
 if(game.state!=="post"||h===null||a===null)return null;
 if(h!==a)return h>a?"V":"D";
 if(game.home.winner)return "V";
 if(game.away.winner)return "D";
 return "E";
}
const FLIP={V:"D",E:"E",D:"V"},WORD={V:"Venceu",E:"Empatou",D:"Perdeu"};

/* Linha do arquivo do Brasileirão: [rodada, casa, fora, gols, gols, "dd/mm/aaaa hh:mm", id]. */
function fromArchive(row,href){
 const [,home,away,h,a,date]=row,m=/^(\d\d)\/(\d\d)\/(\d{4}) (\d\d:\d\d)/.exec(date||"");
 return {home:{name:home,score:h},away:{name:away,score:a},state:h===null?"pre":"post",
  date:m?new Date(`${m[3]}-${m[2]}-${m[1]}T${m[4]}:00-03:00`):null,href};
}
function fromEspn(event,href){
 const c=event.competitions?.[0];if(!c)return null;
 const type=event.status?.type||{},state=type.state||"pre";
 // Adiado ou cancelado chega como "post" e sem disputa: não é resultado.
 const off={STATUS_POSTPONED:"Adiado",STATUS_CANCELED:"Cancelado",STATUS_ABANDONED:"Interrompido"}[type.name];
 const side=where=>{
  const t=c.competitors?.find(x=>x.homeAway===where),logo=t?.team?.logo||"";
  return {name:t?.team?.shortDisplayName||t?.team?.displayName||"A definir",
   logo:/^https:\/\//.test(logo)?logo:null,score:state==="pre"||off?null:whole(t?.score),
   winner:t?.winner===true,pens:whole(t?.shootoutScore)};
 };
 return {home:side("home"),away:side("away"),state:off?"off":state,
  note:off||(state==="in"?"Ao vivo"+(type.name==="STATUS_HALFTIME"?" · intervalo":event.status.displayClock?" · "+event.status.displayClock:""):null),
  date:new Date(event.date),href};
}
function when(date,dayOnly){
 if(!date)return "Data a definir";
 const day=date.toLocaleDateString("pt-BR",{timeZone:TZ,weekday:"short",day:"2-digit",month:"2-digit"}).replace(".","");
 if(dayOnly)return day;
 return day+" · "+date.toLocaleTimeString("pt-BR",{timeZone:TZ,hour:"2-digit",minute:"2-digit"});
}
function card(parent,game,crest){
 const node=E(game.href?"a":"div",parent,"sc sc-"+game.state);if(game.href)node.href=game.href;
 const result=outcome(game),top=E("span",node,"sc-top");
 E("span",top,null,when(game.date,game.dayOnly));
 if(game.note)E("b",top,"sc-note",game.note);
 for(const [team,mine] of [[game.home,result],[game.away,result&&FLIP[result]]]){
  const row=E("span",node,"sc-row"+(mine?" sc-"+mine:""));
  const badge=E("span",row,"sc-crest");
  if(team.logo){const img=E("img",badge);img.src=team.logo;img.alt="";img.loading="lazy";img.onerror=()=>img.remove()}
  else if(crest&&team.logo===undefined)crest(badge,team.name,30);
  const label=E("span",row,"sc-team");
  E("strong",label,null,team.name);
  if(mine)E("small",label,null,WORD[mine]+(team.pens!==null&&team.pens!==undefined?" nos pênaltis ("+team.pens+")":""));
  if(team.score!==null&&team.score!==undefined)E("b",row,"sc-score",team.score);
 }
 return node;
}
function grid(parent,games,crest){
 const box=E("div",parent,"sc-grid");
 for(const game of games)card(box,game,crest);
 return box;
}
/* A rodada em destaque é a mais recente com algum jogo encerrado. */
const currentRound=matches=>Math.max(1,...matches.filter(g=>g[3]!==null).map(g=>g[0]));

function renderHero(box,data,crest){
 const [first,second]=data.table,over=data.matches.every(g=>g[3]!==null);
 const gap=Number(first[2])-Number(second[2]);
 box.replaceChildren();
 const text=E("div",box,"hm-hero-text");
 E("span",text,"hm-eyebrow","Brasileirão 2026"+(over?" · Temporada encerrada":""));
 E("h1",text,null,first[1]+(over?" é o campeão.":" lidera o Brasileirão."));
 E("p",text,null,first[2]+" pontos em "+first[3]+" jogos, "+(gap?gap+" a mais que o segundo colocado, "+second[1]+".":"empatado em pontos com "+second[1]+"."));
 const stats=E("dl",text,"hm-stats");
 for(const [label,value] of [["Vitórias",first[4]],["Empates",first[5]],["Derrotas",first[6]],["Saldo de gols",first[7]]]){
  const cell=E("div",stats);E("dt",cell,null,label);E("dd",cell,null,value);
 }
 crest(E("div",box,"hm-hero-crest"),first[1],168);
}
function renderRound(box,matches,crest,hrefOf,start){
 let round=start??currentRound(matches);
 function draw(){
  box.replaceChildren();
  const head=E("div",box,"hm-head");E("h2",head,null,"Rodada "+round);
  const tools=E("div",head,"hm-tools");
  for(const [step,sign,label] of [[-1,"‹","Rodada anterior"],[1,"›","Próxima rodada"]]){
   const b=E("button",tools,"hm-step",sign);b.type="button";b.setAttribute("aria-label",label);
   b.disabled=round+step<1||round+step>38;
   b.onclick=()=>{round+=step;draw();const again=box.querySelectorAll(".hm-step")[step<0?0:1];(again.disabled?box.querySelector(".hm-step:not(:disabled)"):again).focus()};
  }
  E("a",tools,"hm-link","Todas as rodadas").href="#calendar/bra.1/";
  const games=matches.filter(g=>g[0]===round).map(g=>fromArchive(g,hrefOf(g)));
  games.sort((a,b)=>(a.date??Infinity)-(b.date??Infinity));
  grid(box,games,crest).classList.add("sc-round");
 }
 draw();
 return ()=>round;
}
/* Escolhe até `limit` jogos: ao vivo primeiro, depois os mais próximos de agora. */
function pick(games,now,limit){
 const far=g=>g.state==="in"?-1:Math.abs(g.date-now);
 return [...games].sort((a,b)=>far(a)-far(b)).slice(0,limit).sort((a,b)=>a.date-b.date);
}
/* `load(código)` devolve os jogos da competição na janela da página principal. */
async function renderWorld(box,leagues,load,isCurrent){
 if(!box.children.length)E("p",box,"hm-muted","Carregando jogos…");
 const found=await Promise.all(leagues.map(async([code,name])=>{
  try{return {code,name,games:await load(code)}}catch{return {code,name,games:null}}
 }));
 if(!isCurrent())return;
 box.replaceChildren();
 const list=(label,items)=>{
  if(!items.length)return;
  const line=E("p",box,"hm-idle",label+" ");
  for(const l of items)E("a",line,null,l.name).href="#calendar/"+l.code+"/";
 };
 for(const l of found.filter(x=>x.games?.length)){
  const part=E("section",box,"hm-league"),head=E("div",part,"hm-league-head");
  E("h3",head,null,l.name);E("a",head,"hm-more","Ver calendário").href="#calendar/"+l.code+"/";
  grid(part,pick(l.games,Date.now(),10));
 }
 list("Sem jogos nestes dias:",found.filter(x=>x.games&&!x.games.length));
 list("Sem resposta da fonte agora:",found.filter(x=>!x.games));
}
scope.DLCHome={outcome,fromArchive,fromEspn,currentRound,pick,card,grid,renderHero,renderRound,renderWorld};
})(typeof window==="undefined"?globalThis:window);
