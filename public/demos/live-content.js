import { frais } from './fraicheur.js';
import { litJeu } from './5-seconds/jeu.js';
import { estVisible } from './donjon/salle.js';

const records = (items, valid = () => true) =>
  Array.isArray(items) && items.every(item => item && typeof item === 'object' && valid(item));

const validData = {
  'sandbox-2d': data => records(data.cells, c => Number.isInteger(c.x) && Number.isInteger(c.y)),
  'dark-fantasy-rpg': data => data.schemaVersion === 2 && data.characters?.length > 0 && records(data.characters, c => typeof c.id === 'string' && c.treasure && typeof c.greeting === 'string' && c.greeting.trim() && typeof c.personality === 'string' && c.personality.trim() && Number.isInteger(c.resistance) && c.resistance >= 32 && c.resistance <= 96),
  'synth-lab': data => data.instruments?.length > 0 && records(data.instruments, i => typeof i.id === 'string') && data.presets?.length > 0 && records(data.presets, p => typeof p.id === 'string'),
  creature: data => records(data.pieces, p => typeof p.id === 'string' && typeof p.anchor === 'string' && typeof p.svg === 'string'),
  immeuble: data => records(data.rooms, r => typeof r.image === 'string'),
  donjon: data => data.salles?.length > 0 && records(data.salles, s => typeof s.id === 'string' && estVisible(s)),
  '5-seconds': data => data.jeux?.length > 0 && records(data.jeux, j => typeof j.id === 'string' && litJeu(j)),
  'explique-autrement': data => data.concepts?.length > 0 && records(data.concepts, c => typeof c.id === 'string' && records(c.cards)),
};

// La fenêtre TRUE ouvre la démo avec ?apercu pour y montrer un ajout avant sa publication.
export const apercu = typeof location !== 'undefined' && parent !== window && new URLSearchParams(location.search).has('apercu');
const texte = (valeur, max) => typeof valeur === 'string' ? valeur.slice(0, max) : '';
function brouillon() {
  return new Promise(resolve => {
    const fin = valeur => { clearTimeout(limite); removeEventListener('message', recu); resolve(valeur); };
    const limite = setTimeout(() => fin([]), 5000);
    function recu({ source, origin, data }) {
      if (source !== parent || origin !== location.origin || data?.type !== 'true:draft') return;
      const { slug, name, anchor, cell, html, css, texts, textOnly, concept, image, document, salle, instrument, jeu } = data.contribution ?? {};
      fin([{ slug: texte(slug, 160), name: texte(name, 80), html: texte(html, 262144), css: texte(css, 262144), createdAt: new Date().toISOString(),
        ...(typeof anchor === 'string' && { anchor }), ...(texts && typeof texts === 'object' && { texts, textOnly: textOnly === true }),
        ...(salle && typeof salle === 'object' && { salle }), ...(instrument && typeof instrument === 'object' && { instrument }), ...(litJeu(jeu) && { jeu: litJeu(jeu) }),
        ...(typeof concept?.id === 'string' && { concept: { id: texte(concept.id, 80), name: texte(concept.name, 120) } }),
        ...(/^data:image\/webp;base64,[a-z0-9+/=]+$/i.test(image) && { image }), ...(typeof document === 'string' && { document, scripts: true }),
        ...(Number.isSafeInteger(cell?.x) && Number.isSafeInteger(cell?.y) && { cell: { x: cell.x, y: cell.y } }) }]);
    }
    addEventListener('message', recu);
    parent.postMessage({ type: 'true:draft-ready' }, location.origin);
  });
}

export async function loadDemoContent(demo, fetchImpl = fetch) {
  const contenu = await chargeContenu(demo, fetchImpl);
  if (apercu) contenu.contributions = [...contenu.contributions, ...await brouillon()];
  return contenu;
}
async function chargeContenu(demo, fetchImpl) {
  try {
    const response = await fetchImpl(`/api/demo-content?demo=${encodeURIComponent(demo)}${frais()}`, {
      signal: AbortSignal.timeout(6500),
    });
    if (!response.ok) throw Error('Live demo unavailable');
    const { data, contributions } = await response.json();
    if (!validData[demo](data) || !records(contributions, c => typeof c.html === 'string' && typeof c.css === 'string')) {
      throw Error('Invalid demo content');
    }
    return { data, contributions };
  } catch {
    const response = await fetchImpl('./data.json');
    if (!response.ok) throw Error('Données indisponibles.');
    return { data: await response.json(), contributions: [] };
  }
}

// « (hover:hover) » dans une media query n'est pas un sélecteur.
const SURVOLS = /(?<!hover):hover\b/g;
const SURVOL = new RegExp(SURVOLS.source);
const PRESENCE = /\bdata-(?:presence|perso)\b/;

// Dans le jardin, renvoie de quoi signaler la case du personnage. Un ajout y réagit avec [data-presence]
// et peut porter le personnage dans un élément data-perso.
export function renderContributions(demo, contributions, doc = document, personnage = '') {
  if (!contributions.length) return () => false;
  const garden = demo === 'sandbox-2d';
  const target = doc.querySelector(garden ? '#world' : '.project-body');
  const layer = doc.createElement('div');
  layer.setAttribute('aria-hidden', 'true');
  layer.inert = true;
  layer.style.pointerEvents = 'none';
  if (garden) {
    const wrapper = doc.createElement('div');
    wrapper.style.position = 'relative';
    target.style.isolation = 'isolate';
    target.before(wrapper);
    wrapper.append(target, layer);
    layer.style.cssText = 'position:absolute;inset:0;pointer-events:none;';
  } else {
    target.after(layer);
  }
  const survolables = [];
  const presents = [];
  let place = null;
  for (const { html, css, cell } of contributions) {
    const survol = garden && cell && SURVOL.test(css);
    const presence = garden && cell && PRESENCE.test(html + css);
    const frame = doc.createElement('iframe');
    // allow-same-origin sans allow-scripts : la page peut signaler le survol et la présence, mais aucun script ne tourne dans le cadre.
    frame.setAttribute('sandbox', survol || presence ? 'allow-same-origin' : '');
    frame.setAttribute('referrerpolicy', 'no-referrer');
    frame.tabIndex = -1;
    frame.style.cssText = garden
      ? 'position:absolute;inset:0;width:100%;height:100%;border:0;'
      : 'display:block;width:100%;height:240px;border:0;';
    frame.srcdoc = '<!doctype html><meta charset="utf-8">'
      + '<meta http-equiv="Content-Security-Policy" content="default-src \'none\'; style-src \'unsafe-inline\'; base-uri \'none\'; form-action \'none\'">'
      + '<style>html,body{margin:0;width:100%;height:100%;overflow:hidden}</style>'
      + `<style>${(survol ? css.replace(SURVOLS, ':is([data-survol] *)') : css).replace(/<\/style/gi, '<\\/style')}</style>${html}`;
    layer.append(frame);
    if (survol) survolables.push({ frame, cell });
    if (presence) {
      presents.push({ frame, cell, porte: /\bdata-perso\b/.test(html) });
      frame.addEventListener('load', () => signalePresence(place));
    }
  }
  // Renvoie vrai si un ajout porte le personnage, que le jardin ne dessine alors plus lui-même.
  function signalePresence(nouvelle) {
    place = nouvelle;
    const ici = presents.filter(({ cell }) => cell.x === place?.x && cell.y === place?.y);
    const porteur = ici.findLast(({ porte }) => porte);
    for (const present of presents) {
      const racine = present.frame.contentDocument?.documentElement;
      racine?.toggleAttribute('data-presence', ici.includes(present));
      const siege = racine?.querySelector('[data-perso]');
      if (siege) siege.innerHTML = present === porteur ? personnage : '';
    }
    return Boolean(porteur);
  }
  if (!survolables.length) return signalePresence;
  const signale = tile => {
    for (const { frame, cell } of survolables) {
      frame.contentDocument?.documentElement?.toggleAttribute('data-survol', Boolean(tile) && +tile.dataset.x === cell.x && +tile.dataset.y === cell.y);
    }
  };
  target.addEventListener('pointerover', event => {
    // Un clic redessine les cases : l'événement intermédiaire sans case ferait clignoter le dessin.
    const tile = event.target.closest('[data-x]');
    if (tile) signale(tile);
  });
  // Au doigt, la réaction reste jusqu'au toucher suivant.
  target.addEventListener('pointerleave', event => { if (event.pointerType !== 'touch') signale(null); });
  return signalePresence;
}
