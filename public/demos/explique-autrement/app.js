import { $, esc, loadData } from './common.js';
import { idCarte } from '../vote-items.js';
import { translatePage, translator } from '../i18n.js';
import { language } from '../navigation.js';
import { apercu } from '../live-content.js';
import { initVotes } from '../votes.js';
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

function show(concept) {
  selected = concept;
  $('#concept').textContent = nom(concept);
  $('#cards').lang = langue;
  const cards = votes.sorted(concept.cards.map(card => ({ id: card.voteId, createdAt: card.createdAt, card }))).map(({ card }) => card);
  $('#cards').innerHTML = cards.map(cardHtml).join('');
  const made = cards.filter(card => !card.image && !enTexte(card));
  $('#cards').querySelectorAll('iframe').forEach((frame, i) => {
    const card = made[i];
    frame.setAttribute('sandbox', card.scripts ? 'allow-scripts' : '');
    frame.srcdoc = card.document ?? `<!doctype html><meta charset="utf-8"><meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src 'unsafe-inline'"><style>html,body{margin:0;width:100%;height:100%;overflow:hidden}</style><style>${card.css.replace(/<\/style/gi, '<\\/style')}</style>${card.html}`;
  });
  $('.scroll').scrollTop = 0;
  $('true-connect').setAttribute('concept', JSON.stringify({ id: concept.id, name: nom(concept) }));
  $('#concepts').querySelectorAll('button').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.id === concept.id)));
}

const onglets = () => concepts.map(c => `<button data-id="${esc(c.id)}">${esc(nom(c))}</button>`).join('');
$('#concepts').innerHTML = `<span class="tabs">${onglets()}</span>`
  + `<form><input maxlength="60" placeholder="${esc(t('Autre concept…'))}" aria-label="${esc(t('Autre concept…'))}"></form>`;
$('#concepts').onclick = event => {
  const concept = concepts.find(c => c.id === event.target.closest('button')?.dataset.id);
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
$('#add-concept').onclick = () => { const champ = $('#concepts input'); champ.scrollIntoView({ inline: 'nearest', block: 'nearest' }); champ.focus(); };
$('#add-explanation').onclick = () => $('true-connect').open?.();
if (apercu) {
  document.documentElement.classList.add('apercu');
  const nouvelle = contributions.at(-1);
  const concept = concepts.find(c => c.id === nouvelle?.concept?.id);
  if (concept) show(Object.assign(concept, { cards: concept.cards.filter(card => card.slug === nouvelle.slug) }));
}
