/* DE LA CAL · Artilharia, jogadores e clubes de cada liga (Brasileirão por padrão).
 * Lê só os arquivos do próprio site, sem API externa por visitante.
 */
(function(scope){
"use strict";
const E=(tag,parent,cls,content)=>{const node=document.createElement(tag);if(cls)node.className=cls;if(content!==undefined&&content!==null)node.textContent=String(content);if(parent)parent.append(node);return node};
const normalize=s=>String(s||"").normalize("NFD").replace(/[\u0300-\u036f]/g,"").toLowerCase().replace(/[^a-z0-9]+/g,"-");
const POSITIONS=[["Goleiro","Goleiros",/goalkeeper|goleiro/],["Defensor","Defensores",/defender|zagueiro|lateral/],
 ["Meio-campista","Meio-campistas",/midfielder|volante|meia/],["Atacante","Atacantes",/forward|atacante|ponta|striker/]];
const position=p=>POSITIONS.find(x=>x[2].test(String(p||"").toLowerCase()))?.[0]||"Sem posição";
const num=v=>typeof v==="number"&&Number.isFinite(v)?v:null;
const add=(a,b)=>num(a)===null||num(b)===null?null:a+b;
/* Liga em exibição. As outras chegam prontas de world-2026.js, com os mesmos campos. */
const BRAZIL={code:"bra.1",minMinutes:900,zones:[4,4],data:json=>json("./player-stats-2026.json"),
 player:p=>scope.DLCPlayers.playerURL(p.club,p.name),club:t=>"#club/bra.1/"+normalize(t.name),when:g=>"Rodada "+g.round};
let league=BRAZIL;
/* A ESPN às vezes junta dois atletas de mesmo nome: acima de 38 jogos, o total não é de uma pessoa só. */
const ROUNDS=38,played=p=>num(p.games)===null?[]:[p.games+(p.games===1?" jogo":" jogos")];
const per90=(v,p)=>num(v)===null||!(p.minutes>=league.minMinutes)?null:v/p.minutes*90;
const field=(id,label,unit,extra)=>({id,label,unit,get:p=>num(p[id]),...extra});
const keeper={only:p=>position(p.position)==="Goleiro"};
/* Grupos da página de jogadores; `more` só aparece no ranking completo. */
const GROUPS=[
 {title:"Ataque",main:[field("goals","Gols","gols"),field("xg","xG (gols esperados)","xG",{digits:1}),field("shotsOnTarget","Finalizações no gol","no gol")],
  more:[{id:"involvements",label:"Participações em gol",unit:"participações",get:p=>add(p.goals,p.assists)},{id:"goals90",label:"Gols por 90 minutos",unit:"por 90 min",digits:2,get:p=>per90(p.goals,p),note:()=>"Só entra quem jogou pelo menos "+league.minMinutes+" minutos."},field("shots","Finalizações","finalizações"),field("touchesInBox","Toques na área rival","toques")]},
 {title:"Criação",main:[field("assists","Assistências","assistências"),field("keyPasses","Passes para finalização","passes"),field("bigChancesCreated","Grandes chances criadas","chances")],
  more:[field("xa","xA (assistências esperadas)","xA",{digits:1}),field("accurateCrosses","Cruzamentos certos","cruzamentos")]},
 {title:"Com a bola",main:[field("accuratePasses","Passes certos","passes"),field("progressiveCarries","Conduções progressivas","conduções"),field("foulsSuffered","Faltas sofridas","faltas")],
  more:[field("touches","Toques na bola","toques"),field("totalPasses","Passes tentados","passes")]},
 {title:"Defesa",main:[field("tackles","Desarmes","desarmes"),field("interceptions","Interceptações","interceptações"),field("recoveries","Recuperações de bola","recuperações")],
  more:[field("clearances","Cortes","cortes"),field("duelsWon","Duelos ganhos","duelos")]},
 {title:"Goleiros",main:[field("saves","Defesas","defesas",keeper),field("cleanSheets","Jogos sem sofrer gol","jogos",keeper),field("bigChanceSaves","Defesas em grandes chances","defesas",keeper)],more:[]},
 {title:"Outros",main:[],more:[field("games","Partidas","jogos"),field("minutes","Minutos","minutos"),field("yellowCards","Cartões amarelos","amarelos"),field("redCards","Cartões vermelhos","vermelhos")]}
];
const METRICS=new Map(GROUPS.flatMap(g=>[...g.main,...g.more]).map(m=>[m.id,m]));
const show=(m,v)=>v.toLocaleString("pt-BR",{minimumFractionDigits:m.digits||0,maximumFractionDigits:m.digits||0});

/* Lista do maior para o menor; valores iguais dividem a mesma colocação. */
function rank(records,metric){
 const rows=records.filter(p=>!metric.only||metric.only(p)).map(p=>({p,v:metric.get(p)})).filter(r=>r.v!==null&&r.v>0)
  .sort((a,b)=>b.v-a.v||(a.p.minutes??0)-(b.p.minutes??0)||a.p.name.localeCompare(b.p.name,"pt-BR"));
 let place=0;
 rows.forEach((r,i)=>{if(!i||show(metric,r.v)!==show(metric,rows[i-1].v))place=i+1;r.place=place});
 return rows;
}
async function load(json,from){
 const data=await scope.DLCPlayers.withPhotos(json,await from.data(json));
 const records=Object.entries(data?.teams||{}).flatMap(([club,info])=>(info.players||[])
  .filter(p=>p.name&&p.espnId&&Number(p.games)>0).map(p=>({...p,club,...(p.games>ROUNDS?{games:null,minutes:null}:{})})));
 if(!records.length)throw Error("Sem jogadores");
 return records;
}
function photo(parent,p,crest,cls=""){
 const box=E("span",parent,"pl-photo "+cls),letter=()=>box.classList.add("pl-letter");
 box.dataset.letter=p.name[0];
 const src=scope.DLCPlayers.sized(p.photo,cls==="pl-photo-big")||"https://a.espncdn.com/i/headshots/soccer/players/full/"+encodeURIComponent(p.espnId)+".png";
 const img=E("img",box);img.alt="";img.loading="lazy";img.onerror=()=>{img.remove();letter()};img.src=src;
 crest(E("span",box,"pl-crest"),p.club,cls==="pl-photo-big"?30:20);
 return box;
}
const href=p=>league.player(p);
function row(parent,r,metric,top,crest,context){
 const node=E("a",parent,"pl-row");node.href=href(r.p);
 E("span",node,"pl-place",r.place+"º");photo(node,r.p,crest);
 const who=E("span",node,"pl-who");
 E("strong",who,null,r.p.name);E("small",who,null,context(r.p));
 const bar=E("span",node,"pl-bar");E("i",bar).style.width=Math.max(2,r.v/top*100)+"%";
 E("b",node,"pl-value",show(metric,r.v));
 return node;
}
const basic=p=>[p.club,position(p.position),...played(p)].join(" · ");
function rows(parent,list,metric,crest,context,size=25,above=[]){
 const box=E("div",parent,"pl-list"),foot=E("div",parent,"pl-foot");let limit=0;
 const top=(above[0]||list[0])?.v||1,skip=above.length;
 function more(){
  for(const r of list.slice(limit,limit+size))row(box,r,metric,top,crest,context);
  limit+=size;foot.replaceChildren();
  E("small",foot,null,Math.min(limit,list.length)+skip+" de "+(list.length+skip)+" jogadores");
  if(limit<list.length){const b=E("button",foot,"pl-more","Mostrar mais");b.type="button";b.onclick=more}
 }
 if(list.length)more();else E("p",box,"pl-empty","Nenhum jogador com esses filtros.");
}
function tabs(parent,label,items,current,choose){
 const bar=E("div",parent,"pl-tabs");bar.setAttribute("role","group");bar.setAttribute("aria-label",label);
 for(const [id,name] of items){
  const b=E("button",bar,null,name);b.type="button";b.setAttribute("aria-pressed",String(id===current));
  b.onclick=()=>{for(const x of bar.children)x.setAttribute("aria-pressed",String(x===b));choose(id)};
 }
}
/* Frase curta que explica o número de cada um na artilharia. */
function scorerLine(metric){
 return p=>{
  const parts=[p.club,...played(p)];
  if(metric.id==="goals"&&p.goals){
   if(p.minutes)parts.push("1 gol a cada "+Math.round(p.minutes/p.goals)+" min");
   if(p.penaltyGoals)parts.push(p.penaltyGoals+" de pênalti");
  }else if(metric.id==="assists"&&num(p.keyPasses)!==null)parts.push(p.keyPasses+" passes para finalização");
  else if(metric.id==="involvements")parts.push(p.goals+" gols e "+p.assists+" assistências");
  else if(metric.id==="goals90")parts.push(p.goals+" gols");
  else if(metric.id==="xg"&&num(p.goals)!==null)parts.push("fez "+p.goals+(p.goals===1?" gol":" gols"));
  return parts.join(" · ");
 };
}
async function renderScorers(area,json,crest,from=BRAZIL){
 const records=await load(json,from);if(!area.isConnected)return;
 league=from;
 const holder=E("div",null,"pl-scorers");
 function draw(id){
  const metric=METRICS.get(id),list=rank(records,metric),line=scorerLine(metric);
  holder.replaceChildren();
  if(metric.note)E("p",holder,"pl-note",metric.note());
  const podium=E("div",holder,"pl-podium");
  list.slice(0,3).forEach((r,i)=>{
   const card=E("a",podium,"pl-step pl-step-"+(i+1));card.href=href(r.p);
   E("span",card,"pl-place",r.place+"º");photo(card,r.p,crest,"pl-photo-big");
   const text=E("span",card,"pl-step-text");
   E("strong",text,null,r.p.name);E("small",text,null,line(r.p));
   const v=E("span",card,"pl-step-value");E("b",v,null,show(metric,r.v));E("small",v,null,metric.unit);
  });
  if(list.length>3)rows(E("div",holder),list.slice(3),metric,crest,line,17,list.slice(0,3));
 }
 tabs(area,"Ranking",[["goals","Gols"],["assists","Assistências"],["involvements","Gols + assistências"],["goals90","Gols por 90 min"],["xg","xG"]],"goals",draw);
 area.append(holder);draw("goals");
}
function searchBox(parent){
 const input=E("input",parent,"pl-search");input.type="search";input.placeholder="Buscar jogador pelo nome";input.setAttribute("aria-label","Buscar jogador pelo nome");
 return input;
}
function overview(area,records,crest){
 const search=searchBox(area),found=E("div",area,"pl-found"),body=E("div",area);
 search.oninput=()=>{
  const q=normalize(search.value).replace(/^-|-$/g,"");found.replaceChildren();body.hidden=q.length>1;if(!body.hidden)return;
  const hits=records.filter(p=>scope.DLCPlayers.searchableName(p.club,p).includes(q)).sort((a,b)=>b.minutes-a.minutes);
  if(!hits.length)E("p",found,"pl-empty","Nenhum jogador com esse nome.");
  const list=E("div",found,"pl-list");
  for(const p of hits.slice(0,30)){
   const node=E("a",list,"pl-row pl-row-found");node.href=href(p);photo(node,p,crest);
   const who=E("span",node,"pl-who");E("strong",who,null,p.name);E("small",who,null,basic(p));
   E("small",node,"pl-sum",(p.goals??0)+" G · "+(p.assists??0)+" A");
  }
 };
 for(const group of GROUPS.filter(g=>g.main.length)){
  const part=E("section",body,"pl-group");E("h3",part,null,group.title);
  const grid=E("div",part,"pl-leaders");
  for(const metric of group.main){
   const list=rank(records,metric),card=E("div",grid,"pl-leader");
   const head=E("div",card,"pl-leader-head");E("h4",head,null,metric.label);
   const all=E("a",head,null,"Ver todos");all.href="#players/"+league.code+"/"+metric.id;all.setAttribute("aria-label","Ver ranking de "+metric.label);
   list.slice(0,3).forEach((r,i)=>{
    const node=E("a",card,"pl-mini"+(i?"":" pl-mini-first"));node.href=href(r.p);
    photo(node,r.p,crest);
    const who=E("span",node,"pl-who");E("strong",who,null,r.p.name);E("small",who,null,r.p.club);
    E("b",node,"pl-value",show(metric,r.v));
   });
  }
 }
}
function ranking(area,records,crest,metric){
 E("a",area,"pl-back","← Todas as estatísticas").href="#players/"+league.code+"/";
 const bar=E("div",area,"pl-filters"),pick=(label,fill)=>{const s=E("select",bar);s.setAttribute("aria-label",label);fill(s);return s};
 const metrics=pick("Estatística",s=>{for(const g of GROUPS){const o=E("optgroup",s);o.label=g.title;for(const m of [...g.main,...g.more])o.append(new Option(m.label,m.id,false,m.id===metric.id))}});
 metrics.onchange=()=>{location.hash="#players/"+league.code+"/"+metrics.value};
 const club=pick("Clube",s=>{s.add(new Option("Todos os clubes",""));for(const c of [...new Set(records.map(p=>p.club))].sort((a,b)=>a.localeCompare(b,"pt-BR")))s.add(new Option(c,c))});
 const pos=pick("Posição",s=>{s.add(new Option("Todas as posições",""));for(const [id,label] of POSITIONS)s.add(new Option(label,id))});
 E("h3",area,"pl-title",metric.label);if(metric.note)E("p",area,"pl-note",metric.note());
 const holder=E("div",area);
 const draw=()=>{holder.replaceChildren();rows(holder,rank(records.filter(p=>(!club.value||p.club===club.value)&&(!pos.value||position(p.position)===pos.value)),metric),metric,crest,basic)};
 club.onchange=pos.onchange=draw;draw();
}
async function render(area,json,crest,id="",from=BRAZIL){
 const records=await load(json,from),metric=METRICS.get(id);if(!area.isConnected)return;
 league=from;
 if(metric)ranking(area,records,crest,metric);else overview(area,records,crest);
 E("p",area,"pl-note","Números da ESPN. xG e xA são calculados pelo DE LA CAL a partir de cada chute.");
}
/* Clubes: a mesma lista reordenada pela pergunta que interessa. */
const rate=x=>x.games?x.points/x.games:0,two=v=>v.toLocaleString("pt-BR",{minimumFractionDigits:2,maximumFractionDigits:2});
const ORDERS=[
 ["position","Classificação",t=>-(t.position??99),t=>(t.tablePoints??t.points)+" pts",t=>t.wins+"V "+t.draws+"E "+t.losses+"D"],
 ["form","Melhor fase",t=>t.lastFivePoints,t=>t.lastFivePoints+" de 15",()=>"pontos nos últimos 5 jogos"],
 ["attack","Mais gols",t=>t.goalsFor,t=>t.goalsFor+" gols",t=>two(t.goalsPerGame)+" por jogo"],
 ["defense","Melhor defesa",t=>-t.goalsAgainst,t=>t.goalsAgainst+" sofridos",t=>t.cleanSheets+" jogos sem sofrer gol"],
 ["home","Em casa",t=>rate(t.home),t=>t.home.points+" pts",t=>t.home.wins+"V "+t.home.draws+"E "+t.home.losses+"D em casa"],
 ["away","Fora de casa",t=>rate(t.away),t=>t.away.points+" pts",t=>t.away.wins+"V "+t.away.draws+"E "+t.away.losses+"D fora"]
];
/* Copa com grupos não tem uma classificação só: a primeira ordem vira a de pontos. */
const GROUPED=["position","Mais pontos",t=>t.points,t=>t.points+" pts",t=>[t.group,t.wins+"V "+t.draws+"E "+t.losses+"D"].filter(Boolean).join(" · ")];
function renderClubs(area,matches,standings,crest,from=BRAZIL){
 league=from;
 const orders=from.groups?[GROUPED,...ORDERS.slice(1)]:ORDERS,[up,down]=from.zones;
 const teams=scope.DLCStats.summary(matches,standings).filter(t=>from.groups?t.games:t.position).map(t=>({...t,group:from.groups?.[t.name]}));
 const grid=E("div",null,"cl-grid");
 function draw(id){
  const [,,score,value,detail]=orders.find(o=>o[0]===id);
  const list=[...teams].sort((a,b)=>score(b)-score(a)||(a.position??99)-(b.position??99));
  const all=list.map(score),max=Math.max(...all),min=Math.min(...all);
  grid.replaceChildren();let place=0;
  list.forEach((t,i)=>{
   if(!i||score(t)!==score(list[i-1]))place=i+1;
   const zone=id!=="position"?"":t.position<=up?" cl-top":t.position>teams.length-down?" cl-down":"";
   const card=E("a",grid,"cl-card"+zone);card.href=from.club(t);
   E("span",card,"pl-place",place+"º");crest(E("span",card,"cl-crest"),t.name,44);
   const who=E("span",card,"cl-who");E("strong",who,null,t.name);E("small",who,null,detail(t));
   const right=E("span",card,"cl-right");E("b",right,null,value(t));
   const form=E("span",right,"form-list");
   for(const g of t.lastFive){const f=E("span",form,"form-token form-"+g.result,g.result);f.title=from.when(g)+" · "+g.opponent+" · "+g.gf+" × "+g.ga}
   const bar=E("span",card,"pl-bar");E("i",bar).style.width=(max===min?100:8+92*(score(t)-min)/(max-min))+"%";
  });
 }
 tabs(area,"Ordenar clubes",orders.map(o=>[o[0],o[1]]),"position",draw);
 area.append(grid);draw("position");
}
/* Elenco de um clube, por posição e do que mais jogou ao que menos jogou. */
async function renderSquad(area,json,crest,club,from){
 const records=(await load(json,from)).filter(p=>p.club===club);if(!area.isConnected||!records.length)return;
 league=from;
 for(const [id,label] of [...POSITIONS,["Sem posição","Outros"]]){
  const list=records.filter(p=>position(p.position)===id).sort((a,b)=>(b.minutes??0)-(a.minutes??0));if(!list.length)continue;
  const part=E("section",area,"pl-group");E("h3",part,null,label);
  const box=E("div",part,"pl-list");
  for(const p of list){
   const node=E("a",box,"pl-row pl-row-found");node.href=href(p);photo(node,p,crest);
   const who=E("span",node,"pl-who");E("strong",who,null,p.name);
   E("small",who,null,[...played(p),...(p.minutes?[p.minutes.toLocaleString("pt-BR")+" min"]:[])].join(" · "));
   E("small",node,"pl-sum",id==="Goleiro"?(p.saves??0)+" defesas":(p.goals??0)+" G · "+(p.assists??0)+" A");
  }
 }
}
scope.DLCLeaguePlayers={render,renderScorers,renderClubs,renderSquad,rank,METRICS};
})(typeof window==="undefined"?globalThis:window);
