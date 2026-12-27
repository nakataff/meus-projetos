/* DE LA CAL · Posição "#1" ao lado dos números, ligada ou desligada por quem lê,
 * e os números de jogo de cada clube comparados com os rivais.
 */
(function(scope){
"use strict";
const KEY="de-la-cal:rank";
const E=(tag,parent,cls,content)=>{const node=document.createElement(tag);if(cls)node.className=cls;if(content!==undefined&&content!==null)node.textContent=String(content);if(parent)parent.append(node);return node};
const n=v=>typeof v==="number"&&Number.isFinite(v)?v:null;
/* Colocação de um item na lista. Iguais dividem a colocação; `low` põe o menor na frente. */
function place(list,item,get,low=false){
 const value=item?n(get(item)):null;if(value===null)return null;
 const all=list.map(get).filter(v=>n(v)!==null);if(all.length<2)return null;
 return {place:1+all.filter(v=>low?v<value:v>value).length,of:all.length,value};
}
/* Em copa, quem caiu no começo jogou pouco demais para comparar. */
function eligible(teams){const most=Math.max(0,...teams.map(t=>t.games||0));return teams.filter(t=>t.games&&t.games>=most*.4)}
let on=true;
try{on=localStorage.getItem(KEY)!=="off"}catch{}
const apply=()=>{document.body.classList.toggle("rank-on",on);for(const b of document.querySelectorAll(".rk-toggle button"))b.setAttribute("aria-checked",String(on))};
function badge(parent,found,label){
 if(!found)return null;
 const node=E("span",parent,"rk"+(found.place===1?" rk-first":found.place<=3?" rk-top":""),"#"+found.place);
 node.title=label+": "+found.place+"º de "+found.of;return node;
}
function toggle(parent,hint){
 const box=E("div",parent,"rk-toggle"),b=E("button",box);b.type="button";b.setAttribute("role","switch");
 E("i",b,"rk-switch");E("span",b,null,"Mostrar posição #");
 E("small",box,null,hint);
 b.onclick=()=>{on=!on;try{localStorage.setItem(KEY,on?"on":"off")}catch{}apply()};
 apply();return box;
}
/* Totais do clube viram média por jogo, para comparar quem jogou mais com quem jogou menos. */
const game=(label,key,low=false)=>({label,low,digits:1,get:s=>n(s[key])!==null&&s.games?s[key]/s.games:null});
const plain=(label,key,extra)=>({label,digits:2,get:s=>n(s[key]),...extra});
const share=(label,hit,all)=>({label,digits:0,unit:"%",get:s=>{const den=all(s);return n(s[hit])!==null&&den>0?s[hit]/den*100:null}});
const GROUPS=[
 {title:"Ataque",rows:[plain("Gols esperados (xG)","xgPerGame"),game("Finalizações","shots"),game("Finalizações no gol","shotsOnTarget"),
  share("Finalizações que viram gol","goals",s=>s.shots),game("Grandes chances criadas","bigChances"),game("Escanteios","corners")]},
 {title:"Com a bola",rows:[plain("Posse de bola","possession",{digits:0,unit:"%"}),game("Passes certos","accuratePasses"),share("Acerto de passe","accuratePasses",s=>s.passes),
  game("Passes para finalização","keyPasses"),game("Cruzamentos certos","accurateCrosses"),game("Bolas longas certas","accurateLongBalls")]},
 {title:"Defesa",rows:[plain("xG sofrido","xgAgainstPerGame",{low:true}),game("Desarmes","tackles"),game("Interceptações","interceptions"),game("Recuperações de bola","recoveries"),
  game("Cortes","clearances"),share("Duelos ganhos","duelsWon",s=>s.duelsWon+s.duelsLost),game("Defesas do goleiro","saves")]},
 {title:"Disciplina",rows:[game("Faltas cometidas","fouls",true),game("Cartões amarelos","yellowCards",true),plain("Cartões vermelhos","redCards",{digits:0,low:true,total:true}),game("Impedimentos","offsides",true)]}
];
/* Linhas de um clube com valor e colocação; o que a fonte não tem para a liga fica de fora. */
function clubRows(clubs,name){
 const list=eligible(clubs.map(c=>({...c.stats,name:c.name}))),me=clubs.find(c=>c.name===name)?.stats;
 if(!me?.games)return [];
 return GROUPS.map(g=>({title:g.title,rows:g.rows.filter(m=>list.some(s=>m.get(s)>0)).map(metric=>({metric,value:metric.get(me),found:place(list,me,metric.get,metric.low)})).filter(r=>r.value!==null)})).filter(g=>g.rows.length);
}
function renderClubNumbers(area,clubs,name){
 const groups=clubRows(clubs||[],name);if(!groups.length)return;
 const box=E("section",area,"insight-section rk-club");
 E("small",box,"insight-kicker","COMO O TIME JOGA");E("h3",box,"insight-title","Números por jogo");
 toggle(box,"Em gols e chances sofridos, faltas e cartões, #1 é quem tem menos");
 const grid=E("div",box,"lab-groups");
 for(const g of groups){
  const card=E("div",grid,"lab-group");E("h4",card,null,g.title);
  for(const {metric,value,found} of g.rows){
   const line=E("div",card,"lab-row rk-row");E("span",line,"lab-label",metric.label+(metric.total?" (total)":""));
   E("b",line,"lab-value",value.toLocaleString("pt-BR",{minimumFractionDigits:metric.digits,maximumFractionDigits:metric.digits})+(metric.unit||""));
   const track=E("div",line,"lab-track");
   if(found){const good=(found.of-found.place)/(found.of-1);const fill=E("i",track,"lab-"+(good>=.7?"high":good>=.35?"mid":"low"));fill.style.width=Math.max(4,good*100)+"%"}
   badge(line,found,metric.label);
  }
 }
 E("small",box,"insight-source","Fonte: ESPN. A barra mostra a colocação entre os clubes da competição.");
}
scope.DLCRank={place,eligible,badge,toggle,clubRows,renderClubNumbers};
})(typeof window==="undefined"?globalThis:window);
