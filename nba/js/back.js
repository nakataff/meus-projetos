/* DE LA QUADRA — voltar para a página anterior, no ponto em que ela estava.
 * No app instalado (sem a barra do navegador) este é o único botão de voltar. */
const ROOT=new URL('../',import.meta.url),KEY='dlq-scroll-v1',LIMIT=40;
const pageKey=()=>location.pathname+location.search;
const ICON='<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m14 6-6 6 6 6"/></svg>';
// Só usa o histórico quando a página anterior também é do site.
export function cameFromSite(referrer,historyLength,root=ROOT.href,nav=globalThis.navigation){
 // Navegadores novos informam a entrada anterior; os demais usam a origem do link.
 if(nav?.currentEntry&&nav.currentEntry.index>=0)
  return String(nav.entries()[nav.currentEntry.index-1]?.url||'').startsWith(root);
 return historyLength>1&&String(referrer||'').startsWith(root);
}
// Página aberta direto (notificação, link compartilhado): sobe um nível.
export function parentPath(page,search=''){
 const team=new URLSearchParams(search).get('team');
 if(page==='player')return /^[A-Za-z]{3}$/.test(team||'')?'equipe/?id='+team.toUpperCase():'melhores/';
 return {team:'equipes/',game:'jogos/',records:'melhores/',draft:'melhores/'}[page]||'';
}
function saved(){try{return JSON.parse(sessionStorage.getItem(KEY))||[];}catch{return [];}}
function savePosition(){
 try{
  const rows=saved().filter(([key])=>key!==pageKey());
  rows.push([pageKey(),Math.round(window.scrollY)]);
  sessionStorage.setItem(KEY,JSON.stringify(rows.slice(-LIMIT)));
 }catch{}
}
// O conteúdo chega depois do HTML, então o navegador não consegue rolar sozinho.
// Espera a página ter altura suficiente e para assim que a pessoa mexer na tela.
function restorePosition(){
 if(performance.getEntriesByType?.('navigation')[0]?.type!=='back_forward')return;
 const top=saved().find(([key])=>key===pageKey())?.[1];
 if(!top)return;
 const events=['wheel','touchstart','pointerdown','keydown'];
 let settle=0;
 const apply=()=>{
  if(document.documentElement.scrollHeight<top+innerHeight)return;
  if(Math.abs(scrollY-top)>2)scrollTo({top,behavior:'instant'});
  if(!settle)settle=setTimeout(stop,1500);
 };
 const observer=new ResizeObserver(apply);
 const limit=setTimeout(stop,10000);
 function stop(){observer.disconnect();clearTimeout(settle);clearTimeout(limit);events.forEach(type=>removeEventListener(type,stop));}
 events.forEach(type=>addEventListener(type,stop,{passive:true}));
 observer.observe(document.body);apply();
}
export function mountBack(){
 const page=document.body.dataset.page,inSite=cameFromSite(document.referrer,history.length);
 addEventListener('pagehide',savePosition);
 restorePosition();
 if(page==='home'&&!inSite)return;
 const go=()=>{if(inSite)history.back();else location.replace(new URL(parentPath(page,location.search),ROOT).href);};
 const button=className=>{
  const b=document.createElement('button');
  b.type='button';b.className=className;b.innerHTML=ICON+'<span>Voltar</span>';
  b.setAttribute('aria-label','Voltar para a página anterior');b.addEventListener('click',go);return b;
 };
 document.querySelector('.dlq-top')?.after(button('dlq-back'));
 const dock=document.querySelector('.dlq-dock');
 if(dock){dock.classList.add('has-back');dock.querySelector('.dlq-dock-home')?.before(button('dlq-dock-back'));}
}
