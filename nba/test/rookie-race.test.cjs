'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),path=require('node:path'),{pathToFileURL}=require('node:url');
const load=()=>import(pathToFileURL(path.join(__dirname,'../js/rookie-race.mjs')).href);
const stats=pts=>({pts,reb:0,ast:0,stl:0,blk:0,to:0});
test('produção usa os pesos divulgados na página',async()=>{
 const {production}=await load();
 assert.equal(production({pts:10,reb:10,ast:2,stl:1,blk:1,to:4}),10+12+3+3+3-4);
});
test('valor da pick redistribui somente as picks de quem tem jogos',async()=>{
 const {pickValue}=await load();
 const rows=pickValue([{id:'a',pick:1,gp:10,stats:stats(100)},{id:'b',pick:5,gp:10,stats:stats(50)},{id:'c',pick:40,gp:5,stats:stats(150)},{id:'d',pick:2,gp:0,stats:null}]);
 assert.deepEqual(rows.map(p=>[p.id,p.redraft,p.gain]),[['c',1,39],['a',5,-4],['b',40,-35]]);
});
test('corrida fecha no domingo, acumula e pune jogos perdidos',async()=>{
 const {raceWeeks,raceTable}=await load();
 const row=(id,game,team,pts)=>[id,1,game,team,pts,0,0,0,0,0,30,0,0,0,0,7];
 // 20/10/2026 é terça; 25/10 é domingo; 26/10 já é a semana seguinte.
 const dates=new Map([['g1','2026-10-20'],['g2','2026-10-25'],['g3','2026-10-26'],['g4','2026-11-10']]);
 const weeks=raceWeeks([row('1','g1','WAS',30),row('2','g1','UTA',20),row('2','g2','UTA',20),row('9','g3','WAS',50),row('2','g3','UTA',20),row('2','g4','UTA',20),row('1','sem-data','WAS',99)],
  dates,[{id:'1',name:'Um',pick:1},{id:'2',name:'Dois',pick:2}]);
 assert.deepEqual(weeks.map(w=>[w.number,w.end,w.last]),[[1,'2026-10-25','2026-10-25'],[2,'2026-11-01','2026-10-26'],[3,'2026-11-15','2026-11-10']]);
 assert.deepEqual(weeks[0].ranking.map(p=>[p.id,p.value]),[['1',30],['2',20]]);
 assert.deepEqual(weeks[1].ranking.map(p=>[p.id,p.value,p.gp,p.teamGames]),[['2',20,3,3],['1',15,1,2]]);
 assert.deepEqual(raceTable(weeks.slice(0,2)).map(p=>[p.id,p.moved]),[['2',1],['1',-1]]);
 assert.deepEqual(raceWeeks([],dates,[]),[]);
});
