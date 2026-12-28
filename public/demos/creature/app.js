import { $, esc, loadData } from './common.js';
import { translatePage, translator } from '../i18n.js';
import { ajoute, borne, cadre, copie, lerp, naissance, pas, PAS, pavage, stable } from './form.js';
import { initVotes } from '../votes.js';
import messages from './translations.js';

const t = translator(messages);
translatePage(t);
const { data, contributions } = await loadData();
const newest = Date.parse(contributions.at(-1)?.createdAt ?? '');
const asleep = newest && Date.now() - newest > 24 * 60 * 60 * 1000;

const TEINTES = ['#d1495b', '#3bb3a3', '#4d9de0', '#6a4c93', '#e8743b', '#fff7e3'];
const CHAIRS = ['#f4a88c', '#ef9478', '#f7bca2', '#e98873'];
const f = v => v.toFixed(1);
const couleur = (liste, id) => liste[[...id].reduce((h, c) => (h * 31 + c.charCodeAt(0)) % 9973, 7) % liste.length];
const oeil = asleep
  ? '<path d="M-24 0Q0 20 24 0" fill="none" stroke="#7a1f4b" stroke-width="6" stroke-linecap="round"/>'
  : '<circle r="28" fill="#fff7e3"/><circle class="pupil" r="14" fill="#2b1433"/>';
const VISAGE = {
  c1: oeil, c2: oeil,
  c3: asleep ? '<ellipse cy="4" rx="10" ry="7" fill="#7a1f4b"/>'
    : '<path d="M-30-10Q0 0 30-10 26 26 0 26T-30-10z" fill="#2b1433"/><path d="M-20-7l5 12 6-9zM6-5l5 11 7-13z" fill="#fff7e3"/><path d="M-13 19Q0 6 14 19 0 28-13 19z" fill="#d1495b"/>',
};

// Un dessin publié devient une image SVG : aucun script, aucun accès à la page, et il reste net à toute taille.
function enImage({ html = '', css = '' }) {
  const page = new DOMParser().parseFromString(html, 'text/html');
  const style = page.createElement('style');
  style.textContent = `html,body{margin:0;width:200px;height:200px}${css}`;
  page.body.prepend(style);
  page.body.setAttribute('style', 'position:relative;margin:0;width:200px;height:200px;overflow:hidden');
  const corps = new XMLSerializer().serializeToString(page.body);
  return source(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 200 200" width="200" height="200"><foreignObject width="200" height="200">${corps}</foreignObject></svg>`);
}
const source = svg => `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;

const pieces = [
  ...data.pieces.map(p => ({ ...p, name: t(p.name), image: source(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="${p.anchor.startsWith('case') ? '-32 -32 64 64' : '-45 -86 90 90'}">${p.svg}</svg>`) })),
  ...contributions.map(c => ({ ...c, id: c.slug, image: enImage(c) })),
].map(p => {
  const [type, voisins = ''] = (p.anchor ?? 'maillon:').split(':');
  return { ...p, type: type === 'case' ? 'case' : 'maillon', entre: voisins.split(',') };
});
const parId = new Map(pieces.map(p => [p.id, p]));
const votes = initVotes('creature', { data, contributions }, { t, open: ({ source: piece }, test) => {
  if (!test) montre(parId.get(piece.id ?? piece.slug));
  return true;
} });
function montre(piece) {
  $('#label').innerHTML = `<b>${esc(piece.name)}</b> ${esc(String(piece.author ?? '').replace('contributeur-web', ''))} ${votes.button(`${piece.slug ? 'ajout' : 'depart'}/${piece.id}`)}`;
}

const corps = naissance();
pieces.forEach((p, i) => { ajoute(corps, p); if (i < pieces.length - 1) stable(corps, 5); });

function cote(s, i) {
  const p = s.links[i], q = s.links[(i + 1) % s.links.length], d = Math.hypot(q.x - p.x, q.y - p.y) || 1;
  return { p, q, d, nx: (q.y - p.y) / d, ny: -(q.x - p.x) / d };
}
function polygone(Q) { return `M${Q.map(p => `${f(p.x)} ${f(p.y)}`).join('L')}z`; }
function dessin(p, taille, bas = false) {
  return `<image class="organ" data-organ="${esc(p.id)}" href="${esc(p.image)}" x="${f(-taille / 2)}" y="${f(bas ? 6 - taille : -taille / 2)}" width="${f(taille)}" height="${f(taille)}"/>`;
}

let cibles = [], choisie = '';
function peint(s, fini) {
  const { polys, points } = pavage(s), n = s.links.length, contour = polygone(s.links);
  let dehors = '', chaine = '', cases = '', plus = '';
  s.links.forEach((l, i) => {
    const { p, q, d, nx, ny } = cote(s, i), a = Math.atan2(q.y - p.y, q.x - p.x) * 180 / Math.PI, mx = (p.x + q.x) / 2, my = (p.y + q.y) / 2, h = f(d / 2);
    const piece = parId.get(l.id);
    if (piece) {
      let place = 1;
      for (const o of s.links) {
        const loin = (o.x - mx) * nx + (o.y - my) * ny, travers = Math.abs((o.x - mx) * ny - (o.y - my) * nx);
        if (loin > 30 && loin < 130 && travers < 44) place = Math.min(place, Math.max(.4, (loin - 20) / 100));
      }
      dehors += `<g transform="translate(${f(mx + nx * 10)} ${f(my + ny * 10)})rotate(${f(a)})scale(${(place * Math.min(1, l.len)).toFixed(2)})">${dessin(piece, 92, true)}</g>`;
    }
    chaine += `<path transform="translate(${f(mx)} ${f(my)})rotate(${f(a)})" d="M-${h}-15Q0-7 ${h}-15A15 15 0 0 1 ${h} 15Q0 7-${h} 15A15 15 0 0 1-${h}-15z" fill="${piece ? couleur(TEINTES, l.id) : '#a83a5a'}"/>`;
  });
  // Deux cases voisines n'ont jamais la même teinte tant qu'il en reste une libre.
  const teintes = [];
  polys.forEach((Q, i) => {
    const prises = Q.map(p => teintes[p.k]);
    const libre = CHAIRS.findIndex((_, k) => !prises.includes((i + k) % CHAIRS.length));
    teintes.push((i + Math.max(0, libre)) % CHAIRS.length);
  });
  s.cells.forEach((c, i) => {
    const Q = polys[i];
    if (Q.length < 3) return;
    let r = 120;
    Q.forEach((p, k) => { const q = Q[(k + 1) % Q.length]; r = Math.min(r, Math.abs((q.x - p.x) * (c.y - p.y) - (q.y - p.y) * (c.x - p.x)) / (Math.hypot(q.x - p.x, q.y - p.y) || 1)); });
    s.links.forEach((p, k) => {
      const q = s.links[(k + 1) % n], u = borne(((c.x - p.x) * (q.x - p.x) + (c.y - p.y) * (q.y - p.y)) / ((q.x - p.x) ** 2 + (q.y - p.y) ** 2 || 1), 0, 1);
      r = Math.min(r, Math.hypot(c.x - lerp(p.x, q.x, u), c.y - lerp(p.y, q.y, u)) - 14);
    });
    r = borne(r, 0, 90);
    // Le trait a la couleur de la case : il ferme les joints au lieu de les souligner.
    const chair = CHAIRS[teintes[i]];
    const piece = parId.get(c.id);
    cases += `<path d="${polygone(Q)}" fill="${chair}" stroke="${chair}"/><g transform="translate(${f(c.x)} ${f(c.y)})">${piece ? dessin(piece, r * 1.7) : `<g transform="scale(${(r / 38).toFixed(2)})">${VISAGE[c.id] ?? ''}</g>`}</g>`;
  });
  cibles = [];
  const cible = (x, y, r, anchor, nom) => {
    cibles.push(anchor);
    return `<g class="spot" tabindex="0" role="button" aria-label="${esc(nom)}" aria-pressed="${anchor === choisie}" data-spot="${cibles.length - 1}" transform="translate(${f(x)} ${f(y)})"><circle class="zone" r="${r}"/><circle class="dot" r="${r > 16 ? 6 : 4}"/><g class="plus"><circle r="15"/><path d="M-7 0H7M0-7V7"/></g></g>`;
  };
  if (fini) points.forEach(p => { plus += cible(p.x, p.y, 15, `case:${p.entre.join()}`, t('Ajouter une case ici')); });
  s.links.forEach((p, i) => {
    plus += fini ? cible(p.x, p.y, 19, `maillon:${s.links[(i + n - 1) % n].id},${p.id}`, t('Ajouter un maillon ici'))
      : `<circle class="dot" cx="${f(p.x)}" cy="${f(p.y)}" r="6"/>`;
  });
  const b = cadre(s.links), m = 108, w = Math.max(440, b.x1 - b.x0 + 2 * m), h = Math.max(440, b.y1 - b.y0 + 2 * m);
  const stage = $('#stage');
  stage.setAttribute('viewBox', [(b.x0 + b.x1 - w) / 2, (b.y0 + b.y1 - h) / 2, w, h].map(f).join(' '));
  stage.innerHTML = `<defs><clipPath id="skin"><path d="${contour}"/></clipPath></defs><g class="${asleep ? 'asleep' : 'breath'}">${dehors}<g clip-path="url(#skin)">${cases}</g>${chaine}${plus}</g>`;
}

function vit() {
  pas(corps);
  peint(corps, corps.age >= PAS);
  if (corps.age < PAS) requestAnimationFrame(vit);
}
if (matchMedia('(prefers-reduced-motion: reduce)').matches || !pieces.length) stable(corps);
if (corps.age < PAS) vit(); else peint(copie(corps), true);

function choisit(target) {
  const spot = target.closest('[data-spot]');
  if (spot) {
    choisie = cibles[spot.dataset.spot];
    $('#stage').querySelectorAll('[data-spot]').forEach(s => s.setAttribute('aria-pressed', String(s === spot)));
    $('#label').textContent = t(choisie.startsWith('case') ? 'Une nouvelle case poussera ici.' : 'Un nouveau maillon poussera ici.');
    const widget = $('true-connect');
    widget.setAttribute('anchor', choisie);
    widget.open?.();
    return;
  }
  const organ = parId.get(target.closest('[data-organ]')?.dataset.organ);
  if (organ) montre(organ);
}
$('#stage').addEventListener('click', event => choisit(event.target));
$('#stage').addEventListener('keydown', event => {
  if (event.key !== 'Enter' && event.key !== ' ') return;
  event.preventDefault();
  choisit(event.target);
});
addEventListener('pointermove', event => {
  const box = $('#stage').getBoundingClientRect();
  const dx = event.clientX - box.left - box.width / 2, dy = event.clientY - box.top - box.height / 2, far = Math.max(120, Math.hypot(dx, dy));
  $('#stage').style.setProperty('--look', `${f(dx / far * 11)}px,${f(dy / far * 11)}px`);
});
