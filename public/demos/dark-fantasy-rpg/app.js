import { $, esc, loadData, readStore, store } from './common.js';
import { restoreEncounter, requestTurn, resolveTurn } from './game.js';
import { OpenRouterSession } from './openrouter.js';
import { HOUR, contributedCharacters, countdown, hourlyEncounters } from './encounters.js';
import { typeText } from './typing.js';
import { language } from '../navigation.js';
import { translatePage, translator } from '../i18n.js';
import { initVotes } from '../votes.js';
import messages from './translations.js';
const t = translator(messages);
translatePage(t);
const auth = new OpenRouterSession();
const asset = path => /^assets\/[a-z0-9-]+\.(?:svg|png|webp)$/.test(path || '') ? `./${path}` : './assets/lysandre.png';
const figure = (c, bath = false) => c.image
  ? `<svg class="figure" viewBox="0 0 480 720" preserveAspectRatio="xMidYMax meet" role="img" aria-label="${esc(c.name)}"><svg width="480" height="720" overflow="hidden"><image href="${esc(c.image)}" x="${bath ? -480 : 0}" width="960" height="720"/></svg></svg>`
  : `<img class="figure" src="${asset(bath ? c.bath : c.sprite)}" alt="${esc(c.name)}">`;
const relique = c => (c.treasure.image ? esc(c.treasure.image) : asset(c.treasure.sprite));
const image = (c, treasure = false) => !treasure ? figure(c) : `<img src="${relique(c)}" alt="${esc(c.treasure.name)}" loading="lazy">`;
let data = { characters: [] }, choices = [], hour, current, typing, bathing = false, busy = false, votes;
const savedProgress = readStore('rpg.encounters.v2', {});
const encounters = savedProgress && typeof savedProgress === 'object' && !Array.isArray(savedProgress) ? savedProgress : {};
const savedInventory = readStore('rpg.inventory', []);
let inventory = new Set(Array.isArray(savedInventory) ? savedInventory : []);
const savedHarem = readStore('rpg.harem', []);
let harem = new Set(Array.isArray(savedHarem) ? savedHarem : []);
const DEFAULT_MODEL = 'deepseek/deepseek-v4.1-flash-1214';
// The former default was saved on connection without being chosen by the player.
let model = readStore('rpg.chat-model', readStore('rpg.model', DEFAULT_MODEL));
if (typeof model !== 'string' || (model === 'openai/gpt-4o-mini' && !readStore('rpg.chat-model', null))) model = DEFAULT_MODEL;

document.querySelectorAll('[data-model]').forEach(b => b.onclick = () => { $('#openrouter-model').value = b.dataset.model; });
function tab(id) {
  document.querySelectorAll('.rpg-view').forEach(el => el.hidden = el.id !== id);
  document.querySelectorAll('[data-tab]').forEach(b => b.setAttribute('aria-selected', String(b.dataset.tab === id)));
  if (id === 'inventory') renderInventory();
  if (id === 'harem') renderHarem();
}
function aiStatus() {
  $('#ai-status').textContent = busy ? t('{0} écrit…', current?.name || t('Le personnage')) : auth.key ? t("Dialogue IA · OpenRouter") : t("Connecte OpenRouter pour discuter");
  $('#configure-key').textContent = auth.key ? t("OpenRouter connecté") : t("Connecter OpenRouter");
  $('#roleplay-form button').textContent = busy ? '…' : t("Envoyer →");
  $('#roleplay-form').setAttribute('aria-busy', String(busy));
}
function renderInventory() {
  $('#inventory-tab').textContent = t('Inventaire · {0}', inventory.size);
  const found = data.characters.filter(c => inventory.has(c.treasure.id));
  $('#inventory-grid').innerHTML = found.length ? found.map(c => `<article class="inventory-item">${image(c, true)}<h3>${esc(c.treasure.name)}</h3><p>${esc(c.treasure.description)}</p><span class="badge">${esc(c.name)}</span></article>`).join('') : `<p class="empty">${esc(t("Convaincs un gardien pour obtenir son trésor."))}</p>`;
}
function renderHarem() {
  const companions = data.characters.filter(c => harem.has(c.id));
  $('#harem-tab').textContent = t('Harem · {0}', companions.length);
  $('#pool').style.setProperty('--companions', companions.length);
  $('#pool').innerHTML = companions.length ? companions.map((c, i) =>
    `<button class="companion" data-companion="${esc(c.id)}" style="--place:${(i + .5) / companions.length}" ${i % 2 ? 'data-front' : ''}>${figure(c, true)}<span>${esc(c.name)}</span></button>`).join('')
    : `<p class="empty">${esc(t('Les bains thermaux sont encore vides. Séduis un personnage pour l’y inviter.'))}</p>`;
}
function dress() {
  const seduced = harem.has(current.id);
  if (!seduced) bathing = false;
  $('#outfit').hidden = !seduced;
  $('#outfit').textContent = bathing ? t('Rhabiller') : t('Tenue de bain');
  $('.encounter-scene').toggleAttribute('data-bath', bathing);
  $('#character-sprite').innerHTML = figure(current, bathing);
  $('#love-state').textContent = seduced ? t('♥ Sous ton charme') : '';
}
function impact() {
  if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  $('#character-sprite').animate([
    { transform: 'none' },
    { transform: 'scale(1.16,.8)', offset: .16 },
    { transform: 'scale(.9,1.13)', offset: .38 },
    { transform: 'scale(1.06,.94)', offset: .6 },
    { transform: 'scale(.98,1.03)', offset: .8 },
    { transform: 'none' },
  ], { duration: 750, easing: 'ease-out' });
}
const voteId = c => c.vote ?? `depart/${c.id}`;
function renderRelic() {
  const won = inventory.has(current.treasure.id);
  $('.treasure-preview').toggleAttribute('data-unknown', !won);
  $('#treasure-sprite').innerHTML = won ? image(current, true) : `<img src="${relique(current)}" alt="${esc(t('Relique inconnue'))}">`;
  $('#treasure-name').textContent = won ? current.treasure.name : '?';
  $('#treasure-state').textContent = won ? t("Dans ton inventaire") : t("À obtenir en discutant");
  $('#relic-vote').hidden = !won;
  $('#relic-vote').innerHTML = won ? `<span>${esc(t('{0} t’a plu ? Vote pour ce personnage.', current.name))}</span>${votes.button(voteId(current))}` : '';
}
function speak(slot) {
  const line = slot.querySelector('q');
  if (line.typing) return;
  line.typing = typeText(line, choices.find(c => c.id === slot.dataset.character).greeting, { delay: 30 });
}
function hush(slot) {
  const line = slot.querySelector('q');
  line.typing?.stop(); line.typing = null; line.replaceChildren();
}
function renderChoices() {
  $('#encounter-choices').innerHTML = choices.map(c => `<div class="encounter-slot"><button class="encounter-choice" data-character="${esc(c.id)}" aria-label="${esc(`${c.name}. ${c.greeting}`)}">${image(c)}<span class="choice-copy"><q></q></span></button></div>`).join('');
  if (matchMedia('(hover: none)').matches) document.querySelectorAll('.encounter-choice').forEach(speak);
}
function story(text, player = false, event = false, slowly = false) {
  const p = document.createElement('p');
  p.className = player ? 'player-line' : event ? 'game-event' : 'npc-line';
  const label = document.createElement('span'); label.className = 'message-label';
  label.textContent = player ? t("Toi") : event ? event : current.name;
  p.append(label);
  $('#story').append(p);
  const follow = () => { $('#story').scrollTop = $('#story').scrollHeight; };
  if (slowly) typing = typeText(p, text, { onStep: follow });
  else p.append(text);
  while ($('#story').children.length > 26) $('#story').firstElementChild.remove();
  $('#story').scrollTop = $('#story').scrollHeight;
}
function encounter(c, bath = false) {
  if (busy) return;
  typing?.stop();
  current = c; bathing = bath; store('rpg.current', c.id);
  encounters[c.id] = restoreEncounter(c, encounters[c.id]);
  dress(); $('#character-name').textContent = c.name;
  renderRelic();
  $('#story').replaceChildren();
  story(c.greeting, false, false, !encounters[c.id].history.length);
  for (const message of encounters[c.id].history) story(message.content, message.role === 'user');
  $('#game-error').textContent = ''; $('#player-message').value = '';
  $('#player-message').placeholder = t('Écris à {0}…', c.name);
  $('#encounter-selection').hidden = true;
  $('#encounter-conversation').hidden = false;
  aiStatus(); tab('explore');
}
function tick() {
  $('#countdown').textContent = `${countdown()} min`;
  if (hour === Math.floor(Date.now() / HOUR)) return;
  hour = Math.floor(Date.now() / HOUR);
  choices = hourlyEncounters(data.characters);
  renderChoices();
}
function showChoices() {
  if (busy) return;
  $('#encounter-conversation').hidden = true;
  $('#encounter-selection').hidden = false;
  renderChoices(); tab('explore');
}
function configure() {
  $('#openrouter-key').value = ''; $('#openrouter-model').value = model;
  $('#remember-key').checked = auth.remembered;
  $('#key-error').textContent = ''; $('#forget-key').hidden = !auth.key;
  $('#key-dialog').showModal();
}
async function turn(text) {
  text = text.trim();
  if (busy || !current || !text) return;
  if (!auth.key) { configure(); return; }
  busy = true;
  const controller = new AbortController(), timeout = setTimeout(() => controller.abort(), 45000);
  $('#game-error').textContent = '';
  document.querySelectorAll('#change-encounter,#roleplay-form button,#configure-key').forEach(b => b.disabled = true);
  $('#player-message').disabled = true; aiStatus();
  try {
    const result = await requestTurn({ key: auth.key, model, character: current, state: encounters[current.id], text,
      alreadyWon: inventory.has(current.treasure.id), alreadySeduced: harem.has(current.id), signal: controller.signal, language });
    const next = resolveTurn(encounters[current.id], text, result, inventory.has(current.treasure.id), harem.has(current.id));
    encounters[current.id] = next.state; store('rpg.encounters.v2', encounters);
    $('#player-message').value = '';
    if (next.hit) impact();
    story(text, true); story(next.reply, false, false, true);
    await typing.done;
    if (next.won) {
      inventory.add(current.treasure.id); store('rpg.inventory', [...inventory]);
      renderRelic(); renderInventory();
      story(t('Trésor obtenu : {0}.', current.treasure.name), false, t('Inventaire'));
    }
    if (next.seduced) {
      harem.add(current.id); store('rpg.harem', [...harem]);
      bathing = true; dress(); renderHarem();
      story(t('{0} est sous ton charme et te rejoint aux bains thermaux.', current.name), false, t('Harem'));
    }
  } catch (e) {
    $('#game-error').textContent = e.name === 'AbortError' || e.name === 'TimeoutError' ? t("OpenRouter met trop de temps. Réessaie.") : e instanceof TypeError ? t("Connexion à OpenRouter impossible. Vérifie le réseau puis réessaie.") : t(e.message);
  } finally {
    clearTimeout(timeout); busy = false;
    document.querySelectorAll('#change-encounter,#roleplay-form button,#configure-key').forEach(b => b.disabled = false);
    $('#player-message').disabled = false; aiStatus(); $('#player-message').focus();
  }
}
document.querySelectorAll('[data-tab]').forEach(b => b.onclick = () => tab(b.dataset.tab));
$('#roleplay-form').onsubmit = e => { e.preventDefault(); turn($('#player-message').value); };
$('#player-message').onkeydown = e => { if (e.key === 'Enter' && !e.shiftKey && !e.isComposing) { e.preventDefault(); $('#roleplay-form').requestSubmit(); } };
$('#story').onclick = () => typing?.finish();
$('#outfit').onclick = () => { bathing = !bathing; dress(); };
$('#pool').onclick = e => {
  const c = data.characters.find(c => c.id === e.target.closest('[data-companion]')?.dataset.companion);
  if (c) encounter(c, true);
};
$('#change-encounter').onclick = showChoices;
$('#encounter-choices').onclick = e => {
  if (busy) return;
  const b = e.target.closest('[data-character]'), c = choices.find(c => c.id === b?.dataset.character);
  if (c) encounter(c);
};
for (const [enter, leave] of [['pointerover', 'pointerout'], ['focusin', 'focusout']]) {
  const slot = e => { const b = e.target.closest('.encounter-choice'); return b && !b.contains(e.relatedTarget) && matchMedia('(hover: hover)').matches ? b : null; };
  $('#encounter-choices').addEventListener(enter, e => { const b = slot(e); if (b) speak(b); });
  $('#encounter-choices').addEventListener(leave, e => { const b = slot(e); if (b) hush(b); });
}
$('#configure-key').onclick = configure;
$('#close-key').onclick = () => $('#key-dialog').close();
$('#connect-openrouter').onclick = async () => {
  $('#connect-openrouter').disabled = true;
  try {
    model = $('#openrouter-model').value.trim() || DEFAULT_MODEL; store('rpg.chat-model', model);
    const url = await auth.authorize({ callback: new URL('./index.html', location.href).href,
      returnTo: window.top.location.href, remember: $('#remember-key').checked });
    window.top.location.assign(url);
  } catch (e) { $('#key-error').textContent = t(e.message); $('#connect-openrouter').disabled = false; }
};
$('#key-form').onsubmit = e => {
  e.preventDefault();
  const input = $('#openrouter-key').value.trim();
  if (input && !input.startsWith('sk-or-')) { $('#key-error').textContent = t("Utilise une clé API OpenRouter (sk-or-…)."); return; }
  if (!input && !auth.key) { $('#key-error').textContent = t("Connecte OpenRouter ou saisis ta clé."); return; }
  auth.save(input || auth.key, $('#remember-key').checked);
  model = $('#openrouter-model').value.trim() || DEFAULT_MODEL; store('rpg.chat-model', model);
  $('#openrouter-key').value = ''; $('#key-dialog').close(); aiStatus();
};
$('#forget-key').onclick = () => { auth.forget(); $('#openrouter-key').value = ''; $('#key-dialog').close(); aiStatus(); };
let callbackError = '';
const callbackUrl = location.href, callback = new URL(callbackUrl);
if (callback.searchParams.has('code') || callback.searchParams.has('error')) {
  $('#configure-key').disabled = true;
  $('#ai-status').textContent = t("Connexion OpenRouter…");
  for (const p of ['code', 'state', 'error', 'error_description']) callback.searchParams.delete(p);
  window.history.replaceState(null, '', callback.href);
  try {
    const returnTo = await auth.complete(callbackUrl);
    if (returnTo && returnTo !== callback.href) window.location.replace(returnTo);
  } catch { callbackError = t("Connexion OpenRouter échouée. Reconnecte-toi ou utilise ta clé API."); }
  finally { $('#configure-key').disabled = false; }
}
try {
  data = await loadData();
  data.characters.push(...contributedCharacters(data.contributions));
  for (const c of data.characters) {
    for (const field of ['name','role','power','curse','greeting']) c[field] = t(c[field] ?? '');
    c.treasure.name = t(c.treasure.name); c.treasure.description = t(c.treasure.description);
  }
  if (data.schemaVersion !== 2 || !Array.isArray(data.characters) || !data.characters.length) throw Error();
  inventory = new Set([...inventory].filter(id => data.characters.some(c => c.treasure.id === id)));
  harem = new Set([...harem].filter(id => data.characters.some(c => c.id === id)));
  votes = initVotes('dark-fantasy-rpg', { data: { characters: data.characters.filter(c => !c.vote) }, contributions: data.contributions }, { t, locked: { label: t('Gagne sa relique pour pouvoir voter'), test: ({ source }) => {
    const c = data.characters.find(c => c.id === (source.slug ?? source.id));
    return Boolean(c) && !inventory.has(c.treasure.id);
  } }, open: ({ source }, test) => {
    const c = data.characters.find(c => c.id === (source.slug ?? source.id));
    // The ranking must not bypass the hourly draw.
    if (!c || !(choices.includes(c) || harem.has(c.id))) return false;
    if (!test) encounter(c);
    return true;
  } });
  renderInventory(); renderHarem(); tick(); showChoices(); aiStatus();
  setInterval(tick, 1000);
  if (callbackError) $('#game-error').textContent = callbackError;
} catch { $('#game-error').textContent = t("Le codex est indisponible. Recharge la page."); }
