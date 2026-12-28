// Tous les sons sont synthétisés dans le navigateur : aucun fichier à charger.
const NOTES = [110, 130.81, 146.83, 164.81, 220];
const TRANCHE = 8;

export function creeSons(ctx, random = Math.random) {
  const sortie = new GainNode(ctx, { gain: 0.9 });
  const limiteur = new DynamicsCompressorNode(ctx, { threshold: -14, ratio: 6 });
  sortie.connect(limiteur).connect(ctx.destination);

  const tampon = (duree, remplit, canaux = 1) => {
    const b = ctx.createBuffer(canaux, Math.ceil(duree * ctx.sampleRate), ctx.sampleRate);
    for (let c = 0; c < canaux; c++) remplit(b.getChannelData(c));
    return b;
  };
  const echo = new ConvolverNode(ctx, { buffer: tampon(2.6, d => { for (let i = 0; i < d.length; i++) d[i] = (random() * 2 - 1) * (1 - i / d.length) ** 3; }, 2) });
  const caverne = new GainNode(ctx, { gain: 0.5 });
  caverne.connect(echo).connect(sortie);
  // Bruit grave dont la fin rejoint le début, pour boucler sans claquement.
  const bruit = tampon(6, (d) => {
    let v = 0;
    for (let i = 0; i < d.length; i++) { v = (v + 0.02 * (random() * 2 - 1)) / 1.02; d[i] = v * 3.5; }
    const fondu = Math.floor(d.length / 6), debut = d.slice(0, fondu);
    for (let i = 0; i < fondu; i++) { const k = i / fondu; d[d.length - fondu + i] = d[d.length - fondu + i] * (1 - k) + debut[i] * k; }
  });

  const enveloppe = (t, attaque, pic, duree) => {
    const g = new GainNode(ctx, { gain: 0 });
    g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(pic, t + attaque);
    g.gain.exponentialRampToValueAtTime(0.0001, t + duree);
    return g;
  };
  function note(t, { type = 'sine', de, vers = de, attaque = 0.005, pic, duree, coupe = 6000, reverb = true }) {
    const o = new OscillatorNode(ctx, { type, frequency: de });
    o.frequency.setValueAtTime(de, t);
    if (vers !== de) o.frequency.exponentialRampToValueAtTime(vers, t + duree * 0.8);
    const g = enveloppe(t, attaque, pic, duree);
    o.connect(new BiquadFilterNode(ctx, { frequency: coupe })).connect(g).connect(sortie);
    if (reverb) g.connect(caverne);
    o.start(t);
    o.stop(t + duree + 0.05);
  }

  return {
    sortie,
    ambiance(t = ctx.currentTime) {
      const vent = new AudioBufferSourceNode(ctx, { buffer: bruit, loop: true, loopEnd: 5 });
      const filtre = new BiquadFilterNode(ctx, { frequency: 260, Q: 0.6 });
      const houle = new OscillatorNode(ctx, { frequency: 0.07 });
      houle.connect(new GainNode(ctx, { gain: 130 })).connect(filtre.frequency);
      const g = new GainNode(ctx, { gain: 0 });
      g.gain.setValueAtTime(0, t);
      g.gain.linearRampToValueAtTime(0.32, t + 3);
      vent.connect(filtre).connect(g).connect(sortie);
      vent.start(t);
      houle.start(t);
    },
    // Quelques notes lentes et des gouttes d'eau, tirées au hasard pour chaque tranche.
    tranche(t = ctx.currentTime) {
      const racine = NOTES[Math.floor(random() * NOTES.length)];
      for (const [i, f] of [racine / 2, racine, racine * 1.5].entries()) {
        note(t + i * 0.7, { type: 'triangle', de: f, attaque: 2.4, pic: [0.11, 0.09, 0.05][i], duree: TRANCHE, coupe: 700 });
      }
      for (let i = 0; i < 2; i++) {
        const f = 700 + random() * 700;
        note(t + 1 + random() * (TRANCHE - 2), { de: f, vers: f * 1.7, pic: 0.09, duree: 0.16 });
      }
    },
    pierre(t = ctx.currentTime, duree = 1.2) {
      const s = new AudioBufferSourceNode(ctx, { buffer: bruit, loop: true, playbackRate: 1.6 });
      const g = new GainNode(ctx, { gain: 0 });
      g.gain.setValueAtTime(0, t);
      for (let x = 0.05; x < duree; x += 0.05) g.gain.linearRampToValueAtTime(Math.sin(Math.PI * x / duree) * (0.4 + random() * 0.7), t + x);
      g.gain.linearRampToValueAtTime(0, t + duree);
      s.connect(new BiquadFilterNode(ctx, { frequency: 520 })).connect(g).connect(sortie);
      g.connect(caverne);
      s.start(t, random() * 3);
      s.stop(t + duree + 0.05);
      note(t + duree - 0.05, { de: 95, vers: 38, pic: 0.5, duree: 0.6 });
    },
    choix(t = ctx.currentTime) {
      note(t, { type: 'triangle', de: 330, vers: 220, pic: 0.3, duree: 0.14 });
      note(t + 0.05, { type: 'triangle', de: 495, vers: 440, pic: 0.18, duree: 0.16 });
    },
    victoire(t = ctx.currentTime) {
      [440, 554.37, 659.25, 880].forEach((f, i) => {
        note(t + i * 0.11, { type: 'triangle', de: f, pic: 0.24, duree: i === 3 ? 2.4 : 0.9 });
        note(t + i * 0.11, { de: f * 2, pic: 0.07, duree: 0.6 });
      });
    },
    mort(t = ctx.currentTime) {
      note(t, { de: 70, vers: 32, pic: 0.5, duree: 1.8 });
      [196, 185, 155.56, 110].forEach((f, i) => note(t + 0.12 + i * 0.3, { type: 'triangle', de: f, vers: f * 0.96, attaque: 0.03, pic: 0.34, duree: i === 3 ? 3 : 0.8, coupe: 1200 }));
    },
  };
}

const CHOIX = 'donjon.son';
export function initSon({ actif: permis = true } = {}) {
  let actif = permis, ctx = null, sons = null;
  try { if (localStorage.getItem(CHOIX) === 'non') actif = false; } catch {}
  const eveille = () => (actif && !document.hidden ? ctx?.resume() : ctx?.suspend())?.catch(() => {});
  // À appeler depuis un clic : le navigateur bloque le son avant.
  function demarre() {
    if (!actif || !globalThis.AudioContext) return;
    if (!ctx) {
      ctx = new AudioContext();
      sons = creeSons(ctx);
      sons.ambiance();
      sons.tranche();
      setInterval(() => { if (ctx.state === 'running') sons.tranche(); }, TRANCHE * 1000);
    }
    eveille();
  }
  document.addEventListener('visibilitychange', eveille);
  return {
    demarre,
    joue(nom) { if (actif && ctx) sons[nom](); },
    get actif() { return actif; },
    bascule() {
      actif = !actif;
      try { localStorage.setItem(CHOIX, actif ? 'oui' : 'non'); } catch {}
      if (actif) demarre(); else eveille();
      return actif;
    },
  };
}
