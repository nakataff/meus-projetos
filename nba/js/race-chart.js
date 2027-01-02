/* Gráfico da corrida: uma linha por novato, com leitura por semana no toque ou teclado. */
import {esc} from './app.js?v=14';
export const RACE_COLORS=['#338ced','#e76624','#00a888','#d28e05','#e24d8b'];
const number=v=>v.toLocaleString('pt-BR',{minimumFractionDigits:1,maximumFractionDigits:1});
export function mountRaceChart(box,weeks,leaders){
 const series=leaders.map((p,i)=>({...p,color:RACE_COLORS[i],points:weeks.map(w=>w.ranking.find(r=>r.id===p.id)?.value??null)}));
 const values=series.flatMap(s=>s.points).filter(v=>v!==null);
 if(weeks.length<2||!values.length){box.innerHTML='<p class="subtle small">O gráfico aparece a partir da segunda semana.</p>';return;}
 const low=Math.max(0,Math.floor(Math.min(...values)/10)*10),high=Math.ceil(Math.max(...values)/10)*10||10;
 let active=weeks.length-1,plot;
 box.innerHTML='<div class="race-legend">'+series.map(s=>'<span><i style="background:'+s.color+'"></i>'+esc(s.name)+'</span>').join('')+'</div>'+
  '<div class="race-plot" tabindex="0" role="group" aria-label="Produção por semana. Use as setas para trocar de semana."><div class="race-svg"></div><div class="race-tip" aria-live="polite" hidden></div></div>';
 plot=box.querySelector('.race-plot');
 const tip=box.querySelector('.race-tip'),canvas=box.querySelector('.race-svg');
 let width=0;const height=250,left=30,right=12,top=10,bottom=26;
 const x=i=>left+(width-left-right)*i/(weeks.length-1),y=v=>top+(height-top-bottom)*(1-(v-low)/(high-low));
 function draw(){
  width=Math.max(240,Math.round(plot.clientWidth));
  const ticks=[];for(let v=low;v<=high;v+=10)ticks.push(v);
  const every=Math.ceil(weeks.length/Math.max(2,Math.floor(width/60)));
  const line=points=>{let pen='M';return points.map((v,i)=>{if(v===null){pen='M';return '';}const s=pen+x(i).toFixed(1)+' '+y(v).toFixed(1);pen='L';return s;}).join('');};
  canvas.innerHTML='<svg width="'+width+'" height="'+height+'" aria-hidden="true">'+
   ticks.map(v=>'<line x1="'+left+'" x2="'+(width-right)+'" y1="'+y(v)+'" y2="'+y(v)+'" class="race-grid"/><text x="'+(left-7)+'" y="'+(y(v)+4)+'" text-anchor="end">'+v+'</text>').join('')+
   weeks.map((w,i)=>i%every?'':'<text x="'+x(i)+'" y="'+(height-6)+'" text-anchor="middle">S'+w.number+'</text>').join('')+
   '<line class="race-cross" y1="'+top+'" y2="'+(height-bottom)+'" visibility="hidden"/>'+
   series.map(s=>'<path d="'+line(s.points)+'" fill="none" stroke="'+s.color+'" stroke-width="2" stroke-linejoin="round" stroke-linecap="round"/>').reverse().join('')+
   series.map(s=>{const v=s.points.at(-1);return v===null?'':'<circle cx="'+x(weeks.length-1)+'" cy="'+y(v)+'" r="4" fill="'+s.color+'" class="race-dot"/>';}).reverse().join('')+'</svg>';
 }
 function show(i){
  active=Math.max(0,Math.min(weeks.length-1,i));
  const cross=canvas.querySelector('.race-cross');
  cross.setAttribute('x1',x(active));cross.setAttribute('x2',x(active));cross.setAttribute('visibility','visible');
  tip.innerHTML='<strong>Semana '+weeks[active].number+'</strong>'+series.map(s=>({s,v:s.points[active]})).filter(r=>r.v!==null).sort((a,b)=>b.v-a.v)
   .map(({s,v})=>'<span><i style="background:'+s.color+'"></i><b>'+number(v)+'</b>'+esc(s.name)+'</span>').join('');
  tip.hidden=false;
  const at=x(active),size=tip.offsetWidth;
  tip.style.left=Math.max(0,Math.min(width-size,at>width/2?at-size-12:at+12))+'px';
 }
 const hide=()=>{tip.hidden=true;canvas.querySelector('.race-cross')?.setAttribute('visibility','hidden');};
 const point=e=>show(Math.round((e.clientX-plot.getBoundingClientRect().left-left)/(width-left-right)*(weeks.length-1)));
 plot.addEventListener('pointermove',point);plot.addEventListener('pointerdown',point);
 plot.addEventListener('pointerleave',e=>{if(e.pointerType==='mouse')hide();});
 plot.addEventListener('focus',()=>{if(tip.hidden)show(active);});plot.addEventListener('blur',hide);
 plot.addEventListener('keydown',e=>{
  const step={ArrowLeft:-1,ArrowRight:1}[e.key];
  if(step){e.preventDefault();show(active+step);}
 });
 draw();
 if(typeof ResizeObserver==='function'){
  const observer=new ResizeObserver(()=>{if(!plot.isConnected){observer.disconnect();return;}if(Math.abs(plot.clientWidth-width)>1){hide();draw();}});
  observer.observe(plot);
 }
}
