const test=require('node:test'),assert=require('node:assert/strict');
require('../home-2026.js');require('../league-players-2026.js');
const {rank,METRICS}=globalThis.DLCLeaguePlayers;
const p=(name,goals,minutes=1800,extra={})=>({name,goals,minutes,position:"Forward",...extra});

test('empate divide a colocação e a seguinte pula',()=>
 assert.deepEqual(rank([p("A",5),p("B",9),p("C",9),p("D",2)],METRICS.get("goals")).map(r=>r.p.name+r.place),["B1","C1","A3","D4"]));
test('entre empatados, quem jogou menos vem antes',()=>
 assert.equal(rank([p("A",9,3000),p("B",9,2000)],METRICS.get("goals"))[0].p.name,"B"));
test('sem dado ou zerado não entra',()=>
 assert.equal(rank([p("A",0),p("B",null),p("C",1)],METRICS.get("goals")).length,1));
test('gols por 90 exige tempo em campo',()=>
 assert.deepEqual(rank([p("A",10,1800),p("B",5,200),p("C",5,null)],METRICS.get("goals90")).map(r=>[r.p.name,r.v]),[["A",.5]]));
test('ranking de defesas só tem goleiros',()=>
 assert.deepEqual(rank([p("A",0,900,{saves:3}),p("G",0,900,{saves:2,position:"Goalkeeper"})],METRICS.get("saves")).map(r=>r.p.name),["G"]));
test('toda liga do site diz onde assistir',()=>{
 for(const id of ["bra.1","bra.2","conmebol.libertadores","uefa.champions","eng.1","esp.1","ita.1"])assert.ok(globalThis.DLCHome.TV[id].card&&globalThis.DLCHome.TV[id].info,id);
});
