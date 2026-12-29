import { $, esc, loadData } from './common.js';
import { idCarte } from '../vote-items.js';
import { translatePage, translator } from '../i18n.js';
import { language } from '../navigation.js';
import { apercu } from '../live-content.js';
import { initVotes } from '../votes.js';
import { ordreDecouverte } from './decouverte.js';
import messages from './translations.js';

const t = translator(messages);
translatePage(t);
const { data, contributions } = await loadData();
const concepts = data.concepts.map(c => ({ id: c.id, name: c.name, names: c.names, cards: c.cards.map(card => ({ ...card, voteId: idCarte(c, card) })) }));
for (const card of contributions) {
  if (!card.concept) continue;
  let concept = concepts.find(c => c.id === card.concept.id);
  if (!concept) concepts.push(concept = { id: card.concept.id, name: card.concept.name, cards: [] });
  concept.cards.push({ ...card, voteId: `ajout/${card.slug}` });
}
const LANGUES = { fr: 'Français', en: 'English', zh: '中文', es: 'Español', hi: 'हिन्दी' };
let langue = LANGUES[language] ? language : 'en';
try { const gardee = localStorage.getItem('explique.langue'); if (LANGUES[gardee]) langue = gardee; } catch {}
const nom = concept => concept.names?.[langue] ?? concept.name;
const explication = card => card.texts?.[langue] ?? card.texts?.fr ?? card.caption ?? card.text ?? '';
let selected = concepts[0];
const retour = new URL(location.href).searchParams;
const votes = initVotes('explique-autrement', { data, contributions }, { t, ranking: false });
votes.onSort(() => show(selected));
$('#concept').insertAdjacentHTML('afterend', votes.sorter());

const enTexte = card => Boolean(card.text || card.textOnly);
function cardHtml(card) {
  const author = String(card.author ?? '').replace('contributeur-web', '');
  const foot = `<footer>${author ? `<small>${esc(author)}</small>` : ''}${votes.button(card.voteId)}</footer>`;
  const texte = explication(card);
  if (card.image) return `<figure class="card"><img loading="lazy" src="${esc(card.image)}" alt="${esc(texte || card.name)}"><figcaption>${esc(texte)}</figcaption>${foot}</figure>`;
  if (enTexte(card)) return `<article class="card text"><p>${esc(texte)}</p>${foot}</article>`;
  return `<article class="card made"><iframe tabindex="-1" referrerpolicy="no-referrer" title="${esc(card.name)}"></iframe>${texte ? `<p>${esc(texte)}</p>` : ''}${foot}</article>`;
}

function anime(frame, card) {
  frame.setAttribute('sandbox', card.scripts ? 'allow-scripts' : '');
  // Le site refuse tout script en ligne : un ajout animé tourne dans la page isolée prévue pour lui.
  if (card.scripts) { frame.onload = () => frame.contentWindow.postMessage(card.document, '*'); frame.src = '/preview-frame.html'; return; }
  frame.srcdoc = card.document ?? `<!doctype html><meta charset="utf-8"><meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src 'unsafe-inline'"><style>html,body{margin:0;width:100%;height:100%;overflow:hidden}</style><style>${card.css.replace(/<\/style/gi, '<\\/style')}</style>${card.html}`;
}

function show(concept) {
  selected = concept;
  $('#concept').textContent = nom(concept);
  $('#cards').lang = langue;
  const cards = votes.sorted(concept.cards.map(card => ({ id: card.voteId, createdAt: card.createdAt, card }))).map(({ card }) => card);
  $('#cards').innerHTML = cards.map(cardHtml).join('');
  const made = cards.filter(card => !card.image && !enTexte(card));
  $('#cards').querySelectorAll('iframe').forEach((frame, i) => anime(frame, made[i]));
  $('.scroll').scrollTop = 0;
  $('true-connect').setAttribute('concept', JSON.stringify({ id: concept.id, name: nom(concept) }));
  $('#concepts .tabs').querySelectorAll('button').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.id === concept.id)));
}

const onglets = () => concepts.map(c => `<button data-id="${esc(c.id)}">${esc(nom(c))}</button>`).join('');
$('#concepts').innerHTML = `<span class="tabs">${onglets()}</span>`
  + `<form><label for="new-concept">${esc(t('Ajouter un concept'))} <span aria-hidden="true">→</span></label><input id="new-concept" required maxlength="60" placeholder="${esc(t('Autre concept…'))}"><button class="true-connect-button"><img src="/logo.svg" alt="" width="20" height="20"><span>${esc($('true-connect').getAttribute('label') ?? 'Contribuer avec TRUE Protocol')}</span></button></form>`;
$('#concepts').onclick = event => {
  const concept = concepts.find(c => c.id === event.target.closest('.tabs button')?.dataset.id);
  if (concept) show(concept);
};
$('#concepts form').onsubmit = event => {
  event.preventDefault();
  const name = event.target.querySelector('input').value.trim();
  if (!name) return;
  const slug = name.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
  const id = slug || `c-${[...name].map(c => c.codePointAt(0).toString(36)).join('').slice(0, 70)}`;
  show(concepts.find(c => c.id === id) ?? { id, name, cards: [] });
  $('true-connect').open?.();
};
show(selected);
$('#card-language').innerHTML = Object.entries(LANGUES).map(([code, nomLangue]) => `<option value="${code}" lang="${code}"${code === langue ? ' selected' : ''}>${nomLangue}</option>`).join('');
$('#card-language').onchange = event => {
  langue = event.target.value;
  try { localStorage.setItem('explique.langue', langue); } catch {}
  $('#concepts .tabs').innerHTML = onglets();
  show(selected);
};
const ajouteConcept = () => { const champ = $('#concepts input'); champ.scrollIntoView({ inline: 'nearest', block: 'nearest' }); champ.focus(); };
const ajouteExplication = () => $('true-connect').open?.();
$('#add-explanation').onclick = ajouteExplication;

const decouverte = $('#discover'), bobine = decouverte.querySelector('.reel');
const REPRISE = 'explique.decouverte';
let cartes = [], connecte = false;
const ecranActuel = () => Math.round(bobine.scrollTop / bobine.clientHeight);
const va = (i, behavior = matchMedia('(prefers-reduced-motion:reduce)').matches ? 'instant' : 'smooth') => bobine.scrollTo({ top: i * bobine.clientHeight, behavior });
// Une expérience animée ne tourne que sur l'écran visible.
const visibles = new IntersectionObserver(entrees => entrees.forEach(({ target, isIntersecting }) => {
  const frame = target.querySelector('iframe');
  if (!frame) return;
  if (isIntersecting) anime(frame, cartes[target.dataset.i].card); else { frame.onload = null; frame.removeAttribute('src'); frame.removeAttribute('srcdoc'); }
}), { root: bobine, threshold: .5 });
function decouvre(depuis = 0) {
  cartes = ordreDecouverte(concepts);
  bobine.lang = langue;
  bobine.innerHTML = cartes.map(({ concept, card }, i) => {
    const texte = esc(explication(card));
    const visuel = card.image ? `<img src="${esc(card.image)}" alt="${texte || esc(card.name)}">`
      : enTexte(card) ? '' : `<iframe tabindex="-1" referrerpolicy="no-referrer" title="${esc(card.name)}"></iframe>`;
    return `<section class="screen${visuel ? '' : ' words'}" data-i="${i}"><small>${i + 1} / ${cartes.length}</small><h2>${esc(nom(concept))}</h2>${visuel}<p>${texte}</p>
      <div class="verdict" lang="${language}"><button type="button" data-verdict="non"><span aria-hidden="true">✕</span>${esc(t('Pas compris'))}</button><button type="button" data-verdict="oui"><span aria-hidden="true">✓</span>${esc(t('Compris'))}</button></div></section>`;
  }).join('') + `<section class="screen end" lang="${language}"><h2>${esc(t('Contribuez en ajoutant votre concept ou votre explication'))}</h2>
    <div class="end-actions"><button type="button" class="button primary" data-end="concept">${esc(t('Ajouter un concept'))}</button><button type="button" class="button primary" data-end="explication">${esc(t('Ajouter une explication'))}</button></div>
    <button type="button" class="again" data-end="debut">${esc(t('Revoir depuis le début'))}</button></section>`;
  decouverte.showModal();
  va(depuis, 'instant');
  bobine.querySelectorAll('.screen').forEach(ecran => visibles.observe(ecran));
  bobine.focus();
}
bobine.onclick = async event => {
  const fin = event.target.closest('[data-end]')?.dataset.end;
  if (fin === 'debut') return va(0);
  if (fin) {
    decouverte.close();
    return fin === 'concept' ? ajouteConcept() : ajouteExplication();
  }
  const bouton = event.target.closest('[data-verdict]');
  if (!bouton || bouton.disabled) return;
  const i = Number(bouton.closest('.screen').dataset.i);
  if (bouton.dataset.verdict === 'oui') {
    const { voteId } = cartes[i].card;
    // Le premier vote peut partir vers la connexion GitHub : on reprend ici au retour.
    try { sessionStorage.setItem(REPRISE, voteId); } catch {}
    bouton.disabled = true;
    const envoi = votes.up(voteId).finally(() => { bouton.disabled = false; });
    if (!connecte) {
      if (!await envoi) return;
      connecte = document.documentElement.dataset.votes === 'open';
    }
  }
  va(i + 1);
};
decouverte.onclose = () => {
  const vue = cartes[Math.min(ecranActuel(), cartes.length - 1)];
  bobine.replaceChildren();
  visibles.disconnect();
  if (vue) show(vue.concept);
};
$('#discover-open').onclick = () => decouvre();
$('#discover-close').onclick = () => decouverte.close();
try {
  const reprise = sessionStorage.getItem(REPRISE);
  sessionStorage.removeItem(REPRISE);
  if (reprise && (retour.has('voted') || retour.has('vote-error'))) {
    const i = ordreDecouverte(concepts).findIndex(({ card }) => card.voteId === reprise);
    connecte = retour.has('voted');
    if (i >= 0) decouvre(connecte ? i + 1 : i);
  }
} catch {}
if (apercu) {
  document.documentElement.classList.add('apercu');
  const nouvelle = contributions.at(-1);
  const concept = concepts.find(c => c.id === nouvelle?.concept?.id);
  if (concept) show(Object.assign(concept, { cards: concept.cards.filter(card => card.slug === nouvelle.slug) }));
}
