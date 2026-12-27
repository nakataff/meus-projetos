/* DE LA CAL · Clubes, jogadores e artilharia das ligas além do Brasileirão.
 * Lê os arquivos de `ligas/`, gerados todo dia por sync_world.py.
 */
(function(scope){
"use strict";
const E=(tag,parent,cls,content)=>{const node=document.createElement(tag);if(cls)node.className=cls;if(content!==undefined&&content!==null)node.textContent=String(content);if(parent)parent.append(node);return node};
/* Quantos clubes a tabela destaca em cima e embaixo. */
const ZONES={"bra.2":[2,4],"uefa.champions":[8,12],"eng.1":[4,3],"esp.1":[4,3],"ita.1":[4,3]};
const season=code=>/^(uefa|eng|esp|ita)/.test(code)?"2026/27":"2026";
const short=date=>String(date||"").slice(0,5);
/* Mínimo de minutos para médias: 30% do máximo possível até aqui, em jogos inteiros. */
function leastMinutes(teams){
 const most=Math.max(0,...Object.values(teams).flatMap(t=>t.players.map(p=>p.minutes||0)));
 return Math.max(90,Math.min(900,Math.round(most*.3/90)*90));
}
function standingsOf(clubs){
 return clubs.filter(c=>c.position).sort((a,b)=>a.position-b.position).map(c=>[c.position,c.name,c.points]);
}
async function open(code,name,json){
 const data=await json("./ligas/"+code+".json"),least=leastMinutes(data.teams);
 const byName=new Map(data.clubs.map(c=>[c.name,c])),grouped=data.clubs.some(c=>c.group);
 const crest=(node,club,size=24)=>{
  const src=byName.get(club)?.logo,letters=()=>{const b=E("span",null,"crest-fallback",String(club).slice(0,3).toUpperCase());b.style.setProperty("--crest-size",size+"px");node.prepend(b)};
  if(!src)return letters();
  const img=E("img",null,"crest");img.width=img.height=size;img.alt="Escudo do "+club;img.loading="lazy";img.onerror=()=>{img.remove();letters()};img.src=src;node.prepend(img);
 };
 return {code,name,data:{...data,minMinutes:least,leagueName:name},crest,standings:grouped?[]:standingsOf(data.clubs),
  /* O que league-players-2026.js precisa para desenhar esta liga. */
  source:{code,minMinutes:least,zones:ZONES[code]||[0,0],data:async()=>data,groups:grouped?Object.fromEntries(data.clubs.map(c=>[c.name,c.group])):null,
   player:p=>"#player/"+code+"/"+p.espnId,club:t=>"#club/"+code+"/"+(byName.get(t.name)?.id||""),when:g=>short(g.date)}};
}
function updated(area,w){
 E("p",area,"pl-note","Dados da ESPN coletados em "+new Date(w.data.updatedAt).toLocaleString("pt-BR",{day:"2-digit",month:"2-digit",hour:"2-digit",minute:"2-digit",timeZone:"America/Sao_Paulo"})+". A coleta é diária.");
}
const renderClubs=(area,w)=>{scope.DLCLeaguePlayers.renderClubs(area,w.data.matches,w.standings,w.crest,w.source);updated(area,w)};
async function renderClub(area,w,id,json){
 const club=w.data.clubs.find(c=>c.id===id);if(!club){E("p",area,null,"Clube não encontrado nesta competição.");return}
 const title=E("h2",area,"club-page-name",club.name);w.crest(title,club.name,58);
 if(club.position)E("p",area,null,[club.group,club.position+"º lugar",club.points+" pontos em "+club.games+" jogos"].filter(Boolean).join(" · "));
 const box=E("div",area,"wd-date");
 scope.DLCUI.renderClub(box,club.name,w.data.matches,w.standings,w.crest,{when:g=>short(g.date),match:(_,g)=>"#match/"+w.code+"/"+g.event,source:"Fonte: placares da ESPN, "+w.name+" "+season(w.code)+"."+(w.source.groups?" Inclui as fases preliminares.":"")});
 scope.DLCRank.renderClubNumbers(area,w.data.clubs,club.name);
 E("h3",area,"pl-title wd-squad","Elenco na competição");
 await scope.DLCLeaguePlayers.renderSquad(area,json,w.crest,club.name,w.source);updated(area,w);
}
async function renderPlayer(area,w,id,json){
 const data=await scope.DLCPlayers.withPhotos(json,w.data);
 const entry=Object.entries(data.teams).find(([,t])=>t.players.some(p=>p.espnId===id));if(!entry||!area.isConnected)return false;
 const [team,row]=entry,player=row.players.find(p=>p.espnId===id),{image,stat,country}=scope.DLCPlayers,Lab=scope.DLCPlayerLab,Rank=scope.DLCRank;
 const section=E("section",area,"player-profile");
 E("a",section,"player-back","← Voltar ao "+team).href="#club/"+w.code+"/"+row.espnTeamId;
 const hero=E("div",section,"player-hero");image(hero,player,true);
 const info=E("div",hero,"player-hero-info");E("small",info,"players-eyebrow",w.name.toUpperCase()+" · "+season(w.code));E("h2",info,null,player.name);
 const tags=E("div",info,"player-tags");
 for(const t of [team,Lab.roleOf(player),player.number&&"Camisa "+player.number,player.age&&player.age+" anos",player.nationality&&country(player.nationality)].filter(Boolean))E("span",tags,null,t);
 const everyone=Object.values(data.teams).flatMap(t=>t.players),stats=E("div",section,"player-stats");
 const card=(label,field,detail)=>{
  const node=stat(stats,label,typeof player[field]==="number"?player[field].toLocaleString("pt-BR"):null,detail),spot=["goals","assists","saves"].includes(field)&&Rank.place(everyone,player,p=>p[field]);
  if(spot&&spot.value>0&&spot.place<=50)Rank.badge(node.querySelector("strong"),spot,label);
 };
 card("Partidas","games",(player.starts??0)+" como titular");card("Minutos","minutes");
 if(Lab.roleOf(player)==="Goleiro"){card("Defesas","saves");card("Gols sofridos","goalsConceded")}else{card("Gols","goals");card("Assistências","assists")}
 Lab.renderTable(section,player,data);
 const slot=E("div",section);
 json("./ligas/jogos-"+w.code+".json").then(file=>Lab.renderGames(slot,player,file,data.matches,w.crest,row.espnTeamId,{first:["Data",g=>short(g.date)],match:g=>"#match/"+w.code+"/"+g.event}))
  .catch(()=>E("p",slot,"players-empty","O jogo a jogo não carregou agora."));
 const foot=E("div",section,"player-provenance");updated(foot,w);
 if(player.photoInfo){const p=E("p",foot,"photo-credit","Foto: "),a=E("a",p,null,[player.photoInfo.author,player.photoInfo.license,player.photoInfo.source].filter(Boolean).join(" · "));a.href=player.photoInfo.page;a.target="_blank";a.rel="noopener noreferrer"}
 return true;
}
const linker=w=>{const ids=new Set(Object.values(w.data.teams).flatMap(t=>t.players.map(p=>p.espnId)));return id=>ids.has(id)?"#player/"+w.code+"/"+id:null};
scope.DLCWorld={open,renderClubs,renderClub,renderPlayer,updated,linker,leastMinutes,standingsOf};
})(typeof window==="undefined"?globalThis:window);
