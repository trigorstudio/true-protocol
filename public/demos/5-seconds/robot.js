import { avance, hasard, nouvellePartie } from './jeu.js';

// Le robot joue avec des limites humaines : temps de réaction, vitesse du doigt et cadence de frappe.
export const REACTION = .3, VITESSE = 150, CADENCE = .15;
const PAS = 1 / 60;

function vise(p, doigt) {
  const vivants = p.objets.filter(o => o.vivant), distance = o => Math.hypot(o.x - doigt.x, o.y - doigt.y);
  const pieges = vivants.filter(o => o.type === 'piege');
  const { regle } = p.jeu;
  if (regle === 'eviter' || regle === 'attraper') {
    // Essaie quelques positions et garde celle où les pièges resteront les plus loin.
    const cible = regle === 'attraper' && vivants.filter(o => o.type === 'cible').sort((a, b) => b.y - a.y)[0];
    let mieux = null;
    for (let i = 0; i < 25; i++) {
      const x = regle === 'attraper' ? 8 + i * 3.5 : 14 + (i % 5) * 18, y = regle === 'attraper' ? 88 : 14 + Math.floor(i / 5) * 18;
      let note = cible ? -Math.abs(cible.x - x) : -Math.hypot(x - p.heros.x, y - p.heros.y) * .15;
      for (const o of pieges) for (const dt of [0, .15, .3, .5, .7]) {
        const k = Math.min(1, dt / .3), hx = p.heros.x + (x - p.heros.x) * k, hy = p.heros.y + (y - p.heros.y) * k;
        const d = Math.hypot(o.x + o.vx * dt - hx, o.y + o.vy * dt - hy);
        if (d < 18) note -= (18 - d) * 12;
      }
      if (!mieux || note > mieux.note) mieux = { x, y, note };
    }
    return mieux;
  }
  if (regle === 'trainer') return p.heros.tenu ? p.objets[1] : p.heros;
  return vivants.filter(o => o.type === 'cible').sort((a, b) => distance(a) - distance(b))[0];
}

export function essaie(jeu, graine, rythme = 1) {
  const p = nouvellePartie(jeu, hasard(graine)), doigt = { x: 50, y: 50 };
  let attente = REACTION * (jeu.regle === 'trouver' ? 4 : 1), vu = null, bas = false;
  while (!p.issue) {
    let appui = false;
    attente -= PAS;
    const cible = vise(p, doigt);
    if (cible && jeu.regle === 'reagir') { vu ??= p.t; appui = p.t - vu > REACTION * rythme; }
    else if (cible && jeu.regle === 'arreter') appui = p.t > REACTION && Math.abs(p.heros.x + p.heros.vx * .02 - cible.x) < 4;
    else if (cible && jeu.regle === 'sauter') {
      if (attente < 0) appui = p.heros.vol === undefined;
      const max = VITESSE * PAS, but = p.objets.find(o => o.vivant && o.type === 'cible' && o.y - p.heros.y > -40) ?? cible;
      doigt.x += Math.max(-max, Math.min(max, (p.heros.vol === undefined ? 50 : but.x) - doigt.x));
    }
    else if (cible && (attente < 0 || ['eviter', 'attraper'].includes(jeu.regle))) {
      let but = cible;
      // Avec des obstacles, il se place d'abord sur une ligne libre, puis traverse.
      const obstacles = p.heros?.tenu ? p.objets.filter(o => o.type === 'piege') : [];
      if (obstacles.some(o => o.x > doigt.x - 13)) {
        const ecart = y => Math.min(...obstacles.map(o => Math.abs(o.y - y)));
        const ligne = [8, 50, 92].filter(y => ecart(y) > 12).sort((a, b) => Math.abs(a - doigt.y) - Math.abs(b - doigt.y))[0] ?? 92;
        but = Math.abs(doigt.y - ligne) > 2 ? { x: doigt.x, y: ligne } : { x: doigt.x + 10, y: ligne };
      }
      const l = Math.hypot(but.x - doigt.x, but.y - doigt.y), max = VITESSE * PAS, k = l > max ? max / l : 1;
      doigt.x += (but.x - doigt.x) * k; doigt.y += (but.y - doigt.y) * k;
      if (l < Math.max(3, (cible.r ?? 0) * .5) && !bas) {
        const danger = p.objets.some(o => o.vivant && o.type === 'piege' && Math.hypot(o.x - doigt.x, o.y - doigt.y) <= Math.hypot(cible.x - doigt.x, cible.y - doigt.y) + 1);
        appui = !['eviter', 'attraper'].includes(jeu.regle) && !danger;
        if (appui) { attente = CADENCE; bas = jeu.regle === 'trainer'; }
      }
    }
    avance(p, PAS, { ...doigt, bas, appui });
  }
  return p.issue === 'gagne';
}

const ESSAIS = 40;
// Le mini-jeu doit pouvoir se gagner, et ne pas se gagner tout seul sans rien faire.
export function verifieJeu(jeu) {
  let victoires = 0, seul = 0;
  for (let i = 1; i <= ESSAIS; i++) {
    if (essaie(jeu, i * 7919)) victoires++;
    const p = nouvellePartie(jeu, hasard(i * 7919));
    while (!p.issue) avance(p, PAS, { x: p.heros?.x, y: p.heros?.y });
    if (p.issue === 'gagne') seul++;
  }
  const taux = victoires / ESSAIS;
  if (taux < .6) return { ok: false, taux, motif: `trop difficile : le robot ne gagne que ${Math.round(taux * 100)} % de ses parties. Baisse nombre ou vitesse, ou choisis un mouvement plus simple` };
  if (seul / ESSAIS > .5) return { ok: false, taux, motif: 'trop facile : on gagne sans rien faire. Augmente nombre ou vitesse' };
  return { ok: true, taux };
}
