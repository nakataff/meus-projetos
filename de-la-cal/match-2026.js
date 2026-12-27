/* DE LA CAL · Página de jogo: lances, escalações e estatísticas.
 * Lê o resumo público da ESPN da partida aberta. Campo ausente não vira zero.
 */
(function(scope){
"use strict";
const E=(tag,parent,cls,content)=>{
 const node=document.createElement(tag);if(cls)node.className=cls;
 if(content!==undefined&&content!==null)node.textContent=String(content);
 if(parent)parent.append(node);return node;
};
const num=v=>{const n=parseFloat(v);return Number.isFinite(n)?n:null};
const GOALS={
 "goal":"Gol","goal---header":"Gol de cabeça","goal---free-kick":"Gol de falta",
 "goal---volley":"Gol de voleio","penalty---scored":"Gol de pênalti","own-goal":"Gol contra"
};
const EVENTS={
 ...GOALS,"yellow-card":"Cartão amarelo","red-card":"Cartão vermelho","substitution":"Substituição",
 "penalty---saved":"Pênalti defendido","penalty---missed":"Pênalti perdido",
 "penalty---hit-woodwork":"Pênalti na trave"
};
const kindClass=type=>GOALS[type]?"goal":type==="yellow-card"?"yellow":type==="red-card"?"red":type==="substitution"?"sub":"miss";

function events(summary,homeId){
 return (summary?.keyEvents||[]).filter(k=>EVENTS[k.type?.type]&&!k.shootout).map(k=>({
  type:k.type.type,label:EVENTS[k.type.type],kind:kindClass(k.type.type),
  minute:String(k.clock?.displayValue||"").replace(/'/g,"")+"'",
  home:String(k.team?.id)===String(homeId),
  people:(k.participants||[]).map(p=>p.athlete).filter(Boolean)
 }));
}
const STATS=[
 ["Posse de bola",s=>s.possessionPct,"%"],
 ["Finalizações",s=>s.totalShots],["Finalizações no gol",s=>s.shotsOnTarget],
 ["Finalizações bloqueadas",s=>s.blockedShots],["Escanteios",s=>s.wonCorners],
 ["Passes",s=>s.totalPasses],
 ["Passes certos",s=>s.totalPasses?Math.round(s.accuratePasses/s.totalPasses*100):null,"%"],
 ["Cruzamentos",s=>s.totalCrosses],["Bolas longas",s=>s.totalLongBalls],
 ["Desarmes",s=>s.totalTackles],["Interceptações",s=>s.interceptions],["Cortes",s=>s.totalClearance],
 ["Defesas do goleiro",s=>s.saves],["Faltas",s=>s.foulsCommitted],["Impedimentos",s=>s.offsides],
 ["Cartões amarelos",s=>s.yellowCards],["Cartões vermelhos",s=>s.redCards]
];
function teamStats(summary,homeId){
 const teams=summary?.boxscore?.teams||[];
 const pick=home=>{
  const team=teams.find(t=>(String(t.team?.id)===String(homeId))===home);
  return Object.fromEntries((team?.statistics||[]).map(s=>[s.name,num(s.displayValue)]));
 };
 const a=pick(true),b=pick(false);
 return STATS.map(([label,read,unit=""])=>({label,unit,home:read(a)??null,away:read(b)??null}))
  .filter(r=>r.home!==null&&r.away!==null);
}
// Linha em campo e lado, a partir da posição em que a ESPN escalou o atleta.
function depth(pos){
 if(pos==="G")return 0;
 if(/^(CD|SW|D$|LB|RB)/.test(pos))return 1;
 if(pos.startsWith("DM"))return 2;
 if(pos.startsWith("AM"))return 4;
 if(/^(LM|RM|CM|M)/.test(pos))return 3;
 return 5;
}
function side(pos){
 if(/^(LB|LM|LF|LW)/.test(pos))return 0;
 if(/^(RB|RM|RF|RW)/.test(pos))return 4;
 if(pos.endsWith("-L"))return 1;
 if(pos.endsWith("-R")||pos==="RCF")return 3;
 return 2;
}
function lines(starters){
 const rows=[[],[],[],[],[],[]];
 for(const p of starters)rows[depth(p.position?.abbreviation||"")].push(p);
 return rows.filter(r=>r.length).map(r=>r.sort((a,b)=>side(a.position.abbreviation)-side(b.position.abbreviation)));
}
const playerStat=(p,name)=>num(p.stats?.find(s=>s.name===name)?.value);
const shortName=a=>a.shortName||a.displayName;

function section(parent,kicker,title){
 const box=E("section",parent,"mx-section");
 E("small",box,"mx-kicker",kicker);E("h3",box,"mx-title",title);return box;
}
function person(parent,athlete,linkFor,cls,text){
 const href=linkFor?.(String(athlete.id));
 const node=E(href?"a":"span",parent,cls,text??athlete.displayName);
 if(href)node.href=href;
 return node;
}
function renderEvents(parent,list,linkFor){
 const box=section(parent,"MINUTO A MINUTO","Lances do jogo"),rail=E("ol",box,"mx-events");
 for(const item of list){
  const row=E("li",rail,"mx-event "+(item.home?"mx-home":"mx-away"));
  E("span",row,"mx-minute",item.minute);
  E("i",row,"mx-mark mx-"+item.kind).setAttribute("aria-hidden","true");
  const body=E("div",row,"mx-event-body");
  E("small",body,null,item.label);
  const [first,second]=item.people;
  if(item.kind==="sub"&&first&&second){
   const line=E("strong",body);line.append("Entra ");person(line,first,linkFor);
   const out=E("span",body,"mx-event-note");out.append("Sai ");person(out,second,linkFor);
  }else{
   if(first)person(E("strong",body),first,linkFor);
   if(second&&item.kind==="goal"){const note=E("span",body,"mx-event-note");note.append("Assistência: ");person(note,second,linkFor)}
  }
 }
}
function renderLineups(parent,rosters,linkFor){
 const box=section(parent,"QUEM JOGOU","Escalações"),grid=E("div",box,"mx-lineups");
 for(const team of rosters){
  const starters=team.roster.filter(p=>p.starter);
  const used=team.roster.filter(p=>!p.starter&&p.subbedIn),bench=team.roster.filter(p=>!p.starter&&!p.subbedIn);
  const card=E("div",grid,"mx-lineup"),head=E("div",card,"mx-lineup-head");
  E("strong",head,null,team.team.displayName);if(team.formation)E("span",head,null,team.formation);
  const pitch=E("div",card,"mx-pitch");
  for(const row of lines(starters)){
   const line=E("div",pitch,"mx-line");
   for(const p of row){
    const dot=person(line,p.athlete,linkFor,"mx-dot","");
    dot.setAttribute("aria-label",p.athlete.displayName);
    const shirt=E("b",dot,null,p.jersey||"–");
    if(playerStat(p,"redCards")>0)shirt.className="mx-shirt-red";
    else if(playerStat(p,"yellowCards")>0)shirt.className="mx-shirt-yellow";
    const goals=playerStat(p,"totalGoals");
    if(goals>0)E("em",dot,null,goals>1?goals+" gols":"gol");
    E("span",dot,null,shortName(p.athlete));
   }
  }
  const list=(label,items)=>{
   if(!items.length)return;
   E("h4",card,null,label);const ul=E("ul",card,"mx-bench");
   for(const p of items){const li=E("li",ul);E("b",li,null,p.jersey||"–");person(li,p.athlete,linkFor)}
  };
  list("Entraram",used);list("No banco",bench);
 }
}
function renderStats(parent,rows,names){
 const box=section(parent,"COMPARATIVO","Estatísticas da partida"),head=E("div",box,"mx-stat-teams");
 E("strong",head,null,names[0]);E("strong",head,null,names[1]);
 for(const r of rows){
  const row=E("div",box,"mx-stat"),total=r.home+r.away;
  E("b",row,r.home>r.away?"mx-lead":null,r.home.toLocaleString("pt-BR")+r.unit);
  E("span",row,null,r.label);
  E("b",row,r.away>r.home?"mx-lead":null,r.away.toLocaleString("pt-BR")+r.unit);
  const bar=E("div",row,"mx-bar");
  E("i",bar).style.width=(total?r.home/total*100:50)+"%";
  E("i",bar).style.width=(total?r.away/total*100:50)+"%";
 }
}
const COLUMNS=[["G","totalGoals","Gols"],["A","goalAssists","Assistências"],["Fin.","totalShots","Finalizações"],
 ["No gol","shotsOnTarget","Finalizações no gol"],["Faltas","foulsCommitted","Faltas cometidas"],
 ["Sofr.","foulsSuffered","Faltas sofridas"],["CA","yellowCards","Cartões amarelos"],
 ["CV","redCards","Cartões vermelhos"],["Def.","saves","Defesas"]];
function renderPlayers(parent,rosters,linkFor){
 const box=section(parent,"UM POR UM","Números dos jogadores"),grid=E("div",box,"mx-tables");
 for(const team of rosters){
  const wrap=E("div",grid,"mx-table");wrap.tabIndex=0;wrap.setAttribute("role","region");
  wrap.setAttribute("aria-label","Números de "+team.team.displayName);
  const table=E("table",wrap),head=E("tr",E("thead",table));
  E("th",head,null,team.team.displayName);
  for(const [label,,full] of COLUMNS){const th=E("th",head,null,label);th.title=full}
  const body=E("tbody",table);
  for(const p of team.roster.filter(x=>x.starter||x.subbedIn)){
   const tr=E("tr",body);person(E("td",tr),p.athlete,linkFor);
   for(const [,key] of COLUMNS){
    const v=playerStat(p,key);
    E("td",tr,v?"mx-some":null,v===null||(key==="saves"&&p.position?.abbreviation!=="G")?"–":v);
   }
  }
 }
}
/* Desenha tudo que a fonte trouxe e devolve quantas seções apareceram. */
function render(parent,summary,{linkFor}={}){
 const match=summary?.header?.competitions?.[0];if(!match)return 0;
 const home=match.competitors.find(c=>c.homeAway==="home"),away=match.competitors.find(c=>c.homeAway==="away");
 const homeId=home?.team?.id,wrap=E("div",parent,"mx");
 const info=summary.gameInfo||{},venue=info.venue;
 const facts=[venue?.fullName,venue?.address?.city,info.attendance>0?info.attendance.toLocaleString("pt-BR")+" torcedores":null].filter(Boolean);
 if(facts.length)E("p",wrap,"mx-facts",facts.join(" · "));
 const list=events(summary,homeId);
 const rosters=[...(summary.rosters||[])].filter(t=>t.roster?.some(p=>p.starter))
  .sort((a,b)=>(a.homeAway==="home"?0:1)-(b.homeAway==="home"?0:1));
 const stats=teamStats(summary,homeId);
 if(list.length)renderEvents(wrap,list,linkFor);
 if(rosters.length)renderLineups(wrap,rosters,linkFor);
 if(stats.length)renderStats(wrap,stats,[home.team.displayName,away.team.displayName]);
 if(rosters.some(t=>t.roster.some(p=>p.stats?.length)))renderPlayers(wrap,rosters,linkFor);
 const shown=wrap.querySelectorAll(".mx-section").length;
 if(shown)E("p",wrap,"mx-source","Dados da ESPN, fonte pública não oficial. Em jogos em andamento os números podem atrasar.");
 return shown;
}
/* Liga o código do atleta à ficha dele no site. */
function linker(stats,playerURL){
 const map=new Map();
 for(const [club,row] of Object.entries(stats?.teams||{}))for(const p of row.players)if(Number(p.games)>0)map.set(String(p.espnId),playerURL(club,p.name));
 return id=>map.get(id)||null;
}
scope.DLCMatch={render,linker,events,teamStats,lines};
})(typeof window==="undefined"?globalThis:window);
