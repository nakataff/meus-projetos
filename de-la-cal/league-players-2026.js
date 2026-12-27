/* DE LA CAL · Liga 2026 — Ranking completo dos jogadores.
 * Única leitura do JSON consolidado, sem API externa por visitante.
 */
(function(scope){
"use strict";
const E=(tag,parent,cls,content)=>{const node=document.createElement(tag);if(cls)node.className=cls;if(content!==undefined&&content!==null)node.textContent=String(content);if(parent)parent.append(node);return node};
const normalize=s=>String(s||"").normalize("NFD").replace(/[\u0300-\u036f]/g,"").toLowerCase().replace(/[^a-z0-9]+/g,"-");
const value=v=>v===null||v===undefined||v===""?"—":typeof v==="number"&&!Number.isInteger(v)?v.toLocaleString("pt-BR",{minimumFractionDigits:1,maximumFractionDigits:1}):String(v);
const position=p=>{
 const s=String(p||"").toLowerCase();
 if(/goalkeeper|goleiro/.test(s))return "Goleiro";
 if(/defender|zagueiro|lateral/.test(s))return "Defensor";
 if(/midfielder|volante|meia/.test(s))return "Meio-campista";
 if(/forward|atacante|ponta|striker/.test(s))return "Atacante";
 return "Sem posição";
};
const sum=p=>typeof p.goals==="number"&&typeof p.assists==="number"?p.goals+p.assists:null;
const defs=[
 ["goals","Gols","goals"],
 ["assists","Assistências","assists"],
 ["involvements","Participações em gol","involvements"],
 ["xg","xG (gols esperados)","xg"],
 ["xa","xA (assistências esperadas)","xa"],
 ["games","Partidas","games"],
 ["minutes","Minutos","minutes"],
 ["shots","Finalizações","shots"],
 ["shotsOnTarget","Chutes no alvo","shotsOnTarget"],
 ["saves","Defesas dos goleiros","saves"],
 ["tackles","Desarmes","tackles"],
 ["interceptions","Interceptações","interceptions"],
 ["totalPasses","Passes tentados","totalPasses"],
 ["accuratePasses","Passes certos","accuratePasses"],
 ["keyPasses","Passes para finalização","keyPasses"],
 ["bigChancesCreated","Grandes chances criadas","bigChancesCreated"],
 ["accurateCrosses","Cruzamentos certos","accurateCrosses"],
 ["touches","Toques na bola","touches"],
 ["touchesInBox","Toques na área rival","touchesInBox"],
 ["progressiveCarries","Conduções progressivas","progressiveCarries"],
 ["duelsWon","Duelos ganhos","duelsWon"],
 ["recoveries","Recuperações de bola","recoveries"],
 ["clearances","Cortes","clearances"],
 ["foulsSuffered","Faltas sofridas","foulsSuffered"],
 ["yellowCards","Cartões amarelos","yellowCards"],
 ["bigChanceSaves","Defesas em grandes chances","bigChanceSaves"]
];
const measure=(p,m)=>m==="involvements"?sum(p):p[m];
const sortBy=(data,metric)=>[...data].sort((a,b)=>{
 const A=measure(a,metric),B=measure(b,metric);
 return (typeof B==="number"?B:-1)-(typeof A==="number"?A:-1)
  ||a.name.localeCompare(b.name,"pt-BR");
});
function makePhoto(holder,p){
 const src=scope.DLCPlayers.sized(p.photo,false)|| (p.espnId?"https://a.espncdn.com/i/headshots/soccer/players/full/"+encodeURIComponent(p.espnId)+".png":null);
 if(!src){E("span",holder,"league-avatar",p.name[0]);return}
 const img=E("img",holder);img.src=src;img.alt="";img.loading="lazy";
 img.onerror=()=>{img.remove();E("span",holder,"league-avatar",p.name[0])};
}
async function render(area,json,crest){
 const wrap=E("section",area,"league-players");
 const head=E("div",wrap,"league-players-head");
 E("small",head,"players-eyebrow","BRASILEIRÃO SÉRIE A · 2026");
 E("h3",head,null,"Estatísticas de jogadores");
 const desc=E("p",head,"league-players-description","Carregando o banco de dados dos 20 clubes...");
 const summary=E("div",wrap,"league-players-summary");
 const tools=E("div",wrap,"league-players-controls");
 const search=E("input",tools,"league-players-search");search.type="search";search.placeholder="Nome do jogador";search.setAttribute("aria-label","Buscar jogador");
 const teams=E("select",tools,"league-players-select");teams.add(new Option("Todos os clubes","all"));
 const metrics=E("select",tools,"league-players-select");
 for(const [id,label] of defs)metrics.add(new Option(label,id));
 const positions=E("select",tools,"league-players-select");
 for(const [id,label] of [["all","Todas as posições"],["Goleiro","Goleiros"],["Defensor","Defensores"],["Meio-campista","Meias"],["Atacante","Atacantes"]])positions.add(new Option(label,id));
 const hint=E("p",wrap,"league-players-hint","Números de 2026 fornecidos pela ESPN. xG e xA são calculados pelo DE LA CAL a partir de cada chute.");
 const list=E("div",wrap,"league-players-results");
 const foot=E("div",wrap,"league-players-footer");
 let records=[],limit=40;
 function refresh(){
  const q=normalize(search.value),team=teams.value||"all",pos=positions.value||"all",metric=metrics.value||"goals";
  let filtered=records.filter(p=>(!q||scope.DLCPlayers.searchableName(p.club,p).includes(q))&&(team==="all"||p.club===team)&&(pos==="all"||position(p.position)===pos));
  filtered=sortBy(filtered,metric);
  list.replaceChildren();foot.replaceChildren();
  if(!filtered.length){E("p",list,"players-empty","Nenhum atleta corresponde aos filtros.");return}
  const visible=filtered.slice(0,limit);
  for(let i=0;i<visible.length;i++){
   const p=visible[i],href=scope.DLCPlayers.playerURL(p.club,p.name);
   const row=E("a",list,"league-player-row");row.href=href;
   E("span",row,"league-player-rank",String(i+1).padStart(2,"0"));
   const pic=E("span",row,"league-player-photo");makePhoto(pic,p);
   const who=E("span",row,"league-player-who");
   E("strong",who,null,p.name);E("small",who,null,p.club+" · "+position(p.position));
   const v=E("strong",row,"league-player-stat",value(measure(p,metric)));
   const sub=E("span",row,"league-player-data");
   E("small",sub,null,(p.games??"—")+" J");E("small",sub,null,(p.goals??"—")+" G");E("small",sub,null,(p.assists??"—")+" A");
   E("span",row,"league-player-arrow","↗");
  }
  E("small",foot,"league-players-count","Exibindo "+visible.length+" de "+filtered.length+" jogadores");
  if(visible.length<filtered.length){
   const more=E("button",foot,"league-players-more","Mostrar mais jogadores");
   more.type="button";more.onclick=()=>{limit+=40;refresh()};
  }
 }
 try{
  const data=await scope.DLCPlayers.withPhotos(json,await json("./player-stats-2026.json"));
  const entries=Object.entries(data?.teams||{});
  if(!entries.length)throw Error("Cache sem equipes");
  for(const [club,info] of entries){
   if(!info?.players?.length)continue;
   teams.add(new Option(club,club));
   for(const p of info.players){
    if(!p.name||!p.espnId||!(Number(p.games)>0))continue;
    records.push({...p,club});
   }
  }
  if(!records.length)throw Error("Cache sem jogadores");
  desc.textContent=records.length+" atletas de "+entries.length+" clubes • Temporada 2026 • Fonte: ESPN";
  const leaderTypes=[["goals","Artilheiro"],["assists","Líder em assistências"],["saves","Mais defesas"]];
  for(const [metric,label] of leaderTypes){
   const list=sortBy(records.filter(p=>metric!=="saves"||position(p.position)==="Goleiro"),metric);
   const p=list.find(p=>typeof measure(p,metric)==="number");if(!p)continue;
   const card=E("a",summary,"league-players-leader");card.href=scope.DLCPlayers.playerURL(p.club,p.name);
   E("small",card,null,label);
   E("strong",card,null,p.name);
   E("span",card,null,p.club+" · "+value(measure(p,metric))+" "+(metric==="goals"?"gols":metric==="assists"?"assistências":"defesas"));
  }
  for(const elem of [search,teams,metrics,positions]){
   elem.addEventListener(elem===search?"input":"change",()=>{limit=40;refresh()});
  }
  refresh();
 }catch(e){
  desc.textContent="Não foi possível carregar o banco completo agora.";
  E("p",list,"players-empty","Confira o arquivo local de estatísticas ou tente atualizar a página.");
 }
}
scope.DLCLeaguePlayers={render};
})(window);
