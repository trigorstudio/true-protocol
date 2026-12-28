import { $, esc, loadData } from './common.js';
import { translatePage, translator } from '../i18n.js';
import { PORTES as doors, fenetre, installe, plan } from './etages.js';
import { initVotes } from '../votes.js';
import { creeRelief } from './relief.js';
import messages from './translations.js';

const t = translator(messages);
translatePage(t);
const { data, contributions } = await loadData();
const flats = installe([...data.rooms, ...contributions.filter(c => c.image)]);
const highest = Math.max(0, ...[...flats.keys()].map(key => Number(key.split(',')[1])));
// Un nouvel étage n'apparaît que lorsque tous les appartements en dessous sont habités.
const top = flats.size === (highest + 1) * doors ? highest + 1 : highest;

let html = '';
for (let y = top; y >= 0; y--) for (let x = 0; x < doors; x++) {
  const room = flats.get(`${x},${y}`);
  const vue = fenetre(room?.slug ?? `${x},${y}`);
  const style = `--x:${vue.x}%;--y:${vue.y}%;--w:${vue.w}%;--h:${vue.h}%;--px:${vue.px};--py:${vue.py}`;
  html += room
    ? `<button class="flat" data-door="${x},${y}" style="${style}" aria-label="${esc(t('Regarder chez {0}', t(room.name)))}"><span class="window" data-panes="${vue.volets}"><img loading="lazy" src="${esc(room.image)}" alt=""></span></button>`
    : `<button class="flat empty" data-door="${x},${y}" style="${style}" aria-pressed="false" aria-label="${esc(t('Appartement libre : prendre une photo'))}"><span class="window" data-panes="${vue.volets}">+</span></button>`;
}
const building = $('#building');
building.innerHTML = html;
// L'image va d'un bord à l'autre quand la souris traverse la fenêtre : 0 et 100 calent ses bords sur ceux de la vitre.
const relief = creeRelief();
const glisse = matchMedia('(prefers-reduced-motion:reduce)');
building.querySelectorAll('.window img').forEach(img => {
  const vitre = img.parentElement, porte = vitre.parentElement;
  const cadre = () => {
    if (!img.naturalWidth) return;
    const { iw, ih } = plan(img.naturalWidth / img.naturalHeight, vitre.clientWidth / vitre.clientHeight);
    vitre.style.setProperty('--iw', iw);
    vitre.style.setProperty('--ih', ih);
  };
  img.addEventListener('load', cadre);
  cadre();
  porte.addEventListener('pointermove', event => {
    if (event.pointerType !== 'mouse' || glisse.matches) return;
    const r = vitre.getBoundingClientRect();
    const part = (v, debut, taille) => Math.min(100, Math.max(0, (v - debut) / taille * 100));
    const x = part(event.clientX, r.left, r.width), y = part(event.clientY, r.top, r.height);
    vitre.style.setProperty('--px', x);
    vitre.style.setProperty('--py', y);
    relief.suit(img, x / 50 - 1, y / 50 - 1);
  });
  porte.addEventListener('pointerleave', () => { vitre.style.removeProperty('--px'); vitre.style.removeProperty('--py'); relief.quitte(); });
});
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
  dialog.querySelector('.votes').innerHTML = votes.button(room.slug ? `ajout/${room.slug}` : `depart/appart-${room.cell.x}-${room.cell.y}`);
  dialog.showModal();
}
const votes = initVotes('immeuble', { data, contributions: contributions.filter(c => c.image) }, { t, open: ({ source }, test) => {
  if (!test) visite(source);
  return true;
} });
$('#flat').onclick = event => { if (event.target === event.currentTarget) event.currentTarget.close(); };
$('.street').scrollTop = 1e6;
