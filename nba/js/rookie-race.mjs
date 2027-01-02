/* Corrida de Calouro do Ano e valor da pick: contas puras, sem tocar na página.
 * Produção = PTS + 1,2 REB + 1,5 AST + 3 STL + 3 BLK − perdas de bola. */
const n=v=>Number(v)||0;
export const production=s=>n(s.pts)+1.2*n(s.reb)+1.5*n(s.ast)+3*n(s.stl)+3*n(s.blk)-n(s.to);
/* Refaz o Draft só com quem tem jogos suficientes: o mais produtivo fica com a
 * melhor pick desse grupo, e assim por diante. Ganho positivo = acima da pick. */
export function pickValue(players){
 const rows=players.filter(p=>p.gp>0).map(p=>({...p,value:production(p.stats)/p.gp}))
  .sort((a,b)=>b.value-a.value||a.pick-b.pick);
 const slots=rows.map(p=>p.pick).sort((a,b)=>a-b);
 return rows.map((p,i)=>({...p,redraft:slots[i],gain:p.pick-slots[i]}));
}
const shift=(date,days)=>{const d=new Date(date+'T12:00:00Z');d.setUTCDate(d.getUTCDate()+days);return d.toISOString().slice(0,10);};
/* Uma foto da classificação ao fim de cada domingo. A produção acumulada é
 * dividida pelos jogos do TIME, então quem fica fora perde terreno. */
export function raceWeeks(rounds,dates,picks){
 const byId=new Map(picks.map(p=>[String(p.id),p])),teamGames=new Map(),totals=new Map(),weeks=[];
 const rows=rounds.map(row=>({row,date:dates.get(String(row[2]))})).filter(x=>x.date).sort((a,b)=>a.date.localeCompare(b.date));
 if(!rows.length)return weeks;
 const weekday=(new Date(rows[0].date+'T12:00:00Z').getUTCDay()+6)%7;
 let start=shift(rows[0].date,-weekday),index=0;
 while(index<rows.length){
  const end=shift(start,6);
  let last='';
  for(;index<rows.length&&rows[index].date<=end;index++){
   const [id,,game,team,pts,reb,ast,stl,blk,to]=rows[index].row;last=rows[index].date;
   if(!teamGames.has(team))teamGames.set(team,new Set());
   teamGames.get(team).add(String(game));
   if(!byId.has(String(id)))continue;
   const t=totals.get(String(id))||{sum:0,gp:0};
   t.sum+=production({pts,reb,ast,stl,blk,to});t.gp++;t.team=team;totals.set(String(id),t);
  }
  if(last){
   const ranking=[...totals].map(([id,t])=>({id,name:byId.get(id).name,pick:byId.get(id).pick,team:t.team,gp:t.gp,
    teamGames:teamGames.get(t.team).size,value:t.sum/Math.max(t.gp,teamGames.get(t.team).size)}))
    .sort((a,b)=>b.value-a.value||a.pick-b.pick);
   ranking.forEach((p,i)=>{p.place=i+1;});
   weeks.push({number:weeks.length+1,start,end,last,ranking});
  }
  start=shift(start,7);
 }
 return weeks;
}
export function raceTable(weeks,limit=10){
 const now=weeks.at(-1)?.ranking||[],before=new Map((weeks.at(-2)?.ranking||[]).map(p=>[p.id,p.place]));
 return now.slice(0,limit).map(p=>({...p,moved:before.has(p.id)?before.get(p.id)-p.place:null}));
}
