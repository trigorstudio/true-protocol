import { $, esc, loadData, readStore, store } from './common.js';
import { renderContributions } from '../live-content.js';
import { translatePage, translator } from '../i18n.js';
import { initVotes } from '../votes.js';
import messages from './translations.js';

const t = translator(messages);
translatePage(t);
const shapes = {
 tree:'<rect x="29" y="36" width="7" height="20" rx="2" fill="#9e7851"/><circle cx="32" cy="25" r="19" fill="#7daa6c"/><circle cx="22" cy="28" r="13" fill="#89b674"/><circle cx="41" cy="30" r="14" fill="#6f9c60"/><circle cx="27" cy="18" r="8" fill="#9cc886"/><circle cx="36" cy="32" r="3" fill="#e59b72"/>',
 house:'<rect x="14" y="27" width="36" height="27" rx="4" fill="#f5e0ad"/><path d="M8 29L32 9 56 29Z" fill="#db9a85"/><rect x="27" y="36" width="12" height="18" rx="5" fill="#9fbdad"/><rect x="17" y="33" width="7" height="8" rx="2" fill="#a7d7d6"/><rect x="41" y="33" width="6" height="8" rx="2" fill="#a7d7d6"/>',
 flower:'<path d="M31 53V31M31 45Q15 30 17 44Q20 51 31 49M31 43Q47 29 48 42Q42 51 31 49" fill="#77a668" stroke="#77a668" stroke-width="3"/><g fill="#eaa6a5"><circle cx="32" cy="16" r="8"/><circle cx="21" cy="25" r="8"/><circle cx="43" cy="25" r="8"/><circle cx="26" cy="36" r="8"/><circle cx="39" cy="36" r="8"/></g><circle cx="32" cy="26" r="7" fill="#f5d987"/>',
 mushroom:'<rect x="27" y="27" width="11" height="27" rx="4" fill="#f8e9bf"/><path d="M9 31Q12 7 32 8Q53 9 56 31Z" fill="#d08f87"/><circle cx="25" cy="20" r="5" fill="#fff3cf"/><circle cx="41" cy="23" r="4" fill="#fff3cf"/>',
 water:'<path d="M8 35Q18 29 28 35T52 35M14 45Q25 39 38 45" stroke="#78b9c5" stroke-width="3" fill="none"/><ellipse cx="37" cy="24" rx="14" ry="7" fill="#9dbd84"/><circle cx="40" cy="20" r="4" fill="#efb6bb"/>',
 path:'<path d="M0 24H64V42H0Z" fill="#e3cfa2"/><circle cx="14" cy="31" r="2" fill="#c5b38b"/><circle cx="43" cy="36" r="2" fill="#c5b38b"/>',
 grass:'<path d="M21 48L23 42 27 48M39 26L41 21 44 27" stroke="#a1c17f" stroke-width="2" fill="none"/>'
};
const svg = kind => `<svg viewBox="0 0 64 64" aria-hidden="true">${shapes[kind] || shapes.grass}</svg>`;
const playerSvg = '<svg class="player" viewBox="0 0 64 64" aria-hidden="true"><ellipse cx="32" cy="55" rx="13" ry="3" fill="#74936855"/><path d="M24 36L18 49H46L40 36Z" fill="#e6b673"/><path d="M25 48V57M38 48V57" stroke="#665d54" stroke-width="5"/><circle cx="32" cy="25" r="11" fill="#efd1aa"/><path d="M19 24Q18 9 32 10Q47 10 45 25L39 19 25 19Z" fill="#7e6355"/><path d="M17 20H48L43 12H23Z" fill="#eacb88"/><circle cx="28" cy="25" r="1.2" fill="#4c5144"/><circle cx="36" cy="25" r="1.2" fill="#4c5144"/><path d="M29 30Q32 33 35 30" stroke="#bf8c78" fill="none"/></svg>';
try {
 const { data, contributions } = await loadData();
 const width = Math.min(16, Math.max(4, Number(data.width)||10)), height = Math.min(12, Math.max(4,Number(data.height)||8));
 const cells = Array.isArray(data.cells) ? data.cells : [], watered = new Set(readStore('sandbox.watered',[]));
 let x = 1, y = height - 2, votes;
 const cell = (a,b) => cells.find(c=>c.x===a&&c.y===b);
 function render() {
   $('#world').style.gridTemplateColumns=`repeat(${width},minmax(0,1fr))`; $('#world').style.aspectRatio=`${width}/${height}`;
   $('#world').innerHTML = Array.from({length:width*height},(_,i)=>{const a=i%width,b=Math.floor(i/width),c=cell(a,b);return `<button class="tile ${a===x&&b===y?'selected':''} ${watered.has(`${a},${b}`)?'watered':''}" data-x="${a}" data-y="${b}" data-kind="${esc(c?.kind||'grass')}" aria-label="${esc(t('{0}, case {1}, {2}',t(c?.name||'Herbe douce'),a+1,b+1))}" aria-pressed="${a===x&&b===y}">${svg(c?.kind)}${a===x&&b===y?playerSvg:''}</button>`;}).join('');
   const c=cell(x,y); $('#tile-title').textContent=t(c?.name||'Une place pour ton imagination'); $('#tile-story').textContent=t(c?.story||'Une cabane, une fleur, un nouvel ami… Que pourrait-on ajouter ici ?'); $('#tile-art').innerHTML=svg(c?.kind||'flower');
   const ajouts = contributions.filter(a=>a.cell?.x===x&&a.cell?.y===y);
   $('#tile-votes').innerHTML=votes ? [c?.name&&votes.button(`depart/case-${x}-${y}`),...ajouts.map(a=>`<span>${esc(a.name.replaceAll('-',' '))}</span>${votes.button(`ajout/${a.slug}`)}`)].filter(Boolean).join('') : '';
   $('#flower-count').textContent=t(watered.size===1?'{0} fleur arrosée':'{0} fleurs arrosées',watered.size);
   $('true-connect')?.setAttribute('cell', `${x},${y}`);
 }
 function move(dx,dy){x=Math.max(0,Math.min(width-1,x+dx));y=Math.max(0,Math.min(height-1,y+dy));render();}
 $('#world').onclick=e=>{const b=e.target.closest('[data-x]');if(b){x=+b.dataset.x;y=+b.dataset.y;render();}};
 document.querySelectorAll('[data-step]').forEach(b=>b.onclick=()=>move(...b.dataset.step.split(',').map(Number)));
 window.addEventListener('keydown',e=>{if(e.defaultPrevented||e.target.closest('input,textarea,select,button,.language-picker'))return;const steps={ArrowLeft:[-1,0],ArrowRight:[1,0],ArrowUp:[0,-1],ArrowDown:[0,1]};if(steps[e.key]){e.preventDefault();move(...steps[e.key]);}});
 $('#water').onclick=()=>{if(cell(x,y)?.kind!=='flower'){$('#status').textContent=t('Promène-toi sur une fleur pour l’arroser.');$('#tile-story').textContent=t('Va sur une case avec une fleur, puis arrose-la.');return;}watered.add(`${x},${y}`);store('sandbox.watered',[...watered]);render();$('#tile-story').textContent=t('Merci ! Cette petite fleur se sent beaucoup mieux.');};
 render();
 renderContributions('sandbox-2d', contributions);
 votes = initVotes('sandbox-2d', { data, contributions }, { t, open: ({ source }, test) => {
   const place = source.cell ?? source;
   if (!Number.isInteger(place.x)) return false;
   if (!test) { x = place.x; y = place.y; render(); }
   return true;
 } });
 render();
} catch { $('#world').innerHTML=`<p class="empty">${esc(t('Le jardin se repose. Recharge la page.'))}</p>`; }
