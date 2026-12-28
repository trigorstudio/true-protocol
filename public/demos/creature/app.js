import { $, esc, loadData } from './common.js';
import { translatePage, translator } from '../i18n.js';
import messages from './translations.js';

const t = translator(messages);
translatePage(t);
const { data, contributions } = await loadData();
const organs = [...data.organs, ...contributions.map(c => ({ ...c, live: true }))];
const newest = Date.parse(contributions.at(-1)?.createdAt ?? '');
const asleep = newest && Date.now() - newest > 24 * 60 * 60 * 1000;
const stage = $('#stage');

$('#body').innerHTML = `<svg viewBox="0 0 600 600" class="${asleep ? 'asleep' : ''}" aria-hidden="true">
<g class="breath">
<path class="tail" d="M430 430c90 20 120-40 95-90 55 60 25 170-105 165z"/>
<path class="foot" d="M205 500c-45 5-60 45-25 50h75c15-20 0-50-50-50zM395 500c45 5 60 45 25 50h-75c-15-20 0-50 50-50z"/>
<path class="skin" d="M300 120c125 0 178 98 172 220-5 118-68 190-172 190S133 458 128 340c-6-122 47-220 172-220z"/>
<path class="belly" d="M300 330c70 0 100 40 95 95-5 58-40 85-95 85s-90-27-95-85c-5-55 25-95 95-95z"/>
<path class="fold" d="M250 420q50 22 100 0M255 455q45 20 90 0"/>
<path class="hand" d="M150 350c-45 10-65 55-45 75s55-5 65-40zM450 350c45 10 65 55 45 75s-55-5-65-40z"/>
<g class="eyes"><circle cx="235" cy="245" r="48"/><circle cx="365" cy="245" r="48"/><g class="pupils"><circle cx="235" cy="245" r="24"/><circle cx="365" cy="245" r="24"/></g><path class="lids" d="M182 245a53 53 0 0 1 106 0zM312 245a53 53 0 0 1 106 0z"/></g>
<path class="mouth" d="M272 312q28 24 56 0"/>
</g></svg>`;

const layer = $('#organs');
for (const organ of organs) {
  const x = Math.min(99, organ.cell?.x ?? 50), y = Math.min(99, organ.cell?.y ?? 50);
  const spot = document.createElement('button');
  spot.type = 'button';
  spot.className = 'organ';
  spot.style.left = `${x}%`; spot.style.top = `${y}%`;
  spot.setAttribute('aria-label', t(organ.name));
  if (organ.live) {
    const frame = document.createElement('iframe');
    frame.setAttribute('sandbox', organ.scripts ? 'allow-scripts' : '');
    frame.setAttribute('referrerpolicy', 'no-referrer');
    frame.tabIndex = -1;
    frame.srcdoc = organ.document ?? `<!doctype html><meta charset="utf-8"><meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src 'unsafe-inline'"><style>html,body{margin:0;width:100%;height:100%;overflow:hidden}</style><style>${organ.css.replace(/<\/style/gi, '<\\/style')}</style>${organ.html}`;
    spot.append(frame);
  } else spot.innerHTML = `<svg viewBox="0 0 100 100" aria-hidden="true">${organ.svg}</svg>`;
  spot.onclick = event => {
    event.stopPropagation();
    $('#label').innerHTML = `<b>${esc(t(organ.name))}</b> ${esc(String(organ.author ?? '').replace('contributeur-web', ''))}`;
  };
  layer.append(spot);
}

stage.addEventListener('click', event => {
  const box = stage.getBoundingClientRect();
  const x = Math.floor((event.clientX - box.left) / box.width * 100), y = Math.floor((event.clientY - box.top) / box.height * 100);
  const mark = $('#mark');
  mark.hidden = false;
  mark.style.left = `${x}%`; mark.style.top = `${y}%`;
  $('true-connect').setAttribute('cell', `${Math.max(0, Math.min(99, x))},${Math.max(0, Math.min(99, y))}`);
  $('#label').textContent = t('Ça poussera ici.');
});
addEventListener('pointermove', event => {
  const box = stage.getBoundingClientRect();
  const dx = event.clientX - box.left - box.width / 2, dy = event.clientY - box.top - box.height * .4, far = Math.hypot(dx, dy) || 1;
  $('.pupils')?.setAttribute('transform', `translate(${dx / far * 18} ${dy / far * 18})`);
});
