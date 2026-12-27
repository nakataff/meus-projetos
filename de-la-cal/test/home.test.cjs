const test=require('node:test'),assert=require('node:assert/strict');
require('../home-2026.js');
const {outcome,fromArchive,fromEspn,currentRound,pick}=globalThis.DLCHome;
const espn=(name,state,home,away)=>({date:"2026-12-27T14:00Z",status:{type:{name,state},displayClock:"63'"},competitions:[{competitors:[
 {homeAway:"home",team:{shortDisplayName:"A"},...home},{homeAway:"away",team:{shortDisplayName:"B"},...away}]}]});

test('vitória, empate e derrota do mandante',()=>{
 const r=(h,a)=>outcome(fromArchive([1,"A","B",h,a,"02/12/2026 21:30","1"]));
 assert.deepEqual([r(3,0),r(1,1),r(0,3),r(null,null)],["V","E","D",null]);
});
test('horário do arquivo é o de Brasília',()=>
 assert.equal(fromArchive([1,"A","B",1,0,"02/12/2026 21:30","1"]).date.toISOString(),"2026-12-03T00:30:00.000Z"));
test('jogo ao vivo não tem vencedor',()=>{
 const g=fromEspn(espn("STATUS_FIRST_HALF","in",{score:"2"},{score:"0"}));
 assert.equal(outcome(g),null);assert.equal(g.note,"Ao vivo · 63'");
});
test('pênaltis decidem placar igual',()=>{
 const g=fromEspn(espn("STATUS_FINAL_PEN","post",{score:"1",shootoutScore:3},{score:"1",winner:true,shootoutScore:4}));
 assert.equal(outcome(g),"D");assert.equal(g.away.pens,4);
});
test('jogo adiado não vira empate em zero',()=>{
 const g=fromEspn(espn("STATUS_POSTPONED","post",{score:"0"},{score:"0"}));
 assert.equal(outcome(g),null);assert.equal(g.note,"Adiado");
});
test('rodada em destaque é a última com resultado',()=>{
 assert.equal(currentRound([[1,"A","B",1,0],[2,"A","B",0,0],[3,"A","B",null,null]]),2);
 assert.equal(currentRound([[1,"A","B",null,null]]),1);
});
test('ao vivo entra primeiro e a lista sai em ordem de horário',()=>{
 const g=(state,date)=>({state,date:new Date(date)});
 assert.deepEqual(pick([g("post",10),g("in",0),g("pre",95),g("pre",300)],100,2).map(x=>+x.date),[0,95]);
});
