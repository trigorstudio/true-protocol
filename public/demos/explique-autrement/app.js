import { $, esc, loadData } from './common.js';
import { idCarte } from '../vote-items.js';
import { translatePage, translator } from '../i18n.js';
import { initVotes } from '../votes.js';
import messages from './translations.js';

const t = translator(messages);
translatePage(t);
const { data, contributions } = await loadData();
const concepts = data.concepts.map(c => ({ id: c.id, name: t(c.name), cards: c.cards.map(card => ({ ...card, voteId: idCarte(c, card) })) }));
for (const card of contributions) {
  if (!card.concept) continue;
  let concept = concepts.find(c => c.id === card.concept.id);
  if (!concept) concepts.push(concept = { id: card.concept.id, name: card.concept.name, cards: [] });
  concept.cards.push({ ...card, voteId: `ajout/${card.slug}` });
}
let selected = concepts[0];
const votes = initVotes('explique-autrement', { data, contributions }, { t, ranking: false });
votes.onSort(() => show(selected));
$('#concept').insertAdjacentHTML('afterend', votes.sorter());

function cardHtml(card) {
  const author = String(card.author ?? '').replace('contributeur-web', '');
  const foot = `<footer>${author ? `<small>${esc(author)}</small>` : ''}${votes.button(card.voteId)}</footer>`;
  if (card.image) return `<figure class="card"><img loading="lazy" src="${esc(card.image)}" alt="${esc(t(card.caption || card.name))}"><figcaption>${esc(t(card.caption ?? ''))}</figcaption>${foot}</figure>`;
  if (card.text) return `<article class="card text"><p>${esc(t(card.text))}</p>${foot}</article>`;
  return `<article class="card made"><iframe tabindex="-1" referrerpolicy="no-referrer" title="${esc(card.name)}"></iframe>${foot}</article>`;
}

function show(concept) {
  selected = concept;
  $('#concept').textContent = concept.name;
  const cards = votes.sorted(concept.cards.map(card => ({ id: card.voteId, createdAt: card.createdAt, card }))).map(({ card }) => card);
  $('#cards').innerHTML = cards.map(cardHtml).join('');
  const made = cards.filter(card => !card.image && !card.text);
  $('#cards').querySelectorAll('iframe').forEach((frame, i) => {
    const card = made[i];
    frame.setAttribute('sandbox', card.scripts ? 'allow-scripts' : '');
    frame.srcdoc = card.document ?? `<!doctype html><meta charset="utf-8"><meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src 'unsafe-inline'"><style>html,body{margin:0;width:100%;height:100%;overflow:hidden}</style><style>${card.css.replace(/<\/style/gi, '<\\/style')}</style>${card.html}`;
  });
  $('.scroll').scrollTop = 0;
  $('true-connect').setAttribute('concept', JSON.stringify({ id: concept.id, name: concept.name }));
  $('#concepts').querySelectorAll('button').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.id === concept.id)));
}

$('#concepts').innerHTML = concepts.map(c => `<button data-id="${esc(c.id)}">${esc(c.name)}</button>`).join('')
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
};
show(selected);
