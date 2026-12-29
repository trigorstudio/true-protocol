import { languages } from '../site-translations.js';
import { language } from './navigation.js';
import { frais, noteChangement } from './fraicheur.js';
import { sortItems, voteItems } from './vote-items.js';
import { errors, labels } from './votes-translations.js';

const index = languages.indexOf(language);
const say = key => labels[key][index];
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

export function initVotes(demo, content, { t = s => s, open, ranking = true, locked } = {}) {
  const items = voteItems(demo, content);
  const known = new Map(items.map(item => [item.id, item]));
  const storageKey = `true.votes.${demo}`;
  let mine;
  try { mine = new Set(JSON.parse(localStorage.getItem(storageKey))); } catch { mine = new Set(); }
  let votes = {}, mode = 'top', order = [];
  const count = id => votes[id] ?? 0;
  const listeners = [];
  const root = document.documentElement;
  root.dataset.votes = 'loading';

  const button = id => known.has(id)
    ? `<button type="button" class="vote" data-vote="${esc(id)}" aria-pressed="${mine.has(id)}" aria-label="${esc(say('vote'))} : ${esc(t(known.get(id).name))} (${count(id)})"><span aria-hidden="true">▲</span> <b>${count(id)}</b></button>`
    : '';
  const sorter = () => `<label class="vote-sort"><span class="sr-vote">${esc(say('sort'))}</span><select data-vote-sort>${
    ['top', 'new', 'random'].map(m => `<option value="${m}"${m === mode ? ' selected' : ''}>${esc(say(m))}</option>`).join('')}</select></label>`;
  const sorted = (list = items) => sortItems(list, mode, count);

  function refresh() {
    for (const b of document.querySelectorAll('[data-vote]')) {
      const id = b.dataset.vote;
      b.setAttribute('aria-pressed', String(mine.has(id)));
      b.querySelector('b').textContent = count(id);
      b.setAttribute('aria-label', `${say('vote')} : ${t(known.get(id).name)} (${count(id)})`);
    }
  }
  const remember = (id, value) => {
    if (value) mine.add(id); else mine.delete(id);
    try { localStorage.setItem(storageKey, JSON.stringify([...mine])); } catch {}
  };

  const notice = document.createElement('p');
  notice.className = 'vote-notice';
  notice.setAttribute('role', 'status');
  notice.hidden = true;
  let timer;
  function announce(text) {
    (document.querySelector('dialog[open]') ?? document.body).append(notice);
    notice.textContent = text;
    notice.hidden = false;
    clearTimeout(timer);
    timer = setTimeout(() => { notice.hidden = true; }, 6000);
  }
  const fail = code => announce((errors[code] ?? errors['github-vote-failed'])[index]);

  async function cast(id, value) {
    const response = await fetch('/api/votes', {
      method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ demo, item: id, value }),
    });
    const result = await response.json().catch(() => ({}));
    if (result.error === 'login-required') {
      location.assign(`/api/votes?${new URLSearchParams({ login: demo, item: id, lang: language })}`);
      return;
    }
    if (!response.ok) { fail(result.error); return; }
    votes[id] = result.votes;
    remember(id, result.value);
    noteChangement();
    refresh();
    return true;
  }
  // Un pouce déjà donné n'est jamais retiré ; false si le vote n'est pas compté.
  async function up(id) {
    if (mine.has(id) || root.dataset.votes !== 'open') return true;
    try { return await cast(id, true) ?? false; } catch { fail(); return false; }
  }
  document.addEventListener('click', async (event) => {
    const b = event.target.closest('[data-vote]');
    if (!b) return;
    event.preventDefault();
    event.stopPropagation();
    if (b.disabled) return;
    const id = b.dataset.vote;
    const same = () => document.querySelectorAll(`[data-vote="${CSS.escape(id)}"]`);
    same().forEach(x => { x.disabled = true; });
    try { await cast(id, !mine.has(id)); } catch { fail(); } finally { same().forEach(x => { x.disabled = false; }); }
  }, true);

  document.addEventListener('change', (event) => {
    if (!event.target.matches('[data-vote-sort]')) return;
    mode = event.target.value;
    listeners.forEach(listener => listener());
  });

  if (ranking && items.length) {
    const dialog = document.createElement('dialog');
    dialog.className = 'vote-ranking';
    dialog.setAttribute('aria-labelledby', 'vote-ranking-title');
    dialog.innerHTML = `<header><h2 id="vote-ranking-title">${esc(say('ranking'))}</h2>${sorter()}<form method="dialog"><button class="button" aria-label="${esc(say('close'))}">×</button></form></header><ol></ol>`;
    document.body.append(dialog);
    const list = dialog.querySelector('ol');
    const draw = () => {
      order = sorted();
      list.innerHTML = order.map((item, i) => {
        const name = esc(t(item.name));
        const signature = String(item.author ?? '').replace('contributeur-web', '');
        const author = signature.split('#')[0] === item.name ? '' : signature;
        const label = `<strong>${name}</strong>${author ? `<small>${esc(author)}</small>` : ''}`;
        return `<li>${open?.(item, true) ? `<button type="button" class="vote-item" data-open="${i}">${label}</button>` : `<span class="vote-item">${label}</span>`}${locked?.test(item) ? `<span class="vote vote-locked" title="${esc(locked.label)}">▲ <b>${count(item.id)}</b></span>` : button(item.id)}</li>`;
      }).join('');
    };
    list.onclick = (event) => {
      const target = event.target.closest('[data-open]');
      if (!target) return;
      dialog.close();
      open(order[target.dataset.open]);
    };
    dialog.addEventListener('click', event => { if (event.target === dialog) dialog.close(); });
    listeners.push(draw);
    const show = document.createElement('button');
    show.type = 'button';
    show.className = 'button vote-open';
    show.textContent = `▲ ${say('ranking')}`;
    show.onclick = () => { draw(); dialog.showModal(); };
    document.querySelector('.demo-back > a').after(show);
  }

  const url = new URL(location.href);
  const voted = url.searchParams.get('voted');
  const error = url.searchParams.get('vote-error');
  if (voted || error) {
    url.searchParams.delete('voted');
    url.searchParams.delete('vote-error');
    history.replaceState(null, '', url);
    if (known.has(voted)) { remember(voted, true); noteChangement(); announce(say('counted')); }
    if (error) fail(error);
  }

  fetch(`/api/votes?demo=${encodeURIComponent(demo)}${frais()}`)
    .then(response => { if (!response.ok) throw Error(); return response.json(); })
    .then((result) => {
      root.dataset.votes = result.open ? 'open' : 'closed';
      votes = { ...result.votes, ...votes };
      refresh();
      listeners.forEach(listener => listener());
    })
    .catch(() => { root.dataset.votes = 'closed'; });

  return { button, sorter, sorted, up, onSort: listener => listeners.push(listener) };
}
