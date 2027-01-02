/* Cruza as escolhas do Draft com as médias da temporada, sempre pelo ID do atleta. */
export const DRAFT_METRICS=[
 ['pts','Pontos','PTS'],['reb','Rebotes','REB'],['ast','Assistências','AST'],
 ['stl','Roubos','STL'],['blk','Tocos','BLK'],['threeM','Bolas de 3','3PT'],
 ['fgpct','Aproveit. FG','FG %'],['threepct','Aproveit. 3PT','3PT %'],
 ['min','Minutos','MIN'],['rating','NOTA DLQ','RTG']
];
const n=v=>Number(v)||0;
export function draftValue(stats,key){
 if(!stats||!n(stats.gp))return null;
 if(key==='rating')return n(stats.ratingGames)?n(stats.ratingSum)/stats.ratingGames:null;
 // Mesmo mínimo de arremessos do ranking geral.
 if(key==='fgpct')return n(stats.fga)>=Math.max(3,stats.gp*3)?100*n(stats.fgm)/stats.fga:null;
 if(key==='threepct')return n(stats.threeA)>=Math.max(2,stats.gp*2)?100*n(stats.threeM)/stats.threeA:null;
 return n(stats[key])/stats.gp;
}
export function joinDraft(picks,rows,currentTeams=new Map()){
 const byId=new Map(rows.map(row=>[String(row.id),row]));
 return picks.map(pick=>{
  const id=String(pick.id),stats=byId.get(id)||null,listed=currentTeams.get(id);
  return {...pick,id,stats,gp:n(stats?.gp),team:listed||stats?.team||pick.team,inLeague:!!(listed||stats)};
 });
}
export function teamGamesPlayed(phase,rows,standings){
 const games={};
 for(const row of rows)games[row.team]=Math.max(games[row.team]||0,n(row.gp));
 if(phase==='regular')for(const t of standings?.teams||[])games[t.team]=n(t.w)+n(t.l);
 return games;
}
export function enoughGames(player,minimum,teamGames){
 const needed=minimum==='half'?Math.max(1,Math.ceil(n(teamGames[player.stats?.team])/2)):Number(minimum);
 return player.gp>0&&player.gp>=needed;
}
export function rankDraft(players,key){
 const rows=players.map(p=>({...p,value:draftValue(p.stats,key)})).filter(p=>p.value!==null)
  .sort((a,b)=>b.value-a.value||b.gp-a.gp||a.pick-b.pick);
 rows.forEach((row,i)=>{row.place=i&&row.value===rows[i-1].value?rows[i-1].place:i+1;});
 return rows;
}
