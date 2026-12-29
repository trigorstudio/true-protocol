import { translatePage, translator } from '../i18n.js';
import { apercu, loadDemoContent } from '../live-content.js';
import { language } from '../navigation.js';
import { initVotes } from '../votes.js';
import { avance, DUREE, FONDS, instantane, nouvellePartie } from './jeu.js';
import messages from './translations.js';

const $ = s => document.querySelector(s);
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`);
const t = translator(messages);
translatePage(t);
const contenu = await loadDemoContent('5-seconds');
const jeux = new Map([
  ...contenu.data.jeux.map(jeu => [`depart/${jeu.id}`, { jeu }]),
  ...contenu.contributions.filter(c => c.jeu).map(c => [`ajout/${c.slug}`, { jeu: c.jeu, auteur: String(c.author ?? '').replace('contributeur-web', '') }]),
]);
// Lu avant initVotes, qui retire ces paramètres de l'adresse.
const retour = new URL(location.href).searchParams;
const votes = initVotes('5-seconds', contenu, {
  t,
  open: (item, demande) => { if (!jeux.has(item.id)) return false; if (!demande) lance([item.id]); return true; },
});

const terrain = $('#terrain'), hud = $('#hud'), consigne = $('#consigne'), ecran = $('#ecran');
const VIES = 3, RECORD = '5-seconds.record', FIN = '5-seconds.fin';
const lis = (stock, cle) => { try { return JSON.parse(stock().getItem(cle)); } catch { return null; } };
const garde = (stock, cle, valeur) => { try { stock().setItem(cle, JSON.stringify(valeur)); } catch {} };
const local = () => localStorage, session = () => sessionStorage;

let muet = lis(local, '5-seconds.muet') === true, audio = null;
function bip(notes, type = 'square', pas = .08) {
  if (muet) return;
  audio ??= new AudioContext();
  audio.resume();
  notes.forEach((frequence, i) => {
    const debut = audio.currentTime + i * pas, o = new OscillatorNode(audio, { type, frequency: frequence }), g = new GainNode(audio, { gain: .06 });
    g.gain.setValueAtTime(.06, debut);
    g.gain.exponentialRampToValueAtTime(.0001, debut + pas * 1.6);
    o.connect(g).connect(audio.destination);
    o.start(debut);
    o.stop(debut + pas * 1.7);
  });
}

const entree = { x: 50, y: 50, bas: false, appui: false };
const touches = new Set();
const place = (e) => {
  const r = terrain.getBoundingClientRect();
  entree.x = (e.clientX - r.left) / r.width * 100;
  entree.y = (e.clientY - r.top) / r.height * 100;
  clavier = false;
};
let clavier = false;
terrain.addEventListener('pointerdown', (e) => { place(e); terrain.setPointerCapture(e.pointerId); entree.bas = entree.appui = true; });
terrain.addEventListener('pointermove', place);
for (const type of ['pointerup', 'pointercancel']) terrain.addEventListener(type, () => { entree.bas = false; });
terrain.addEventListener('keydown', (e) => {
  if (!/^(Arrow|\s$)/.test(e.key)) return;
  e.preventDefault();
  clavier = true;
  touches.add(e.key);
  if (e.key === ' ' && !e.repeat) entree.bas = entree.appui = true;
});
addEventListener('keyup', (e) => { touches.delete(e.key); if (e.key === ' ') entree.bas = false; });
addEventListener('blur', () => { touches.clear(); entree.bas = false; });

function dessine(partie, toile = terrain) {
  const ctx = toile.getContext('2d'), cote = Math.round(toile.clientWidth * devicePixelRatio);
  if (toile.width !== cote) toile.width = toile.height = cote;
  ctx.setTransform(cote / 100, 0, 0, cote / 100, 0, 0);
  ctx.fillStyle = FONDS[partie.jeu.fond];
  ctx.fillRect(0, 0, 100, 100);
  ctx.fillStyle = '#ffffff1c';
  for (let i = 0; i < 12; i++) { ctx.beginPath(); ctx.moveTo(50, 50); ctx.arc(50, 50, 80, i * Math.PI / 6, (i + .5) * Math.PI / 6); ctx.fill(); }
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = '#000';
  for (const o of [...partie.objets].sort((a, b) => (a === partie.heros) - (b === partie.heros))) {
    if (!o.vivant) continue;
    const coup = partie.jeu.regle === 'marteler' ? 1 + partie.compte / partie.but * .5 - (entree.bas ? .12 : 0) : 1;
    ctx.save();
    ctx.translate(o.x, o.y);
    // Une grande police puis une réduction : certains navigateurs bornent mal les emojis de quelques pixels.
    ctx.scale(o.r * 1.8 * coup / 100, o.r * 1.8 * coup / 100);
    ctx.font = '100px "Apple Color Emoji","Segoe UI Emoji","Noto Color Emoji",sans-serif';
    ctx.fillText(o.emoji, 0, 6);
    ctx.restore();
  }
  if (toile === terrain && clavier && !['eviter', 'attraper'].includes(partie.jeu.regle)) {
    ctx.strokeStyle = '#17131f';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.arc(entree.x, entree.y, 4, 0, Math.PI * 2);
    ctx.stroke();
  }
  const reste = Math.max(0, 1 - partie.t / DUREE);
  ctx.fillStyle = '#17131f';
  ctx.fillRect(0, 95.5, 100, 4.5);
  ctx.fillStyle = reste < .3 ? '#ff4b3e' : '#fff';
  ctx.fillRect(1, 96.5, 98 * reste, 2.5);
}

const souvenir = document.createElement('div');
souvenir.className = 'souvenir';
souvenir.popover = 'manual';
souvenir.setAttribute('aria-hidden', 'true');
souvenir.innerHTML = '<canvas></canvas><p></p>';
document.body.append(souvenir);
const ligneDe = cible => cible.closest?.('.joues li, .vote-ranking li');
function montreSouvenir(ligne) {
  const jeu = jeux.get(ligne?.querySelector('[data-vote]')?.dataset.vote)?.jeu;
  if (!jeu) { cacheSouvenir(); return; }
  souvenir.lastChild.textContent = jeu.consigne[language] ?? jeu.consigne.fr;
  souvenir.showPopover();
  dessine(instantane(jeu), souvenir.firstChild);
  const r = ligne.getBoundingClientRect(), { offsetWidth: l, offsetHeight: h } = souvenir;
  const cote = r.right + 12 + l <= innerWidth ? r.right + 12 : r.left - 12 - l;
  const dessus = r.top - 8 - h;
  const [x, y] = cote >= 8 ? [cote, r.top + r.height / 2 - h / 2] : [r.left + (r.width - l) / 2, dessus >= 8 ? dessus : r.bottom + 8];
  souvenir.style.left = `${Math.max(8, x)}px`;
  souvenir.style.top = `${Math.max(8, Math.min(innerHeight - h - 8, y))}px`;
}
function cacheSouvenir() { souvenir.hidePopover(); }
document.addEventListener('pointerover', (e) => { if (e.pointerType === 'mouse') montreSouvenir(ligneDe(e.target)); });
document.documentElement.addEventListener('pointerleave', cacheSouvenir);
document.addEventListener('focusin', (e) => { if (e.target.matches(':focus-visible')) montreSouvenir(ligneDe(e.target)); });
// Sans survol, toucher une ligne montre l'image ; toucher ailleurs la referme.
document.addEventListener('click', (e) => { montreSouvenir(ligneDe(e.target)); });
document.addEventListener('keydown', (e) => { if (e.key === 'Escape') cacheSouvenir(); });
document.addEventListener('scroll', cacheSouvenir, true);
document.addEventListener('close', cacheSouvenir, true);

let numero = 0;
const attends = (ms, jeton) => new Promise((resolve, reject) => { setTimeout(() => (jeton === numero ? resolve() : reject(jeton)), ms); });
const flash = (texte, petit = '') => { consigne.innerHTML = `<span>${esc(texte)}</span>${petit ? `<small>${esc(petit)}</small>` : ''}`; };

function manche(jeu, rythme, jeton) {
  const partie = nouvellePartie(jeu);
  document.body.style.setProperty('--fond', FONDS[jeu.fond]);
  terrain.hidden = false;
  terrain.focus({ preventScroll: true });
  // Le héros part de sa place, pas de l'endroit du clic précédent.
  if (['eviter', 'attraper'].includes(jeu.regle)) Object.assign(entree, { x: partie.heros.x, y: partie.heros.y });
  dessine(partie);
  return {
    partie,
    joue: () => new Promise((resolve, reject) => {
      entree.appui = false;
      let avant = performance.now(), tic = 0;
      const image = (maintenant) => {
        if (jeton !== numero) { reject(jeton); return; }
        let dt = Math.min(.1, Math.max(0, (maintenant - avant) / 1000));
        avant = maintenant;
        if (clavier) {
          const v = 110 * dt;
          entree.x = Math.max(0, Math.min(100, entree.x + v * (touches.has('ArrowRight') - touches.has('ArrowLeft'))));
          entree.y = Math.max(0, Math.min(100, entree.y + v * (touches.has('ArrowDown') - touches.has('ArrowUp'))));
        }
        for (dt *= rythme; dt > 0 && !partie.issue; dt -= 1 / 60) {
          const compte = partie.compte;
          avance(partie, Math.min(dt, 1 / 60), entree);
          entree.appui = false;
          if (partie.compte > compte) bip([660]);
        }
        if (Math.floor(partie.t) > tic) { tic = Math.floor(partie.t); if (!partie.issue) bip([220 + 40 * tic], 'triangle'); }
        dessine(partie);
        if (partie.issue) resolve(partie.issue === 'gagne'); else requestAnimationFrame(image);
      };
      requestAnimationFrame(image);
    }),
  };
}

const rythmeDe = n => Math.min(2.2, 1 + Math.floor(n / 3) * .15);
function afficheHud(score, vies) {
  hud.innerHTML = `<span aria-label="${esc(t('Score'))} ${score}">${score}</span><span aria-label="${esc(t('Vies'))} ${vies}">${'♥'.repeat(vies)}${'♡'.repeat(VIES - vies)}</span>`;
}
function melange(ids) {
  const a = [...ids];
  for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; }
  return a;
}

// `choisis` : un seul mini-jeu, sans score, depuis le classement ou l'aperçu.
async function lance(choisis) {
  const jeton = ++numero, seul = Boolean(choisis);
  ecran.hidden = true;
  hud.hidden = seul;
  let score = 0, vies = VIES, n = 0, file = [];
  const joues = [];
  try {
    do {
      if (!file.length) {
        file = seul ? [...choisis] : melange(jeux.keys());
        if (file.length > 1 && file[0] === joues.at(-1)) file.push(file.shift());
      }
      const id = file.shift(), { jeu, auteur } = jeux.get(id), rythme = seul ? 1 : rythmeDe(n);
      afficheHud(score, vies);
      if (!seul && n && rythme > rythmeDe(n - 1)) {
        flash(t('Plus vite !'));
        bip([392, 523, 659, 784], 'square', .07);
        await attends(750, jeton);
      }
      const m = manche(jeu, rythme, jeton);
      flash(jeu.consigne[language] ?? jeu.consigne.fr, auteur ? t('par {0}', auteur) : '');
      bip([523, 784]);
      await attends(1100 / Math.sqrt(rythme), jeton);
      consigne.innerHTML = '';
      const gagne = await m.joue();
      if (!joues.includes(id)) joues.push(id);
      n++;
      if (gagne) score++; else vies--;
      afficheHud(score, vies);
      flash(t(gagne ? 'Gagné !' : 'Raté !'));
      bip(gagne ? [523, 659, 784] : [220, 165, 110], gagne ? 'square' : 'sawtooth');
      await attends(800 / Math.sqrt(rythme), jeton);
    } while (!seul && vies > 0);
    consigne.innerHTML = '';
    fin({ score, joues, seul });
  } catch (erreur) {
    if (erreur !== jeton) throw erreur;
  }
}

function montreEcran(html) {
  numero++;
  consigne.innerHTML = '';
  terrain.hidden = hud.hidden = true;
  document.body.style.removeProperty('--fond');
  ecran.innerHTML = html;
  ecran.hidden = false;
  ecran.scrollTop = 0;
}
const bouton = (action, texte, classe = '') => `<button type="button" class="button ${classe}" data-action="${action}">${esc(t(texte))}</button>`;

function accueil() {
  const record = lis(local, RECORD);
  montreEcran(`<h1>${esc(t('5 secondes'))}</h1>${bouton('jouer', 'Jouer', 'primary')}<p>${esc(t('{0} mini-jeux', jeux.size))}${record > 0 ? ` · ${esc(t('Record : {0}', record))}` : ''}</p>`);
}

function fin({ score, joues, seul, repris }) {
  if (!repris) garde(session, FIN, { score, joues, seul });
  const ancien = lis(local, RECORD) ?? 0, record = !seul && score > ancien;
  if (record) garde(local, RECORD, score);
  const liste = joues.filter(id => jeux.has(id)).map((id) => {
    const { jeu, auteur } = jeux.get(id);
    return `<li><span aria-hidden="true">${esc(jeu.cible ?? jeu.piege)}</span><b>${esc(t(jeu.nom))}${auteur ? `<small>${esc(t('par {0}', auteur))}</small>` : ''}</b>${votes.button(id)}</li>`;
  }).join('');
  montreEcran(`${seul ? '' : `<h2>${esc(t(record ? 'Nouveau record !' : 'Perdu !'))}</h2><p class="points" aria-label="${esc(t('Score'))} ${score}">${score}</p>${record || !(score || ancien) ? '' : `<p>${esc(t('Record : {0}', Math.max(score, ancien)))}</p>`}`}
    <div class="actions">${bouton(seul ? 'encore' : 'jouer', 'Rejouer', 'primary')}${apercu ? '' : bouton('accueil', 'Accueil')}</div>
    ${apercu ? '' : `<div class="joues">${esc(t('Tu viens de jouer à'))}<ol>${liste}</ol></div>`}`);
  ecran.querySelector('button').focus({ preventScroll: true });
  dernier = joues;
}
let dernier = [];
ecran.addEventListener('click', (e) => {
  const action = e.target.closest('[data-action]')?.dataset.action;
  if (action === 'jouer') lance();
  if (action === 'encore') lance(dernier);
  if (action === 'accueil') accueil();
});

const boutonSon = document.createElement('button');
function montreSon() {
  const nom = t(muet ? 'Activer le son' : 'Couper le son');
  boutonSon.title = nom;
  boutonSon.setAttribute('aria-label', nom);
  boutonSon.innerHTML = `<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M11 5 6 9H3v6h3l5 4z"/><path d="${muet ? 'm16 9 6 6m0-6-6 6' : 'M15 9a4 4 0 0 1 0 6m3-9a8 8 0 0 1 0 12'}"/></svg>`;
}
boutonSon.type = 'button';
boutonSon.className = 'button son';
boutonSon.onclick = () => { muet = !muet; garde(local, '5-seconds.muet', muet); montreSon(); };
montreSon();
$('#language-picker').before(boutonSon);

const nouveau = apercu && contenu.contributions.at(-1);
const partieFinie = lis(session, FIN);
if (nouveau?.jeu) {
  document.documentElement.classList.add('apercu');
  dernier = [`ajout/${nouveau.slug}`];
  montreEcran(`<h2>${esc(nouveau.jeu.nom)}</h2>${bouton('encore', 'Jouer', 'primary')}`);
} else if ((retour.has('voted') || retour.has('vote-error')) && Array.isArray(partieFinie?.joues)) fin({ ...partieFinie, repris: true });
else accueil();
