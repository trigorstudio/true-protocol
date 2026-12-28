import { typeText } from '../dark-fantasy-rpg/typing.js';
import { translatePage, translator } from '../i18n.js';
import { apercu, loadDemoContent } from '../live-content.js';
import { language } from '../navigation.js';
import { initVotes } from '../votes.js';
import { avance, melange, nouvellePartie, repond, sallesDuDonjon } from './salle.js';
import { initSon } from './son.js';
import messages from './translations.js';

const $ = s => document.querySelector(s);
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`);
const traduit = translator(messages);
const t = (...args) => traduit(...args).replace(/« /g, '«\u00a0').replace(/ (?=[»?!:;])/g, '\u00a0');
translatePage(traduit);
const retour = new URL(location.href).searchParams;
const contenu = await loadDemoContent('donjon');
const salles = new Map(sallesDuDonjon(contenu).map(s => [s.id, s]));
const votes = initVotes('donjon', contenu, { t: traduit });
const ecran = $('#ecran');
let decor = $('#decor');
const ENTREE = './assets/entree.webp';
const GARDE = 'donjon.partie';
const INSCRIT = 'donjon.inscrit';
const son = initSon({ actif: !apercu });
let descente = false;
let retourConnexion = retour.has('score');
let partie = null, scores = null, moi = '', frappe = null;

const garde = () => { try { sessionStorage.setItem(GARDE, JSON.stringify(partie)); } catch {} };
const reprend = () => { try { return JSON.parse(sessionStorage.getItem(GARDE)); } catch { return null; } };
const duree = ms => { const s = Math.round(ms / 1000); return s < 60 ? `${s} s` : `${Math.floor(s / 60)} min ${String(s % 60).padStart(2, '0')}`; };
const franchies = n => t(n > 1 ? '{0} salles franchies' : '{0} salle franchie', n);
async function api(suite, corps) {
  const reponse = await fetch(`/api/votes${suite}`, corps
    ? { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ demo: 'donjon', ...corps }), signal: AbortSignal.timeout(15000) }
    : { cache: 'no-store', signal: AbortSignal.timeout(8000) });
  const resultat = await reponse.json().catch(() => ({}));
  if (!reponse.ok) throw Object.assign(Error(resultat.error), { code: resultat.error });
  return resultat;
}

function tableau() {
  const zone = $('.scores');
  if (!zone) return;
  zone.innerHTML = `<h2>${esc(t('Meilleurs joueurs'))}</h2>${!scores ? `<p>${esc(t('Le classement est indisponible pour le moment.'))}</p>`
    : scores.length ? `<ol>${scores.map((s, i) => `<li${s.joueur === moi ? ' class="moi"' : ''}><span>${i + 1}</span><b>${esc(s.joueur)}</b><span>${s.score} · ${duree(s.temps)}</span></li>`).join('')}</ol>`
      : `<p>${esc(t('Personne n’est encore sorti vivant. Sois le premier.'))}</p>`}`;
}
async function chargeScores() {
  try { ({ scores } = await api('?scores=donjon')); } catch { scores = null; }
  tableau();
}

function accueil() {
  decor.src = ENTREE;
  ecran.className = 'ecran accueil';
  ecran.innerHTML = `<h1>${esc(t('Le donjon de tous les dangers'))}</h1>
    <div class="actions"><button type="button" class="button primary" data-action="entre">${esc(t('Entrer dans le donjon'))}</button></div>
    <section class="scores"><p>${esc(t('Chargement…'))}</p></section>`;
  if (scores) tableau();
}

const jouable = salle => Number.isInteger(salle.bonne);
async function entre(bouton) {
  if (bouton) bouton.disabled = true;
  let tirage;
  try { tirage = await api('?partie=donjon'); } catch { /* hors ligne : seules les salles en clair se jouent, hors classement */ }
  if (tirage?.ordre.every(id => salles.has(id))) partie = { ...nouvellePartie(tirage.ordre), ticket: tirage.partie };
  else {
    const ordre = melange([...salles.values()].filter(jouable).map(s => s.id));
    if (!ordre.length) {
      if (bouton) bouton.disabled = false;
      return signale(t('Le donjon ne répond pas. Réessaie.'));
    }
    partie = nouvellePartie(ordre);
  }
  joue();
}
function signale(texte) {
  let message = $('.erreur');
  if (!message) ecran.querySelector('.actions, .choix').insertAdjacentElement('afterend', message = Object.assign(document.createElement('p'), { className: 'erreur' }));
  message.setAttribute('role', 'status');
  message.textContent = texte;
  message.hidden = false;
  ecran.scrollTop = ecran.scrollHeight;
}

const charge = async (source) => {
  const image = Object.assign(new Image(), { src: source, alt: '' });
  await Promise.race([image.decode(), new Promise(resolve => { setTimeout(resolve, 2500); })]).catch(() => {});
  return image;
};
// La salle quittée monte, une dalle passe, et la suivante arrive d'en bas.
async function descend(source, affiche) {
  descente = true;
  const image = await charge(source);
  if (matchMedia('(prefers-reduced-motion:reduce)').matches) {
    decor.src = source;
    affiche();
    son.joue('pierre');
  } else {
    const cadre = ecran.getBoundingClientRect(), defile = ecran.scrollTop;
    const ancien = decor, texte = ecran.cloneNode(true), dalle = document.createElement('div');
    for (const quitte of [ancien, texte]) quitte.removeAttribute('id');
    image.id = 'decor';
    ancien.className = 'etage';
    texte.inert = true;
    texte.setAttribute('aria-hidden', 'true');
    Object.assign(texte.style, { position: 'fixed', left: `${cadre.left}px`, top: `${cadre.top}px`, width: `${cadre.width}px`, height: `${cadre.height}px`, margin: 0 });
    dalle.className = 'dalle';
    ancien.after(dalle, image);
    decor = image;
    document.body.append(texte);
    texte.scrollTop = defile;
    affiche();
    const options = { duration: 1200, easing: 'cubic-bezier(.6,.05,.3,1)', fill: 'both' };
    const monte = [{ transform: 'none' }, { transform: 'translateY(-108vh)' }];
    const arrive = [{ transform: 'translateY(108vh)' }, { transform: 'none' }];
    son.joue('pierre');
    const animations = [ancien.animate(monte, options), dalle.animate(monte, options), texte.animate(monte, options), decor.animate(arrive, options), ecran.animate(arrive, options)];
    await Promise.all(animations.map(a => a.finished));
    animations.forEach(a => a.cancel());
    [ancien, dalle, texte].forEach(e => e.remove());
  }
  descente = false;
}

function pose(texte, genre = '') {
  const bulle = document.createElement('p');
  bulle.className = `bulle ${genre}`;
  $('.bulles').append(bulle);
  return ecrit(bulle, texte);
}
function ecrit(bulle, texte) {
  frappe = typeText(bulle, texte, { delay: 20, onStep: () => { ecran.scrollTop = ecran.scrollHeight; } });
  return frappe.done;
}

async function joue() {
  garde();
  const salle = salles.get(partie.ordre[partie.i]);
  await descend(salle.image || ENTREE, () => {
    ecran.className = 'ecran salle';
    ecran.innerHTML = `<header class="salle-nom"><h2>${esc(t(salle.nom))}</h2><span>${apercu ? '' : esc(t('Salle {0} sur {1}', partie.i + 1, partie.ordre.length))}</span></header>
      <div class="bulles" aria-live="polite"></div><button type="button" class="button suite" data-action="suite">${esc(t('Suite'))}</button>`;
  });
  const prochaine = salles.get(partie.ordre[partie.i + 1]);
  if (prochaine?.image) new Image().src = prochaine.image;
  const suite = $('.suite');
  suite.focus({ preventScroll: true });
  for (const [i, bulle] of salle.bulles.entries()) {
    await pose(t(bulle));
    if (!suite.isConnected) return;
    if (i < salle.bulles.length - 1) await new Promise(resolve => { frappe = { finish: resolve }; });
    if (!suite.isConnected) return;
  }
  frappe = null;
  suite.remove();
  const ordre = melange(salle.choix.map((_, i) => i));
  ecran.insertAdjacentHTML('beforeend', `<div class="choix" role="group" aria-label="${esc(t('Que fais-tu ?'))}">${ordre.map(i => `<button type="button" data-choix="${i}">${esc(t(salle.choix[i].texte))}</button>`).join('')}</div>`);
  ecran.scrollTop = ecran.scrollHeight;
  $('.choix button').focus({ preventScroll: true });
}

async function choisis(bouton) {
  const salle = salles.get(partie.ordre[partie.i]), choix = Number(bouton.dataset.choix);
  const boutons = $('.choix').querySelectorAll('button');
  boutons.forEach(b => { b.disabled = true; });
  son.joue('choix');
  let juste = choix === salle.bonne, suite = salle.choix[choix].suite;
  if (partie.ticket) {
    try {
      const reponse = await api('', { partie: partie.ticket, choix });
      ({ juste, suite } = reponse);
      partie = { ...partie, ticket: reponse.partie ?? partie.ticket, temps: reponse.temps, resultat: reponse.resultat };
    } catch {
      boutons.forEach(b => { b.disabled = false; });
      return signale(t('Le donjon ne répond pas. Réessaie.'));
    }
  }
  $('.erreur')?.remove();
  $('.choix').remove();
  $('.bulles').insertAdjacentHTML('beforeend', `<p class="bulle joueur">${esc(t(salle.choix[choix].texte))}</p>`);
  partie = { ...repond(partie, juste), suite };
  garde();
  if (!juste) setTimeout(() => son.joue('mort'), 250);
  await pose(t(suite), partie.phase);
  if (juste) son.joue('victoire');
  if (apercu) {
    ecran.insertAdjacentHTML('beforeend', `<div class="actions"><button type="button" class="button primary" data-action="rejoue">${esc(t('Rejouer cette salle'))}</button></div>`);
    ecran.scrollTop = ecran.scrollHeight;
    return;
  }
  if (partie.phase === 'gagnee') return victoire();
  ecran.insertAdjacentHTML('beforeend', `<div class="actions"><button type="button" class="button primary" data-action="fin">${esc(t('Tu es mort'))} →</button></div>`);
  ecran.scrollTop = ecran.scrollHeight;
}

function victoire() {
  const id = partie.ordre[partie.i];
  ecran.insertAdjacentHTML('beforeend', `<div class="actions"><span class="plus">${esc(t('Bonne salle ? Mets-lui +1'))} ${votes.button(id)}</span><button type="button" class="button primary" data-action="avance">${esc(t(partie.i + 1 < partie.ordre.length ? 'Salle suivante' : 'Sortir du donjon'))} →</button></div>`);
  ecran.scrollTop = ecran.scrollHeight;
  $('[data-action=avance]').focus({ preventScroll: true });
}

// Un nom GitHub n'est publié sans clic que si le joueur a déjà inscrit un score lui-même.
const dejaInscrit = () => { try { return localStorage.getItem(INSCRIT) === '1'; } catch { return false; } };

function fin() {
  garde();
  const auto = partie.resultat && !partie.inscrit && !retourConnexion && dejaInscrit();
  const gagne = partie.phase === 'sortie';
  decor.src = ENTREE;
  ecran.className = 'ecran fin';
  ecran.innerHTML = `<h2>${esc(t(gagne ? 'Tu es sorti vivant' : 'Tu es mort'))}</h2>
    <p class="score">${esc(franchies(partie.franchies))}${partie.temps ? ` · ${duree(partie.temps)}` : ''}</p>
    ${gagne ? `<p>${esc(t('Tu as vaincu toutes les salles. Ajoute la tienne pour piéger les suivants.'))}</p>` : ''}
    <div class="actions">${partie.resultat && !partie.inscrit ? `<button type="button" class="button primary" data-action="inscrit"${auto ? ' hidden' : ''}>${esc(t('Inscrire mon score avec GitHub'))}</button>` : ''}
      <button type="button" class="button" data-action="entre">${esc(t('Rejouer'))}</button></div>
    <p class="erreur" role="status" hidden></p><section class="scores"></section>`;
  tableau();
  if (auto) inscrit({ auto });
}

async function inscrit({ auto = false } = {}) {
  const bouton = $('[data-action=inscrit]'), jouee = partie;
  if (bouton) bouton.disabled = true;
  try {
    const resultat = await api('', { resultat: jouee.resultat });
    ({ scores, joueur: moi } = resultat);
    jouee.inscrit = true;
    try { localStorage.setItem(INSCRIT, '1'); } catch {}
    garde();
    bouton?.remove();
    tableau();
  } catch (erreur) {
    if (auto) {
      if (bouton) { bouton.hidden = false; bouton.disabled = false; }
      return;
    }
    if (erreur.code === 'login-required' && !retourConnexion) {
      location.assign(`/api/votes?${new URLSearchParams({ login: 'donjon', item: 'score', lang: language })}`);
      return;
    }
    if (bouton) bouton.disabled = false;
    signale(t('Le score n’a pas pu être inscrit. Réessaie.'));
  }
}

const actions = {
  entre, fin,
  inscrit: () => inscrit(),
  suite: () => frappe?.finish(),
  avance: () => { partie = avance(partie); if (partie.phase === 'sortie') fin(); else joue(); },
  rejoue: () => { partie = nouvellePartie(partie.ordre); joue(); },
};
ecran.onclick = event => {
  if (descente) return;
  son.demarre();
  const action = event.target.closest('[data-action]');
  if (action) return actions[action.dataset.action](action);
  const choix = event.target.closest('[data-choix]');
  if (choix) return choisis(choix);
  if (event.target.closest('.bulles')) frappe?.finish();
};

const boutonSon = document.createElement('button');
function montreSon() {
  const nom = t(son.actif ? 'Couper le son' : 'Activer le son');
  boutonSon.title = nom;
  boutonSon.setAttribute('aria-label', nom);
  boutonSon.innerHTML = `<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M11 5 6 9H3v6h3l5 4z"/><path d="${son.actif ? 'M15 9a4 4 0 0 1 0 6m3-9a8 8 0 0 1 0 12' : 'm16 9 6 6m0-6-6 6'}"/></svg>`;
}
boutonSon.type = 'button';
boutonSon.className = 'button son';
boutonSon.onclick = () => { son.bascule(); montreSon(); };
montreSon();
$('#language-picker').before(boutonSon);

const nouvelle = apercu && contenu.contributions.at(-1);
if (nouvelle?.salle) {
  document.documentElement.classList.add('apercu');
  partie = nouvellePartie([`ajout/${nouvelle.slug}`]);
  joue();
} else {
  const ancienne = reprend();
  const revient = ['voted', 'vote-error', 'score'].some(cle => retour.has(cle));
  accueil();
  const classement = chargeScores();
  if (revient && ancienne?.ordre?.every(id => salles.has(id))) {
    partie = ancienne;
    if (partie.phase === 'gagnee') {
      const salle = salles.get(partie.ordre[partie.i]);
      decor.src = salle.image || ENTREE;
      ecran.className = 'ecran salle';
      ecran.innerHTML = `<header class="salle-nom"><h2>${esc(t(salle.nom))}</h2></header><div class="bulles"></div>`;
      ecrit($('.bulles').appendChild(Object.assign(document.createElement('p'), { className: 'bulle gagnee' })), t(partie.suite));
      frappe.finish();
      victoire();
    } else if (['mort', 'sortie'].includes(partie.phase)) {
      fin();
      await classement;
      if (retour.get('score') === 'connecte' && partie.resultat && !partie.inscrit) await inscrit();
    }
    const url = new URL(location.href);
    retourConnexion = false;
    url.searchParams.delete('score');
    history.replaceState(null, '', url);
  }
}
