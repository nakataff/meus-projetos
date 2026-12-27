/* DE LA CAL · Ficha completa do jogador.
 * Total ou por 90 minutos, comparação com a mesma posição e jogo a jogo.
 * Tudo é calculado dos números da ESPN já salvos; nada é estimado.
 */
(function(scope){
"use strict";
const MIN_MINUTES=450,MIN_ATTEMPTS=10;
const E=(tag,parent,cls,content)=>{
 const node=document.createElement(tag);if(cls)node.className=cls;
 if(content!==undefined&&content!==null)node.textContent=String(content);
 if(parent)parent.append(node);return node;
};
const floor=data=>data?.minMinutes||MIN_MINUTES;
const n=v=>typeof v==="number"&&Number.isFinite(v)?v:null;
const c=(label,key,low=false)=>({label,low,total:p=>n(p[key])});
// Lances raros ou ambíguos: mostram o número, mas não entram na comparação.
const rare=(label,key)=>({...c(label,key),rare:true});
// Taxas só valem com um mínimo de tentativas, para 1 em 1 não virar 100%.
const rate=(label,hit,all)=>({label,rate:true,total:p=>{
 const den=typeof all==="function"?all(p):n(p[all]);
 return n(p[hit])!==null&&den>=MIN_ATTEMPTS?p[hit]/den*100:null;
}});
const dec=(metric,digits=1)=>({...metric,digits});
const duels=p=>n(p.duelsWon)!==null&&n(p.duelsLost)!==null?p.duelsWon+p.duelsLost:null;
const GROUPS=[
 {id:"goal",title:"Goleiro",only:"Goleiro",rows:[
  c("Defesas","saves"),rate("Aproveitamento nas defesas","saves",p=>n(p.saves)!==null&&n(p.goalsConceded)!==null?p.saves+p.goalsConceded:null),
  c("Gols sofridos","goalsConceded",true),c("Jogos sem sofrer gol","cleanSheets"),
  c("Defesas em grandes chances","bigChanceSaves"),rare("Pênaltis defendidos","penaltiesSaved"),
  c("Cruzamentos agarrados","crossesCaught"),c("Socos na bola","punches")]},
 {id:"attack",title:"Ataque",skip:"Goleiro",rows:[
  c("Gols","goals"),dec(c("xG (gols esperados)","xg")),
  dec({label:"Gols acima do esperado",signed:true,total:p=>n(p.goals)!==null&&n(p.xg)!==null?p.goals-p.xg:null}),
  dec({label:"xG por finalização",mean:true,total:p=>n(p.xg)!==null&&n(p.shots)>=MIN_ATTEMPTS?p.xg/p.shots:null},2),
  c("Finalizações","shots"),c("Finalizações no gol","shotsOnTarget"),
  rare("Finalizações bloqueadas","blockedShots"),rate("Finalizações no gol (%)","shotsOnTarget","shots"),rate("Finalizações que viram gol","goals","shots"),
  c("Gols de cabeça","headedGoals"),rare("Gols de pênalti","penaltyGoals"),rare("Bolas na trave","woodwork"),
  c("Grandes chances perdidas","bigChancesMissed",true),c("Toques na área rival","touchesInBox")]},
 {id:"create",title:"Criação e passe",rows:[
  c("Assistências","assists"),dec(c("xA (assistências esperadas)","xa")),c("Passes para finalização","keyPasses"),c("Grandes chances criadas","bigChancesCreated"),
  c("Passes certos","accuratePasses"),rate("Acerto de passe","accuratePasses","totalPasses"),
  c("Bolas longas certas","accurateLongBalls"),rate("Acerto de bola longa","accurateLongBalls","longBalls"),
  c("Cruzamentos certos","accurateCrosses"),rate("Acerto de cruzamento","accurateCrosses","crosses")]},
 {id:"ball",title:"Com a bola",rows:[
  c("Toques na bola","touches"),c("Conduções progressivas","progressiveCarries"),
  c("Faltas sofridas","foulsSuffered"),c("Impedimentos","offsides",true)]},
 {id:"defend",title:"Defesa",rows:[
  c("Desarmes","tackles"),rate("Desarmes certos","tacklesWon","tackles"),c("Interceptações","interceptions"),
  c("Recuperações de bola","recoveries"),c("Cortes","clearances"),
  c("Duelos ganhos","duelsWon"),rate("Duelos ganhos (%)","duelsWon",duels)]},
 {id:"cards",title:"Disciplina",rows:[
  c("Faltas cometidas","foulsCommitted",true),c("Cartões amarelos","yellowCards",true),rare("Cartões vermelhos","redCards")]}
];
const PLURAL={Goleiro:"goleiros",Zagueiro:"zagueiros",Lateral:"laterais",Defensor:"defensores","Meio-campista":"meio-campistas",Atacante:"atacantes"};
function roleOf(p){
 const v=String(p.role||p.position||"").toLowerCase();
 if(/goalkeeper|goleiro/.test(v))return "Goleiro";
 if(v==="centre-back")return "Zagueiro";
 if(v==="full-back")return "Lateral";
 if(/defen/.test(v))return "Defensor";
 if(/midfield|meio/.test(v))return "Meio-campista";
 if(/forward|atacante/.test(v))return "Atacante";
 return null;
}
const DEFENDERS=["Zagueiro","Lateral","Defensor"];
const everyone=data=>Object.values(data?.teams||{}).flatMap(t=>t.players||[]);
function peers(data,player){
 const role=roleOf(player);if(!role)return [];
 return everyone(data).filter(p=>{
  const other=roleOf(p);
  return n(p.minutes)>=floor(data)&&(role==="Defensor"?DEFENDERS.includes(other):other===role);
 });
}
// Valor usado na comparação: taxas como estão, contagens por 90 minutos.
function per90(metric,p){
 const v=metric.total(p);
 if(v===null||metric.rate||metric.mean)return v;
 return n(p.minutes)>0?v*90/p.minutes:null;
}
function percentile(metric,player,pool,least=MIN_MINUTES){
 if(metric.rare||!(n(player.minutes)>=least))return null;
 const own=per90(metric,player);if(own===null||(own===0&&!metric.low&&!metric.signed))return null;
 const others=pool.filter(p=>p.espnId!==player.espnId).map(p=>per90(metric,p)).filter(v=>v!==null);
 if(others.length<8)return null;
 // Empates contam meio ponto, para um zero comum a todos não parecer mau resultado.
 const better=others.filter(v=>metric.low?v>own:v<own).length,ties=others.filter(v=>v===own).length;
 return Math.round((better+ties/2)/others.length*100);
}
/* Colocação na liga: total entre todos; por 90 minutos e taxas, só entre quem jogou o mínimo. */
function leaguePlace(metric,player,data,mode){
 const Rank=scope.DLCRank;if(!Rank||metric.low||metric.rare)return null;
 const total=mode==="total"&&!metric.rate&&!metric.mean,list=everyone(data).filter(p=>total||n(p.minutes)>=floor(data));
 const found=Rank.place(list,player,p=>total?metric.total(p):per90(metric,p));
 return found&&found.place<=50&&(metric.signed||found.value>0)?found:null;
}
function groupsFor(player){
 const role=roleOf(player);
 return GROUPS.filter(g=>(!g.only||g.only===role)&&g.skip!==role);
}
function analyse(data,player){
 const pool=peers(data,player);
 return groupsFor(player).map(g=>({...g,rows:g.rows.map(m=>({
  metric:m,label:m.label,total:m.total(player),p90:per90(m,player),pct:percentile(m,player,pool,floor(data))
 })).filter(r=>r.total!==null)})).filter(g=>g.rows.length);
}
const show=(row,mode)=>{
 const {metric}=row,v=metric.rate||metric.mean||mode==="total"?row.total:row.p90;
 if(v===null)return "—";
 if(row.metric.rate)return Math.round(v)+"%";
 const sign=metric.signed&&v>0?"+":"";
 if(metric.digits&&(mode==="total"||metric.mean))return sign+v.toLocaleString("pt-BR",{minimumFractionDigits:metric.digits,maximumFractionDigits:metric.digits});
 return sign+(mode==="total"?v.toLocaleString("pt-BR"):v.toLocaleString("pt-BR",{minimumFractionDigits:2,maximumFractionDigits:2}));
};
const level=pct=>pct>=75?"high":pct>=40?"mid":"low";

function renderTable(parent,player,data){
 const pool=peers(data,player),groups=analyse(data,player),plural=PLURAL[roleOf(player)]||"jogadores";
 const least=floor(data),enough=n(player.minutes)>=least&&pool.length>8;
 const best=groups.filter(g=>g.id!=="cards").flatMap(g=>g.rows).filter(r=>r.pct>=80&&r.total>0&&!r.metric.low)
  .sort((a,b)=>b.pct-a.pct).slice(0,4);
 if(best.length){
  const box=E("div",parent,"lab-best");E("h3",box,null,"Onde ele se destaca");
  const row=E("div",box,"lab-best-row");
  for(const r of best){
   const card=E("div",row,"lab-best-card");E("strong",card,null,r.label);
   E("span",card,null,"Melhor que "+r.pct+"% dos "+plural);
  }
 }
 const box=E("section",parent,"lab"),head=E("div",box,"lab-head"),copy=E("div",head);
 E("h3",copy,null,"Todos os números");
 E("p",copy,null,enough
  ?"A barra compara, por 90 minutos, com os "+plural+" que jogaram pelo menos "+least+" minutos na "+(data.leagueName||"Série A")+". Em faltas, cartões e gols sofridos, menos é melhor."
  :"Jogou menos de "+least+" minutos, por isso ainda não entra na comparação com a posição.");
 if(n(player.xg)!==null)E("p",copy,null,"xG é a chance de cada finalização virar gol, somada. O DE LA CAL calcula com a posição e o tipo de cada chute, por isso pode diferir um pouco de outros sites.");
 const toggle=E("div",head,"lab-toggle");toggle.setAttribute("role","group");toggle.setAttribute("aria-label","Como mostrar os números");
 scope.DLCRank?.toggle(box,"Compara com todos os jogadores da competição, até o 50º");
 const grid=E("div",box,"lab-groups"),buttons=[];
 function draw(mode){
  for(const b of buttons)b.setAttribute("aria-pressed",String(b.dataset.mode===mode));
  grid.replaceChildren();
  for(const g of groups){
   const card=E("div",grid,"lab-group");E("h4",card,null,g.title);
   for(const r of g.rows){
    const line=E("div",card,"lab-row");
    scope.DLCRank?.badge(E("span",line,"lab-label",r.label),leaguePlace(r.metric,player,data,mode),r.label);E("b",line,"lab-value",show(r,mode));
    if(!enough)continue;
    const track=E("div",line,"lab-track");
    if(r.pct===null){track.classList.add("lab-track-empty");E("small",line,"lab-pct","—");continue}
    const fill=E("i",track,"lab-"+level(r.pct));fill.style.width=Math.max(r.pct,2)+"%";
    const tag=E("small",line,"lab-pct",r.pct+"%");tag.title="Melhor que "+r.pct+"% dos "+plural;
   }
  }
 }
 for(const [mode,label] of [["total","Total"],["p90","Por 90 min"]]){
  const b=E("button",toggle,null,label);b.type="button";b.dataset.mode=mode;b.onclick=()=>draw(mode);buttons.push(b);
 }
 draw("total");
}
function gameLog(file,pid,matches,team=null){
 const at=Object.fromEntries((file?.columns||[]).map((k,i)=>[k,i]));
 const byId=new Map((matches||[]).filter(m=>m[6]).map(m=>[m[6],m]));
 return (file?.players?.[pid]||[]).filter(row=>!team||row[at.team]===team).map(row=>{
  const m=byId.get(row[at.event]);if(!m)return null;
  const home=row[at.home]===1,get=k=>row[at[k]]??null;
  return {round:m[0],date:m[5],opponent:home?m[2]:m[1],club:home?m[1]:m[2],home,gf:home?m[3]:m[4],ga:home?m[4]:m[3],
   homeName:m[1],awayName:m[2],event:m[6],starter:row[at.starter]===1,minutes:get("minutes"),goals:get("totalGoals"),assists:get("goalAssists"),
   shots:get("totalShots"),xg:get("xg"),onTarget:get("shotsOnTarget"),yellow:get("yellowCards"),red:get("redCards"),saves:get("saves")};
 }).filter(Boolean).reverse();
}
const slug=s=>String(s).normalize("NFD").replace(/[\u0300-\u036f]/g,"").toLowerCase().replace(/[^a-z0-9]+/g,"-");
const BRAZIL={first:["Rod.",g=>g.round],match:g=>"#match/bra.1/br-"+slug(g.homeName)+"-"+slug(g.awayName)};
/* `team` separa dois atletas que dividem o mesmo código na ESPN. */
function renderGames(parent,player,file,matches,crest,team=null,from=BRAZIL){
 const games=gameLog(file,String(player.espnId),matches,player.shared?team:null);if(!games.length)return;
 const keeper=roleOf(player)==="Goleiro";
 const box=E("section",parent,"lab-games");E("h3",box,null,"Jogo a jogo");
 const wrap=E("div",box,"lab-games-wrap");wrap.tabIndex=0;wrap.setAttribute("role","region");wrap.setAttribute("aria-label","Jogo a jogo de "+player.name);
 const table=E("table",wrap),head=E("tr",E("thead",table));
 const cols=[from.first,["Adversário",null],["Placar",null],["Min.",g=>g.minutes===null?"—":g.minutes+"'"],
  ...(keeper?[["Defesas",g=>g.saves]]:[["Gols",g=>g.goals],["Assist.",g=>g.assists],["Finaliz.",g=>g.shots],["xG",g=>g.xg===null?"—":g.xg.toLocaleString("pt-BR",{minimumFractionDigits:2,maximumFractionDigits:2})],["No gol",g=>g.onTarget]]),
  ["Cartões",null]];
 for(const [label] of cols)E("th",head,null,label);
 const body=E("tbody",table);
 function rows(list){
  body.replaceChildren();
  for(const g of list){
   const tr=E("tr",body);
   for(const [label,read] of cols){
    const td=E("td",tr);
    if(label==="Adversário"){
     const a=E("a",td,"lab-rival",g.opponent);a.href=from.match(g);
     crest?.(a,g.opponent,22);E("small",td,null,(g.home?"em casa":"fora")+(g.starter?"":" · saiu do banco"));
    }else if(label==="Placar"){
     E("b",td,"lab-result lab-"+(g.gf>g.ga?"win":g.gf<g.ga?"loss":"draw"),g.gf+" × "+g.ga);
    }else if(label==="Cartões"){
     if(g.red)E("i",td,"lab-card lab-card-red").title="Cartão vermelho";
     else if(g.yellow)E("i",td,"lab-card lab-card-yellow").title="Cartão amarelo";
     else td.textContent="–";
    }else{const v=read(g);td.textContent=v??"—";if(v&&["Gols","Assist."].includes(label))td.className="lab-hit"}
   }
  }
 }
 rows(games.slice(0,10));
 if(games.length>10){
  const more=E("button",box,"lab-more","Ver os "+games.length+" jogos");more.type="button";
  more.onclick=()=>{rows(games);more.remove()};
 }
}
scope.DLCPlayerLab={renderTable,renderGames,roleOf,analyse,percentile,gameLog,peers};
})(typeof window==="undefined"?globalThis:window);
