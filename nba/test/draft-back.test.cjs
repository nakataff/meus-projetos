'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),{pathToFileURL}=require('node:url');
const file=p=>path.join(__dirname,'..',p),load=p=>import(pathToFileURL(file(p)).href);
const row=(id,team,gp,pts,extra={})=>({id,team,gp,pts,reb:0,ast:0,stl:0,blk:0,min:gp*20,fgm:0,fga:0,threeM:0,threeA:0,ratingSum:0,ratingGames:0,...extra});
test('novatos: cruza pelo ID, usa o time atual e respeita o mínimo de jogos',async()=>{
 const d=await load('js/draft-ranking.mjs');
 const picks=[{id:'1',name:'Um',pick:1,round:1,team:'WAS'},{id:'2',name:'Dois',pick:2,round:1,team:'UTA'},{id:'3',name:'Três',pick:40,round:2,team:'BOS'},{id:'4',name:'Sem jogo',pick:60,round:2,team:'MIL'}];
 const rows=[row('1','WAS',20,200),row('2','LAL',20,500),row('3','BOS',2,80),row('9','BOS',30,900)];
 const people=d.joinDraft(picks,rows,new Map([['2','LAL']]));
 assert.equal(people.length,4);assert.equal(people[1].team,'LAL');assert.equal(people[3].inLeague,false);
 const games=d.teamGamesPlayed('regular',rows,{teams:[{team:'WAS',w:10,l:20},{team:'LAL',w:20,l:10},{team:'BOS',w:20,l:10}]});
 const half=people.filter(p=>d.enoughGames(p,'half',games));
 assert.deepEqual(d.rankDraft(half,'pts').map(p=>[p.place,p.pick,p.value]),[[1,2,25],[2,1,10]]);
 assert.equal(d.rankDraft(people.filter(p=>d.enoughGames(p,'1',games)),'pts')[0].pick,40);
});
test('novatos: percentual exige volume de arremessos e empate divide a posição',async()=>{
 const d=await load('js/draft-ranking.mjs');
 assert.equal(d.draftValue(row('1','WAS',10,0,{fgm:1,fga:1}),'fgpct'),null);
 assert.equal(d.draftValue(row('1','WAS',10,0,{fgm:20,fga:40}),'fgpct'),50);
 const tied=d.rankDraft([{pick:5,gp:10,stats:row('1','WAS',10,100)},{pick:3,gp:10,stats:row('2','UTA',10,100)},{pick:1,gp:10,stats:row('3','UTA',10,50)}],'pts');
 assert.deepEqual(tied.map(p=>[p.pick,p.place]),[[3,1],[5,1],[1,3]]);
});
test('arquivo do Draft 2026 tem as 60 escolhas com ID único',()=>{
 const {players}=JSON.parse(fs.readFileSync(file('data/draft/2026.json'),'utf8'));
 assert.deepEqual(players.map(p=>p.pick),Array.from({length:60},(_,i)=>i+1));
 assert.equal(new Set(players.map(p=>p.id)).size,60);
});
test('voltar só usa o histórico quando a página anterior é do site',async()=>{
 const source=fs.readFileSync(file('js/back.js'),'utf8');
 const b=await import('data:text/javascript,'+encodeURIComponent(source.replace("new URL('../',import.meta.url)","new URL('https://site.test/nba/')")));
 assert.equal(b.cameFromSite('https://site.test/nba/melhores/',2),true);
 assert.equal(b.cameFromSite('https://google.com/',5),false);
 assert.equal(b.cameFromSite('https://site.test/nba/',1),false);
 const nav=(index,...urls)=>({currentEntry:{index},entries:()=>urls.map(url=>({url}))});
 const root='https://site.test/nba/';
 assert.equal(b.cameFromSite(root,2,root,nav(0,root+'equipe/')),false,'link direto não sai do site');
 assert.equal(b.cameFromSite('',2,root,nav(1,root,root+'jogos/')),true);
 assert.equal(b.parentPath('player','?id=1&team=lal'),'equipe/?id=LAL');
 assert.equal(b.parentPath('player','?id=1&team=//x'),'melhores/');
 assert.equal(b.parentPath('game'),'jogos/');assert.equal(b.parentPath('standings'),'');
});
