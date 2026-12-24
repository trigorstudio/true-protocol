import { $, esc, loadData, readStore, store } from './common.js';
import { restoreEncounter, requestTurn, resolveTurn } from './game.js';
import { OpenRouterSession } from './openrouter.js';

import { language } from '../navigation.js';
import { translatePage, translator } from '../i18n.js';
import messages from './translations.js';
const t = translator(messages);
translatePage(t);
const auth = new OpenRouterSession();
const asset = path => /^assets\/[a-z0-9-]+\.svg$/.test(path || '') ? `./${path}` : './assets/lysandre.svg';
const image = (c, treasure = false) => `<img src="${asset(treasure ? c.treasure.sprite : c.sprite)}" alt="${esc(treasure ? c.treasure.name : c.name)}" loading="lazy">`;
let data = { characters: [] }, current, busy = false;
const savedProgress = readStore('rpg.encounters.v2', {});
const encounters = savedProgress && typeof savedProgress === 'object' && !Array.isArray(savedProgress) ? savedProgress : {};
const savedInventory = readStore('rpg.inventory', []);
let inventory = new Set(Array.isArray(savedInventory) ? savedInventory : []);
let model = readStore('rpg.model', 'openai/gpt-4o-mini');
if (typeof model !== 'string') model = 'openai/gpt-4o-mini';

function tab(id) {
  document.querySelectorAll('.rpg-view').forEach(el => el.hidden = el.id !== id);
  document.querySelectorAll('[data-tab]').forEach(b => b.setAttribute('aria-selected', String(b.dataset.tab === id)));
  if (id === 'inventory') renderInventory();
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
function renderCharacters() {
  const q = $('#character-search').value.toLocaleLowerCase(language);
  $('#character-grid').innerHTML = data.characters.filter(c => `${c.name} ${c.role} ${c.power} ${c.curse} ${c.treasure.name}`.toLocaleLowerCase(language).includes(q))
    .map(c => `<button class="character-card" data-character="${esc(c.id)}">${image(c)}<h3>${esc(c.name)}</h3><p>${esc(c.role)}</p><span class="badge">${esc(c.treasure.name)}</span></button>`).join('') || `<p class="empty">${esc(t("Aucun personnage trouvé."))}</p>`;
}
function story(text, player = false, event = false) {
  const p = document.createElement('p');
  p.className = player ? 'player-line' : event ? 'game-event' : 'npc-line';
  const label = document.createElement('span'); label.className = 'message-label';
  label.textContent = player ? t("Toi") : event ? t("Inventaire") : current.name;
  p.append(label, document.createTextNode(text));
  $('#story').append(p);
  while ($('#story').children.length > 26) $('#story').firstElementChild.remove();
  $('#story').scrollTop = $('#story').scrollHeight;
}
function encounter(c) {
  if (busy) return;
  current = c; store('rpg.current', c.id);
  encounters[c.id] = restoreEncounter(c, encounters[c.id]);
  $('#character-sprite').innerHTML = image(c); $('#character-name').textContent = c.name;
  $('#character-role').textContent = c.role; $('#location').textContent = c.location;
  $('#power-name').textContent = c.powerName; $('#power').textContent = c.power;
  $('#curse-name').textContent = c.curseName; $('#curse').textContent = c.curse;
  $('#treasure-sprite').innerHTML = image(c, true); $('#treasure-name').textContent = c.treasure.name;
  $('#treasure-state').textContent = inventory.has(c.treasure.id) ? t("Dans ton inventaire") : t("À obtenir en discutant");
  $('#story').replaceChildren();
  for (const message of encounters[c.id].history) story(message.content, message.role === 'user');
  $('#chat-empty').hidden = encounters[c.id].history.length > 0;
  $('#chat-empty').textContent = t('Que dis-tu à {0} ?', c.name);
  $('#game-error').textContent = ''; $('#player-message').value = '';
  $('#player-message').placeholder = t('Écris à {0}…', c.name);
  aiStatus(); tab('explore');
}
function wander() {
  if (busy || !data.characters.length) return;
  const choices = data.characters.filter(c => c.id !== current?.id);
  encounter(choices[Math.floor(Math.random() * choices.length)] || data.characters[0]);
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
  document.querySelectorAll('#wander,#roleplay-form button,#configure-key').forEach(b => b.disabled = true);
  $('#player-message').disabled = true; aiStatus();
  try {
    const result = await requestTurn({ key: auth.key, model, character: current, state: encounters[current.id], text,
      alreadyWon: inventory.has(current.treasure.id), signal: controller.signal, language });
    const next = resolveTurn(encounters[current.id], text, result, inventory.has(current.treasure.id));
    encounters[current.id] = next.state; store('rpg.encounters.v2', encounters);
    $('#chat-empty').hidden = true;
    story(text, true); story(next.reply);
    if (next.won) {
      inventory.add(current.treasure.id); store('rpg.inventory', [...inventory]);
      $('#treasure-state').textContent = t("Dans ton inventaire"); renderInventory();
      story(t('Trésor obtenu : {0}.', current.treasure.name), false, true);
    }
    $('#player-message').value = '';
  } catch (e) {
    $('#game-error').textContent = e.name === 'AbortError' || e.name === 'TimeoutError' ? t("OpenRouter met trop de temps. Réessaie.") : e instanceof TypeError ? t("Connexion à OpenRouter impossible. Vérifie le réseau puis réessaie.") : t(e.message);
  } finally {
    clearTimeout(timeout); busy = false;
    document.querySelectorAll('#wander,#roleplay-form button,#configure-key').forEach(b => b.disabled = false);
    $('#player-message').disabled = false; aiStatus(); $('#player-message').focus();
  }
}
document.querySelectorAll('[data-tab]').forEach(b => b.onclick = () => tab(b.dataset.tab));
$('#roleplay-form').onsubmit = e => { e.preventDefault(); turn($('#player-message').value); };
$('#player-message').onkeydown = e => { if (e.key === 'Enter' && !e.shiftKey && !e.isComposing) { e.preventDefault(); $('#roleplay-form').requestSubmit(); } };
$('#wander').onclick = wander;
$('#character-search').oninput = renderCharacters;
$('#character-grid').onclick = e => {
  if (busy) return;
  const b = e.target.closest('[data-character]'), c = data.characters.find(c => c.id === b?.dataset.character);
  if (c) encounter(c);
};
$('#configure-key').onclick = configure;
$('#close-key').onclick = () => $('#key-dialog').close();
$('#connect-openrouter').onclick = async () => {
  $('#connect-openrouter').disabled = true;
  try {
    model = $('#openrouter-model').value.trim() || 'openai/gpt-4o-mini'; store('rpg.model', model);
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
  model = $('#openrouter-model').value.trim() || 'openai/gpt-4o-mini'; store('rpg.model', model);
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
  for (const c of data.characters) {
    for (const field of ['name','role','location','powerName','power','curseName','curse']) c[field] = t(c[field]);
    c.treasure.name = t(c.treasure.name); c.treasure.description = t(c.treasure.description);
  }
  if (data.schemaVersion !== 2 || !Array.isArray(data.characters) || !data.characters.length) throw Error();
  inventory = new Set([...inventory].filter(id => data.characters.some(c => c.treasure.id === id)));
  renderCharacters(); renderInventory();
  encounter(data.characters.find(c => c.id === readStore('rpg.current', '')) || data.characters[0]);
  if (callbackError) $('#game-error').textContent = callbackError;
} catch { $('#game-error').textContent = t("Le codex est indisponible. Recharge la page."); }
