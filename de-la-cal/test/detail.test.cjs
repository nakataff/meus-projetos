const test=require('node:test'),assert=require('node:assert/strict');
require('../player-lab-2026.js');require('../match-2026.js');
const {analyse,gameLog,roleOf}=globalThis.DLCPlayerLab,{lines,events,teamStats}=globalThis.DLCMatch;
const player=(id,goals,minutes=900,extra={})=>({espnId:String(id),name:"J"+id,position:"Forward",role:"Forward",minutes,goals,yellowCards:goals,...extra});
const data={teams:{A:{players:Array.from({length:11},(_,i)=>player(i,i))}}};
const row=(p,label,d=data)=>analyse(d,p).flatMap(g=>g.rows).find(r=>r.label===label);

test('compara por 90 minutos dentro da posição',()=>{
 assert.equal(row(data.teams.A.players[10],"Gols").pct,100);
 assert.equal(row(data.teams.A.players[1],"Gols").pct,10);
 assert.equal(row(data.teams.A.players[0],"Gols").pct,null);
 assert.equal(row(player(99,5,450),"Gols").p90,1);
});
test('em cartões, menos é melhor',()=>assert.equal(row(data.teams.A.players[0],"Cartões amarelos").pct,100));
test('pouco tempo em campo não gera comparação',()=>assert.equal(row(player(99,5,200),"Gols").pct,null));
test('campo ausente não vira zero',()=>assert.equal(row(data.teams.A.players[0],"Finalizações"),undefined));
test('separa zagueiro de lateral',()=>{
 assert.equal(roleOf({position:"Defender",role:"Centre-back"}),"Zagueiro");
 assert.equal(roleOf({position:"Defender",role:"Full-back"}),"Lateral");
});
test('jogo a jogo usa o placar do ponto de vista do clube',()=>{
 const file={columns:["event","home","starter","minutes","totalGoals"],players:{7:[["55",0,1,90,2]]}};
 const [g]=gameLog(file,"7",[[3,"Bahia","Remo",1,2,"01/02/2026 16:00","55"]]);
 assert.deepEqual([g.opponent,g.gf,g.ga,g.goals,g.assists],["Bahia",2,1,2,null]);
});
test('monta as linhas do time da defesa ao ataque',()=>{
 const team=["F","RB","G","CD-L","LB","CD-R","LM","RM","AM-R","AM","AM-L"].map(abbreviation=>({position:{abbreviation}}));
 assert.deepEqual(lines(team).map(l=>l.map(p=>p.position.abbreviation).join(" ")),["G","LB CD-L CD-R RB","LM RM","AM-L AM AM-R","F"]);
});
test('lances e estatísticas ficam do lado certo',()=>{
 const s={keyEvents:[{type:{type:"goal"},clock:{displayValue:"90'+7'"},team:{id:"2"},participants:[]},{type:{type:"kickoff"}}],
  boxscore:{teams:[{team:{id:"2"},statistics:[{name:"totalShots",displayValue:"3"}]},{team:{id:"1"},statistics:[{name:"totalShots",displayValue:"9"}]}]}};
 assert.deepEqual(events(s,"1").map(e=>[e.minute,e.home,e.label]),[["90+7'",false,"Gol"]]);
 assert.deepEqual(teamStats(s,"1").map(r=>[r.home,r.away]),[[9,3]]);
});
test('xG do navegador é igual ao da coleta',()=>{
 const model=require('../xg-model-2026.json');
 for(const {play,xg} of require('./xg-cases.json')){
  const got=globalThis.DLCMatch.shotXg(play,model);
  if(xg===null)assert.equal(got,null);else assert.ok(Math.abs(got-xg)<1e-9);
 }
});
test('xG não vira porcentagem nem perde o sinal',()=>{
 const p=player(5,5,900,{xg:7.5});assert.equal(row(p,"Gols acima do esperado").total,-2.5);
});
