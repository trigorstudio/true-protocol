import { translations } from '/site-translations.js';
import { initLanguagePicker } from '/site-i18n.js';
import { langues, phrases, textes } from './textes.js';

const integree = window.self !== window.top;
const params = new URLSearchParams(location.search);
const garde = {
  lit(cle, defaut) { try { return JSON.parse(localStorage.getItem(cle)) ?? defaut; } catch { return defaut; } },
  ecrit(cle, valeur) { try { localStorage.setItem(cle, JSON.stringify(valeur)); } catch {} },
};
let memoire;
try { memoire = localStorage.getItem('true-site-language'); } catch {}
let langue = [params.get('lang'), memoire, navigator.language?.slice(0, 2)].find(l => langues.includes(l)) ?? 'fr';
let onglet = 'decouvrir', tri = 'votes', projets, moi, panne = false;
const $ = id => document.getElementById(id);
const dit = cle => (textes[cle] ?? textes.erreur)[langues.indexOf(langue)];
const mesVotes = () => garde.lit('true.votes-projets', []);

function creer(balise, options = {}, ...enfants) {
  const { classe, ...proprietes } = options;
  const element = Object.assign(document.createElement(balise), proprietes);
  if (classe) element.className = classe;
  element.append(...enfants.filter(Boolean));
  return element;
}
const adresse = projet => {
  const url = new URL(projet.url, location.origin);
  if (projet.demo) url.searchParams.set('lang', langue);
  return url.href;
};
const lien = (classe, href, texte) => creer('a', { classe, href, ...(integree || new URL(href, location.origin).origin !== location.origin ? { target: '_blank', rel: 'noopener' } : {}) }, texte);

let minuteur;
function annonce(cle) {
  $('message').textContent = dit(cle);
  $('message').hidden = false;
  clearTimeout(minuteur);
  minuteur = setTimeout(() => { $('message').hidden = true; }, 5000);
}

async function api(suite, corps) {
  const reponse = await fetch(`/api/votes${suite}`, corps
    ? { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(corps) } : {});
  const resultat = await reponse.json().catch(() => ({}));
  if (!reponse.ok) throw Object.assign(new Error(), { code: resultat.error });
  return resultat;
}

function connecte() {
  // Dans le panneau de Chrome, GitHub refuse de s'afficher : la connexion passe par une fenêtre.
  if (!integree) return location.assign(`/api/votes?login=appli&lang=${langue}`);
  window.open(`/api/votes?login=fenetre&lang=${langue}`, '_blank', 'popup,width=520,height=720');
  annonce('attente');
}
const signale = (erreur) => { if (erreur.code === 'login-required') connecte(); else annonce(Object.hasOwn(textes, erreur.code) ? erreur.code : 'erreur'); };

async function charge() {
  const [publics, miens] = await Promise.allSettled([api('?projets'), api('?projets&miens')]);
  panne = publics.status === 'rejected';
  projets = publics.value?.projets ?? projets ?? [];
  moi = miens.value ?? { connecte: false, projets: [] };
  rendu();
}

async function vote(projet, bouton) {
  const vote = !mesVotes().includes(projet.repo);
  bouton.disabled = true;
  try {
    const { votes } = await api('', { projet: projet.repo, action: 'voter-projet', value: vote });
    garde.ecrit('true.votes-projets', [...mesVotes().filter(r => r !== projet.repo), ...(vote ? [projet.repo] : [])]);
    for (const p of [...projets, ...moi.projets]) if (p.repo === projet.repo) p.votes = votes;
    rendu();
  } catch (erreur) { bouton.disabled = false; signale(erreur); }
}

async function partage(projet) {
  const url = adresse(projet);
  if (navigator.share && !integree) return navigator.share({ title: projet.nom, url }).catch(() => {});
  try { await navigator.clipboard.writeText(url); annonce('copie'); } catch { window.prompt(dit('partager'), url); }
}

async function regle(repo, value) {
  const { projet } = await api('', { projet: repo, action: 'lister', value });
  moi.projets = [projet, ...moi.projets.filter(p => p.repo !== projet.repo)];
  projets = [...projets.filter(p => p.repo !== projet.repo), ...(projet.liste ? [projet] : [])];
  annonce(value ? 'ajoute' : 'retire');
}

function carte(projet, { reglage = false } = {}) {
  const vote_ = mesVotes().includes(projet.repo);
  const voter = creer('button', { type: 'button', classe: 'vote', title: dit(vote_ ? 'retirer' : 'voter') }, `👍 ${projet.votes}`);
  voter.setAttribute('aria-pressed', String(vote_));
  voter.setAttribute('aria-label', `${dit(vote_ ? 'retirer' : 'voter')} (${projet.votes})`);
  voter.onclick = () => vote(projet, voter);
  const partager = creer('button', { type: 'button', classe: 'discret' }, dit('partager'));
  partager.onclick = () => partage(projet);
  const phrase = projet.demo && phrases[projet.demo];
  let reglages;
  if (reglage) {
    const case_ = creer('input', { type: 'checkbox', checked: projet.liste });
    case_.onchange = async () => {
      case_.disabled = true;
      try { await regle(projet.repo, case_.checked); } catch (erreur) { signale(erreur); }
      rendu();
    };
    reglages = creer('label', { classe: 'reglage' }, case_, dit('visible'));
  }
  return creer('article', {},
    projet.demo ? creer('img', { src: `/demos/covers/${projet.demo}.webp`, alt: '', loading: 'lazy', width: 800, height: 450 })
      : creer('div', { classe: 'lettre', ariaHidden: 'true' }, [...projet.nom][0]?.toUpperCase() ?? ''),
    creer('div', { classe: 'corps' },
      creer('h2', {}, projet.nom),
      creer('p', {}, phrase ? translations[langue]?.[phrase[1]] ?? phrase[0] : projet.description),
      creer('small', {}, `${projet.repo.split('/')[0]}${projet.pegi ? ` · PEGI ${projet.pegi}` : ''}`),
      reglages,
      creer('div', { classe: 'actions' }, lien('principal', adresse(projet), dit('ouvrir')), projet.liste ? voter : null, partager)));
}

const grille = liste => creer('div', { classe: 'grille' }, ...liste.map(p => carte(p)));
const note = cle => creer('p', { classe: 'note' }, dit(cle));

const vues = {
  decouvrir() {
    const classes = [...projets].sort((a, b) => (tri === 'votes' && b.votes - a.votes) || String(b.cree).localeCompare(a.cree));
    const tris = creer('div', { classe: 'tris' }, ...['votes', 'nouveaux'].map((nom) => {
      const bouton = creer('button', { type: 'button', onclick: () => { tri = nom; rendu(); } }, dit(nom));
      bouton.setAttribute('aria-pressed', String(tri === nom));
      return bouton;
    }));
    return [creer('h1', {}, dit('decouvrir')), tris, panne ? note('erreur') : projets.length ? grille(classes) : note('vide')];
  },
  miens() {
    const connus = garde.lit('true.projets', []);
    const contribues = (Array.isArray(connus) ? connus : []).filter(r => typeof r === 'string').map(repo => projets.find(p => p.repo.toLowerCase() === repo.toLowerCase())
      ?? { repo, nom: repo.split('/')[1] ?? repo, description: '', url: `https://github.com/${repo}`, votes: 0, liste: false });
    return [creer('h1', {}, dit('miens')), creer('h3', {}, dit('contribues')),
      contribues.length ? creer('div', { classe: 'grille' }, ...contribues.map(p => carte(p))) : note('aucuneContribution'),
      creer('h3', {}, dit('crees')),
      ...(moi.connecte ? [moi.projets.length ? creer('div', { classe: 'grille' }, ...moi.projets.map(p => carte(p, { reglage: true }))) : note('vide')]
        : [note('pourquoi'), creer('button', { type: 'button', classe: 'principal', onclick: connecte }, dit('connexion'))])];
  },
  plus() {
    const champ = creer('input', { id: 'depot', type: 'text', required: true, maxLength: 200, placeholder: 'https://github.com/…', autocapitalize: 'none', spellcheck: false });
    const envoi = creer('button', { classe: 'principal' }, dit('plus'));
    const suite = creer('div', { classe: 'suite' });
    const formulaire = creer('form', {}, creer('label', { htmlFor: 'depot' }, dit('lien')), champ, envoi, suite);
    formulaire.onsubmit = async (evenement) => {
      evenement.preventDefault();
      envoi.disabled = true;
      suite.replaceChildren();
      try { await regle(champ.value.trim(), true); champ.value = ''; } catch (erreur) {
        if (['app-missing', 'no-true-md'].includes(erreur.code)) suite.append(note(erreur.code), lien('principal', `/?installer=1&lang=${langue}`, dit('installer')));
        else signale(erreur);
      }
      envoi.disabled = false;
    };
    return [creer('h1', {}, dit('plus')),
      creer('section', {}, creer('h2', {}, dit('creer')), creer('p', {}, dit('creerAide')), lien('principal', `/?creer=1&lang=${langue}`, dit('creer'))),
      creer('section', {}, creer('h2', {}, dit('existant')), creer('p', {}, dit('existantAide')), formulaire)];
  },
};

function rendu() {
  document.documentElement.lang = langue;
  choisitDrapeau(langue);
  for (const [id, cle, francais] of [['theme-toggle', 'lightTheme', 'Mode clair'], ['site-language', 'language', 'Langue du site']]) {
    const texte = translations[cle][langues.indexOf(langue) - 1] ?? francais;
    $(id).setAttribute('aria-label', id === 'site-language' ? `${texte} : ${$('language-value').textContent}` : texte);
    $(id).title = texte;
  }
  $('onglets').replaceChildren(...[['decouvrir', '◎'], ['miens', '☰'], ['plus', '+']].map(([nom, signe]) => {
    const bouton = creer('button', { type: 'button', onclick: () => { onglet = nom; rendu(); scrollTo(0, 0); } }, creer('span', { ariaHidden: 'true' }, signe), dit(nom));
    if (nom === onglet) bouton.setAttribute('aria-current', 'page');
    return bouton;
  }));
  $('vue').replaceChildren(...(projets && moi ? vues[onglet]() : [note('chargement')]));
}

const choisitDrapeau = initLanguagePicker(document, (choix) => {
  langue = choix;
  try { localStorage.setItem('true-site-language', langue); } catch {}
  rendu();
});
function theme(clair) {
  document.documentElement.dataset.theme = clair ? 'light' : 'dark';
  $('theme-toggle').setAttribute('aria-pressed', String(clair));
  document.querySelector('meta[name="theme-color"]').content = clair ? '#f2f7f6' : '#090b10';
}
$('theme-toggle').onclick = () => {
  const clair = document.documentElement.dataset.theme !== 'light';
  theme(clair);
  try { localStorage.setItem('true-site-theme', clair ? 'light' : 'dark'); } catch {}
};
try { theme(localStorage.getItem('true-site-theme') === 'light'); } catch {}
addEventListener('storage', evenement => { if (['true.github-connecte', 'true.projets'].includes(evenement.key)) charge(); });
rendu();
charge();
