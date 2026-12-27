/* De La Cal · cálculos locais a partir dos placares do Brasileirão 2026.
 * Sem rede e sem estimativas inventadas: jogos sem placar não entram nos indicadores.
 */
(function(scope){
  "use strict";
  const valid = g => Array.isArray(g) && Number.isInteger(g[3]) && Number.isInteger(g[4]);
  const init = name => ({
    name, games:0, wins:0, draws:0, losses:0, goalsFor:0, goalsAgainst:0,
    cleanSheets:0, failedToScore:0, over25:0,
    home:{games:0,wins:0,draws:0,losses:0,points:0,goalsFor:0,goalsAgainst:0},
    away:{games:0,wins:0,draws:0,losses:0,points:0,goalsFor:0,goalsAgainst:0},
    recent:[], position:null, tablePoints:null
  });
  const points = (gf,ga) => gf>ga?3:gf===ga?1:0;
  const result = (gf,ga) => gf>ga?'V':gf===ga?'E':'D';
  function summary(matches, standings=[]){
    const byTeam = new Map();
    const ensure = name => {
      if(!byTeam.has(name))byTeam.set(name,init(name));
      return byTeam.get(name);
    };
    for(const row of standings||[]){
      const team=ensure(row[1]);
      team.position=Number(row[0])||null;
      team.tablePoints=Number(row[2]);
    }
    const games=(matches||[]).filter(valid).map((g,i)=>({g,i}))
      .sort((a,b)=>Number(a.g[0])-Number(b.g[0])||a.i-b.i);
    for(const {g} of games){
      const [round,home,away,h,a,date,event]=g;
      for(const [name,opponent,isHome,gf,ga] of [[home,away,true,h,a],[away,home,false,a,h]]){
        const team=ensure(name),side=team[isHome?'home':'away'];
        const pts=points(gf,ga),form=result(gf,ga);
        team.games++;team.goalsFor+=gf;team.goalsAgainst+=ga;
        team.wins+=form==='V'?1:0;team.draws+=form==='E'?1:0;team.losses+=form==='D'?1:0;
        team.cleanSheets+=ga===0?1:0;
        team.failedToScore+=gf===0?1:0;
        team.over25+=gf+ga>=3?1:0;
        side.games++;side.points+=pts;side.goalsFor+=gf;side.goalsAgainst+=ga;
        side.wins+=form==='V'?1:0;side.draws+=form==='E'?1:0;side.losses+=form==='D'?1:0;
        team.recent.push({round,opponent,isHome,gf,ga,points:pts,result:form,date,event});
      }
    }
    return [...byTeam.values()].map(team=>({
      ...team,
      points:team.wins*3+team.draws,
      goalDifference:team.goalsFor-team.goalsAgainst,
      goalsPerGame:team.games?team.goalsFor/team.games:0,
      concededPerGame:team.games?team.goalsAgainst/team.games:0,
      successRate:team.games?(team.wins*3+team.draws)/(team.games*3)*100:0,
      lastFive:team.recent.slice(-5),
      lastFivePoints:team.recent.slice(-5).reduce((sum,g)=>sum+g.points,0)
    })).sort((a,b)=>(a.position??99)-(b.position??99)||b.points-a.points);
  }
  function meetings(matches,first,second){
    return (matches||[]).filter(g=>valid(g)&&
      ((g[1]===first&&g[2]===second)||(g[1]===second&&g[2]===first)))
      .sort((a,b)=>b[0]-a[0]);
  }
  scope.DLCStats={summary,meetings};
})(window);
