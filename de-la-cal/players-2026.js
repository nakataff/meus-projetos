/* DE LA CAL — elenco e fichas individuais 2026.
   Dados locais primeiro; enriquecimento ESPN sob demanda, sem inventar estatísticas. */
(function(scope){
"use strict";
const season=2026;
const cache={club:new Map(),remote:null,extra:null};
const el=(tag,parent,cls,value)=>{
 const n=document.createElement(tag);if(cls)n.className=cls;
 if(value!==undefined&&value!==null)n.textContent=String(value);
 if(parent)parent.append(n);return n;
};
const key=value=>String(value||"").normalize("NFD").replace(/[\u0300-\u036f]/g,"").toLowerCase().replace(/[^a-z0-9]+/g,"-").replace(/^-|-$/g,"");
const aliases={
 "jorge-carrascal":"carrascal","giorgian-de-arrascaeta":"arrascaeta",
 "giorgian-arrascaeta":"arrascaeta","everton-cebolinha":"everton",
 "gonzalo-plata":"plata","leo-ortiz":"leo-ortiz","jose-pedro":"pedro",
 "gabriel-barbosa":"gabriel","gabriel-gabigol":"gabriel",
 "luiz-araujo":"luiz-araujo","matheus-pereira":"matheus-pereira",
 "pedro-guilherme":"pedro"
};
function canonical(name){const slug=key(name);return aliases[slug]||slug}
const playerURL=(team,name)=>"#player/bra.1/"+key(team)+"--"+key(name);
const value=v=>v===0||v===0.0?"0":v===undefined||v===null||v===""?"—":String(v);
const number=v=>{
 if(v===null||v===undefined||v==="")return null;
 if(typeof v==="number")return Number.isFinite(v)?v:null;
 if(typeof v==="string"&&/^\d+(?:\.\d+)?$/.test(v.trim()))return Number(v);
 return null;
};
const posLabel=value=>{
 const x=typeof value==="object"?(value?.displayName||value?.name||value?.abbreviation):value;
 const v=String(x||"").toLowerCase();
 if(!v)return "Posição não informada";
 if(v==="g"||/goalkeeper|goleiro|keeper/.test(v))return "Goleiro";
 if(v==="d"||/defender|zagueiro|lateral|defensor|back/.test(v))return "Defensor";
 if(v==="m"||/midfielder|volante|meia|meio/.test(v))return "Meio-campista";
 if(v==="f"||/forward|atacante|ponta|striker/.test(v))return "Atacante";
 return String(x);
};
const safePhoto=(url)=>{
 if(typeof url!=="string"||!/^https:\/\//i.test(url))return null;
 return url;
};
/* Junta as fotos gratuitas já conferidas (sync_photos.py) às fichas. */
async function withPhotos(json,data){
 const file=await json("./player-photos-2026.json").catch(()=>null);
 if(file)for(const team of Object.values(data?.teams||{}))for(const p of team.players||[]){
  const found=file.photos?.[p.espnId];if(found){p.photo=found.url;p.photoInfo=found}
 }
 return data;
}
// A TheSportsDB serve a mesma imagem em tamanhos menores.
const sized=(url,large)=>url&&url.startsWith("https://r2.thesportsdb.com/")?url+(large?"/medium":"/small"):url;
function image(parent,player,large=false){
 const wrap=el("div",parent,large?"player-photo player-photo-lg":"player-photo");
 const src=safePhoto(sized(player.photo,large) || (player.espnId?"https://a.espncdn.com/i/headshots/soccer/players/full/"+encodeURIComponent(player.espnId)+".png":null));
 if(src){const img=el("img",wrap);img.src=src;img.alt="Foto de "+player.name;img.loading="lazy";
  img.onerror=()=>{img.remove();if(!wrap.querySelector(".player-avatar"))el("span",wrap,"player-avatar",player.name?.slice(0,1)||"?")};
 }else el("span",wrap,"player-avatar",player.name?.slice(0,1)||"?");
 return wrap;
}
function stat(parent,label,val,detail){
 const card=el("div",parent,"player-stat");
 el("small",card,null,label);el("strong",card,null,value(val));
 if(detail)el("span",card,null,detail);
 return card;
}
function flattenRoster(payload){
 const groups=Array.isArray(payload?.athletes)?payload.athletes:[];
 return groups.flatMap(group=>Array.isArray(group?.items)?group.items:[group])
  .filter(a=>a&&a.id&&a.displayName);
}
function matchRoster(player,roster){
 const k=canonical(player.name);
 // 1: exact / registered alias; 2: explicit shortName, never fuzzy surname-only guess.
 return roster.find(p=>[p.displayName,p.shortName,p.fullName,p.name].some(x=>x&&canonical(x)===k))||null;
}
function parseStatPayload(data){
 const cats=data?.splits?.categories||data?.categories||data?.splits?.[0]?.categories||[];
 const stats=cats.flatMap(x=>Array.isArray(x?.stats)?x.stats:[]);
 const names={};
 for(const x of stats){const n=key(x.name||x.abbreviation||x.displayName);if(n&&names[n]===undefined){
  const v=number(x.value??x.displayValue);if(v!==null)names[n]=v;
 }}
 const lookup=(...namesList)=>{for(const n of namesList){const v=names[key(n)];if(v!==undefined)return v}return null};
 const parsed={
  games:lookup("appearances","gamesPlayed","gamesAppeared","totalAppearances"),
  starts:lookup("starts","gamesStarted","startingXI"),
  minutes:lookup("minutes","minutesPlayed","totalMinutes"),
  goals:lookup("totalGoals","goals"),
  assists:lookup("goalAssists","assists"),
  shots:lookup("totalShots","shots"),
  shotsOnTarget:lookup("shotsOnTarget"),
  yellowCards:lookup("yellowCards"),
  redCards:lookup("redCards"),
  saves:lookup("saves","totalSaves")
 };
 return Object.values(parsed).some(n=>n!==null)?parsed:null;
}
// Identidade canônica: quando existe a ficha completa da ESPN, não mistura nomes
// do arquivo resumido de artilheiros no mesmo elenco.
const NAME_ALIASES={
 "Palmeiras":{"flaco-lopez":"jose-manuel-lopez","arias":"jhon-arias","giay":"agustin-giay","piquerez":"joaquin-piquerez"},
 "Athletico-PR":{"viveros":"kevin-viveros","mendoza":"stiven-mendoza","vargas":"kerwin-vargas","esquivel":"lucas-esquivel","benavidez":"gaston-benavidez"},
 "Vitória":{"tarzia":"diego-tarzia","baralhas":"gabriel-baralhas","britez":"emanuel-britez"},
 "Corinthians":{"garro":"rodrigo-garro","angileri":"fabrizio-angileri","labyad":"zakaria-labyad","kaio-cesar":"kaio"},
 "Santos":{"barreal":"alvaro-barreal","rollheiser":"benjamin-rollheiser","oliva":"christian-oliva","miguelito":"miguel-terceros"},
 "Fluminense":{"savarino":"jefferson-savarino","canobbio":"agustin-canobbio","cano":"german-cano"},
 "Internacional":{"bernabei":"alexander-bernabei","alerrandro":"alerrando"},
 "Vasco":{"lescano":"alan-lescano","puma-rodriguez":"jose-luis-rodriguez"},
 "Remo":{"galeano":"antonio-galeano"},
 "Bragantino":{"eric-ramires":"eric-ramires"},
 "Grêmio":{"pavon":"cristian-pavon"},
 "Botafogo":{"montoro":"alvaro-montoro"}
};
function matchSaved(team,basePlayer,saved){
 const alias=NAME_ALIASES[team]?.[key(basePlayer.name)];
 const target=alias||canonical(basePlayer.name);
 const exact=saved.find(p=>canonical(p.name)===target);
 if(exact)return exact;
 // Apelidos que correspondem a um sobrenome único, sem supor em caso ambíguo.
 const tokens=key(basePlayer.name).split("-").filter(Boolean);
 if(tokens.length!==1||tokens[0].length<5)return null;
 const candidates=saved.filter(p=>key(p.name).split("-").includes(tokens[0]));
 return candidates.length===1?candidates[0]:null;
}
function playerPool(team,base,extra){
 const roster=cache.club.get(team)||[];
 const source=extra?.teams?.[team]?.players||[];
 const saved=source.filter(p=>p.name && number(p.games)!==null && number(p.games)>0);
 const old=base?.players||[];
 if(saved.length){
  const players=saved.map(p=>({...p,club:team,origin:"espn"}));
  for(const p of old){
   const entry=matchSaved(team,p,players);
   if(entry && !entry.photo && p.photo)entry.photo=p.photo;
   // Não substitui gols ESPN pelos valores de outra fonte.
  }
  const seen=new Set();
  return players.filter(p=>{
   const id=p.espnId?"id:"+p.espnId:"name:"+canonical(p.name);
   if(seen.has(id))return false;seen.add(id);return true;
  });
 }
 const players=old.map(p=>({...p,club:team,origin:"archive"}));
 for(const a of roster){
  const target=players.find(p=>[a.displayName,a.shortName,a.fullName].some(n=>n && canonical(n)===canonical(p.name)));
  const meta={
   espnId:String(a.id),position:posLabel(a.position),
   number:a.jersey||null,age:a.age||null,nationality:a.citizenship||null,
   photo:a.headshot?.href||null
  };
  if(target){
   for(const [field,v] of Object.entries(meta)){
    if(v!==null && (field!=="photo"||!target.photo))target[field]=v;
   }
  }else players.push({name:a.displayName,club:team,origin:"roster",...meta});
 }
 const seen=new Set();
 return players.filter(p=>{const k=canonical(p.name);if(seen.has(k))return false;seen.add(k);return true});
}
function searchableName(team,player){
 const own=key(player?.name||"");
 const aliases=Object.entries(NAME_ALIASES[team]||{})
  .filter(([,official])=>official===own)
  .map(([nickname])=>nickname);
 return [own,...aliases].join(" ");
}
function findBySlug(team,slug,players){
 const direct=players.find(p=>key(p.name)===slug);
 if(direct)return direct;
 const alias=NAME_ALIASES[team]?.[slug];
 if(alias)return players.find(p=>key(p.name)===alias)||null;
 // Links criados quando o site usava apenas o nome curto.
 const token=slug.split("-");if(token.length!==1||slug.length<5)return null;
 const candidates=players.filter(p=>key(p.name).split("-").includes(slug));
 return candidates.length===1?candidates[0]:null;
}
const COUNTRIES={"Germany":"Alemanha","Norway":"Noruega","Belgium":"Bélgica","Morocco":"Marrocos","Senegal":"Senegal","Croatia":"Croácia","Austria":"Áustria","Switzerland":"Suíça","Serbia":"Sérvia","Ivory Coast":"Costa do Marfim","Nigeria":"Nigéria","Türkiye":"Turquia","Sweden":"Suécia","Scotland":"Escócia","USA":"Estados Unidos","Greece":"Grécia","Slovakia":"Eslováquia","Czechia":"Tchéquia","Poland":"Polônia","Japan":"Japão","Ukraine":"Ucrânia","Canada":"Canadá","Ghana":"Gana","Cameroon":"Camarões","Slovenia":"Eslovênia","Algeria":"Argélia","Wales":"País de Gales","Georgia":"Geórgia","Hungary":"Hungria","Mali":"Mali","Panama":"Panamá","Albania":"Albânia","Iceland":"Islândia","Kosovo":"Kosovo","Republic of Ireland":"Irlanda","Bosnia and Herzegovina":"Bósnia e Herzegovina","Romania":"Romênia","Guinea-Bissau":"Guiné-Bissau","Dominican Republic":"República Dominicana","Congo DR":"RD Congo","Montenegro":"Montenegro","Australia":"Austrália","Guinea":"Guiné","Jamaica":"Jamaica","Azerbaijan":"Azerbaijão","Gambia":"Gâmbia","Gabon":"Gabão","South Korea":"Coreia do Sul","Russia":"Rússia","Northern Ireland":"Irlanda do Norte","Egypt":"Egito","Armenia":"Armênia","Israel":"Israel","Indonesia":"Indonésia","Cape Verde Islands":"Cabo Verde","Uzbekistan":"Uzbequistão","North Macedonia":"Macedônia do Norte","Zambia":"Zâmbia","Togo":"Togo","Mauritania":"Mauritânia","Bulgaria":"Bulgária","Suriname":"Suriname","Finland":"Finlândia","Guadeloupe":"Guadalupe","Burkina Faso":"Burkina Faso","New Zealand":"Nova Zelândia","Mozambique":"Moçambique","Haiti":"Haiti","South Africa":"África do Sul","Curaçao":"Curaçao","Niger":"Níger","Equatorial Guinea":"Guiné Equatorial","Lithuania":"Lituânia","Kenya":"Quênia","Nicaragua":"Nicarágua","Syria":"Síria","Palestine":"Palestina","Honduras":"Honduras","Libya":"Líbia","Saudi Arabia":"Arábia Saudita","Kazakhstan":"Cazaquistão","Rwanda":"Ruanda","Tunisia":"Tunísia","Brazil":"Brasil","Argentina":"Argentina","Uruguay":"Uruguai","Colombia":"Colômbia","Paraguay":"Paraguai","Ecuador":"Equador","Chile":"Chile","Venezuela":"Venezuela","Peru":"Peru","Bolivia":"Bolívia","Portugal":"Portugal","Spain":"Espanha","Italy":"Itália","Netherlands":"Holanda","France":"França","England":"Inglaterra","Mexico":"México","Costa Rica":"Costa Rica","Angola":"Angola","Denmark":"Dinamarca"};
function hasValue(v){return v!==null&&v!==undefined&&v!==""}
async function loadExtras(json){
 if(cache.extra!==null)return cache.extra;
 // O JSON estático é a fonte principal. O espelho no GitHub é uma contingência.
 const sources=[
  "./player-stats-2026.json",
  "https://raw.githubusercontent.com/nakataff/meus-projetos/main/de-la-cal/player-stats-2026.json"
 ];
 for(const url of sources){
  try{
   const x=await json(url);
   if(x?.season===2026 && Object.keys(x.teams||{}).length>=15){
    cache.extra=await withPhotos(json,x);return cache.extra;
   }
  }catch(e){/* tentar outro espelho */}
 }
 cache.extra={teams:{}};return cache.extra;
}
async function loadRoster(team,teamLoader,json){
 if(cache.club.has(team))return cache.club.get(team);
 try{
  const teams=await teamLoader();
  const name=key(team);
  const replacements={"athletico-pr":"athletico-paranaense","atletico-mg":"atletico-mineiro","bragantino":"red-bull-bragantino","vasco":"vasco-da-gama"};
  const t=teams.find(a=>key(a.displayName)===name || key(a.shortDisplayName)===name ||
   key(a.displayName)===replacements[name]||key(a.shortDisplayName)===replacements[name]);
  if(!t?.id)return [];
  const data=await json("https://site.api.espn.com/apis/site/v2/sports/soccer/bra.1/teams/"+encodeURIComponent(t.id)+"/roster?season=2026");
  const list=flattenRoster(data);if(list.length){cache.club.set(team,list);return list}
 }catch(e){/* fonte opcional: mantém base local */}
 return [];
}
function renderTeam(area,team,base,json,teamLoader,crest){
 const panel=el("section",area,"players-section");
 const heading=el("div",panel,"players-section-head");
 const head=el("div",heading);el("small",head,"players-eyebrow","BRASILEIRÃO 2026 · NÚMEROS INDIVIDUAIS");
 el("h3",head,null,"Elenco e desempenho");
 const state=el("span",heading,"players-source","Carregando dados individuais da temporada...");
 const controls=el("div",panel,"players-controls");
 const search=el("input",controls,"players-search");search.type="search";search.placeholder="Buscar jogador...";search.setAttribute("aria-label","Buscar jogador");
 const sort=el("select",controls,"players-sort");
 for(const [id,label] of [["goals","Mais gols"],["assists","Mais assistências"],["involvements","Participações em gol"],["games","Mais jogos"],["name","Nome A–Z"]]){const option=new Option(label,id);sort.add(option)}
 const position=el("select",controls,"players-filter");
 for(const [id,label] of [["all","Todas posições"],["Goleiro","Goleiros"],["Defensor","Defensores"],["Meio-campista","Meio-campistas"],["Atacante","Atacantes"]])position.add(new Option(label,id));
 const count=el("span",controls,"players-count");
 const highlights=el("div",panel,"players-team-highlights");
 const list=el("div",panel,"players-list");
 el("p",panel,"players-note","— indica estatística ainda não disponível na fonte. Não significa zero.");
 let current=[];
 function display(){
  const q=key(search.value),type=sort.value||"goals";
  const sortValue=p=>type==="involvements"
   ?(number(p.goals)!==null&&number(p.assists)!==null?number(p.goals)+number(p.assists):-1)
   :(number(p[type])??-1);
  const entries=current.filter(p=>searchableName(team,p).includes(q)&&(position.value==="all"||!position.value||posLabel(p.position)===position.value))
   .sort((a,b)=>type==="name"?a.name.localeCompare(b.name,"pt-BR"):
    sortValue(b)-sortValue(a)||a.name.localeCompare(b.name,"pt-BR"));
  list.replaceChildren();count.textContent=entries.length+" jogadores";
  for(const p of entries){
   const card=el("a",list,"player-item");
   card.href=playerURL(team,p.name);card.setAttribute("aria-label","Ver ficha de "+p.name);
   image(card,p);
   const bio=el("div",card,"player-item-bio");
   el("strong",bio,null,p.name);
   el("small",bio,null,[posLabel(p.position),p.number?"#"+p.number:""].filter(Boolean).join(" · "));
   const numbers=el("div",card,"player-item-numbers");
   for(const [label,field] of [["J","games"],["G","goals"],["A","assists"]]){
    const item=el("span",numbers);
    el("b",item,null,value(p[field]));el("small",item,null,label);
   }
   el("span",card,"player-item-open","↗");
  }
  if(!entries.length)el("p",list,"players-empty","Nenhum jogador encontrado.");
 }
 function renderHighlights(){
  highlights.replaceChildren();
  if(!current.some(p=>p.origin==="espn"))return;
  const categories=[
   ["Gols","goals","gols"],
   ["Assistências","assists","assistências"],
   ["Partidas","games","jogos"]
  ];
  for(const [label,field,suffix] of categories){
   const selected=[...current].filter(p=>number(p[field])!==null)
    .sort((a,b)=>number(b[field])-number(a[field]))[0];
   if(!selected)continue;
   const card=el("a",highlights,"player-team-highlight");
   card.href=playerURL(team,selected.name);
   el("small",card,null,"LÍDER EM "+label.toUpperCase());
   el("strong",card,null,selected.name);
   el("span",card,null,selected[field]+" "+suffix+" ↗");
  }
 }
 function refresh(extra){
  current=playerPool(team,base,extra);
  display();renderHighlights();
  const saved=extra?.teams?.[team]?.players||[];
  const valid=saved.filter(p=>number(p.games)>0);
  if(valid.length){
   state.textContent=valid.length+" atletas com números da Série A 2026 · Fonte: ESPN";
  }else state.textContent="Cobertura ESPN indisponível · mostrando dados parciais da base";
 }
 search.addEventListener("input",display);sort.addEventListener("change",display);position.addEventListener("change",display);
 const loading=el("p",list,"players-empty","Carregando o banco completo de jogadores...");
 (async()=>{
  const extra=await loadExtras(json);refresh(extra);
  if((extra?.teams?.[team]?.players?.some(p=>number(p.games)>0)))return;
  const roster=await loadRoster(team,teamLoader,json);
  if(roster.length)refresh(extra);
 })();
}
function renderProfile(area,slug,clubs,json,teamLoader,crest,matches){
 const [teamSlug,playerSlug]=String(slug||"").split("--");
 const team=Object.keys(clubs).find(k=>key(k)===teamSlug);
 if(!team||!playerSlug){el("p",area,"players-empty","Jogador não encontrado.");return}
 let players=playerPool(team,clubs[team],null);
 let found=findBySlug(team,playerSlug,players);
 let waiting=true;
 const section=el("section",area,"player-profile");
 function draw(extra){
  players=playerPool(team,clubs[team],extra);
  found=findBySlug(team,playerSlug,players)||found;
  section.replaceChildren();
  if(!found){el("p",section,"players-empty",waiting?"Carregando dados do jogador…":"Jogador não encontrado nesta temporada.");return}
  const back=el("a",section,"player-back","← Voltar ao "+team);back.href="#club/bra.1/"+key(team);
  const hero=el("div",section,"player-hero");
  image(hero,found,true);
  const info=el("div",hero,"player-hero-info");
  el("small",info,"players-eyebrow","SÉRIE A · TEMPORADA 2026");
  el("h2",info,null,found.name);
  const tags=el("div",info,"player-tags");
  for(const t of [team,scope.DLCPlayerLab.roleOf(found)||posLabel(found.position),found.number?"Camisa "+found.number:null,found.age?found.age+" anos":null,found.nationality?(COUNTRIES[found.nationality]||found.nationality):null].filter(Boolean))el("span",tags,null,t);
  const stats=el("div",section,"player-stats");
  stat(stats,"Partidas",found.games,hasValue(found.starts)?found.starts+" como titular":null);
  stat(stats,"Minutos",number(found.minutes)===null?null:number(found.minutes).toLocaleString("pt-BR"));
  const placeOf=field=>{
   const everyone=Object.values(extra?.teams||{}).flatMap(t=>t.players||[]),me=everyone.find(p=>p.espnId===found.espnId&&p.name===found.name&&p.games===found.games);
   const spot=me&&scope.DLCRank?.place(everyone,me,p=>number(p[field]));return spot&&spot.value>0&&spot.place<=50?spot:null;
  };
  scope.DLCRank?.badge(stat(stats,"Gols",found.goals).querySelector("strong"),placeOf("goals"),"Gols");
  scope.DLCRank?.badge(stat(stats,"Assistências",found.assists).querySelector("strong"),placeOf("assists"),"Assistências");
  if(found.origin==="espn"&&extra?.teams){
   scope.DLCPlayerLab.renderTable(section,found,extra);
   const slot=el("div",section);
   json("./player-games-2026.json").then(file=>scope.DLCPlayerLab.renderGames(slot,found,file,matches,crest,extra.teams[team]?.espnTeamId))
    .catch(()=>el("p",slot,"players-empty","O jogo a jogo não carregou agora."));
  }
  const provenance=el("div",section,"player-provenance");
  el("p",provenance,null,found.origin==="espn"?"Estatísticas da Série A 2026 obtidas da ESPN, fonte pública não oficial."+(found.clubs>1?" Soma as passagens por "+found.clubs+" clubes da Série A.":""):"Registro parcial de gols de 2026; estatísticas adicionais podem estar indisponíveis.");
  if(extra?.updatedAt)el("p",provenance,null,"Última coleta ESPN: "+new Date(extra.updatedAt).toLocaleString("pt-BR",{day:"2-digit",month:"2-digit",year:"numeric",timeZone:"America/Sao_Paulo"})+".");
  el("p",provenance,null,"Valores ausentes são exibidos como —, não como zero.");
  if(found.photoInfo){
   const credit=el("p",provenance,"photo-credit","Foto: "),link=el("a",credit,null,[found.photoInfo.author,found.photoInfo.license,found.photoInfo.source].filter(Boolean).join(" · "));
   link.href=found.photoInfo.page;link.target="_blank";link.rel="noopener noreferrer";
  }
  if(found.espnId){
   const external=el("a",provenance,"player-external","Ver perfil na ESPN ↗");
   external.href="https://www.espn.com.br/futebol/jogador/_/id/"+encodeURIComponent(found.espnId);
   external.target="_blank";external.rel="noopener noreferrer";
  }
  const others=players.filter(p=>p.name!==found.name).sort((a,b)=>(b.goals??-1)-(a.goals??-1)).slice(0,4);
  if(others.length){
   const more=el("section",section,"player-other");
   el("h3",more,null,"Outros jogadores do "+team);
   const row=el("div",more,"player-other-row");
   for(const p of others){const a=el("a",row,"player-other-card");a.href=playerURL(team,p.name);
    image(a,p);el("span",a,null,p.name);el("b",a,null,value(p.goals)+" gols");
   }
  }
 }
 draw(null);
 (async()=>{
  const extra=await loadExtras(json);waiting=false;draw(extra);
  const cached=findBySlug(team,playerSlug,playerPool(team,clubs[team],extra));
  if(cached && number(cached.games)!==null && number(cached.assists)!==null && number(cached.minutes)!==null)return;
  const roster=await loadRoster(team,teamLoader,json);
  if(roster.length){draw(extra)}
  const p=findBySlug(team,playerSlug,playerPool(team,clubs[team],extra));
  if(!p?.espnId)return;
  try{
   const data=await json("https://sports.core.api.espn.com/v2/sports/soccer/leagues/bra.1/seasons/2026/types/1/athletes/"+encodeURIComponent(p.espnId)+"/statistics");
   const numbers=parseStatPayload(data);
   if(!numbers)return;
   const stored={teams:{[team]:{players:[{name:p.name,...numbers,espnId:p.espnId}]}}};
   const original=cache.extra||{teams:{}};
   const list=(original.teams?.[team]?.players||[]);
   const existing=list.find(x=>canonical(x.name)===canonical(p.name));
   if(existing)Object.assign(existing,Object.fromEntries(Object.entries(numbers).filter(([,v])=>v!==null)));
   else{original.teams??={};original.teams[team]??={players:[]};original.teams[team].players.push(stored.teams[team].players[0])}
   cache.extra=original;draw(original);
  }catch(e){/* valores locais continuam disponíveis */}
 })();
}
scope.DLCPlayers={withPhotos,sized,image,stat,country:name=>COUNTRIES[name]||name,renderTeam,renderProfile,parseStatPayload,flattenRoster,playerPool,canonical,playerURL,searchableName};
})(window);
