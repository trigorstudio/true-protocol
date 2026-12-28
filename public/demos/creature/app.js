import { $, esc, loadData } from './common.js';
import { translatePage, translator } from '../i18n.js';
import { ajoute, borne, cadre, copie, dedans, espace, lerp, naissance, pas, PAS, pavage, stable } from './form.js';
import { estTrou, joue, reaction } from './play.js';
import { apercu } from '../live-content.js';
import { initVotes } from '../votes.js';
import messages from './translations.js';

const t = translator(messages);
translatePage(t);
if (apercu) document.documentElement.classList.add('apercu');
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

// Cadre réel d'un dessin SVG, sans le vide autour. Seules les formes sont recopiées : rien du contenu publié n'entre dans la page.
const FORMES = new Set(['g', 'path', 'circle', 'ellipse', 'rect', 'line', 'polyline', 'polygon']);
const GEOMETRIE = ['d', 'cx', 'cy', 'r', 'rx', 'ry', 'x', 'y', 'width', 'height', 'x1', 'y1', 'x2', 'y2', 'points', 'transform'];
const SVG = 'http://www.w3.org/2000/svg';
function dessinReel(racine) {
  const feuilles = [], calque = document.createElementNS(SVG, 'svg');
  (function recopie(source, cible, trait) {
    for (const enfant of source.children) {
      const nom = enfant.localName;
      if (!FORMES.has(nom)) continue;
      const forme = document.createElementNS(SVG, nom);
      for (const a of GEOMETRIE) if (enfant.hasAttribute(a)) forme.setAttribute(a, enfant.getAttribute(a));
      const epaisseur = { couleur: enfant.getAttribute('stroke') ?? trait.couleur, largeur: Number(enfant.getAttribute('stroke-width') ?? trait.largeur) || 0 };
      cible.append(forme);
      if (nom === 'g') recopie(enfant, forme, epaisseur);
      else feuilles.push([forme, epaisseur.couleur && epaisseur.couleur !== 'none' ? epaisseur.largeur / 2 : 0]);
    }
  })(racine, calque, { couleur: '', largeur: 1 });
  calque.style.cssText = 'position:absolute;width:0;height:0;overflow:hidden;visibility:hidden';
  document.body.append(calque);
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
  try {
    for (const [forme, bord] of feuilles) {
      const b = forme.getBBox(), m = calque.getCTM().inverse().multiply(forme.getCTM());
      for (const [x, y] of [[b.x - bord, b.y - bord], [b.x + b.width + bord, b.y - bord], [b.x - bord, b.y + b.height + bord], [b.x + b.width + bord, b.y + b.height + bord]]) {
        const p = new DOMPoint(x, y).matrixTransform(m);
        x0 = Math.min(x0, p.x); y0 = Math.min(y0, p.y); x1 = Math.max(x1, p.x); y1 = Math.max(y1, p.y);
      }
    }
  } catch { return null; } finally { calque.remove(); }
  const marge = Math.max(x1 - x0, y1 - y0) * .04;
  return x1 > x0 && y1 > y0 ? { x: x0 - marge, y: y0 - marge, w: x1 - x0 + 2 * marge, h: y1 - y0 + 2 * marge } : null;
}
// Le même cadre, dans la page de 200 × 200 où le dessin publié est affiché.
function cadrePublie(html) {
  const svgs = new DOMParser().parseFromString(html, 'text/html').querySelectorAll('svg');
  const [x, y, w, h] = (svgs[0]?.getAttribute('viewBox') ?? '').trim().split(/[\s,]+/).map(Number);
  const reel = svgs.length === 1 && w > 0 && h > 0 ? dessinReel(svgs[0]) : null;
  if (!reel) return null;
  const k = 200 / Math.max(w, h), gauche = Math.max(0, (200 - w * k) / 2 + (reel.x - x) * k), haut = Math.max(0, (200 - h * k) / 2 + (reel.y - y) * k);
  const large = Math.min(200 - gauche, reel.w * k), long = Math.min(200 - haut, reel.h * k);
  return large > 8 && long > 8 ? { x: gauche, y: haut, w: large, h: long } : null;
}

// Un dessin publié devient une image SVG : aucun script, aucun accès à la page, et il reste net à toute taille.
function enImage({ html = '', css = '' }, vue = { x: 0, y: 0, w: 200, h: 200 }) {
  const page = new DOMParser().parseFromString(html, 'text/html');
  const style = page.createElement('style');
  style.textContent = `html,body{margin:0;width:200px;height:200px}${css}`;
  page.body.prepend(style);
  page.body.setAttribute('style', 'position:relative;margin:0;width:200px;height:200px;overflow:hidden');
  const corps = new XMLSerializer().serializeToString(page.body);
  return source(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="${vue.x} ${vue.y} ${vue.w} ${vue.h}" width="${vue.w}" height="${vue.h}"><foreignObject width="200" height="200">${corps}</foreignObject></svg>`);
}
const source = svg => `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;

const pieces = [
  ...data.pieces.map(p => ({ ...p, name: t(p.name), svg: `<svg xmlns="${SVG}" viewBox="-45 -86 90 90">${p.svg}</svg>` })),
  ...contributions.map(c => ({ ...c, id: c.slug })),
].map(p => {
  const [genre, voisins = ''] = (p.anchor ?? 'maillon:').split(':'), trou = Boolean(p.slug) && estTrou(p);
  const type = genre === 'case' || trou ? 'case' : 'maillon', piece = { ...p, type, trou, entre: voisins.split(','), react: reaction(p) };
  if (p.slug) {
    const vue = type === 'case' ? cadrePublie(p.html) : null;
    return { ...piece, image: enImage(p, vue ?? undefined), forme: vue ? vue.w / vue.h : 1 };
  }
  const vue = type === 'case' ? dessinReel(new DOMParser().parseFromString(p.svg, 'image/svg+xml').documentElement) ?? { x: -32, y: -32, w: 64, h: 64 } : null;
  return { ...piece, forme: vue ? vue.w / vue.h : 1, image: source(vue ? p.svg.replace(/viewBox="[^"]*"/, `viewBox="${vue.x} ${vue.y} ${vue.w} ${vue.h}" width="${vue.w}" height="${vue.h}"`) : p.svg) };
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
const vivant = (penche, react, contenu) => `<g class="penche" data-penche="${penche}"><g class="reaction" data-react="${react}">${contenu}</g></g>`;
function dessin(p, w, h, bas = false) {
  return vivant(p.type, p.react, `<image class="organ" data-organ="${esc(p.id)}" href="${esc(p.image)}" x="${f(-w / 2)}" y="${f(bas ? 6 - h : -h / 2)}" width="${f(w)}" height="${f(h)}" preserveAspectRatio="xMidYMid meet"/>`);
}
// Le visage de départ : forme (largeur / hauteur) et échelle de chaque élément dans sa case.
const TRAITS = { c1: { forme: 1, haut: 58, y: 0, react: 'cligne' }, c2: { forme: 1, haut: 58, y: 0, react: 'cligne' }, c3: { forme: 1.5, haut: 42, y: -7, react: 'croque' } };

// Plus grand rectangle de cette forme qui tient dans la case sans toucher la chaîne.
function loge(Q, chair, forme) {
  const b = cadre(Q), cotes = Q.map((p, k) => {
    const q = Q[(k + 1) % Q.length], d = Math.hypot(q.x - p.x, q.y - p.y) || 1, nx = (q.y - p.y) / d, ny = -(q.x - p.x) / d;
    return { x: p.x, y: p.y, nx, ny };
  });
  const sens = Q.reduce((t, p, k) => { const q = Q[(k + 1) % Q.length]; return t + p.x * q.y - q.x * p.y; }, 0) > 0 ? 1 : -1;
  const pres = chair.filter(p => p.x > b.x0 - 90 && p.x < b.x1 + 90 && p.y > b.y0 - 90 && p.y < b.y1 + 90);
  let mieux = { x: (b.x0 + b.x1) / 2, y: (b.y0 + b.y1) / 2, h: 0 };
  for (let i = 1; i < 14; i++) for (let j = 1; j < 14; j++) {
    const x = lerp(b.x0, b.x1, i / 14), y = lerp(b.y0, b.y1, j / 14);
    let demi = 90;
    for (const c of cotes) demi = Math.min(demi, (((c.x - x) * c.nx + (c.y - y) * c.ny) * sens - 3) / (forme * Math.abs(c.nx) + Math.abs(c.ny)));
    if (demi * 2 <= mieux.h || !dedans(chair, x, y)) continue;
    for (const p of pres) demi = Math.min(demi, Math.max((Math.abs(p.x - x) - 17) / forme, Math.abs(p.y - y) - 17));
    if (demi * 2 > mieux.h) mieux = { x, y, h: demi * 2 };
  }
  return mieux;
}

let cibles = [], choisie = '';
function peint(s, fini) {
  const { polys, points } = pavage(s), n = s.links.length, contour = polygone(s.links);
  let dehors = '', chaine = '', cases = '', plus = '', trous = '', bords = '';
  const chair = [];
  s.links.forEach((p, i) => { const q = s.links[(i + 1) % n]; for (let u = 0; u < 1; u += .2) chair.push({ x: lerp(p.x, q.x, u), y: lerp(p.y, q.y, u) }); });
  s.links.forEach((l, i) => {
    const { p, q, d, nx, ny } = cote(s, i), a = Math.atan2(q.y - p.y, q.x - p.x) * 180 / Math.PI, mx = (p.x + q.x) / 2, my = (p.y + q.y) / 2, h = f(d / 2);
    const piece = parId.get(l.id);
    if (piece) {
      let place = 1;
      for (const o of s.links) {
        const loin = (o.x - mx) * nx + (o.y - my) * ny, travers = Math.abs((o.x - mx) * ny - (o.y - my) * nx);
        if (loin > 30 && loin < 130 && travers < 44) place = Math.min(place, Math.max(.4, (loin - 20) / 100));
      }
      dehors += `<g transform="translate(${f(mx + nx * 10)} ${f(my + ny * 10)})rotate(${f(a)})scale(${(place * Math.min(1, l.len)).toFixed(2)})">${dessin(piece, 92, 92, true)}</g>`;
    }
    chaine += `<path class="maillon" transform="translate(${f(mx)} ${f(my)})rotate(${f(a)})" d="M-${h}-15Q0-7 ${h}-15A15 15 0 0 1 ${h} 15Q0 7-${h} 15A15 15 0 0 1-${h}-15z" fill="${piece ? couleur(TEINTES, l.id) : '#a83a5a'}"/>`;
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
    // Le trait a la couleur de la case : il ferme les joints au lieu de les souligner.
    const peau = CHAIRS[teintes[i]], piece = parId.get(c.id), trait = TRAITS[c.id];
    cases += `<path d="${polygone(Q)}" fill="${peau}" stroke="${peau}"/>`;
    const { x, y, h } = loge(Q, chair, piece?.forme ?? trait?.forme ?? 1);
    if (!piece && !trait) return;
    const w = h * (piece?.forme ?? trait.forme);
    const contenu = piece ? dessin(piece, w, h) : vivant('case', trait.react, `<g transform="scale(${(h / trait.haut).toFixed(2)})translate(0 ${trait.y})">${VISAGE[c.id]}</g>`);
    if (piece?.trou) {
      // On découpe la peau et le milieu du dessin : le fond de la page se voit à travers, quoi que l'IA ait dessiné.
      const rx = f(w * .37), ry = f(h * .37), ovale = `M${f(x - w * .37)} ${f(y)}a${rx} ${ry} 0 1 0 ${f(w * .74)} 0a${rx} ${ry} 0 1 0-${f(w * .74)} 0z`;
      trous += ovale;
      bords += `<path class="bord" d="${ovale}"/>`;
    }
    cases += `<g transform="translate(${f(x)} ${f(y)})">${contenu}</g>`;
  });
  cibles = [];
  const cible = (x, y, r, anchor, nom) => {
    cibles.push(anchor);
    return `<g class="spot" tabindex="0" role="button" aria-label="${esc(nom)}" aria-pressed="${anchor === choisie}" data-spot="${cibles.length - 1}" transform="translate(${f(x)} ${f(y)})"><circle class="zone" r="${r}"/><circle class="dot" r="${r > 16 ? 6 : 4}"/><g class="plus"><circle r="15"/><path d="M-7 0H7M0-7V7"/></g></g>`;
  };
  // Les maillons d'abord : un point de case collé à un autre point disparaît, celui qui reste suffit.
  const jonctions = new Set(espace([...s.links, ...points]));
  if (fini) points.filter(p => jonctions.has(p)).forEach(p => { plus += cible(p.x, p.y, 15, `case:${p.entre.join()}`, t('Ajouter une case ici')); });
  s.links.forEach((p, i) => {
    if (!jonctions.has(p)) return;
    plus += fini ? cible(p.x, p.y, 19, `maillon:${s.links[(i + n - 1) % n].id},${p.id}`, t('Ajouter un maillon ici'))
      : `<circle class="dot" cx="${f(p.x)}" cy="${f(p.y)}" r="6"/>`;
  });
  const b = cadre(s.links), m = 108, w = Math.max(440, b.x1 - b.x0 + 2 * m), h = Math.max(440, b.y1 - b.y0 + 2 * m);
  const stage = $('#stage');
  stage.setAttribute('viewBox', [(b.x0 + b.x1 - w) / 2, (b.y0 + b.y1 - h) / 2, w, h].map(f).join(' '));
  stage.innerHTML = `<defs><clipPath id="skin"><path clip-rule="evenodd" d="${contour}${trous}"/></clipPath></defs><g class="${asleep ? 'asleep' : 'breath'}">${dehors}<g clip-path="url(#skin)">${cases}</g>${bords}${chaine}${plus}</g>`;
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
if (apercu) $('#label').textContent = pieces.at(-1)?.name ?? '';
joue($('#stage'), { calme: matchMedia('(prefers-reduced-motion: reduce)').matches });
