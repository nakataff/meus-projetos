const test=require('node:test'),assert=require('node:assert/strict');
require('../rank-2026.js');require('../world-2026.js');require('../player-lab-2026.js');
const {place,eligible,clubRows}=globalThis.DLCRank;
const list=[{v:5},{v:9},{v:9},{v:2},{v:null}];
test('iguais dividem a posição e a seguinte pula',()=>
 assert.deepEqual(list.slice(0,4).map(t=>place(list,t,x=>x.v).place),[3,1,1,4]));
test('em gols sofridos o menor é #1',()=>assert.equal(place(list,list[3],x=>x.v,true).place,1));
test('sem o dado não há posição',()=>assert.equal(place(list,list[4],x=>x.v),null));
test('copa: quem jogou pouco não entra na comparação',()=>
 assert.deepEqual(eligible([{games:13},{games:6},{games:2}]).map(t=>t.games),[13,6]));
test('números do clube são por jogo',()=>{
 const rows=clubRows([{name:"A",stats:{games:10,shots:100}},{name:"B",stats:{games:20,shots:160}}],"A").flatMap(g=>g.rows);
 assert.deepEqual(rows.map(r=>[r.metric.label,r.value,r.found.place]),[["Finalizações",10,1]]);
});
test('mínimo de minutos acompanha a temporada',()=>{
 const teams=m=>({A:{players:[{minutes:m}]}});
 assert.deepEqual([540,1530,3420].map(m=>globalThis.DLCWorld.leastMinutes(teams(m))),[180,450,900]);
});
test('código dividido por dois atletas mostra só os jogos do clube',()=>{
 const file={columns:["event","home","team"],players:{7:[["x",1,"10"],["x",0,"20"]]}},m=[[1,"A","B",2,0,"01/02/2026 16:00","x"]];
 assert.deepEqual(globalThis.DLCPlayerLab.gameLog(file,"7",m,"20").map(g=>g.club),["B"]);
});
