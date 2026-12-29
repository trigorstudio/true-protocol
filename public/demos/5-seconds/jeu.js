// Un mini-jeu est une fiche de réglages bornés. Ces règles servent au jeu, à l'aperçu et au robot qui l'essaie avant publication.
export const DUREE = 5;
export const REGLES = ['toucher', 'eviter', 'attraper', 'trouver', 'marteler', 'arreter', 'trainer', 'reagir', 'sauter'];
export const MOUVEMENTS = ['fixe', 'glisse', 'rebond', 'saute'];
export const FONDS = { rouge: '#ff4b3e', orange: '#ff9d2e', jaune: '#ffd93b', vert: '#2fc46b', bleu: '#3a86ff', violet: '#8b4dff', rose: '#ff6fb5', nuit: '#232046' };
export const LANGUES = ['fr', 'en', 'es', 'de', 'pt', 'ja'];
const EMOJI = /^(?:\p{Regional_Indicator}{2}|\p{Extended_Pictographic}[\u{1f3fb}-\u{1f3ff}]?\u{fe0f}?(?:\u{200d}\p{Extended_Pictographic}[\u{1f3fb}-\u{1f3ff}]?\u{fe0f}?)*)$/u;
// Les emojis dont chaque règle a besoin. « trouver » et « reagir » comparent cible et piège : ils doivent différer.
const BESOINS = { toucher: ['cible'], eviter: ['heros', 'piege'], attraper: ['heros', 'cible'], trouver: ['cible', 'piege'], marteler: ['cible'], arreter: ['heros', 'cible'], trainer: ['heros', 'cible'], reagir: ['piege', 'cible'], sauter: ['heros', 'cible'] };
const NOMBRES = { toucher: [1, 6], eviter: [2, 8], attraper: [1, 5], trouver: [8, 30], marteler: [5, 20], sauter: [1, 5] };

const texte = (valeur, max) => (typeof valeur === 'string' ? valeur.replace(/[\p{Cc}\p{Cf}<>]/gu, ' ').replace(/\s+/g, ' ').trim().slice(0, max).trim() : '');
const entier = (valeur, min, max) => Math.max(min, Math.min(max, Number.isFinite(valeur) ? Math.round(valeur) : min));

export function valideJeu(brut) {
  const nom = texte(brut?.nom, 32);
  if (nom.length < 2) throw new Error('nom manque');
  if (!REGLES.includes(brut.regle)) throw new Error(`regle doit valoir ${REGLES.join(', ')}`);
  const consigne = Object.fromEntries(LANGUES.map(code => [code, texte(brut.consigne?.[code], 40)]));
  const vides = LANGUES.filter(code => consigne[code].length < 2);
  if (vides.length) throw new Error(`consigne manque en ${vides.join(', ')}`);
  const emojis = {};
  for (const role of ['heros', 'cible', 'piege']) {
    const emoji = typeof brut[role] === 'string' ? brut[role].trim() : '';
    if (EMOJI.test(emoji) && emoji.length <= 16) emojis[role] = emoji;
    else if (BESOINS[brut.regle].includes(role)) throw new Error(`${role} doit être un seul emoji`);
  }
  if (emojis.cible && emojis.cible === emojis.piege) throw new Error('cible et piege doivent être deux emojis différents');
  return {
    nom, consigne, regle: brut.regle, ...emojis,
    fond: Object.hasOwn(FONDS, brut.fond) ? brut.fond : 'bleu',
    ...(NOMBRES[brut.regle] && { nombre: entier(brut.nombre, ...NOMBRES[brut.regle]) }),
    vitesse: entier(brut.vitesse, 1, 3),
    mouvement: MOUVEMENTS.includes(brut.mouvement) ? brut.mouvement : 'fixe',
  };
}
export const litJeu = valeur => { try { return valideJeu(valeur); } catch { return null; } };

export function hasard(graine) {
  let a = graine >>> 0;
  return () => { a = a + 0x6d2b79f5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
}

// Le terrain est un carré de 100 sur 100.
const SOL = 86, hauteur = s => SOL - 280 * s * (1 - s);
const loin = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
export function nouvellePartie(jeu, random = Math.random) {
  const p = { jeu, t: 0, issue: null, objets: [], compte: 0, but: jeu.nombre ?? 1, random };
  const entre = (a, b) => a + random() * (b - a);
  const pose = (type, emoji, r = 8, x, y) => {
    const o = { type, emoji, r, x, y, vx: 0, vy: 0, vivant: true, saut: entre(.7, 1.1) };
    for (let i = 0; x === undefined && i < 60; i++) {
      o.x = entre(12, 88); o.y = entre(14, 86);
      if (p.objets.every(autre => loin(o, autre) > o.r + autre.r + 1)) break;
    }
    p.objets.push(o);
    return o;
  };
  const v = 14 + 11 * jeu.vitesse;
  const anime = o => {
    const angle = entre(0, Math.PI * 2);
    if (jeu.mouvement === 'rebond') { o.vx = Math.cos(angle) * v; o.vy = Math.sin(angle) * v; }
    if (jeu.mouvement === 'glisse') o.vx = (random() < .5 ? -1 : 1) * v;
  };
  if (jeu.regle === 'toucher') {
    for (let i = 0; i < jeu.nombre; i++) anime(pose('cible', jeu.cible));
    if (jeu.piege) for (let i = 0; i < 1 + jeu.vitesse; i++) anime(pose('piege', jeu.piege));
  } else if (jeu.regle === 'eviter') {
    p.heros = pose('heros', jeu.heros, 6, 50, 60);
    for (let i = 0; i < jeu.nombre; i++) {
      const o = pose('piege', jeu.piege, 6, i % 2 ? 4 : 96, entre(5, 95));
      if (i % 4 > 1) { o.x = entre(5, 95); o.y = 4; }
      // Le premier piège fonce sur le héros : rester immobile fait perdre.
      const vise = i ? Math.atan2(entre(25, 75) - o.y, entre(25, 75) - o.x) : Math.atan2(p.heros.y - o.y, p.heros.x - o.x);
      o.vx = Math.cos(vise) * v; o.vy = Math.sin(vise) * v;
    }
  } else if (jeu.regle === 'attraper') {
    p.heros = pose('heros', jeu.heros, 9, 50, 88);
    for (let i = 0; i < jeu.nombre; i++) p.objets.push({ type: 'cible', emoji: jeu.cible, r: 7, x: entre(12, 88), y: -10 - i * 24, vx: 0, vy: 34 + 6 * jeu.vitesse, vivant: true });
    if (jeu.piege) for (let i = 0; i < jeu.vitesse; i++) p.objets.push({ type: 'piege', emoji: jeu.piege, r: 6, x: entre(12, 88), y: -22 - i * 34, vx: 0, vy: 34 + 6 * jeu.vitesse, vivant: true });
    p.but = jeu.nombre;
  } else if (jeu.regle === 'trouver') {
    const cote = Math.ceil(Math.sqrt(jeu.nombre)), pas = 90 / cote, bonne = Math.floor(random() * jeu.nombre);
    for (let i = 0; i < jeu.nombre; i++) pose(i === bonne ? 'cible' : 'piege', i === bonne ? jeu.cible : jeu.piege, pas * .42, 5 + pas * (i % cote + .5), 5 + pas * (Math.floor(i / cote) + .5));
    p.but = 1;
  } else if (jeu.regle === 'marteler') pose('cible', jeu.cible, 14, 50, 50);
  else if (jeu.regle === 'arreter') {
    pose('cible', jeu.cible, 10, entre(25, 75), 50);
    p.heros = pose('heros', jeu.heros, 7, 6, 50);
    p.heros.vx = 40 + 18 * jeu.vitesse;
  } else if (jeu.regle === 'trainer') {
    p.heros = pose('heros', jeu.heros, 9, entre(12, 30), entre(20, 80));
    anime(pose('cible', jeu.cible, 11, entre(70, 88), entre(20, 80)));
    if (jeu.piege) for (let i = 0; i < Math.min(2, jeu.vitesse); i++) pose('piege', jeu.piege, 6, entre(42, 58), 24 + 42 * i + entre(0, 8));
  } else if (jeu.regle === 'sauter') {
    p.heros = pose('heros', jeu.heros, 8, 50, SOL);
    p.duree = 2.1 - .2 * jeu.vitesse;
    // Les cibles sont posées sur un saut possible : en arc aller-retour ou en diagonale.
    const cote = random() < .5 ? -1 : 1, arc = random() < .5, large = arc ? entre(18, 26) : entre(28, 38);
    const surLeSaut = s => ({ x: 50 + cote * large * (arc ? Math.sin(Math.PI * s) : s), y: hauteur(s) });
    for (let i = 1; i <= jeu.nombre; i++) { const { x, y } = surLeSaut(i / (jeu.nombre + 1)); pose('cible', jeu.cible, 6, x, y); }
    if (jeu.piege) for (let i = 0; i < Math.min(2, jeu.vitesse); i++) pose('piege', jeu.piege, 6, 50 - cote * (22 + 14 * i), 34 + 26 * i);
  } else {
    p.signal = entre(1.2, 3.4);
    p.delai = 1.3 - .2 * jeu.vitesse;
    pose('piege', jeu.piege, 18, 50, 50);
  }
  return p;
}

// Le mini-jeu figé en pleine action, toujours identique : l'image qui aide à s'en souvenir.
export function instantane(jeu) {
  const p = nouvellePartie(jeu, hasard(7)), entree = p.heros && { x: p.heros.x, y: p.heros.y };
  for (let i = 0; i < (jeu.regle === 'attraper' ? 72 : 36); i++) avance(p, 1 / 60, entree);
  return p;
}

// Fait avancer la partie de dt secondes. entree : { x, y, bas, appui }, où appui n'est vrai qu'à l'instant du toucher.
export function avance(p, dt, { x = 50, y = 50, bas = false, appui = false } = {}) {
  if (p.issue) return p;
  p.t += dt;
  const { jeu, heros } = p, doigt = { x, y };
  const gagne = () => { p.issue = 'gagne'; }, perd = () => { p.issue = 'perdu'; };
  for (const o of p.objets) {
    if (!o.vivant || o.tenu) continue;
    o.x += o.vx * dt; o.y += o.vy * dt;
    if (jeu.regle === 'attraper') continue;
    if (jeu.mouvement === 'glisse' && jeu.regle === 'toucher') o.x = (o.x + 110) % 110;
    else {
      if (o.x < o.r && o.vx < 0 || o.x > 100 - o.r && o.vx > 0) o.vx *= -1;
      if (o.y < o.r && o.vy < 0 || o.y > 100 - o.r && o.vy > 0) o.vy *= -1;
    }
    if (jeu.mouvement === 'saute' && ['toucher', 'trainer'].includes(jeu.regle) && o !== heros && (o.saut -= dt) < 0) {
      o.saut = 1.3 - .15 * jeu.vitesse; o.x = 12 + p.random() * 76; o.y = 14 + p.random() * 72;
    }
  }
  const touche = appui && p.objets.filter(o => o.vivant && loin(o, doigt) < o.r + 3).sort((a, b) => loin(a, doigt) - loin(b, doigt))[0];
  if (['toucher', 'trouver', 'marteler'].includes(jeu.regle) && touche) {
    if (touche.type === 'piege') perd();
    else {
      p.compte++;
      if (jeu.regle !== 'marteler') touche.vivant = false;
      if (p.compte >= p.but) gagne();
    }
  }
  if (jeu.regle === 'eviter' || jeu.regle === 'attraper') {
    const max = 170 * dt, d = jeu.regle === 'attraper' ? { x, y: 88 } : doigt, l = loin(d, heros), k = l > max ? max / l : 1;
    heros.x = Math.max(6, Math.min(94, heros.x + (d.x - heros.x) * k)); heros.y = Math.max(6, Math.min(94, heros.y + (d.y - heros.y) * k));
    for (const o of p.objets) {
      if (o === heros || !o.vivant) continue;
      if (loin(o, heros) < (o.type === 'cible' ? o.r + heros.r : (o.r + heros.r) * .75)) {
        if (o.type === 'piege') perd();
        else { o.vivant = false; if (++p.compte >= p.but && !p.issue) gagne(); }
      } else if (o.type === 'cible' && o.y > 104) perd();
    }
  }
  if (jeu.regle === 'arreter' && appui) (loin(heros, p.objets[0]) < 10 ? gagne : perd)();
  if (jeu.regle === 'trainer') {
    if (appui && loin(heros, doigt) < heros.r + 4) heros.tenu = true;
    if (heros.tenu) {
      heros.x = Math.max(4, Math.min(96, x)); heros.y = Math.max(4, Math.min(96, y));
      if (p.objets.some(o => o.type === 'piege' && loin(o, heros) < (o.r + heros.r) * .7)) perd();
      else if (loin(p.objets[1], heros) < 10) gagne();
    }
    if (!bas) heros.tenu = false;
  }
  if (jeu.regle === 'sauter') {
    if (appui) heros.vol ??= 0;
    if (heros.vol !== undefined) {
      heros.vol += dt / p.duree;
      const max = 75 * dt;
      heros.x = Math.max(6, Math.min(94, heros.x + Math.max(-max, Math.min(max, (x - heros.x) * 8 * dt))));
      heros.y = hauteur(Math.min(1, heros.vol));
      for (const o of p.objets) {
        if (o === heros || !o.vivant || loin(o, heros) >= (o.type === 'cible' ? o.r + heros.r : (o.r + heros.r) * .75)) continue;
        if (o.type === 'piege') perd();
        else { o.vivant = false; if (++p.compte >= p.but && !p.issue) gagne(); }
      }
      if (heros.vol >= 1 && !p.issue) perd();
    }
  }
  if (jeu.regle === 'reagir') {
    if (p.t >= p.signal) { p.objets[0].type = 'cible'; p.objets[0].emoji = jeu.cible; }
    if (appui) (p.t >= p.signal ? gagne : perd)();
    else if (p.t > p.signal + p.delai) perd();
  }
  if (!p.issue && p.t >= DUREE) (jeu.regle === 'eviter' ? gagne : perd)();
  return p;
}
