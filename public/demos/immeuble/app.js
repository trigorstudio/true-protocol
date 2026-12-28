import { $, esc, loadData } from './common.js';
import { translatePage, translator } from '../i18n.js';
import { initVotes } from '../votes.js';
import messages from './translations.js';

const t = translator(messages);
translatePage(t);
const { data, contributions } = await loadData();
const doors = 3;
const flats = new Map();
const place = room => {
  let { x, y } = room.cell ?? {};
  // Deux personnes peuvent viser la même porte : la seconde prend la suivante.
  if (!(x < doors) || !(y < 400)) x = y = 0;
  while (flats.has(`${x},${y}`)) if (++x === doors) { x = 0; y++; }
  flats.set(`${x},${y}`, room);
};
data.rooms.forEach(place);
contributions.filter(c => c.image).forEach(place);
const highest = Math.max(0, ...[...flats.keys()].map(key => Number(key.split(',')[1])));
// Un nouvel étage n'apparaît que lorsque tous les appartements en dessous sont habités.
const top = flats.size === (highest + 1) * doors ? highest + 1 : highest;

let html = '';
for (let y = top; y >= 0; y--) for (let x = 0; x < doors; x++) {
  const room = flats.get(`${x},${y}`);
  html += room
    ? `<button class="flat" data-door="${x},${y}" aria-label="${esc(t(room.name))}"><img loading="lazy" src="${esc(room.image)}" alt=""></button>`
    : `<button class="flat empty" data-door="${x},${y}" aria-pressed="false" aria-label="${esc(t('Appartement libre : prendre une photo'))}">+</button>`;
}
const building = $('#building');
building.innerHTML = html;
building.onclick = event => {
  const button = event.target.closest('[data-door]');
  if (!button) return;
  const room = flats.get(button.dataset.door);
  if (!room) {
    building.querySelector('[aria-pressed="true"]')?.setAttribute('aria-pressed', 'false');
    button.setAttribute('aria-pressed', 'true');
    $('true-connect').setAttribute('cell', button.dataset.door);
    $('true-connect').open?.({ camera: true });
    return;
  }
  visite(room);
};
function visite(room) {
  const dialog = $('#flat');
  dialog.querySelector('img').src = room.image;
  dialog.querySelector('h2').textContent = t(room.name);
  dialog.querySelector('p').textContent = t(room.caption ?? '');
  dialog.querySelector('small').textContent = String(room.author ?? '').replace('contributeur-web', '');
  dialog.querySelector('.votes').innerHTML = votes.button(room.slug ? `ajout/${room.slug}` : `depart/appart-${room.cell.x}-${room.cell.y}`);
  dialog.showModal();
}
const votes = initVotes('immeuble', { data, contributions: contributions.filter(c => c.image) }, { t, open: ({ source }, test) => {
  if (!test) visite(source);
  return true;
} });
$('#flat').onclick = event => { if (event.target === event.currentTarget) event.currentTarget.close(); };
$('.street').scrollTop = 1e6;
